"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Minus, Plus, Snowflake } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { BadgeBuffer } from "@/lib/badgeBuffer";

const WebcamFeed = dynamic(() => import("./WebcamFeed"), { ssr: false });

interface Item {
    sku: string;
    name: string;
    category: string | null;
    unitPrice: number | null;
    available: number;
}

interface Receipt {
    total: number;
    unpricedUnits: number;
    lines: { sku: string; name: string; quantity: number; amount: number | null }[];
}

type Step =
    | { kind: "idle" }
    | { kind: "checking" }
    | { kind: "enrol"; sessionId: string }
    | { kind: "shop"; sessionId: string; name: string }
    | { kind: "done"; sessionId: string; name: string; receipt: Receipt };

const SHOP_IDLE_MS = 60_000;
const RECEIPT_MS = 8_000;

export default function KioskScreen({
    kioskName, locationName, currency, cameraEnabled, items, catalogError,
}: {
    kioskName: string;
    locationName: string;
    currency: string;
    cameraEnabled: boolean;
    items: Item[];
    catalogError: string | null;
}) {
    const router = useRouter();
    const [step, setStep] = useState<Step>({ kind: "idle" });
    const [message, setMessage] = useState<string | null>(null);
    const [messageOk, setMessageOk] = useState(false); // a confirmation, not a problem
    const [cart, setCart] = useState<Record<string, number>>({});
    const [staffId, setStaffId] = useState("");
    const [busy, setBusy] = useState(false);
    const readerRef = useRef<HTMLInputElement>(null);
    const buffer = useRef(new BadgeBuffer());
    const lastTouch = useRef(0);
    const touch = useCallback(() => { lastTouch.current = Date.now(); }, []);

    const post = useCallback(async (path: string, body: unknown) => {
        const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        return { ok: res.ok, status: res.status, json };
    }, []);

    const reset = useCallback((note: string | null = null, ok = false) => {
        setCart({});
        setStaffId("");
        setBusy(false);
        setMessage(note);
        setMessageOk(ok);
        setStep({ kind: "idle" });
        router.refresh(); // stock on screen follows the takes
    }, [router]);

    // The reader types into this hidden field, so keep it focused while idle.
    useEffect(() => {
        if (step.kind !== "idle") return;
        const focus = () => readerRef.current?.focus({ preventScroll: true });
        focus();
        const t = setInterval(focus, 1000);
        return () => clearInterval(t);
    }, [step.kind]);

    // Walk away mid-shop and the screen goes back to waiting for a pass.
    useEffect(() => {
        if (step.kind !== "shop" && step.kind !== "enrol") return;
        const t = setInterval(() => {
            if (Date.now() - lastTouch.current > SHOP_IDLE_MS) {
                void post("/api/kiosk/cancel", { sessionId: step.sessionId });
                reset();
            }
        }, 2000);
        return () => clearInterval(t);
    }, [step, post, reset]);

    useEffect(() => {
        if (step.kind !== "done" || busy) return;
        const t = setTimeout(() => reset(), RECEIPT_MS);
        return () => clearTimeout(t);
    }, [step.kind, busy, reset]);

    async function onTap(badge: string) {
        setStep({ kind: "checking" });
        setMessage(null);
        touch();
        const r = await post("/api/kiosk/tap", { badge });
        if (r.ok && r.json.kind === "person") setStep({ kind: "shop", sessionId: String(r.json.sessionId), name: String(r.json.name) });
        else if (r.ok && r.json.kind === "enrol") setStep({ kind: "enrol", sessionId: String(r.json.sessionId) });
        else reset(String(r.json.error ?? "That didn't work. Tap again."));
    }

    function onReaderKey(e: React.KeyboardEvent<HTMLInputElement>) {
        const badge = buffer.current.key(e.key, performance.now());
        if (e.key === "Enter") e.preventDefault();
        if (badge) {
            if (readerRef.current) readerRef.current.value = "";
            void onTap(badge);
        }
    }

    async function onEnrol(e: React.FormEvent) {
        e.preventDefault();
        if (step.kind !== "enrol") return;
        setBusy(true);
        touch();
        const r = await post("/api/kiosk/enrol", { sessionId: step.sessionId, staffId });
        setBusy(false);
        if (r.ok) {
            setMessage(null);
            setStep({ kind: "shop", sessionId: step.sessionId, name: String(r.json.name) });
        } else if (r.status === 410 || r.status === 429) {
            reset(String(r.json.error));
        } else {
            setMessage(String(r.json.error ?? "That didn't work."));
        }
    }

    function change(sku: string, delta: number, max: number) {
        touch();
        setCart((c) => {
            const next = Math.max(0, Math.min(max, Math.min(20, (c[sku] ?? 0) + delta)));
            const copy = { ...c };
            if (next === 0) delete copy[sku];
            else copy[sku] = next;
            return copy;
        });
    }

    async function onDone() {
        if (step.kind !== "shop") return;
        setBusy(true);
        setMessage(null);
        touch();
        const lines = Object.entries(cart).map(([sku, quantity]) => ({ sku, quantity }));
        const r = await post("/api/kiosk/take", { sessionId: step.sessionId, lines });
        setBusy(false);
        if (r.ok) setStep({ kind: "done", sessionId: step.sessionId, name: step.name, receipt: r.json as unknown as Receipt });
        else if (r.status === 410) reset(String(r.json.error));
        else setMessage(String(r.json.error ?? "That couldn't be recorded."));
    }

    // The person saw the receipt and it's wrong: hand the whole take back. A failed try leaves the
    // receipt up with the error, so they can try once more or walk away.
    async function onUndo() {
        if (step.kind !== "done") return;
        setBusy(true);
        setMessage(null);
        const r = await post("/api/kiosk/undo", { sessionId: step.sessionId });
        if (r.ok) reset("Undone. Nothing was added to your statement.", true);
        else {
            setBusy(false);
            setMessage(String(r.json.error ?? "That couldn't be undone."));
        }
    }

    async function onCancel() {
        if (step.kind === "shop" || step.kind === "enrol") await post("/api/kiosk/cancel", { sessionId: step.sessionId });
        reset();
    }

    const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
    const cartTotal = items.reduce((sum, i) => sum + (cart[i.sku] ?? 0) * (i.unitPrice ?? 0), 0);

    return (
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", padding: 24, gap: 20 }}>
            <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Snowflake size={28} aria-hidden />
                <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 20, fontWeight: 700 }}>{kioskName}</div>
                    <div style={{ color: "var(--text-secondary)", fontSize: 14 }}>{locationName}</div>
                </div>
                {cameraEnabled && <div style={{ width: 160 }}><WebcamFeed /></div>}
            </header>

            {message && (
                <div role={messageOk ? "status" : "alert"} className="glass-card" style={{ padding: 16, borderColor: messageOk ? "var(--accent-emerald)" : "var(--accent-amber)", fontSize: 18 }}>
                    {message}
                </div>
            )}

            {(step.kind === "idle" || step.kind === "checking") && (
                <main style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, textAlign: "center" }}>
                    <h1 style={{ fontSize: 44, fontWeight: 800, margin: 0 }}>
                        {step.kind === "checking" ? "One moment…" : "Tap your staff pass"}
                    </h1>
                    <p style={{ fontSize: 20, color: "var(--text-secondary)", margin: 0 }}>
                        Hold it against the reader, then choose what you take.
                    </p>
                    {catalogError && <p style={{ color: "var(--accent-rose)" }}>The item list didn&apos;t load: {catalogError}</p>}
                    <input
                        ref={readerRef}
                        aria-label="Pass reader"
                        data-testid="badge-reader"
                        inputMode="none"
                        autoComplete="off"
                        onKeyDown={onReaderKey}
                        style={{ position: "absolute", opacity: 0, width: 1, height: 1, left: -100 }}
                    />
                </main>
            )}

            {step.kind === "enrol" && (
                <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <form onSubmit={onEnrol} className="glass-card" style={{ width: "100%", maxWidth: 520, padding: 32, display: "grid", gap: 16 }}>
                        <h1 style={{ fontSize: 30, fontWeight: 700, margin: 0 }}>First time with this pass</h1>
                        <p style={{ color: "var(--text-secondary)", margin: 0, fontSize: 18 }}>
                            Enter your staff ID once. Next time, a tap is enough.
                        </p>
                        <label htmlFor="staffId" style={{ fontWeight: 600 }}>Staff ID</label>
                        <input
                            id="staffId"
                            className="input-dark"
                            value={staffId}
                            onChange={(e) => { setStaffId(e.target.value); touch(); }}
                            autoComplete="off"
                            autoFocus
                            maxLength={64}
                            style={{ fontSize: 24, minHeight: 60 }}
                        />
                        <div style={{ display: "flex", gap: 12 }}>
                            <button type="button" className="btn-secondary" onClick={onCancel} style={{ flex: 1, minHeight: 56, fontSize: 18 }}>Cancel</button>
                            <button className="btn-primary" disabled={busy || !staffId.trim()} style={{ flex: 2, minHeight: 56, fontSize: 18 }}>
                                {busy ? "Checking…" : "Link my pass"}
                            </button>
                        </div>
                    </form>
                </main>
            )}

            {step.kind === "shop" && (
                <main style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
                    <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Hi {step.name}. What are you taking?</h1>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
                        {items.map((i) => {
                            const n = cart[i.sku] ?? 0;
                            return (
                                <div key={i.sku} className="glass-card" style={{ padding: 16, display: "grid", gap: 8 }}>
                                    <div style={{ fontWeight: 700, fontSize: 18 }}>{i.name}</div>
                                    <div style={{ color: "var(--text-secondary)" }}>{formatMoney(i.unitPrice, currency)}</div>
                                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                                        <button aria-label={`One less ${i.name}`} className="btn-secondary" onClick={() => change(i.sku, -1, i.available)} disabled={n === 0} style={{ minWidth: 56, minHeight: 56 }}><Minus /></button>
                                        <span style={{ fontSize: 24, fontWeight: 700, minWidth: 32, textAlign: "center" }} aria-live="polite">{n}</span>
                                        <button aria-label={`One more ${i.name}`} className="btn-primary" onClick={() => change(i.sku, 1, i.available)} disabled={n >= i.available} style={{ minWidth: 56, minHeight: 56 }}><Plus /></button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    <footer style={{ marginTop: "auto", display: "flex", gap: 12, alignItems: "center" }}>
                        <button className="btn-secondary" onClick={onCancel} style={{ minHeight: 64, fontSize: 18, padding: "0 24px" }}>Cancel</button>
                        <div style={{ flex: 1, textAlign: "right", fontSize: 20 }}>
                            {cartCount} item{cartCount === 1 ? "" : "s"} · {formatMoney(cartTotal, currency)}
                        </div>
                        <button className="btn-primary" onClick={onDone} disabled={busy || cartCount === 0} style={{ minHeight: 64, fontSize: 20, padding: "0 32px" }}>
                            {busy ? "Saving…" : "Done"}
                        </button>
                    </footer>
                </main>
            )}

            {step.kind === "done" && (
                <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div className="glass-card" style={{ width: "100%", maxWidth: 520, padding: 32, display: "grid", gap: 12 }}>
                        <h1 style={{ fontSize: 30, fontWeight: 700, margin: 0 }}>Thanks, {step.name}</h1>
                        {step.receipt.lines.map((l) => (
                            <div key={l.sku} style={{ display: "flex", justifyContent: "space-between", fontSize: 18 }}>
                                <span>{l.quantity} × {l.name}</span>
                                <span>{formatMoney(l.amount, currency)}</span>
                            </div>
                        ))}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, fontSize: 22, fontWeight: 700, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
                            <span>Added to your monthly statement</span>
                            <span data-testid="receipt-total">{formatMoney(step.receipt.total, currency)}</span>
                        </div>
                        <div style={{ display: "flex", gap: 12 }}>
                            <button className="btn-secondary" onClick={onUndo} disabled={busy} style={{ flex: 1, minHeight: 56, fontSize: 18 }}>
                                {busy ? "Undoing…" : "Undo"}
                            </button>
                            <button className="btn-primary" onClick={() => reset()} disabled={busy} style={{ flex: 1, minHeight: 56, fontSize: 18 }}>Finish</button>
                        </div>
                    </div>
                </main>
            )}
        </div>
    );
}

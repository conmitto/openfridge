"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Minus, Plus, Snowflake } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { BadgeBuffer } from "@/lib/badgeBuffer";
import useFaceDetection from "./useFaceDetection";
import type { WebcamFeedHandle } from "./WebcamFeed";
import { fitCart, namesFor } from "./basket";

const WebcamFeed = dynamic(() => import("./WebcamFeed"), { ssr: false });
const CardPayment = dynamic(() => import("./CardPayment"), { ssr: false });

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

// A pass session has a person from the tap on. A card basket has no session until it is paid for.
type Step =
    | { kind: "idle" }
    | { kind: "checking" }
    | { kind: "enrol"; sessionId: string }
    | { kind: "shop"; mode: "pass"; sessionId: string; name: string }
    | { kind: "shop"; mode: "card" }
    | { kind: "shop"; mode: "free"; sessionId: string }
    | { kind: "pay"; sessionId: string; clientSecret: string; total: number }
    | { kind: "recording"; sessionId: string }
    | { kind: "done"; sessionId: string; name: string | null; paid: boolean; free: boolean; receipt: Receipt };

const SHOP_IDLE_MS = 60_000;
const PAY_IDLE_MS = 180_000;
const RECEIPT_MS = 8_000;
const OFFLINE_RETRY_MS = 30_000;

export default function KioskScreen({
    kioskName, locationName, currency, passesEnabled, freeEnabled = false, nonprofit = false, cardKey, cameraEnabled, items, catalogError, keyRefused = false,
}: {
    kioskName: string;
    locationName: string;
    currency: string;
    passesEnabled: boolean;
    /** Anyone may take without paying; the take is recorded against the fridge's guests. */
    freeEnabled?: boolean;
    nonprofit?: boolean;
    /** The Stripe publishable key when card payments are on and set up, else null. */
    cardKey: string | null;
    cameraEnabled: boolean;
    items: Item[];
    catalogError: string | null;
    keyRefused?: boolean;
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
    const webcam = useRef<WebcamFeedHandle>(null);
    const video = useRef<HTMLVideoElement | null>(null);
    const { faceDetected } = useFaceDetection(video, cameraEnabled && step.kind === "idle");

    // The camera's <video> mounts after the feed loads; hand it to the face detector when it does.
    useEffect(() => {
        if (!cameraEnabled) return;
        const t = setInterval(() => { video.current = webcam.current?.getVideoElement() ?? null; }, 500);
        return () => clearInterval(t);
    }, [cameraEnabled]);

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
        if (step.kind !== "idle" || !passesEnabled) return;
        const focus = () => readerRef.current?.focus({ preventScroll: true });
        focus();
        const t = setInterval(focus, 1000);
        return () => clearInterval(t);
    }, [step.kind, passesEnabled]);

    // Walk away mid-shop and the screen goes back to waiting for a pass.
    useEffect(() => {
        if (step.kind !== "shop" && step.kind !== "enrol" && step.kind !== "pay") return;
        const limit = step.kind === "pay" ? PAY_IDLE_MS : SHOP_IDLE_MS;
        const t = setInterval(() => {
            if (Date.now() - lastTouch.current > limit) {
                if ("sessionId" in step) void post("/api/kiosk/cancel", { sessionId: step.sessionId });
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

    // The shelf reloaded mid-shop: drop what is gone and cap what ran low.
    useEffect(() => {
        setCart((c) => {
            const next = fitCart(c, items);
            return Object.keys(next).length === Object.keys(c).length && Object.entries(next).every(([k, v]) => c[k] === v) ? c : next;
        });
    }, [items]);

    // The item list didn't load: keep asking, so the fridge comes back on its own.
    useEffect(() => {
        if (!catalogError || step.kind !== "idle") return;
        const t = setInterval(() => router.refresh(), OFFLINE_RETRY_MS);
        return () => clearInterval(t);
    }, [catalogError, step.kind, router]);

    async function onTap(badge: string) {
        setStep({ kind: "checking" });
        setMessage(null);
        touch();
        const r = await post("/api/kiosk/tap", { badge });
        if (r.ok && r.json.kind === "person") setStep({ kind: "shop", mode: "pass", sessionId: String(r.json.sessionId), name: String(r.json.name) });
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
            setStep({ kind: "shop", mode: "pass", sessionId: step.sessionId, name: String(r.json.name) });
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

    function startCard() {
        setMessage(null);
        touch();
        setStep({ kind: "shop", mode: "card" });
    }

    async function startFree() {
        setStep({ kind: "checking" });
        setMessage(null);
        touch();
        const r = await post("/api/kiosk/free", {});
        if (r.ok) setStep({ kind: "shop", mode: "free", sessionId: String(r.json.sessionId) });
        else reset(String(r.json.error ?? "That didn't work. Try again."));
    }

    // Dock Optimizer said no (sold out, gone, repriced): say it with item names, and reload the
    // shelf so the basket can be fixed against what is really there.
    function refused(error: string) {
        setMessage(namesFor(error, items));
        router.refresh();
    }

    async function onDone() {
        if (step.kind !== "shop") return;
        setBusy(true);
        setMessage(null);
        touch();
        const lines = Object.entries(cart).map(([sku, quantity]) => ({ sku, quantity }));
        if (step.mode === "card") {
            // The server prices the basket and opens a payment for exactly that.
            const r = await post("/api/kiosk/card", { lines });
            setBusy(false);
            if (r.ok) setStep({ kind: "pay", sessionId: String(r.json.sessionId), clientSecret: String(r.json.clientSecret), total: Number(r.json.total) });
            else refused(String(r.json.error ?? "The card payment couldn't be started."));
            return;
        }
        const r = await post("/api/kiosk/take", { sessionId: step.sessionId, lines });
        setBusy(false);
        if (r.ok) setStep({ kind: "done", sessionId: step.sessionId, name: step.mode === "pass" ? step.name : null, paid: false, free: step.mode === "free", receipt: r.json as unknown as Receipt });
        else if (r.status === 410) reset(String(r.json.error));
        else refused(String(r.json.error ?? "That couldn't be recorded."));
    }

    // Stripe says the card went through: record the take. Retried a few times, because the money has
    // been taken and a lost reply must not leave the person without their receipt.
    async function onPaid() {
        if (step.kind !== "pay") return;
        const sessionId = step.sessionId;
        setStep({ kind: "recording", sessionId });
        setMessage(null);
        for (let attempt = 0; attempt < 4; attempt++) {
            const r = await post("/api/kiosk/card/confirm", { sessionId });
            if (r.ok) {
                setStep({ kind: "done", sessionId, name: null, paid: true, free: false, receipt: r.json as unknown as Receipt });
                return;
            }
            if (!r.json.retry) return reset(String(r.json.error ?? "That couldn't be recorded. Ask the facility manager."));
            await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
        }
        reset("Your payment went through but the receipt didn't load. Ask the facility manager.");
    }

    async function onPayBack() {
        if (step.kind !== "pay") return;
        await post("/api/kiosk/cancel", { sessionId: step.sessionId });
        setStep({ kind: "shop", mode: "card" });
    }

    // The person saw the receipt and it's wrong: hand the whole take back. A failed try leaves the
    // receipt up with the error, so they can try once more or walk away.
    async function onUndo() {
        if (step.kind !== "done") return;
        setBusy(true);
        setMessage(null);
        const r = await post("/api/kiosk/undo", { sessionId: step.sessionId });
        if (r.ok) reset(step.paid ? "Undone. Your card has been refunded." : step.free ? "Undone." : "Undone. Nothing was added to your statement.", true);
        else {
            setBusy(false);
            setMessage(String(r.json.error ?? "That couldn't be undone."));
        }
    }

    async function onCancel() {
        if ((step.kind === "shop" || step.kind === "enrol") && "sessionId" in step) await post("/api/kiosk/cancel", { sessionId: step.sessionId });
        reset();
    }

    const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
    const cartTotal = items.reduce((sum, i) => sum + (cart[i.sku] ?? 0) * (i.unitPrice ?? 0), 0);
    const cardMode = step.kind === "shop" && step.mode === "card";
    const freeMode = step.kind === "shop" && step.mode === "free";
    const passWord = nonprofit ? "pass" : "staff pass";
    const headline = keyRefused ? "This fridge is closed" : catalogError ? "This fridge is offline"
        : passesEnabled ? `Tap your ${passWord}` : freeEnabled ? "Take what you need" : "Take what you like";
    const subline = keyRefused ? "Please tell the facility manager: it needs a new Dock Optimizer key."
        : catalogError ? "It will come back by itself. Please try again in a minute."
        : passesEnabled ? "Hold it against the reader, then choose what you take."
        : freeEnabled ? "Choose your items, then tap Done." : "Choose your items, then pay by card.";

    return (
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", padding: 24, gap: 20 }}>
            <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Snowflake size={28} aria-hidden />
                <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 20, fontWeight: 700 }}>{kioskName}</div>
                    {locationName !== kioskName && <div style={{ color: "var(--text-secondary)", fontSize: 14 }}>{locationName}</div>}
                </div>
                {cameraEnabled && <div style={{ width: 160 }}><WebcamFeed ref={webcam} /></div>}
            </header>

            {message && (
                <div role={messageOk ? "status" : "alert"} className="glass-card" style={{ padding: 16, borderColor: messageOk ? "var(--accent-emerald)" : "var(--accent-amber)", fontSize: 18 }}>
                    {message}
                </div>
            )}

            {(step.kind === "idle" || step.kind === "checking") && (
                <main style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, textAlign: "center" }}>
                    {faceDetected && step.kind === "idle" && (
                        <p role="status" style={{ fontSize: 28, fontWeight: 700, color: "var(--accent-emerald)", margin: 0 }}>Hello!</p>
                    )}
                    <h1 style={{ fontSize: 44, fontWeight: 800, margin: 0 }}>
                        {step.kind === "checking" ? "One moment…" : headline}
                    </h1>
                    <p style={{ fontSize: 20, color: "var(--text-secondary)", margin: 0 }}>
                        {subline}
                    </p>
                    {step.kind === "idle" && !catalogError && !keyRefused && (freeEnabled || cardKey) && (
                        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center", marginTop: 16 }}>
                            {freeEnabled && (
                                <button className={passesEnabled ? "btn-secondary" : "btn-primary"} onClick={startFree} style={{ minHeight: 64, fontSize: 20, padding: "0 40px" }}>
                                    {passesEnabled ? "No pass? Take what you need" : "Start"}
                                </button>
                            )}
                            {cardKey && (
                                <button className={passesEnabled || freeEnabled ? "btn-secondary" : "btn-primary"} onClick={startCard} style={{ minHeight: 64, fontSize: 20, padding: "0 40px" }}>
                                    {passesEnabled ? "No pass? Pay by card" : freeEnabled ? "Pay by card" : "Start"}
                                </button>
                            )}
                        </div>
                    )}
                    {catalogError && <p style={{ color: "var(--text-secondary)", fontSize: 14 }}>The item list didn&apos;t load: {catalogError}</p>}
                    {passesEnabled && <input
                        ref={readerRef}
                        aria-label="Pass reader"
                        data-testid="badge-reader"
                        inputMode="none"
                        autoComplete="off"
                        onKeyDown={onReaderKey}
                        style={{ position: "absolute", opacity: 0, width: 1, height: 1, left: -100 }}
                    />}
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
                    <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>{step.mode === "pass" ? `Hi ${step.name}. What are you taking?` : "What are you taking?"}</h1>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
                        {items.map((i) => {
                            const n = cart[i.sku] ?? 0;
                            // A card can't pay for something with no price.
                            const max = cardMode && i.unitPrice === null ? 0 : i.available;
                            return (
                                <div key={i.sku} className="glass-card" style={{ padding: 16, display: "grid", gap: 8 }}>
                                    <div style={{ fontWeight: 700, fontSize: 18 }}>{i.name}</div>
                                    {!freeMode && <div style={{ color: "var(--text-secondary)" }}>
                                        {cardMode && i.unitPrice === null ? "Not sold by card" : formatMoney(i.unitPrice, currency)}
                                    </div>}
                                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                                        <button aria-label={`One less ${i.name}`} className="btn-secondary" onClick={() => change(i.sku, -1, max)} disabled={n === 0} style={{ minWidth: 56, minHeight: 56 }}><Minus /></button>
                                        <span style={{ fontSize: 24, fontWeight: 700, minWidth: 32, textAlign: "center" }} aria-live="polite">{n}</span>
                                        <button aria-label={`One more ${i.name}`} className="btn-primary" onClick={() => change(i.sku, 1, max)} disabled={n >= max} style={{ minWidth: 56, minHeight: 56 }}><Plus /></button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    <footer style={{ marginTop: "auto", display: "flex", gap: 12, alignItems: "center" }}>
                        <button className="btn-secondary" onClick={onCancel} style={{ minHeight: 64, fontSize: 18, padding: "0 24px" }}>Cancel</button>
                        <div style={{ flex: 1, textAlign: "right", fontSize: 20 }}>
                            {cartCount} item{cartCount === 1 ? "" : "s"}{freeMode ? "" : ` · ${formatMoney(cartTotal, currency)}`}
                        </div>
                        <button className="btn-primary" onClick={onDone} disabled={busy || cartCount === 0} style={{ minHeight: 64, fontSize: 20, padding: "0 32px" }}>
                            {busy ? (cardMode ? "One moment…" : "Saving…") : cardMode ? "Pay" : "Done"}
                        </button>
                    </footer>
                </main>
            )}

            {step.kind === "pay" && cardKey && (
                <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <CardPayment publishableKey={cardKey} clientSecret={step.clientSecret} total={step.total} currency={currency}
                        onPaid={onPaid} onCancel={onPayBack} touch={touch} />
                </main>
            )}

            {step.kind === "recording" && (
                <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <h1 style={{ fontSize: 36, fontWeight: 700, margin: 0 }}>Paid. One moment…</h1>
                </main>
            )}

            {step.kind === "done" && (
                <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div className="glass-card" style={{ width: "100%", maxWidth: 520, padding: 32, display: "grid", gap: 12 }}>
                        <h1 style={{ fontSize: 30, fontWeight: 700, margin: 0 }}>{step.name ? `Thanks, ${step.name}` : "Thanks"}</h1>
                        {step.receipt.lines.map((l) => (
                            <div key={l.sku} style={{ display: "flex", justifyContent: "space-between", fontSize: 18 }}>
                                <span>{l.quantity} × {l.name}</span>
                                {!step.free && <span>{formatMoney(l.amount, currency)}</span>}
                            </div>
                        ))}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, fontSize: 22, fontWeight: 700, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
                            <span>{step.paid ? "Paid by card" : step.free ? "Nothing to pay" : "Added to your monthly statement"}</span>
                            {!step.free && <span data-testid="receipt-total">{formatMoney(step.receipt.total, currency)}</span>}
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

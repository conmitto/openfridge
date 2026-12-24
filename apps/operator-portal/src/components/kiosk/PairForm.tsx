"use client";

import { useState } from "react";

export default function PairForm() {
    const [code, setCode] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const res = await fetch("/api/kiosk/pair", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code }),
        });
        if (res.ok) {
            window.location.href = "/kiosk";
            return;
        }
        setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work.");
        setBusy(false);
    }

    return (
        <form onSubmit={submit} className="glass-card" style={{ width: "100%", maxWidth: 460, padding: 32, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>Pair this screen</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                On the Open Fridge Kiosks page, make a pairing code for this kiosk and type it here.
            </p>
            <label htmlFor="pairCode" style={{ fontWeight: 600 }}>Pairing code</label>
            <input
                id="pairCode"
                className="input-dark"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={12}
                style={{ fontSize: 28, letterSpacing: "0.2em", textAlign: "center", minHeight: 60 }}
            />
            {error && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>{error}</p>}
            <button className="btn-primary" disabled={busy || code.length < 8} style={{ minHeight: 56, fontSize: 18 }}>
                {busy ? "Pairing…" : "Pair"}
            </button>
        </form>
    );
}

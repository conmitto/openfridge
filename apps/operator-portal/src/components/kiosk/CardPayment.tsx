"use client";

import { useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { formatMoney } from "@/lib/money";

// One Stripe.js load per publishable key for the life of the page.
const loaded = new Map<string, Promise<Stripe | null>>();
const stripeFor = (key: string) => {
    if (!loaded.has(key)) loaded.set(key, loadStripe(key));
    return loaded.get(key)!;
};

const appearance = {
    theme: "night" as const,
    variables: {
        colorPrimary: "#3b82f6",
        colorBackground: "#0f172a",
        colorText: "#e2e8f0",
        colorDanger: "#ef4444",
        fontFamily: "Inter, system-ui, sans-serif",
        borderRadius: "12px",
        fontSizeBase: "18px",
    },
};

/** The card form for one PaymentIntent. Calls onPaid once Stripe says the payment succeeded. */
export default function CardPayment(props: {
    publishableKey: string;
    clientSecret: string;
    total: number;
    currency: string;
    onPaid: () => void;
    onCancel: () => void;
    touch: () => void;
}) {
    return (
        <Elements stripe={stripeFor(props.publishableKey)} options={{ clientSecret: props.clientSecret, appearance }}>
            <PayForm {...props} />
        </Elements>
    );
}

function PayForm({ total, currency, onPaid, onCancel, touch }: Parameters<typeof CardPayment>[0]) {
    const stripe = useStripe();
    const elements = useElements();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ready, setReady] = useState(false);

    async function pay(e: React.FormEvent) {
        e.preventDefault();
        if (!stripe || !elements) return;
        setBusy(true);
        setError(null);
        touch();
        // No redirect: the kiosk stays on this page and records the take itself.
        const { error: err, paymentIntent } = await stripe.confirmPayment({ elements, redirect: "if_required" });
        if (err) {
            setError(err.message ?? "The card was declined.");
            setBusy(false);
        } else if (paymentIntent?.status === "succeeded") {
            onPaid();
        } else {
            setError("The payment didn't go through. Try again.");
            setBusy(false);
        }
    }

    return (
        <form onSubmit={pay} className="glass-card" style={{ width: "100%", maxWidth: 560, padding: 32, display: "grid", gap: 20 }} onChange={touch}>
            <h1 style={{ fontSize: 30, fontWeight: 700, margin: 0 }}>Pay {formatMoney(total, currency)}</h1>
            {!ready && <p role="status" style={{ color: "var(--text-secondary)", margin: 0, fontSize: 18 }}>Loading the card form…</p>}
            <PaymentElement
                // A shared screen: no Link sign-up asking for an email and phone, and no saved details.
                options={{ layout: "tabs", wallets: { link: "never" } }} onReady={() => setReady(true)}
                onLoadError={() => setError("The card form didn't load. Go back and try again.")} />
            {error && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0, fontSize: 18 }}>{error}</p>}
            <div style={{ display: "flex", gap: 12 }}>
                <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy} style={{ flex: 1, minHeight: 56, fontSize: 18 }}>Back</button>
                <button className="btn-primary" disabled={busy || !stripe || !ready} style={{ flex: 2, minHeight: 56, fontSize: 18 }}>
                    {busy ? "Paying…" : `Pay ${formatMoney(total, currency)}`}
                </button>
            </div>
        </form>
    );
}

import "server-only";
import Stripe from "stripe";

let _stripe: Stripe | null = null;

/**
 * Server-only Stripe client. The key is trimmed because a key pasted into an env var with a
 * trailing newline makes every call fail with Stripe's generic "connection to Stripe" error, which
 * is what production hit on 2026-12-23.
 */
export function getStripe(): Stripe {
    if (!_stripe) {
        const key = process.env.STRIPE_SECRET_KEY?.trim();
        if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
        _stripe = new Stripe(key);
    }
    return _stripe;
}

/**
 * The publishable key, read at request time and handed to the kiosk page as a prop, so one
 * container image works with any Stripe account (a NEXT_PUBLIC_ variable is baked in at build).
 */
export function stripePublishableKey(): string | null {
    const key = (process.env.STRIPE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)?.trim();
    return key && key.startsWith("pk_") ? key : null;
}

export const stripeConfigured = () => !!process.env.STRIPE_SECRET_KEY?.trim() && !!stripePublishableKey();

/** Refunds a card session's payment in full, once: the key makes a retry a replay. */
export async function refundCard(s: { idempotencyKey: string; paymentIntentId: string | null }): Promise<boolean> {
    if (!s.paymentIntentId) return true;
    try {
        await getStripe().refunds.create({ payment_intent: s.paymentIntentId }, { idempotencyKey: `${s.idempotencyKey}-refund` });
        return true;
    } catch (err) {
        console.error(`[card] refund of ${s.paymentIntentId} failed:`, err instanceof Error ? err.message : err);
        return false;
    }
}

/**
 * A basket abandoned before paying: the PaymentIntent is cancelled so it can't be paid later.
 * Answers "paid" when it had already gone through, so the caller records it instead.
 */
export async function cancelCardPayment(paymentIntentId: string): Promise<"cancelled" | "paid" | "unknown"> {
    const stripe = getStripe();
    try {
        await stripe.paymentIntents.cancel(paymentIntentId);
        return "cancelled";
    } catch {
        try {
            const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
            return pi.status === "succeeded" ? "paid" : pi.status === "canceled" ? "cancelled" : "unknown";
        } catch {
            return "unknown"; // Stripe unreachable; confirmCard still records a paid one if called.
        }
    }
}

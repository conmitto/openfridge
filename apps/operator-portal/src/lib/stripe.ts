import Stripe from "stripe";

let _stripe: Stripe | null = null;

/**
 * Server-only Stripe client. The key is trimmed because a key pasted into an
 * env var with a trailing newline makes every call fail with Stripe's generic
 * "connection to Stripe" error, which is what production hit on 2026-12-23.
 */
export function getStripe(): Stripe {
    if (!_stripe) {
        const key = process.env.STRIPE_SECRET_KEY?.trim();
        if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
        _stripe = new Stripe(key);
    }
    return _stripe;
}

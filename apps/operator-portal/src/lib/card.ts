import "server-only";
import { db } from "./db";
import { dockCall, type Catalog, type TakeResult } from "./dock";
import { currencyOf, priceBasket, toMinorUnits } from "./money";
import { decryptSecret, randomToken } from "./secrets";
import { getStripe, refundCard, stripeConfigured } from "./stripe";
import { openLock, type LockResult } from "./lock";
import { endOpenSessions, isStillSaving, parseLines } from "./tap";

// Pay by card: anyone at the fridge picks items, pays at the screen, and the take is recorded in
// Dock Optimizer against the location's "paid at" person with the PaymentIntent as its reference.
// The basket is priced here from Dock Optimizer's catalog and stored on the session; the payment
// and the take both come from that stored basket, never from what the screen sends later.

const CARD_SESSION_MINUTES = 5;

type KioskForCard = {
    id: string; name: string; doKeyCipher: string;
    org: { currency: string; cardEnabled: boolean; lockEnabled: boolean };
};

export type CardStart =
    | { kind: "pay"; sessionId: string; clientSecret: string; total: number; currency: string }
    | { kind: "error"; status: number; message: string };

export async function startCard(kiosk: KioskForCard, rawLines: unknown): Promise<CardStart> {
    if (!kiosk.org.cardEnabled) return { kind: "error", status: 403, message: "Card payments aren't on for this fridge." };
    if (!stripeConfigured()) return { kind: "error", status: 503, message: "Card payments aren't set up yet. Ask the facility manager." };
    const lines = parseLines(rawLines);
    if (typeof lines === "string") return { kind: "error", status: 400, message: lines };

    const key = decryptSecret(kiosk.doKeyCipher);
    const catalog = await dockCall<Catalog>(key, "GET", "/api/v1/kiosk/catalog");
    if (!catalog.data) return { kind: "error", status: 502, message: "Couldn't check prices. Try again." };
    const priced = priceBasket(catalog.data.items, lines);
    if (typeof priced === "string") return { kind: "error", status: 409, message: priced };
    const currency = currencyOf(catalog.data.currency, kiosk.org.currency);

    // One person at the fridge at a time, as with a tap. A basket someone paid for but whose
    // screen moved on is recorded now rather than left paid and unrecorded.
    for (const paid of await endOpenSessions(kiosk.id)) await confirmCard(kiosk, paid);
    const s = await db.tapSession.create({
        data: {
            // The charged prices go with the basket, so the take records what the card paid.
            kioskId: kiosk.id, status: "open", mode: "card", takeLines: JSON.stringify(priced.lines), total: priced.total,
            idempotencyKey: `of-${randomToken(18)}`, expiresAt: new Date(Date.now() + CARD_SESSION_MINUTES * 60_000),
        },
    });

    try {
        const pi = await getStripe().paymentIntents.create({
            amount: toMinorUnits(priced.total, currency),
            currency: currency.toLowerCase(),
            // Cards only (Apple Pay and Google Pay are cards). Bank debits, pay-later and Link's saved
            // details redirect away or ask for an email, which doesn't suit a shared screen.
            payment_method_types: ["card"],
            description: kiosk.name,
            metadata: { kioskId: kiosk.id, sessionId: s.id },
        }, { idempotencyKey: `${s.idempotencyKey}-pi` });
        await db.tapSession.update({ where: { id: s.id }, data: { paymentIntentId: pi.id } });
        return { kind: "pay", sessionId: s.id, clientSecret: pi.client_secret!, total: priced.total, currency };
    } catch (err) {
        await db.tapSession.update({ where: { id: s.id }, data: { status: "cancelled", endedAt: new Date() } });
        const message = err instanceof Error ? err.message : String(err);
        console.error("[card] payment could not be started:", message);
        // Stripe refuses tiny amounts; say so in words a person at the fridge can act on.
        if (/amount must be at least/i.test(message)) return { kind: "error", status: 400, message: "That's below the smallest card payment. Add something." };
        return { kind: "error", status: 502, message: "The card payment couldn't be started. Try again." };
    }
}

export type CardConfirm =
    | { kind: "taken"; result: TakeResult; lock: LockResult | null }
    | { kind: "error"; status: number; message: string; retry?: boolean };

/**
 * Called by the screen once Stripe says the card went through. Checks that with Stripe, then
 * records the take. The take's idempotency key is the session's, so a second confirm (a retry, a
 * double tap) replays the first take instead of recording another.
 */
export async function confirmCard(kiosk: KioskForCard, sessionId: string): Promise<CardConfirm> {
    const s = await db.tapSession.findFirst({ where: { id: sessionId, kioskId: kiosk.id, mode: "card" } });
    if (!s || !s.paymentIntentId || !s.takeLines) return { kind: "error", status: 410, message: "That payment isn't here any more. Ask the facility manager." };
    if (s.status === "refunded") return { kind: "error", status: 409, message: "That payment was refunded." };

    const stripe = getStripe();
    const pi = await stripe.paymentIntents.retrieve(s.paymentIntentId);
    if (pi.metadata?.sessionId !== s.id || pi.metadata?.kioskId !== kiosk.id) return { kind: "error", status: 400, message: "That payment belongs to another screen." };
    if (pi.status !== "succeeded") return { kind: "error", status: 402, message: "The payment hasn't gone through." };

    // Money has been taken from here on, so the take is recorded whatever the session's state
    // (a pass tapped mid-payment cancels open sessions, but not this one's charge).
    // Each line carries the unit price the card was charged, so Dock Optimizer can record that
    // rather than a list price that changed since the basket was priced.
    const charged = JSON.parse(s.takeLines) as { sku: string; quantity: number; unitPrice?: number }[];
    const res = await dockCall<TakeResult>(decryptSecret(kiosk.doKeyCipher), "POST", "/api/v1/kiosk/takes",
        { consumerId: 0, lines: charged, payment: { reference: pi.id, provider: "stripe" }, identifiedBy: "none" },
        { "Idempotency-Key": s.idempotencyKey });

    if ((res.status === 200 || res.status === 201) && res.data) {
        const firstTime = s.status !== "taken";
        if (firstTime) {
            await db.tapSession.update({ where: { id: s.id }, data: { status: "taken", takeId: res.data.takeId, total: res.data.total, endedAt: new Date() } });
        }
        if (toMinorUnits(res.data.total, pi.currency) !== pi.amount) {
            console.warn(`[card] ${pi.id}: charged ${pi.amount} ${pi.currency}, Dock Optimizer recorded ${res.data.total}`);
        }
        const lock = firstTime && kiosk.org.lockEnabled ? await openLock(kiosk) : null;
        return { kind: "taken", result: asCharged(res.data, charged), lock };
    }
    if (isStillSaving(res)) return { kind: "error", status: 503, message: "Still saving. Tap to try again.", retry: true };

    // Refused outright (the stock went in the meantime): the person paid for nothing, so the
    // payment goes back at once.
    if (await refundCard(s)) {
        await db.tapSession.update({ where: { id: s.id }, data: { status: "refunded", endedAt: new Date() } });
        return { kind: "error", status: 409, message: `${res.error ?? "That couldn't be recorded."} Your card has been refunded.` };
    }
    return { kind: "error", status: 502, message: "That couldn't be recorded, and the refund didn't go through. Ask the facility manager." };
}

/**
 * The receipt shows what the card paid. Until Dock Optimizer records the charged prices it may have
 * priced the take at a newer list price; the customer's receipt still has to match their card.
 */
export function asCharged(result: TakeResult, charged: { sku: string; quantity: number; unitPrice?: number }[]): TakeResult {
    if (charged.some((c) => c.unitPrice === undefined)) return result; // a basket from before prices were kept
    const lines = charged.map((c) => {
        const recorded = result.lines.find((l) => l.sku === c.sku);
        const amount = Math.round(c.unitPrice! * c.quantity * 10_000) / 10_000;
        return { sku: c.sku, name: recorded?.name ?? c.sku, quantity: c.quantity, unitPrice: c.unitPrice!, amount };
    });
    const total = Math.round(lines.reduce((t, l) => t + l.amount, 0) * 10_000) / 10_000;
    return { ...result, lines, total, unpricedUnits: 0 };
}

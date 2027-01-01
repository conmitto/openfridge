import "server-only";
import { db } from "./db";
import { dockCall, type ConsumerPage, type IdentifiedBy, type Person, type ReturnResult, type TakeResult } from "./dock";
import { badgeHash, decryptSecret, randomToken } from "./secrets";
import { cancelCardPayment, refundCard } from "./stripe";

// A tap session: pass tapped → (first time only) staff ID entered and the pass
// linked → items chosen → one take posted to Dock Optimizer. The browser holds
// only the session id; the badge number, its hash and every key stay here.

export const SESSION_MINUTES = 3;
const MAX_ENROL_ATTEMPTS = 3;
const MAX_LINKS_PER_KIOSK_PER_HOUR = 10;
const MAX_LINES = 50;
const MAX_QTY = 20;
// The receipt offers an undo while it is on screen (8 s); the server allows a little longer for a
// slow network, and no longer, so a pass left on the reader can't undo yesterday's take.
export const UNDO_MINUTES = 2;

type KioskForTap = { id: string; orgId: string; doKeyCipher: string; org: { staffKeyCipher: string | null } };

export type TapOutcome =
    | { kind: "person"; sessionId: string; name: string }
    | { kind: "enrol"; sessionId: string }
    | { kind: "error"; status: number; message: string };

export async function startTap(kiosk: KioskForTap, rawBadge: string): Promise<TapOutcome> {
    const hash = badgeHash(kiosk.orgId, rawBadge);
    if (!hash) return { kind: "error", status: 400, message: "That pass didn't read. Tap it again." };

    // One person at the fridge at a time: a new tap ends any open session.
    await endOpenSessions(kiosk.id);

    const found = await dockCall<Person>(decryptSecret(kiosk.doKeyCipher), "GET", `/api/v1/kiosk/consumers/by-badge/${hash}`);
    const expiresAt = new Date(Date.now() + SESSION_MINUTES * 60_000);

    if (found.status === 200 && found.data) {
        const s = await db.tapSession.create({
            data: {
                kioskId: kiosk.id, status: "open", consumerId: found.data.consumerId, consumerName: found.data.name,
                idempotencyKey: `of-${randomToken(18)}`, expiresAt,
            },
        });
        return { kind: "person", sessionId: s.id, name: found.data.name };
    }
    if (found.status === 404) {
        if (!kiosk.org.staffKeyCipher) {
            return { kind: "error", status: 409, message: "This pass isn't set up yet. Ask the facility manager." };
        }
        const s = await db.tapSession.create({
            data: { kioskId: kiosk.id, status: "enrolling", pendingBadge: hash, idempotencyKey: `of-${randomToken(18)}`, expiresAt },
        });
        return { kind: "enrol", sessionId: s.id };
    }
    return { kind: "error", status: 502, message: found.error ?? "Couldn't check that pass. Try again." };
}

export async function enrol(kiosk: KioskForTap, sessionId: string, rawStaffId: string): Promise<TapOutcome> {
    const staffId = (rawStaffId ?? "").trim();
    const s = await liveSession(kiosk.id, sessionId, "enrolling");
    if (!s || !s.pendingBadge) return { kind: "error", status: 410, message: "That took too long. Tap your pass again." };
    if (!staffId || staffId.length > 64) return { kind: "error", status: 400, message: "Enter your staff ID." };
    if (!kiosk.org.staffKeyCipher) return { kind: "error", status: 409, message: "Passes can't be set up here yet." };

    // Guessing staff IDs to bill someone else is the risk here, so attempts
    // are few per tap and new links are few per kiosk per hour. Every link is
    // listed for the facility manager, who can undo it.
    if (s.enrolAttempts >= MAX_ENROL_ATTEMPTS) {
        await end(s.id, "cancelled");
        return { kind: "error", status: 429, message: "Too many tries. Ask the facility manager to set up your pass." };
    }
    const recentLinks = await db.badgeLink.count({
        where: { kioskId: kiosk.id, linkedAt: { gt: new Date(Date.now() - 3_600_000) } },
    });
    if (recentLinks >= MAX_LINKS_PER_KIOSK_PER_HOUR) {
        return { kind: "error", status: 429, message: "This kiosk has set up a lot of passes this hour. Ask the facility manager." };
    }
    await db.tapSession.update({ where: { id: s.id }, data: { enrolAttempts: { increment: 1 } } });

    const staffKey = decryptSecret(kiosk.org.staffKeyCipher);
    const page = await dockCall<ConsumerPage>(staffKey, "GET", `/api/v1/consumers?externalStaffId=${encodeURIComponent(staffId)}&limit=2`);
    if (page.status !== 200 || !page.data) return { kind: "error", status: 502, message: page.error ?? "Couldn't check that staff ID." };

    const person = page.data.consumers.find((c) => c.externalStaffId.toLowerCase() === staffId.toLowerCase());
    // The same answer for "not on the list" and "no longer active", so the
    // screen doesn't confirm which staff IDs exist.
    if (!person || !person.isActive) return { kind: "error", status: 404, message: "That staff ID isn't on the list. Check it and try again." };
    if (person.hasBadge) return { kind: "error", status: 409, message: "That staff ID already has a pass. Ask the facility manager." };

    const link = await dockCall<{ consumerId: number; linked: boolean }>(staffKey, "PUT", `/api/v1/consumers/${person.id}/badge`, { badgeHash: s.pendingBadge });
    if (link.status !== 200) return { kind: "error", status: link.status === 409 ? 409 : 502, message: link.error ?? "Couldn't link that pass." };

    await db.$transaction([
        db.badgeLink.create({
            data: { orgId: kiosk.orgId, kioskId: kiosk.id, consumerId: person.id, externalStaffId: person.externalStaffId, consumerName: person.name },
        }),
        db.tapSession.update({
            where: { id: s.id },
            data: { status: "open", consumerId: person.id, consumerName: person.name, pendingBadge: null, expiresAt: new Date(Date.now() + SESSION_MINUTES * 60_000) },
        }),
    ]);
    return { kind: "person", sessionId: s.id, name: person.name };
}

export type TakeOutcome =
    | { kind: "taken"; result: TakeResult }
    | { kind: "error"; status: number; message: string; retry?: boolean };

export async function postTake(kiosk: KioskForTap, sessionId: string, rawLines: unknown): Promise<TakeOutcome> {
    const s = await db.tapSession.findFirst({ where: { id: sessionId, kioskId: kiosk.id } });
    if (!s || (s.status !== "open" && s.status !== "taken")) return { kind: "error", status: 410, message: "That took too long. Tap your pass again." };
    if (s.status === "open" && s.expiresAt < new Date() && !s.takeLines) {
        await end(s.id, "expired");
        return { kind: "error", status: 410, message: "That took too long. Tap your pass again." };
    }

    // The first cart sent is the one posted, every time this session retries.
    let lines: { sku: string; quantity: number }[];
    if (s.takeLines) {
        lines = JSON.parse(s.takeLines);
    } else {
        const parsed = parseLines(rawLines);
        if (typeof parsed === "string") return { kind: "error", status: 400, message: parsed };
        lines = parsed;
        const claimed = await db.tapSession.updateMany({ where: { id: s.id, takeLines: null }, data: { takeLines: JSON.stringify(lines) } });
        if (claimed.count === 0) lines = JSON.parse((await db.tapSession.findUniqueOrThrow({ where: { id: s.id } })).takeLines!);
    }

    const res = await dockCall<TakeResult>(decryptSecret(kiosk.doKeyCipher), "POST", "/api/v1/kiosk/takes",
        { consumerId: s.consumerId, lines, identifiedBy: identifiedBy(s) }, { "Idempotency-Key": s.idempotencyKey });

    if ((res.status === 200 || res.status === 201) && res.data) {
        await db.tapSession.update({
            where: { id: s.id },
            data: { status: "taken", takeId: res.data.takeId, total: res.data.total, endedAt: s.endedAt ?? new Date() },
        });
        return { kind: "taken", result: res.data };
    }
    if (isStillSaving(res)) {
        return { kind: "error", status: 503, message: "Still saving. Tap Done again.", retry: true };
    }
    // Refused outright (stock ran out, item gone): nothing was recorded, so the
    // cart may be changed and sent again under a fresh key.
    await db.tapSession.update({ where: { id: s.id }, data: { takeLines: null, idempotencyKey: `of-${randomToken(18)}` } });
    return { kind: "error", status: res.status === 422 ? 422 : 400, message: res.error ?? "That couldn't be recorded." };
}

/** No answer, a server error, or the same key still being worked on: try again with the same key. */
export function isStillSaving(res: { status: number; error: string | null }): boolean {
    return res.status === 0 || res.status >= 500 || (res.status === 409 && /in progress|still/i.test(res.error ?? ""));
}

/**
 * How the person was known, for Dock Optimizer's record of the take. A pass already linked is a
 * badge. A pass linked in this same session was vouched for only by the staff ID typed at the
 * screen, on trust, so the take says so.
 */
export function identifiedBy(s: { enrolAttempts: number; mode?: string }): IdentifiedBy {
    if (s.mode === "free") return "none"; // anyone at a free fridge: no one was identified
    return s.enrolAttempts > 0 ? "staff_id" : "badge";
}

export type UndoOutcome =
    | { kind: "undone"; result: ReturnResult }
    | { kind: "error"; status: number; message: string; retry?: boolean };

/**
 * "That's wrong, undo it" on the receipt: hands the whole take back in Dock Optimizer, which puts
 * the stock back and nets it off the person's statement. Only this kiosk's last take for this tap,
 * and only for a couple of minutes. The return's key is derived from the take's, so a retry after
 * a lost reply replays instead of returning twice.
 */
export async function undoTake(kiosk: KioskForTap, sessionId: string): Promise<UndoOutcome> {
    const s = await db.tapSession.findFirst({ where: { id: sessionId, kioskId: kiosk.id } });
    const gone = { kind: "error" as const, status: 410, message: "That can't be undone now. Ask the facility manager." };
    if (!s || !s.takeId || (s.status !== "taken" && s.status !== "undone")) return gone;
    if (!s.endedAt || s.endedAt.getTime() < Date.now() - UNDO_MINUTES * 60_000) return gone;

    const res = await dockCall<ReturnResult>(decryptSecret(kiosk.doKeyCipher), "POST", `/api/v1/kiosk/takes/${s.takeId}/returns`,
        { reason: "Undone on the kiosk" }, { "Idempotency-Key": `${s.idempotencyKey}-undo` });
    if ((res.status === 200 || res.status === 201) && res.data) {
        // A card sale gives the money back too. The stock is already back, so a failed refund is
        // retried by the same Undo: the return replays and the refund's key makes it happen once.
        if (!(await refundCard(s))) {
            return { kind: "error", status: 503, message: "The items are back, but the refund didn't go through. Tap Undo again.", retry: true };
        }
        if (s.status !== "undone") await db.tapSession.update({ where: { id: s.id }, data: { status: "undone" } });
        return { kind: "undone", result: res.data };
    }
    if (res.status === 0 || res.status >= 500) return { kind: "error", status: 503, message: "Still undoing. Tap Undo again.", retry: true };
    return { kind: "error", status: res.status === 422 ? 422 : 400, message: res.error ?? "That couldn't be undone." };
}

/**
 * Ends this kiosk's open sessions before a new one starts. A card basket's payment is cancelled
 * so it can't be paid later; one already paid (the screen moved on before recording it) is
 * returned to the caller to record, never dropped.
 */
export async function endOpenSessions(kioskId: string): Promise<string[]> {
    const paidCardSessions: string[] = [];
    const cards = await db.tapSession.findMany({ where: { kioskId, mode: "card", status: "open" } });
    for (const c of cards) {
        if (c.paymentIntentId && (await cancelCardPayment(c.paymentIntentId)) === "paid") paidCardSessions.push(c.id);
    }
    await db.tapSession.updateMany({
        where: { kioskId, status: { in: ["open", "enrolling"] }, id: { notIn: paidCardSessions } },
        data: { status: "cancelled", endedAt: new Date(), pendingBadge: null },
    });
    return paidCardSessions;
}

export async function cancelTap(kioskId: string, sessionId: string): Promise<void> {
    await db.tapSession.updateMany({
        where: { id: sessionId, kioskId, status: { in: ["open", "enrolling"] }, mode: "pass", takeLines: null },
        data: { status: "cancelled", endedAt: new Date(), pendingBadge: null },
    });
    // A card basket left before paying: cancel its payment so it can't be paid later.
    const card = await db.tapSession.findFirst({ where: { id: sessionId, kioskId, mode: "card", status: "open" } });
    if (card?.paymentIntentId) {
        await cancelCardPayment(card.paymentIntentId);
        await db.tapSession.update({ where: { id: card.id }, data: { status: "cancelled", endedAt: new Date() } });
    }
}

export function parseLines(raw: unknown): { sku: string; quantity: number }[] | string {
    if (!Array.isArray(raw) || raw.length === 0) return "Pick at least one item.";
    if (raw.length > MAX_LINES) return "Too many different items.";
    const merged = new Map<string, number>();
    for (const line of raw as { sku?: unknown; quantity?: unknown }[]) {
        const sku = typeof line?.sku === "string" ? line.sku.trim() : "";
        const qty = Number(line?.quantity);
        if (!sku || sku.length > 100) return "An item is missing its code.";
        if (!Number.isInteger(qty) || qty < 1) return "Quantities must be whole numbers above zero.";
        merged.set(sku, (merged.get(sku) ?? 0) + qty);
    }
    for (const [, qty] of merged) if (qty > MAX_QTY) return `At most ${MAX_QTY} of one item.`;
    return [...merged].map(([sku, quantity]) => ({ sku, quantity }));
}

async function liveSession(kioskId: string, sessionId: string, status: string) {
    const s = await db.tapSession.findFirst({ where: { id: sessionId, kioskId, status } });
    if (!s) return null;
    if (s.expiresAt < new Date()) {
        await end(s.id, "expired");
        return null;
    }
    return s;
}

async function end(id: string, status: string) {
    await db.tapSession.update({ where: { id }, data: { status, endedAt: new Date(), pendingBadge: null } });
}

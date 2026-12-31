import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-ins for the database, Dock Optimizer and Stripe.
type Row = Record<string, unknown> & { id: string };
const sessions: Row[] = [];
let seq = 0;
const match = (r: Row, where: Record<string, unknown>) => Object.entries(where).every(([k, v]) =>
    v && typeof v === "object" && "in" in (v as object) ? (v as { in: unknown[] }).in.includes(r[k])
        : v && typeof v === "object" && "notIn" in (v as object) ? !(v as { notIn: unknown[] }).notIn.includes(r[k]) : r[k] === v);
vi.mock("@/lib/db", () => ({
    db: {
        tapSession: {
            create: async ({ data }: { data: Row }) => { const r = { enrolAttempts: 0, paymentIntentId: null, endedAt: null, ...data, id: `s${++seq}` }; sessions.push(r); return r; },
            findFirst: async ({ where }: { where: Record<string, unknown> }) => sessions.find((r) => match(r, where)) ?? null,
            findMany: async ({ where }: { where: Record<string, unknown> }) => sessions.filter((r) => match(r, where)),
            update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => { const r = sessions.find((s) => s.id === where.id)!; Object.assign(r, data); return r; },
            updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
                const hit = sessions.filter((r) => match(r, where)); hit.forEach((r) => Object.assign(r, data)); return { count: hit.length };
            },
        },
    },
}));
const dock = vi.fn();
vi.mock("@/lib/dock", () => ({ dockCall: (...a: unknown[]) => dock(...a) }));

const intents = new Map<string, { id: string; amount: number; currency: string; status: string; metadata: Record<string, string> }>();
const created = vi.fn();
const refunds = vi.fn();
vi.mock("stripe", () => ({
    default: class {
        paymentIntents = {
            create: async (p: { amount: number; currency: string; metadata: Record<string, string> }, o: { idempotencyKey: string }) => {
                created(p, o);
                const pi = { id: `pi_${intents.size + 1}`, client_secret: "cs_x", status: "requires_payment_method", ...p };
                intents.set(pi.id, pi);
                return pi;
            },
            retrieve: async (id: string) => intents.get(id),
            cancel: async (id: string) => {
                const pi = intents.get(id)!;
                if (pi.status === "succeeded") throw new Error("already succeeded");
                pi.status = "canceled";
            },
        };
        refunds = { create: async (p: unknown, o: unknown) => refunds(p, o) };
    },
}));

const catalog = { storageLocationId: 26, storageLocationName: "Fridge", currency: "SGD", items: [
    { sku: "COKE", name: "Coke", unitPrice: 1.5, available: 5 },
    { sku: "APPLE", name: "Apple", unitPrice: null, available: 9 },
] };
const ok = <T,>(status: number, data: T) => ({ status, data, error: null, replayed: false });
const fail = (status: number, error: string) => ({ status, data: null, error, replayed: false });

let kiosk: { id: string; name: string; orgId: string; doKeyCipher: string; org: { currency: string; cardEnabled: boolean; lockEnabled: boolean; staffKeyCipher: string | null } };
let card: typeof import("@/lib/card");
let tap: typeof import("@/lib/tap");

beforeAll(async () => {
    process.env.OF_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_PUBLISHABLE_KEY = "pk_test_x";
    const { encryptSecret } = await import("@/lib/secrets");
    kiosk = { id: "k1", name: "Fridge", orgId: "o1", doKeyCipher: encryptSecret("do_live_kioskkeykioskkey"), org: { currency: "USD", cardEnabled: true, lockEnabled: false, staffKeyCipher: null } };
    card = await import("@/lib/card");
    tap = await import("@/lib/tap");
});
beforeEach(() => { sessions.length = 0; intents.clear(); dock.mockReset(); created.mockReset(); refunds.mockReset(); });

async function paidSession() {
    dock.mockResolvedValueOnce(ok(200, catalog));
    const start = await card.startCard(kiosk, [{ sku: "COKE", quantity: 2 }]);
    if (start.kind !== "pay") throw new Error(JSON.stringify(start));
    intents.get(sessions[0].paymentIntentId as string)!.status = "succeeded";
    return start.sessionId;
}
const take = { takeId: 501, total: 3, unpricedUnits: 0, lines: [] };

describe("card payment", () => {
    it("charges what Dock Optimizer's catalog says, in its currency, whatever the screen thinks", async () => {
        dock.mockResolvedValueOnce(ok(200, catalog));
        const out = await card.startCard(kiosk, [{ sku: "COKE", quantity: 2 }]);
        expect(out).toMatchObject({ kind: "pay", total: 3, currency: "SGD" });
        expect(created.mock.calls[0][0]).toMatchObject({ amount: 300, currency: "sgd", payment_method_types: ["card"] });
        expect(created.mock.calls[0][0].metadata).toEqual({ kioskId: "k1", sessionId: sessions[0].id });
    });
    it("won't sell an item with no price by card", async () => {
        dock.mockResolvedValueOnce(ok(200, catalog));
        expect(await card.startCard(kiosk, [{ sku: "APPLE", quantity: 1 }])).toMatchObject({ status: 409, message: "Apple has no price, so it can't be bought by card." });
        expect(created).not.toHaveBeenCalled();
    });
    it("is refused when the org hasn't turned cards on", async () => {
        expect(await card.startCard({ ...kiosk, org: { ...kiosk.org, cardEnabled: false } }, [{ sku: "COKE", quantity: 1 }])).toMatchObject({ status: 403 });
    });
    it("records nothing until Stripe says the payment succeeded", async () => {
        dock.mockResolvedValueOnce(ok(200, catalog));
        const start = await card.startCard(kiosk, [{ sku: "COKE", quantity: 1 }]);
        if (start.kind !== "pay") throw new Error();
        expect(await card.confirmCard(kiosk, start.sessionId)).toMatchObject({ status: 402 });
        expect(dock).toHaveBeenCalledTimes(1); // the catalog only
    });
    it("records a paid take with the payment as its reference, under the session's key", async () => {
        const id = await paidSession();
        dock.mockResolvedValueOnce(ok(201, take));
        expect(await card.confirmCard(kiosk, id)).toMatchObject({ kind: "taken" });
        const [, method, path, body, headers] = dock.mock.calls[1];
        expect([method, path]).toEqual(["POST", "/api/v1/kiosk/takes"]);
        expect(body).toEqual({ consumerId: 0, lines: [{ sku: "COKE", quantity: 2, unitPrice: 1.5 }], payment: { reference: "pi_1", provider: "stripe" }, identifiedBy: "none" });
        expect(headers["Idempotency-Key"]).toBe(sessions[0].idempotencyKey);
    });
    it("a second confirm replays the same key instead of recording again", async () => {
        const id = await paidSession();
        dock.mockResolvedValue(ok(200, take));
        await card.confirmCard(kiosk, id);
        await card.confirmCard(kiosk, id);
        expect(dock.mock.calls[1][4]).toEqual(dock.mock.calls[2][4]);
    });
    it("won't confirm another kiosk's payment", async () => {
        const id = await paidSession();
        expect(await card.confirmCard({ ...kiosk, id: "k2" }, id)).toMatchObject({ status: 410 });
    });
    it("refunds at once when Dock Optimizer refuses the take", async () => {
        const id = await paidSession();
        dock.mockResolvedValueOnce(fail(422, "Only 1 Coke left."));
        expect(await card.confirmCard(kiosk, id)).toMatchObject({ status: 409, message: "Only 1 Coke left. Your card has been refunded." });
        expect(refunds).toHaveBeenCalledWith({ payment_intent: "pi_1" }, { idempotencyKey: `${sessions[0].idempotencyKey}-refund` });
        expect(sessions[0].status).toBe("refunded");
    });
    it("asks for a retry, without refunding, when Dock Optimizer doesn't answer", async () => {
        const id = await paidSession();
        dock.mockResolvedValueOnce(fail(0, "timeout"));
        expect(await card.confirmCard(kiosk, id)).toMatchObject({ status: 503, retry: true });
        expect(refunds).not.toHaveBeenCalled();
    });
    it("undo hands the stock back and refunds the card", async () => {
        const id = await paidSession();
        dock.mockResolvedValueOnce(ok(201, take));
        await card.confirmCard(kiosk, id);
        dock.mockResolvedValueOnce(ok(201, { amount: 3, lines: [{ quantity: 2 }] }));
        expect(await tap.undoTake(kiosk, id)).toMatchObject({ kind: "undone" });
        expect(refunds).toHaveBeenCalledTimes(1);
        expect(sessions[0].status).toBe("undone");
    });
    it("a failed refund on undo leaves it to retry, and the retry refunds once", async () => {
        const id = await paidSession();
        dock.mockResolvedValueOnce(ok(201, take));
        await card.confirmCard(kiosk, id);
        dock.mockResolvedValue(ok(201, { amount: 3, lines: [{ quantity: 2 }] }));
        refunds.mockRejectedValueOnce(new Error("Stripe down"));
        expect(await tap.undoTake(kiosk, id)).toMatchObject({ status: 503, retry: true });
        expect(sessions[0].status).toBe("taken");
        expect(await tap.undoTake(kiosk, id)).toMatchObject({ kind: "undone" });
        expect(refunds.mock.calls[0][1]).toEqual(refunds.mock.calls[1][1]);
    });
    it("a new basket records an earlier one that was paid but never recorded", async () => {
        const first = await paidSession();
        dock.mockResolvedValueOnce(ok(200, catalog)).mockResolvedValueOnce(ok(201, take));
        await card.startCard(kiosk, [{ sku: "COKE", quantity: 1 }]);
        const earlier = sessions.find((x) => x.id === first)!;
        expect(earlier.status).toBe("taken");
        expect(dock.mock.calls.some((c) => c[2] === "/api/v1/kiosk/takes" && c[4]["Idempotency-Key"] === earlier.idempotencyKey)).toBe(true);
    });
    it("a new basket cancels an earlier unpaid one's payment", async () => {
        dock.mockResolvedValueOnce(ok(200, catalog));
        await card.startCard(kiosk, [{ sku: "COKE", quantity: 1 }]);
        dock.mockResolvedValueOnce(ok(200, catalog));
        await card.startCard(kiosk, [{ sku: "COKE", quantity: 1 }]);
        expect(intents.get("pi_1")!.status).toBe("canceled");
        expect(sessions[0].status).toBe("cancelled");
    });
    it("leaving before paying cancels the payment", async () => {
        dock.mockResolvedValueOnce(ok(200, catalog));
        const start = await card.startCard(kiosk, [{ sku: "COKE", quantity: 1 }]);
        if (start.kind !== "pay") throw new Error();
        await tap.cancelTap("k1", start.sessionId);
        expect(intents.get("pi_1")!.status).toBe("canceled");
        expect(sessions[0].status).toBe("cancelled");
    });
});

describe("the receipt matches the card", () => {
    it("shows the charged prices even when Dock Optimizer recorded a newer list price", async () => {
        const { asCharged } = await import("@/lib/card");
        const recorded = { takeId: 9, idempotencyKey: "k", consumerId: 1, storageLocationId: 3, createdUtc: "", total: 2.2, unpricedUnits: 0,
            lines: [{ sku: "COKE", name: "Coke", quantity: 2, unitPrice: 1.1, amount: 2.2 }] };
        const out = asCharged(recorded, [{ sku: "COKE", quantity: 2, unitPrice: 1.5 }]);
        expect(out.total).toBe(3);
        expect(out.lines).toEqual([{ sku: "COKE", name: "Coke", quantity: 2, unitPrice: 1.5, amount: 3 }]);
        expect(asCharged(recorded, [{ sku: "COKE", quantity: 2 }])).toBe(recorded); // an older basket without prices
    });
});

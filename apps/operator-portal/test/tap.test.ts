import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-ins for the database and for Dock Optimizer.
type Row = Record<string, unknown> & { id: string };
const sessions: Row[] = [];
const links: Row[] = [];
let seq = 0;
const match = (r: Row, where: Record<string, unknown>) => Object.entries(where).every(([k, v]) => {
    if (v && typeof v === "object" && "in" in (v as object)) return (v as { in: unknown[] }).in.includes(r[k]);
    if (v && typeof v === "object" && "notIn" in (v as object)) return !(v as { notIn: unknown[] }).notIn.includes(r[k]);
    if (v && typeof v === "object" && "gt" in (v as object)) return (r[k] as Date) > (v as { gt: Date }).gt;
    return r[k] === v;
});
const apply = (r: Row, data: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(data)) {
        r[k] = v && typeof v === "object" && "increment" in (v as object) ? (r[k] as number) + (v as { increment: number }).increment : v;
    }
};
vi.mock("@/lib/db", () => ({
    db: {
        tapSession: {
            create: async ({ data }: { data: Row }) => { const r = { enrolAttempts: 0, takeLines: null, endedAt: null, ...data, id: `s${++seq}` }; sessions.push(r); return r; },
            findFirst: async ({ where }: { where: Record<string, unknown> }) => sessions.find((r) => match(r, where)) ?? null,
            findMany: async ({ where }: { where: Record<string, unknown> }) => sessions.filter((r) => match(r, where)),
            findUniqueOrThrow: async ({ where }: { where: { id: string } }) => sessions.find((r) => r.id === where.id)!,
            update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => { const r = sessions.find((s) => s.id === where.id)!; apply(r, data); return r; },
            updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
                const hit = sessions.filter((r) => match(r, where)); hit.forEach((r) => apply(r, data)); return { count: hit.length };
            },
        },
        badgeLink: {
            count: async ({ where }: { where: Record<string, unknown> }) => links.filter((r) => match(r, where)).length,
            create: async ({ data }: { data: Row }) => { const r = { ...data, id: `l${++seq}`, linkedAt: new Date() }; links.push(r); return r; },
        },
        $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
    },
}));

const dock = vi.fn();
vi.mock("@/lib/dock", () => ({ dockCall: (...a: unknown[]) => dock(...a) }));

let kiosk: { id: string; orgId: string; doKeyCipher: string; org: { staffKeyCipher: string | null } };
let tap: typeof import("@/lib/tap");

beforeAll(async () => {
    process.env.OF_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");
    process.env.BADGE_HMAC_KEY = Buffer.alloc(32, 2).toString("base64");
    const { encryptSecret } = await import("@/lib/secrets");
    kiosk = { id: "k1", orgId: "o1", doKeyCipher: encryptSecret("do_live_kioskkeykioskkey"), org: { staffKeyCipher: encryptSecret("do_live_staffkeystaffkey") } };
    tap = await import("@/lib/tap");
});
beforeEach(() => { sessions.length = 0; links.length = 0; dock.mockReset(); });

const ok = <T,>(status: number, data: T, extra: object = {}) => ({ status, data, error: null, replayed: false, ...extra });
const fail = (status: number, error: string) => ({ status, data: null, error, replayed: false });

async function openSession() {
    dock.mockResolvedValueOnce(ok(200, { consumerId: 7, name: "Wei Ling" }));
    const t = await tap.startTap(kiosk, "0012345678");
    if (t.kind !== "person") throw new Error("expected a person");
    return t.sessionId;
}

describe("tap", () => {
    it("sends Dock Optimizer a keyed hash, never the card number", async () => {
        await openSession();
        const [key, , path] = dock.mock.calls[0];
        expect(key).toBe("do_live_kioskkeykioskkey");
        expect(path).toMatch(/by-badge\/[0-9a-f]{64}$/);
        expect(path).not.toContain("12345678");
    });
    it("asks an unknown pass for a staff ID", async () => {
        dock.mockResolvedValueOnce(fail(404, "No active person has this badge."));
        expect((await tap.startTap(kiosk, "0099887766")).kind).toBe("enrol");
    });
    it("a new tap ends the previous person's session", async () => {
        const first = await openSession();
        await openSession();
        expect(sessions.find((s) => s.id === first)!.status).toBe("cancelled");
    });
});

describe("take", () => {
    it("posts with the session's idempotency key and the person from the tap", async () => {
        const id = await openSession();
        dock.mockResolvedValueOnce(ok(201, { takeId: 1, total: 3, unpricedUnits: 0, lines: [] }));
        const out = await tap.postTake(kiosk, id, [{ sku: "COKE", quantity: 2 }]);
        expect(out.kind).toBe("taken");
        const [, method, path, body, headers] = dock.mock.calls[1];
        expect([method, path]).toEqual(["POST", "/api/v1/kiosk/takes"]);
        expect(body).toEqual({ consumerId: 7, lines: [{ sku: "COKE", quantity: 2 }], identifiedBy: "badge" });
        expect(headers["Idempotency-Key"]).toBe(sessions[0].idempotencyKey);
    });
    it("a retry after a lost reply posts the first cart again, whatever the screen sends", async () => {
        const id = await openSession();
        dock.mockResolvedValueOnce(fail(0, "network"));
        expect((await tap.postTake(kiosk, id, [{ sku: "COKE", quantity: 2 }])).kind).toBe("error");
        dock.mockResolvedValueOnce(ok(200, { takeId: 1, total: 3, unpricedUnits: 0, lines: [] }, { replayed: true }));
        await tap.postTake(kiosk, id, [{ sku: "CHIPS", quantity: 9 }]);
        const [first, second] = [dock.mock.calls[1], dock.mock.calls[2]];
        expect(second[3]).toEqual(first[3]);
        expect(second[4]).toEqual(first[4]);
    });
    it("a refused take (no stock) frees the cart and the key for a corrected try", async () => {
        const id = await openSession();
        const key = sessions[0].idempotencyKey;
        dock.mockResolvedValueOnce(fail(422, "Only 12 of Chips left here."));
        const out = await tap.postTake(kiosk, id, [{ sku: "CHIPS", quantity: 15 }]);
        expect(out).toMatchObject({ kind: "error", status: 422 });
        expect(sessions[0].takeLines).toBeNull();
        expect(sessions[0].idempotencyKey).not.toBe(key);
    });
    it("another kiosk can't use this kiosk's session", async () => {
        const id = await openSession();
        const out = await tap.postTake({ ...kiosk, id: "k2" }, id, [{ sku: "COKE", quantity: 1 }]);
        expect(out).toMatchObject({ kind: "error", status: 410 });
        expect(dock).toHaveBeenCalledTimes(1);
    });
    it("an expired session can't post", async () => {
        const id = await openSession();
        sessions[0].expiresAt = new Date(Date.now() - 1000);
        expect(await tap.postTake(kiosk, id, [{ sku: "COKE", quantity: 1 }])).toMatchObject({ status: 410 });
    });
});

describe("enrol", () => {
    async function enrolling() {
        dock.mockResolvedValueOnce(fail(404, "none"));
        const t = await tap.startTap(kiosk, "0099887766");
        return (t as { sessionId: string }).sessionId;
    }
    const page = (rows: object[]) => ok(200, { totalCount: rows.length, limit: 2, offset: 0, consumers: rows });

    it("links the pass to the staff ID with the staff-list key and logs it", async () => {
        const id = await enrolling();
        dock.mockResolvedValueOnce(page([{ id: 9, externalStaffId: "S001", name: "Priya", isActive: true, hasBadge: false }]));
        dock.mockResolvedValueOnce(ok(200, { consumerId: 9, linked: true }));
        expect(await tap.enrol(kiosk, id, " s001 ")).toMatchObject({ kind: "person", name: "Priya" });
        const [key, method, path, body] = dock.mock.calls[2];
        expect([key, method, path]).toEqual(["do_live_staffkeystaffkey", "PUT", "/api/v1/consumers/9/badge"]);
        expect((body as { badgeHash: string }).badgeHash).toMatch(/^[0-9a-f]{64}$/);
        expect(links).toHaveLength(1);
        expect(sessions[0].pendingBadge).toBeNull();
    });
    it("says the same thing for an unknown and an inactive staff ID", async () => {
        const id = await enrolling();
        dock.mockResolvedValueOnce(page([]));
        const unknown = await tap.enrol(kiosk, id, "S404");
        dock.mockResolvedValueOnce(page([{ id: 3, externalStaffId: "S003", name: "Left", isActive: false, hasBadge: false }]));
        const inactive = await tap.enrol(kiosk, id, "S003");
        expect(unknown).toEqual(inactive);
    });
    it("won't move a pass onto someone who already has one", async () => {
        const id = await enrolling();
        dock.mockResolvedValueOnce(page([{ id: 9, externalStaffId: "S001", name: "Priya", isActive: true, hasBadge: true }]));
        expect(await tap.enrol(kiosk, id, "S001")).toMatchObject({ status: 409 });
        expect(dock.mock.calls.some((c) => c[1] === "PUT")).toBe(false);
    });
    it("stops after three guesses on one tap", async () => {
        const id = await enrolling();
        for (let i = 0; i < 3; i++) { dock.mockResolvedValueOnce(page([])); await tap.enrol(kiosk, id, `X${i}`); }
        expect(await tap.enrol(kiosk, id, "S001")).toMatchObject({ status: 429 });
        expect(sessions[0].status).toBe("cancelled");
    });
    it("stops a kiosk linking more than ten passes an hour", async () => {
        for (let i = 0; i < 10; i++) links.push({ id: `x${i}`, kioskId: "k1", linkedAt: new Date() });
        const id = await enrolling();
        expect(await tap.enrol(kiosk, id, "S001")).toMatchObject({ status: 429 });
    });
});

describe("how the person was known", () => {
    const taken = ok(201, { takeId: 41, total: 2.5, unpricedUnits: 0, lines: [] });
    it("a pass already linked is recorded as a badge", async () => {
        const id = await openSession();
        dock.mockResolvedValueOnce(taken);
        await tap.postTake(kiosk, id, [{ sku: "COKE", quantity: 1 }]);
        expect((dock.mock.calls[1][3] as { identifiedBy: string }).identifiedBy).toBe("badge");
    });
    it("a pass linked in this same tap is recorded as a typed staff ID", async () => {
        dock.mockResolvedValueOnce(fail(404, "none"));
        const t = await tap.startTap(kiosk, "0099887766");
        const id = (t as { sessionId: string }).sessionId;
        dock.mockResolvedValueOnce(ok(200, { totalCount: 1, limit: 2, offset: 0, consumers: [{ id: 9, externalStaffId: "S001", name: "Priya", isActive: true, hasBadge: false }] }));
        dock.mockResolvedValueOnce(ok(200, { consumerId: 9, linked: true }));
        await tap.enrol(kiosk, id, "S001");
        dock.mockResolvedValueOnce(taken);
        await tap.postTake(kiosk, id, [{ sku: "COKE", quantity: 1 }]);
        expect((dock.mock.calls[3][3] as { identifiedBy: string }).identifiedBy).toBe("staff_id");
    });
});

describe("undo from the receipt", () => {
    async function takenSession() {
        const id = await openSession();
        dock.mockResolvedValueOnce(ok(201, { takeId: 41, total: 2.5, unpricedUnits: 0, lines: [] }));
        await tap.postTake(kiosk, id, [{ sku: "COKE", quantity: 1 }]);
        return id;
    }
    const returned = ok(201, { returnId: 5, takeId: 41, amount: 2.5, lines: [{ sku: "COKE", name: "Coke", quantity: 1, unitPrice: 2.5, amount: 2.5 }] });

    it("hands the whole take back with a key made from the take's, and marks the tap undone", async () => {
        const id = await takenSession();
        dock.mockResolvedValueOnce(returned);
        expect(await tap.undoTake(kiosk, id)).toMatchObject({ kind: "undone", result: { amount: 2.5 } });
        const [key, method, path, , headers] = dock.mock.calls[2];
        expect([key, method, path]).toEqual(["do_live_kioskkeykioskkey", "POST", "/api/v1/kiosk/takes/41/returns"]);
        const takeKey = (dock.mock.calls[1][4] as Record<string, string>)["Idempotency-Key"];
        expect((headers as Record<string, string>)["Idempotency-Key"]).toBe(`${takeKey}-undo`);
        expect(sessions[0].status).toBe("undone");
    });
    it("a retry after a lost reply sends the same key, so Dock Optimizer replays it", async () => {
        const id = await takenSession();
        dock.mockResolvedValueOnce(fail(0, "unreachable"));
        expect(await tap.undoTake(kiosk, id)).toMatchObject({ status: 503, retry: true });
        dock.mockResolvedValueOnce({ ...returned, replayed: true });
        expect(await tap.undoTake(kiosk, id)).toMatchObject({ kind: "undone" });
        const keys = dock.mock.calls.slice(2).map((c) => (c[4] as Record<string, string>)["Idempotency-Key"]);
        expect(new Set(keys).size).toBe(1);
    });
    it("nothing to undo before a take, from another kiosk, or after the window", async () => {
        const open = await openSession();
        expect(await tap.undoTake(kiosk, open)).toMatchObject({ status: 410 });
        const id = await takenSession();
        expect(await tap.undoTake({ ...kiosk, id: "k2" }, id)).toMatchObject({ status: 410 });
        const row = sessions.find((s) => s.id === id)!;
        row.endedAt = new Date(Date.now() - (tap.UNDO_MINUTES * 60_000 + 1000));
        expect(await tap.undoTake(kiosk, id)).toMatchObject({ status: 410 });
        expect(dock.mock.calls.filter((c) => String(c[2]).includes("/returns"))).toHaveLength(0);
    });
    it("Dock Optimizer's refusal is shown as it gave it", async () => {
        const id = await takenSession();
        dock.mockResolvedValueOnce(fail(422, "Everything in this take has already been handed back."));
        expect(await tap.undoTake(kiosk, id)).toMatchObject({ status: 422, message: "Everything in this take has already been handed back." });
    });
});

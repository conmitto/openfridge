import { beforeEach, describe, expect, it, vi } from "vitest";

// Replacing a kiosk's key: the new key must prove itself and be for the same fridge.
const kiosk = { id: "k1", orgId: "o1", active: true, doKeyCipher: "enc:old", doStorageLocationId: 30, doLocationName: "Staff fridge" };
const update = vi.fn();
const create = vi.fn();
let existing: unknown = kiosk;
vi.mock("@/lib/db", () => ({ db: { kiosk: {
    findFirst: async () => existing,
    update: async (a: { where: { id: string } }) => { update(a); return { id: a.where.id }; },
    create: async (a: unknown) => { create(a); return { id: "new" }; },
} } }));
vi.mock("@/auth", () => ({ signOut: async () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: () => {} }) }));
vi.mock("@/lib/kioskAuth", () => ({ KIOSK_COOKIE: "of_kiosk", KIOSK_COOKIE_OPTIONS: {} }));
vi.mock("@/lib/operator", () => ({ requireOrg: async () => ({ org: { id: "o1" } }) }));
vi.mock("@/lib/secrets", () => ({ encryptSecret: (s: string) => `enc:${s}`, sha256Hex: (s: string) => s, randomToken: () => "t" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
class Redirect extends Error { constructor(public to: string) { super(to); } }
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Redirect(to); } }));
const dock = vi.fn();
const trade = vi.fn();
vi.mock("@/lib/dock", () => ({ dockCall: (...a: unknown[]) => dock(...a), tradePairingCode: (c: string) => trade(c) }));

const { replaceKey, addKioskByCode } = await import("@/app/(portal)/kiosks/actions");
const form = (key: string) => { const f = new FormData(); f.set("kioskId", "k1"); f.set("kioskKey", key); return f; };
const run = async (key: string) => { try { await replaceKey(form(key)); return null; } catch (e) { return (e as Redirect).to; } };
const KEY = "do_live_abcdefghijklmnopqrst";

describe("replace a kiosk's key", () => {
    beforeEach(() => { update.mockReset(); dock.mockReset(); existing = kiosk; });

    it("stores a working key for the same fridge and keeps the screen paired", async () => {
        dock.mockResolvedValue({ status: 200, data: { storageLocationId: 30, storageLocationName: "Staff fridge", items: [] }, error: null });
        expect(await run(KEY)).toBe("/kiosks");
        expect(update).toHaveBeenCalledWith({ where: { id: "k1" }, data: { doKeyCipher: `enc:${KEY}`, doLocationName: "Staff fridge" } });
    });

    it("refuses a key for another location", async () => {
        dock.mockResolvedValue({ status: 200, data: { storageLocationId: 26, storageLocationName: "Lobby fridge", items: [] }, error: null });
        expect(decodeURIComponent(String(await run(KEY)))).toContain("That key is for Lobby fridge, not Staff fridge");
        expect(update).not.toHaveBeenCalled();
    });

    it("refuses a key Dock Optimizer doesn't accept, and anything that isn't a key", async () => {
        dock.mockResolvedValue({ status: 401, data: null, error: "no" });
        expect(decodeURIComponent(String(await run(KEY)))).toContain("didn't accept that key");
        expect(decodeURIComponent(String(await run("hello")))).toContain("Paste the new");
        expect(update).not.toHaveBeenCalled();
    });
});

describe("add a fridge with a Dock Optimizer pairing code", () => {
    const byCode = async (code: string, name = "") => {
        const f = new FormData(); f.set("code", code); f.set("name", name);
        try { await addKioskByCode(f); return null; } catch (e) { return (e as Redirect).to; }
    };
    const paired = { key: KEY, keyPrefix: "do_live_ab", storageLocationId: 41, storageLocationName: "Family kitchen fridge", kioskName: "Kitchen iPad" };
    beforeEach(() => { update.mockReset(); create.mockReset(); dock.mockReset(); trade.mockReset(); existing = null;
        dock.mockResolvedValue({ status: 200, data: { storageLocationId: 41, storageLocationName: "Family kitchen fridge", items: [] }, error: null }); });

    it("trades the code once, stores the key and names the fridge after its Dock Optimizer location", async () => {
        trade.mockResolvedValue({ status: 200, data: paired, error: null });
        expect(await byCode("abcd-2345")).toBe("/kiosks?added=new");
        expect(trade).toHaveBeenCalledWith("ABCD2345");
        expect(create).toHaveBeenCalledWith({ data: { orgId: "o1", name: "Family kitchen fridge", doKeyCipher: `enc:${KEY}`, doStorageLocationId: 41, doLocationName: "Family kitchen fridge" } });
    });
    it("gives a fridge already here its new key instead of adding it twice", async () => {
        existing = { ...kiosk, id: "k9", doStorageLocationId: 41 };
        trade.mockResolvedValue({ status: 200, data: paired, error: null });
        expect(await byCode("ABCD2345")).toBe("/kiosks?added=k9");
        expect(create).not.toHaveBeenCalled();
        expect(update).toHaveBeenCalledWith({ where: { id: "k9" }, data: { doKeyCipher: `enc:${KEY}`, doLocationName: "Family kitchen fridge" } });
    });
    it("says so when Dock Optimizer refuses the code, and stores nothing", async () => {
        trade.mockResolvedValue({ status: 404, data: null, error: "That code didn't work." });
        expect(await byCode("ABCD2345")).toBe("/kiosks?codeError=" + encodeURIComponent("That code didn't work."));
        expect(create).not.toHaveBeenCalled();
    });
    it("refuses a code of the wrong length without asking Dock Optimizer", async () => {
        expect(await byCode("ABC")).toContain("codeError=");
        expect(trade).not.toHaveBeenCalled();
    });
});

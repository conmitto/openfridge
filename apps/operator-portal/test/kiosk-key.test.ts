import { beforeEach, describe, expect, it, vi } from "vitest";

// Replacing a kiosk's key: the new key must prove itself and be for the same fridge.
const kiosk = { id: "k1", orgId: "o1", active: true, doKeyCipher: "enc:old", doStorageLocationId: 30, doLocationName: "Staff fridge" };
const update = vi.fn();
vi.mock("@/lib/db", () => ({ db: { kiosk: { findFirst: async () => kiosk, update: async (a: unknown) => update(a) } } }));
vi.mock("@/lib/operator", () => ({ requireOrg: async () => ({ org: { id: "o1" } }) }));
vi.mock("@/lib/secrets", () => ({ encryptSecret: (s: string) => `enc:${s}`, sha256Hex: (s: string) => s }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
class Redirect extends Error { constructor(public to: string) { super(to); } }
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Redirect(to); } }));
const dock = vi.fn();
vi.mock("@/lib/dock", () => ({ dockCall: (...a: unknown[]) => dock(...a) }));

const { replaceKey } = await import("@/app/(portal)/kiosks/actions");
const form = (key: string) => { const f = new FormData(); f.set("kioskId", "k1"); f.set("kioskKey", key); return f; };
const run = async (key: string) => { try { await replaceKey(form(key)); return null; } catch (e) { return (e as Redirect).to; } };
const KEY = "do_live_abcdefghijklmnopqrst";

describe("replace a kiosk's key", () => {
    beforeEach(() => { update.mockReset(); dock.mockReset(); });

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

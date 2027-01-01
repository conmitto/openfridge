import { beforeAll, describe, expect, it } from "vitest";
import { BadgeBuffer, MAX_GAP_MS } from "@/lib/badgeBuffer";
import { readStaffCsv } from "@/lib/csv";
import { normalizeCode } from "@/lib/pairing";

beforeAll(() => {
    process.env.OF_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");
    process.env.BADGE_HMAC_KEY = Buffer.alloc(32, 2).toString("base64");
});

function feed(buf: BadgeBuffer, text: string, gap: number, start = 1000) {
    let t = start, out: string | null = null;
    for (const ch of text) { out = buf.key(ch, t) ?? out; t += gap; }
    return buf.key("Enter", t) ?? out;
}

describe("badge reader", () => {
    it("takes a fast burst ending in Enter as a tap", () => {
        expect(feed(new BadgeBuffer(), "0012345678", 10)).toBe("0012345678");
    });
    it("ignores someone typing a number by hand", () => {
        expect(feed(new BadgeBuffer(), "0012345678", MAX_GAP_MS + 40)).toBeNull();
    });
    it("ignores a burst too short to be a card", () => {
        expect(feed(new BadgeBuffer(), "12", 5)).toBeNull();
    });
    it("starts over after a pause, so stray keys don't prefix the card", () => {
        const b = new BadgeBuffer();
        b.key("x", 0);
        expect(feed(b, "ABCD1234", 5, 5000)).toBe("ABCD1234");
    });
});

describe("secrets", async () => {
    const { badgeHash, decryptSecret, encryptSecret, normalizeBadge } = await import("@/lib/secrets");
    it("hashes a badge to 64 hex, the same for case and padding", () => {
        const a = badgeHash("org1", "ab12cd34");
        expect(a).toMatch(/^[0-9a-f]{64}$/);
        expect(badgeHash("org1", " AB12-CD34 \n")).toBe(a);
    });
    it("gives the same card a different hash in another org", () => {
        expect(badgeHash("org1", "ab12cd34")).not.toBe(badgeHash("org2", "ab12cd34"));
    });
    it("refuses an unreadable badge", () => {
        expect(normalizeBadge("--")).toBeNull();
        expect(badgeHash("org1", "")).toBeNull();
    });
    it("encrypts a key so the stored text is not the key and decrypts it back", () => {
        const stored = encryptSecret("do_live_abcdefghijklmnop");
        expect(stored).not.toContain("abcdefghijklmnop");
        expect(decryptSecret(stored)).toBe("do_live_abcdefghijklmnop");
    });
    it("refuses a stored key that was tampered with", () => {
        const [v, iv, tag, body] = encryptSecret("do_live_abcdefghijklmnop").split(".");
        const flipped = Buffer.from(body, "base64"); flipped[0] ^= 1;
        expect(() => decryptSecret([v, iv, tag, flipped.toString("base64")].join("."))).toThrow();
    });
});

describe("cart lines", async () => {
    const { parseLines } = await import("@/lib/tap");
    it("merges repeated SKUs", () => {
        expect(parseLines([{ sku: "A", quantity: 1 }, { sku: "A", quantity: 2 }])).toEqual([{ sku: "A", quantity: 3 }]);
    });
    it("refuses empty carts, fractions and zero", () => {
        expect(typeof parseLines([])).toBe("string");
        expect(typeof parseLines([{ sku: "A", quantity: 1.5 }])).toBe("string");
        expect(typeof parseLines([{ sku: "A", quantity: 0 }])).toBe("string");
    });
    it("caps one item at 20 after merging", () => {
        expect(typeof parseLines([{ sku: "A", quantity: 15 }, { sku: "A", quantity: 6 }])).toBe("string");
    });
    it("never carries a price from the screen", () => {
        expect(parseLines([{ sku: "A", quantity: 1, unitPrice: 0 } as never])).toEqual([{ sku: "A", quantity: 1 }]);
    });
});

describe("staff CSV", () => {
    it("reads header names loosely and quoted fields", () => {
        const r = readStaffCsv('\uFEFFStaff ID,Full Name,Cost Centre\r\nS001,"Tan, Wei Ling",OPS\r\nS002,Priya,\r\n');
        expect(r.error).toBeNull();
        expect(r.rows).toEqual([
            { externalStaffId: "S001", name: "Tan, Wei Ling", costCentre: "OPS" },
            { externalStaffId: "S002", name: "Priya", costCentre: null },
        ]);
    });
    it("asks for the columns it needs", () => {
        expect(readStaffCsv("email,phone\na,b\n").error).toMatch(/staff ID/);
    });
});

describe("statement CSV", async () => {
    const { statementCsv } = await import("@/lib/statement");
    it("stops a name being read as a spreadsheet formula", () => {
        const csv = statementCsv({
            month: "2026-12", timeZone: "Asia/Singapore", fromUtc: "", toUtc: "", units: 1, amount: 1, unpricedUnits: 0,
            consumers: [{ consumerId: 1, externalStaffId: "S1", name: "=HYPERLINK(\"x\")", costCentre: null, units: 1, amount: 1, unpricedUnits: 0,
                lines: [{ atLocal: "2026-12-01T09:00:00", sku: "A", name: "Cola", quantity: 1, unitPrice: 1, amount: 1, kind: "take" }] }],
        }, "SGD");
        expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
        expect(csv.split("\r\n")[0]).toContain("Amount (SGD)");
    });
    it("writes an undo's negative quantity and amount as numbers a spreadsheet can add", () => {
        const csv = statementCsv({
            month: "2026-12", timeZone: "Asia/Singapore", fromUtc: "", toUtc: "", units: 0, amount: 0, unpricedUnits: 0,
            consumers: [{ consumerId: 1, externalStaffId: "-S1", name: "Mei", costCentre: null, units: 0, amount: 0, unpricedUnits: 0,
                lines: [{ atLocal: "2026-12-01T09:00:00", sku: "A", name: "Cola", quantity: -1, unitPrice: 2, amount: -2, kind: "undo" }] }],
        }, "SGD");
        const row = csv.split("\r\n")[1];
        expect(row).toContain(`,-1,2,-2,`);
        expect(row.startsWith(`"'-S1"`)).toBe(true); // text that looks like a formula is still guarded
    });
});

describe("pairing code", () => {
    it("ignores case, spaces and dashes", () => {
        expect(normalizeCode(" abcd-efgh ")).toBe("ABCDEFGH");
    });
});

describe("currency", () => {
    it("takes Dock Optimizer's currency and falls back to the operator's for none or nonsense", async () => {
        const { currencyOf } = await import("@/lib/money");
        expect(currencyOf("sgd", "USD")).toBe("SGD");
        expect(currencyOf(null, "SGD")).toBe("SGD");
        expect(currencyOf("dollars", "SGD")).toBe("SGD");
        expect(currencyOf("", "USD")).toBe("USD");
    });
});

describe("simulated latency", () => {
    it("works only outside production, and is capped", async () => {
        const { simulatedLatencyMs } = await import("@/lib/dock");
        expect(simulatedLatencyMs({ NODE_ENV: "development", DOCK_SIMULATED_LATENCY_MS: "197" })).toBe(197);
        expect(simulatedLatencyMs({ NODE_ENV: "production", DOCK_SIMULATED_LATENCY_MS: "197" })).toBe(0);
        expect(simulatedLatencyMs({ NODE_ENV: "development" })).toBe(0);
        expect(simulatedLatencyMs({ NODE_ENV: "development", DOCK_SIMULATED_LATENCY_MS: "-5" })).toBe(0);
        expect(simulatedLatencyMs({ NODE_ENV: "development", DOCK_SIMULATED_LATENCY_MS: "999999" })).toBe(5000);
    });
});

describe("card amounts", () => {
    it("turns a price into the processor's minor units", async () => {
        const { toMinorUnits } = await import("@/lib/money");
        expect(toMinorUnits(3.5, "SGD")).toBe(350);
        expect(toMinorUnits(0.1 + 0.2, "USD")).toBe(30);
        expect(toMinorUnits(500, "JPY")).toBe(500);
    });
    it("prices a basket from the catalog and refuses what a card can't pay for", async () => {
        const { priceBasket } = await import("@/lib/money");
        const items = [{ sku: "A", name: "Coke", unitPrice: 1.5, available: 2 }, { sku: "B", name: "Apple", unitPrice: null, available: 9 }];
        expect(priceBasket(items, [{ sku: "A", quantity: 2 }])).toEqual({ total: 3, lines: [{ sku: "A", quantity: 2, unitPrice: 1.5 }] });
        expect(priceBasket(items, [{ sku: "A", quantity: 3 }])).toBe("Only 2 Coke left.");
        expect(priceBasket(items, [{ sku: "B", quantity: 1 }])).toBe("Apple has no price, so it can't be bought by card.");
        expect(priceBasket(items, [{ sku: "Z", quantity: 1 }])).toMatch(/no longer here/);
    });
});

describe("kiosk basket", async () => {
    const { fitCart, namesFor } = await import("@/components/kiosk/basket");
    const shelf = [{ sku: "FC-KAYA", name: "Kaya toast pack", available: 1 }, { sku: "FC-YAKULT", name: "Yakult", available: 8 }];
    it("drops what left the shelf and caps what ran low", () => {
        expect(fitCart({ "FC-KAYA": 3, "FC-KOPI": 1, "FC-YAKULT": 2 }, shelf)).toEqual({ "FC-KAYA": 1, "FC-YAKULT": 2 });
        expect(fitCart({ "FC-KAYA": 1 }, [{ sku: "FC-KAYA", name: "Kaya", available: 0 }])).toEqual({});
    });
    it("names items instead of SKUs in a refusal", () => {
        expect(namesFor("FC-YAKULT isn't stocked here.", shelf)).toBe("Yakult isn't stocked here.");
        expect(namesFor("FC-KOPI isn't stocked here.", shelf)).toBe("FC-KOPI isn't stocked here.");
    });
});

describe("statement with card sales", async () => {
    const { splitStatement, statementCsv } = await import("@/lib/statement");
    const line = (over: object) => ({ atLocal: "2026-12-30T16:22:46", sku: "COLA", name: "Cola", quantity: 1, unitPrice: 2.5, amount: 2.5, kind: "take", ...over });
    const s = {
        month: "2026-12", timeZone: "America/Los_Angeles", fromUtc: "", toUtc: "", units: 3, amount: 5, unpricedUnits: 0, currency: "USD",
        consumers: [
            { consumerId: 1, externalStaffId: "S1", name: "Mei", costCentre: "Kitchen", units: 1, amount: 2.5, unpricedUnits: 0, lines: [line({ takeId: 1, settlement: "account" })] },
            { consumerId: 18, externalStaffId: "PAID-31", name: "Paid at Lobby fridge", costCentre: "PAID", units: 1, amount: 2.5, unpricedUnits: 0, lines: [
                line({ takeId: 159, settlement: "paid", paymentReference: "pi_A" }),
                line({ takeId: 160, settlement: "paid", paymentReference: "pi_B", sku: "CHIPS", amount: 2, unitPrice: 2 }),
                line({ takeId: 160, settlement: "paid", paymentReference: "pi_B", sku: "CHIPS", amount: -2, unitPrice: 2, quantity: -1, kind: "undo", atLocal: "2026-12-30T16:23:30" }),
            ] },
        ],
    };
    const fridges = [{ doStorageLocationId: 31, name: "Harbour Tower lobby" }];
    it("lists staff on account apart from card payments, each named by fridge with its Stripe id", () => {
        const { staff, card } = splitStatement(s, fridges);
        expect(staff.map((p) => p.externalStaffId)).toEqual(["S1"]);
        expect(card).toEqual([
            { reference: "pi_A", takeId: 159, atLocal: "2026-12-30T16:22:46", fridge: "Harbour Tower lobby", units: 1, amount: 2.5, refunded: 0 },
            { reference: "pi_B", takeId: 160, atLocal: "2026-12-30T16:22:46", fridge: "Harbour Tower lobby", units: 0, amount: 0, refunded: 2 },
        ]);
    });
    it("falls back to Dock Optimizer's location name when no kiosk here sells from it", () => {
        expect(splitStatement(s, []).card[0].fridge).toBe("Lobby fridge");
    });
    it("writes card rows with the fridge, the payment and the take", () => {
        const rows = statementCsv(s, "USD", fridges).split("\r\n");
        expect(rows[0]).toContain(`"Paid by","Fridge","Payment reference","Take"`);
        expect(rows[1]).toContain(`"S1","Mei","Kitchen","On account","","",1,`);
        expect(rows[2]).toContain(`"","Card sale","","Card","Harbour Tower lobby","pi_A",159,`);
    });
});

describe("sign-up and setup", async () => {
    const { setupSteps } = await import("@/lib/setupSteps");
    const { countryOf, CURRENCIES } = await import("@/lib/countries");
    const { wordsFor } = await import("@/lib/words");
    const org = { kind: "business", country: "SG", currency: "SGD", passesEnabled: true, cardEnabled: false, freeEnabled: false, modesChosenAt: new Date(), staffKeyCipher: null };
    const facts = { org, kiosks: 0, paired: 0, items: null, stripeReady: true };

    it("sets the currency from the country", () => {
        expect(countryOf("SG")?.currency).toBe("SGD");
        expect(countryOf("MY")?.currency).toBe("MYR");
        expect(countryOf("XX")).toBeNull();
        expect(new Set(CURRENCIES).size).toBe(CURRENCIES.length);
    });
    it("asks for people only when passes or free taking are on, and payments only for card", () => {
        expect(setupSteps(facts).map((s) => s.key)).toEqual(["org", "how", "fridge", "items", "people", "pair"]);
        expect(setupSteps({ ...facts, org: { ...org, passesEnabled: false, cardEnabled: true } }).map((s) => s.key)).toEqual(["org", "how", "fridge", "items", "payments", "pair"]);
        expect(setupSteps({ ...facts, org: { ...org, kind: "nonprofit", passesEnabled: false, freeEnabled: true } }).find((s) => s.key === "people")?.title).toBe("Guest record");
    });
    it("marks steps done from what exists, however it was done", () => {
        const done = setupSteps({ ...facts, kiosks: 2, paired: 1, items: 4, org: { ...org, staffKeyCipher: "x" } });
        expect(done.every((s) => s.done)).toBe(true);
        expect(done.find((s) => s.key === "pair")?.summary).toBe("1 of 2 paired");
        expect(setupSteps({ ...facts, org: { ...org, modesChosenAt: null } }).find((s) => s.key === "how")?.done).toBe(false);
    });
    it("uses nonprofit words for a nonprofit", () => {
        expect(wordsFor("nonprofit").people).toBe("Guests and staff");
        expect(wordsFor("nonprofit").amount).toBe("Value taken");
        expect(wordsFor("business").people).toBe("Staff");
        expect(wordsFor(null).people).toBe("Staff");
    });
});

describe("free taking", async () => {
    const { identifiedBy } = await import("@/lib/tap");
    it("records a free take as no one identified", () => {
        expect(identifiedBy({ enrolAttempts: 0, mode: "free" })).toBe("none");
        expect(identifiedBy({ enrolAttempts: 1, mode: "pass" })).toBe("staff_id");
        expect(identifiedBy({ enrolAttempts: 0, mode: "pass" })).toBe("badge");
    });
});

describe("statement month", async () => {
    const { monthIn } = await import("@/lib/statement");
    it("is the month where the org is, not in UTC", () => {
        const newYearUtc = new Date("2027-01-01T05:38:00Z");
        expect(monthIn("America/Chicago", newYearUtc)).toBe("2026-12");
        expect(monthIn("Asia/Singapore", newYearUtc)).toBe("2027-01");
        expect(monthIn("Not/AZone", newYearUtc)).toBe("2027-01");
    });
});

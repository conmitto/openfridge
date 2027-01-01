import "server-only";
import { dockCall, type Statement, type StatementLine } from "./dock";

export function monthOrCurrent(raw: string | undefined): string {
    if (raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return raw;
    return new Date().toISOString().slice(0, 7);
}

export async function loadStatement(staffKey: string, month: string) {
    return dockCall<Statement>(staffKey, "GET", `/api/v1/consumers/statement?month=${month}`);
}

/** The month it is now in a time zone, as YYYY-MM. An unknown zone falls back to UTC. */
export function monthIn(timeZone: string, now: Date = new Date()): string {
    try {
        const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now);
        return `${parts.find((p) => p.type === "year")!.value}-${parts.find((p) => p.type === "month")!.value}`;
    } catch {
        return now.toISOString().slice(0, 7);
    }
}

/**
 * The statement for the month asked for, or, with none asked, for the month it is now where the org
 * is. Dock Optimizer's statement says the org's time zone, so on the last evening or first morning of
 * a month, when UTC has already moved on, the month is asked for again in that zone.
 */
export async function loadStatementFor(staffKey: string, raw: string | null | undefined) {
    const asked = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : null;
    let month = asked ?? new Date().toISOString().slice(0, 7);
    let r = await loadStatement(staffKey, month);
    if (!asked && r.data?.timeZone) {
        const local = monthIn(r.data.timeZone);
        if (local !== month) { month = local; r = await loadStatement(staffKey, month); }
    }
    return { month, r };
}

const cell = (v: unknown) => {
    // A number goes out as a number, so an undo's -1 and -2.00 still add up in a spreadsheet.
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    const s = v === null || v === undefined ? "" : String(v);
    // Text is quoted, and kept from being read as a formula.
    return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};

/** A fridge's kiosk, for naming card sales by the fridge rather than by Dock Optimizer's "paid at" person. */
export type FridgeName = { doStorageLocationId: number; name: string };

const isPaid = (l: StatementLine) => l.settlement === "paid";

/**
 * Card sales are recorded in Dock Optimizer against one "paid at" person per location (staff ID
 * PAID-{location}). Here they are named by the fridge whose kiosk sells from that location.
 */
export function fridgeOf(consumer: { externalStaffId: string; name: string }, fridges: FridgeName[]): string {
    const m = /^(?:PAID|CARD)-(\d+)$/.exec(consumer.externalStaffId);
    const kiosk = m ? fridges.find((f) => f.doStorageLocationId === Number(m[1])) : undefined;
    return kiosk?.name ?? consumer.name.replace(/^(Paid at|Card sales,)\s*/i, "");
}

export type CardSale = { reference: string; takeId: number | null; atLocal: string; fridge: string; units: number; amount: number; refunded: number };
export type StaffRow = { consumerId: number; externalStaffId: string; name: string; costCentre: string | null; units: number; amount: number };

/** The statement in two parts: what staff put on account, and each card payment with what was refunded. */
export function splitStatement(s: Statement, fridges: FridgeName[]): { staff: StaffRow[]; card: CardSale[] } {
    const staff: StaffRow[] = [];
    const card = new Map<string, CardSale>();
    for (const c of s.consumers) {
        const onAccount = c.lines.filter((l) => !isPaid(l));
        if (onAccount.length) {
            staff.push({ consumerId: c.consumerId, externalStaffId: c.externalStaffId, name: c.name, costCentre: c.costCentre,
                units: round(onAccount.reduce((t, l) => t + l.quantity, 0)), amount: round(onAccount.reduce((t, l) => t + (l.amount ?? 0), 0)) });
        }
        for (const l of c.lines.filter(isPaid)) {
            const ref = l.paymentReference ?? `take ${l.takeId ?? "?"}`;
            const sale = card.get(ref) ?? { reference: ref, takeId: l.takeId ?? null, atLocal: l.atLocal, fridge: fridgeOf(c, fridges), units: 0, amount: 0, refunded: 0 };
            sale.units = round(sale.units + l.quantity);
            sale.amount = round(sale.amount + (l.amount ?? 0));
            if (l.kind !== "take") sale.refunded = round(sale.refunded - (l.amount ?? 0));
            if (l.atLocal < sale.atLocal) sale.atLocal = l.atLocal;
            card.set(ref, sale);
        }
    }
    return { staff, card: [...card.values()].sort((a, b) => a.atLocal.localeCompare(b.atLocal) || a.reference.localeCompare(b.reference)) };
}

const round = (n: number) => Math.round(n * 10_000) / 10_000;

export function statementCsv(s: Statement, currency: string, fridges: FridgeName[] = []): string {
    const out = [["Staff ID", "Name", "Cost centre", "Paid by", "Fridge", "Payment reference", "Take", "When (local)", "SKU", "Item", "Quantity",
        `Unit price (${currency})`, `Amount (${currency})`, "Kind"].map(cell).join(",")];
    for (const c of s.consumers) {
        for (const l of c.lines) {
            const paid = isPaid(l);
            out.push([paid ? "" : c.externalStaffId, paid ? "Card sale" : c.name, paid ? "" : c.costCentre, paid ? "Card" : "On account",
                paid ? fridgeOf(c, fridges) : "", paid ? l.paymentReference : "", l.takeId ?? "",
                l.atLocal.replace("T", " ").slice(0, 19), l.sku, l.name, l.quantity, l.unitPrice, l.amount, l.kind].map(cell).join(","));
        }
    }
    return out.join("\r\n") + "\r\n";
}

import "server-only";
import { dockCall, type Statement } from "./dock";

export function monthOrCurrent(raw: string | undefined): string {
    if (raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return raw;
    return new Date().toISOString().slice(0, 7);
}

export async function loadStatement(staffKey: string, month: string) {
    return dockCall<Statement>(staffKey, "GET", `/api/v1/consumers/statement?month=${month}`);
}

const cell = (v: unknown) => {
    // A number goes out as a number, so an undo's -1 and -2.00 still add up in a spreadsheet.
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    const s = v === null || v === undefined ? "" : String(v);
    // Text is quoted, and kept from being read as a formula.
    return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};

export function statementCsv(s: Statement, currency: string): string {
    const out = [["Staff ID", "Name", "Cost centre", "When (local)", "SKU", "Item", "Quantity", `Unit price (${currency})`, `Amount (${currency})`, "Kind"].map(cell).join(",")];
    for (const c of s.consumers) {
        for (const l of c.lines) {
            out.push([c.externalStaffId, c.name, c.costCentre, l.atLocal.replace("T", " ").slice(0, 19), l.sku, l.name, l.quantity, l.unitPrice, l.amount, l.kind].map(cell).join(","));
        }
    }
    return out.join("\r\n") + "\r\n";
}

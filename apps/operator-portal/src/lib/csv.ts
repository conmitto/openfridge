/** Small CSV reader: commas, double-quoted fields, "" inside quotes. */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
            else if (c === '"') quoted = false;
            else field += c;
        } else if (c === '"') quoted = true;
        else if (c === ",") { row.push(field); field = ""; }
        else if (c === "\n" || c === "\r") {
            if (c === "\r" && text[i + 1] === "\n") i++;
            row.push(field); field = "";
            if (row.some((f) => f.trim())) rows.push(row);
            row = [];
        } else field += c;
    }
    row.push(field);
    if (row.some((f) => f.trim())) rows.push(row);
    return rows;
}

export interface StaffRow { externalStaffId: string; name: string; costCentre: string | null }

/** Reads a staff list with a header row naming staff ID, name and (optionally) cost centre. */
export function readStaffCsv(text: string): { rows: StaffRow[]; error: string | null } {
    const all = parseCsv(text.replace(/^\uFEFF/, ""));
    if (all.length < 2) return { rows: [], error: "The file needs a header row and at least one person." };
    const head = all[0].map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ""));
    const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
    const id = col("staffid", "externalstaffid", "employeeid", "id");
    const name = col("name", "fullname");
    const cc = col("costcentre", "costcenter", "department");
    if (id < 0 || name < 0) return { rows: [], error: "The header needs a staff ID column and a name column." };
    const rows = all.slice(1).map((r) => ({
        externalStaffId: (r[id] ?? "").trim(),
        name: (r[name] ?? "").trim(),
        costCentre: cc >= 0 ? (r[cc] ?? "").trim() || null : null,
    }));
    if (rows.length > 5000) return { rows: [], error: "At most 5,000 people per file." };
    return { rows, error: null };
}

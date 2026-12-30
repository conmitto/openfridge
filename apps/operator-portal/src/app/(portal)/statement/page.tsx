import Link from "next/link";
import { requireOrg } from "@/lib/operator";
import { currencyOf, formatMoney } from "@/lib/money";
import { loadStatement, monthOrCurrent } from "@/lib/statement";
import { staffKeyOf } from "@/lib/staffKey";

export default async function StatementPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
    const op = await requireOrg();
    const month = monthOrCurrent((await searchParams).month);
    const key = staffKeyOf(op.org);
    if (!key) return <p>Save a staff-list key on <Link href="/dashboard">Setup</Link> first.</p>;

    const r = await loadStatement(key, month);
    const s = r.data;
    const cur = currencyOf(s?.currency, op.org.currency);

    return (
        <section style={{ maxWidth: 960, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Monthly statement</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                What each person took, at the price on the day they took it. This is read from Dock Optimizer, which keeps the record.
            </p>
            <form style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label htmlFor="month" style={{ fontWeight: 600 }}>Month</label>
                <input id="month" name="month" type="month" defaultValue={month} className="input-dark" style={{ minHeight: 40 }} />
                <button className="btn-secondary" style={{ minHeight: 40 }}>Show</button>
                <a className="btn-primary" href={`/statement-csv?month=${month}`} style={{ minHeight: 40, display: "inline-flex", alignItems: "center", padding: "0 16px" }}>Download CSV</a>
            </form>
            {!s ? <p role="alert">{r.error}</p> : (
                <>
                    <p style={{ margin: 0 }} data-testid="statement-summary">
                        {s.consumers.length} people · {s.units} items · <strong>{formatMoney(s.amount, cur)}</strong>
                        {s.unpricedUnits > 0 && ` · ${s.unpricedUnits} items had no price`} · times in {s.timeZone}
                    </p>
                    <table className="data-table">
                        <thead><tr><th>Staff ID</th><th>Name</th><th>Cost centre</th><th>Items</th><th>Amount</th></tr></thead>
                        <tbody>
                            {s.consumers.map((c) => (
                                <tr key={c.consumerId}>
                                    <td>{c.externalStaffId}</td><td>{c.name}</td><td>{c.costCentre ?? ""}</td>
                                    <td>{c.units}</td><td>{formatMoney(c.amount, cur)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </>
            )}
        </section>
    );
}

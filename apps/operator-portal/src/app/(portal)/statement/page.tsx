import Link from "next/link";
import { requireOrg } from "@/lib/operator";
import { currencyOf, formatMoney } from "@/lib/money";
import { loadStatement, monthOrCurrent, splitStatement } from "@/lib/statement";
import { fridgeNames } from "@/lib/fridges";
import { staffKeyOf } from "@/lib/staffKey";

export default async function StatementPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
    const op = await requireOrg();
    const month = monthOrCurrent((await searchParams).month);
    const key = staffKeyOf(op.org);
    if (!key) return <p>Save a staff-list key on <Link href="/dashboard">Setup</Link> first.</p>;

    const r = await loadStatement(key, month);
    const s = r.data;
    const cur = currencyOf(s?.currency, op.org.currency);
    const parts = s ? splitStatement(s, await fridgeNames(op.org.id)) : null;

    return (
        <section style={{ maxWidth: 960, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Monthly statement</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                What staff put on account and what was paid by card, at the price it was sold at. This is read from Dock Optimizer, which keeps the record.
            </p>
            <form style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label htmlFor="month" style={{ fontWeight: 600 }}>Month</label>
                <input id="month" name="month" type="month" defaultValue={month} className="input-dark" style={{ minHeight: 40 }} />
                <button className="btn-secondary" style={{ minHeight: 40 }}>Show</button>
                <a className="btn-primary" href={`/statement-csv?month=${month}`} style={{ minHeight: 40, display: "inline-flex", alignItems: "center", padding: "0 16px" }}>Download CSV</a>
            </form>
            {!s || !parts ? <p role="alert">{r.error}</p> : (
                <>
                    <p style={{ margin: 0 }} data-testid="statement-summary">
                        <strong>{formatMoney(s.amount, cur)}</strong> in all
                        {parts.staff.length > 0 && <> · on account {formatMoney(s.accountAmount ?? parts.staff.reduce((t, p) => t + p.amount, 0), cur)} by {parts.staff.length} {parts.staff.length === 1 ? "person" : "people"}</>}
                        {parts.card.length > 0 && <> · paid by card {formatMoney(s.paidAmount ?? parts.card.reduce((t, c) => t + c.amount, 0), cur)} in {parts.card.length} {parts.card.length === 1 ? "payment" : "payments"}</>}
                        {s.unpricedUnits > 0 && ` · ${s.unpricedUnits} items had no price`} · times in {s.timeZone}
                    </p>
                    {parts.staff.length > 0 && (
                        <>
                            <h2 style={{ fontSize: 20, fontWeight: 700, margin: "8px 0 0" }}>On account</h2>
                            <table className="data-table">
                                <thead><tr><th>Staff ID</th><th>Name</th><th>Cost centre</th><th>Items</th><th>Amount</th></tr></thead>
                                <tbody>
                                    {parts.staff.map((c) => (
                                        <tr key={c.consumerId}>
                                            <td>{c.externalStaffId}</td><td>{c.name}</td><td>{c.costCentre ?? ""}</td>
                                            <td>{c.units}</td><td>{formatMoney(c.amount, cur)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    )}
                    {parts.card.length > 0 && (
                        <>
                            <h2 style={{ fontSize: 20, fontWeight: 700, margin: "8px 0 0" }}>Card sales</h2>
                            <table className="data-table">
                                <thead><tr><th>When</th><th>Fridge</th><th>Items</th><th>Amount</th><th>Stripe payment</th></tr></thead>
                                <tbody>
                                    {parts.card.map((c) => (
                                        <tr key={c.reference}>
                                            <td>{c.atLocal.replace("T", " ").slice(0, 16)}</td><td>{c.fridge}</td><td>{c.units}</td>
                                            <td>{formatMoney(c.amount, cur)}{c.refunded > 0 && <span style={{ color: "var(--text-secondary)" }}> ({c.amount === 0 ? "refunded" : `${formatMoney(c.refunded, cur)} refunded`})</span>}</td>
                                            <td style={{ fontFamily: "monospace", fontSize: 13 }}>{c.reference}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    )}
                    {parts.staff.length === 0 && parts.card.length === 0 && <p style={{ margin: 0 }}>Nothing was taken this month.</p>}
                </>
            )}
        </section>
    );
}

import Link from "next/link";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/operator";
import { dockCall, type Catalog } from "@/lib/dock";
import { decryptSecret } from "@/lib/secrets";
import { currencyOf, formatMoney } from "@/lib/money";
import { wordsFor } from "@/lib/words";

export const metadata = { title: "What's in it · Open Fridge" };

// Items, prices and stock live in Dock Optimizer. Until Open Fridge can add them there itself, this
// step shows what each fridge holds and sends the operator to Dock Optimizer's import.
export default async function ItemsPage() {
    const op = await requireOrg();
    const w = wordsFor(op.org.kind);
    const doBase = (process.env.DOCK_OPTIMIZER_BASE_URL ?? "").replace(/\/+$/, "");
    const kiosks = await db.kiosk.findMany({ where: { orgId: op.org.id, active: true }, orderBy: { createdAt: "asc" } });
    const fridges = await Promise.all(kiosks.map(async (k) => {
        const r = await dockCall<Catalog>(decryptSecret(k.doKeyCipher), "GET", "/api/v1/kiosk/catalog");
        return { id: k.id, name: k.name, items: r.data?.items ?? null, currency: currencyOf(r.data?.currency, op.org.currency), error: r.error };
    }));

    return (
        <section style={{ maxWidth: 720, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>What&apos;s in it</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                Items, {op.org.cardEnabled ? "prices" : "values"} and stock are kept in Dock Optimizer.
                {op.org.cardEnabled ? " Every item sold by card needs a price." : " A value is optional; it shows what was taken, not a bill."}
            </p>
            <div className="glass-card" style={{ padding: 20, display: "grid", gap: 8 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Add items from a spreadsheet</h2>
                <p style={{ margin: 0 }}>
                    Download the template, fill in a row per item (name, {w.price.toLowerCase()}, how many), and import it in Dock Optimizer.
                    It reads CSV and Excel files; from Google Sheets, use File, Download, CSV.
                </p>
                {doBase && (
                    <p style={{ margin: 0, display: "flex", gap: 12, flexWrap: "wrap" }}>
                        <a className="btn-secondary" href={`${doBase}/Inventory/Template`} target="_blank" rel="noreferrer" style={{ minHeight: 40, padding: "8px 16px", textDecoration: "none" }}>Download the template</a>
                        <a className="btn-primary" href={`${doBase}/Inventory`} target="_blank" rel="noreferrer" style={{ minHeight: 40, padding: "8px 16px", textDecoration: "none" }}>Import in Dock Optimizer</a>
                    </p>
                )}
            </div>
            {fridges.length === 0 && <p style={{ margin: 0 }}>Add a fridge first, on <Link href="/kiosks">Kiosks</Link>.</p>}
            {fridges.map((f) => (
                <div key={f.id} className="glass-card" style={{ padding: 20, display: "grid", gap: 8 }}>
                    <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{f.name}</h2>
                    {f.items === null ? <p role="alert" style={{ margin: 0 }}>Couldn&apos;t read this fridge&apos;s items: {f.error}</p>
                        : f.items.length === 0 ? <p style={{ margin: 0 }}>No items yet.</p>
                        : (
                            <table className="data-table">
                                <thead><tr><th>Item</th><th>{op.org.cardEnabled ? "Price" : "Value"}</th><th>In stock</th></tr></thead>
                                <tbody>{f.items.map((i) => (
                                    <tr key={i.sku}><td>{i.name}</td>
                                        <td>{i.unitPrice === null ? (op.org.cardEnabled ? "No price: not sold by card" : "—") : formatMoney(i.unitPrice, f.currency)}</td>
                                        <td>{i.available}</td></tr>
                                ))}</tbody>
                            </table>
                        )}
                </div>
            ))}
            <p style={{ margin: 0 }}><Link href="/setup">Back to setup</Link></p>
        </section>
    );
}

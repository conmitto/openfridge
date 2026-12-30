import { db } from "@/lib/db";
import { dockCall, type Catalog } from "@/lib/dock";
import { kioskKey } from "@/lib/kioskAuth";
import { requireOrg } from "@/lib/operator";
import { addKiosk, removeKiosk, replaceKey, unpair } from "./actions";
import PairButton from "./PairButton";

export default async function KiosksPage({ searchParams }: { searchParams: Promise<{ error?: string; keyError?: string; kiosk?: string }> }) {
    const op = await requireOrg();
    const { error, keyError, kiosk: keyErrorFor } = await searchParams;
    const kiosks = await db.kiosk.findMany({ where: { orgId: op.org.id, active: true }, orderBy: { createdAt: "asc" } });
    // Ask Dock Optimizer whether each key still works, so a revoked one shows here and not only at the fridge.
    const refused = new Set((await Promise.all(kiosks.map(async (k) =>
        (await dockCall<Catalog>(kioskKey(k), "GET", "/api/v1/kiosk/catalog")).status === 401 ? k.id : null))).filter(Boolean));

    return (
        <section style={{ maxWidth: 860, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Kiosks</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                One kiosk per fridge. Each uses its own Dock Optimizer kiosk key, which can only show that fridge&apos;s items,
                find a person by pass and record what they take.
            </p>

            {kiosks.map((k) => (
                <div key={k.id} className="glass-card" style={{ padding: 20, display: "grid", gap: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                        <div>
                            <div style={{ fontWeight: 700, fontSize: 18 }}>{k.name}</div>
                            <div style={{ color: "var(--text-secondary)", fontSize: 14 }}>
                                Dock Optimizer location: {k.doLocationName} · {k.pairedAt ? `paired ${k.pairedAt.toISOString().slice(0, 10)}` : "no screen paired"}
                            </div>
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            {k.pairedAt && (
                                <form action={unpair}>
                                    <input type="hidden" name="kioskId" value={k.id} />
                                    <button className="btn-secondary" style={{ minHeight: 40 }}>Unpair screen</button>
                                </form>
                            )}
                            <form action={removeKiosk}>
                                <input type="hidden" name="kioskId" value={k.id} />
                                <button className="btn-danger" style={{ minHeight: 40 }}>Remove</button>
                            </form>
                        </div>
                    </div>
                    {refused.has(k.id) && (
                        <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>
                            Dock Optimizer no longer accepts this kiosk&apos;s key, so the fridge is closed. Make a new kiosk key for {k.doLocationName} in
                            Dock Optimizer (Inventory, Settings, Kiosks) and paste it below. The screen stays paired.
                        </p>
                    )}
                    <details open={refused.has(k.id) || keyErrorFor === k.id}>
                        <summary style={{ cursor: "pointer", color: "var(--text-secondary)" }}>Replace this kiosk&apos;s key</summary>
                        <form action={replaceKey} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                            <input type="hidden" name="kioskId" value={k.id} />
                            <input aria-label="New Dock Optimizer kiosk key" name="kioskKey" type="password" required autoComplete="off" placeholder="do_live_…" className="input-dark" style={{ minHeight: 40, flex: 1, minWidth: 240 }} />
                            <button className="btn-primary" style={{ minHeight: 40 }}>Save key</button>
                        </form>
                        {keyError && keyErrorFor === k.id && <p role="alert" style={{ color: "var(--accent-rose)", margin: "8px 0 0" }}>{keyError}</p>}
                    </details>
                    <PairButton kioskId={k.id} />
                </div>
            ))}

            <form action={addKiosk} className="glass-card" style={{ padding: 20, display: "grid", gap: 12 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Add a kiosk</h2>
                <label htmlFor="name" style={{ fontWeight: 600 }}>Name</label>
                <input id="name" name="name" required maxLength={80} placeholder="Level 3 pantry" className="input-dark" style={{ minHeight: 44 }} />
                <label htmlFor="kioskKey" style={{ fontWeight: 600 }}>Dock Optimizer kiosk key</label>
                <input id="kioskKey" name="kioskKey" type="password" required autoComplete="off" placeholder="do_live_…" className="input-dark" style={{ minHeight: 44 }} />
                {error && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>{error}</p>}
                <button className="btn-primary" style={{ minHeight: 44 }}>Add kiosk</button>
            </form>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: 0 }}>
                Removing a kiosk deletes its key here. Revoke the key in Dock Optimizer too.
            </p>
        </section>
    );
}

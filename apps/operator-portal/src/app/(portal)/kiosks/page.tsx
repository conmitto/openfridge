import { db } from "@/lib/db";
import { requireOrg } from "@/lib/operator";
import { addKiosk, removeKiosk, setCamera, unpair } from "./actions";
import PairButton from "./PairButton";

export default async function KiosksPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    const op = await requireOrg();
    const { error } = await searchParams;
    const kiosks = await db.kiosk.findMany({ where: { orgId: op.org.id, active: true }, orderBy: { createdAt: "asc" } });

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
                            <form action={setCamera}>
                                <input type="hidden" name="kioskId" value={k.id} />
                                <input type="hidden" name="on" value={k.cameraEnabled ? "0" : "1"} />
                                <button className="btn-secondary" style={{ minHeight: 40 }}>Camera: {k.cameraEnabled ? "on" : "off"}</button>
                            </form>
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

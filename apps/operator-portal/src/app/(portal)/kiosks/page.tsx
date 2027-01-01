import { db } from "@/lib/db";
import { dockCall, type Catalog } from "@/lib/dock";
import { kioskKey } from "@/lib/kioskAuth";
import { requireOrg } from "@/lib/operator";
import { addKiosk, addKioskByCode, removeKiosk, replaceKey, unpair, useThisScreen } from "./actions";
import PairButton from "./PairButton";
import DockSteps from "@/components/DockSteps";

export default async function KiosksPage({ searchParams }: { searchParams: Promise<{ error?: string; keyError?: string; kiosk?: string; codeError?: string; added?: string }> }) {
    const op = await requireOrg();
    const { error, keyError, kiosk: keyErrorFor, codeError, added } = await searchParams;
    const doBase = (process.env.DOCK_OPTIMIZER_BASE_URL ?? "").replace(/\/+$/, "");
    const nonprofit = op.org.kind === "nonprofit";
    const kiosks = await db.kiosk.findMany({ where: { orgId: op.org.id, active: true }, orderBy: { createdAt: "asc" } });
    // Ask Dock Optimizer whether each key still works, so a revoked one shows here and not only at the fridge.
    const refused = new Set((await Promise.all(kiosks.map(async (k) =>
        (await dockCall<Catalog>(kioskKey(k), "GET", "/api/v1/kiosk/catalog")).status === 401 ? k.id : null))).filter(Boolean));

    return (
        <section style={{ maxWidth: 860, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Kiosks</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                One kiosk per fridge. Add a fridge with a code from Dock Optimizer, then pair the iPad that sits on it.
                Each fridge gets its own key, which can only show that fridge&apos;s items and record what is taken.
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
                    {added === k.id && (
                        <div role="status" style={{ display: "grid", gap: 8, padding: 12, border: "1px solid var(--accent-emerald)", borderRadius: 12 }}>
                            <span>Added. Now pair the iPad on this fridge.</span>
                            <span style={{ color: "var(--text-secondary)", fontSize: 14 }}>
                                Are you on that iPad now? Use this screen, and you&apos;ll be signed out here so the fridge can&apos;t open your account.
                                For another iPad, make a code below and type it at /kiosk on that iPad.
                            </span>
                            <form action={useThisScreen}>
                                <input type="hidden" name="kioskId" value={k.id} />
                                <button className="btn-primary" style={{ minHeight: 44 }}>Use this screen for {k.name}</button>
                            </form>
                        </div>
                    )}
                    {refused.has(k.id) && (
                        <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>
                            Dock Optimizer no longer accepts this kiosk&apos;s key, so the fridge is closed. Make a new pairing code for {k.doLocationName} in
                            Dock Optimizer (Inventory, Kiosks) and type it under Add a fridge. The screen stays paired.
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

            {kiosks.length === 0 && doBase && <DockSteps doBase={doBase} nonprofit={nonprofit} hasAccount={false} />}

            <form action={addKioskByCode} className="glass-card" style={{ padding: 20, display: "grid", gap: 12 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{kiosks.length === 0 ? "Add your first fridge" : "Add another fridge"}</h2>
                <label htmlFor="code" style={{ fontWeight: 600 }}>Pairing code from Dock Optimizer</label>
                <input id="code" name="code" required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12} placeholder="ABCD-2345"
                    className="input-dark" style={{ minHeight: 48, fontSize: 22, letterSpacing: "0.15em" }} aria-describedby="codeHelp" />
                <p id="codeHelp" style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14 }}>
                    In Dock Optimizer, Inventory, Kiosks, choose Pair a kiosk. The code lasts 15 minutes.
                    {kiosks.length > 0 && doBase && <> <a href={`${doBase}/Inventory/Kiosks`} target="_blank" rel="noreferrer">Open Kiosks in Dock Optimizer</a>.</>}
                </p>
                <label htmlFor="fridgeName" style={{ fontWeight: 600 }}>Name on the screen (optional)</label>
                <input id="fridgeName" name="name" maxLength={80} placeholder="Uses the fridge's name in Dock Optimizer" className="input-dark" style={{ minHeight: 44 }} />
                {codeError && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>{codeError}</p>}
                <button className="btn-primary" style={{ minHeight: 48 }}>Add fridge</button>
            </form>

            <details className="glass-card" style={{ padding: 20 }} open={Boolean(error)}>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>Or paste a kiosk key</summary>
                <form action={addKiosk} style={{ display: "grid", gap: 12, marginTop: 12 }}>
                    <label htmlFor="name" style={{ fontWeight: 600 }}>Name</label>
                    <input id="name" name="name" required maxLength={80} placeholder="Level 3 pantry" className="input-dark" style={{ minHeight: 44 }} />
                    <label htmlFor="kioskKey" style={{ fontWeight: 600 }}>Dock Optimizer kiosk key</label>
                    <input id="kioskKey" name="kioskKey" type="password" required autoComplete="off" placeholder="do_live_…" className="input-dark" style={{ minHeight: 44 }} />
                    {error && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>{error}</p>}
                    <button className="btn-secondary" style={{ minHeight: 44 }}>Add kiosk</button>
                </form>
            </details>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: 0 }}>
                Removing a kiosk deletes its key here. Revoke the key in Dock Optimizer too.
            </p>
        </section>
    );
}

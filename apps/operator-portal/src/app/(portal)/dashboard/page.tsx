import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireOperator } from "@/lib/operator";
import { encryptSecret } from "@/lib/secrets";
import { checkStaffKey } from "@/lib/staffKey";
import { stripeConfigured } from "@/lib/stripe";
import Link from "next/link";
import { CURRENCIES, countryOf } from "@/lib/countries";
import { loadSetup } from "@/lib/setup";
import { kindOf, wordsFor } from "@/lib/words";

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ keyError?: string; saved?: string; modulesError?: string }> }) {
    const op = await requireOperator();
    const { keyError, saved, modulesError } = await searchParams;

    async function saveSettings(form: FormData) {
        "use server";
        const me = await requireOperator();
        if (!me.org) redirect("/dashboard");
        const currency = String(form.get("currency") ?? me.org.currency);
        const key = String(form.get("staffKey") ?? "").trim();
        if (key) {
            const problem = await checkStaffKey(key);
            if (problem) redirect(`/dashboard?keyError=${encodeURIComponent(problem)}`);
        }
        await db.org.update({
            where: { id: me.org.id },
            data: { currency: CURRENCIES.includes(currency) ? currency : me.org.currency, ...(key ? { staffKeyCipher: encryptSecret(key) } : {}) },
        });
        revalidatePath("/dashboard");
        redirect("/dashboard?saved=1");
    }

    async function saveModules(form: FormData) {
        "use server";
        const me = await requireOperator();
        if (!me.org) redirect("/dashboard");
        const on = (name: string) => form.get(name) === "on";
        const passesEnabled = on("passes");
        const cardEnabled = on("card");
        const freeEnabled = kindOf(me.org.kind) === "nonprofit" ? on("free") : me.org.freeEnabled;
        if (!passesEnabled && !cardEnabled && !freeEnabled) redirect("/dashboard?modulesError=1");
        await db.org.update({
            where: { id: me.org.id },
            data: { passesEnabled, cardEnabled, freeEnabled, cameraEnabled: on("camera"), lockEnabled: on("lock"), modesChosenAt: me.org.modesChosenAt ?? new Date() },
        });
        revalidatePath("/dashboard");
        redirect("/dashboard?saved=1");
    }

    if (!op.org) redirect("/setup");
    const setup = await loadSetup(op.org);
    const w = wordsFor(op.org.kind);
    const nonprofit = kindOf(op.org.kind) === "nonprofit";

    const kioskCount = await db.kiosk.count({ where: { orgId: op.org.id, active: true } });
    const doBase = (process.env.DOCK_OPTIMIZER_BASE_URL ?? "").replace(/\/+$/, "");
    const cardHelp = stripeConfigured()
        ? "Anyone can pay at the screen. Sales are recorded in Dock Optimizer with the card payment's reference."
        : "Anyone can pay at the screen. Card payments aren't connected on this server yet, so the kiosk won't offer them.";
    return (
        <section style={{ maxWidth: 640, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>{op.org.name}</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                {nonprofit ? "Nonprofit" : "Business"}{countryOf(op.org.country) ? ` · ${countryOf(op.org.country)!.name}` : ""}
            </p>
            {setup.next && (
                <div className="glass-card" style={{ padding: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }} data-testid="setup-progress">
                    <span style={{ flex: 1 }}>Setup: {setup.done} of {setup.steps.length} done. Next: {setup.next.title}.</span>
                    <Link href="/setup" className="btn-primary" style={{ minHeight: 40, padding: "8px 16px", textDecoration: "none" }}>Continue setup</Link>
                </div>
            )}
            {doBase && (
                <div className="glass-card" style={{ padding: 16, display: "grid", gap: 8 }} data-testid="runs-on-do">
                    <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{ flex: 1 }}>Your inventory runs on Dock Optimizer: items, {nonprofit ? "values" : "prices"}, stock and reports.</span>
                        <a className="btn-secondary" href={`${doBase}/Inventory`} target="_blank" rel="noreferrer" style={{ minHeight: 40, padding: "8px 16px", textDecoration: "none" }}>Open in Dock Optimizer</a>
                    </div>
                    {kioskCount > 1 && (
                        <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14 }}>
                            Moving stock between your fridges, or from a store room? Transfers between locations are part of Inventory Manager in
                            Dock Optimizer. Your kiosks work the same with it or without it.
                        </p>
                    )}
                </div>
            )}
            {saved && <p role="status" style={{ color: "var(--accent-emerald)", margin: 0 }}>Saved.</p>}
            <form action={saveSettings} className="glass-card" style={{ padding: 24, display: "grid", gap: 12 }}>
                <label htmlFor="currency" style={{ fontWeight: 600 }}>Currency on the kiosk</label>
                <select id="currency" name="currency" defaultValue={op.org.currency} className="input-dark" style={{ minHeight: 44 }} aria-describedby="currencyHelp">
                    {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                </select>
                <p id="currencyHelp" style={{ color: "var(--text-secondary)", margin: 0, fontSize: 14 }}>
                    Prices come from Dock Optimizer, so the currency set there (Inventory, Settings, Kiosks) is the one shown. This one is used only if Dock Optimizer doesn&apos;t give one.
                </p>
                <label htmlFor="staffKey" style={{ fontWeight: 600 }}>
                    Staff-list key {op.org.staffKeyCipher ? "(saved; paste a new one to replace it)" : "(not set)"}
                </label>
                <input id="staffKey" name="staffKey" type="password" autoComplete="off" placeholder="do_live_…" className="input-dark" style={{ minHeight: 44 }} aria-describedby="staffKeyHelp" />
                <p id="staffKeyHelp" style={{ color: "var(--text-secondary)", margin: 0, fontSize: 14 }}>
                    Make it in Dock Optimizer, Inventory, Kiosks. It reads the monthly statement, and links passes and records free takes.
                    Dock Optimizer has no pairing code for this key yet, so it is pasted once here.
                </p>
                {keyError && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>{keyError}</p>}
                <button className="btn-primary" style={{ minHeight: 44 }}>Save</button>
            </form>
            <form action={saveModules} className="glass-card" style={{ padding: 24, display: "grid", gap: 14 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>What your kiosks offer</h2>
                <Toggle name="passes" label={w.pass + "es"} on={op.org.passesEnabled}
                    help={`${nonprofit ? "Guests or staff tap" : "People tap"} a pass and what they take goes on a monthly statement.`} />
                {(nonprofit || op.org.freeEnabled) && (
                    <Toggle name="free" label="Free, we just track what's taken" on={op.org.freeEnabled}
                        help="Anyone takes what they need and taps Done. Nothing is billed." />
                )}
                <Toggle name="card" label="Pay by card" on={op.org.cardEnabled}
                    help={cardHelp} />
                <Toggle name="camera" label="Camera greeting" on={op.org.cameraEnabled}
                    help="The screen wakes and says hello when someone walks up. Nothing is recorded or sent anywhere." />
                <Toggle name="lock" label="Smart lock" on={op.org.lockEnabled}
                    help="Opens the fridge door after a tap or a card payment. Not connected to a lock yet." />
                {modulesError && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>Keep at least one way of taking on, or no one can take anything.</p>}
                <button className="btn-primary" style={{ minHeight: 44 }}>Save</button>
            </form>
            <p style={{ margin: 0 }}>{kioskCount} kiosk{kioskCount === 1 ? "" : "s"} set up.</p>
        </section>
    );
}

function Toggle({ name, label, on, help }: { name: string; label: string; on: boolean; help: string }) {
    return (
        <label style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 12px", alignItems: "start", cursor: "pointer" }}>
            <input type="checkbox" name={name} defaultChecked={on} style={{ width: 20, height: 20, marginTop: 2 }} aria-describedby={`${name}Help`} />
            <span style={{ fontWeight: 600 }}>{label}</span>
            <span id={`${name}Help`} style={{ gridColumn: 2, color: "var(--text-secondary)", fontSize: 14 }}>{help}</span>
        </label>
    );
}

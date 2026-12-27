import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireOperator } from "@/lib/operator";
import { encryptSecret } from "@/lib/secrets";
import { checkStaffKey } from "@/lib/staffKey";

const CURRENCIES = ["SGD", "USD", "MYR", "AUD", "GBP", "EUR"];

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ keyError?: string; saved?: string }> }) {
    const op = await requireOperator();
    const { keyError, saved } = await searchParams;

    async function createOrg(form: FormData) {
        "use server";
        const me = await requireOperator();
        if (me.org) redirect("/dashboard");
        const name = String(form.get("name") ?? "").trim().slice(0, 120);
        const currency = String(form.get("currency") ?? "SGD");
        if (!name || !CURRENCIES.includes(currency)) redirect("/dashboard");
        await db.org.create({ data: { name, currency, members: { create: { userId: me.userId, role: "owner" } } } });
        revalidatePath("/", "layout");
        redirect("/dashboard");
    }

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

    if (!op.org) {
        return (
            <section style={{ maxWidth: 560, display: "grid", gap: 16 }}>
                <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Set up your organization</h1>
                <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                    Open Fridge runs the kiosk screens. Your items, prices, stock and reports stay in your Dock Optimizer account.
                </p>
                <form action={createOrg} className="glass-card" style={{ padding: 24, display: "grid", gap: 12 }}>
                    <label htmlFor="name" style={{ fontWeight: 600 }}>Organization name</label>
                    <input id="name" name="name" required maxLength={120} className="input-dark" style={{ minHeight: 44 }} />
                    <label htmlFor="currency" style={{ fontWeight: 600 }}>Currency on the kiosk</label>
                    <select id="currency" name="currency" defaultValue="SGD" className="input-dark" style={{ minHeight: 44 }}>
                        {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                    <button className="btn-primary" style={{ minHeight: 44 }}>Create</button>
                </form>
            </section>
        );
    }

    const kioskCount = await db.kiosk.count({ where: { orgId: op.org.id, active: true } });
    return (
        <section style={{ maxWidth: 640, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>{op.org.name}</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                Items, prices, stock and reports live in Dock Optimizer (Inventory). In Dock Optimizer, Inventory, Settings, Kiosks,
                make one kiosk key per fridge and one staff-list key, then paste them here and on the Kiosks page.
            </p>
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
                <input id="staffKey" name="staffKey" type="password" autoComplete="off" placeholder="do_live_…" className="input-dark" style={{ minHeight: 44 }} />
                {keyError && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>{keyError}</p>}
                <button className="btn-primary" style={{ minHeight: 44 }}>Save</button>
            </form>
            <p style={{ margin: 0 }}>{kioskCount} kiosk{kioskCount === 1 ? "" : "s"} set up.</p>
        </section>
    );
}

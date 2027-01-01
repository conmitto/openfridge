import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireOperator } from "@/lib/operator";
import { claimSignupName } from "@/lib/signupName";
import { COUNTRIES, countryOf } from "@/lib/countries";
import { loadSetup } from "@/lib/setup";

export const metadata = { title: "Set up · Open Fridge" };

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    const op = await requireOperator();
    await claimSignupName(op.userId);
    const { error } = await searchParams;

    async function createOrg(form: FormData) {
        "use server";
        const me = await requireOperator();
        if (me.org) redirect("/setup");
        const kind = form.get("kind");
        const name = String(form.get("name") ?? "").trim().slice(0, 120);
        const country = countryOf(String(form.get("country") ?? ""));
        if (kind !== "business" && kind !== "nonprofit") redirect("/setup?error=kind");
        if (!name) redirect("/setup?error=name");
        if (!country) redirect("/setup?error=country");
        await db.org.create({
            data: { name, kind: kind as string, country: country!.code, currency: country!.currency, members: { create: { userId: me.userId, role: "owner" } } },
        });
        revalidatePath("/", "layout");
        redirect("/setup/how");
    }

    if (!op.org) {
        const errors: Record<string, string> = { kind: "Choose who runs the fridge.", name: "Enter the organization's name.", country: "Choose a country." };
        return (
            <section style={{ maxWidth: 620, display: "grid", gap: 16 }}>
                <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Who runs this fridge?</h1>
                <form action={createOrg} className="glass-card" style={{ padding: 24, display: "grid", gap: 16 }}>
                    <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                        <legend className="sr-only">Who runs this fridge</legend>
                        <KindCard value="business" title="A business" help="Office pantry, café, shop, vending" />
                        <KindCard value="nonprofit" title="A nonprofit" help="Charity house, food bank, shelter" />
                    </fieldset>
                    <label htmlFor="name" style={{ fontWeight: 600 }}>Organization name</label>
                    <input id="name" name="name" required maxLength={120} autoComplete="organization" className="input-dark" style={{ minHeight: 44 }} />
                    <label htmlFor="country" style={{ fontWeight: 600 }}>Country</label>
                    <select id="country" name="country" required defaultValue="" className="input-dark" style={{ minHeight: 44 }} aria-describedby="countryHelp">
                        <option value="" disabled>Choose…</option>
                        {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                    </select>
                    <p id="countryHelp" style={{ color: "var(--text-secondary)", margin: 0, fontSize: 14 }}>
                        This sets the currency prices are shown in. You can change it later.
                    </p>
                    {error && errors[error] && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>{errors[error]}</p>}
                    <button className="btn-primary" style={{ minHeight: 48 }}>Continue</button>
                </form>
            </section>
        );
    }

    if (!op.org.modesChosenAt) redirect("/setup/how");
    const { steps, done } = await loadSetup(op.org);
    return (
        <section style={{ maxWidth: 680, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Set up {op.org.name}</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                {done} of {steps.length} done. Every step can wait: skip to the dashboard and come back here from Setup.
            </p>
            <ol className="glass-card" style={{ listStyle: "none", padding: 8, margin: 0, display: "grid" }} data-testid="setup-steps">
                {steps.map((s) => (
                    <li key={s.key} style={{ display: "grid", gridTemplateColumns: "28px 1fr auto", gap: 12, alignItems: "center", padding: "12px 12px", borderBottom: "1px solid var(--border-subtle)" }}>
                        <span aria-hidden style={{ color: s.done ? "var(--accent-emerald)" : "var(--text-secondary)", fontWeight: 700 }}>{s.done ? "✓" : "○"}</span>
                        <span>
                            <span style={{ fontWeight: 600 }}>{s.title}</span>
                            <span className="sr-only">{s.done ? " (done)" : " (to do)"}</span>
                            <span style={{ display: "block", color: "var(--text-secondary)", fontSize: 14 }}>{s.summary}</span>
                        </span>
                        <Link href={s.href} className={s.done ? "btn-secondary" : "btn-primary"} style={{ minHeight: 40, padding: "8px 16px", textDecoration: "none" }}
                            aria-label={`${s.action}: ${s.title}`}>{s.action}</Link>
                    </li>
                ))}
            </ol>
            <p style={{ margin: 0 }}><Link href="/dashboard">Skip for now, go to the dashboard</Link></p>
        </section>
    );
}

function KindCard({ value, title, help }: { value: string; title: string; help: string }) {
    return (
        <label className="glass-card kind-card" style={{ padding: 16, display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", cursor: "pointer" }}>
            <input type="radio" name="kind" value={value} required style={{ width: 20, height: 20, marginTop: 2 }} />
            <span style={{ fontWeight: 700, fontSize: 18 }}>{title}</span>
            <span style={{ gridColumn: 2, color: "var(--text-secondary)", fontSize: 14 }}>{help}</span>
        </label>
    );
}

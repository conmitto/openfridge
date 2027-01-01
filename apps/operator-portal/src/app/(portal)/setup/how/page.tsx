import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/operator";
import { PRICES, kindOf, wordsFor } from "@/lib/words";

export const metadata = { title: "How people get items · Open Fridge" };

export default async function HowPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    const op = await requireOrg();
    const { error } = await searchParams;
    const nonprofit = kindOf(op.org.kind) === "nonprofit";
    const w = wordsFor(op.org.kind);
    // Before the question is answered, a business starts on passes and a nonprofit on free.
    const answered = op.org.modesChosenAt !== null;
    const on = {
        card: answered && op.org.cardEnabled,
        pass: answered ? op.org.passesEnabled : !nonprofit,
        free: answered ? op.org.freeEnabled : nonprofit,
    };

    async function save(form: FormData) {
        "use server";
        const me = await requireOrg();
        const isNonprofit = kindOf(me.org.kind) === "nonprofit";
        const card = form.get("card") === "on";
        const pass = form.get("pass") === "on";
        // Only nonprofits are offered free taking; a business org that had it keeps what it had.
        const free = isNonprofit ? form.get("free") === "on" : me.org.freeEnabled;
        if (!card && !pass && !free) redirect("/setup/how?error=none");
        await db.org.update({ where: { id: me.org.id }, data: { cardEnabled: card, passesEnabled: pass, freeEnabled: free, modesChosenAt: new Date() } });
        revalidatePath("/", "layout");
        redirect("/setup");
    }

    return (
        <section style={{ maxWidth: 620, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>How do people get items?</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>Choose one or more. You can change this later.</p>
            <form action={save} className="glass-card" style={{ padding: 24, display: "grid", gap: 16 }}>
                <Way name="card" label="Pay by card" on={on.card} help={`Anyone pays at the screen. ${PRICES.card}.`} />
                <Way name="pass" label={w.pass} on={on.pass}
                    help={`${nonprofit ? "Guests or staff tap" : "Staff tap"} a pass, and what they take goes on a monthly statement. ${PRICES.pass}.`} />
                {nonprofit && (
                    <Way name="free" label="Free, we just track what's taken" on={on.free}
                        help="Anyone takes what they need and taps Done. Nothing is billed; you see what was taken and its value." />
                )}
                {error && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>Choose at least one, or no one can take anything.</p>}
                <button className="btn-primary" style={{ minHeight: 48 }}>Continue</button>
            </form>
            <p style={{ margin: 0 }}><Link href="/setup">Back to setup</Link></p>
        </section>
    );
}

function Way({ name, label, on, help }: { name: string; label: string; on: boolean; help: string }) {
    return (
        <label className="kind-card glass-card" style={{ padding: 16, display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", cursor: "pointer" }}>
            <input type="checkbox" name={name} defaultChecked={on} style={{ width: 20, height: 20, marginTop: 2 }} aria-describedby={`${name}Help`} />
            <span style={{ fontWeight: 700 }}>{label}</span>
            <span id={`${name}Help`} style={{ gridColumn: 2, color: "var(--text-secondary)", fontSize: 14 }}>{help}</span>
        </label>
    );
}

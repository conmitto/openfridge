import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signIn } from "@/auth";
import { rememberSignupName } from "@/lib/signupName";

export const metadata = { title: "Sign up · Open Fridge" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    if ((await auth())?.user) redirect("/setup");
    const { error } = await searchParams;
    const google = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

    async function start(form: FormData) {
        "use server";
        const name = String(form.get("name") ?? "").trim();
        const email = String(form.get("email") ?? "").trim().toLowerCase();
        if (!name) redirect("/signup?error=name");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect("/signup?error=email");
        await rememberSignupName(name);
        await signIn("nodemailer", { email, redirectTo: "/setup" });
    }

    async function withGoogle() {
        "use server";
        await signIn("google", { redirectTo: "/setup" });
    }

    return (
        <div className="glass-card" style={{ width: "100%", maxWidth: 420, padding: 32, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>Set up Open Fridge</h1>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                We&apos;ll email you a link. It confirms your address and signs you in, so there&apos;s no password to keep.
            </p>
            <form action={start} style={{ display: "grid", gap: 12 }}>
                <label htmlFor="name" style={{ fontWeight: 600 }}>Your name</label>
                <input id="name" name="name" required maxLength={100} autoComplete="name" className="input-dark" style={{ minHeight: 48 }} />
                <label htmlFor="email" style={{ fontWeight: 600 }}>Work email</label>
                <input id="email" name="email" type="email" required autoComplete="email" className="input-dark" style={{ minHeight: 48 }} />
                {error && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>{error === "name" ? "Enter your name." : "Enter a work email address."}</p>}
                <button className="btn-primary" style={{ minHeight: 48 }}>Email me a link</button>
            </form>
            {google && (
                <form action={withGoogle}>
                    <button className="btn-secondary" style={{ minHeight: 48, width: "100%" }}>Continue with Google</button>
                </form>
            )}
            <p style={{ margin: 0, fontSize: 14 }}>Already set up? <Link href="/login">Sign in</Link></p>
        </div>
    );
}

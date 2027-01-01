import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signIn } from "@/auth";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
    if ((await auth())?.user) redirect("/dashboard");
    const { sent, error } = await searchParams;
    const google = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

    async function emailLink(form: FormData) {
        "use server";
        const email = String(form.get("email") ?? "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect("/login?error=email");
        await signIn("nodemailer", { email, redirectTo: "/dashboard" });
    }

    async function withGoogle() {
        "use server";
        await signIn("google", { redirectTo: "/dashboard" });
    }

    return (
        <div className="glass-card" style={{ width: "100%", maxWidth: 420, padding: 32, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>Sign in to Open Fridge</h1>
            {sent ? (
                <p role="status" style={{ margin: 0 }}>Check your email for a sign-in link. It works for 15 minutes.</p>
            ) : (
                <>
                    <form action={emailLink} style={{ display: "grid", gap: 12 }}>
                        <label htmlFor="email" style={{ fontWeight: 600 }}>Work email</label>
                        <input id="email" name="email" type="email" required autoComplete="email" className="input-dark" style={{ minHeight: 48 }} />
                        {error && <p role="alert" style={{ color: "var(--accent-rose)", margin: 0 }}>That sign-in didn&apos;t work. Try again.</p>}
                        <button className="btn-primary" style={{ minHeight: 48 }}>Email me a sign-in link</button>
                    </form>
                    {google && (
                        <form action={withGoogle}>
                            <button className="btn-secondary" style={{ minHeight: 48, width: "100%" }}>Continue with Google</button>
                        </form>
                    )}
                    <p style={{ margin: 0, fontSize: 14 }}>New to Open Fridge? <Link href="/signup">Set up an account</Link></p>
                </>
            )}
        </div>
    );
}

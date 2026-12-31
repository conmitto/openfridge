import Link from "next/link";
import { Snowflake } from "lucide-react";
import "@/app/home.css";

// A plain public page for /privacy and /terms, in the home page's header and footer.
export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="of-page">
            <header className="of-nav">
                <div className="of-wrap of-nav-row">
                    <Link href="/" className="of-brand" aria-label="Open Fridge home">
                        <span className="of-mark"><Snowflake size={18} color="#fff" /></span>
                        <span>Open Fridge</span>
                        <span className="of-by">by Conmitto</span>
                    </Link>
                    <nav className="of-nav-links" aria-label="Main">
                        <Link href="/#how" className="of-hide-sm">How it works</Link>
                        <Link href="/#pricing" className="of-hide-sm">Pricing</Link>
                        <Link href="/login">Sign in</Link>
                    </nav>
                </div>
            </header>
            <main className="of-section">
                <article className="of-wrap of-legal">
                    <h1>{title}</h1>
                    {children}
                </article>
            </main>
            <SiteFooter />
        </div>
    );
}

export function SiteFooter() {
    return (
        <footer className="of-footer">
            <div className="of-wrap of-footer-row">
                <p>
                    Open Fridge is built by <a href="https://conmitto.io">Conmitto Inc.</a>, the company behind{" "}
                    <a href="https://dockoptimizer.com">Dock Optimizer</a>.
                </p>
                <p>
                    <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
                </p>
            </div>
        </footer>
    );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ListChecks, LogOut, MonitorSmartphone, ReceiptText, Settings, Snowflake, Users } from "lucide-react";

export default function Sidebar({ orgName, nonprofit = false, email, logOut }: { orgName: string | null; nonprofit?: boolean; email: string; logOut: () => Promise<void> }) {
    const pathname = usePathname();
    const navItems = [
        { href: "/setup", label: "Setup", icon: ListChecks },
        { href: "/dashboard", label: "Settings", icon: Settings },
        { href: "/kiosks", label: "Kiosks", icon: MonitorSmartphone },
        { href: "/staff", label: nonprofit ? "Guests, staff and passes" : "Staff and passes", icon: Users },
        { href: "/statement", label: nonprofit ? "What was taken" : "Monthly statement", icon: ReceiptText },
    ];
    return (
        <aside style={{
            width: 240, minHeight: "100vh", background: "var(--bg-secondary)", borderRight: "1px solid var(--border-subtle)",
            display: "flex", flexDirection: "column", padding: "24px 16px", gap: 8, flexShrink: 0,
        }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
                <Snowflake size={22} aria-hidden />
                <div>
                    <div style={{ fontWeight: 800 }}>Open Fridge</div>
                    {orgName && <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{orgName}</div>}
                </div>
            </div>
            <nav style={{ display: "grid", gap: 4 }}>
                {navItems.map(({ href, label, icon: Icon }) => (
                    <Link key={href} href={href} className="sidebar-link" aria-current={pathname.startsWith(href) ? "page" : undefined}
                        style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "0 12px", borderRadius: 10,
                            background: pathname.startsWith(href) ? "var(--bg-card)" : undefined }}>
                        <Icon size={18} aria-hidden /> {label}
                    </Link>
                ))}
            </nav>
            <div style={{ marginTop: "auto", fontSize: 13, color: "var(--text-secondary)", display: "grid", gap: 8 }}>
                <span style={{ overflowWrap: "anywhere" }}>{email}</span>
                <form action={logOut}>
                    <button className="btn-secondary" style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40, width: "100%", justifyContent: "center" }}>
                        <LogOut size={16} aria-hidden /> Sign out
                    </button>
                </form>
            </div>
        </aside>
    );
}

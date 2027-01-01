import Sidebar from "@/components/Sidebar";
import { requireOperator } from "@/lib/operator";
import { signOut } from "@/auth";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
    const op = await requireOperator();

    async function logOut() {
        "use server";
        await signOut({ redirectTo: "/login" });
    }

    return (
        <div style={{ display: "flex", minHeight: "100vh" }}>
            <Sidebar orgName={op.org?.name ?? null} nonprofit={op.org?.kind === "nonprofit"} email={op.email} logOut={logOut} />
            <main className="portal-main">{children}</main>
        </div>
    );
}

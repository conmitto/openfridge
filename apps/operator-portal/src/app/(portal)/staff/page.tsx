import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { dockCall, type ConsumerPage } from "@/lib/dock";
import { requireOrg } from "@/lib/operator";
import { readStaffCsv } from "@/lib/csv";
import { staffKeyOf } from "@/lib/staffKey";
import { guestRow } from "@/lib/free";

const back = (msg: string) => redirect("/staff?msg=" + encodeURIComponent(msg));

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ msg?: string; q?: string }> }) {
    const op = await requireOrg();
    const { msg, q } = await searchParams;
    const key = staffKeyOf(op.org);

    async function importStaff(form: FormData) {
        "use server";
        const me = await requireOrg();
        const k = staffKeyOf(me.org);
        if (!k) back("Save a staff-list key on Setup first.");
        const file = form.get("file");
        if (!(file instanceof File) || file.size === 0) back("Choose a CSV file.");
        if ((file as File).size > 2_000_000) back("That file is over 2 MB.");
        const { rows, error } = readStaffCsv(await (file as File).text());
        if (error) back(error);
        const deactivateMissing = form.get("deactivateMissing") === "on";
        // A whole-list import makes everyone not in it inactive: keep each free fridge's guest record in it.
        const guests = deactivateMissing
            ? (await db.kiosk.findMany({ where: { orgId: me.org.id, guestConsumerId: { not: null } } })).map(guestRow)
            : [];
        const r = await dockCall<{ created: number; updated: number; deactivated: number; errors: string[] }>(
            k!, "PUT", "/api/v1/consumers", { consumers: [...rows, ...guests], deactivateMissing });
        if (!r.data) back(r.error ?? "Import failed.");
        const d = r.data!;
        back(`Imported: ${d.created} added, ${d.updated} updated, ${d.deactivated} made inactive` + (d.errors.length ? `. ${d.errors.length} rows skipped: ${d.errors.slice(0, 3).join("; ")}` : "."));
    }

    async function unlinkPass(form: FormData) {
        "use server";
        const me = await requireOrg();
        const k = staffKeyOf(me.org);
        const consumerId = Number(form.get("consumerId"));
        if (!k || !Number.isInteger(consumerId) || consumerId <= 0) back("Couldn't unlink that pass.");
        const r = await dockCall(k!, "DELETE", `/api/v1/consumers/${consumerId}/badge`);
        if (r.status !== 200 && r.status !== 404) back(r.error ?? "Couldn't unlink that pass.");
        await db.badgeLink.updateMany({
            where: { orgId: me.org.id, consumerId, undoneAt: null },
            data: { undoneAt: new Date(), undoneByUserId: me.userId },
        });
        revalidatePath("/staff");
        back("Pass unlinked. The person can tap again and enter their staff ID.");
    }

    if (!key) {
        return (
            <section style={{ maxWidth: 640 }}>
                <h1 style={{ fontSize: 28, fontWeight: 700 }}>Staff and passes</h1>
                <p>Save a staff-list key on <Link href="/dashboard">Setup</Link> first.</p>
            </section>
        );
    }

    const search = (q ?? "").trim();
    const people = await dockCall<ConsumerPage>(key, "GET",
        `/api/v1/consumers?limit=100${search ? `&externalStaffId=${encodeURIComponent(search)}` : ""}`);
    const links = await db.badgeLink.findMany({
        where: { orgId: op.org.id }, orderBy: { linkedAt: "desc" }, take: 50, include: { kiosk: { select: { name: true } } },
    });

    return (
        <section style={{ maxWidth: 960, display: "grid", gap: 16 }}>
            <h1 style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>Staff and passes</h1>
            {msg && <p role="status" className="glass-card" style={{ padding: 12, margin: 0 }}>{msg}</p>}

            <form action={importStaff} className="glass-card" style={{ padding: 20, display: "grid", gap: 12 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Import the staff list</h2>
                <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                    A CSV with a header row: staff ID, name, and cost centre if you bill by department. People already on the list are updated by staff ID.
                </p>
                <input name="file" type="file" accept=".csv,text/csv" required />
                <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="checkbox" name="deactivateMissing" /> Make anyone not in this file inactive
                </label>
                <button className="btn-primary" style={{ minHeight: 44 }}>Import</button>
            </form>

            <div className="glass-card" style={{ padding: 20, display: "grid", gap: 12 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Passes linked at a kiosk</h2>
                <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                    The first time someone taps a new pass, they enter their staff ID and the pass is linked. If a link looks wrong, undo it.
                </p>
                {links.length === 0 ? <p style={{ margin: 0 }}>None yet.</p> : (
                    <table className="data-table">
                        <thead><tr><th>When</th><th>Person</th><th>Staff ID</th><th>Kiosk</th><th></th></tr></thead>
                        <tbody>
                            {links.map((l) => (
                                <tr key={l.id}>
                                    <td>{l.linkedAt.toISOString().replace("T", " ").slice(0, 16)} UTC</td>
                                    <td>{l.consumerName}</td>
                                    <td>{l.externalStaffId}</td>
                                    <td>{l.kiosk?.name ?? ""}</td>
                                    <td>
                                        {l.undoneAt ? "Undone" : (
                                            <form action={unlinkPass}>
                                                <input type="hidden" name="consumerId" value={l.consumerId} />
                                                <button className="btn-secondary" style={{ minHeight: 36 }}>Undo</button>
                                            </form>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            <div className="glass-card" style={{ padding: 20, display: "grid", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>
                        People {people.data ? `(${people.data.totalCount})` : ""}
                    </h2>
                    <form style={{ display: "flex", gap: 8 }}>
                        <input name="q" defaultValue={search} placeholder="Staff ID" aria-label="Find by staff ID" className="input-dark" style={{ minHeight: 40 }} />
                        <button className="btn-secondary" style={{ minHeight: 40 }}>Find</button>
                    </form>
                </div>
                {!people.data ? <p role="alert">{people.error}</p> : (
                    <table className="data-table">
                        <thead><tr><th>Staff ID</th><th>Name</th><th>Cost centre</th><th>Status</th><th>Pass</th></tr></thead>
                        <tbody>
                            {people.data.consumers.map((p) => (
                                <tr key={p.id}>
                                    <td>{p.externalStaffId}</td>
                                    <td>{p.name}</td>
                                    <td>{p.costCentre ?? ""}</td>
                                    <td>{p.isActive ? "Active" : "Inactive"}</td>
                                    <td>
                                        {p.hasBadge ? (
                                            <form action={unlinkPass}>
                                                <input type="hidden" name="consumerId" value={p.id} />
                                                <button className="btn-secondary" style={{ minHeight: 36 }}>Unlink</button>
                                            </form>
                                        ) : "None"}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </section>
    );
}

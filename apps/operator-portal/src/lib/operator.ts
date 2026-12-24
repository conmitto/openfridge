import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "./db";

/** The signed-in operator and their org; sends anyone else to sign in. */
export async function requireOperator() {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) redirect("/login");
    const membership = await db.membership.findUnique({ where: { userId }, include: { org: true } });
    return { userId, email: session.user?.email ?? "", org: membership?.org ?? null };
}

/** As requireOperator, but an org must exist (set up on the dashboard first). */
export async function requireOrg() {
    const op = await requireOperator();
    if (!op.org) redirect("/dashboard");
    return { ...op, org: op.org };
}

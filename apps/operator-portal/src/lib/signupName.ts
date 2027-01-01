import "server-only";
import { cookies } from "next/headers";
import { db } from "./db";

// The name typed at sign-up waits in a short-lived cookie until the emailed link signs the person
// in, because the sign-in link carries only the email address.
const COOKIE = "of_signup_name";

export async function rememberSignupName(name: string) {
    const clean = name.trim().slice(0, 100);
    if (!clean) return;
    (await cookies()).set(COOKIE, clean, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 24 * 60 * 60, path: "/" });
}

/** Saves the waiting name on the account if it has none. A name already set is never replaced. */
export async function claimSignupName(userId: string): Promise<void> {
    const name = (await cookies()).get(COOKIE)?.value?.trim();
    if (!name) return;
    await db.user.updateMany({ where: { id: userId, name: null }, data: { name: name.slice(0, 100) } });
}

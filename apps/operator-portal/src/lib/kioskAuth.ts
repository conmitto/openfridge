import "server-only";
import { cookies, headers } from "next/headers";
import { db } from "./db";
import { decryptSecret, sha256Hex } from "./secrets";

export const KIOSK_COOKIE = "of_kiosk";

/** The paired device's cookie: a year and more, this site only, never readable by the page. */
export const KIOSK_COOKIE_OPTIONS = {
    httpOnly: true, sameSite: "strict" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 400 * 24 * 60 * 60,
};

/** The paired kiosk behind this request's device cookie, or null. */
export async function currentKiosk() {
    const token = (await cookies()).get(KIOSK_COOKIE)?.value;
    if (!token) return null;
    const kiosk = await db.kiosk.findUnique({
        where: { deviceTokenHash: sha256Hex(token) },
        include: { org: { select: { id: true, name: true, currency: true, staffKeyCipher: true, passesEnabled: true, cardEnabled: true, freeEnabled: true, kind: true, cameraEnabled: true, lockEnabled: true } } },
    });
    return kiosk && kiosk.active ? kiosk : null;
}

export function kioskKey(kiosk: { doKeyCipher: string }): string {
    return decryptSecret(kiosk.doKeyCipher);
}

/**
 * Kiosk writes accept only same-origin requests. The device cookie is
 * SameSite=Strict as well; this is the second lock on the same door.
 */
export async function sameOrigin(): Promise<boolean> {
    const h = await headers();
    const origin = h.get("origin");
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (!origin || !host) return false;
    try { return new URL(origin).host === host; } catch { return false; }
}

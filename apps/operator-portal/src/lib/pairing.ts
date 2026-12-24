import "server-only";
import { db } from "./db";
import { randomToken, sha256Hex } from "./secrets";

// Pairing: the operator makes a short code on the Kiosks page and types it
// into the iPad once. The iPad then holds a long random device token in an
// httpOnly cookie; only its SHA-256 is stored. A new code, once used,
// replaces the token, so the old device stops at once.

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
export const PAIRING_MINUTES = 10;

export function newPairingCode(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function normalizeCode(raw: string): string {
    return (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Redeems a code; returns the device token to set as the cookie, or null. */
export async function redeemPairingCode(raw: string): Promise<string | null> {
    const code = normalizeCode(raw);
    if (code.length !== 8) return null;
    const kiosk = await db.kiosk.findFirst({
        where: { pairingCodeHash: sha256Hex(code), pairingExpiresAt: { gt: new Date() }, active: true },
    });
    if (!kiosk) return null;
    const token = randomToken(32);
    const claimed = await db.kiosk.updateMany({
        where: { id: kiosk.id, pairingCodeHash: sha256Hex(code) },
        data: { deviceTokenHash: sha256Hex(token), pairedAt: new Date(), pairingCodeHash: null, pairingExpiresAt: null },
    });
    return claimed.count === 1 ? token : null;
}

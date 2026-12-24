import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { requireKey } from "./env";

// Dock Optimizer keys are stored encrypted (AES-256-GCM) so a copy of the
// Open Fridge database alone does not hand out working keys.
const VERSION = "v1";

export function encryptSecret(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", requireKey("OF_ENCRYPTION_KEY"), iv);
    const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(".");
}

export function decryptSecret(stored: string): string {
    const [version, iv, tag, body] = stored.split(".");
    if (version !== VERSION || !iv || !tag || !body) throw new Error("Unreadable stored secret");
    const decipher = createDecipheriv("aes-256-gcm", requireKey("OF_ENCRYPTION_KEY"), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
}

/**
 * The keyed hash Dock Optimizer stores for a pass: HMAC-SHA256 over the org
 * and the number the reader typed. Keyed, so a leaked hash list cannot be
 * reversed by trying every card number; per org, so one card gives different
 * hashes in different orgs. BADGE_HMAC_KEY must never change once passes are
 * linked: a new key makes every linked pass unknown.
 */
export function badgeHash(orgId: string, rawBadge: string): string | null {
    const badge = normalizeBadge(rawBadge);
    if (!badge) return null;
    return createHmac("sha256", requireKey("BADGE_HMAC_KEY")).update(`${orgId}:${badge}`).digest("hex");
}

/** Readers differ in case and padding; keep letters and digits only. */
export function normalizeBadge(raw: string): string | null {
    const badge = (raw ?? "").replace(/[^0-9a-z]/gi, "").toUpperCase();
    return badge.length >= 4 && badge.length <= 64 ? badge : null;
}

export function sha256Hex(value: string): string {
    return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
    return randomBytes(bytes).toString("base64url");
}

/** Constant-time compare of two hex digests of equal length. */
export function sameHex(a: string, b: string): boolean {
    const x = Buffer.from(a, "hex");
    const y = Buffer.from(b, "hex");
    return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

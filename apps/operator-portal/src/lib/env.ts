import "server-only";

/** Reads a required server setting, failing loudly rather than running half-configured. */
export function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
}

/** A 32-byte key given as base64. */
export function requireKey(name: string): Buffer {
    const key = Buffer.from(requireEnv(name), "base64");
    if (key.length !== 32) throw new Error(`${name} must be 32 bytes, base64-encoded`);
    return key;
}

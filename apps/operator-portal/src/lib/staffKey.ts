import "server-only";
import { dockCall, type ConsumerPage } from "./dock";
import { decryptSecret } from "./secrets";

/** Checks a pasted key is a working staff-list key before it is stored. */
export async function checkStaffKey(key: string): Promise<string | null> {
    if (!/^do_(live|test)_[A-Za-z0-9_-]{16,}$/.test(key)) return "That doesn't look like a Dock Optimizer key.";
    const r = await dockCall<ConsumerPage>(key, "GET", "/api/v1/consumers?limit=1");
    if (r.status === 200) return null;
    if (r.status === 401) return "Dock Optimizer didn't accept that key.";
    if (r.status === 403) return r.error ?? "That key isn't a staff-list key, or kiosks are off for that organization.";
    return r.error ?? "Couldn't reach Dock Optimizer.";
}

export function staffKeyOf(org: { staffKeyCipher: string | null }): string | null {
    return org.staffKeyCipher ? decryptSecret(org.staffKeyCipher) : null;
}

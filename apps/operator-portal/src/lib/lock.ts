import "server-only";

export interface LockResult {
    opened: boolean;
    reason: string | null;
}

/**
 * Opens the fridge's smart lock after a take. A stub: no adapter is wired yet, so this reports that
 * nothing was opened and never fails the take. docs/smart-lock.md lists what an adapter needs.
 */
export async function openLock(kiosk: { id: string; name: string }): Promise<LockResult> {
    console.info(`[lock] would open the lock on kiosk ${kiosk.id} (${kiosk.name}); no adapter configured`);
    return { opened: false, reason: "No lock adapter is set up yet." };
}

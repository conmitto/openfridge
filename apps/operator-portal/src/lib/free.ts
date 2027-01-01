import "server-only";
import { db } from "./db";
import { dockCall, type ConsumerPage } from "./dock";
import { decryptSecret, randomToken } from "./secrets";
import { SESSION_MINUTES } from "./tap";

// A free fridge: anyone takes and taps Done, nothing is billed. Dock Optimizer records a take only
// against a person unless it is paid, so each fridge has one "Guests at {fridge}" person, made
// with the staff-list key the first time someone takes.

type KioskForFree = { id: string; name: string; doStorageLocationId: number; guestConsumerId: number | null; org: { staffKeyCipher: string | null } };

export const guestStaffId = (storageLocationId: number) => `GUESTS-${storageLocationId}`;

export function guestRow(kiosk: { name: string; doStorageLocationId: number }) {
    return { externalStaffId: guestStaffId(kiosk.doStorageLocationId), name: `Guests at ${kiosk.name}`.slice(0, 120), costCentre: "GUESTS", isActive: true };
}

export type FreeOutcome = { kind: "free"; sessionId: string } | { kind: "error"; status: number; message: string };

export async function startFree(kiosk: KioskForFree): Promise<FreeOutcome> {
    const consumerId = kiosk.guestConsumerId ?? (await makeGuest(kiosk));
    if (typeof consumerId === "string") return { kind: "error", status: 409, message: consumerId };
    const s = await db.tapSession.create({
        data: { kioskId: kiosk.id, mode: "free", status: "open", consumerId, consumerName: null, idempotencyKey: `of-${randomToken(18)}`,
            expiresAt: new Date(Date.now() + SESSION_MINUTES * 60_000) },
    });
    return { kind: "free", sessionId: s.id };
}

async function makeGuest(kiosk: KioskForFree): Promise<number | string> {
    const notReady = "This fridge isn't ready for free taking yet. Please tell the facility manager.";
    if (!kiosk.org.staffKeyCipher) return notReady;
    const key = decryptSecret(kiosk.org.staffKeyCipher);
    const put = await dockCall(key, "PUT", "/api/v1/consumers", { consumers: [guestRow(kiosk)], deactivateMissing: false });
    if (put.status !== 200) return notReady;
    const id = guestStaffId(kiosk.doStorageLocationId);
    const page = await dockCall<ConsumerPage>(key, "GET", `/api/v1/consumers?externalStaffId=${encodeURIComponent(id)}&limit=2`);
    const person = page.data?.consumers.find((c) => c.externalStaffId === id);
    if (!person) return notReady;
    await db.kiosk.update({ where: { id: kiosk.id }, data: { guestConsumerId: person.id } });
    return person.id;
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { dockCall, type Catalog } from "@/lib/dock";
import { requireOrg } from "@/lib/operator";
import { newPairingCode, PAIRING_MINUTES } from "@/lib/pairing";
import { encryptSecret, sha256Hex } from "@/lib/secrets";

async function ownKiosk(form: FormData) {
    const op = await requireOrg();
    const kiosk = await db.kiosk.findFirst({ where: { id: String(form.get("kioskId") ?? ""), orgId: op.org.id, active: true } });
    if (!kiosk) redirect("/kiosks");
    return kiosk;
}

export async function addKiosk(form: FormData) {
    const op = await requireOrg();
    const name = String(form.get("name") ?? "").trim().slice(0, 80);
    const key = String(form.get("kioskKey") ?? "").trim();
    if (!name || !/^do_(live|test)_[A-Za-z0-9_-]{16,}$/.test(key)) redirect("/kiosks?error=" + encodeURIComponent("Give the kiosk a name and paste its Dock Optimizer kiosk key."));

    // The key proves itself: it must read its own location's catalog.
    const r = await dockCall<Catalog>(key, "GET", "/api/v1/kiosk/catalog");
    if (r.status !== 200 || !r.data) {
        const why = r.status === 401 ? "Dock Optimizer didn't accept that key." : (r.error ?? "That key can't read a kiosk catalog.");
        redirect("/kiosks?error=" + encodeURIComponent(why));
    }
    await db.kiosk.create({
        data: {
            orgId: op.org.id, name, doKeyCipher: encryptSecret(key),
            doStorageLocationId: r.data.storageLocationId, doLocationName: r.data.storageLocationName,
        },
    });
    revalidatePath("/kiosks");
    redirect("/kiosks");
}

export type PairingState = { code: string | null; kioskId: string | null };

export async function makePairingCode(_prev: PairingState, form: FormData): Promise<PairingState> {
    const kiosk = await ownKiosk(form);
    const code = newPairingCode();
    await db.kiosk.update({
        where: { id: kiosk.id },
        data: { pairingCodeHash: sha256Hex(code), pairingExpiresAt: new Date(Date.now() + PAIRING_MINUTES * 60_000) },
    });
    return { code, kioskId: kiosk.id };
}

export async function setCamera(form: FormData) {
    const kiosk = await ownKiosk(form);
    await db.kiosk.update({ where: { id: kiosk.id }, data: { cameraEnabled: form.get("on") === "1" } });
    revalidatePath("/kiosks");
}

export async function unpair(form: FormData) {
    const kiosk = await ownKiosk(form);
    await db.kiosk.update({ where: { id: kiosk.id }, data: { deviceTokenHash: null, pairedAt: null } });
    revalidatePath("/kiosks");
}

export async function removeKiosk(form: FormData) {
    const kiosk = await ownKiosk(form);
    // The stored key is wiped, not kept: revoke it in Dock Optimizer as well.
    await db.kiosk.update({
        where: { id: kiosk.id },
        data: { active: false, deviceTokenHash: null, pairingCodeHash: null, doKeyCipher: "removed" },
    });
    revalidatePath("/kiosks");
}

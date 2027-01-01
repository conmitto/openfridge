"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { db } from "@/lib/db";
import { dockCall, tradePairingCode, type Catalog } from "@/lib/dock";
import { KIOSK_COOKIE, KIOSK_COOKIE_OPTIONS } from "@/lib/kioskAuth";
import { requireOrg } from "@/lib/operator";
import { newPairingCode, PAIRING_MINUTES } from "@/lib/pairing";
import { encryptSecret, randomToken, sha256Hex } from "@/lib/secrets";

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

/**
 * Adds a fridge from a pairing code made in Dock Optimizer: the code is traded for the fridge's
 * kiosk key, which is stored here and never shown. A code for a fridge already here gives that
 * fridge the new key, which is also how a revoked key is replaced.
 */
export async function addKioskByCode(form: FormData) {
    const op = await requireOrg();
    const back = (why: string) => redirect("/kiosks?codeError=" + encodeURIComponent(why));
    const code = String(form.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 8) back("Type the 8-character code from Dock Optimizer.");
    const traded = await tradePairingCode(code);
    if (!traded.data) return back(traded.error ?? "That code didn't work.");
    const { key, storageLocationId, storageLocationName } = traded.data;
    const r = await dockCall<Catalog>(key, "GET", "/api/v1/kiosk/catalog");
    if (r.status !== 200 || !r.data) return back(r.error ?? "The new key can't read its fridge's items.");
    const name = String(form.get("name") ?? "").trim().slice(0, 80) || storageLocationName.slice(0, 80);
    const existing = await db.kiosk.findFirst({ where: { orgId: op.org.id, active: true, doStorageLocationId: storageLocationId } });
    const kiosk = existing
        ? await db.kiosk.update({ where: { id: existing.id }, data: { doKeyCipher: encryptSecret(key), doLocationName: storageLocationName } })
        : await db.kiosk.create({ data: { orgId: op.org.id, name, doKeyCipher: encryptSecret(key), doStorageLocationId: storageLocationId, doLocationName: storageLocationName } });
    revalidatePath("/kiosks");
    redirect(`/kiosks?added=${kiosk.id}`);
}

/**
 * The operator is on the fridge's own iPad: make this browser the fridge's screen. They are signed
 * out here, so the person at the fridge can't reach the portal from it.
 */
export async function useThisScreen(form: FormData) {
    const kiosk = await ownKiosk(form);
    const token = randomToken(32);
    await db.kiosk.update({ where: { id: kiosk.id }, data: { deviceTokenHash: sha256Hex(token), pairedAt: new Date(), pairingCodeHash: null, pairingExpiresAt: null } });
    (await cookies()).set(KIOSK_COOKIE, token, KIOSK_COOKIE_OPTIONS);
    await signOut({ redirectTo: "/kiosk" });
}

export async function replaceKey(form: FormData) {
    const kiosk = await ownKiosk(form);
    const key = String(form.get("kioskKey") ?? "").trim();
    const back = (why: string) => redirect(`/kiosks?keyError=${encodeURIComponent(why)}&kiosk=${kiosk.id}`);
    if (!/^do_(live|test)_[A-Za-z0-9_-]{16,}$/.test(key)) back("Paste the new Dock Optimizer kiosk key.");
    const r = await dockCall<Catalog>(key, "GET", "/api/v1/kiosk/catalog");
    if (r.status !== 200 || !r.data) return back(r.status === 401 ? "Dock Optimizer didn't accept that key." : (r.error ?? "That key can't read a kiosk catalog."));
    // A key for another location would quietly move this fridge's stock somewhere else.
    if (r.data.storageLocationId !== kiosk.doStorageLocationId) {
        return back(`That key is for ${r.data.storageLocationName}, not ${kiosk.doLocationName}. Make one for ${kiosk.doLocationName}, or add a new kiosk.`);
    }
    // The screen stays paired: it picks up the new key on its next load.
    await db.kiosk.update({ where: { id: kiosk.id }, data: { doKeyCipher: encryptSecret(key), doLocationName: r.data.storageLocationName } });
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

// Development helper: stores Dock Optimizer keys for an operator's org without
// pasting them into a browser. It checks each key against Dock Optimizer first,
// exactly as the Setup and Kiosks pages do, and stores them encrypted.
//
//   STAFF_KEY=do_live_… KIOSK_KEY=do_live_… npm run link-keys -- operator@example.test "Level 3 pantry"
//
// Naming a kiosk that already exists replaces its key instead, as the Kiosks page does.
//
import { PrismaClient } from "@prisma/client";
import { dockCall, type Catalog } from "../src/lib/dock";
import { encryptSecret } from "../src/lib/secrets";
import { checkStaffKey } from "../src/lib/staffKey";

async function main() {
    const [email, kioskName = "Test fridge"] = process.argv.slice(2);
    if (!email) throw new Error("Give the operator's email");
    const db = new PrismaClient();
    const user = await db.user.findUnique({ where: { email }, include: { membership: true } });
    if (!user?.membership) throw new Error("That operator has no org yet: sign in and create one first");
    const orgId = user.membership.orgId;

    const staffKey = process.env.STAFF_KEY?.trim();
    if (staffKey) {
        const problem = await checkStaffKey(staffKey);
        if (problem) throw new Error(`Staff-list key: ${problem}`);
        await db.org.update({ where: { id: orgId }, data: { staffKeyCipher: encryptSecret(staffKey) } });
        console.log("Staff-list key checked and stored.");
    }

    const kioskKey = process.env.KIOSK_KEY?.trim();
    if (kioskKey) {
        const r = await dockCall<Catalog>(kioskKey, "GET", "/api/v1/kiosk/catalog");
        if (r.status !== 200 || !r.data) throw new Error(`Kiosk key: ${r.error}`);
        // A kiosk of that name already here gets the new key (same fridge only), and stays paired.
        const existing = await db.kiosk.findFirst({ where: { orgId, name: kioskName, active: true } });
        if (existing) {
            if (existing.doStorageLocationId !== r.data.storageLocationId) throw new Error(`That key is for ${r.data.storageLocationName}, not ${existing.doLocationName}`);
            await db.kiosk.update({ where: { id: existing.id }, data: { doKeyCipher: encryptSecret(kioskKey) } });
            console.log(`Kiosk "${existing.name}" has a new key.`);
            await db.$disconnect();
            return;
        }
        const k = await db.kiosk.create({
            data: { orgId, name: kioskName, doKeyCipher: encryptSecret(kioskKey), doStorageLocationId: r.data.storageLocationId, doLocationName: r.data.storageLocationName },
        });
        console.log(`Kiosk "${k.name}" added for location ${r.data.storageLocationName} (${r.data.items.length} items).`);
    }
    await db.$disconnect();
}

main().catch((e) => { console.error(e.message); process.exit(1); });

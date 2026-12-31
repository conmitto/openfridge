import "server-only";
import { db } from "./db";
import type { FridgeName } from "./statement";

/** Every kiosk the org has had, removed ones included, so last month's card sales keep their fridge's name. */
export async function fridgeNames(orgId: string): Promise<FridgeName[]> {
    return db.kiosk.findMany({ where: { orgId }, select: { doStorageLocationId: true, name: true }, orderBy: { active: "desc" } });
}

import "server-only";
import { db } from "./db";
import { dockCall, type Catalog } from "./dock";
import { decryptSecret } from "./secrets";
import { stripeConfigured } from "./stripe";
import { setupSteps, type SetupFacts } from "./setupSteps";

type OrgRow = NonNullable<Awaited<ReturnType<typeof db.org.findUnique>>>;

/** The checklist for an org, read from its kiosks and its first fridge's items in Dock Optimizer. */
export async function loadSetup(org: OrgRow) {
    const kiosks = await db.kiosk.findMany({ where: { orgId: org.id, active: true }, orderBy: { createdAt: "asc" },
        select: { doKeyCipher: true, deviceTokenHash: true } });
    let items: number | null = null;
    if (kiosks[0]) {
        const r = await dockCall<Catalog>(decryptSecret(kiosks[0].doKeyCipher), "GET", "/api/v1/kiosk/catalog");
        items = r.data ? r.data.items.length : null;
    }
    const facts: SetupFacts = { org, kiosks: kiosks.length, paired: kiosks.filter((k) => k.deviceTokenHash).length, items, stripeReady: stripeConfigured() };
    const steps = setupSteps(facts);
    return { steps, done: steps.filter((s) => s.done).length, next: steps.find((s) => !s.done) ?? null };
}

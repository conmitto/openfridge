import { NextResponse } from "next/server";
import { kioskRoute, str } from "@/lib/kioskRoute";
import { endOpenSessions, startTap } from "@/lib/tap";
import { confirmCard } from "@/lib/card";
import { openLock } from "@/lib/lock";

export const POST = kioskRoute(async (kiosk, body) => {
    if (!kiosk.org.passesEnabled) return NextResponse.json({ error: "Staff passes aren't used at this fridge." }, { status: 403 });
    // A card basket paid for but never recorded (the screen moved on) is recorded before anything else.
    for (const paid of await endOpenSessions(kiosk.id)) await confirmCard(kiosk, paid);
    const out = await startTap(kiosk, str(body.badge));
    if (out.kind === "error") return NextResponse.json({ error: out.message }, { status: out.status });
    // A known pass opens the door before choosing; a card payment opens it once paid.
    if (out.kind === "person" && kiosk.org.lockEnabled) await openLock(kiosk);
    return NextResponse.json(out);
});

import { NextResponse } from "next/server";
import { kioskRoute } from "@/lib/kioskRoute";
import { endOpenSessions } from "@/lib/tap";
import { confirmCard } from "@/lib/card";
import { startFree } from "@/lib/free";
import { openLock } from "@/lib/lock";

export const POST = kioskRoute(async (kiosk) => {
    if (!kiosk.org.freeEnabled) return NextResponse.json({ error: "This fridge isn't free to take from." }, { status: 403 });
    // A card basket paid for but never recorded (the screen moved on) is recorded before anything else.
    for (const paid of await endOpenSessions(kiosk.id)) await confirmCard(kiosk, paid);
    const out = await startFree(kiosk);
    if (out.kind === "error") return NextResponse.json({ error: out.message }, { status: out.status });
    if (kiosk.org.lockEnabled) await openLock(kiosk);
    return NextResponse.json(out);
});

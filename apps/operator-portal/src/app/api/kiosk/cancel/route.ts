import { NextResponse } from "next/server";
import { kioskRoute, str } from "@/lib/kioskRoute";
import { cancelTap } from "@/lib/tap";

export const POST = kioskRoute(async (kiosk, body) => {
    await cancelTap(kiosk.id, str(body.sessionId));
    return NextResponse.json({ ok: true });
});

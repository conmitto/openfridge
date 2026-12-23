import { NextResponse } from "next/server";
import { kioskRoute, str } from "@/lib/kioskRoute";
import { startTap } from "@/lib/tap";

export const POST = kioskRoute(async (kiosk, body) => {
    const out = await startTap(kiosk, str(body.badge));
    if (out.kind === "error") return NextResponse.json({ error: out.message }, { status: out.status });
    return NextResponse.json(out);
});

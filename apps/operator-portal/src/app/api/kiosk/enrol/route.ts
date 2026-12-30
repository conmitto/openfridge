import { NextResponse } from "next/server";
import { kioskRoute, str } from "@/lib/kioskRoute";
import { enrol } from "@/lib/tap";

export const POST = kioskRoute(async (kiosk, body) => {
    const out = await enrol(kiosk, str(body.sessionId), str(body.staffId));
    if (out.kind === "error") return NextResponse.json({ error: out.message }, { status: out.status });
    return NextResponse.json(out);
});

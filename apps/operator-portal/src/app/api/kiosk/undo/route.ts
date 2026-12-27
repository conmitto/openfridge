import { NextResponse } from "next/server";
import { kioskRoute, str } from "@/lib/kioskRoute";
import { undoTake } from "@/lib/tap";

export const POST = kioskRoute(async (kiosk, body) => {
    const out = await undoTake(kiosk, str(body.sessionId));
    if (out.kind === "error") return NextResponse.json({ error: out.message, retry: out.retry ?? false }, { status: out.status });
    return NextResponse.json({ amount: out.result.amount, units: out.result.lines.reduce((n, l) => n + l.quantity, 0) });
});

import { NextResponse } from "next/server";
import { kioskRoute, str } from "@/lib/kioskRoute";
import { postTake } from "@/lib/tap";

export const POST = kioskRoute(async (kiosk, body) => {
    const out = await postTake(kiosk, str(body.sessionId), body.lines);
    if (out.kind === "error") return NextResponse.json({ error: out.message, retry: out.retry ?? false }, { status: out.status });
    const r = out.result;
    // The screen gets what it shows: lines and the total. No ids beyond the take's.
    return NextResponse.json({
        takeId: r.takeId,
        total: r.total,
        unpricedUnits: r.unpricedUnits,
        lines: r.lines.map((l) => ({ sku: l.sku, name: l.name, quantity: l.quantity, unitPrice: l.unitPrice, amount: l.amount })),
    });
});

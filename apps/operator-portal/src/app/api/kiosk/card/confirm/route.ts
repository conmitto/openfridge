import { NextResponse } from "next/server";
import { kioskRoute, str } from "@/lib/kioskRoute";
import { confirmCard } from "@/lib/card";

/** POST /api/kiosk/card/confirm { sessionId } → records the take once Stripe says the card was paid. */
export const POST = kioskRoute(async (kiosk, body) => {
    const out = await confirmCard(kiosk, str(body.sessionId));
    if (out.kind === "error") return NextResponse.json({ error: out.message, retry: out.retry ?? false }, { status: out.status });
    const r = out.result;
    return NextResponse.json({
        takeId: r.takeId,
        total: r.total,
        unpricedUnits: r.unpricedUnits,
        lines: r.lines.map((l) => ({ sku: l.sku, name: l.name, quantity: l.quantity, unitPrice: l.unitPrice, amount: l.amount })),
        doorOpened: out.lock?.opened ?? false,
    });
});

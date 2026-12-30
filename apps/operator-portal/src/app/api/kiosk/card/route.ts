import { NextResponse } from "next/server";
import { kioskRoute } from "@/lib/kioskRoute";
import { startCard } from "@/lib/card";

/** POST /api/kiosk/card { lines } → a PaymentIntent for the basket, priced here. */
export const POST = kioskRoute(async (kiosk, body) => {
    const out = await startCard(kiosk, body.lines);
    if (out.kind === "error") return NextResponse.json({ error: out.message }, { status: out.status });
    return NextResponse.json({ sessionId: out.sessionId, clientSecret: out.clientSecret, total: out.total, currency: out.currency });
});

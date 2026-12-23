import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { priceCart, encodeCart, CartError } from "@/lib/kioskCart";


/**
 * POST /api/checkout/stripe
 * Body: { machineId, items: [{ inventoryId, qty }] }
 * The amount is priced here from the database; the browser's total is ignored.
 */
export async function POST(req: NextRequest) {
    try {
        const { machineId, items } = await req.json();
        const cart = await priceCart(createAdminClient(), machineId, items, { checkStock: true });

        const paymentIntent = await getStripe().paymentIntents.create({
            amount: cart.totalCents,
            currency: "usd",
            automatic_payment_methods: { enabled: true },
            metadata: {
                machineId,
                cart: encodeCart(cart.lines),
            },
        });

        return NextResponse.json({
            clientSecret: paymentIntent.client_secret,
            paymentIntentId: paymentIntent.id,
            amount: cart.totalCents / 100,
        });
    } catch (err: unknown) {
        if (err instanceof CartError) {
            return NextResponse.json({ error: err.message }, { status: 400 });
        }
        console.error("Stripe error:", err instanceof Error ? err.message : err);
        return NextResponse.json({ error: "Payment could not be started" }, { status: 500 });
    }
}

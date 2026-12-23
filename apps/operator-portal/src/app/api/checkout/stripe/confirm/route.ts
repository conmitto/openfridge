import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { unlockMachine } from "@/lib/smartlock";
import { priceCart, decodeCart, CartError } from "@/lib/kioskCart";

let _stripe: Stripe | null = null;
function getStripe() {
    if (!_stripe) {
        _stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    }
    return _stripe;
}

/**
 * POST /api/checkout/stripe/confirm
 * Body: { paymentIntentId, contact }
 * Records the sale only after Stripe says the payment succeeded. The machine
 * and the cart come from the PaymentIntent's own metadata, written by the
 * server when the payment was created, never from this request body.
 */
export async function POST(req: NextRequest) {
    try {
        const { paymentIntentId, contact } = await req.json();
        if (typeof paymentIntentId !== "string" || !paymentIntentId.startsWith("pi_")) {
            return NextResponse.json({ error: "Missing payment" }, { status: 400 });
        }

        const stripe = getStripe();
        const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
        if (pi.status !== "succeeded") {
            return NextResponse.json({ error: "Payment has not gone through" }, { status: 402 });
        }

        const machineId = pi.metadata?.machineId;
        const cartItems = decodeCart(pi.metadata?.cart);
        if (!machineId || cartItems.length === 0) {
            return NextResponse.json({ error: "Payment is missing its order" }, { status: 400 });
        }

        // Record once. A second confirm for the same payment returns success
        // without writing sales again or opening the door again.
        if (pi.metadata?.recorded === "1") {
            return NextResponse.json({
                success: true,
                orderId: pi.id,
                contact,
                lock: { unlocked: false, expiresAt: null, error: null },
            });
        }
        await stripe.paymentIntents.update(pi.id, { metadata: { recorded: "1" } });

        const db = createAdminClient();
        const cart = await priceCart(db, machineId, cartItems, { checkStock: false });

        for (const line of cart.lines) {
            await db.from("sales").insert({
                machine_id: machineId,
                inventory_id: line.inventoryId,
                item_name: line.name,
                quantity: line.qty,
                total_price: line.total,
                payment_method: "card",
            });

            const { data: current } = await db
                .from("inventory")
                .select("stock_count")
                .eq("id", line.inventoryId)
                .single();
            if (current) {
                await db
                    .from("inventory")
                    .update({ stock_count: Math.max(0, current.stock_count - line.qty) } as Record<string, unknown>)
                    .eq("id", line.inventoryId);
            }
        }

        const lockResult = await unlockMachine(machineId);
        if (lockResult.unlocked) {
            await db.from("door_access_logs").insert({
                machine_id: machineId,
                payment_intent_id: pi.id,
                trigger: "purchase" as const,
            });
        }

        return NextResponse.json({
            success: true,
            orderId: pi.id,
            contact,
            lock: {
                unlocked: lockResult.unlocked,
                expiresAt: lockResult.expiresAt,
                error: lockResult.error,
            },
        });
    } catch (err: unknown) {
        if (err instanceof CartError) {
            return NextResponse.json({ error: err.message }, { status: 400 });
        }
        console.error("Confirm error:", err instanceof Error ? err.message : err);
        return NextResponse.json({ error: "Order could not be confirmed" }, { status: 500 });
    }
}

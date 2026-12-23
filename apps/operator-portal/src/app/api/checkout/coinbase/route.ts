import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { priceCart, CartError } from "@/lib/kioskCart";

const COINBASE_API = "https://api.commerce.coinbase.com/charges";

export async function POST(req: NextRequest) {
    try {
        const { machineId, items, contact } = await req.json();
        // Priced from the database; the browser's total is ignored.
        const cart = await priceCart(createAdminClient(), machineId, items, { checkStock: true });
        const amount = cart.totalCents / 100;

        const apiKey = process.env.COINBASE_COMMERCE_API_KEY?.trim();

        if (!apiKey) {
            // Fallback: return a demo URL if no API key configured
            return NextResponse.json({
                chargeId: `demo_${Date.now()}`,
                hostedUrl: `https://commerce.coinbase.com/checkout/demo`,
                demo: true,
            });
        }

        const res = await fetch(COINBASE_API, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CC-Api-Key": apiKey,
                "X-CC-Version": "2018-03-22",
            },
            body: JSON.stringify({
                name: "OpenFridge Purchase",
                description: cart.lines.map((l) => `${l.qty}x ${l.name}`).join(", "),
                pricing_type: "fixed_price",
                local_price: {
                    amount: amount.toFixed(2),
                    currency: "USD",
                },
                metadata: {
                    machineId,
                    contact: JSON.stringify(contact),
                },
            }),
        });

        if (!res.ok) {
            const err = await res.text();
            throw new Error(`Coinbase API error: ${err}`);
        }

        const { data } = await res.json();

        return NextResponse.json({
            chargeId: data.id,
            hostedUrl: data.hosted_url,
        });
    } catch (err: unknown) {
        if (err instanceof CartError) {
            return NextResponse.json({ error: err.message }, { status: 400 });
        }
        const message = err instanceof Error ? err.message : "Charge creation failed";
        console.error("Coinbase Commerce error:", message);
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

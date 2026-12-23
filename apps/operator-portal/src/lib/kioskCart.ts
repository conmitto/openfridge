import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./supabase/types";

export interface CartRequestItem {
    inventoryId: string;
    qty: number;
}

export interface PricedLine {
    inventoryId: string;
    name: string;
    qty: number;
    unitPrice: number;
    total: number;
}

export interface PricedCart {
    lines: PricedLine[];
    totalCents: number;
}

const MAX_QTY_PER_LINE = 20;

/**
 * Prices a cart from the database, never from the browser. Every item must
 * belong to the machine. Quantities are merged per item and capped.
 * With checkStock, a line asking for more than is in stock is refused.
 */
export async function priceCart(
    db: SupabaseClient<Database>,
    machineId: string,
    items: unknown,
    { checkStock }: { checkStock: boolean }
): Promise<PricedCart> {
    if (typeof machineId !== "string" || !machineId) throw new CartError("machineId is required");
    if (!Array.isArray(items) || items.length === 0) throw new CartError("Cart is empty");

    const wanted = new Map<string, number>();
    for (const raw of items as CartRequestItem[]) {
        const id = raw?.inventoryId;
        const qty = Number(raw?.qty);
        if (typeof id !== "string" || !id) throw new CartError("Each item needs an inventoryId");
        if (!Number.isInteger(qty) || qty < 1) throw new CartError("Quantities must be whole numbers above zero");
        wanted.set(id, (wanted.get(id) ?? 0) + qty);
    }

    const { data, error } = await db
        .from("inventory")
        .select("id, machine_id, item_name, price, stock_count")
        .in("id", [...wanted.keys()]);
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as Array<{ id: string; machine_id: string; item_name: string; price: number; stock_count: number }>;
    const lines: PricedLine[] = [];
    for (const [id, qty] of wanted) {
        const row = rows.find((r) => r.id === id);
        if (!row || row.machine_id !== machineId) throw new CartError("An item is not in this fridge");
        if (qty > MAX_QTY_PER_LINE) throw new CartError(`At most ${MAX_QTY_PER_LINE} of one item`);
        if (checkStock && qty > row.stock_count) throw new CartError(`Only ${row.stock_count} ${row.item_name} left`);
        const unitPrice = Number(row.price);
        lines.push({ inventoryId: id, name: row.item_name, qty, unitPrice, total: Math.round(unitPrice * qty * 100) / 100 });
    }

    const totalCents = lines.reduce((sum, l) => sum + Math.round(l.unitPrice * 100) * l.qty, 0);
    if (totalCents <= 0) throw new CartError("Cart total must be above zero");
    return { lines, totalCents };
}

/** Compact cart for Stripe metadata (values are capped at 500 characters). */
export function encodeCart(lines: PricedLine[]): string {
    const encoded = JSON.stringify(lines.map((l) => [l.inventoryId, l.qty]));
    if (encoded.length > 500) throw new CartError("Too many different items in one checkout");
    return encoded;
}

export function decodeCart(value: string | undefined): CartRequestItem[] {
    if (!value) return [];
    const parsed = JSON.parse(value) as Array<[string, number]>;
    return parsed.map(([inventoryId, qty]) => ({ inventoryId, qty }));
}

export class CartError extends Error {}

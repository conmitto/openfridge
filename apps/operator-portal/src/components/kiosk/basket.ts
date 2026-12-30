// Pure basket helpers for the kiosk screen. No server code, so the screen and the tests can both use them.

type ShelfItem = { sku: string; name: string; available: number };

/** The basket against a reloaded shelf: items that are gone drop out, and none exceeds what is left. */
export function fitCart(cart: Record<string, number>, items: ShelfItem[]): Record<string, number> {
    const left = new Map(items.map((i) => [i.sku, Math.max(0, Math.floor(i.available))]));
    const next: Record<string, number> = {};
    for (const [sku, n] of Object.entries(cart)) {
        const q = Math.min(n, left.get(sku) ?? 0);
        if (q > 0) next[sku] = q;
    }
    return next;
}

/** Dock Optimizer's messages name items by SKU; a person at the fridge knows them by name. */
export function namesFor(message: string, items: ShelfItem[]): string {
    let out = message;
    for (const i of [...items].sort((a, b) => b.sku.length - a.sku.length)) {
        if (i.sku && i.name && i.sku !== i.name) out = out.split(i.sku).join(i.name);
    }
    return out;
}

export function formatMoney(amount: number | null | undefined, currency: string): string {
    if (amount === null || amount === undefined) return "No price";
    return new Intl.NumberFormat("en-SG", { style: "currency", currency }).format(amount);
}

/**
 * The currency prices are in. Dock Optimizer owns the prices, so its setting wins; the operator's
 * own setting here is used only when Dock Optimizer sends none (an older version) or an unusable one.
 */
export function currencyOf(fromDock: string | null | undefined, fallback: string): string {
    const code = (fromDock ?? "").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) return fallback;
    try {
        new Intl.NumberFormat("en", { style: "currency", currency: code });
        return code;
    } catch {
        return fallback;
    }
}

// Currencies Stripe charges in whole units. None of the currencies offered in Setup are among them,
// but Dock Optimizer's currency can be any ISO code.
const ZERO_DECIMAL = new Set(["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"]);

/** An amount in a currency's major units (3.50) as a card processor's minor units (350). */
export function toMinorUnits(amount: number, currency: string): number {
    return Math.round(amount * (ZERO_DECIMAL.has(currency.toUpperCase()) ? 1 : 100));
}

/** A basket line at the price the customer is charged for it. */
export type PricedLine = { sku: string; quantity: number; unitPrice: number };

/**
 * Prices a basket for a card payment from the kiosk's own catalog, never from the screen. Every
 * line needs a price and enough stock: a card can't pay for an item with no price.
 */
export function priceBasket(
    items: { sku: string; name: string; unitPrice: number | null; available: number }[],
    lines: { sku: string; quantity: number }[],
): { total: number; lines: PricedLine[] } | string {
    let total = 0;
    const priced: PricedLine[] = [];
    for (const line of lines) {
        const item = items.find((i) => i.sku === line.sku);
        if (!item) return "An item in your basket is no longer here. Start again.";
        if (item.unitPrice === null) return `${item.name} has no price, so it can't be bought by card.`;
        if (item.available < line.quantity) return `Only ${item.available} ${item.name} left.`;
        total += item.unitPrice * line.quantity;
        priced.push({ sku: line.sku, quantity: line.quantity, unitPrice: item.unitPrice });
    }
    return { total: Math.round(total * 10_000) / 10_000, lines: priced };
}

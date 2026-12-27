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

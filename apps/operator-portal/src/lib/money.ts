export function formatMoney(amount: number | null | undefined, currency: string): string {
    if (amount === null || amount === undefined) return "No price";
    return new Intl.NumberFormat("en-SG", { style: "currency", currency }).format(amount);
}

// The words an org sees. A nonprofit's guests aren't billed and don't buy, so the pages say
// "value taken", not "amount" or "sales", unless it chose card payments for those lines.
export type OrgKind = "business" | "nonprofit";

export function kindOf(value: string | null | undefined): OrgKind {
    return value === "nonprofit" ? "nonprofit" : "business";
}

export function wordsFor(kind: string | null | undefined) {
    const nonprofit = kindOf(kind) === "nonprofit";
    return {
        people: nonprofit ? "Guests and staff" : "Staff",
        peopleLower: nonprofit ? "guests and staff" : "staff",
        price: nonprofit ? "Value (optional)" : "Price",
        statement: nonprofit ? "What was taken this month" : "Monthly statement",
        amount: nonprofit ? "Value taken" : "Amount",
        pass: nonprofit ? "Pass" : "Staff pass",
    };
}

/**
 * What each way of taking costs the operator. The same for businesses and nonprofits. Free mode
 * has no price of its own yet, so none is shown for it.
 */
export const PRICES = {
    card: "5% of card sales, plus Stripe's fee",
    pass: "$1 per user a month, or $0.25 per tap session",
} as const;

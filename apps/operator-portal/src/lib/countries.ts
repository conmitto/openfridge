// Where an org is, and the currency that sets. Sign-up asks the country, not the currency:
// people know where they are, and fewer know their ISO currency code.
export const COUNTRIES = [
    { code: "SG", name: "Singapore", currency: "SGD" },
    { code: "MY", name: "Malaysia", currency: "MYR" },
    { code: "US", name: "United States", currency: "USD" },
    { code: "CA", name: "Canada", currency: "CAD" },
    { code: "GB", name: "United Kingdom", currency: "GBP" },
    { code: "IE", name: "Ireland", currency: "EUR" },
    { code: "DE", name: "Germany", currency: "EUR" },
    { code: "FR", name: "France", currency: "EUR" },
    { code: "NL", name: "Netherlands", currency: "EUR" },
    { code: "AU", name: "Australia", currency: "AUD" },
    { code: "NZ", name: "New Zealand", currency: "NZD" },
    { code: "HK", name: "Hong Kong", currency: "HKD" },
    { code: "IN", name: "India", currency: "INR" },
    { code: "PH", name: "Philippines", currency: "PHP" },
    { code: "TH", name: "Thailand", currency: "THB" },
    { code: "AE", name: "United Arab Emirates", currency: "AED" },
] as const;

/** Every currency an operator can pick, in the order countries are listed. */
export const CURRENCIES: string[] = [...new Set(COUNTRIES.map((c) => c.currency))];

export function countryOf(code: string | null | undefined) {
    return COUNTRIES.find((c) => c.code === code) ?? null;
}

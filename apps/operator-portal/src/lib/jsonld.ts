import { FAQ } from "@/lib/faq";
import { SITE_URL } from "@/lib/site";

// Structured data for the home page. Names Conmitto as the maker (the same
// @id conmitto.io and dockoptimizer.com use), states the three prices exactly as
// the pricing section does, and carries the FAQ.
const CONMITTO_ID = "https://conmitto.io/#organization";

export function homeJsonLd() {
    const usd = (price: string, unitText: string, name: string, monthly: boolean) => ({
        "@type": "Offer",
        name,
        priceCurrency: "USD",
        price,
        priceSpecification: {
            "@type": "UnitPriceSpecification",
            price,
            priceCurrency: "USD",
            unitText,
            ...(monthly ? { billingDuration: "P1M" } : {}),
        },
    });

    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Organization",
                "@id": CONMITTO_ID,
                name: "Conmitto Inc.",
                url: "https://conmitto.io",
                sameAs: ["https://dockoptimizer.com"],
            },
            {
                "@type": "WebSite",
                "@id": `${SITE_URL}/#website`,
                url: `${SITE_URL}/`,
                name: "Open Fridge",
                publisher: { "@id": CONMITTO_ID },
            },
            {
                "@type": "SoftwareApplication",
                "@id": `${SITE_URL}/#app`,
                name: "Open Fridge",
                url: `${SITE_URL}/`,
                applicationCategory: "BusinessApplication",
                operatingSystem: "iPadOS, web",
                description:
                    "Turns a fridge you already own into a self-serve shop or a staff pantry, run from an iPad. People tap, take what they want, and pay by card or put it on a monthly statement.",
                publisher: { "@id": CONMITTO_ID },
                offers: [
                    {
                        "@type": "Offer",
                        name: "Pay as you sell",
                        description: "5% of each card sale, plus Stripe's standard card processing fee.",
                        priceCurrency: "USD",
                    },
                    usd("1.00", "per user per month", "Per user", true),
                    usd("0.25", "per tap session", "Per transaction", false),
                ],
            },
            {
                "@type": "FAQPage",
                "@id": `${SITE_URL}/#faq`,
                mainEntity: FAQ.map(({ q, a }) => ({
                    "@type": "Question",
                    name: q,
                    acceptedAnswer: { "@type": "Answer", text: a },
                })),
            },
        ],
    };
}

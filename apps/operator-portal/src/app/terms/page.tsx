import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
    title: "Terms | Open Fridge",
    description: "Open Fridge is a Conmitto Inc. product, covered by Conmitto's Terms of Use.",
    alternates: { canonical: `${SITE_URL}/terms` },
};

export default function TermsPage() {
    return (
        <LegalPage title="Terms">
            <p>
                Open Fridge is a product of Conmitto Inc., the company behind Dock Optimizer. Using Open Fridge
                means agreeing to Conmitto&apos;s{" "}
                <a href="https://dockoptimizer.com/legal/platform-terms-of-service">Terms of Use</a>, which apply
                to all of Conmitto&apos;s products, and to its{" "}
                <a href="https://dockoptimizer.com/legal/privacy-policy">Privacy Policy</a>.
            </p>
            <p>
                Card payments at a fridge are processed by Stripe, under Stripe&apos;s own terms. Prices and
                billing are on the <Link href="/#pricing">pricing section</Link> of the home page.
            </p>
            <p>
                Questions about these terms: <a href="mailto:support@conmitto.io?subject=Open%20Fridge%20terms">support@conmitto.io</a>.
            </p>
        </LegalPage>
    );
}

import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
    title: "Privacy | Open Fridge",
    description:
        "What Open Fridge records at a fridge and on this site. Open Fridge is covered by Conmitto's Privacy Policy.",
    alternates: { canonical: `${SITE_URL}/privacy` },
};

// Each line below describes what the code does today. Change it when the code changes.
export default function PrivacyPage() {
    return (
        <LegalPage title="Privacy">
            <p>
                Open Fridge is a product of Conmitto Inc. It is covered by Conmitto&apos;s{" "}
                <a href="https://dockoptimizer.com/legal/privacy-policy">Privacy Policy</a>, which applies to all
                of Conmitto&apos;s products. This page says, in plain terms, what Open Fridge itself records.
            </p>

            <h2>At the fridge</h2>
            <ul>
                <li>
                    Each sale is recorded with the item, the quantity and the price. A card sale is recorded as a
                    card payment, with nothing that identifies the card or the person who paid. If the checkout
                    screen asks for a name, email or phone for the receipt, they are not saved with the sale.
                </li>
                <li>
                    Card details are entered into Stripe&apos;s payment form and processed by Stripe. Open Fridge
                    records the result of the payment, not the card number.
                </li>
                <li>
                    At staff-pass fridges, which are in pilot, the organisation running the fridge loads its own staff
                    list, and each take is recorded against the person who tapped. The monthly statement shows those
                    takes to that organisation.
                </li>
                <li>
                    The camera is optional. When it is on, the iPad checks on the device whether someone has walked
                    up, to show a greeting. The picture is not sent or saved.
                </li>
                <li>Kiosk screens at real fridges are never included in website analytics.</li>
            </ul>

            <h2>On this website</h2>
            <ul>
                <li>Signing up stores your email address and the account details you enter.</li>
                <li>
                    Public pages and the demo kiosk count visits and clicks with PostHog. Sessions are not
                    recorded, and there is no Google Analytics.
                </li>
            </ul>

            <p>
                To ask about your data, or to have it removed:{" "}
                <a href="mailto:support@conmitto.io?subject=Open%20Fridge%20privacy">support@conmitto.io</a>.
            </p>
        </LegalPage>
    );
}

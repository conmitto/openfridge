import { redirect } from "next/navigation";
import { currentKiosk, kioskKey } from "@/lib/kioskAuth";
import { dockCall, type Catalog } from "@/lib/dock";
import KioskScreen from "@/components/kiosk/KioskScreen";
import { currencyOf } from "@/lib/money";
import { stripeConfigured, stripePublishableKey } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export default async function KioskPage() {
    const kiosk = await currentKiosk();
    if (!kiosk) redirect("/kiosk/pair");

    const res = await dockCall<Catalog>(kioskKey(kiosk), "GET", "/api/v1/kiosk/catalog");
    const items = (res.data?.items ?? []).filter((i) => i.available > 0);

    return (
        <KioskScreen
            kioskName={kiosk.name}
            locationName={res.data?.storageLocationName ?? kiosk.doLocationName}
            currency={currencyOf(res.data?.currency, kiosk.org.currency)}
            passesEnabled={kiosk.org.passesEnabled}
            freeEnabled={kiosk.org.freeEnabled}
            nonprofit={kiosk.org.kind === "nonprofit"}
            cardKey={kiosk.org.cardEnabled && stripeConfigured() ? stripePublishableKey() : null}
            cameraEnabled={kiosk.org.cameraEnabled}
            items={items}
            catalogError={res.data ? null : res.error}
            keyRefused={res.status === 401}
        />
    );
}

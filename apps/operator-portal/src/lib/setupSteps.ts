// The setup checklist, worked out from what exists rather than stored, so a step done another
// way (by Conmitto, or an agent through Dock Optimizer's tools) shows as done here too.
import { countryOf } from "./countries";
import { wordsFor } from "./words";

export type SetupFacts = {
    org: { kind: string; country: string | null; currency: string; passesEnabled: boolean; cardEnabled: boolean; freeEnabled: boolean;
        modesChosenAt: Date | null; staffKeyCipher: string | null };
    kiosks: number;
    paired: number;
    /** Items in the first fridge, or null when that couldn't be read. */
    items: number | null;
    stripeReady: boolean;
};

export type SetupStep = { key: string; title: string; summary: string; done: boolean; href: string; action: string };

export function setupSteps(f: SetupFacts): SetupStep[] {
    const o = f.org;
    const w = wordsFor(o.kind);
    const ways = [o.cardEnabled && "Pay by card", o.passesEnabled && w.pass, o.freeEnabled && "Free"].filter(Boolean).join(", ");
    const steps: SetupStep[] = [
        { key: "org", title: "Who runs this fridge", done: true, href: "/dashboard", action: "Change",
            summary: [o.kind === "nonprofit" ? "Nonprofit" : "Business", countryOf(o.country)?.name, o.currency].filter(Boolean).join(" · ") },
        { key: "how", title: "How people get items", done: o.modesChosenAt !== null, href: "/setup/how", action: o.modesChosenAt ? "Change" : "Start",
            summary: o.modesChosenAt ? ways : "Card, pass, or both" },
        { key: "fridge", title: "First fridge", done: f.kiosks > 0, href: "/kiosks", action: f.kiosks > 0 ? "Add another" : "Start",
            summary: f.kiosks > 0 ? `${f.kiosks} fridge${f.kiosks === 1 ? "" : "s"}` : "Type a code from Dock Optimizer" },
        { key: "items", title: "What's in it", done: (f.items ?? 0) > 0, href: "/setup/items", action: "Start",
            summary: f.items === null ? "Add a fridge first" : f.items > 0 ? `${f.items} item${f.items === 1 ? "" : "s"}` : "No items yet" },
    ];
    // Free takes are recorded against a "Guests" person, which needs the same key as a staff list.
    if (o.passesEnabled || o.freeEnabled) {
        steps.push({ key: "people", title: o.passesEnabled ? w.people : "Guest record", done: o.staffKeyCipher !== null,
            href: o.passesEnabled ? "/staff" : "/dashboard", action: o.staffKeyCipher ? "Open" : "Start",
            summary: o.staffKeyCipher ? "Connected" : o.passesEnabled ? "Import your list, or skip" : "Connect the guest record" });
    }
    if (o.cardEnabled) {
        steps.push({ key: "payments", title: "Payments", done: f.stripeReady, href: "/dashboard", action: "Open",
            summary: f.stripeReady ? "Connected" : "Not connected on this server yet" });
    }
    steps.push({ key: "pair", title: "Pair the iPad", done: f.paired > 0, href: "/kiosks", action: f.paired > 0 ? "Open" : "Start",
        summary: f.paired > 0 ? `${f.paired} of ${f.kiosks} paired` : "Type a code on the iPad" });
    return steps;
}

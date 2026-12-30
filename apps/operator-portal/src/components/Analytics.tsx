"use client";

import { useEffect } from "react";
import posthog from "posthog-js";

// Same PostHog project as Conmitto's other sites, so open-fridge.com shows up on
// the Freight Network Weekly dashboard beside them. The key is a public,
// write-only project key.
const POSTHOG_KEY = "phc_ueG6pz9W3jnWko3YAGFeJLqDS9yNCVAPvNebRXxmdRdW";
// Google Analytics 4 property for open-fridge.com, in Conmitto's Analytics account.
// Empty means GA4 stays off.
const GA4_ID = "";
const LIVE_HOSTS = ["open-fridge.com", "www.open-fridge.com"];

// Kiosk screens are staff at a fridge, not visitors: never record them.
const isKiosk = (path: string | undefined) => !!path && path.startsWith("/kiosk");

export default function Analytics() {
    useEffect(() => {
        if (!LIVE_HOSTS.includes(window.location.hostname)) return;
        if (isKiosk(window.location.pathname)) return;
        posthog.init(POSTHOG_KEY, {
            api_host: "https://us.i.posthog.com",
            defaults: "2025-05-24",
            person_profiles: "identified_only",
            disable_session_recording: true,
            before_send: (event) =>
                event && isKiosk(event.properties?.$pathname as string | undefined) ? null : event,
        });
        if (GA4_ID) loadGa4(GA4_ID);
    }, []);
    return null;
}

type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

function loadGa4(id: string) {
    const w = window as GtagWindow;
    if (w.gtag) return;
    w.dataLayer = w.dataLayer || [];
    w.gtag = function gtag() {
        // gtag.js reads the arguments object itself, so push it as is.
        // eslint-disable-next-line prefer-rest-params
        w.dataLayer!.push(arguments);
    };
    w.gtag("js", new Date());
    w.gtag("config", id);
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    document.head.appendChild(s);
}

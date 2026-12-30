"use client";

import { useEffect } from "react";
import posthog from "posthog-js";
import { isDemoKiosk, isPrivateKiosk } from "@/lib/demo";
import { track } from "@/lib/track";

// Same PostHog project as Conmitto's other sites, so open-fridge.com shows up on
// the Freight Network Weekly dashboard beside them. The key is a public,
// write-only project key.
const POSTHOG_KEY = "phc_ueG6pz9W3jnWko3YAGFeJLqDS9yNCVAPvNebRXxmdRdW";
// Google Analytics 4 property for open-fridge.com, in Conmitto's Analytics account.
// Empty means GA4 stays off.
const GA4_ID = "";
const LIVE_HOSTS = ["open-fridge.com", "www.open-fridge.com"];


export default function Analytics() {
    useEffect(() => {
        if (!LIVE_HOSTS.includes(window.location.hostname)) return;
        if (isPrivateKiosk(window.location.pathname)) return;
        posthog.init(POSTHOG_KEY, {
            api_host: "https://us.i.posthog.com",
            defaults: "2025-05-24",
            person_profiles: "identified_only",
            disable_session_recording: true,
            before_send: (event) =>
                event && isPrivateKiosk(event.properties?.$pathname as string | undefined) ? null : event,
        });
        if (GA4_ID) loadGa4(GA4_ID);
        if (isDemoKiosk(window.location.pathname)) {
            track("demo_kiosk_viewed", { embedded: window.self !== window.top });
        }
        // Any link or button marked data-track="name" reports a click under that name.
        const onClick = (e: MouseEvent) => {
            const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-track]");
            if (el?.dataset.track) track(el.dataset.track, { page: window.location.pathname });
        };
        document.addEventListener("click", onClick);
        return () => document.removeEventListener("click", onClick);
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

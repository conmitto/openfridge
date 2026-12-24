"use client";

import { useEffect } from "react";
import posthog from "posthog-js";

// Same PostHog project as Conmitto's other sites, so open-fridge.com shows up on
// the Freight Network Weekly dashboard beside them. The key is a public,
// write-only project key.
const POSTHOG_KEY = "phc_ueG6pz9W3jnWko3YAGFeJLqDS9yNCVAPvNebRXxmdRdW";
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
    }, []);
    return null;
}

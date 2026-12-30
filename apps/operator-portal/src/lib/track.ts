"use client";

import posthog from "posthog-js";

type GtagWindow = Window & { gtag?: (...args: unknown[]) => void };

// One call sends the same named event to PostHog and GA4. Both are no-ops until
// Analytics has started them, so this is safe on localhost and previews.
export function track(event: string, props: Record<string, string | number | boolean> = {}) {
    if (typeof window === "undefined") return;
    if (posthog.__loaded) posthog.capture(event, props);
    (window as GtagWindow).gtag?.("event", event, props);
}

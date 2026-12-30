"use client";

import posthog from "posthog-js";

// Sends a named event to PostHog. A no-op until Analytics has started PostHog,
// so this is safe on localhost and previews.
export function track(event: string, props: Record<string, string | number | boolean> = {}) {
    if (typeof window === "undefined") return;
    if (posthog.__loaded) posthog.capture(event, props);
}

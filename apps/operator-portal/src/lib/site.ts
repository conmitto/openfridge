// The public address, used by robots.txt and the sitemap. SITE_URL overrides it on a staging host.
export const SITE_URL = (process.env.SITE_URL ?? "https://open-fridge.com").replace(/\/+$/, "");

// Paths that are never for search engines: the iPad screens, the API, and the signed-in portal.
// robots.txt asks crawlers to stay out; next.config.ts also sends X-Robots-Tag: noindex on them,
// because a disallowed URL that is linked from elsewhere can still be listed without it.
export const PRIVATE_PATHS = [
    "/kiosk",
    "/api",
    "/dashboard",
    "/kiosks",
    "/staff",
    "/statement",
    "/statement-csv",
    "/login",
];

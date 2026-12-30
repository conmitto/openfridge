// The public address, used by robots.txt and the sitemap. SITE_URL overrides it on a staging host.
export const SITE_URL = (process.env.SITE_URL ?? "https://www.open-fridge.com").replace(/\/+$/, "");

// Paths that are never for search engines: the iPad screens, the API, and the signed-in portal.
export const PRIVATE_PATHS = [
    "/kiosk",
    "/api",
    "/dashboard",
    "/machines",
    "/inventory",
    "/settings",
    "/agent",
    "/restock",
    "/login",
    "/signup",
    "/auth",
];

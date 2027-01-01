import type { NextConfig } from "next";
import { PRIVATE_PATHS } from "./src/lib/site";

const securityHeaders = [
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "same-origin" },
    // The camera is off unless an operator turns it on for a kiosk.
    { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
    output: "standalone",
    poweredByHeader: false,
    // One host for everything: a sign-in link, its cookie and the page that opens it must agree, so
    // the bare domain sends every path to www. AUTH_URL is set to the www address in production.
    async redirects() {
        return [{ source: "/:path*", has: [{ type: "host", value: "open-fridge.com" }], destination: "https://www.open-fridge.com/:path*", permanent: true }];
    },
    async headers() {
        return [
            { source: "/:path*", headers: securityHeaders },
            ...PRIVATE_PATHS.flatMap((p) => [p, `${p}/:path*`]).map((source) => ({
                source,
                headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
            })),
        ];
    },
};

export default nextConfig;

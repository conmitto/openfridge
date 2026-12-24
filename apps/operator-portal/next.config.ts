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

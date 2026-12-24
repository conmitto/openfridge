import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// One public page. Everything else is the signed-in portal or a kiosk screen.
export default function sitemap(): MetadataRoute.Sitemap {
    return [{ url: `${SITE_URL}/`, changeFrequency: "monthly", priority: 1 }];
}

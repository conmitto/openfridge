import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

/**
 * Service-role client for server code only (route handlers, server components).
 * It bypasses row-level security, so every caller must do its own checks:
 * the kiosk reads one machine's public fields, and checkout writes only after
 * Stripe confirms the payment. Never import this from a "use client" file.
 */
export function createAdminClient() {
    if (typeof window !== "undefined") {
        throw new Error("createAdminClient must not run in the browser");
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
        throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
    }
    return createClient<Database>(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
}

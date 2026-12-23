import { createAdminClient } from "@/lib/supabase/admin";
import { notFound } from "next/navigation";
import type { Machine, Inventory } from "@/lib/supabase/types";
import KioskClient from "@/components/kiosk/KioskClient";

export default async function KioskPage({
    params,
}: {
    params: Promise<{ machineId: string }>;
}) {
    const { machineId } = await params;
    // Anonymous kiosk: read only the fields the screen shows. Cost price,
    // owner and lock settings never reach the browser.
    const supabase = createAdminClient();

    const { data: machine } = await supabase
        .from("machines")
        .select("id, name, location, status, image_url, description, ipad_placement")
        .eq("id", machineId)
        .single();

    if (!machine) notFound();

    const { data: inventory } = await supabase
        .from("inventory")
        .select("id, machine_id, item_name, price, stock_count, image_url, description")
        .eq("machine_id", machineId)
        .gt("stock_count", 0)
        .order("item_name");

    return (
        <KioskClient
            machine={machine as Machine}
            inventory={(inventory ?? []) as Inventory[]}
        />
    );
}

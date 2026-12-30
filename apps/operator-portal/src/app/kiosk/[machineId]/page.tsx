import { createAdminClient } from "@/lib/supabase/admin";
import { notFound } from "next/navigation";
import type { Machine, Inventory } from "@/lib/supabase/types";
import KioskClient from "@/components/kiosk/KioskClient";
import DemoShell from "@/components/kiosk/DemoShell";
import { DEMO_MACHINE_ID } from "@/lib/demo";

export default async function KioskPage({
    params,
    searchParams,
}: {
    params: Promise<{ machineId: string }>;
    searchParams: Promise<{ embed?: string }>;
}) {
    const { machineId } = await params;
    const { embed } = await searchParams;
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

    if (machineId === DEMO_MACHINE_ID) {
        return (
            <DemoShell
                machine={machine as Machine}
                inventory={(inventory ?? []) as Inventory[]}
                embedded={embed === "1"}
            />
        );
    }

    return (
        <KioskClient
            machine={machine as Machine}
            inventory={(inventory ?? []) as Inventory[]}
        />
    );
}

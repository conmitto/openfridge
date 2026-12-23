import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: machineId } = await params;
        const supabase = await createClient();

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { data: machine } = await supabase
            .from("machines")
            .select("id")
            .eq("id", machineId)
            .eq("owner_id", user.id)
            .maybeSingle();
        if (!machine) return NextResponse.json({ error: "Not found" }, { status: 404 });

        const { searchParams } = new URL(req.url);
        const requested = parseInt(searchParams.get("limit") ?? "50");
        const limit = Math.min(Number.isFinite(requested) && requested > 0 ? requested : 50, 100);

        const { data, error } = await supabase
            .from("door_access_logs")
            .select("*")
            .eq("machine_id", machineId)
            .order("opened_at", { ascending: false })
            .limit(limit);

        if (error) {
            return NextResponse.json({ error: "Failed to fetch door logs" }, { status: 500 });
        }

        return NextResponse.json({ logs: data ?? [] });
    } catch {
        return NextResponse.json({ error: "Failed to fetch door logs" }, { status: 500 });
    }
}

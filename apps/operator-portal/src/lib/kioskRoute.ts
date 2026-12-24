import "server-only";
import { NextResponse } from "next/server";
import { currentKiosk, sameOrigin } from "./kioskAuth";

type Kiosk = NonNullable<Awaited<ReturnType<typeof currentKiosk>>>;

/** Wraps a kiosk write: same-origin, a paired device, a small JSON body. */
export function kioskRoute(handler: (kiosk: Kiosk, body: Record<string, unknown>) => Promise<NextResponse>) {
    return async (req: Request) => {
        if (!(await sameOrigin())) return NextResponse.json({ error: "Wrong origin" }, { status: 403 });
        const kiosk = await currentKiosk();
        if (!kiosk) return NextResponse.json({ error: "This screen isn't paired. Ask the facility manager." }, { status: 401 });
        const text = await req.text();
        if (text.length > 16_000) return NextResponse.json({ error: "Too large" }, { status: 413 });
        let body: Record<string, unknown> = {};
        try { body = text ? JSON.parse(text) : {}; } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
        return handler(kiosk, body);
    };
}

export const str = (v: unknown) => (typeof v === "string" ? v : "");

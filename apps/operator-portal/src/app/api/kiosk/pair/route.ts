import { NextResponse } from "next/server";
import { KIOSK_COOKIE, sameOrigin } from "@/lib/kioskAuth";
import { redeemPairingCode } from "@/lib/pairing";

// Wrong codes are slowed down per server instance. A code is 8 characters
// from a 31-letter alphabet and lives 10 minutes, so guessing is not a
// practical way in; the delay keeps it that way under a scripted attack.
const failures = new Map<string, { n: number; until: number }>();

export async function POST(req: Request) {
    if (!(await sameOrigin())) return NextResponse.json({ error: "Wrong origin" }, { status: 403 });
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const f = failures.get(ip);
    if (f && f.until > Date.now()) return NextResponse.json({ error: "Wait a minute and try again." }, { status: 429 });

    const body = (await req.json().catch(() => ({}))) as { code?: string };
    const token = await redeemPairingCode(body.code ?? "");
    if (!token) {
        const n = (f?.n ?? 0) + 1;
        failures.set(ip, { n, until: n >= 5 ? Date.now() + 60_000 : 0 });
        return NextResponse.json({ error: "That code didn't work. Make a new one on the Kiosks page." }, { status: 400 });
    }
    failures.delete(ip);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(KIOSK_COOKIE, token, {
        httpOnly: true,
        sameSite: "strict",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 400 * 24 * 60 * 60,
    });
    return res;
}

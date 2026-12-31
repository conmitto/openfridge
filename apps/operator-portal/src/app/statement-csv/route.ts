import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { loadStatement, monthOrCurrent, statementCsv } from "@/lib/statement";
import { staffKeyOf } from "@/lib/staffKey";
import { currencyOf } from "@/lib/money";
import { fridgeNames } from "@/lib/fridges";

export async function GET(req: Request) {
    const userId = (await auth())?.user?.id;
    if (!userId) return NextResponse.json({ error: "Sign in" }, { status: 401 });
    const m = await db.membership.findUnique({ where: { userId }, include: { org: true } });
    const key = m ? staffKeyOf(m.org) : null;
    if (!m || !key) return NextResponse.json({ error: "No staff-list key" }, { status: 409 });
    const month = monthOrCurrent(new URL(req.url).searchParams.get("month") ?? undefined);
    const r = await loadStatement(key, month);
    if (!r.data) return NextResponse.json({ error: r.error }, { status: 502 });
    return new NextResponse(statementCsv(r.data, currencyOf(r.data.currency, m.org.currency), await fridgeNames(m.orgId)), {
        headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="statement-${month}.csv"`,
            "Cache-Control": "no-store",
        },
    });
}

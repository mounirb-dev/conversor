import { NextResponse } from "next/server";
import { clearConnection } from "@/lib/session";
import { isRole } from "@/lib/services";
export async function POST(req) {
    const { role } = (await req.json().catch(() => ({})));
    if (!isRole(role))
        return NextResponse.json({ error: "Rol inválido" }, { status: 400 });
    await clearConnection(role);
    return NextResponse.json({ ok: true });
}

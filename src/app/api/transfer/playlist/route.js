import { NextResponse } from "next/server";
import { createPlaylist } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { fail, unauthorized } from "@/lib/http";
export async function POST(req) {
    const conn = await getConnection("dest");
    if (!conn)
        return unauthorized();
    const { name } = (await req.json().catch(() => ({})));
    const clean = name?.trim().slice(0, 150);
    if (!clean)
        return NextResponse.json({ error: "Nombre requerido" }, { status: 400 });
    try {
        const p = await createPlaylist(conn.uuid, clean, "Transferida con Conversor");
        return NextResponse.json({ id: p.id });
    }
    catch (e) {
        return fail(e);
    }
}

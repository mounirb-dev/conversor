import { NextResponse } from "next/server";
import { listPlaylists } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { fail, unauthorized } from "@/lib/http";
export async function GET(req) {
    const conn = await getConnection("source");
    if (!conn)
        return unauthorized();
    try {
        const next = new URL(req.url).searchParams.get("next") ?? undefined;
        return NextResponse.json(await listPlaylists(conn.uuid, next));
    }
    catch (e) {
        return fail(e);
    }
}

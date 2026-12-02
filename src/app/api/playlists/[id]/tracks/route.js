import { NextResponse } from "next/server";
import { listTracks } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { fail, unauthorized } from "@/lib/http";
export async function GET(req, ctx) {
    const conn = await getConnection("source");
    if (!conn)
        return unauthorized();
    try {
        const { id } = await ctx.params;
        const next = new URL(req.url).searchParams.get("next") ?? undefined;
        return NextResponse.json(await listTracks(conn.uuid, id, next));
    }
    catch (e) {
        return fail(e);
    }
}

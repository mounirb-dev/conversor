import { NextResponse } from "next/server";
import { addItems, findTrack } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { fail, unauthorized } from "@/lib/http";
// 10 pistas por llamada: 10 búsquedas + 1 escritura caben en los límites de subrequests de Workers.
const MAX_TRACKS = 10;
export async function POST(req) {
    const conn = await getConnection("dest");
    if (!conn)
        return unauthorized();
    const body = (await req.json().catch(() => null));
    if (!body?.playlistId || !Array.isArray(body.tracks) || body.tracks.length > MAX_TRACKS) {
        return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
    }
    try {
        const found = await Promise.all(body.tracks.map(async (t) => ({ t, id: await findTrack(conn.service, t) })));
        const ids = found.flatMap((f) => (f.id ? [f.id] : []));
        if (ids.length)
            await addItems(conn.uuid, body.playlistId, ids);
        const missing = found
            .filter((f) => !f.id)
            .map((f) => `${f.t.artists[0] ?? ""} — ${f.t.name}`.replace(/^ — /, ""));
        return NextResponse.json({ added: ids.length, missing });
    }
    catch (e) {
        return fail(e);
    }
}

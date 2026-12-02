import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { assertSameOrigin, rateLimit } from "@/lib/guard";
import { badRequest, fail, unauthorized } from "@/lib/http";

// Paso 2: añade ids al final de la playlist, en el orden recibido. Una sola llamada (≤20) = escritura atómica.
// El cliente envía los paquetes uno a uno y en orden, así la playlist nueva queda igual que la original.
export async function POST(req) {
  const blocked = assertSameOrigin(req) ?? rateLimit(req);
  if (blocked) return blocked;
  const conn = await getConnection("dest");
  if (!conn) return unauthorized();

  const body = await req.json().catch(() => null);
  const playlistId = typeof body?.playlistId === "string" ? body.playlistId.slice(0, 200) : "";
  const ids = body?.ids;
  if (
    !playlistId ||
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 20 ||
    ids.some((id) => typeof id !== "string" || !id || id.length > 200)
  ) {
    return badRequest();
  }

  try {
    const api = createClient();
    await api.addItems(conn.uuid, playlistId, ids);
    return NextResponse.json({ added: ids.length, calls: api.calls });
  } catch (e) {
    return fail(e);
  }
}

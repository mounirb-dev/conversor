import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { assertSameOrigin, rateLimit } from "@/lib/guard";
import { SERVICES } from "@/lib/services";
import { badRequest, fail, unauthorized } from "@/lib/http";

// Paso 1 del paquete: busca cada pista en el destino. No escribe nada, así que varios paquetes pueden buscarse a la vez.
// Peor caso: 15 pistas × 2 búsquedas (ISRC + título) = 30 subrequests (< 50 de Workers).
const MAX_TRACKS = 15;
const CONCURRENCY = 6; // límite de conexiones simultáneas de un Worker

const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

function sanitize(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0 || tracks.length > MAX_TRACKS) return null;
  return tracks.map((t) => ({
    name: str(t?.name, 200),
    isrc: /^[A-Z0-9]{12}$/i.test(t?.isrc ?? "") ? t.isrc : null,
    artists: Array.isArray(t?.artists) ? t.artists.slice(0, 3).map((a) => str(a, 120)) : [],
  }));
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

export async function POST(req) {
  const blocked = assertSameOrigin(req) ?? rateLimit(req);
  if (blocked) return blocked;
  const conn = await getConnection("dest");
  if (!conn) return unauthorized();
  const tracks = sanitize((await req.json().catch(() => null))?.tracks);
  if (!tracks) return badRequest();

  try {
    const api = createClient();
    const supportsIsrc = SERVICES[conn.service].isrc;
    // `ids` conserva la posición de cada pista (null = sin coincidencia): el orden lo decide el cliente.
    const ids = await pool(tracks, CONCURRENCY, (t) => api.findTrack(conn.uuid, supportsIsrc, t));
    return NextResponse.json({ ids, calls: api.calls });
  } catch (e) {
    return fail(e);
  }
}

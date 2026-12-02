import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { assertSameOrigin, rateLimit } from "@/lib/guard";
import { SERVICES } from "@/lib/services";
import { badRequest, fail, unauthorized } from "@/lib/http";

// Un paquete = hasta 15 pistas. Peor caso: 15×2 búsquedas (ISRC + título) + 1 escritura = 31 subrequests (<50 de Workers).
const MAX_TRACKS = 15;
const CONCURRENCY = 5;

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

  const body = await req.json().catch(() => null);
  const tracks = sanitize(body?.tracks);
  const playlistId = str(body?.playlistId, 200);
  if (!tracks || !playlistId) return badRequest();

  try {
    const api = createClient();
    const supportsIsrc = SERVICES[conn.service].isrc;
    const ids = await pool(tracks, CONCURRENCY, (t) => api.findTrack(conn.uuid, supportsIsrc, t));
    const found = [...new Set(ids.filter(Boolean))];
    // La escritura va al final: si algo falla antes (p. ej. 429), reintentar el paquete no duplica nada.
    if (found.length) await api.addItems(conn.uuid, playlistId, found);
    const missing = tracks
      .filter((_, i) => !ids[i])
      .map((t) => (t.artists[0] ? `${t.artists[0]} — ${t.name}` : t.name));
    return NextResponse.json({ added: found.length, missing, calls: api.calls });
  } catch (e) {
    return fail(e);
  }
}

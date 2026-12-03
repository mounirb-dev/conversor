import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { assertSameOrigin, rateLimit } from "@/lib/guard";
import { badRequest, fail } from "@/lib/http";

// Lee una playlist pública a partir de su enlace (cualquier servicio que MusicAPI sepa inspeccionar). No necesita conexión.
// 1ª llamada: { url } → resuelve el enlace y devuelve la primera página. Siguientes: { service, playlistId, next }.
const str = (v, max) => (typeof v === "string" && v.length <= max ? v : null);

export async function POST(req) {
  const blocked = assertSameOrigin(req) ?? rateLimit(req);
  if (blocked) return blocked;
  const body = await req.json().catch(() => null);
  const api = createClient();
  try {
    let service = str(body?.service, 40);
    let playlistId = str(body?.playlistId, 300);
    let name = null;
    const next = str(body?.next, 2000);
    if (!(service && playlistId)) {
      const url = str(body?.url, 500)?.trim();
      let parsed;
      try {
        parsed = new URL(url ?? "");
      } catch {
        return badRequest();
      }
      if (parsed.protocol !== "https:") return badRequest();
      const info = await api.inspectUrl(parsed.href);
      if (info.status !== "success" || info.type !== "playlist" || !info.data?.externalId) {
        return NextResponse.json({ code: "not_playlist" }, { status: 422 });
      }
      service = info.source;
      playlistId = info.data.externalId;
      name = info.data.name ?? null;
    }
    const page = await api.publicPlaylistItems(service, playlistId, next ?? undefined);
    return NextResponse.json({ ...page, service, playlistId, name, calls: api.calls });
  } catch (e) {
    return fail(e);
  }
}

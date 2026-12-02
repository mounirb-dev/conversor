import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { rateLimit } from "@/lib/guard";
import { badRequest, fail, unauthorized } from "@/lib/http";

// role=source (por defecto) lee la playlist original; role=dest lee la copia para verificar el orden.
export async function GET(req, ctx) {
  const limited = rateLimit(req);
  if (limited) return limited;
  const params = new URL(req.url).searchParams;
  const role = params.get("role") === "dest" ? "dest" : "source";
  const conn = await getConnection(role);
  if (!conn) return unauthorized();
  const { id } = await ctx.params;
  if (!id || id.length > 200) return badRequest();
  try {
    const api = createClient();
    const page = await api.listTracks(conn.uuid, id, params.get("next") ?? undefined);
    return NextResponse.json({ ...page, calls: api.calls });
  } catch (e) {
    return fail(e);
  }
}

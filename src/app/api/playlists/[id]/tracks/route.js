import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { rateLimit } from "@/lib/guard";
import { badRequest, fail, unauthorized } from "@/lib/http";

export async function GET(req, ctx) {
  const limited = rateLimit(req);
  if (limited) return limited;
  const conn = await getConnection("source");
  if (!conn) return unauthorized();
  const { id } = await ctx.params;
  if (!id || id.length > 200) return badRequest();
  try {
    const next = new URL(req.url).searchParams.get("next") ?? undefined;
    const api = createClient();
    const page = await api.listTracks(conn.uuid, id, next);
    return NextResponse.json({ ...page, calls: api.calls });
  } catch (e) {
    return fail(e);
  }
}

import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { rateLimit } from "@/lib/guard";
import { fail, unauthorized } from "@/lib/http";

export async function GET(req) {
  const limited = rateLimit(req);
  if (limited) return limited;
  const conn = await getConnection("source");
  if (!conn) return unauthorized();
  try {
    const next = new URL(req.url).searchParams.get("next") ?? undefined;
    const api = createClient();
    const page = await api.listPlaylists(conn.uuid, next);
    return NextResponse.json({ ...page, calls: api.calls });
  } catch (e) {
    return fail(e);
  }
}

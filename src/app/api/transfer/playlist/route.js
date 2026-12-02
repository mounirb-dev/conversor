import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { getConnection } from "@/lib/session";
import { assertSameOrigin, rateLimit } from "@/lib/guard";
import { badRequest, fail, unauthorized } from "@/lib/http";

export async function POST(req) {
  const blocked = assertSameOrigin(req) ?? rateLimit(req);
  if (blocked) return blocked;
  const conn = await getConnection("dest");
  if (!conn) return unauthorized();
  const { name } = await req.json().catch(() => ({}));
  const clean = typeof name === "string" ? name.trim().slice(0, 150) : "";
  if (!clean) return badRequest();
  try {
    const api = createClient();
    const p = await api.createPlaylist(conn.uuid, clean, "Transferida con Conversor");
    return NextResponse.json({ id: p.id, calls: api.calls });
  } catch (e) {
    return fail(e);
  }
}

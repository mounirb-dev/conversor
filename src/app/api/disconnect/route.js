import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { clearConnection, getConnection } from "@/lib/session";
import { assertSameOrigin, rateLimit } from "@/lib/guard";
import { isRole } from "@/lib/services";
import { badRequest } from "@/lib/http";

export async function POST(req) {
  const blocked = assertSameOrigin(req) ?? rateLimit(req);
  if (blocked) return blocked;
  const { role } = await req.json().catch(() => ({}));
  if (!isRole(role)) return badRequest();

  const conn = await getConnection(role);
  await clearConnection(role);
  if (conn) {
    // Borra los tokens y datos personales del usuario en MusicAPI. Si falla, la cookie ya se limpió.
    await createClient().deleteUser(conn.uuid).catch(() => {});
  }
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { createClient } from "@/lib/musicapi";
import { setConnection, takePending } from "@/lib/session";

// Paso 2 del OAuth: vuelve el usuario. Se valida contra MusicAPI y se guarda la conexión cifrada.
export async function GET(req) {
  const { searchParams, origin } = new URL(req.url);
  const done = (status, role = "") =>
    NextResponse.redirect(`${origin}/connected?status=${encodeURIComponent(status)}&role=${role}`);

  const pending = await takePending();
  const data64 = searchParams.get("data64");
  if (!pending || !data64 || data64.length > 4000) return done("expired");

  try {
    const result = await createClient().confirmSignIn(data64, pending.uniqueId);
    if (!result.ok) return done(result.reason, pending.role);
    if (result.type !== pending.service) return done("mismatch", pending.role);
    await setConnection(pending.role, { service: pending.service, uuid: result.uuid });
    return done("ok", pending.role);
  } catch (e) {
    console.error(e);
    return done("signin", pending.role);
  }
}

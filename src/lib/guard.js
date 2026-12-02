import "server-only";
import { NextResponse } from "next/server";

/** Defensa CSRF: las mutaciones solo se aceptan desde nuestro propio origen. */
export function assertSameOrigin(req) {
  const origin = req.headers.get("origin");
  const host = new URL(req.url).host;
  let ok = false;
  try {
    ok = origin !== null && new URL(origin).host === host;
  } catch {}
  if (!ok || req.headers.get("x-requested-with") !== "conversor") {
    return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  }
  return null;
}

// Límite por IP, en memoria del isolate (de mejor esfuerzo; para algo estricto usa una regla WAF de Cloudflare).
const hits = new Map();
const WINDOW = 60_000;
const MAX = 240;

export function rateLimit(req) {
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "local";
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now - entry.t > WINDOW) {
    if (hits.size > 5000) hits.clear();
    hits.set(ip, { t: now, n: 1 });
    return null;
  }
  entry.n += 1;
  if (entry.n > MAX) {
    return NextResponse.json(
      { error: "Demasiadas solicitudes", retryAfter: 30 },
      { status: 429, headers: { "Retry-After": "30" } },
    );
  }
  return null;
}

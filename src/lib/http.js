import "server-only";
import { NextResponse } from "next/server";
import { MusicApiError } from "./musicapi";

/** Traduce errores a códigos estables. Nunca se reenvía el texto del servicio upstream. */
export function fail(e) {
  if (e instanceof MusicApiError) {
    if (e.status === 429) {
      const retryAfter = e.retryAfter ?? 60;
      return NextResponse.json(
        { code: "rate_limit", retryAfter },
        { status: 429, headers: { "Retry-After": String(retryAfter) } },
      );
    }
    if (e.status === 412) return NextResponse.json({ code: "reauth" }, { status: 412 });
    if (e.status === 403 && /evaluation accounts/i.test(e.message)) {
      return NextResponse.json({ code: "sandbox" }, { status: 403 });
    }
    if (e.status === 403 || e.status === 401) {
      return NextResponse.json({ code: "forbidden", internal: e.internalCode }, { status: 403 });
    }
    if (e.status === 418) return NextResponse.json({ code: "unsupported" }, { status: 418 });
    if (e.status === 404) return NextResponse.json({ code: "not_found" }, { status: 404 });
    return NextResponse.json({ code: "upstream" }, { status: 502 });
  }
  console.error(e);
  return NextResponse.json({ code: "internal" }, { status: 500 });
}

export const unauthorized = () => NextResponse.json({ code: "not_connected" }, { status: 401 });
export const badRequest = () => NextResponse.json({ code: "bad_request" }, { status: 400 });

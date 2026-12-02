import { NextResponse } from "next/server";
import { slug } from "@/lib/musicapi";
import { setPending } from "@/lib/session";
import { rateLimit } from "@/lib/guard";
import { isRole, isService } from "@/lib/services";
import { badRequest, fail } from "@/lib/http";
import { getEnabled } from "@/lib/enabled";

// Paso 1 del OAuth: guarda un intento ligado a este navegador y envía al usuario al login hospedado de MusicAPI,
// que a su vez lo lleva al consentimiento OAuth del servicio elegido.
export async function GET(req) {
  const limited = rateLimit(req);
  if (limited) return limited;

  const { searchParams, origin } = new URL(req.url);
  const service = searchParams.get("service");
  const role = searchParams.get("role");
  if (!isService(service) || !isRole(role)) return badRequest();
  try {
    // Solo servicios que MusicAPI acepta para esta cuenta.
    if (!(await getEnabled()).includes(service)) return badRequest();
  } catch (e) {
    return fail(e);
  }

  const uniqueId = crypto.randomUUID();
  await setPending({ role, service, uniqueId });

  const target = new URL(`https://app.musicapi.com/${slug()}/${service}/auth`);
  target.searchParams.set("returnUrl", `${origin}/callback`);
  target.searchParams.set("uniqueId", uniqueId);
  target.searchParams.set("forwardFailures", "true");
  return NextResponse.redirect(target);
}

import "server-only";
import { cookies } from "next/headers";
import { open, seal } from "./crypto";
import { isRole, isService } from "./services";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROD = process.env.NODE_ENV === "production";
// __Host-: solo Secure, path=/ y sin Domain. En local (http) no se puede usar.
const cname = (n) => (PROD ? `__Host-${n}` : n);

const options = (maxAge) => ({
  httpOnly: true,
  secure: PROD,
  sameSite: "lax",
  path: "/",
  maxAge,
});

const SESSION_TTL = 60 * 60 * 6;
const PENDING_TTL = 60 * 10;

export async function getConnection(role) {
  const raw = (await cookies()).get(cname(`mu_${role}`))?.value;
  if (!raw) return null;
  const p = await open(raw, `conn:${role}`);
  if (!p || !isService(p.service) || !UUID.test(p.uuid ?? "")) return null;
  return { service: p.service, uuid: p.uuid };
}

export async function setConnection(role, c) {
  (await cookies()).set(
    cname(`mu_${role}`),
    await seal({ service: c.service, uuid: c.uuid }, `conn:${role}`, SESSION_TTL),
    options(SESSION_TTL),
  );
}

export async function clearConnection(role) {
  (await cookies()).delete(cname(`mu_${role}`));
}

/** Inicio de sesión en curso: liga el callback al navegador que lo empezó (anti login-CSRF). */
export async function setPending(p) {
  (await cookies()).set(
    cname("mu_pending"),
    await seal(p, "pending", PENDING_TTL),
    options(PENDING_TTL),
  );
}

export async function takePending() {
  const jar = await cookies();
  const raw = jar.get(cname("mu_pending"))?.value;
  jar.delete(cname("mu_pending"));
  if (!raw) return null;
  const p = await open(raw, "pending");
  if (!p || !isRole(p.role) || !isService(p.service) || !UUID.test(p.uniqueId ?? "")) return null;
  return p;
}

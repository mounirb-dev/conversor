import "server-only";
import { cookies } from "next/headers";
import { isService } from "./services";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const name = (role) => `mu_${role}`;
export async function getConnection(role) {
    const raw = (await cookies()).get(name(role))?.value;
    if (!raw)
        return null;
    const [service, uuid] = raw.split(":");
    if (!isService(service) || !UUID.test(uuid ?? ""))
        return null;
    return { service, uuid };
}
export async function setConnection(role, c) {
    (await cookies()).set(name(role), `${c.service}:${c.uuid}`, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 6,
    });
}
export async function clearConnection(role) {
    (await cookies()).delete(name(role));
}

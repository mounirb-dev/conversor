import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { confirmSignIn } from "@/lib/musicapi";
import { setConnection } from "@/lib/session";
import { isRole, isService } from "@/lib/services";
export async function GET(req) {
    const { searchParams, origin } = new URL(req.url);
    const home = (qs = "") => NextResponse.redirect(`${origin}/${qs}`);
    const jar = await cookies();
    const [role, service] = (jar.get("mu_pending")?.value ?? "").split(":");
    jar.delete("mu_pending");
    const data64 = searchParams.get("data64");
    if (!data64 || !isRole(role) || !isService(service))
        return home("?error=callback");
    try {
        const result = await confirmSignIn(data64);
        if (!result || result.type !== service)
            return home("?error=signin");
        await setConnection(role, { service, uuid: result.uuid });
        return home();
    }
    catch {
        return home("?error=signin");
    }
}

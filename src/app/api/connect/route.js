import { NextResponse } from "next/server";
import { slug } from "@/lib/musicapi";
import { isRole, isService } from "@/lib/services";
export function GET(req) {
    const { searchParams, origin } = new URL(req.url);
    const service = searchParams.get("service");
    const role = searchParams.get("role");
    if (!isService(service) || !isRole(role)) {
        return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
    }
    const target = new URL(`https://app.musicapi.com/${slug()}/${service}/auth`);
    target.searchParams.set("returnUrl", `${origin}/callback`);
    target.searchParams.set("forwardFailures", "true");
    const res = NextResponse.redirect(target);
    res.cookies.set("mu_pending", `${role}:${service}`, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 600,
    });
    return res;
}

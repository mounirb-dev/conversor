import "server-only";
import { NextResponse } from "next/server";
import { MusicApiError } from "./musicapi";
export function fail(e) {
    if (e instanceof MusicApiError) {
        // 412: el usuario debe volver a iniciar sesión en el servicio
        const status = e.status === 412 ? 412 : e.status === 429 ? 429 : 502;
        return NextResponse.json({ error: e.message, code: e.status }, { status });
    }
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error inesperado" }, { status: 500 });
}
export const unauthorized = () => NextResponse.json({ error: "Conecta el servicio primero" }, { status: 401 });

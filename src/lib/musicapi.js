import "server-only";
const BASE = "https://api.musicapi.com";
export class MusicApiError extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
function env(name) {
    const value = process.env[name];
    if (!value)
        throw new Error(`Falta la variable de entorno ${name}`);
    return value;
}
export const slug = () => env("MUSICAPI_SLUG");
function authHeader() {
    const raw = `${env("MUSICAPI_CLIENT_ID")}:${env("MUSICAPI_CLIENT_SECRET")}`;
    return `Basic ${btoa(raw)}`;
}
async function call(path, init = {}) {
    const res = await fetch(`${BASE}${path}`, {
        ...init,
        headers: {
            Authorization: authHeader(),
            "Content-Type": "application/json",
            ...init.headers,
        },
    });
    if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new MusicApiError(res.status, text.slice(0, 300) || res.statusText);
    }
    const text = await res.text();
    return (text ? JSON.parse(text) : {});
}
export async function confirmSignIn(data64) {
    const data = JSON.parse(atob(data64));
    if (data.authModel.status !== "success")
        return null;
    const res = await call(`/public/integrations/auth/${encodeURIComponent(data.authModel.uuid)}`);
    if (res.authModel.status !== "success" || !res.integrationUser)
        return null;
    return { uuid: res.integrationUser.uuid, type: data.integration.type };
}
export async function listPlaylists(uuid, nextParam) {
    const q = nextParam ? `?nextParam=${encodeURIComponent(nextParam)}` : "";
    return call(`/api/${uuid}/playlists${q}`);
}
export async function listTracks(uuid, playlistId, nextParam) {
    const q = nextParam ? `?nextParam=${encodeURIComponent(nextParam)}` : "";
    const res = await call(`/api/${uuid}/playlists/${encodeURIComponent(playlistId)}/items${q}`);
    return {
        tracks: res.results.map((t) => ({
            id: t.id,
            name: t.name,
            isrc: t.isrc,
            artists: (t.artists ?? []).map((a) => a?.name).filter(Boolean),
        })),
        nextParam: res.nextParam,
        totalItems: res.totalItems,
    };
}
export function createPlaylist(uuid, name, description) {
    return call(`/api/${uuid}/playlists`, {
        method: "POST",
        body: JSON.stringify({ name, description, visibility: "private" }),
    });
}
export async function addItems(uuid, playlistId, itemIds) {
    for (let i = 0; i < itemIds.length; i += 20) {
        await call(`/api/${uuid}/playlists/${encodeURIComponent(playlistId)}/items`, {
            method: "POST",
            body: JSON.stringify({ itemIds: itemIds.slice(i, i + 20) }),
        });
    }
}
/** Busca una pista en el servicio destino. Devuelve su id o null. */
export async function findTrack(dest, track) {
    try {
        const res = await call("/public/search", {
            method: "POST",
            body: JSON.stringify({
                type: "track",
                track: track.name,
                artist: track.artists[0],
                sources: [dest],
            }),
        });
        const hit = res.tracks.find((t) => t.status === "success" && t.data?.externalId);
        return hit?.data?.externalId ?? null;
    }
    catch {
        return null;
    }
}

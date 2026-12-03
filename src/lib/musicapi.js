import "server-only";

const BASE = "https://api.musicapi.com";

export class MusicApiError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.internalCode = extra.internalCode ?? null;
    this.retryAfter = extra.retryAfter ?? null;
  }
}

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

export const slug = () => env("MUSICAPI_SLUG");

function authHeader() {
  return `Basic ${btoa(`${env("MUSICAPI_CLIENT_ID")}:${env("MUSICAPI_CLIENT_SECRET")}`)}`;
}

let enabledCache = { at: 0, ids: [] };

/**
 * Servicios que MusicAPI acepta para esta cuenta: los que activaste en Integrations (endpoint público, sin credenciales)
 * cruzados con el catálogo de servicios vivos. Resso y Napster ya no existen y no aparecen aquí.
 */
export async function enabledServices(known) {
  if (Date.now() - enabledCache.at < 5 * 60_000 && enabledCache.ids.length) return enabledCache.ids;
  const res = await fetch(`${BASE}/app/users/${encodeURIComponent(slug())}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new MusicApiError(res.status, "No se pudo leer la cuenta de MusicAPI");
  const data = await res.json();
  const ids = [...new Set((data.integrations ?? []).map((i) => i.type))].filter((t) => known.includes(t));
  enabledCache = { at: Date.now(), ids };
  return ids;
}

/** Cliente por petición: cuenta cuántas llamadas hace (cada una consume el límite de 300/min). */
export function createClient() {
  const client = { calls: 0 };

  async function call(path, init = {}, { auth = true, count = true } = {}) {
    if (count) client.calls += 1;
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        ...(auth ? { Authorization: authHeader() } : {}),
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new MusicApiError(res.status, String(body.message ?? res.statusText).slice(0, 300), {
        internalCode: body.internalCode,
        retryAfter: Number(res.headers.get("retry-after")) || null,
      });
    }
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  }

  /** Confirma el inicio de sesión: el intento debe ser el que este navegador empezó (uniqueId). */
  client.confirmSignIn = async (data64, uniqueId) => {
    const data = JSON.parse(atob(data64));
    const attempt = data?.authModel?.uuid;
    if (typeof attempt !== "string") return { ok: false, reason: "invalid" };
    if (data.authModel.status !== "success") {
      const text = String(data.authModel.error ?? "");
      return {
        ok: false,
        reason: /evaluation accounts/i.test(text) ? "sandbox" : (data.authModel.errorType ?? "signin"),
      };
    }
    // 1) El intento que devuelve el callback debe ser el que ligamos a este navegador.
    const bound = await call(
      `/app/integrations/byUniqueId/${encodeURIComponent(uniqueId)}?tokenOnly=1`,
      {},
      { auth: false, count: false },
    );
    if (bound?.authModel?.uuid !== attempt) return { ok: false, reason: "mismatch" };
    // 2) data64 no está firmado: se confirma con el secreto dentro de nuestra cuenta.
    const res = await call(`/public/integrations/auth/${encodeURIComponent(attempt)}`, {}, { count: false });
    if (res.authModel?.status !== "success" || !res.integrationUser?.uuid) {
      return { ok: false, reason: "signin" };
    }
    return { ok: true, uuid: res.integrationUser.uuid, type: data.integration?.type };
  };

  client.deleteUser = (uuid) =>
    call(`/public/integrations/user/${encodeURIComponent(uuid)}`, { method: "DELETE" });

  client.listPlaylists = (uuid, next) =>
    call(`/api/${uuid}/playlists${next ? `?nextParam=${encodeURIComponent(next)}` : ""}`);

  client.listTracks = async (uuid, playlistId, next) => {
    const res = await call(
      `/api/${uuid}/playlists/${encodeURIComponent(playlistId)}/items${next ? `?nextParam=${encodeURIComponent(next)}` : ""}`,
    );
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
  };

  /** Resuelve un enlace de cualquier servicio (sin usuario conectado). */
  client.inspectUrl = (url) => call("/public/inspect/url", { method: "POST", body: JSON.stringify({ url }) });

  /** Pistas de una playlist pública por servicio + id (hasta 50 por página). */
  client.publicPlaylistItems = async (serviceId, playlistId, next) => {
    const res = await call("/public/inspect/playlistItems", {
      method: "POST",
      body: JSON.stringify({ serviceId, playlistId, ...(next ? { nextParam: next } : {}) }),
    });
    if (res.status !== "success" || !res.data) throw new MusicApiError(404, "not found");
    return {
      tracks: res.data.results.map((t) => ({
        name: t.name,
        isrc: t.isrc,
        artists: (t.artists ?? []).map((a) => a?.name).filter(Boolean),
      })),
      nextParam: res.data.nextParam ?? null,
      totalItems: res.data.totalItems,
    };
  };

  client.createPlaylist = (uuid, name, description) =>
    call(`/api/${uuid}/playlists`, {
      method: "POST",
      body: JSON.stringify({ name, description, visibility: "private" }),
    });

  client.addItems = async (uuid, playlistId, itemIds) => {
    for (let i = 0; i < itemIds.length; i += 20) {
      try {
        await call(`/api/${uuid}/playlists/${encodeURIComponent(playlistId)}/items`, {
          method: "POST",
          body: JSON.stringify({ itemIds: itemIds.slice(i, i + 20) }),
        });
      } catch (e) {
        // 422: ya estaba en la playlist (reintento de un paquete). Cuenta como hecho.
        if (!(e instanceof MusicApiError && e.status === 422)) throw e;
      }
    }
  };

  /** Busca la pista en el servicio destino con la cuenta del usuario: primero ISRC, luego título + artista. */
  client.findTrack = async (uuid, supportsIsrc, track) => {
    const attempts = [];
    if (supportsIsrc && track.isrc) attempts.push({ type: "track", isrc: track.isrc });
    attempts.push({ type: "track", track: track.name, artist: track.artists[0] });
    for (const body of attempts) {
      try {
        const res = await call(`/api/${uuid}/search?limitParam=1`, {
          method: "POST",
          body: JSON.stringify(body),
        });
        const id = res.results?.find((r) => r.track?.id)?.track.id;
        if (id) return id;
      } catch (e) {
        // Límite, sesión caída o cuenta bloqueada: se propaga. El resto (400/418/404) = sin coincidencia.
        if (e instanceof MusicApiError && [429, 412, 403, 401].includes(e.status)) throw e;
      }
    }
    return null;
  };

  return client;
}

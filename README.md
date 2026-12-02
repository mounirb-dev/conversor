# Conversor de playlists

Pasa playlists entre los 12 servicios de MusicAPI (Spotify, Apple Music, YouTube, Tidal, Amazon Music, Deezer, SoundCloud, Qobuz, Beatport, Audiomack, Audius, Boomplay) con la API de [MusicAPI](https://musicapi.com).
Next.js (JSX) + Tailwind + shadcn/ui, desplegado en Cloudflare Workers con OpenNext. Gestor: bun.

## Configuración

1. Crea cuenta en <https://app.musicapi.com/admin/signup>.
2. En **API & webhooks** crea una clave. En **Settings** añade como *Accepted Return URL*
   `http://localhost:3000/callback` (y tu dominio de producción + `/callback`).
3. En **Integrations** activa Amazon Music, Spotify y YouTube.
   Nota: leer/escribir la biblioteca de Amazon Music exige un acuerdo con Amazon (ver docs de MusicAPI).
4. `bun run setup`: genera `SESSION_SECRET`, pide las claves de MusicAPI, escribe `.env.local` y `.dev.vars`, y valida el slug y las claves.

## Comandos

```bash
bun install
bun run setup      # crea/autorrellena .env.local y .dev.vars
bun run dev        # desarrollo
bun run secrets    # sube .dev.vars como secretos de Cloudflare
bun run preview    # build OpenNext + preview local en workerd
bun run deploy     # despliega a Cloudflare Workers
```

Secretos en producción a mano (alternativa a `bun run secrets`):

```bash
bunx wrangler secret put MUSICAPI_CLIENT_ID
bunx wrangler secret put MUSICAPI_CLIENT_SECRET
bunx wrangler secret put MUSICAPI_SLUG
bunx wrangler secret put SESSION_SECRET
```

## Cómo funciona

**OAuth.** El botón abre una ventana emergente: `/api/connect` → login hospedado de MusicAPI → consentimiento OAuth del servicio → `/callback`.
Cada intento lleva un `uniqueId` ligado al navegador (cookie cifrada) y el resultado se confirma con el Client Secret, así que un callback ajeno no sirve.
Si el navegador bloquea la ventana, se usa redirección completa.

**Paquetes y rate limit.** MusicAPI da 300 llamadas/min por cuenta (ventana fija de 60 s), también en sandbox.
La transferencia va en paquetes de 15 pistas (máx. 31 subrequests, bajo el límite de Workers). Un regulador en el cliente apunta a 240 llamadas/min,
ajusta con el consumo real que devuelve el servidor y, si llega un 429, espera `Retry-After` y reintenta el mismo paquete.
La escritura va al final de cada paquete y un 422 (ya existía) cuenta como hecho, así que reintentar no duplica canciones.

**Búsqueda en el destino.** Con la cuenta del usuario destino: primero por ISRC (si el servicio lo admite), luego por título + artista. Funciona en los 12 servicios.

**Seguridad.** Cookies AES-GCM (`__Host-` en producción, httpOnly, SameSite=Lax), validación de origen + `X-Requested-With` en las mutaciones,
límite por IP, CSP/HSTS/X-Frame-Options, errores traducidos a códigos (no se reenvía texto del upstream) y "Desconectar" borra los tokens en MusicAPI.

## Sandbox

- Máximo **5 cuentas conectadas** en total (origen y destino cuentan; reconectar la misma cuenta no gasta cupo; borrar un usuario tampoco libera el cupo).
- Amazon Music, Boomplay y Audiomack exigen un acuerdo de partner con el servicio para acceder a la biblioteca.
- Los iconos de Amazon Music, Qobuz, Audius y Boomplay no están en el set abierto usado y se muestran con un glifo genérico del color de la marca.

## Orden de las canciones

Las pistas se **buscan** en paralelo (dos paquetes a la vez) pero se **escriben** una a una, cada paquete solo cuando terminó el anterior,
y sin quitar duplicados. Al final se lee la playlist nueva y se compara posición por posición con lo esperado.
Las canciones sin coincidencia se listan con su posición original (#n).

## Servicios

La lista sale de `GET /app/users/{slug}`: solo aparecen los servicios activos en tu cuenta de MusicAPI (Resso y Napster ya no existen).

## Despliegue en Cloudflare Workers

```bash
bun run setup      # claves + SESSION_SECRET
bun run deploy     # compila (webpack + OpenNext) y despliega con wrangler
bun run secrets    # sube .dev.vars como secretos del Worker (una vez, o al cambiar claves)
```

Después añade `https://<tu-worker>.workers.dev/callback` como Accepted Return URL en MusicAPI (Settings → API & webhooks → Browser logins).

**Por qué webpack.** Con el build de Turbopack el bundle de OpenNext falla en runtime ("module factory is not available"); con `next build --webpack` todas las rutas responden.
Por eso Tailwind va con `@tailwindcss/postcss` y `next dev` sigue usando Turbopack sin problema.

**Parches a Next 16.5.0.** `scripts/patch-next.mjs` (se ejecuta en `postinstall` y antes de cada build, es idempotente) corrige dos fallos al ejecutar en Workers:
un `require()` dinámico de `functions-config-manifest.json` y un chunk loader que no devolvía promesa. Si actualizas Next y el parche avisa de que no encuentra el patrón, revisa si ya está corregido.

## Bun

Bun gestiona dependencias y ejecuta los scripts. `next dev`/`next build` corren con Node: con Bun 1.3.10 en Windows (`bun --bun next ...`) el proceso se cierra por falta de memoria.
En producción el código corre en workerd (Cloudflare), no en Bun.

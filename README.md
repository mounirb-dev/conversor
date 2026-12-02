# Conversor de playlists

Pasa playlists entre Amazon Music, Spotify y YouTube con la API de [MusicAPI](https://musicapi.com).
Next.js (JSX) + Tailwind + shadcn/ui, desplegado en Cloudflare Workers con OpenNext. Gestor: bun.

## Configuración

1. Crea cuenta en <https://app.musicapi.com/admin/signup>.
2. En **API & webhooks** crea una clave. En **Settings** añade como *Accepted Return URL*
   `http://localhost:3000/callback` (y tu dominio de producción + `/callback`).
3. En **Integrations** activa Amazon Music, Spotify y YouTube.
   Nota: leer/escribir la biblioteca de Amazon Music exige un acuerdo con Amazon (ver docs de MusicAPI).
4. `cp .env.example .env.local` y rellena `MUSICAPI_CLIENT_ID`, `MUSICAPI_CLIENT_SECRET`, `MUSICAPI_SLUG`.

## Comandos

```bash
bun install
bun run dev        # desarrollo
bun run preview    # build OpenNext + preview local en workerd
bun run deploy     # despliega a Cloudflare Workers
```

Secretos en producción:

```bash
bunx wrangler secret put MUSICAPI_CLIENT_ID
bunx wrangler secret put MUSICAPI_CLIENT_SECRET
bunx wrangler secret put MUSICAPI_SLUG
```

## Cómo funciona

- El login de cada servicio usa el sign-in hospedado de MusicAPI (`/api/connect` → `/callback`).
  El `integrationUserUUID` se guarda en cookie httpOnly; el Client Secret nunca llega al navegador.
- La transferencia es manejada por el cliente en lotes de 10 pistas (`/api/transfer/chunk`) para
  respetar los límites de subrequests de Workers y mostrar progreso.
- Cada pista se busca en el destino por título + artista; las no encontradas se listan al final.

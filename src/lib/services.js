// Catálogo completo de servicios "live" de MusicAPI.
// isrc: la búsqueda del usuario acepta ISRC. cap: máximo de pistas por playlist. partner: exige acuerdo del servicio.
export const SERVICES = {
  spotify: { label: "Spotify", isrc: true, cap: 10000 },
  appleMusic: { label: "Apple Music", isrc: true },
  youtube: { label: "YouTube", isrc: false },
  tidal: { label: "Tidal", isrc: true },
  amazonMusic: { label: "Amazon Music", isrc: true, cap: 2500, partner: true },
  deezer: { label: "Deezer", isrc: true, cap: 2000 },
  soundCloud: { label: "SoundCloud", isrc: false, cap: 500 },
  qobuz: { label: "Qobuz", isrc: true, cap: 1000 },
  beatport: { label: "Beatport", isrc: true, cap: 1000 },
  audiomack: { label: "Audiomack", isrc: false, partner: true },
  audius: { label: "Audius", isrc: false },
  boomplay: { label: "Boomplay", isrc: true, partner: true },
};

export const isService = (v) => typeof v === "string" && Object.hasOwn(SERVICES, v);
export const isRole = (v) => v === "source" || v === "dest";

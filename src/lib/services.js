// Catálogo completo de servicios "live" de MusicAPI.
// isrc: la búsqueda del usuario acepta ISRC. cap: máximo de pistas por playlist. partner: exige acuerdo del servicio.
export const SERVICES = {
  spotify: { label: "Spotify", color: "#1ED760", isrc: true, cap: 10000 },
  appleMusic: { label: "Apple Music", color: "#FA243C", isrc: true },
  youtube: { label: "YouTube", color: "#FF0000", isrc: false },
  tidal: { label: "Tidal", color: "#33FFEE", isrc: true },
  amazonMusic: { label: "Amazon Music", color: "#25D1DA", isrc: true, cap: 2500, partner: true },
  deezer: { label: "Deezer", color: "#A238FF", isrc: true, cap: 2000 },
  soundCloud: { label: "SoundCloud", color: "#FF5500", isrc: false, cap: 500 },
  qobuz: { label: "Qobuz", color: "#2F7BFF", isrc: true, cap: 1000 },
  beatport: { label: "Beatport", color: "#01FF95", isrc: true, cap: 1000 },
  audiomack: { label: "Audiomack", color: "#FFA200", isrc: false, partner: true },
  audius: { label: "Audius", color: "#CC0FE0", isrc: false },
  boomplay: { label: "Boomplay", color: "#3D8BFF", isrc: true, partner: true },
};

export const isService = (v) => typeof v === "string" && Object.hasOwn(SERVICES, v);
export const isRole = (v) => v === "source" || v === "dest";

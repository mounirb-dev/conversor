// Lectura de listas de canciones desde CSV (Exportify, TuneMyMusic, Soundiiz…) y desde texto OCR de capturas.
// Todo ocurre en el navegador: el archivo o la foto nunca se envían al servidor.

const MAX_TRACKS = 5000;
const TITLE_KEYS = ["track name", "trackname", "track", "title", "name", "song", "cancion", "canción", "titulo", "título"];
const ARTIST_KEYS = ["artist name(s)", "artist names", "artist name", "artists", "artist", "artista", "artistas", "autor"];
const ISRC_KEYS = ["isrc"];

/** Parser CSV (RFC 4180): comillas dobles, saltos de línea dentro de campos, delimitador , ; o tab detectado. */
export function parseCsv(text) {
  const src = text.replace(/^﻿/, "");
  const first = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = [",", ";", "\t"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}

const norm = (s) => s.trim().toLowerCase();
const findCol = (header, keys) => {
  for (const k of keys) {
    const i = header.findIndex((h) => norm(h) === k);
    if (i >= 0) return i;
  }
  return header.findIndex((h) => keys.some((k) => norm(h).includes(k)));
};

/** CSV → [{ name, artists, isrc }] en el orden del archivo. */
export function tracksFromCsv(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0];
  let t = findCol(header, TITLE_KEYS);
  let a = findCol(header, ARTIST_KEYS);
  const isrcCol = findCol(header, ISRC_KEYS);
  let body = rows.slice(1);
  if (t < 0) {
    // Sin cabecera reconocible: primera columna = título, segunda = artista.
    t = 0;
    a = header.length > 1 ? 1 : -1;
    body = rows;
  }
  return body
    .map((r) => ({
      name: (r[t] ?? "").trim().slice(0, 200),
      artists: a >= 0 ? (r[a] ?? "").split(/;|\s\/\s/).map((x) => x.trim()).filter(Boolean).slice(0, 3) : [],
      isrc: isrcCol >= 0 && /^[A-Z0-9]{12}$/i.test((r[isrcCol] ?? "").trim()) ? r[isrcCol].trim() : null,
    }))
    .filter((x) => x.name)
    .slice(0, MAX_TRACKS);
}

/** Una pista por línea: "Título — Artista" (también " - ", " – " o " | "). */
export function tracksFromLines(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.split(/\s+[—–|-]\s+/);
      const name = m[0].trim();
      const artist = m.slice(1).join(" - ").trim();
      return { name: name.slice(0, 200), artists: artist ? [artist.slice(0, 120)] : [], isrc: null };
    })
    .filter((t) => t.name)
    .slice(0, MAX_TRACKS);
}

export const linesFromTracks = (tracks) =>
  tracks.map((t) => (t.artists[0] ? `${t.name} — ${t.artists[0]}` : t.name)).join("\n");

const NOISE = /^(\d{1,2}:\d{2}(:\d{2})?|\d+|[•·.\-–—|…]+|e|explicit|shuffle|play|reproducir|aleatorio|download|descargar|add|a[ñn]adir)$/i;

/** Texto OCR de capturas → líneas "Título — Artista". Une pares título/artista de apps que muestran dos líneas por pista. */
export function linesFromOcr(text) {
  const raw = text
    .split(/\r?\n/)
    .map((l) => l.replace(/[|•·]+/g, " ").replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 1 && !NOISE.test(l) && !/^\d{1,2}:\d{2}$/.test(l));
  if (raw.some((l) => /\s[—–-]\s/.test(l)) && raw.filter((l) => /\s[—–-]\s/.test(l)).length >= raw.length / 2) return raw.join("\n");
  const out = [];
  for (let i = 0; i + 1 < raw.length; i += 2) out.push(`${raw[i]} — ${raw[i + 1]}`);
  if (raw.length % 2) out.push(raw[raw.length - 1]);
  return out.join("\n");
}

/** CSV de exportación (UTF-8 con BOM para que Excel lo abra bien). */
export function tracksToCsv(tracks) {
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = ["Track Name,Artist Name(s),ISRC", ...tracks.map((t) => [q(t.name), q(t.artists.join("; ")), q(t.isrc)].join(","))];
  return `﻿${lines.join("\r\n")}\r\n`;
}

let worker = null;
/** OCR local con Tesseract (WASM servido desde /ocr). Devuelve el texto de todas las imágenes, en el orden dado. */
export async function ocrImages(files, onProgress) {
  const { createWorker } = await import("tesseract.js");
  if (!worker) {
    worker = await createWorker(["eng", "spa"], 1, {
      workerPath: "/ocr/worker.min.js",
      corePath: "/ocr",
      langPath: "/ocr/lang",
      workerBlobURL: false,
      logger: (m) => m.status === "recognizing text" && onProgress?.(m.progress),
    });
  }
  const parts = [];
  for (let i = 0; i < files.length; i += 1) {
    onProgress?.(0, i, files.length);
    const { data } = await worker.recognize(files[i]);
    parts.push(data.text);
  }
  return parts.join("\n");
}

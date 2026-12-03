"use client";

import { useRef, useState } from "react";
import { motion } from "motion/react";
import { FileSpreadsheet, ImageUp, Link2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { linesFromOcr, linesFromTracks, ocrImages, tracksFromCsv, tracksFromLines } from "@/lib/import-tracks";

const MAX_FILE = 10 * 1024 * 1024; // 10 MB por archivo
const MAX_IMAGES = 30;

/**
 * Importa canciones sin cuenta de origen: enlace de playlist pública (cualquier servicio), CSV o capturas de pantalla (OCR local).
 * Siempre termina en un texto editable "Título — Artista" (una pista por línea) para corregir antes de reconstruir la playlist.
 */
export function ImportPanel({ api, disabled, onReady, onError }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(null); // "link" | "csv" | "ocr"
  const [ocr, setOcr] = useState({ p: 0, i: 0, n: 0 });
  const [draft, setDraft] = useState(null); // { name, text, tracks, dirty }
  const csvRef = useRef(null);
  const imgRef = useRef(null);

  async function fromLink() {
    onError(null);
    setBusy("link");
    try {
      let first = await api("/api/link", { method: "POST", body: { url } });
      const tracks = [...first.tracks];
      let next = first.nextParam;
      for (let i = 0; next && i < 100; i += 1) {
        const page = await api("/api/link", { method: "POST", body: { service: first.service, playlistId: first.playlistId, next } });
        tracks.push(...page.tracks);
        next = page.nextParam;
      }
      setDraft({ name: first.name ?? "", text: linesFromTracks(tracks), tracks, dirty: false });
    } catch (e) {
      onError(e.code === "not_playlist" ? "El enlace no es de una playlist pública reconocida." : e.message);
    } finally {
      setBusy(null);
    }
  }

  async function fromCsv(file) {
    if (!file) return;
    onError(null);
    if (file.size > MAX_FILE) return onError("El archivo supera 10 MB.");
    setBusy("csv");
    try {
      const tracks = tracksFromCsv(await file.text());
      if (!tracks.length) return onError("No se encontraron canciones. El CSV necesita columnas de título y artista.");
      setDraft({ name: file.name.replace(/\.(csv|txt)$/i, ""), text: linesFromTracks(tracks), tracks, dirty: false });
    } finally {
      setBusy(null);
    }
  }

  async function fromImages(files) {
    const list = [...(files ?? [])].filter((f) => f.type.startsWith("image/")).slice(0, MAX_IMAGES);
    if (!list.length) return;
    onError(null);
    if (list.some((f) => f.size > MAX_FILE)) return onError("Alguna imagen supera 10 MB.");
    setBusy("ocr");
    setOcr({ p: 0, i: 0, n: list.length });
    try {
      const text = linesFromOcr(await ocrImages(list, (p, i, n) => setOcr((o) => ({ p, i: i ?? o.i, n: n ?? o.n }))));
      if (!text.trim()) return onError("No se pudo leer texto en las imágenes.");
      setDraft({ name: "", text, tracks: null, dirty: true });
    } catch {
      onError("No se pudo procesar la imagen.");
    } finally {
      setBusy(null);
    }
  }

  function confirm() {
    const tracks = draft.dirty || !draft.tracks ? tracksFromLines(draft.text) : draft.tracks;
    if (!tracks.length) return onError("La lista está vacía.");
    onReady(tracks, draft.name);
  }

  const count = draft ? draft.text.split(/\r?\n/).filter((l) => l.trim()).length : 0;
  const off = disabled || busy;

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Link2 className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="https://open.spotify.com/playlist/…  (cualquier servicio)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && url.trim() && !off && fromLink()}
            aria-label="Enlace de la playlist"
            disabled={off}
          />
        </div>
        <Button variant="outline" disabled={off || !url.trim()} onClick={fromLink}>
          {busy === "link" ? <Loader2 className="size-4 animate-spin" /> : "Leer"}
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {[
          { key: "csv", ref: csvRef, icon: FileSpreadsheet, label: "Archivo CSV", sub: "Exportify, Soundiiz, TuneMyMusic…", accept: ".csv,.txt,text/csv,text/plain", multiple: false, on: (e) => fromCsv(e.target.files?.[0]) },
          { key: "ocr", ref: imgRef, icon: ImageUp, label: "Capturas de pantalla", sub: "Se leen en tu navegador (OCR)", accept: "image/*", multiple: true, on: (e) => fromImages(e.target.files) },
        ].map(({ key, ref, icon: Icon, label, sub, accept, multiple, on }) => (
          <div key={key}>
            <input
              ref={ref}
              type="file"
              hidden
              accept={accept}
              multiple={multiple}
              onChange={(e) => {
                on(e);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={off}
              onClick={() => ref.current?.click()}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl border border-dashed bg-card p-3 text-left text-sm transition-colors hover:border-foreground/60 disabled:opacity-40",
              )}
            >
              {busy === key ? <Loader2 className="size-5 animate-spin" /> : <Icon className="size-5" />}
              <span>
                <span className="block font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{sub}</span>
              </span>
            </button>
          </div>
        ))}
      </div>

      {busy === "ocr" && (
        <div className="space-y-1.5">
          <Progress value={Math.round(((ocr.i + ocr.p) / Math.max(1, ocr.n)) * 100)} />
          <p className="text-xs text-muted-foreground tabular-nums">
            Leyendo imagen {Math.min(ocr.i + 1, ocr.n)}/{ocr.n}… la primera vez descarga el motor OCR (~25 MB).
          </p>
        </div>
      )}

      {draft && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
          <textarea
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value, dirty: true })}
            rows={10}
            spellCheck={false}
            disabled={disabled}
            aria-label="Canciones detectadas, una por línea"
            className="w-full rounded-xl border bg-background p-3 font-mono text-xs leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p className="text-xs text-muted-foreground">
            Una canción por línea, con el formato «Título — Artista». Corrige lo que el lector haya entendido mal; el orden de
            las líneas es el orden de la playlist.
          </p>
          <Button className="w-full" disabled={disabled || count === 0} onClick={confirm}>
            Usar {count} canciones
          </Button>
        </motion.div>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, Loader2, Unplug } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SERVICES } from "@/lib/services";

const LABELS = Object.fromEntries(Object.entries(SERVICES).map(([id, s]) => [id, s.label]));
const CHUNK = 10;

const ERRORS = {
  signin: "No se pudo iniciar sesión en el servicio. Inténtalo de nuevo.",
  callback: "La conexión expiró. Inténtalo de nuevo.",
};

async function api(path, init) {
  const res = await fetch(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      res.status === 412
        ? "La sesión del servicio expiró. Vuelve a conectarlo."
        : (data.error ?? "Error de red"),
    );
    err.status = res.status;
    throw err;
  }
  return data;
}

function ServicePicker({ step, title, role, service, onService, connected, onDisconnect, exclude }) {
  const options = Object.keys(LABELS).filter((id) => id !== exclude);
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>Paso {step}</CardDescription>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex items-center gap-3">
        <Select
          value={service}
          onValueChange={onService}
          items={LABELS}
          disabled={connected}
        >
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((id) => (
              <SelectItem key={id} value={id}>
                {LABELS[id]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {connected ? (
          <>
            <Badge variant="secondary" className="gap-1">
              <Check className="size-3" /> Conectado
            </Badge>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={onDisconnect}>
              <Unplug className="size-4" /> Cambiar
            </Button>
          </>
        ) : (
          <Button className="ml-auto" nativeButton={false} render={<a href={`/api/connect?service=${service}&role=${role}`} />}>
            Conectar
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function Converter({ initialSource, initialDest, error }) {
  const [source, setSource] = useState(initialSource ?? "amazonMusic");
  const [dest, setDest] = useState(initialDest ?? "spotify");
  const [sourceOk, setSourceOk] = useState(Boolean(initialSource));
  const [destOk, setDestOk] = useState(Boolean(initialDest));

  const [playlists, setPlaylists] = useState([]);
  const [loadingLists, setLoadingLists] = useState(false);
  const [playlistId, setPlaylistId] = useState(null);
  const [name, setName] = useState("");

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState(error ? (ERRORS[error] ?? null) : null);

  const loadPlaylists = useCallback(async () => {
    setLoadingLists(true);
    setMessage(null);
    try {
      const all = [];
      let next = "";
      for (let i = 0; i < 10; i += 1) {
        const page = await api(`/api/playlists${next ? `?next=${encodeURIComponent(next)}` : ""}`);
        all.push(...page.results);
        if (!page.nextParam) break;
        next = page.nextParam;
      }
      setPlaylists(all);
    } catch (e) {
      setMessage(e.message);
    } finally {
      setLoadingLists(false);
    }
  }, []);

  useEffect(() => {
    if (sourceOk) loadPlaylists();
  }, [sourceOk, loadPlaylists]);

  async function disconnect(role) {
    await api("/api/disconnect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (role === "source") {
      setSourceOk(false);
      setPlaylists([]);
      setPlaylistId(null);
    } else {
      setDestOk(false);
    }
    setResult(null);
  }

  async function transfer() {
    const chosen = playlists.find((p) => p.id === playlistId);
    if (!chosen) return;
    setRunning(true);
    setResult(null);
    setMessage(null);
    setProgress({ done: 0, total: chosen.totalItems ?? 0 });
    const missing = [];
    let added = 0;
    let seen = 0;
    try {
      const created = await api("/api/transfer/playlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() || chosen.name }),
      });
      let next = "";
      do {
        const page = await api(
          `/api/playlists/${encodeURIComponent(chosen.id)}/tracks${next ? `?next=${encodeURIComponent(next)}` : ""}`,
        );
        for (let i = 0; i < page.tracks.length; i += CHUNK) {
          const tracks = page.tracks.slice(i, i + CHUNK);
          const r = await api("/api/transfer/chunk", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ playlistId: created.id, tracks }),
          });
          added += r.added;
          missing.push(...r.missing);
          seen += tracks.length;
          setProgress((p) => ({ done: seen, total: Math.max(p.total, seen) }));
        }
        next = page.nextParam ?? "";
      } while (next);
      setResult({ added, missing });
    } catch (e) {
      setMessage(e.message);
      if (added || missing.length) setResult({ added, missing, partial: true });
    } finally {
      setRunning(false);
    }
  }

  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const items = Object.fromEntries(playlists.map((p) => [p.id, p.name]));

  return (
    <div className="space-y-4">
      <ServicePicker
        step={1}
        title="Origen"
        role="source"
        service={source}
        onService={setSource}
        connected={sourceOk}
        onDisconnect={() => disconnect("source")}
        exclude={dest}
      />
      <ServicePicker
        step={2}
        title="Destino"
        role="dest"
        service={dest}
        onService={setDest}
        connected={destOk}
        onDisconnect={() => disconnect("dest")}
        exclude={source}
      />

      <Card size="sm">
        <CardHeader>
          <CardDescription>Paso 3</CardDescription>
          <CardTitle>Playlist</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!sourceOk ? (
            <p className="text-sm text-muted-foreground">Conecta el origen para ver tus playlists.</p>
          ) : loadingLists ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Cargando playlists…
            </p>
          ) : (
            <Select
              value={playlistId}
              onValueChange={(id) => {
                setPlaylistId(id);
                setName(playlists.find((p) => p.id === id)?.name ?? "");
                setResult(null);
              }}
              items={items}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Elige una playlist" />
              </SelectTrigger>
              <SelectContent>
                {playlists.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                    {p.totalItems != null ? ` · ${p.totalItems}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {playlistId && (
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre en el destino"
              aria-label="Nombre de la nueva playlist"
            />
          )}

          <Button
            className="w-full"
            disabled={!sourceOk || !destOk || !playlistId || running}
            onClick={transfer}
          >
            {running ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
            {running ? "Transfiriendo…" : `Transferir a ${LABELS[dest]}`}
          </Button>

          {running && (
            <Progress value={percent}>
              <span className="text-sm text-muted-foreground">
                {progress.done}/{progress.total || "?"} canciones
              </span>
            </Progress>
          )}
        </CardContent>
      </Card>

      {message && <p className="text-sm text-destructive">{message}</p>}

      {result && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>{result.partial ? "Transferencia parcial" : "Listo"}</CardTitle>
            <CardDescription>
              {result.added} canciones añadidas · {result.missing.length} sin coincidencia
            </CardDescription>
          </CardHeader>
          {result.missing.length > 0 && (
            <CardContent>
              <ScrollArea className="h-40 rounded-md border">
                <ul className="space-y-1 p-3 text-sm text-muted-foreground">
                  {result.missing.map((m, i) => (
                    <li key={`${m}-${i}`}>{m}</li>
                  ))}
                </ul>
              </ScrollArea>
            </CardContent>
          )}
        </Card>
      )}
    </div>
  );
}

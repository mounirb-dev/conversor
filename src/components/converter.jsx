"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, animate, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CircleAlert,
  Download,
  ListOrdered,
  Loader2,
  LogOut,
  Search,
  ShieldCheck,
  Timer,
  X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { BorderBeam } from "@/components/ui/border-beam";
import { Marquee } from "@/components/ui/marquee";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ImportPanel } from "@/components/import-panel";
import { ServiceIcon } from "@/components/service-icon";
import { tracksToCsv } from "@/lib/import-tracks";
import { Pacer, sleep } from "@/lib/pacer";
import { SERVICES } from "@/lib/services";
import { cn } from "@/lib/utils";

const PACKAGE = 15; // pistas por paquete de búsqueda (igual que el servidor)
const APPEND = 20; // máximo de ids por escritura
const SEARCH_AHEAD = 2; // paquetes que se buscan a la vez mientras se escribe el anterior
const MAX_RETRIES = 4;

const MESSAGES = {
  rate_limit: "Límite de llamadas alcanzado. Esperando para continuar.",
  reauth: "La sesión del servicio expiró. Vuelve a conectarlo.",
  sandbox: "El plan sandbox de MusicAPI solo admite 5 cuentas conectadas. Desconecta alguna o pasa a producción.",
  forbidden: "El servicio rechazó la operación. Revisa que la cuenta tenga permisos y un plan válido.",
  unsupported: "Este servicio no admite esa operación.",
  not_found: "No se encontró el elemento (¿playlist vacía o eliminada?).",
  not_connected: "Conecta el servicio primero.",
  upstream: "El servicio musical falló. Inténtalo de nuevo en un momento.",
  internal: "Error inesperado. Inténtalo de nuevo.",
  bad_request: "Solicitud inválida.",
  expired: "La conexión expiró. Inténtalo de nuevo.",
  accessDenied: "Cancelaste el permiso en el servicio.",
  missingScopes: "Faltaron permisos: vuelve a conectar y deja todas las casillas marcadas.",
  deniedSubscriptionTier: "Este servicio exige un plan de pago para usar su API.",
  notAllowedInYourCountry: "El servicio no está disponible en tu país.",
  mismatch: "El inicio de sesión no coincide con esta ventana. Inténtalo otra vez.",
  signin: "No se pudo iniciar sesión en el servicio.",
  invalid: "Respuesta de inicio de sesión inválida.",
};

class ApiError extends Error {
  constructor(code, status, retryAfter) {
    super(MESSAGES[code] ?? MESSAGES.internal);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

async function api(path, { method = "GET", body, signal } = {}) {
  const res = await fetch(path, {
    method,
    headers: method === "GET" ? undefined : { "Content-Type": "application/json", "X-Requested-With": "conversor" },
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.code ?? "internal", res.status, data.retryAfter);
  return data;
}

function AnimatedNumber({ value }) {
  const ref = useRef(null);
  const prev = useRef(0);
  useEffect(() => {
    const controls = animate(prev.current, value, {
      duration: 0.4,
      onUpdate: (v) => ref.current && (ref.current.textContent = Math.round(v).toString()),
    });
    prev.current = value;
    return () => controls.stop();
  }, [value]);
  return <span ref={ref}>0</span>;
}

function ServiceTile({ id, selected, locked, disabled, onSelect }) {
  const s = SERVICES[id];
  const off = disabled || locked;
  const tile = (
    <motion.button
      type="button"
      whileHover={off ? undefined : { y: -2 }}
      whileTap={off ? undefined : { scale: 0.97 }}
      disabled={off}
      onClick={() => onSelect(id)}
      aria-pressed={selected}
      className={cn(
        "relative flex w-full flex-col items-center gap-2 rounded-xl border px-2 py-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:cursor-not-allowed disabled:opacity-30",
        selected ? "border-foreground bg-foreground text-background" : "bg-card hover:border-foreground/60",
      )}
    >
      <ServiceIcon id={id} className="size-6" />
      <span className="truncate">{s.label}</span>
      {s.partner && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-current opacity-60" aria-hidden />}
    </motion.button>
  );
  if (!s.partner) return tile;
  return (
    <Tooltip>
      <TooltipTrigger render={<div />}>{tile}</TooltipTrigger>
      <TooltipContent>Requiere acuerdo de partner con {s.label}</TooltipContent>
    </Tooltip>
  );
}

function StepCard({ step, title, hint, children, delay = 0, beam = false }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, type: "spring", stiffness: 150, damping: 20 }}
    >
      <Card className="relative">
        {beam && <BorderBeam size={140} duration={5} colorFrom="#000000" colorTo="#9ca3af" />}
        <CardHeader>
          <div className="flex items-center gap-3">
            <span className="grid size-7 place-items-center rounded-full bg-foreground text-xs font-semibold text-background">
              {step}
            </span>
            <div>
              <CardTitle>{title}</CardTitle>
              {hint && <CardDescription>{hint}</CardDescription>}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
    </motion.div>
  );
}

function ConnectPanel({ role, services, service, setService, connected, connecting, other, onConnect, onDisconnect }) {
  return (
    <>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {services.map((id) => (
          <ServiceTile
            key={id}
            id={id}
            selected={service === id}
            locked={connected && service !== id}
            disabled={id === other}
            onSelect={setService}
          />
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {service && (
          <motion.div
            key={`${service}-${connected}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex flex-wrap items-center gap-3"
          >
            {connected ? (
              <>
                <Badge variant="secondary" className="gap-1.5">
                  <ShieldCheck className="size-3.5" /> {SERVICES[service].label} conectado
                </Badge>
                <Button variant="ghost" size="sm" className="ml-auto" onClick={onDisconnect}>
                  <LogOut className="size-4" /> Desconectar y borrar tokens
                </Button>
              </>
            ) : (
              <Button disabled={connecting} onClick={() => onConnect(role, service)} className="gap-2">
                {connecting ? <Loader2 className="size-4 animate-spin" /> : <ServiceIcon id={service} className="size-4" />}
                {connecting ? "Esperando autorización…" : `Conectar con ${SERVICES[service].label}`}
              </Button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function FlowVisual({ source, dest, running }) {
  return (
    <div className="flex items-center justify-center gap-4 py-1">
      <div className="grid size-12 place-items-center rounded-xl border bg-card">
        <ServiceIcon id={source} className="size-6" />
      </div>
      <div className="relative h-px w-24 overflow-hidden text-foreground sm:w-40">
        <div className={cn("absolute inset-0 h-px", running ? "flow-line" : "bg-border")} />
      </div>
      <div className="grid size-12 place-items-center rounded-xl border bg-foreground text-background">
        <ServiceIcon id={dest} className="size-6" />
      </div>
    </div>
  );
}

export function Converter({ services, initialSource, initialDest, authStatus }) {
  const list = services ?? [];
  const [source, setSource] = useState(initialSource);
  const [dest, setDest] = useState(initialDest);
  const [sourceOk, setSourceOk] = useState(Boolean(initialSource));
  const [destOk, setDestOk] = useState(Boolean(initialDest));
  const [connecting, setConnecting] = useState(null);

  const [playlists, setPlaylists] = useState([]);
  const [loadingLists, setLoadingLists] = useState(Boolean(initialSource));
  const [filter, setFilter] = useState("");
  const [playlistId, setPlaylistId] = useState(null);
  const [name, setName] = useState("");
  const [mode, setMode] = useState(initialSource ? "service" : "link"); // service | link (enlace, CSV, capturas)
  const [imported, setImported] = useState(null); // { tracks }

  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0, pkg: 0, pkgs: 0 });
  const [pause, setPause] = useState(null);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState(authStatus ? (MESSAGES[authStatus] ?? MESSAGES.signin) : null);
  const abortRef = useRef(null);
  const popupTimer = useRef(null);

  const loadPlaylists = useCallback(async () => {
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
      if (e.code === "reauth") setSourceOk(false);
      setMessage(e.message);
    } finally {
      setLoadingLists(false);
    }
  }, []);

  // Flujo OAuth: llega el resultado desde la ventana emergente.
  useEffect(() => {
    function onMessage(e) {
      if (e.origin !== window.location.origin || e.data?.type !== "conversor:auth") return;
      clearInterval(popupTimer.current);
      setConnecting(null);
      if (e.data.status === "ok") {
        setMessage(null);
        if (e.data.role === "source") {
          setSourceOk(true);
          setLoadingLists(true);
          loadPlaylists();
        }
        if (e.data.role === "dest") setDestOk(true);
      } else {
        setMessage(MESSAGES[e.data.status] ?? MESSAGES.signin);
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [loadPlaylists]);

  // Carga inicial si la sesión del origen ya existía (el estado "cargando" nace activo).
  useEffect(() => {
    if (!initialSource) return;
    const t = setTimeout(loadPlaylists, 0);
    return () => clearTimeout(t);
  }, [initialSource, loadPlaylists]);

  function connect(role, service) {
    setMessage(null);
    const url = `/api/connect?service=${encodeURIComponent(service)}&role=${role}`;
    const popup = window.open(url, "conversor-oauth", "popup=yes,width=520,height=740");
    if (!popup) {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- es una ruta de API, no una página
      window.location.href = url; // popup bloqueado: flujo por redirección
      return;
    }
    setConnecting(role);
    clearInterval(popupTimer.current);
    popupTimer.current = setInterval(() => {
      if (popup.closed) {
        clearInterval(popupTimer.current);
        setConnecting(null);
      }
    }, 600);
  }

  async function disconnect(role) {
    await api("/api/disconnect", { method: "POST", body: { role } }).catch(() => {});
    if (role === "source") {
      setSourceOk(false);
      setSource(null);
      setPlaylists([]);
      setPlaylistId(null);
    } else {
      setDestOk(false);
      setDest(null);
    }
    setResult(null);
  }

  /** Llama a la API reservando cupo en el regulador y reintentando si el servidor devuelve 429 (respeta Retry-After). */
  async function guarded(pacer, signal, path, opts, cost) {
    for (let attempt = 0; ; attempt += 1) {
      const ev = await pacer.reserve(cost, (s) => setPause({ seconds: s, reason: "pacer" }), signal);
      setPause(null);
      try {
        const data = await api(path, { ...opts, signal });
        pacer.settle(ev, data.calls ?? cost);
        return data;
      } catch (e) {
        if (e.code !== "rate_limit" || attempt >= MAX_RETRIES) throw e;
        const wait = (e.retryAfter ?? 60) + 1;
        pacer.saturate();
        for (let left = wait; left > 0; left -= 1) {
          setPause({ seconds: left, reason: "429" });
          await sleep(1000, signal);
        }
        pacer.events = [];
        setPause(null);
      }
    }
  }

  /** Lee la playlist elegida del origen, completa y en orden. */
  async function readSource(pacer, signal, chosen) {
    const out = [];
    let next = "";
    do {
      const page = await guarded(
        pacer,
        signal,
        `/api/playlists/${encodeURIComponent(chosen.id)}/tracks${next ? `?next=${encodeURIComponent(next)}` : ""}`,
        undefined,
        2,
      );
      out.push(...page.tracks);
      next = page.nextParam ?? "";
    } while (next);
    return out;
  }

  async function exportCsv() {
    if (!chosen) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setMessage(null);
    setPhase("Leyendo la playlist para exportar");
    setProgress({ done: 0, total: chosen.totalItems ?? 0, pkg: 0, pkgs: 0 });
    try {
      const list = await readSource(new Pacer(240), controller.signal, chosen);
      if (!list.length) throw new ApiError("not_found", 404);
      const url = URL.createObjectURL(new Blob([tracksToCsv(list)], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(chosen.name || "playlist").replace(/[^\p{L}\p{N} _.-]+/gu, "_").slice(0, 80)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      if (e.name !== "AbortError") setMessage(e.message);
    } finally {
      setRunning(false);
      setPhase("");
    }
  }

  async function transfer() {
    const fromFile = mode !== "service";
    const chosen = fromFile ? { name: name || "Playlist importada", totalItems: imported?.tracks.length } : playlists.find((p) => p.id === playlistId);
    if (!chosen || (fromFile && !imported)) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    const pacer = new Pacer(240); // 80 % de las 300 llamadas/min
    setRunning(true);
    setResult(null);
    setMessage(null);
    const placed = []; // [{ index, id }] en el orden exacto en que quedan en la playlist nueva
    const missing = [];
    const tracks = [];
    try {
      // 1) Leer la playlist original completa y en orden (o tomar la lista importada).
      if (fromFile) tracks.push(...imported.tracks);
      else {
        setPhase("Leyendo la playlist original");
        setProgress({ done: 0, total: chosen.totalItems ?? 0, pkg: 0, pkgs: 0 });
        tracks.push(...(await readSource(pacer, signal, chosen)));
      }
      if (tracks.length === 0) throw new ApiError("not_found", 404);

      // 2) Crear la playlist destino.
      setPhase("Creando la playlist nueva");
      const created = await guarded(
        pacer,
        signal,
        "/api/transfer/playlist",
        { method: "POST", body: { name: name.trim() || chosen.name } },
        2,
      );

      // 3) Paquetes: se BUSCAN en paralelo (no importa el orden), pero se ESCRIBEN uno a uno según su posición.
      const packages = [];
      for (let i = 0; i < tracks.length; i += PACKAGE) packages.push({ start: i, items: tracks.slice(i, i + PACKAGE) });
      setProgress({ done: 0, total: tracks.length, pkg: 0, pkgs: packages.length });
      setPhase("Buscando y copiando por paquetes");

      const searches = new Array(packages.length);
      let started = 0;
      let inflight = 0;
      const launch = () => {
        while (inflight < SEARCH_AHEAD && started < packages.length) {
          const idx = started;
          started += 1;
          inflight += 1;
          searches[idx] = guarded(
            pacer,
            signal,
            "/api/transfer/search",
            { method: "POST", body: { tracks: packages[idx].items } },
            PACKAGE * 2,
          ).finally(() => {
            inflight -= 1;
            launch();
          });
          searches[idx].catch(() => {}); // el error se maneja al esperar el paquete en orden
        }
      };
      launch();

      let copied = 0;
      for (let p = 0; p < packages.length; p += 1) {
        const { ids } = await searches[p]; // espera SU paquete: nunca se escribe uno posterior antes
        const found = [];
        ids.forEach((id, k) => {
          const index = packages[p].start + k;
          if (id) found.push({ index, id });
          else {
            const t = tracks[index];
            missing.push(`#${index + 1} ${t.artists[0] ? `${t.artists[0]} — ` : ""}${t.name}`);
          }
        });
        for (let k = 0; k < found.length; k += APPEND) {
          const part = found.slice(k, k + APPEND);
          await guarded(
            pacer,
            signal,
            "/api/transfer/append",
            { method: "POST", body: { playlistId: created.id, ids: part.map((f) => f.id) } },
            1,
          );
          placed.push(...part);
        }
        copied += packages[p].items.length;
        setProgress({ done: copied, total: tracks.length, pkg: p + 1, pkgs: packages.length });
      }

      // 4) Verificar que la copia quedó en el mismo orden.
      setPhase("Verificando el orden");
      let order;
      try {
        const destIds = [];
        let n = "";
        do {
          const page = await guarded(
            pacer,
            signal,
            `/api/playlists/${encodeURIComponent(created.id)}/tracks?role=dest${n ? `&next=${encodeURIComponent(n)}` : ""}`,
            undefined,
            2,
          );
          destIds.push(...page.tracks.map((t) => t.id));
          n = page.nextParam ?? "";
        } while (n);
        const expected = placed.map((f) => f.id);
        const diff = expected.reduce((acc, id, i) => acc + (destIds[i] === id ? 0 : 1), 0);
        order = { ok: diff === 0 && destIds.length === expected.length, diff };
      } catch (e) {
        if (e.name === "AbortError") throw e;
        order = { unknown: true };
      }
      setResult({ added: placed.length, missing, order, total: tracks.length });
    } catch (e) {
      if (e.name === "AbortError") {
        setMessage("Transferencia cancelada. Lo ya copiado queda en la playlist nueva, en orden.");
      } else {
        if (e.code === "reauth") setDestOk(false);
        setMessage(e.message);
      }
      controller.abort(); // corta las búsquedas que sigan en vuelo
      if (placed.length) setResult({ added: placed.length, missing, partial: true, total: tracks.length });
    } finally {
      setRunning(false);
      setPause(null);
      setPhase("");
    }
  }

  const chosen = playlists.find((p) => p.id === playlistId);
  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? playlists.filter((p) => p.name.toLowerCase().includes(q)) : playlists;
  }, [playlists, filter]);
  const percent = progress.total ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;
  const cap = dest ? SERVICES[dest].cap : undefined;
  const fromFile = mode !== "service";
  const total = fromFile ? (imported?.tracks.length ?? 0) : (chosen?.totalItems ?? 0);
  const overCap = (fromFile ? imported : chosen) && cap && total > cap;
  const ready = fromFile ? Boolean(imported) : Boolean(playlistId);

  if (services === null) {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>No se pudo leer la cuenta de MusicAPI</AlertTitle>
        <AlertDescription>Revisa MUSICAPI_SLUG y que la cuenta tenga servicios activos en Integrations.</AlertDescription>
      </Alert>
    );
  }
  if (list.length < 2) {
    return (
      <Alert>
        <CircleAlert />
        <AlertTitle>Activa al menos dos servicios</AlertTitle>
        <AlertDescription>
          Tu cuenta de MusicAPI tiene {list.length} servicio(s) activo(s). Actívalos en Integrations del panel.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-6">
        <motion.header initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="space-y-2">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Conversor de playlists</h1>
          <p className="max-w-lg text-sm text-muted-foreground">
            Copia una playlist entre {list.length} servicios con el mismo orden. Autorización OAuth, por paquetes para no
            pasar el límite de la API.
          </p>
        </motion.header>

        <Marquee pauseOnHover className="[--duration:35s] [--gap:1.25rem] p-0">
          {list.map((id) => (
            <span key={id} className="flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground">
              <ServiceIcon id={id} className="size-4" />
              {SERVICES[id].label}
            </span>
          ))}
        </Marquee>

        <StepCard step={1} title="Origen" hint="De dónde salen las canciones" delay={0.04}>
          <ConnectPanel
            role="source"
            services={list}
            service={source}
            setService={setSource}
            connected={sourceOk}
            connecting={connecting === "source"}
            other={dest}
            onConnect={connect}
            onDisconnect={() => disconnect("source")}
          />
        </StepCard>

        <StepCard step={2} title="Destino" hint="Dónde se creará la nueva playlist" delay={0.1}>
          <ConnectPanel
            role="dest"
            services={list}
            service={dest}
            setService={setDest}
            connected={destOk}
            connecting={connecting === "dest"}
            other={source}
            onConnect={connect}
            onDisconnect={() => disconnect("dest")}
          />
        </StepCard>

        <StepCard step={3} title="Playlist" hint="Elige qué transferir" delay={0.16} beam={running}>
          {mode === "service" && source && dest && <FlowVisual source={source} dest={dest} running={running} />}

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm" role="tablist">
            {[
              ["service", "De mi cuenta"],
              ["link", "Enlace, CSV o fotos"],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={mode === k}
                disabled={running}
                onClick={() => {
                  setMode(k);
                  setResult(null);
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 font-medium transition-colors",
                  mode === k ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {mode !== "service" ? (
            imported ? (
              <div className="flex items-center gap-3 rounded-xl border p-3 text-sm">
                <Check className="size-4 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{imported.tracks.length} canciones listas</span>
                  <span className="block text-xs text-muted-foreground">En el orden de la lista importada.</span>
                </span>
                <Button variant="ghost" size="sm" disabled={running} onClick={() => setImported(null)}>
                  Cambiar
                </Button>
              </div>
            ) : (
              <ImportPanel
                api={api}
                disabled={running}
                onError={setMessage}
                onReady={(tracks, n) => {
                  setImported({ tracks });
                  setName((cur) => cur || n || "Playlist importada");
                  setResult(null);
                  setMessage(null);
                }}
              />
            )
          ) : !sourceOk ? (
            <p className="text-sm text-muted-foreground">Conecta el origen para ver tus playlists.</p>
          ) : loadingLists ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Buscar playlist…"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  aria-label="Buscar playlist"
                />
              </div>
              <ScrollArea className="h-64 rounded-xl border">
                <ul className="space-y-1 p-2">
                  {visible.map((p, i) => (
                    <motion.li
                      key={p.id}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: Math.min(i, 12) * 0.025 }}
                    >
                      <button
                        type="button"
                        disabled={running}
                        onClick={() => {
                          setPlaylistId(p.id);
                          setName(p.name);
                          setResult(null);
                        }}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm transition-colors hover:bg-muted",
                          playlistId === p.id && "bg-muted ring-1 ring-foreground/30",
                        )}
                      >
                        {typeof p.imageUrl === "string" && p.imageUrl.startsWith("https://") ? (
                          <Image
                            src={encodeURI(p.imageUrl)}
                            alt=""
                            width={40}
                            height={40}
                            unoptimized
                            referrerPolicy="no-referrer"
                            className="size-10 rounded-md object-cover grayscale"
                          />
                        ) : (
                          <span className="grid size-10 place-items-center rounded-md bg-muted">
                            <ServiceIcon id={source} className="size-5" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                        {p.totalItems != null && (
                          <span className="text-xs text-muted-foreground tabular-nums">{p.totalItems} canciones</span>
                        )}
                        {playlistId === p.id && <Check className="size-4" />}
                      </button>
                    </motion.li>
                  ))}
                  {visible.length === 0 && (
                    <li className="p-4 text-center text-sm text-muted-foreground">Sin resultados.</li>
                  )}
                </ul>
              </ScrollArea>
            </>
          )}

          <AnimatePresence>
            {(fromFile ? imported : chosen) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-3 overflow-hidden"
              >
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nombre en el destino"
                  aria-label="Nombre de la nueva playlist"
                  disabled={running}
                />
                {overCap && (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <AlertTriangle className="size-4 shrink-0" />
                    {SERVICES[dest].label} admite máximo {cap} pistas por playlist; el resto no se añadirá.
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <Separator />

          <div className="flex gap-2">
            <Button
              size="lg"
              className="h-11 flex-1 gap-2"
              disabled={(!fromFile && !sourceOk) || !destOk || !ready || running}
              onClick={transfer}
            >
              {running ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
              {running ? "Transfiriendo…" : dest ? `Transferir a ${SERVICES[dest].label}` : "Transferir"}
            </Button>
            {!fromFile && sourceOk && chosen && !running && (
              <Button variant="outline" size="lg" className="h-11 gap-2" onClick={exportCsv}>
                <Download className="size-4" /> CSV
              </Button>
            )}
            {running && (
              <Button variant="outline" size="lg" className="h-11" onClick={() => abortRef.current?.abort()}>
                <X className="size-4" /> Cancelar
              </Button>
            )}
          </div>

          <AnimatePresence>
            {running && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-2">
                <Progress value={percent} className="[&_[data-slot=progress-track]]:h-2" />
                <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                  <span>{phase}</span>
                  <span>
                    <AnimatedNumber value={progress.done} />/{progress.total || "?"} · paquete {progress.pkg}/
                    {progress.pkgs || "?"} · {percent}%
                  </span>
                </div>
                <AnimatePresence>
                  {pause && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      <Alert>
                        <Timer />
                        <AlertTitle>{pause.reason === "429" ? "Límite de MusicAPI alcanzado" : "Pausa de seguridad"}</AlertTitle>
                        <AlertDescription>
                          {pause.reason === "429"
                            ? `Reanudando en ${pause.seconds}s.`
                            : `Respetando 300 llamadas/min. Siguiente paquete en ${pause.seconds}s.`}
                        </AlertDescription>
                      </Alert>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </StepCard>

        <AnimatePresence>
          {message && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <Alert variant="destructive">
                <CircleAlert />
                <AlertTitle>Algo salió mal</AlertTitle>
                <AlertDescription>{message}</AlertDescription>
              </Alert>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {result && (
            <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 260, damping: 14 }}
                      className="grid size-10 place-items-center rounded-full bg-foreground text-background"
                    >
                      {result.partial ? <AlertTriangle className="size-5" /> : <Check className="size-5" strokeWidth={3} />}
                    </motion.span>
                    <div>
                      <CardTitle>{result.partial ? "Transferencia parcial" : "Listo"}</CardTitle>
                      <CardDescription>
                        {result.added} de {result.total} canciones copiadas · {result.missing.length} sin coincidencia
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {result.order && (
                    <p className="flex items-center gap-2 text-sm">
                      <ListOrdered className="size-4 shrink-0" />
                      {result.order.unknown
                        ? "No se pudo verificar el orden en el servicio."
                        : result.order.ok
                          ? "Orden verificado: la copia está en el mismo orden que la original."
                          : `El servicio devolvió ${result.order.diff} posiciones distintas de las esperadas. Revisa la playlist.`}
                    </p>
                  )}
                  {result.missing.length > 0 && (
                    <ScrollArea className="h-40 rounded-md border">
                      <ul className="space-y-1 p-3 text-sm text-muted-foreground">
                        {result.missing.map((m, i) => (
                          <li key={`${m}-${i}`}>{m}</li>
                        ))}
                      </ul>
                    </ScrollArea>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        <p className="text-center text-xs text-muted-foreground">
          <ShieldCheck className="mr-1 inline size-3.5" />
          Cookies cifradas; los tokens nunca llegan al navegador.
        </p>
      </div>
    </TooltipProvider>
  );
}

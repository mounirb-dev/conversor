"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, animate, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  LogOut,
  Search,
  ShieldCheck,
  Timer,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ServiceIcon } from "@/components/service-icon";
import { Pacer, sleep } from "@/lib/pacer";
import { SERVICES } from "@/lib/services";
import { cn } from "@/lib/utils";

const PACKAGE = 15; // pistas por paquete (debe coincidir con el servidor)
const MAX_RETRIES = 4;

const MESSAGES = {
  rate_limit: "Límite de llamadas alcanzado. Esperando para continuar.",
  reauth: "La sesión del servicio expiró. Vuelve a conectarlo.",
  sandbox: "El plan sandbox de MusicAPI solo admite 5 cuentas conectadas. Desconecta alguna o pasa a producción.",
  forbidden: "El servicio rechazó la operación. Revisa que la cuenta tenga permisos y un plan válido.",
  unsupported: "Este servicio no admite esa operación.",
  not_found: "No se encontró el elemento (¿playlist eliminada?).",
  not_connected: "Conecta el servicio primero.",
  upstream: "El servicio musical falló. Inténtalo de nuevo en un momento.",
  internal: "Error inesperado. Inténtalo de nuevo.",
  bad_request: "Solicitud inválida.",
  // Razones de la autorización OAuth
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

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(path, {
    method,
    headers: method === "GET" ? undefined : { "Content-Type": "application/json", "X-Requested-With": "conversor" },
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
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
      duration: 0.5,
      onUpdate: (v) => ref.current && (ref.current.textContent = Math.round(v).toString()),
    });
    prev.current = value;
    return () => controls.stop();
  }, [value]);
  return <span ref={ref}>0</span>;
}

function ServiceTile({ id, selected, locked, disabled, onSelect }) {
  const s = SERVICES[id];
  return (
    <motion.button
      type="button"
      layout
      whileHover={disabled || locked ? undefined : { y: -3, scale: 1.04 }}
      whileTap={disabled || locked ? undefined : { scale: 0.96 }}
      disabled={disabled || locked}
      onClick={() => onSelect(id)}
      title={s.partner ? `${s.label} · requiere acuerdo de partner con el servicio` : s.label}
      aria-pressed={selected}
      className={cn(
        "relative flex flex-col items-center gap-2 rounded-2xl border bg-card/60 px-2 py-3 text-xs font-medium backdrop-blur transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-35",
        selected ? "border-transparent" : "border-border hover:border-white/25",
      )}
      style={selected ? { boxShadow: `0 0 0 2px ${s.color}, 0 8px 30px -6px ${s.color}88` } : undefined}
    >
      <span
        className="grid size-10 place-items-center rounded-xl"
        style={{ background: `${s.color}22` }}
      >
        <ServiceIcon id={id} className="size-6" />
      </span>
      <span className="truncate">{s.label}</span>
      {s.partner && (
        <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-amber-400" aria-hidden />
      )}
      {selected && (
        <motion.span
          layoutId={undefined}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="absolute -top-1.5 -left-1.5 grid size-4 place-items-center rounded-full text-black"
          style={{ background: s.color }}
        >
          <Check className="size-3" strokeWidth={3} />
        </motion.span>
      )}
    </motion.button>
  );
}

function StepCard({ step, title, hint, accent, children, delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, type: "spring", stiffness: 140, damping: 18 }}
    >
      <Card className="overflow-hidden">
        <div className="h-1 w-full" style={{ background: accent }} />
        <CardHeader>
          <div className="flex items-center gap-3">
            <span
              className="grid size-7 place-items-center rounded-full text-xs font-bold text-black"
              style={{ background: accent }}
            >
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

function ConnectPanel({ role, service, setService, connected, connecting, other, onConnect, onDisconnect }) {
  return (
    <>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {Object.keys(SERVICES).map((id) => (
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
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex flex-wrap items-center gap-3"
          >
            {connected ? (
              <>
                <Badge className="gap-1.5 bg-emerald-500/15 text-emerald-300">
                  <ShieldCheck className="size-3.5" /> {SERVICES[service].label} conectado
                </Badge>
                <Button variant="ghost" size="sm" className="ml-auto" onClick={onDisconnect}>
                  <LogOut className="size-4" /> Desconectar y borrar tokens
                </Button>
              </>
            ) : (
              <>
                <Button
                  disabled={connecting}
                  onClick={() => onConnect(role, service)}
                  className="gap-2 text-black"
                  style={{ background: SERVICES[service].color }}
                >
                  {connecting ? <Loader2 className="size-4 animate-spin" /> : <ServiceIcon id={service} className="size-4" color="#000" />}
                  {connecting ? "Esperando autorización…" : `Conectar con ${SERVICES[service].label}`}
                </Button>
                {SERVICES[service].partner && (
                  <span className="text-xs text-amber-300/90">Requiere acuerdo de partner con el servicio.</span>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function FlowVisual({ source, dest, running }) {
  const from = SERVICES[source]?.color ?? "#8b5cf6";
  const to = SERVICES[dest]?.color ?? "#22d3ee";
  return (
    <div className="flex items-center justify-center gap-4 py-2" style={{ "--from": from }}>
      {[source, dest].map((id, i) => (
        <div key={i} className="contents">
          <div className="relative">
            {running && (
              <span
                className="absolute inset-0 rounded-2xl"
                style={{ background: SERVICES[id].color, animation: "pulse-ring 1.6s ease-out infinite", animationDelay: `${i * 0.4}s` }}
              />
            )}
            <div className="relative grid size-14 place-items-center rounded-2xl border bg-card" style={{ borderColor: `${SERVICES[id].color}66` }}>
              <ServiceIcon id={id} className="size-8" />
            </div>
          </div>
          {i === 0 && (
            <div className="relative h-1 w-24 overflow-hidden rounded-full bg-white/10 sm:w-40">
              <div className={cn("absolute inset-0", running ? "flow-line" : "opacity-40")} style={running ? undefined : { background: `linear-gradient(90deg, ${from}, ${to})` }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Burst({ colors }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 18 }).map((_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        return (
          <motion.span
            key={i}
            className="absolute top-8 left-1/2 size-2 rounded-full"
            style={{ background: colors[i % colors.length] }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(angle) * 140, y: Math.sin(angle) * 90, opacity: 0, scale: 0.4 }}
            transition={{ duration: 1.1, ease: "easeOut" }}
          />
        );
      })}
    </div>
  );
}

export function Converter({ initialSource, initialDest, authStatus }) {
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

  const [running, setRunning] = useState(false);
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

  // Carga inicial si la sesión del origen ya existía (el estado "cargando" nace activo).
  useEffect(() => {
    if (!initialSource) return;
    const t = setTimeout(loadPlaylists, 0);
    return () => clearTimeout(t);
  }, [initialSource, loadPlaylists]);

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

  /** Llama a la API reintentando si el servidor devuelve 429 (respeta Retry-After). */
  async function guarded(pacer, signal, path, opts, cost) {
    for (let attempt = 0; ; attempt += 1) {
      const ev = await pacer.reserve(cost, (s) => setPause({ seconds: s, reason: "pacer" }), signal);
      setPause(null);
      try {
        const data = await api(path, opts);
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

  async function transfer() {
    const chosen = playlists.find((p) => p.id === playlistId);
    if (!chosen) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    const pacer = new Pacer(240); // 80 % de las 300 llamadas/min
    setRunning(true);
    setResult(null);
    setMessage(null);
    const total = chosen.totalItems ?? 0;
    setProgress({ done: 0, total, pkg: 0, pkgs: Math.ceil(total / PACKAGE) });
    const missing = [];
    let added = 0;
    let seen = 0;
    let pkg = 0;
    try {
      const created = await guarded(pacer, signal, "/api/transfer/playlist", {
        method: "POST",
        body: { name: name.trim() || chosen.name },
      }, 2);
      let next = "";
      do {
        const page = await guarded(
          pacer,
          signal,
          `/api/playlists/${encodeURIComponent(chosen.id)}/tracks${next ? `?next=${encodeURIComponent(next)}` : ""}`,
          undefined,
          2,
        );
        for (let i = 0; i < page.tracks.length; i += PACKAGE) {
          const tracks = page.tracks.slice(i, i + PACKAGE);
          pkg += 1;
          const r = await guarded(pacer, signal, "/api/transfer/chunk", {
            method: "POST",
            body: { playlistId: created.id, tracks },
          }, PACKAGE * 2 + 2);
          added += r.added;
          missing.push(...r.missing);
          seen += tracks.length;
          setProgress((p) => ({ done: seen, total: Math.max(p.total, seen), pkg, pkgs: Math.max(p.pkgs, pkg) }));
        }
        next = page.nextParam ?? "";
      } while (next);
      setResult({ added, missing });
    } catch (e) {
      if (e.name === "AbortError") {
        setMessage("Transferencia cancelada.");
      } else {
        if (e.code === "reauth") setDestOk(false);
        setMessage(e.message);
      }
      if (added || missing.length) setResult({ added, missing, partial: true });
    } finally {
      setRunning(false);
      setPause(null);
    }
  }

  const chosen = playlists.find((p) => p.id === playlistId);
  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? playlists.filter((p) => p.name.toLowerCase().includes(q)) : playlists;
  }, [playlists, filter]);
  const percent = progress.total ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;
  const cap = dest ? SERVICES[dest].cap : undefined;
  const overCap = chosen && cap && (chosen.totalItems ?? 0) > cap;
  const from = SERVICES[source]?.color ?? "#8b5cf6";
  const to = SERVICES[dest]?.color ?? "#22d3ee";

  return (
    <div className="space-y-6">
      <motion.header initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="space-y-3 text-center">
        <h1 className="bg-gradient-to-r from-violet-300 via-cyan-200 to-rose-300 bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl">
          Conversor de playlists
        </h1>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          Mueve tus playlists entre 12 servicios. Conexión OAuth segura, por paquetes para no pasar el límite.
        </p>
      </motion.header>

      <StepCard step={1} title="Origen" hint="De dónde salen las canciones" accent={from} delay={0.05}>
        <ConnectPanel
          role="source"
          service={source}
          setService={setSource}
          connected={sourceOk}
          connecting={connecting === "source"}
          other={dest}
          onConnect={connect}
          onDisconnect={() => disconnect("source")}
        />
      </StepCard>

      <StepCard step={2} title="Destino" hint="Dónde se creará la nueva playlist" accent={to} delay={0.12}>
        <ConnectPanel
          role="dest"
          service={dest}
          setService={setDest}
          connected={destOk}
          connecting={connecting === "dest"}
          other={source}
          onConnect={connect}
          onDisconnect={() => disconnect("dest")}
        />
      </StepCard>

      <StepCard step={3} title="Playlist" hint="Elige qué transferir" accent={`linear-gradient(90deg, ${from}, ${to})`} delay={0.19}>
        {source && dest && <FlowVisual source={source} dest={dest} running={running} />}

        {!sourceOk ? (
          <p className="text-sm text-muted-foreground">Conecta el origen para ver tus playlists.</p>
        ) : loadingLists ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Cargando playlists…
          </p>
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
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(i, 12) * 0.03 }}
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
                        "flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm transition-colors hover:bg-white/5",
                        playlistId === p.id && "bg-white/10 ring-1 ring-white/20",
                      )}
                    >
                      {typeof p.imageUrl === "string" && p.imageUrl.startsWith("https://") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={encodeURI(p.imageUrl)} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-10 rounded-md object-cover" />
                      ) : (
                        <span className="grid size-10 place-items-center rounded-md" style={{ background: `${from}22` }}>
                          <ServiceIcon id={source} className="size-5" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                      {p.totalItems != null && (
                        <span className="text-xs text-muted-foreground tabular-nums">{p.totalItems} canciones</span>
                      )}
                      {playlistId === p.id && <Check className="size-4" style={{ color: from }} />}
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
          {chosen && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="space-y-3 overflow-hidden">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre en el destino"
                aria-label="Nombre de la nueva playlist"
                disabled={running}
              />
              {overCap && (
                <p className="flex items-center gap-2 text-xs text-amber-300">
                  <AlertTriangle className="size-4 shrink-0" />
                  {SERVICES[dest].label} admite máximo {cap} pistas por playlist; el resto no se añadirá.
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex gap-2">
          <Button
            className="h-11 flex-1 gap-2 text-black"
            style={{ background: `linear-gradient(90deg, ${from}, ${to})` }}
            disabled={!sourceOk || !destOk || !playlistId || running}
            onClick={transfer}
          >
            {running ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
            {running ? "Transfiriendo…" : dest ? `Transferir a ${SERVICES[dest].label}` : "Transferir"}
          </Button>
          {running && (
            <Button variant="outline" className="h-11" onClick={() => abortRef.current?.abort()}>
              <X className="size-4" /> Cancelar
            </Button>
          )}
        </div>

        <AnimatePresence>
          {running && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-2">
              <Progress
                value={percent}
                className="[&_[data-slot=progress-track]]:h-2.5 [&_[data-slot=progress-indicator]]:bg-[linear-gradient(90deg,var(--from),var(--to))]"
                style={{ "--from": from, "--to": to }}
              />
              <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                <span>
                  <AnimatedNumber value={progress.done} />/{progress.total || "?"} canciones
                </span>
                <span>
                  Paquete {progress.pkg}/{progress.pkgs || "?"} · {percent}%
                </span>
              </div>
              <AnimatePresence>
                {pause && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200"
                  >
                    <Timer className="size-4 shrink-0 animate-pulse" />
                    {pause.reason === "429"
                      ? `Límite de MusicAPI alcanzado. Reanudando en ${pause.seconds}s…`
                      : `Pausa para respetar el límite de 300 llamadas/min. Siguiente paquete en ${pause.seconds}s…`}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </StepCard>

      <AnimatePresence>
        {message && (
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {message}
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="relative">
            {!result.partial && <Burst colors={[from, to, "#f43f5e", "#facc15"]} />}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 14 }}
                    className="grid size-10 place-items-center rounded-full bg-emerald-400 text-black"
                  >
                    {result.partial ? <AlertTriangle className="size-5" /> : <Check className="size-5" strokeWidth={3} />}
                  </motion.span>
                  <div>
                    <CardTitle>{result.partial ? "Transferencia parcial" : "¡Listo!"}</CardTitle>
                    <CardDescription>
                      {result.added} canciones añadidas · {result.missing.length} sin coincidencia
                    </CardDescription>
                  </div>
                </div>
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
          </motion.div>
        )}
      </AnimatePresence>

      <p className="text-center text-xs text-muted-foreground">
        <ShieldCheck className="mr-1 inline size-3.5" />
        Cookies cifradas, sin guardar contraseñas ni tokens en el navegador.
      </p>
    </div>
  );
}

// Regulador de paquetes en el cliente. MusicAPI permite 300 llamadas/min por cuenta (ventana fija de 60 s).
// Se apunta al 80 % para dejar margen. Cada paquete reserva su peor caso y luego se ajusta al consumo real.
const WINDOW = 60_000;

export class Pacer {
  constructor(limit = 240) {
    this.limit = limit;
    this.events = [];
  }

  #prune(now) {
    this.events = this.events.filter((e) => now - e.t < WINDOW);
  }

  used(now = Date.now()) {
    this.#prune(now);
    return this.events.reduce((s, e) => s + e.n, 0);
  }

  /** Espera hasta que quepan `n` llamadas en la ventana. `onWait(segundos)` se llama cada segundo. */
  async reserve(n, onWait, signal) {
    for (;;) {
      const now = Date.now();
      if (this.used(now) + n <= this.limit) {
        const ev = { t: now, n };
        this.events.push(ev);
        return ev;
      }
      const wait = Math.max(500, this.events[0].t + WINDOW - now + 250);
      for (let left = wait; left > 0; left -= 250) {
        onWait?.(Math.ceil(left / 1000));
        await sleep(Math.min(250, left), signal);
      }
    }
  }

  settle(ev, actual) {
    ev.n = actual;
  }

  /** Tras un 429 la ventana del servidor está llena: se bloquea hasta que pase. */
  saturate() {
    this.events.push({ t: Date.now(), n: this.limit });
  }
}

export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(id);
        reject(new DOMException("Cancelado", "AbortError"));
      },
      { once: true },
    );
  });
}

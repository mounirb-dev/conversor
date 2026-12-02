import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Parches para que Next 16.5.0 renderice en Cloudflare Workers (OpenNext). Son idempotentes: se aplican en postinstall y antes de cada build.
//  1) getMiddlewareConfig hace require() dinámico de functions-config-manifest.json y solo tolera ENOENT. En el bundle de Workers
//     ese require lanza "Dynamic require ... is not supported" y cada petición da 500. Se trata como "no existe el manifiesto".
//  2) El runtime de Turbopack devuelve undefined (no una promesa) al cargar un chunk que no es JS (el CSS). React llama .then sobre
//     eso y falla con "a3.then is not a function". Se envuelve el resultado en Promise.resolve().
const patches = [
  {
    files: ["node_modules/next/dist/server/next-server.js", "node_modules/next/dist/esm/server/next-server.js"],
    from: "err.code !== 'ENOENT' && err.code !== 'MODULE_NOT_FOUND') {",
    to: "err.code !== 'ENOENT' && err.code !== 'MODULE_NOT_FOUND' && !/Dynamic require/.test(String(err.message))) {",
  },
  {
    files: [
      "node_modules/next/dist/server/app-render/install-global-module-loading-handlers.js",
      "node_modules/next/dist/esm/server/app-render/install-global-module-loading-handlers.js",
    ],
    from: "return loadingChunk;",
    to: "return Promise.resolve(loadingChunk);",
  },
];

let applied = 0;
for (const { files, from, to } of patches) {
  for (const file of files) {
    if (!existsSync(file)) continue;
    const src = readFileSync(file, "utf8");
    if (src.includes(to)) continue; // ya aplicado
    if (!src.includes(from)) {
      console.warn(`patch-next: patrón no encontrado en ${file} (¿otra versión de Next?)`);
      continue;
    }
    writeFileSync(file, src.replace(from, to));
    applied += 1;
    console.log(`patch-next: aplicado en ${file}`);
  }
}
// El runtime compilado de app-page lleva su propia copia (minificada) del handler: se parchea por regex.
import { readdirSync } from "node:fs";
const RUNTIME_DIR = "node_modules/next/dist/compiled/next-server";
const CHUNK_LOAD = /(\{let t=r\.loadChunk\(\.\.\.e\);return n\(\)&&\(0,\w+\.trackPendingChunkLoad\)\(t\),)t\}/;
if (existsSync(RUNTIME_DIR)) {
  for (const name of readdirSync(RUNTIME_DIR).filter((n) => /^app-page.*\.runtime\.prod\.js$/.test(n))) {
    const file = `${RUNTIME_DIR}/${name}`;
    const src = readFileSync(file, "utf8");
    if (!CHUNK_LOAD.test(src)) continue; // ya aplicado o patrón distinto
    writeFileSync(file, src.replace(CHUNK_LOAD, "$1Promise.resolve(t)}"));
    applied += 1;
    console.log(`patch-next: aplicado en ${file}`);
  }
}

if (!applied) console.log("patch-next: nada que hacer");

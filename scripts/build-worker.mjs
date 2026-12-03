// Build de producción para Cloudflare Workers (OpenNext).
//   bun run build:worker            -> solo compila
//   bun run deploy                  -> compila y despliega con wrangler
//
// Por qué webpack y no Turbopack: con el build de Turbopack el bundle de OpenNext falla en runtime con
// "Module N was instantiated ... the module factory is not available" (los chunks no se resuelven).
// Con webpack, todas las rutas responden bien. OpenNext necesita el modo standalone (NEXT_PRIVATE_STANDALONE).
import { spawnSync } from "node:child_process";

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: true, env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run("node", ["scripts/patch-next.mjs"]);
run("node", ["scripts/copy-ocr.mjs"]);
run("bunx", ["next", "build", "--webpack"], { NEXT_PRIVATE_STANDALONE: "true" });
run("bunx", ["opennextjs-cloudflare", "build", "--skipNextBuild"]);
if (process.argv.includes("--deploy")) run("bunx", ["opennextjs-cloudflare", "deploy"]);
if (process.argv.includes("--preview")) run("bunx", ["opennextjs-cloudflare", "preview"]);

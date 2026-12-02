// Sube las variables de .dev.vars como secretos del Worker (wrangler secret bulk). Requiere `wrangler login`.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

if (!existsSync(".dev.vars")) {
  console.error("No existe .dev.vars. Ejecuta primero: bun run setup");
  process.exit(1);
}
const r = spawnSync("bunx", ["wrangler", "secret", "bulk", ".dev.vars"], { stdio: "inherit", shell: true });
process.exit(r.status ?? 1);

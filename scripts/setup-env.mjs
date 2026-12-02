// Genera y autorrellena .env.local (Next) y .dev.vars (wrangler dev).
//   bun run setup                      -> pregunta lo que falte
//   bun run setup --no-prompt          -> solo genera SESSION_SECRET y deja el resto como esté
//   bun run setup --id=... --secret=... --slug=...
// Variables ya definidas en el entorno (MUSICAPI_CLIENT_ID, etc.) también se aceptan.
// Las claves de MusicAPI las pones tú: salen de https://app.musicapi.com/admin (API & webhooks).
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";

const KEYS = ["MUSICAPI_CLIENT_ID", "MUSICAPI_CLIENT_SECRET", "MUSICAPI_SLUG", "SESSION_SECRET"];
const PLACEHOLDERS = new Set(["", "demo", "changeme", "your-id", "your-secret"]);

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith("--"))
    .map((a) => {
      const [k, ...v] = a.slice(2).split("=");
      return [k, v.length ? v.join("=") : true];
    }),
);

function readEnvFile(path) {
  if (!existsSync(path)) return {};
  return Object.fromEntries(
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith("#") && l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
  );
}

// --from-file=ruta.json ({ "id": "...", "secret": "..." }): se lee y se borra, para no pasar secretos por argumentos.
// Solo se aceptan archivos .json con nombre simple dentro del directorio del proyecto (nada de rutas con carpetas ni "..").
if (typeof args["from-file"] === "string") {
  const name = basename(args["from-file"]);
  if (name !== args["from-file"] || !/^[\w.-]+\.json$/.test(name)) {
    console.error("--from-file debe ser un nombre de archivo .json en la raíz del proyecto (por ejemplo .keys.tmp.json).");
    process.exit(1);
  }
  const file = join(process.cwd(), name);
  if (existsSync(file)) {
    const creds = JSON.parse(readFileSync(file, "utf8"));
    args.id ??= creds.id;
    args.secret ??= creds.secret;
    unlinkSync(file);
    console.log("• Credenciales leídas del archivo temporal (borrado).");
  }
}

const current = readEnvFile(".env.local");
const values = {
  MUSICAPI_CLIENT_ID: args.id ?? process.env.MUSICAPI_CLIENT_ID ?? current.MUSICAPI_CLIENT_ID ?? "",
  MUSICAPI_CLIENT_SECRET: args.secret ?? process.env.MUSICAPI_CLIENT_SECRET ?? current.MUSICAPI_CLIENT_SECRET ?? "",
  MUSICAPI_SLUG: args.slug ?? process.env.MUSICAPI_SLUG ?? current.MUSICAPI_SLUG ?? "",
  SESSION_SECRET: process.env.SESSION_SECRET ?? current.SESSION_SECRET ?? "",
};
for (const k of KEYS) if (PLACEHOLDERS.has(values[k])) values[k] = "";

// Secreto de sesión: se genera solo (32 bytes aleatorios) si falta o es corto.
if (values.SESSION_SECRET.length < 32) {
  values.SESSION_SECRET = randomBytes(32).toString("hex");
  console.log("• SESSION_SECRET generado.");
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => rl.output.write(s.startsWith(question) ? s : "*".repeat(s.length > 1 ? 0 : 0));
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

if (!args["no-prompt"] && process.stdin.isTTY) {
  if (!values.MUSICAPI_CLIENT_ID) values.MUSICAPI_CLIENT_ID = await ask("MusicAPI Client ID: ");
  if (!values.MUSICAPI_CLIENT_SECRET)
    values.MUSICAPI_CLIENT_SECRET = await ask("MusicAPI Client Secret (no se muestra): ", { hidden: true });
  if (!values.MUSICAPI_SLUG) values.MUSICAPI_SLUG = await ask("Slug de tu cuenta (app.musicapi.com/<slug>): ");
}

const body =
  [
    "# Generado por `bun run setup`. No lo subas a git (ya está en .gitignore).",
    ...KEYS.map((k) => `${k}=${values[k]}`),
  ].join("\n") + "\n";
writeFileSync(".env.local", body);
writeFileSync(".dev.vars", body);
console.log("• Escritos .env.local (next dev) y .dev.vars (wrangler dev).");

// Comprobaciones contra MusicAPI (solo lectura).
if (values.MUSICAPI_SLUG) {
  try {
    const res = await fetch(`https://api.musicapi.com/app/users/${encodeURIComponent(values.MUSICAPI_SLUG)}`);
    if (res.ok) {
      const data = await res.json();
      const types = [...new Set((data.integrations ?? []).map((i) => i.type))];
      console.log(`✓ Slug válido (${data.user?.name}). Servicios activos: ${types.join(", ") || "ninguno"}.`);
      if (types.length < 2) console.log("  ! Activa al menos dos en Integrations para poder transferir.");
    } else {
      console.log(`✗ Slug no válido (HTTP ${res.status}).`);
    }
  } catch {
    console.log("• No se pudo contactar con MusicAPI para validar el slug.");
  }
}
if (values.MUSICAPI_CLIENT_ID && values.MUSICAPI_CLIENT_SECRET) {
  try {
    const auth = Buffer.from(`${values.MUSICAPI_CLIENT_ID}:${values.MUSICAPI_CLIENT_SECRET}`).toString("base64");
    const res = await fetch("https://api.musicapi.com/public/search/introspection", {
      headers: { Authorization: `Basic ${auth}` },
    });
    console.log(res.ok ? "✓ Claves de API válidas." : `✗ Claves rechazadas (HTTP ${res.status}).`);
  } catch {
    console.log("• No se pudo validar las claves.");
  }
}

const missing = KEYS.filter((k) => !values[k]);
if (missing.length) {
  console.log(`\nFalta: ${missing.join(", ")}. Edita .env.local o vuelve a ejecutar \`bun run setup\`.`);
} else {
  console.log("\nListo. Para producción: bun run secrets (sube estas variables a Cloudflare).");
}

import "server-only";

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const unb64 = (s) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

let keyPromise;
function getKey() {
  keyPromise ??= (async () => {
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.length < 32) {
      throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
    }
    const digest = await crypto.subtle.digest("SHA-256", enc.encode(secret));
    return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
  })();
  return keyPromise;
}

/** Cifra y autentica (AES-GCM). `aad` ata el valor a su propósito (p. ej. el nombre de la cookie). */
export async function seal(payload, aad, ttlSeconds) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = enc.encode(JSON.stringify({ p: payload, e: Date.now() + ttlSeconds * 1000 }));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(aad) },
    await getKey(),
    body,
  );
  return `v1.${b64(iv)}.${b64(ct)}`;
}

export async function open(token, aad) {
  try {
    const [v, iv, ct] = token.split(".");
    if (v !== "v1" || !iv || !ct) return null;
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: unb64(iv), additionalData: enc.encode(aad) },
      await getKey(),
      unb64(ct),
    );
    const { p, e } = JSON.parse(dec.decode(plain));
    return Date.now() < e ? p : null;
  } catch {
    return null;
  }
}

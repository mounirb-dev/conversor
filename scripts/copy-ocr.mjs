// Copia los archivos de Tesseract (WASM + idiomas) a public/ocr para servirlos desde el mismo origen (la CSP no permite CDN).
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";

const core = "node_modules/tesseract.js-core";
mkdirSync("public/ocr", { recursive: true });
copyFileSync("node_modules/tesseract.js/dist/worker.min.js", "public/ocr/worker.min.js");
const langs = ["eng", "spa"];
if (!existsSync(core)) {
  console.log("copy-ocr: tesseract.js-core no instalado, se omite");
  process.exit(0);
}
mkdirSync("public/ocr/lang", { recursive: true });
let n = 0;
for (const f of readdirSync(core).filter((f) => /-lstm\.(js|wasm|wasm\.js)$/.test(f))) {
  copyFileSync(`${core}/${f}`, `public/ocr/${f}`);
  n += 1;
}
for (const l of langs) {
  const src = `node_modules/@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`;
  if (existsSync(src)) {
    copyFileSync(src, `public/ocr/lang/${l}.traineddata.gz`);
    n += 1;
  }
}
console.log(`copy-ocr: ${n} archivos en public/ocr`);

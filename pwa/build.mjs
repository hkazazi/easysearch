import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Build the static folder that is deployed with worker.js:
 *   pwa-dist/pwa/*      (this app)
 *   pwa-dist/results/*  (results.js, results.css reused from the extension)
 *   pwa-dist/shared/*   (specs.js reused from the extension)
 * URLs inside the app stay absolute (/pwa/..., /results/..., /shared/...).
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "pwa-dist");

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

fs.rmSync(out, { recursive: true, force: true });
for (const name of ["index.html", "pwa.css", "pwa.js", "bridge.js", "sw.js", "manifest.webmanifest", "icon192.png", "icon512.png"]) {
  copyFile(path.join(root, "pwa", name), path.join(out, "pwa", name));
}
for (const name of ["results.js", "results.css"]) {
  copyFile(path.join(root, "results", name), path.join(out, "results", name));
}
copyFile(path.join(root, "shared", "specs.js"), path.join(out, "shared", "specs.js"));

console.log("built pwa-dist");

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/**
 * Local PWA server: serves pwa-dist and proxies afraa.shop / rightech.ir from
 * this computer's network (afraa blocks servers outside Iran).
 * Run:  node pwa/serve.mjs       then open http://127.0.0.1:8787
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "pwa-dist");
const port = Number(process.env.PORT) || 8787;
const lan = process.argv.includes("--lan");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
};
const ALLOWED_HOSTS = new Set(["afraa.shop", "www.afraa.shop", "rightech.ir", "www.rightech.ir"]);
const REWRITES = { "/": "/pwa/index.html", "/index.html": "/pwa/index.html", "/sw.js": "/pwa/sw.js" };

if (!fs.existsSync(path.join(dist, "pwa", "index.html"))) {
  execFileSync(process.execPath, [path.join(root, "pwa", "build.mjs")], { stdio: "inherit" });
}

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

function serveFile(req, res, pathname) {
  const rel = REWRITES[pathname] || pathname;
  const file = path.join(dist, decodeURIComponent(rel));
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
    return;
  }
  res.writeHead(200, {
    "content-type": TYPES[path.extname(file)] || "application/octet-stream",
    "cache-control": "no-cache",
  });
  if (req.method === "HEAD") res.end();
  else fs.createReadStream(file).pipe(res);
}

async function proxy(req, res, url) {
  const target = url.searchParams.get("url");
  let upstream;
  try {
    upstream = new URL(target || "");
  } catch (err) {
    return json(res, 400, { error: "bad url" });
  }
  if (upstream.protocol !== "https:" || !ALLOWED_HOSTS.has(upstream.hostname)) {
    return json(res, 403, { error: "host not allowed" });
  }
  try {
    const response = await fetch(upstream.toString(), {
      headers: {
        Accept: req.headers.accept || "*/*",
        "Accept-Language": "fa-IR,fa;q=0.9,en;q=0.8",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Referer: `${upstream.origin}/`,
      },
      signal: AbortSignal.timeout(25000),
    });
    res.writeHead(response.status, {
      "content-type": response.headers.get("content-type") || "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    json(res, 502, { error: "upstream request failed" });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "content-type": "text/plain" });
    res.end("method not allowed");
    return;
  }
  if (url.pathname === "/api/proxy") {
    proxy(req, res, url);
    return;
  }
  serveFile(req, res, url.pathname);
});

server.listen(port, lan ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`PWA: http://127.0.0.1:${port}`);
  if (!lan) return;
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === "IPv4" && !net.internal) console.log(`LAN: http://${net.address}:${port}`);
    }
  }
});

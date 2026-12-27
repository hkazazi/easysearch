"use strict";

/**
 * Cloudflare Worker for the Afraa price-search PWA.
 * Serves the static app and proxies GET requests to afraa.shop / rightech.ir
 * (their APIs do not send CORS headers, so the browser cannot call them directly).
 */
const ALLOWED_HOSTS = new Set(["afraa.shop", "www.afraa.shop", "rightech.ir", "www.rightech.ir"]);
const REWRITES = {
  "/": "/pwa/index.html",
  "/index.html": "/pwa/index.html",
  "/sw.js": "/pwa/sw.js",
  "/manifest.webmanifest": "/pwa/manifest.webmanifest",
};
const UPSTREAM_TIMEOUT_MS = 25000;

function errorJson(message, status) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function handleProxy(request, url) {
  if (request.method !== "GET") return errorJson("method not allowed", 405);
  const target = url.searchParams.get("url");
  if (!target) return errorJson("missing url", 400);

  let upstream;
  try {
    upstream = new URL(target);
  } catch (err) {
    return errorJson("bad url", 400);
  }
  if (upstream.protocol !== "https:" || !ALLOWED_HOSTS.has(upstream.hostname)) {
    return errorJson("host not allowed", 403);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetch(upstream.toString(), {
      method: "GET",
      headers: {
        Accept: request.headers.get("Accept") || "*/*",
        "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Referer: `${upstream.origin}/`,
        Origin: upstream.origin,
        "sec-ch-ua": '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"Windows"',
        "sec-fetch-dest": "empty",
        "sec-fetch-mode": "cors",
        "sec-fetch-site": "same-origin",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    if (response.status === 403 && /(^|\.)afraa\.shop$/i.test(upstream.hostname)) {
      if (response.body) await response.body.cancel().catch(() => undefined);
      return new Response(JSON.stringify({ error: "afraa-region" }), {
        status: 403,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
          "x-proxy-error": "afraa-region",
        },
      });
    }
    const headers = new Headers();
    headers.set("content-type", response.headers.get("content-type") || "application/octet-stream");
    headers.set("cache-control", "no-store");
    return new Response(response.body, { status: response.status, headers });
  } catch (err) {
    const message = err && err.name === "AbortError" ? "upstream timeout" : "upstream request failed";
    return errorJson(message, 502);
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/proxy") return handleProxy(request, url);

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405 });
    }

    const rewrite = REWRITES[url.pathname];
    if (rewrite) {
      const target = new URL(rewrite, url);
      return env.ASSETS.fetch(new Request(target.toString(), { method: request.method, headers: request.headers }));
    }

    return env.ASSETS.fetch(request);
  },
};

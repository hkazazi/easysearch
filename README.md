# Afraa price search — Chrome extension + PWA

Two deliverables share one search core:

| Part | Folder | Runs as |
| --- | --- | --- |
| Chrome extension (MV3) | `manifest.json`, `content/`, `popup/`, `results/` | Browser extension |
| PWA (mobile web app) | `pwa/`, `worker.js`, `sites.manifest.json` | Static site + proxy Worker |

UI text is Persian and RTL. Code and comments are English.

## What it does

- Search computers on **afraa.shop** (WooCommerce Store API) and **rightech.ir** (`/api/list-products/`).
- Filter by price range (millions of Toman), product name, device type, shop, and specs
  (GPU, CPU, RAM, storage for laptops; screen size for monitors).
- List only in-stock products with a price above zero.
- Show total count, «نمایش همه» (load all) and three display modes:
  normal, compact, and linear list (no image, name + specs only).
- Copy the product link with a referral code (`?ref=`) for afraa products.
- Cache API responses for 12 hours in local storage.
- Extension extra: a «کپی لینک» button on every product card of afraa.shop listing pages.

## Files

```
manifest.json            MV3 manifest (version must be bumped on release)
content/content.js       adds the copy-link button to afraa.shop listing cards
content/content.css      styles for that button
popup/popup.html, .js    small popup search + shortcut to the big results page
results/results.html     the big results page (extension page and PWA shell source)
results/results.js       search logic: paging, filters, sorting, count, display modes
results/results.css      styles for the results page (also used by the PWA)
shared/specs.js          shared core: API calls, spec parsing, filters, caches
pwa/index.html           PWA page (same markup as results, absolute URLs)
pwa/pwa.css              mobile overrides on top of results.css
pwa/bridge.js            chrome.storage shim + fetch rewrite to /api/proxy
pwa/pwa.js               service-worker registration, first search on open
pwa/sw.js                offline shell cache; bump CACHE name when shell files change
pwa/build.mjs            copies pwa/, results/, shared/ into pwa-dist/
pwa/serve.mjs            local Node server with the same proxy (use for Iran-only afraa)
worker.js                Cloudflare Worker: static files + /api/proxy allowlist
sites.manifest.json      deploy manifest (entrypoint worker.js, assets pwa-dist)
pwa-dist/                generated build output (do not edit by hand)
```

## Run locally

Extension: open `chrome://extensions`, turn on Developer mode, choose "Load unpacked",
select this folder. Reload the extension after every change.

PWA:

```
node pwa/build.mjs
node pwa/serve.mjs          # http://127.0.0.1:8787
node pwa/serve.mjs --lan    # also reachable from a phone on the same Wi-Fi
```

The local server proxies afraa and rightech from your own IP, so both shops work
from an Iranian connection.

## Deploy the PWA

The site is a Cloudflare Worker that serves `pwa-dist/` and proxies the two shops.
Deploy with `sites.manifest.json` (`assetsDirectory` is `pwa-dist`). Never set
`assetsDirectory` to `"."`.

After any change to `pwa/`, `results/` or `shared/`, run `node pwa/build.mjs`
before deploying.

## Data sources

- afraa: `https://afraa.shop/wp-json/wc/store/v1/products`
  (`per_page` 24 for laptop/monitor, 100 for other/all; `category`, `min_price`,
  `max_price`, `search`, `stock_status`, `attributes[i][...]` filters).
- rightech: `https://rightech.ir/api/list-products/`
  (48 per page; `category`, `min_price`, `max_price`, `search`, `processor`,
  `gpu`, `ram`, `storage`, `screen`, `instock`, `sort`).
- Neither API sends CORS headers, and afraa answers `403` to non-Iranian IPs.
  That is why the PWA needs the Worker proxy (`/api/proxy?url=...` with a host
  allowlist). A plain GitHub Pages site cannot search without such a proxy.

## Settings and storage keys

`chrome.storage.sync` (extension) or `localStorage` with prefix `afraaPwa:` (PWA):

| Key | Values |
| --- | --- |
| `refCode` | referral code, default `binosha` |
| `device` | `laptop`, `monitor`, `other`, `all` |
| `source` | `afraa`, `rightech`, `both` |
| `sortOrder` | `price-asc`, `price-desc` |
| `columns` | `2` … `5` (results page only) |
| `density` | `normal`, `compact`, `list` |
| `specFilters` | `{ gpu, cpu, ram, ssd, monitorSize }` |

`chrome.storage.local` / local cache keys: `afraaSpecTermsV2` (filter terms),
`afraaResultCacheV2` (API pages), `afraaRightechBrightnessV1` (monitor brightness).
All caches expire after 12 hours.

## URL parameters (results page)

`?min=&max=&kw=&device=&source=&sort=&gpu=&cpu=&ram=&ssd=&size=`

Any of them makes the page search on load.

## Notes and limits

- Product IDs are `id` for afraa and `rt-<id>` for rightech, so both shops can mix.
- rightech brightness is not in its list API; `Specs.loadRightechBrightness` reads
  the product page and caches the number.
- afraa screen resolution is read from best-effort taxonomies
  (`pa_resolution`, `pa_screen-resolution`, `pa_display-resolution`); rightech
  resolution comes from its spec table. Empty is fine — the chip is skipped.
- The service worker caches the shell. After a deploy, bump `CACHE` in `pwa/sw.js`
  (currently `afraa-pwa-v4`) or clear the cache in the test browser, otherwise you
  test old files.
- Bump `version` in `manifest.json` on every extension release (`1.9.0` now).

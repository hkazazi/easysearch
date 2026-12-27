"use strict";

const API_URL = "https://afraa.shop/wp-json/wc/store/v1/products";
const PER_PAGE = 24;
const OTHER_PER_PAGE = 100;
const DEFAULT_REF = "binosha";
const LAYOUTS = { normal: 1, two: 2, big: 2 };
const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

const els = {
  minPrice: document.getElementById("minPrice"),
  maxPrice: document.getElementById("maxPrice"),
  keyword: document.getElementById("keyword"),
  device: document.getElementById("device"),
  source: document.getElementById("source"),
  searchBtn: document.getElementById("searchBtn"),
  status: document.getElementById("status"),
  results: document.getElementById("results"),
  refCode: document.getElementById("refCode"),
  saveRef: document.getElementById("saveRef"),
  sortOrder: document.getElementById("sortOrder"),
  popupLayout: document.getElementById("popupLayout"),
  openBig: document.getElementById("openBig"),
  openBigAlt: document.getElementById("openBigAlt"),
  gpuFilter: document.getElementById("gpuFilter"),
  cpuFilter: document.getElementById("cpuFilter"),
  ramFilter: document.getElementById("ramFilter"),
  ssdFilter: document.getElementById("ssdFilter"),
  laptopFilters: document.getElementById("laptopFilters"),
  monitorFilters: document.getElementById("monitorFilters"),
  monitorSizeFilter: document.getElementById("monitorSizeFilter"),
};

const Specs = window.AfraSpecs;

let refCode = DEFAULT_REF;
let query = null;
let source = "afraa";
let pages = { afraa: 1, rightech: 1 };
let done = { afraa: false, rightech: false };
let products = [];
let seen = new Set();
let busy = false;
let exhausted = false;
let sortMode = "price-asc";
let layout = "normal";
let currentTerms = Specs.FALLBACK_TERMS;
let specFilters = Specs.sanitizeFilters({});
let restartQueued = false;
let filterTimer = null;

document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => e.preventDefault());

function sanitizeRef(value) {
  const clean = String(value == null ? "" : value).trim().replace(/[^A-Za-z0-9_-]/g, "");
  return clean || DEFAULT_REF;
}

function refLink(permalink) {
  try {
    const url = new URL(permalink);
    url.search = "";
    url.hash = "";
    if (!url.pathname.endsWith("/")) url.pathname += "/";
    url.searchParams.set("ref", refCode);
    return url.toString();
  } catch (err) {
    return permalink;
  }
}

function normalizeNumber(value) {
  let out = "";
  for (const ch of String(value == null ? "" : value)) {
    const fa = FA_DIGITS.indexOf(ch);
    const ar = AR_DIGITS.indexOf(ch);
    if (fa > -1) out += fa;
    else if (ar > -1) out += ar;
    else if (/[0-9.]/.test(ch)) out += ch;
  }
  return out;
}

function formatPrice(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return "ناموجود";
  return `${value.toLocaleString("fa-IR")} تومان`;
}

function setStatus(message, isError) {
  if (!message) {
    els.status.hidden = true;
    els.status.textContent = "";
    return;
  }
  els.status.hidden = false;
  els.status.classList.toggle("error", Boolean(isError));
  els.status.textContent = message;
}

function buildParams(q) {
  const params = new URLSearchParams();
  params.set("per_page", String(q.device === "laptop" || q.device === "monitor" ? PER_PAGE : OTHER_PER_PAGE));
  params.set("orderby", "price");
  params.set("order", sortMode === "price-desc" ? "desc" : "asc");
  params.set("stock_status", "instock");
  if (q.device === "laptop") params.set("category", "laptop");
  else if (q.device === "monitor") params.set("category", "monitor");
  if (q.min != null) params.set("min_price", String(Math.round(q.min * 1e6)));
  if (q.max != null) params.set("max_price", String(Math.round(q.max * 1e6)));
  if (q.keyword) params.set("search", q.keyword);
  if (q.device === "laptop") Specs.applyAttributeFilters(params, q.specs, currentTerms, "laptop");
  else if (q.device === "monitor") Specs.applyAttributeFilters(params, q.specs, currentTerms, "monitor");
  return params;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.cssText = "position:fixed;opacity:0;pointer-events:none;";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch (err2) {
      return false;
    }
  }
}

function priceOf(product) {
  return Number((product.prices || {}).price) || 0;
}

function sortProducts(list) {
  const min = query && query.min != null ? query.min * 1e6 : null;
  const dir = sortMode === "price-desc" ? -1 : 1;
  return [...list].sort((a, b) => {
    if (min != null) {
      const aOut = priceOf(a) < min ? 1 : 0;
      const bOut = priceOf(b) < min ? 1 : 0;
      if (aOut !== bOut) return aOut - bOut;
    }
    return (priceOf(a) - priceOf(b)) * dir;
  });
}

function makeSpecChip(label, value) {
  const chip = document.createElement("span");
  chip.className = "spec-chip";
  chip.title = `${label}: ${value}`;
  const name = document.createElement("b");
  name.textContent = label;
  const text = document.createElement("span");
  text.textContent = value;
  chip.append(name, text);
  return chip;
}

function productLink(product) {
  return product.source === "rightech" ? product.permalink : refLink(product.permalink);
}

function renderItem(product) {
  const card = document.createElement("div");
  card.className = "item";
  const link = productLink(product);

  const image = document.createElement("img");
  image.loading = "lazy";
  image.alt = "";
  const src = product.images && product.images[0] && product.images[0].thumbnail;
  if (src) image.src = src;

  const body = document.createElement("div");
  body.className = "item-body";

  const title = document.createElement("a");
  title.className = "item-title";
  title.href = link;
  title.target = "_blank";
  title.rel = "noreferrer";
  title.textContent = product.name;
  title.title = product.name;

  const priceRow = document.createElement("div");
  priceRow.className = "item-price";

  const prices = product.prices || {};
  const price = Number(prices.price);
  const regular = Number(prices.regular_price);

  const current = document.createElement("b");
  const range = prices.price_range;
  const hasRange = range && range.min_amount !== range.max_amount;
  current.textContent = (hasRange ? "از " : "") + formatPrice(price);
  priceRow.appendChild(current);

  if (Number.isFinite(regular) && regular > price && price > 0) {
    const old = document.createElement("s");
    old.textContent = formatPrice(regular);
    priceRow.appendChild(old);
  }

  if (!product.is_in_stock) {
    const stock = document.createElement("span");
    stock.style.cssText = "color:#b3261e;font-size:10px;";
    stock.textContent = "ناموجود";
    priceRow.appendChild(stock);
  }

  if (product.source === "rightech") {
    const badge = document.createElement("span");
    badge.className = "source-badge";
    badge.textContent = "رایتک";
    priceRow.appendChild(badge);
  } else if (query && query.source === "both") {
    const badge = document.createElement("span");
    badge.className = "source-badge afraa";
    badge.textContent = "افراشاپ";
    priceRow.appendChild(badge);
  }

  const actions = document.createElement("div");
  actions.className = "item-actions";

  const copyLabel = product.source === "rightech" ? "کپی لینک" : "کپی لینک رفرال";
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "chip";
  copyBtn.textContent = copyLabel;
  copyBtn.addEventListener("click", async () => {
    const ok = await copyText(link);
    copyBtn.textContent = ok ? "کپی شد ✓" : "کپی نشد";
    copyBtn.classList.toggle("done", ok);
    setTimeout(() => {
      copyBtn.textContent = copyLabel;
      copyBtn.classList.remove("done");
    }, 1600);
  });

  const open = document.createElement("a");
  open.className = "chip link";
  open.href = link;
  open.target = "_blank";
  open.rel = "noreferrer";
  open.textContent = "بازکردن";

  const specs = Specs.specsOf(product);
  const specRow = document.createElement("div");
  specRow.className = "spec-chips";
  const chipRows =
    query && query.device === "monitor"
      ? [
          ["سایز", specs.size],
          ["روشنایی", specs.brightness],
        ]
      : [
          ["گرافیک", specs.gpu],
          ["پردازنده", specs.cpu],
          ["رم", specs.ram],
          ["حافظه", specs.storage],
        ];
  for (const [label, value] of chipRows) {
    if (!value) continue;
    specRow.appendChild(makeSpecChip(label, value));
  }
  if (query && query.device === "monitor" && product.source === "rightech") {
    const chip = makeSpecChip("روشنایی", specs.brightness);
    chip.hidden = !specs.brightness;
    specRow.appendChild(chip);
    if (!specs.brightness) {
      const valueNode = chip.querySelector("span");
      if (valueNode) valueNode.textContent = "…";
      Specs.loadRightechBrightness(product.permalink).then((label) => {
        if (!label) return;
        product.brightness = label;
        if (valueNode) valueNode.textContent = label;
        chip.title = `روشنایی: ${label}`;
        chip.hidden = false;
      });
    }
  }

  actions.append(copyBtn, open);
  body.append(title, specRow, priceRow, actions);
  card.append(image, body);
  return card;
}

function moreButton() {
  const more = document.createElement("button");
  more.type = "button";
  more.className = "more";
  more.textContent = "نمایش محصولات بیشتر";
  more.addEventListener("click", () => loadNext());
  return more;
}

function renderList() {
  els.results.textContent = "";
  for (const product of sortProducts(products)) {
    els.results.appendChild(renderItem(product));
  }
  if (!exhausted) els.results.appendChild(moreButton());
}

async function fetchAfraaPage() {
  const params = buildParams(query);
  params.set("page", String(pages.afraa));
  const data = await Specs.cachedJson(`${API_URL}?${params.toString()}`);
  const items = Array.isArray(data) ? data : [];
  const perPage = query.device === "laptop" || query.device === "monitor" ? PER_PAGE : OTHER_PER_PAGE;
  pages.afraa += 1;
  if (!items.length || items.length < perPage) done.afraa = true;
  return items;
}

async function fetchRightechPage() {
  const params = Specs.buildRightechParams(query, pages.rightech, sortMode, currentTerms);
  const data = await Specs.cachedRightechJson(`${Specs.RIGHTECH_API}?${params.toString()}`);
  const items = data && Array.isArray(data.products) ? data.products : [];
  const pagesTotal = Number(data && data.pages) || 0;
  const current = pages.rightech;
  pages.rightech += 1;
  if (!items.length || items.length < Specs.RIGHTECH_PER_PAGE || (pagesTotal && current >= pagesTotal)) {
    done.rightech = true;
  }
  return items;
}

async function loadNext(chain) {
  if (busy || exhausted) return;
  const depth = Number(chain) || 0;
  busy = true;
  els.searchBtn.disabled = true;
  const pending = els.results.querySelector(".more");
  if (pending) {
    pending.textContent = "در حال بارگذاری…";
    pending.disabled = true;
  }
  try {
    const names = Specs.sourceNames(query.source);
    let firstError = null;
    const lists = await Promise.all(
      names.map(async (name) => {
        if (done[name]) return [];
        try {
          return await (name === "rightech" ? fetchRightechPage() : fetchAfraaPage());
        } catch (err) {
          if (!firstError) firstError = err;
          done[name] = true;
          return [];
        }
      })
    );

    let added = 0;
    lists.forEach((items, index) => {
      const name = names[index];
      for (const product of items) {
        if (!product || !product.is_in_stock) continue;
        if (priceOf(product) <= 0) continue;
        if (name === "rightech") {
          if (!Specs.rightechProductOk(product, query, currentTerms)) continue;
        } else if (!Specs.matchesDevice(product, query.device)) {
          continue;
        }
        if (seen.has(product.id)) continue;
        seen.add(product.id);
        products.push(product);
        added += 1;
      }
    });

    exhausted = names.every((name) => done[name]);
    renderList();

    if (!products.length) {
      if (firstError) setStatus(`جست‌وجو ناموفق بود: ${firstError.message}`, true);
      else if (exhausted) setStatus("محصولی با این مشخصات در این بازه پیدا نشد. بازه را بازتر کنید یا فیلترها را بردارید.");
      else setStatus("در صفحه‌های اول محصولی پیدا نشد؛ «نمایش محصولات بیشتر» را بزنید.");
    } else {
      setStatus(resultStatus());
    }
    if (!added && !exhausted && depth < 4) {
      busy = false;
      return loadNext(depth + 1);
    }
  } catch (err) {
    setStatus(`جست‌وجو ناموفق بود: ${err.message}`, true);
    if (!exhausted) els.results.appendChild(moreButton());
  } finally {
    busy = false;
    els.searchBtn.disabled = false;
    if (restartQueued) {
      restartQueued = false;
      setTimeout(startSearch, 0);
    }
  }
}

function sortLabel() {
  return sortMode === "price-desc" ? "گران به ارزان" : "ارزان به گران";
}

function resultStatus() {
  const withFilters = query && (query.device === "laptop" || query.device === "monitor");
  const summary = withFilters ? Specs.filterSummary(els, query.device) : "";
  const device = query ? Specs.deviceLabel(query.device) : "";
  const shop = query && query.source !== "afraa" ? ` — ${Specs.sourceLabel(query.source)}` : "";
  return `${products.length.toLocaleString("fa-IR")} محصول${device ? ` — ${device}` : ""}${shop}${summary ? ` — ${summary}` : ""} — ${sortLabel()}${
    exhausted ? "" : " (ادامه دارد)"
  }`;
}

async function startSearch() {
  if (busy) {
    restartQueued = true;
    return;
  }

  const minRaw = normalizeNumber(els.minPrice.value);
  const maxRaw = normalizeNumber(els.maxPrice.value);
  const min = minRaw ? Number(minRaw) : null;
  const max = maxRaw ? Number(maxRaw) : null;

  if (min == null && max == null) {
    setStatus("حداقل یا حداکثر قیمت را به میلیون تومان وارد کنید.", true);
    return;
  }
  if (min != null && max != null && min > max) {
    setStatus("حداقل قیمت نمی‌تواند از حداکثر بیشتر باشد.", true);
    return;
  }

  specFilters = Specs.readFilters(els);
  const device = Specs.sanitizeDevice(els.device.value);
  source = Specs.sanitizeSource(els.source.value);
  chrome.storage.sync.set({ specFilters, device, source });

  query = {
    min,
    max,
    keyword: els.keyword.value.trim(),
    device,
    source,
    specs: Specs.sanitizeFilters(specFilters),
  };

  pages = { afraa: 1, rightech: 1 };
  done = { afraa: false, rightech: false };
  products = [];
  seen = new Set();
  exhausted = false;
  els.results.textContent = "";
  els.searchBtn.disabled = true;
  setStatus("در حال جست‌وجو…");
  await loadNext();
  if (!products.length) els.searchBtn.disabled = false;
}

function applyLayout(key) {
  const name = Object.prototype.hasOwnProperty.call(LAYOUTS, key) ? key : "normal";
  layout = name;
  els.popupLayout.value = name;
  document.body.classList.toggle("wide", name === "big");
  document.body.classList.toggle("two-col", LAYOUTS[name] === 2);
  chrome.storage.sync.set({ popupLayout: name });
}

function openBigPage() {
  const params = new URLSearchParams();
  const min = normalizeNumber(els.minPrice.value);
  const max = normalizeNumber(els.maxPrice.value);
  const keyword = els.keyword.value.trim();
  const filters = Specs.readFilters(els);
  const device = Specs.sanitizeDevice(els.device.value);
  if (min) params.set("min", min);
  if (max) params.set("max", max);
  if (keyword) params.set("kw", keyword);
  params.set("device", device);
  params.set("sort", sortMode);
  params.set("gpu", filters.gpu);
  params.set("cpu", filters.cpu);
  params.set("ram", filters.ram);
  params.set("ssd", filters.ssd);
  if (device === "monitor" && filters.monitorSize) params.set("size", filters.monitorSize);
  params.set("source", Specs.sanitizeSource(els.source.value));
  chrome.tabs.create({ url: `${chrome.runtime.getURL("results/results.html")}?${params.toString()}` });
  window.close();
}

function syncFilterFields() {
  const device = Specs.sanitizeDevice(els.device.value);
  els.laptopFilters.hidden = device !== "laptop";
  els.monitorFilters.hidden = device !== "monitor";
}

Specs.populateFilters(els, currentTerms, specFilters);
syncFilterFields();

function onFilterChange() {
  specFilters = Specs.readFilters(els);
  chrome.storage.sync.set({ specFilters });
  if (!query) return;
  if (filterTimer) clearTimeout(filterTimer);
  filterTimer = setTimeout(() => {
    filterTimer = null;
    startSearch();
  }, 350);
}

for (const select of [els.gpuFilter, els.cpuFilter, els.ramFilter, els.ssdFilter, els.monitorSizeFilter]) {
  select.addEventListener("change", onFilterChange);
}

els.searchBtn.addEventListener("click", startSearch);
els.openBig.addEventListener("click", openBigPage);
els.openBigAlt.addEventListener("click", openBigPage);

for (const input of [els.minPrice, els.maxPrice, els.keyword]) {
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") startSearch();
  });
}

els.sortOrder.addEventListener("change", () => {
  sortMode = els.sortOrder.value === "price-desc" ? "price-desc" : "price-asc";
  chrome.storage.sync.set({ sortOrder: sortMode });
  if (products.length) {
    renderList();
    setStatus(resultStatus());
  }
});

els.popupLayout.addEventListener("change", () => applyLayout(els.popupLayout.value));

els.device.addEventListener("change", () => {
  chrome.storage.sync.set({ device: Specs.sanitizeDevice(els.device.value) });
  syncFilterFields();
  if (query) startSearch();
});

els.source.addEventListener("change", () => {
  source = Specs.sanitizeSource(els.source.value);
  chrome.storage.sync.set({ source });
  if (query) startSearch();
});

els.saveRef.addEventListener("click", () => {
  refCode = sanitizeRef(els.refCode.value);
  els.refCode.value = refCode;
  chrome.storage.sync.set({ refCode });
});

els.refCode.addEventListener("keydown", (event) => {
  if (event.key === "Enter") els.saveRef.click();
});

chrome.storage.sync.get(
  { refCode: DEFAULT_REF, sortOrder: "price-asc", popupLayout: "normal", specFilters: {}, device: "laptop", source: "afraa" },
  (values) => {
    refCode = sanitizeRef(values.refCode);
    els.refCode.value = refCode;
    sortMode = values.sortOrder === "price-desc" ? "price-desc" : "price-asc";
    els.sortOrder.value = sortMode;
    els.device.value = Specs.sanitizeDevice(values.device);
    source = Specs.sanitizeSource(values.source);
    els.source.value = source;
    applyLayout(values.popupLayout);
    syncFilterFields();

    specFilters = Specs.sanitizeFilters(values.specFilters);
    Specs.populateFilters(els, currentTerms, specFilters);
    Specs.loadTerms().then((terms) => {
      currentTerms = terms || Specs.FALLBACK_TERMS;
      Specs.populateFilters(els, currentTerms, specFilters);
    });
  }
);

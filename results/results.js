"use strict";

const API_URL = "https://afraa.shop/wp-json/wc/store/v1/products";
const PER_PAGE = 24;
const OTHER_PER_PAGE = 100;
const DEFAULT_REF = "binosha";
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
  grid: document.getElementById("grid"),
  more: document.getElementById("more"),
  showAll: document.getElementById("showAll"),
  totalCount: document.getElementById("totalCount"),
  density: document.getElementById("density"),
  columns: document.getElementById("columns"),
  sortOrder: document.getElementById("sortOrder"),
  refCode: document.getElementById("refCode"),
  saveRef: document.getElementById("saveRef"),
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
let currentTerms = Specs.FALLBACK_TERMS;
let specFilters = Specs.sanitizeFilters({});
let restartQueued = false;
let filterTimer = null;
let totals = { afraa: null, rightech: null };
let compact = false;
let listMode = false;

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
  els.status.textContent = message;
  els.status.classList.toggle("error", Boolean(isError));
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

function buildParams(q) {
  const params = new URLSearchParams();
  const paged = q.device === "laptop" || q.device === "monitor";
  params.set("per_page", String(paged ? PER_PAGE : OTHER_PER_PAGE));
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

function productPrice(product) {
  return Number((product.prices || {}).price) || 0;
}

function sortProducts(list) {
  const min = query && query.min != null ? query.min * 1e6 : null;
  const dir = sortMode === "price-desc" ? -1 : 1;
  return [...list].sort((a, b) => {
    if (min != null) {
      const aOut = productPrice(a) < min ? 1 : 0;
      const bOut = productPrice(b) < min ? 1 : 0;
      if (aOut !== bOut) return aOut - bOut;
    }
    return (productPrice(a) - productPrice(b)) * dir;
  });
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

function renderCard(product) {
  const card = document.createElement("article");
  card.className = "card";

  const link = productLink(product);

  const thumb = document.createElement("a");
  thumb.className = "thumb";
  thumb.href = link;
  thumb.target = "_blank";
  thumb.rel = "noreferrer";
  const image = document.createElement("img");
  image.loading = "lazy";
  image.alt = "";
  const src = product.images && product.images[0] && product.images[0].thumbnail;
  if (src) image.src = src;
  thumb.appendChild(image);

  const body = document.createElement("div");
  body.className = "card-body";

  const title = document.createElement("a");
  title.className = "title";
  title.href = link;
  title.target = "_blank";
  title.rel = "noreferrer";
  title.textContent = product.name;
  title.title = product.name;

  const priceRow = document.createElement("div");
  priceRow.className = "price";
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

  if (query && query.min != null && price > 0 && price < query.min * 1e6) {
    const note = document.createElement("span");
    note.className = "out";
    note.textContent = "کمی زیر بازه";
    priceRow.appendChild(note);
  }

  if (!product.is_in_stock) {
    const stock = document.createElement("span");
    stock.className = "oos";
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
  actions.className = "actions";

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
  open.className = "chip open";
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
          ["رزولوشن", specs.resolution],
          ["روشنایی", specs.brightness],
        ]
      : [
          ["گرافیک", specs.gpu],
          ["پردازنده", specs.cpu],
          ["رم", specs.ram],
          ["حافظه", specs.storage],
        ];
  const listRows =
    query && query.device === "monitor"
      ? [
          ["سایز", specs.size],
          ["رزولوشن", specs.resolution],
          ["روشنایی", specs.brightness],
        ]
      : [
          ["پردازنده", specs.cpu],
          ["رم", specs.ram],
          ["حافظه", specs.storage],
          ["سایز", specs.size],
          ["رزولوشن", specs.resolution],
          ["گرافیک", specs.gpu],
        ];
  for (const [label, value] of listMode ? listRows : chipRows) {
    if (!value) continue;
    specRow.appendChild(makeSpecChip(label, value));
  }
  if (!compact && query && query.device === "monitor" && product.source === "rightech") {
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

  if (compact) {
    body.append(title, priceRow);
  } else if (listMode) {
    body.append(title, specRow, priceRow);
  } else {
    actions.append(copyBtn, open);
    body.append(title, specRow, priceRow, actions);
  }
  if (listMode) {
    card.classList.add("list-card");
    card.append(body);
    return card;
  }
  card.append(thumb, body);
  return card;
}

function renderGrid() {
  els.grid.textContent = "";
  if (!products.length) {
    const emptyBox = document.createElement("p");
    emptyBox.className = "empty";
    emptyBox.textContent = "نتیجه‌ای نیست.";
    els.grid.appendChild(emptyBox);
    return;
  }
  for (const product of sortProducts(products)) {
    els.grid.appendChild(renderCard(product));
  }
}

function totalLabel() {
  const names = query ? Specs.sourceNames(query.source) : [];
  const known = names.filter((name) => Number.isFinite(totals[name]) && totals[name] > 0);
  const shown = products.length.toLocaleString("fa-IR");
  if (exhausted) return `تعداد کل: ${shown} محصول`;
  if (!known.length) return `تعداد نتایج تا اینجا: ${shown} محصول`;
  const sum = known.reduce((acc, name) => acc + totals[name], 0);
  const total = Math.max(sum, products.length);
  return `نمایش ${shown} از ${total.toLocaleString("fa-IR")} محصول`;
}

function updateCount() {
  if (els.totalCount) els.totalCount.textContent = totalLabel();
}

function updateMore() {
  els.more.hidden = exhausted;
  els.more.disabled = false;
  els.more.textContent = "نمایش محصولات بیشتر";
  if (els.showAll) {
    els.showAll.hidden = exhausted;
    els.showAll.disabled = false;
    els.showAll.textContent = "نمایش همه";
  }
}

async function loadAll() {
  if (busy || exhausted) return;
  let rounds = 0;
  while (!exhausted && rounds < 40) {
    els.showAll.textContent = `در حال آوردن همه… (${products.length.toLocaleString("fa-IR")})`;
    els.showAll.disabled = true;
    if (busy) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      continue;
    }
    await loadNext();
    rounds += 1;
    if (els.showAll.hidden) break;
  }
  els.showAll.disabled = false;
  els.showAll.textContent = "نمایش همه";
  updateCount();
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
  if (Number(data && data.total) > 0) totals.rightech = Number(data.total);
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
  if (!els.more.hidden) {
    els.more.disabled = true;
    els.more.textContent = "در حال بارگذاری…";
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
        if (productPrice(product) <= 0) continue;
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
    renderGrid();

    if (!products.length) {
      if (firstError) setStatus(`جست‌وجو ناموفق بود: ${firstError.message}`, true);
      else if (exhausted) setStatus("محصولی با این مشخصات در این بازه پیدا نشد. بازه را بازتر کنید یا فیلترها را بردارید.");
      else setStatus("در صفحه‌های اول محصولی پیدا نشد؛ «نمایش محصولات بیشتر» را بزنید.");
    } else {
      setStatus(resultStatus());
    }
    updateCount();
    updateMore();
    if (!added && !exhausted && depth < 4) {
      busy = false;
      return loadNext(depth + 1);
    }
  } catch (err) {
    setStatus(`جست‌وجو ناموفق بود: ${err.message}`, true);
    els.more.hidden = exhausted;
  } finally {
    busy = false;
    els.searchBtn.disabled = false;
    if (restartQueued) {
      restartQueued = false;
      setTimeout(startSearch, 0);
    }
  }
}

function readQuery() {
  const minRaw = normalizeNumber(els.minPrice.value);
  const maxRaw = normalizeNumber(els.maxPrice.value);
  const min = minRaw ? Number(minRaw) : null;
  const max = maxRaw ? Number(maxRaw) : null;

  if (min == null && max == null) {
    setStatus("حداقل یا حداکثر قیمت را به میلیون تومان وارد کنید.", true);
    return null;
  }
  if (min != null && max != null && min > max) {
    setStatus("حداقل قیمت نمی‌تواند از حداکثر بیشتر باشد.", true);
    return null;
  }

  specFilters = Specs.readFilters(els);
  source = Specs.sanitizeSource(els.source.value);
  chrome.storage.sync.set({ specFilters, source });

  return {
    min,
    max,
    keyword: els.keyword.value.trim(),
    device: Specs.sanitizeDevice(els.device.value),
    source,
    specs: Specs.sanitizeFilters(specFilters),
  };
}

async function startSearch() {
  if (busy) {
    restartQueued = true;
    return;
  }

  const next = readQuery();
  if (!next) return;

  query = next;
  pages = { afraa: 1, rightech: 1 };
  done = { afraa: false, rightech: false };
  products = [];
  seen = new Set();
  exhausted = false;
  totals = { afraa: null, rightech: null };
  els.grid.textContent = "";
  els.more.hidden = true;
  if (els.showAll) els.showAll.hidden = false;
  updateCount();
  setStatus("در حال جست‌وجو…");
  await loadNext();
}

function applyDensity(value) {
  const mode = value === "compact" || value === "list" ? value : "normal";
  compact = mode === "compact";
  listMode = mode === "list";
  document.body.classList.toggle("compact", compact);
  document.body.classList.toggle("list-view", listMode);
  if (els.density) els.density.value = mode;
  chrome.storage.sync.set({ density: mode });
}

function applyColumns(value) {
  const count = Math.min(5, Math.max(2, Number(value) || 3));
  document.documentElement.style.setProperty("--cols", String(count));
  els.columns.value = String(count);
  chrome.storage.sync.set({ columns: count });
}

/** Fill the form from ?min=&max=&kw=&device=&sort=&gpu=&cpu=&ram=&ssd= and search straight away. */
function initFromUrl(storedFilters) {
  const params = new URLSearchParams(location.search);
  const min = params.get("min");
  const max = params.get("max");
  const kw = params.get("kw");
  const device = params.get("device");
  const sort = params.get("sort");
  const sourceParam = params.get("source");
  if (device) els.device.value = Specs.sanitizeDevice(device);
  if (sourceParam) els.source.value = Specs.sanitizeSource(sourceParam);
  if (sort === "price-desc" || sort === "price-asc") {
    sortMode = sort;
    els.sortOrder.value = sort;
  }

  const hasSpecParams = ["gpu", "cpu", "ram", "ssd", "size"].some((key) => params.has(key));
  const hasAnyUrlParam = min !== null || max !== null || kw !== null || hasSpecParams;
  if (hasSpecParams) {
    specFilters = {
      gpu: params.get("gpu") || "",
      cpu: params.get("cpu") || "",
      ram: params.get("ram") || "",
      ssd: params.get("ssd") || "",
      monitorSize: params.get("size") || "",
    };
  } else if (hasAnyUrlParam) {
    specFilters = Specs.sanitizeFilters({});
  } else {
    specFilters = Specs.sanitizeFilters(storedFilters);
  }
  Specs.populateFilters(els, currentTerms, specFilters);
  syncFilterFields();

  if (!hasAnyUrlParam) return false;
  if (min) els.minPrice.value = min;
  if (max) els.maxPrice.value = max;
  if (kw) els.keyword.value = kw;
  return true;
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
els.more.addEventListener("click", loadNext);
if (els.showAll) els.showAll.addEventListener("click", loadAll);
if (els.density)
  els.density.addEventListener("change", () => {
    applyDensity(els.density.value);
    if (products.length) renderGrid();
  });
els.device.addEventListener("change", () => {
  syncFilterFields();
  if (query) startSearch();
});
els.source.addEventListener("change", () => {
  source = Specs.sanitizeSource(els.source.value);
  chrome.storage.sync.set({ source });
  if (query) startSearch();
});
els.columns.addEventListener("change", () => applyColumns(els.columns.value));

els.sortOrder.addEventListener("change", () => {
  sortMode = els.sortOrder.value === "price-desc" ? "price-desc" : "price-asc";
  chrome.storage.sync.set({ sortOrder: sortMode });
  if (products.length) {
    renderGrid();
    setStatus(resultStatus());
  }
});

for (const input of [els.minPrice, els.maxPrice, els.keyword]) {
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") startSearch();
  });
}

els.saveRef.addEventListener("click", () => {
  refCode = sanitizeRef(els.refCode.value);
  els.refCode.value = refCode;
  chrome.storage.sync.set({ refCode });
});

els.refCode.addEventListener("keydown", (event) => {
  if (event.key === "Enter") els.saveRef.click();
});

chrome.storage.sync.get(
  { refCode: DEFAULT_REF, columns: 3, sortOrder: "price-asc", specFilters: {}, source: "afraa", density: "normal" },
  (values) => {
    refCode = sanitizeRef(values.refCode);
    els.refCode.value = refCode;
    applyColumns(values.columns);
    sortMode = values.sortOrder === "price-desc" ? "price-desc" : "price-asc";
    els.sortOrder.value = sortMode;
    source = Specs.sanitizeSource(values.source);
    els.source.value = source;
    applyDensity(values.density);

    Specs.loadTerms().then((terms) => {
      currentTerms = terms || Specs.FALLBACK_TERMS;
      Specs.populateFilters(els, currentTerms, specFilters);
    });
    if (initFromUrl(values.specFilters)) startSearch();
  }
);

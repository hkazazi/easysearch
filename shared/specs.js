(() => {
  "use strict";

  const API_BASE = "https://afraa.shop/wp-json/wc/store/v1";
  const RIGHTECH_BASE = "https://rightech.ir";
  const RIGHTECH_API = `${RIGHTECH_BASE}/api/list-products/`;
  const RIGHTECH_PER_PAGE = 48;
  const BRIGHTNESS_CACHE_KEY = "afraaRightechBrightnessV1";
  const CACHE_KEY = "afraaSpecTermsV2";
  const CACHE_TTL = 12 * 60 * 60 * 1000;
  const RESULT_CACHE_KEY = "afraaResultCacheV2";
  const RESULT_CACHE_TTL = CACHE_TTL;
  const RESULT_CACHE_LIMIT = 30;
  const DEVICE_LABELS = {
    all: "همه محصولات",
    laptop: "لپ‌تاپ",
    monitor: "مانیتور",
    other: "سایر دستگاه‌ها",
  };
  const SOURCE_LABELS = {
    afraa: "افراشاپ",
    rightech: "رایتک",
    both: "هر دو فروشگاه",
  };
  const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const inFlight = new Map();
  const brightnessPending = new Map();

  const TAX = {
    gpuModel: "pa_graphic-model",
    gpuType: "pa_graphics-type",
    cpuSeries: "pa_prossesor-series",
    cpuModel: "pa_model",
    processorName: "pa_processor-name",
    ram: "pa_the-amount-of-ram-memory",
    ssd: "pa_capacity-ssd",
    hdd: "pa_hdd-capacity",
    monitorSize: "pa_monitor-screen-size",
    brightness: "pa_brightness",
  };

  /* afraa taxonomy slugs that may hold the screen resolution (best effort). */
  const RESOLUTION_TAX = [
    "pa_resolution",
    "pa_screen-resolution",
    "pa_display-resolution",
  ];

  const ATTRIBUTE_IDS = {
    gpu: 34,
    cpu: 18,
    processorName: 79,
    ram: 25,
    ssd: 30,
    monitorSize: 587,
  };

  const MONITOR_SIZE_STEPS = [14, 15.6, 16, 17.3, 19.5, 21.5, 22, 23, 23.6, 23.8, 24, 24.5, 25, 27, 28, 29, 29.5, 31.5, 32, 34, 35, 37.5, 38, 39, 40, 43, 49, 55];

  const RAM_STEPS = [8, 12, 16, 20, 24, 32, 40, 48, 64, 96, 128];
  const SSD_STEPS = [256, 512, 1024, 2048, 4096];

  /* Facet lookup tables for rightech.ir (values match its list-products API). */
  const RIGHTECH_PROCESSORS = {
    "amd a4": "amd-a4",
    "ai max+": "ai-max",
    "apple a series": "apple-a-series",
    "athlon": "athlon",
    "celeron": "celeron",
    "core 3": "core-3",
    "core 5": "core-5",
    "core 7": "core-7",
    "core 9": "core-9",
    "core i3": "core-i3",
    "core i5": "core-i5",
    "core i7": "core-i7",
    "core i9": "core-i9",
    "core ultra 3": "core-ultra-3",
    "core ultra 5": "core-ultra-5",
    "core ultra 7": "core-ultra-7",
    "core ultra 9": "core-ultra-9",
    "core ultra x7": "core-ultra-x7",
    "core ultra x9": "core-ultra-x9",
    "m1": "m1",
    "m2": "m2",
    "m3": "m3",
    "m4": "m4",
    "m5": "m5",
    "m6": "m6",
    "pentium": "pentium",
    "rtx spark": "rtx-spark",
    "ryzen 3": "ryzen-3",
    "ryzen 5": "ryzen-5",
    "ryzen 7": "ryzen-7",
    "ryzen 7 pro": "ryzen-7-pro",
    "ryzen 9": "ryzen-9",
    "ryzen ai 5": "ryzen-ai-5",
    "ryzen ai 7": "ryzen-ai-7",
    "ryzen ai 9": "ryzen-ai-9",
    "ryzen ai max+": "ryzen-ai-max",
    "snapdragon x": "snapdragon-x",
    "snapdragon x2 elite": "snapdragon-x2-elite",
    "snapdragon x2 elite extreme": "snapdragon-x2-elite-extreme",
    "snapdragon x2 plus": "snapdragon-x2-plus",
    "snapdragon x elite": "snapdragon-x-elite",
    "snapdragon x plus": "snapdragon-x-plus",
    "xeon": "xeon",
  };

  const RIGHTECH_GPUS = {
    "rtx 5090": "rtx-5090",
    "rtx 5080": "rtx-5080",
    "rtx 5070 ti": "rtx5070ti",
    "rtx 5070": "rtx-5070",
    "rtx 5060": "rtx-5060",
    "rtx 5050": "rtx-5050",
    "rtx 4090": "rtx-4090",
    "rtx 4080": "rtx-4080",
    "rtx 4070": "rtx-4070",
    "rtx 4060": "rtx-4060",
    "rtx 4050": "rtx-4050",
    "rtx 3080 ti": "rtx-3080ti",
    "rtx 3080": "rtx-3080",
    "rtx 3070 ti": "rtx-3070-ti",
    "rtx 3070": "rtx-3070",
    "rtx 3060": "rtx-3060",
    "rtx 3050 ti": "rtx-3050ti",
    "rtx 3050": "rtx-3050",
    "rtx 2080 super": "rtx-2080-super",
    "rtx 2070": "rtx-2070",
    "rtx 2060": "rtx-2060",
    "rtx 2050": "rtx-2050",
    "rtx 2000": "rtx-2000",
    "gtx 1660 ti": "gtx-1660-ti",
    "gtx 1650": "gtx-1650",
    "gtx 1060": "gtx-1060",
    "gtx 1050": "gtx-1050",
    "gtx 1080": "gtx-1080",
    "mx330": "mx330",
    "mx350": "mx350",
    "mx450": "mx450",
    "mx550": "mx550",
    "mx940": "mx940",
    "mx250": "geforce-mx250",
    "intel arc": "intel-arc",
    "intel iris xe": "intel-iris-xe",
    "intel uhd graphics": "intel-uhd-graphics",
    "intel graphics": "intel-graphics",
    "intel arc 140t": "intel-arc-140t",
    "intel arc 140v": "intel-arc-140v",
    "intel arc 130v": "intel-arc-130v",
    "intel arc a530m": "intel-arc-a530m",
    "intel arc 7c": "intel-arc-7c",
    "intel arc b390": "intel-arc-b390",
    "rx 6550m": "rx-6550m",
    "amd radeon rx 6550m": "amd-radeon-rx-6550m",
    "amd radeon rx 7700s": "amd-radeon-rx-7700s",
    "amd radeon rx 6700m": "amd-radeon-rx6700m",
    "qualcomm adreno": "qualcomm-adreno",
    "adreno": "adreno",
    "quadro": "quadro",
  };

  const RIGHTECH_RAM = [
    [4, "4gb"],
    [8, "8gb"],
    [12, "12gb"],
    [16, "16gb"],
    [18, "18gb"],
    [20, "20gb"],
    [24, "24gb"],
    [28, "28gb"],
    [32, "32gb"],
    [36, "36gb"],
    [40, "40gb"],
    [44, "44gb"],
    [48, "48gb"],
    [64, "64gb"],
    [96, "96gb"],
    [128, "128gb"],
  ];

  const RIGHTECH_STORAGE = [
    [64, "64gb"],
    [120, "120gb"],
    [128, "128gb"],
    [128, "128gb-ufs"],
    [240, "240gb"],
    [256, "256gb"],
    [512, "512gb"],
    [1024, "1tb"],
    [1536, "1-5tb"],
    [2048, "2tb"],
    [3072, "3tb"],
    [4096, "4tb"],
    [5120, "5tb"],
    [6144, "6tb"],
    [8192, "8tb"],
  ];
  const RAM_SIZES = [2, 3, 4, 6, 8, 10, 12, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 64, 96, 128, 192];
  const SSD_SIZES = [64, 128, 240, 250, 256, 480, 500, 512, 825, 960, 1024, 2048, 3072, 4096, 6144, 8192, 10240, 12288];

  const FALLBACK_TERMS = {
    gpu: [
      ["rtx-5090", "RTX 5090"],
      ["rtx-5080", "RTX 5080"],
      ["rtx-5070-ti", "RTX 5070 Ti"],
      ["rtx-5070", "RTX 5070"],
      ["rtx-5060", "RTX 5060"],
      ["rtx-5050", "RTX 5050"],
      ["rtx-4090", "RTX 4090"],
      ["rtx-4080", "RTX 4080"],
      ["rtx-4070", "RTX 4070"],
      ["rtx-4060", "RTX 4060"],
      ["rtx-4050", "RTX 4050"],
      ["rtx-3080-ti", "RTX 3080 Ti"],
      ["rtx-3080", "RTX 3080"],
      ["rtx-3070-ti", "RTX 3070 Ti"],
      ["rtx-3070", "RTX 3070"],
      ["rtx-3060", "RTX 3060"],
      ["rtx-3050-ti", "RTX 3050 Ti"],
      ["rtx-3050", "RTX 3050"],
      ["rtx-2070-max-q", "RTX 2070 Max-Q"],
      ["rtx-2060", "RTX 2060"],
      ["rtx-2050", "RTX 2050"],
      ["gtx-1660-ti", "GTX 1660 Ti"],
      ["gtx-1650-max-q", "GTX 1650 Max Q"],
      ["gtx-1650", "GTX 1650"],
      ["mx570", "MX570"],
      ["mx550", "MX550"],
      ["mx450", "MX450"],
      ["mx350", "MX350"],
      ["mx330", "MX330"],
      ["mx130", "MX130"],
      ["rx-8060s", "RX 8060S"],
      ["rx-7700s", "RX 7700S"],
      ["rx-7600s", "RX 7600S"],
      ["rx-6800m", "RX 6800M"],
      ["rx-6600m", "RX 6600M"],
      ["rx-6550m", "RX 6550M"],
      ["rx-6500m", "RX 6500M"],
      ["intel-arc-8-cores", "Intel Arc 8-Cores"],
      ["intel-arc-7-cores", "Intel Arc 7-Cores"],
      ["intel-arc-4-cores", "Intel Arc 4-Cores"],
      ["a530m", "A530M"],
      ["a370m", "A370M"],
      ["amd-radeon", "AMD Radeon"],
      ["xe", "Intel Xe"],
    ].map(([slug, name]) => ({ slug, name, count: 0 })),
    cpu: [
      ["core-i9", "Core i9"],
      ["core-i7", "Core i7"],
      ["core-i5", "Core i5"],
      ["core-i3", "Core i3"],
      ["core-9", "Core 9"],
      ["core-7", "Core 7"],
      ["core-5", "Core 5"],
      ["core-3", "Core 3"],
      ["ultra-9", "Ultra 9"],
      ["ultra-7", "Ultra 7"],
      ["ultra-5", "Ultra 5"],
      ["ultra-3", "Ultra 3"],
      ["ryzen-ai-9", "Ryzen AI 9"],
      ["ryzen-ai-7", "Ryzen AI 7"],
      ["ryzen-ai-5", "Ryzen AI 5"],
      ["ryzen-9", "Ryzen 9"],
      ["ryzen-7", "Ryzen 7"],
      ["ryzen-5", "Ryzen 5"],
      ["ryzen-3", "Ryzen 3"],
      ["apple-m1", "Apple M1", TAX.processorName],
      ["apple-m2", "Apple M2", TAX.processorName],
      ["apple-m2-pro", "Apple M2 Pro", TAX.processorName],
      ["apple-m2-max", "Apple M2 Max", TAX.processorName],
      ["apple-m3", "Apple M3", TAX.processorName],
      ["apple-m3-pro", "Apple M3 Pro", TAX.processorName],
      ["apple-m3-max", "Apple M3 Max", TAX.processorName],
      ["m4", "Apple M4", TAX.processorName],
      ["m4-pro", "Apple M4 Pro", TAX.processorName],
      ["m4-max", "Apple M4 Max", TAX.processorName],
      ["apple-m5", "Apple M5", TAX.processorName],
      ["apple-m5-pro", "Apple M5 Pro", TAX.processorName],
      ["m5-max", "Apple M5 Max", TAX.processorName],
      ["m6", "Apple M6", TAX.processorName],
      ["snapdragon-x-elite", "Snapdragon X Elite"],
      ["snapdragon-x-plus", "Snapdragon X Plus"],
      ["snapdragon-x", "Snapdragon X"],
    ].map(([slug, name, taxonomy]) => ({
      slug,
      name,
      count: 0,
      ...(taxonomy ? { taxonomy } : {}),
    })),
    ram: RAM_SIZES.map((gb) => ({ slug: `${gb}gb`, name: `${gb}GB`, gb, count: 0 })),
    ssd: SSD_SIZES.map((gb) => ({
      slug: gb >= 1024 ? `${gb / 1024}tb` : `${gb}gb`,
      name: formatCapacity(gb),
      gb,
      count: 0,
    })),
    monitorSize: MONITOR_SIZE_STEPS.map((inch) => ({
      slug: String(inch).replace(".", "-"),
      name: String(inch),
      inch,
      count: 0,
    })),
  };

  function formatCapacity(gb) {
    if (gb >= 1024 && gb % 1024 === 0) return `${gb / 1024}TB`;
    return `${gb}GB`;
  }

  function sizeInGb(value) {
    const match = /^(\d+(?:\.\d+)?)\s*(GB|TB)$/i.exec(String(value == null ? "" : value).trim());
    if (!match) return null;
    const amount = Number(match[1]);
    if (!Number.isFinite(amount)) return null;
    return match[2].toUpperCase() === "TB" ? Math.round(amount * 1024) : Math.round(amount);
  }

  function attrTerm(product, taxonomy) {
    const attrs = product && product.attributes;
    if (!Array.isArray(attrs)) return "";
    const attr = attrs.find((item) => item && item.taxonomy === taxonomy);
    if (!attr || !Array.isArray(attr.terms) || !attr.terms.length) return "";
    const term = attr.terms[0];
    return term && term.name ? String(term.name).trim() : "";
  }

  function specsOf(product) {
    if (product && product.source === "rightech") return rightechSpecsOf(product);
    const gpuModel = attrTerm(product, TAX.gpuModel);
    const gpuType = attrTerm(product, TAX.gpuType);
    let gpu = gpuModel || gpuType;
    if (gpuModel && gpuType && gpuType.toLowerCase().includes(gpuModel.toLowerCase())) {
      gpu = gpuType;
    }

    const cpuSeries = attrTerm(product, TAX.cpuSeries);
    const cpuModel = attrTerm(product, TAX.cpuModel);
    let cpu = "";
    if (cpuSeries && cpuModel) {
      const seriesLower = cpuSeries.toLowerCase();
      const modelLower = cpuModel.toLowerCase();
      if (seriesLower === modelLower || seriesLower.includes(modelLower)) cpu = cpuSeries;
      else if (modelLower.includes(seriesLower)) cpu = cpuModel;
      else cpu = `${cpuSeries} ${cpuModel}`;
    } else {
      cpu = cpuSeries || cpuModel;
    }
    if (!cpu) {
      const processorName = attrTerm(product, TAX.processorName);
      if (processorName) cpu = processorName;
    }
    if (!cpu) {
      const cpuBrand = attrTerm(product, "pa_cpu-manufacturing-company");
      if (cpuBrand) cpu = cpuBrand;
    }

    const ram = attrTerm(product, TAX.ram);
    const ssd = attrTerm(product, TAX.ssd);
    const hdd = attrTerm(product, TAX.hdd);
    let storage = ssd ? `${ssd} SSD` : "";
    if (!storage && hdd && hdd !== "ندارد") storage = `${hdd} HDD`;

    const rawSize = attrTerm(product, TAX.monitorSize);
    const rawBrightness = attrTerm(product, TAX.brightness);

    return {
      gpu,
      cpu,
      ram,
      storage,
      size: rawSize ? inchLabel(rawSize) : "",
      brightness: rawBrightness ? brightnessLabel(rawBrightness) : "",
      resolution: resolutionOf(product),
    };
  }

  function resolutionOf(product) {
    for (const taxonomy of RESOLUTION_TAX) {
      const value = attrTerm(product, taxonomy);
      if (value) return value;
    }
    return "";
  }

  function latinDigits(value) {
    let out = "";
    for (const ch of String(value == null ? "" : value)) {
      const fa = FA_DIGITS.indexOf(ch);
      const ar = AR_DIGITS.indexOf(ch);
      if (fa > -1) out += fa;
      else if (ar > -1) out += ar;
      else out += ch;
    }
    return out;
  }

  function faNumber(value) {
    return Number(value).toLocaleString("fa-IR");
  }

  function inchLabel(value) {
    const amount = Number(latinDigits(value).replace(",", "."));
    if (!Number.isFinite(amount)) return String(value || "");
    return `${faNumber(amount)} اینچ`;
  }

  function brightnessLabel(value) {
    const raw = String(value == null ? "" : value).trim();
    if (!raw) return "";
    const match = /(\d+(?:\.\d+)?)/.exec(latinDigits(raw).replace(/,/g, ""));
    if (!match) return raw;
    const amount = Number(match[1]);
    if (!Number.isFinite(amount)) return raw;
    return `${faNumber(amount)} نیت`;
  }

  function gpuGroup(name) {
    if (/^RTX 50/i.test(name)) return { order: 1, label: "RTX 50" };
    if (/^RTX 40/i.test(name)) return { order: 2, label: "RTX 40" };
    if (/^RTX 30/i.test(name)) return { order: 3, label: "RTX 30" };
    if (/^RTX 2/i.test(name)) return { order: 4, label: "RTX 20" };
    if (/^GTX/i.test(name)) return { order: 5, label: "GTX" };
    if (/^MX/i.test(name)) return { order: 6, label: "MX" };
    if (/^(RX|AMD Radeon)/i.test(name)) return { order: 7, label: "AMD Radeon" };
    if (/^(Intel Arc|A\d{3}M)/i.test(name)) return { order: 8, label: "Intel Arc" };
    return { order: 9, label: "گرافیک مجتمع و سایر" };
  }

  function cpuGroup(name) {
    if (/^(Core|Ultra|Pentium|Celeron)/i.test(name)) return { order: 1, label: "Intel" };
    if (/^(Ryzen|Athlon)/i.test(name)) return { order: 2, label: "AMD" };
    if (/^(Apple|M\d)/i.test(name)) return { order: 3, label: "Apple" };
    if (/^(Snapdragon|Qualcomm)/i.test(name)) return { order: 4, label: "Qualcomm" };
    return { order: 5, label: "سایر" };
  }

  function modelNumber(name) {
    const match = String(name).match(/(\d{2,5})/);
    return match ? Number(match[1]) : -1;
  }

  function gpuSort(a, b) {
    const diff = modelNumber(b.label) - modelNumber(a.label);
    if (diff) return diff;
    return b.label.localeCompare(a.label);
  }

  function cpuRank(name) {
    const value = String(name).toLowerCase();
    const table = [
      [/^core i9/, 1],
      [/^core i7/, 2],
      [/^core i5/, 3],
      [/^core i3/, 4],
      [/^core 9/, 5],
      [/^core 7/, 6],
      [/^core 5/, 7],
      [/^core 3/, 8],
      [/^ultra 9/, 9],
      [/^ultra 7/, 10],
      [/^ultra 5/, 11],
      [/^ultra 3/, 12],
      [/^ryzen ai 9/, 20],
      [/^ryzen ai 7/, 21],
      [/^ryzen ai 5/, 22],
      [/^ryzen ai/, 23],
      [/^ryzen 9/, 24],
      [/^ryzen 7/, 25],
      [/^ryzen 5/, 26],
      [/^ryzen 3/, 27],
      [/^ryzen/, 28],
      [/^athlon/, 29],
      [/^apple/, 30],
      [/^snapdragon/, 31],
      [/^celeron/, 32],
      [/^pentium/, 33],
    ];
    for (const [pattern, rank] of table) {
      if (pattern.test(value)) return rank;
    }
    return 99;
  }

  function cpuSort(a, b) {
    const diff = cpuRank(a.label) - cpuRank(b.label);
    if (diff) return diff;
    return b.label.localeCompare(a.label);
  }

  function buildGroups(terms, metaFn, sortFn) {
    const groups = new Map();
    for (const term of terms) {
      if (!term || !term.slug || !term.name) continue;
      const meta = metaFn(term.name);
      if (!groups.has(meta.order)) {
        groups.set(meta.order, { label: meta.label, order: meta.order, items: [] });
      }
      groups.get(meta.order).items.push({ value: term.slug, label: term.name });
    }
    return [...groups.values()]
      .sort((a, b) => a.order - b.order)
      .map((group) => {
        group.items.sort(sortFn);
        return group;
      });
  }

  function fillSelect(select, groups, selected) {
    if (!select) return;
    const fragment = document.createDocumentFragment();
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "همه";
    fragment.appendChild(all);

    for (const group of groups) {
      if (!group.items.length) continue;
      const optgroup = document.createElement("optgroup");
      optgroup.label = group.label;
      for (const item of group.items) {
        const option = document.createElement("option");
        option.value = item.value;
        option.textContent = item.label;
        optgroup.appendChild(option);
      }
      fragment.appendChild(optgroup);
    }
    select.replaceChildren(fragment);
    const wanted = selected || "";
    if (wanted && !hasOption(select, wanted)) {
      const option = document.createElement("option");
      option.value = wanted;
      option.textContent = wanted;
      select.appendChild(option);
    }
    select.value = wanted && hasOption(select, wanted) ? wanted : "";
  }

  function hasOption(select, value) {
    return [...select.options].some((option) => option.value === value);
  }

  function fillSizeSelect(select, steps, selected) {
    if (!select) return;
    const fragment = document.createDocumentFragment();
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "همه";
    fragment.appendChild(all);
    for (const step of steps) {
      const option = document.createElement("option");
      option.value = String(step);
      option.textContent = `حداقل ${formatCapacity(step)}`;
      fragment.appendChild(option);
    }
    select.replaceChildren(fragment);
    select.value = selected && hasOption(select, String(selected)) ? String(selected) : "";
  }

  function fillMonitorSizeSelect(select, terms, selected) {
    if (!select) return;
    const list =
      Array.isArray(terms) && terms.length
        ? [...terms].sort((a, b) => Number(a.inch) - Number(b.inch))
        : FALLBACK_TERMS.monitorSize;
    const fragment = document.createDocumentFragment();
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "همه";
    fragment.appendChild(all);
    for (const term of list) {
      if (!term || !term.slug) continue;
      const option = document.createElement("option");
      option.value = term.slug;
      option.textContent = `${faNumber(term.inch != null ? term.inch : Number(term.name))} اینچ`;
      fragment.appendChild(option);
    }
    select.replaceChildren(fragment);
    const wanted = selected || "";
    if (wanted && !hasOption(select, wanted)) {
      const option = document.createElement("option");
      option.value = wanted;
      option.textContent = wanted;
      select.appendChild(option);
    }
    select.value = wanted && hasOption(select, wanted) ? wanted : "";
  }

  function populateFilters(elements, terms, selected) {
    const data = terms || FALLBACK_TERMS;
    const current = selected || {};
    fillSelect(elements.gpuFilter, buildGroups(data.gpu, gpuGroup, gpuSort), current.gpu);
    fillSelect(elements.cpuFilter, buildGroups(data.cpu, cpuGroup, cpuSort), current.cpu);
    fillSizeSelect(elements.ramFilter, RAM_STEPS, current.ram);
    fillSizeSelect(elements.ssdFilter, SSD_STEPS, current.ssd);
    fillMonitorSizeSelect(elements.monitorSizeFilter, data.monitorSize, current.monitorSize);
  }

  function readFilters(elements) {
    return {
      gpu: (elements.gpuFilter && elements.gpuFilter.value) || "",
      cpu: (elements.cpuFilter && elements.cpuFilter.value) || "",
      ram: (elements.ramFilter && elements.ramFilter.value) || "",
      ssd: (elements.ssdFilter && elements.ssdFilter.value) || "",
      monitorSize: (elements.monitorSizeFilter && elements.monitorSizeFilter.value) || "",
    };
  }

  function sanitizeFilters(value) {
    const source = value && typeof value === "object" ? value : {};
    const clean = (item) => (typeof item === "string" ? item : "");
    return {
      gpu: clean(source.gpu),
      cpu: clean(source.cpu),
      ram: clean(source.ram),
      ssd: clean(source.ssd),
      monitorSize: clean(source.monitorSize),
    };
  }

  function minSlugs(terms, minimumGb, fallback) {
    const list = Array.isArray(terms) && terms.length ? terms : fallback;
    return list
      .filter((term) => term && term.slug && Number.isFinite(Number(term.gb)))
      .filter((term) => Number(term.gb) >= minimumGb)
      .map((term) => term.slug);
  }

  function applyAttributeFilters(params, filters, terms, device) {
    const specs = sanitizeFilters(filters);
    const data = terms || FALLBACK_TERMS;
    const clauses = [];

    if (device === "monitor") {
      if (specs.monitorSize) {
        clauses.push({ attribute: TAX.monitorSize, slugs: [specs.monitorSize] });
      }
    } else {
      if (specs.gpu) clauses.push({ attribute: TAX.gpuModel, slugs: [specs.gpu] });
      if (specs.cpu) {
        const cpuTerm = (data.cpu || []).find((term) => term && term.slug === specs.cpu);
        const cpuTax = cpuTerm && cpuTerm.taxonomy ? cpuTerm.taxonomy : TAX.cpuSeries;
        clauses.push({ attribute: cpuTax, slugs: [specs.cpu] });
      }

      const ramMin = Number(specs.ram);
      if (ramMin > 0) {
        const slugs = minSlugs(data.ram, ramMin, FALLBACK_TERMS.ram);
        if (slugs.length) clauses.push({ attribute: TAX.ram, slugs });
      }

      const ssdMin = Number(specs.ssd);
      if (ssdMin > 0) {
        const slugs = minSlugs(data.ssd, ssdMin, FALLBACK_TERMS.ssd);
        if (slugs.length) clauses.push({ attribute: TAX.ssd, slugs });
      }
    }

    clauses.forEach((clause, index) => {
      params.set(`attributes[${index}][attribute]`, clause.attribute);
      for (const slug of clause.slugs) {
        params.append(`attributes[${index}][slug][]`, slug);
      }
      if (clause.slugs.length > 1) params.set(`attributes[${index}][operator]`, "in");
    });
  }

  function hasActiveFilters(filters) {
    const specs = sanitizeFilters(filters);
    return Boolean(specs.gpu || specs.cpu || specs.ram || specs.ssd || specs.monitorSize);
  }

  function filterSummary(selects, device) {
    const parts = [];
    const push = (select, label) => {
      if (!select || !select.value) return;
      const option = select.selectedOptions && select.selectedOptions[0];
      if (option) parts.push(`${label} ${option.textContent}`.trim());
    };
    if (device === "monitor") {
      push(selects.monitorSizeFilter, "سایز");
      return parts.join(" · ");
    }
    push(selects.gpuFilter, "گرافیک");
    push(selects.cpuFilter, "پردازنده");
    push(selects.ramFilter, "رم");
    push(selects.ssdFilter, "حافظه");
    return parts.join(" · ");
  }

  function sanitizeSource(value) {
    return value === "rightech" || value === "both" ? value : "afraa";
  }

  function sourceLabel(value) {
    return SOURCE_LABELS[sanitizeSource(value)];
  }

  function sourceNames(value) {
    const source = sanitizeSource(value);
    if (source === "both") return ["afraa", "rightech"];
    return [source];
  }

  function normText(value) {
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function compactText(value) {
    return normText(value).replace(/\s+/g, "");
  }

  function rightechCpuSlug(label) {
    const norm = normText(label);
    if (!norm) return "";
    if (RIGHTECH_PROCESSORS[norm]) return RIGHTECH_PROCESSORS[norm];
    const stripped = norm.replace(/^apple\s+/, "");
    if (RIGHTECH_PROCESSORS[stripped]) return RIGHTECH_PROCESSORS[stripped];
    if (RIGHTECH_PROCESSORS[`core ${stripped}`]) return RIGHTECH_PROCESSORS[`core ${stripped}`];
    const apple = /^m(\d+)(?:\s+(pro|max|ultra))?$/.exec(stripped);
    if (apple) return `m${apple[1]}`;
    return "";
  }

  function appleCpuTerm(label) {
    const match = /^(?:apple\s+)?m(\d+)(?:\s+(pro|max|ultra))?$/i.exec(normText(label));
    if (!match) return null;
    return { num: match[1], variant: (match[2] || "").toLowerCase() };
  }

  function appleCpuMatches(term, cpuValue) {
    const value = normText(cpuValue);
    if (!value) return false;
    const match = new RegExp(`(?:^|[^a-z0-9])m${term.num}(\\s+(pro|max|ultra))?(?![a-z0-9])`, "i").exec(value);
    if (!match) return false;
    const variant = normText(match[2] || "");
    return term.variant ? variant === term.variant : !variant;
  }

  function rightechCpuMatches(label, cpuValue, name) {
    const norm = normText(label);
    if (!norm) return true;
    const text = normText(`${cpuValue || ""} ${name || ""}`);
    if (text.includes(norm)) return true;
    const stripped = norm.replace(/^apple\s+/, "");
    if (stripped && text.includes(stripped)) return true;
    const core = norm.replace(/^core\s+/, "");
    return core !== norm && text.includes(core);
  }

  function rightechGpuSlug(label) {
    return RIGHTECH_GPUS[normText(label)] || "";
  }

  function rightechGpuMatches(label, gpuValue, name) {
    const needle = compactText(label);
    if (!needle) return true;
    const text = compactText(`${gpuValue || ""} ${name || ""}`);
    return text.includes(needle);
  }

  function rightechScreenSlug(value) {
    const amount = Number(latinDigits(value).replace("-", ".").replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) return "";
    if (amount === 24) return "24-اینج";
    return `${String(amount).replace(".", "-")}-اینچ`;
  }

  function rightechMinSlugs(table, minimumGb) {
    return table.filter(([gb]) => gb >= minimumGb).map(([, slug]) => slug);
  }

  function buildRightechParams(query, page, sortMode, terms) {
    const data = terms || FALLBACK_TERMS;
    const specs = sanitizeFilters(query && query.specs);
    const device = sanitizeDevice(query && query.device);
    const params = new URLSearchParams();
    params.set("per_page", String(RIGHTECH_PER_PAGE));
    params.set("page", String(Math.max(1, Number(page) || 1)));
    params.set("instock", "1");
    params.set("sort", sortMode === "price-desc" ? "price-desc" : "price-asc");
    if (device === "laptop") params.set("category", "laptop");
    else if (device === "monitor") params.set("category", "monitor");
    if (query && query.min != null) params.set("min_price", String(Math.round(query.min * 1e6)));
    if (query && query.max != null) params.set("max_price", String(Math.round(query.max * 1e6)));
    if (query && query.keyword) params.set("search", query.keyword);

    if (device === "laptop") {
      if (specs.cpu) {
        const term = (data.cpu || []).find((item) => item && item.slug === specs.cpu);
        const slug = rightechCpuSlug(term ? term.name : specs.cpu);
        if (slug) params.set("processor", slug);
      }
      if (specs.gpu) {
        const term = (data.gpu || []).find((item) => item && item.slug === specs.gpu);
        const slug = rightechGpuSlug(term ? term.name : specs.gpu);
        if (slug) params.set("gpu", slug);
      }
      const ramMin = Number(specs.ram);
      if (ramMin > 0) {
        const slugs = rightechMinSlugs(RIGHTECH_RAM, ramMin);
        if (slugs.length) params.set("ram", slugs.join(","));
      }
      const ssdMin = Number(specs.ssd);
      if (ssdMin > 0) {
        const slugs = rightechMinSlugs(RIGHTECH_STORAGE, ssdMin);
        if (slugs.length) params.set("storage", slugs.join(","));
      }
    } else if (device === "monitor" && specs.monitorSize) {
      const slug = rightechScreenSlug(specs.monitorSize);
      if (slug) params.set("screen", slug);
    }
    return params;
  }

  function rightechSpecMap(product) {
    const map = {};
    const list = Array.isArray(product && product.specs) ? product.specs : [];
    for (const item of list) {
      if (!item || !item.name) continue;
      map[String(item.name).trim()] = String(item.value == null ? "" : item.value).trim();
    }
    return map;
  }

  function rightechCpuFromTitle(name) {
    const text = String(name == null ? "" : name);
    const patterns = [
      /(?:Intel\s+)?Core\s+Ultra\s+[3579]\s+[A-Za-z0-9-]+/i,
      /(?:Intel\s+)?Core\s+[3579][-\s][A-Za-z0-9]+/i,
      /Core\s+i[3579][-\s][A-Za-z0-9]+/i,
      /\bi[3579][-\s]\d{4,5}[A-Z]*/i,
      /Ryzen\s+AI\s+(?:Max\+?\s*)?[3579][A-Za-z0-9-]*/i,
      /Ryzen\s+(?:Z\d\s+)?[3579]\s+(?:PRO\s+)?[A-Za-z0-9-]+/i,
    ];
    for (const pattern of patterns) {
      const match = pattern.exec(text);
      if (match) return match[0].replace(/\s+/g, " ").trim();
    }
    return "";
  }

  function rightechSpecsOf(product) {
    const map = rightechSpecMap(product);
    const rawCpu = map["پردازنده"] || "";
    let cpu = rightechCpuFromTitle(product && product.name) || rawCpu;
    if (/^m\d/i.test(cpu)) {
      if (!/^apple/i.test(cpu)) cpu = `Apple ${cpu}`;
    } else if (/^x\d/i.test(cpu)) {
      cpu = `Snapdragon ${cpu}`;
    }
    const storageRaw = map["حافظه"] || "";
    const storage =
      storageRaw && storageRaw !== "ندارد"
        ? /ssd|hdd/i.test(storageRaw)
          ? storageRaw
          : `${storageRaw} SSD`
        : "";
    const rawSize = map["اندازه صفحه"] || map["صفحه‌نمایش"] || map["اندازه صفحه نمایش"] || "";
    let size = "";
    if (rawSize) {
      const amount = Number(latinDigits(rawSize).replace(/[^0-9.]/g, ""));
      size = Number.isFinite(amount) && amount > 0 ? inchLabel(amount) : rawSize;
    }
    let brightness = "";
    for (const [name, value] of Object.entries(map)) {
      if (/روشنایی/.test(name) && value) {
        brightness = brightnessLabel(value);
        break;
      }
    }
    if (!brightness && product && product.brightness) brightness = brightnessLabel(product.brightness);
    let resolution = "";
    for (const [name, value] of Object.entries(map)) {
      if (/دقت|رزولوشن|resolution/i.test(name) && value) {
        resolution = String(value).trim();
        break;
      }
    }
    return {
      gpu: map["گرافیک"] || "",
      cpu,
      ram: map["حافظه رم"] || "",
      storage,
      size,
      brightness,
      resolution,
    };
  }

  function rightechIsLaptop(product) {
    const name = String((product && product.name) || "").trim();
    const cats = (Array.isArray(product && product.categories) ? product.categories : []).map((cat) =>
      String((cat && cat.name) || "").trim()
    );
    return (
      /^لپ[\s\u200c]*تاپ/.test(name) ||
      /^(macbook|laptop)/i.test(name) ||
      cats.some((cat) => /^لپ[\s\u200c]*تاپ/.test(cat))
    );
  }

  function rightechIsMonitor(product) {
    const name = String((product && product.name) || "").trim();
    const cats = (Array.isArray(product && product.categories) ? product.categories : []).map((cat) =>
      String((cat && cat.name) || "").trim()
    );
    return (
      /^مانیتور/.test(name) ||
      /^monitor/i.test(name) ||
      cats.some((cat) => /^مانیتور/.test(cat))
    );
  }

  function rightechMatchesDevice(product, device) {
    const wanted = sanitizeDevice(device);
    if (wanted === "all") return true;
    if (wanted === "laptop") return rightechIsLaptop(product);
    if (wanted === "monitor") return rightechIsMonitor(product);
    return !rightechIsLaptop(product) && !rightechIsMonitor(product);
  }

  function rightechProductOk(product, query, terms) {
    if (!product) return false;
    const wanted = sanitizeDevice(query && query.device);
    if (!rightechMatchesDevice(product, wanted)) return false;
    const specs = sanitizeFilters(query && query.specs);
    const data = terms || FALLBACK_TERMS;
    const map = rightechSpecMap(product);

    if (wanted === "laptop") {
      if (specs.cpu) {
        const term = (data.cpu || []).find((item) => item && item.slug === specs.cpu);
        const label = term ? term.name : specs.cpu;
        const apple = appleCpuTerm(label);
        if (apple) {
          if (!appleCpuMatches(apple, map["پردازنده"] || "")) return false;
        } else if (!rightechCpuSlug(label)) {
          if (!rightechCpuMatches(label, map["پردازنده"] || "", product.name)) return false;
        }
      }
      if (specs.gpu) {
        const term = (data.gpu || []).find((item) => item && item.slug === specs.gpu);
        const label = term ? term.name : specs.gpu;
        if (!rightechGpuSlug(label)) {
          if (!rightechGpuMatches(label, map["گرافیک"] || "", product.name)) return false;
        }
      }
    }
    return true;
  }

  function rightechImage(product) {
    const image = product && product.images && product.images[0];
    return String((image && (image.thumbnail || image.src)) || "");
  }

  function normalizeRightechProduct(product) {
    if (!product) return null;
    const path = String(product.url || "");
    const permalink = /^https?:\/\//i.test(path)
      ? path
      : `${RIGHTECH_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
    const price = Number(product.price) || 0;
    const regular = Number(product.regular_price) || 0;
    return {
      id: `rt-${product.id}`,
      source: "rightech",
      name: product.name || "",
      permalink,
      is_in_stock: product.stock_status === "instock",
      images: [{ thumbnail: rightechImage(product) }],
      prices: {
        price: String(price),
        regular_price: String(regular),
        price_range: null,
      },
      specs: Array.isArray(product.specs)
        ? product.specs.map((item) => ({ name: item && item.name, value: item && item.value }))
        : [],
      categories: Array.isArray(product.categories)
        ? product.categories.map((item) => ({ slug: item && item.slug, name: item && item.name }))
        : [],
      brightness: product.brightness || "",
    };
  }

  function readBrightnessCache() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(BRIGHTNESS_CACHE_KEY, (values) => {
          const map = values && values[BRIGHTNESS_CACHE_KEY];
          resolve(map && typeof map === "object" ? map : {});
        });
      } catch (err) {
        resolve({});
      }
    });
  }

  async function writeBrightnessCache(url, value) {
    try {
      const map = await readBrightnessCache();
      const now = Date.now();
      const next = {};
      for (const [key, entry] of Object.entries(map)) {
        if (entry && now - entry.time < CACHE_TTL && key !== url) next[key] = entry;
      }
      next[url] = { time: now, value };
      const keys = Object.keys(next);
      if (keys.length > 80) {
        keys.sort((a, b) => (next[a].time || 0) - (next[b].time || 0));
        for (const key of keys.slice(0, keys.length - 80)) delete next[key];
      }
      await new Promise((resolve) => {
        try {
          chrome.storage.local.set({ [BRIGHTNESS_CACHE_KEY]: next }, resolve);
        } catch (err) {
          resolve();
        }
      });
    } catch (err) {
      /* cache is optional */
    }
  }

  function extractBrightnessFromHtml(html) {
    if (!html) return "";
    let text = String(html)
      .replace(/\\u003c/gi, "<")
      .replace(/\\u003e/gi, ">")
      .replace(/\\u0026/gi, "&")
      .replace(/\\u002f/gi, "/")
      .replace(/\\"/g, '"')
      .replace(/\\n/g, " ");
    text = latinDigits(text);
    let match = /روشنایی[^0-9]{0,80}?(\d+(?:[.,]\d+)?)\s*نیت/.exec(text);
    if (!match) match = /brightness[^0-9]{0,40}(\d+(?:[.,]\d+)?)\s*nits?/i.exec(text);
    if (!match) return "";
    const amount = Number(match[1].replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) return "";
    return `${faNumber(amount)} نیت`;
  }

  async function loadRightechBrightness(url) {
    if (!url) return "";
    const cache = await readBrightnessCache();
    const hit = cache[url];
    if (hit && Date.now() - hit.time < CACHE_TTL && typeof hit.value === "string") return hit.value;
    if (brightnessPending.has(url)) return brightnessPending.get(url);
    const task = (async () => {
      try {
        const response = await fetch(url, { headers: { Accept: "text/html" } });
        if (!response.ok) return "";
        const html = await response.text();
        const label = extractBrightnessFromHtml(html);
        await writeBrightnessCache(url, label);
        return label;
      } catch (err) {
        return "";
      }
    })();
    brightnessPending.set(url, task);
    try {
      return await task;
    } finally {
      brightnessPending.delete(url);
    }
  }

  async function cachedRightechJson(url) {
    const map = await readResultCache();
    const hit = map[url];
    if (hit && hit.data && Date.now() - hit.time < RESULT_CACHE_TTL) return hit.data;
    if (inFlight.has(url)) return inFlight.get(url);
    const task = (async () => {
      const response = await fetch(url, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`پاسخ سرور: ${response.status}`);
      const data = await response.json();
      const products = Array.isArray(data && data.products)
        ? data.products.map(normalizeRightechProduct).filter(Boolean)
        : [];
      const result = {
        products,
        total: Number(data && data.total) || products.length,
        pages: Number(data && data.pages) || 0,
      };
      await saveResultCache(url, result);
      return result;
    })();
    inFlight.set(url, task);
    try {
      return await task;
    } finally {
      inFlight.delete(url);
    }
  }

  function readCache() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(CACHE_KEY, (values) => {
          const cached = values && values[CACHE_KEY];
          resolve(cached && cached.data ? cached : null);
        });
      } catch (err) {
        resolve(null);
      }
    });
  }

  function writeCache(data) {
    try {
      chrome.storage.local.set({ [CACHE_KEY]: { time: Date.now(), data } });
    } catch (err) {
      /* cache is optional */
    }
  }

  async function fetchTerms(attributeId) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(
        `${API_BASE}/products/attributes/${attributeId}/terms?per_page=100`,
        {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        }
      );
      if (!response.ok) throw new Error(`پاسخ سرور: ${response.status}`);
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    } finally {
      clearTimeout(timer);
    }
  }

  function normalizeTerms(raw) {
    const toTerm = (term) => ({
      name: String((term && term.name) || "").trim(),
      slug: String((term && term.slug) || "").trim(),
      count: Number(term && term.count) || 0,
    });
    const plain = (list) => (Array.isArray(list) ? list : []).map(toTerm).filter((term) => term.name && term.slug);
    const sized = (list) =>
      plain(list)
        .map((term) => ({ ...term, gb: sizeInGb(term.name) }))
        .filter((term) => term.gb != null)
        .sort((a, b) => a.gb - b.gb);

    const cpuSeries = plain(raw && raw.cpu).map((term) => ({ ...term, taxonomy: TAX.cpuSeries }));
    const appleByLabel = new Map();
    for (const term of plain(raw && raw.processorName)) {
      if (!/^(apple\b|m\d)/i.test(term.name)) continue;
      const name = /^apple\b/i.test(term.name) ? term.name : `Apple ${term.name}`;
      const key = name.toLowerCase();
      const item = { ...term, name, taxonomy: TAX.processorName };
      const previous = appleByLabel.get(key);
      if (!previous || (item.count || 0) > (previous.count || 0)) appleByLabel.set(key, item);
    }
    const cpuApple = [...appleByLabel.values()];
    const appleSlugs = new Set(cpuApple.map((term) => term.slug));
    const cpu = [...cpuSeries.filter((term) => !appleSlugs.has(term.slug)), ...cpuApple];

    const monitorSize = plain(raw && raw.monitorSize)
      .map((term) => ({ ...term, inch: Number(String(term.name).replace(",", ".")) }))
      .filter((term) => Number.isFinite(term.inch))
      .sort((a, b) => a.inch - b.inch);

    return {
      gpu: plain(raw && raw.gpu),
      cpu,
      ram: sized(raw && raw.ram),
      ssd: sized(raw && raw.ssd),
      monitorSize,
    };
  }

  let pending = null;

  async function loadTermsInner() {
    const cached = await readCache();
    if (cached && Date.now() - cached.time < CACHE_TTL) return cached.data;

    try {
      const [gpu, cpu, processorName, ram, ssd, monitorSize] = await Promise.all([
        fetchTerms(ATTRIBUTE_IDS.gpu),
        fetchTerms(ATTRIBUTE_IDS.cpu),
        fetchTerms(ATTRIBUTE_IDS.processorName),
        fetchTerms(ATTRIBUTE_IDS.ram),
        fetchTerms(ATTRIBUTE_IDS.ssd),
        fetchTerms(ATTRIBUTE_IDS.monitorSize),
      ]);
      const data = normalizeTerms({ gpu, cpu, processorName, ram, ssd, monitorSize });
      if (
        !data.gpu.length ||
        !data.cpu.length ||
        !data.ram.length ||
        !data.ssd.length ||
        !data.monitorSize.length
      ) {
        return cached && cached.data ? cached.data : FALLBACK_TERMS;
      }
      writeCache(data);
      return data;
    } catch (err) {
      if (cached && cached.data) return cached.data;
      return FALLBACK_TERMS;
    }
  }

  function loadTerms() {
    if (!pending) {
      pending = loadTermsInner().finally(() => {
        pending = null;
      });
    }
    return pending;
  }

  function sanitizeDevice(value) {
    return value === "monitor" || value === "other" || value === "all" ? value : "laptop";
  }

  function deviceLabel(value) {
    return DEVICE_LABELS[sanitizeDevice(value)];
  }

  function matchesDevice(product, device) {
    const wanted = sanitizeDevice(device);
    if (wanted !== "other") return true;
    const categories = Array.isArray(product && product.categories) ? product.categories : [];
    const slugs = categories.map((item) => String((item && item.slug) || "").toLowerCase());
    return !slugs.includes("laptop") && !slugs.includes("monitor");
  }

  function slimProduct(product) {
    const prices = (product && product.prices) || {};
    const image = product && product.images && product.images[0];
    const keptTaxonomies = new Set([
      ...Object.values(TAX),
      ...RESOLUTION_TAX,
      "pa_cpu-manufacturing-company",
    ]);
    const attributes = Array.isArray(product && product.attributes)
      ? product.attributes
          .filter((attr) => attr && keptTaxonomies.has(attr.taxonomy))
          .map((attr) => ({
            taxonomy: attr.taxonomy,
            terms: Array.isArray(attr.terms)
              ? attr.terms.slice(0, 1).map((term) => ({ name: term && term.name }))
              : [],
          }))
      : [];
    const categories = Array.isArray(product && product.categories)
      ? product.categories.map((cat) => ({ slug: cat && cat.slug }))
      : [];
    return {
      id: product.id,
      name: product.name,
      permalink: product.permalink,
      is_in_stock: product.is_in_stock,
      images: image ? [{ thumbnail: image.thumbnail || image.src || "" }] : [],
      prices: {
        price: prices.price,
        regular_price: prices.regular_price,
        price_range: prices.price_range
          ? { min_amount: prices.price_range.min_amount, max_amount: prices.price_range.max_amount }
          : null,
      },
      attributes,
      categories,
    };
  }

  function readResultCache() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(RESULT_CACHE_KEY, (values) => {
          const map = values && values[RESULT_CACHE_KEY];
          resolve(map && typeof map === "object" ? map : {});
        });
      } catch (err) {
        resolve({});
      }
    });
  }

  async function saveResultCache(url, list) {
    try {
      const map = await readResultCache();
      const now = Date.now();
      const next = {};
      for (const [key, entry] of Object.entries(map)) {
        if (entry && entry.data && now - entry.time < RESULT_CACHE_TTL) next[key] = entry;
      }
      next[url] = { time: now, data: list };
      const keys = Object.keys(next);
      if (keys.length > RESULT_CACHE_LIMIT) {
        keys.sort((a, b) => (next[a].time || 0) - (next[b].time || 0));
        for (const key of keys.slice(0, keys.length - RESULT_CACHE_LIMIT)) delete next[key];
      }
      await new Promise((resolve) => {
        try {
          chrome.storage.local.set({ [RESULT_CACHE_KEY]: next }, resolve);
        } catch (err) {
          resolve();
        }
      });
    } catch (err) {
      /* cache is optional */
    }
  }

  /** Fetch JSON and keep product pages in local storage for 12 hours. */
  async function cachedJson(url, options) {
    const map = await readResultCache();
    const hit = map[url];
    if (hit && hit.data && Date.now() - hit.time < RESULT_CACHE_TTL) return hit.data;

    if (inFlight.has(url)) return inFlight.get(url);
    const task = (async () => {
      const response = await fetch(url, options || { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`پاسخ سرور: ${response.status}`);
      const data = await response.json();
      if (Array.isArray(data)) await saveResultCache(url, data.map(slimProduct));
      return data;
    })();
    inFlight.set(url, task);
    try {
      return await task;
    } finally {
      inFlight.delete(url);
    }
  }

  window.AfraSpecs = {
    TAX,
    sanitizeDevice,
    deviceLabel,
    matchesDevice,
    cachedJson,
    FALLBACK_TERMS,
    specsOf,
    populateFilters,
    readFilters,
    sanitizeFilters,
    applyAttributeFilters,
    hasActiveFilters,
    filterSummary,
    loadTerms,
    formatCapacity,
    RIGHTECH_API,
    RIGHTECH_PER_PAGE,
    sanitizeSource,
    sourceLabel,
    sourceNames,
    buildRightechParams,
    rightechProductOk,
    rightechMatchesDevice,
    normalizeRightechProduct,
    cachedRightechJson,
    loadRightechBrightness,
    extractBrightnessFromHtml,
    rightechScreenSlug,
    rightechCpuSlug,
    rightechSpecsOf,
  };
})();

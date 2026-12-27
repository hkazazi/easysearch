(() => {
  "use strict";

  const DEFAULT_REF = "binosha";
  const CARD_SELECTOR =
    "li.product, .product-card, .homa-pcard, [data-product], article.product, .product-item, .product-grid-item";
  const LINK_SELECTOR = 'a[href*="/product/"]';
  const PRODUCT_PATH = /^\/product\/[^/?#]+\/?$/i;
  const ICON =
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/></svg>';
  const CHECK_ICON =
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

  let refCode = DEFAULT_REF;

  function sanitizeRef(value) {
    const clean = String(value == null ? "" : value).trim().replace(/[^A-Za-z0-9_-]/g, "");
    return clean || DEFAULT_REF;
  }

  function refLink(href) {
    try {
      const url = new URL(href, location.origin);
      url.search = "";
      url.hash = "";
      if (!url.pathname.endsWith("/")) url.pathname += "/";
      url.searchParams.set("ref", refCode);
      return url.toString();
    } catch (err) {
      return href;
    }
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      /* fall back below */
    }
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.cssText =
        "position:fixed;top:0;left:0;opacity:0;pointer-events:none;width:1px;height:1px;";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch (err) {
      return false;
    }
  }

  function flash(button, ok) {
    if (button.dataset.timer) clearTimeout(Number(button.dataset.timer));
    const original = button.dataset.label;
    button.classList.toggle("afra-ref-btn--done", ok);
    button.classList.toggle("afra-ref-btn--fail", !ok);
    button.innerHTML =
      (ok ? CHECK_ICON : ICON) + "<span>" + (ok ? "کپی شد" : "کپی نشد") + "</span>";
    button.dataset.timer = String(
      setTimeout(() => {
        button.classList.remove("afra-ref-btn--done", "afra-ref-btn--fail");
        button.innerHTML = ICON + "<span>" + original + "</span>";
      }, 1600)
    );
  }

  function addButton(card, anchor) {
    if (!card || card.querySelector(":scope > .afra-ref-row")) return;

    const row = document.createElement("div");
    row.className = "afra-ref-row";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "afra-ref-btn";
    button.dataset.label = "کپی لینک";
    button.title = "کپی لینک محصول با کد رفرال";
    button.innerHTML = ICON + "<span>کپی لینک</span>";

    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const href = anchor.getAttribute("href");
      if (!href) return;
      copyText(refLink(href)).then((ok) => flash(button, ok));
    });

    row.appendChild(button);
    card.appendChild(row);
  }

  function scan() {
    const anchors = document.querySelectorAll(LINK_SELECTOR);
    for (const anchor of anchors) {
      if (anchor.dataset.afraRef === "1") continue;
      let url;
      try {
        url = new URL(anchor.getAttribute("href"), location.origin);
      } catch (err) {
        continue;
      }
      if (url.hostname.replace(/^www\./, "") !== "afraa.shop") continue;
      if (!PRODUCT_PATH.test(url.pathname)) continue;
      if (anchor.closest(".afra-ref-row")) continue;

      const card = anchor.closest(CARD_SELECTOR);
      if (!card) continue;

      anchor.dataset.afraRef = "1";
      if (card.dataset.afraRef === "1") continue;
      card.dataset.afraRef = "1";
      addButton(card, anchor);
    }
  }

  let pending = null;
  function scheduleScan() {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      scan();
    }, 250);
  }

  chrome.storage.sync.get({ refCode: DEFAULT_REF }, (values) => {
    refCode = sanitizeRef(values.refCode);
    scan();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.refCode) {
      refCode = sanitizeRef(changes.refCode.newValue);
    }
  });

  scan();
  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("popstate", scheduleScan);
})();

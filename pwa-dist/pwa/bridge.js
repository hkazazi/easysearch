"use strict";

/**
 * Bridge between the browser-extension code (shared/specs.js, results/results.js)
 * and a normal web page: a localStorage-backed chrome.storage shim and a fetch
 * rewrite that sends afraa/rightech requests through the same-origin proxy.
 */
(() => {
  const PREFIX = "afraaPwa:";
  const API_HOSTS = /^https:\/\/(www\.)?(afraa\.shop|rightech\.ir)\//i;

  function readAll() {
    const values = {};
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(PREFIX)) continue;
        const name = key.slice(PREFIX.length);
        try {
          values[name] = JSON.parse(localStorage.getItem(key));
        } catch (err) {
          /* skip broken entry */
        }
      }
    } catch (err) {
      /* storage unavailable */
    }
    return values;
  }

  function storageArea() {
    return {
      get(keys, callback) {
        const all = readAll();
        const out = {};
        try {
          if (typeof keys === "string") {
            if (Object.prototype.hasOwnProperty.call(all, keys)) out[keys] = all[keys];
          } else if (keys && typeof keys === "object") {
            for (const [key, fallback] of Object.entries(keys)) {
              out[key] = Object.prototype.hasOwnProperty.call(all, key) ? all[key] : fallback;
            }
          } else {
            Object.assign(out, all);
          }
          // In the hosted PWA the afraa proxy only answers from inside Iran,
          // so start with both shops to show rightech results out of the box.
          if (!Object.prototype.hasOwnProperty.call(all, "source")) out.source = "both";
        } catch (err) {
          /* ignore */
        }
        if (typeof callback === "function") callback(out);
      },
      set(items, callback) {
        try {
          for (const [key, value] of Object.entries(items || {})) {
            localStorage.setItem(PREFIX + key, JSON.stringify(value));
          }
        } catch (err) {
          /* quota exceeded: cache is optional */
        }
        if (typeof callback === "function") callback();
      },
      remove(key, callback) {
        try {
          localStorage.removeItem(PREFIX + key);
        } catch (err) {
          /* ignore */
        }
        if (typeof callback === "function") callback();
      },
    };
  }

  if (!window.chrome || !window.chrome.storage) {
    const area = storageArea();
    window.chrome = Object.assign(window.chrome || {}, {
      storage: { local: area, sync: area },
    });
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    let url = "";
    if (typeof input === "string") url = input;
    else if (input && typeof input.url === "string") url = input.url;
    if (API_HOSTS.test(url)) {
      const target = `/api/proxy?url=${encodeURIComponent(url)}`;
      const options = Object.assign({}, init || {});
      if (input && typeof input !== "string" && input.method && !options.method) options.method = input.method;
      return realFetch(target, options).then((response) => {
        if (response.headers.get("x-proxy-error") === "afraa-region") {
          throw new Error(
            "افراشاپ به سرورهای خارج از ایران جواب نمی‌دهد. فروشگاه را روی «رایتک» بگذارید یا نسخهٔ محلی را روی رایانه اجرا کنید."
          );
        }
        return response;
      });
    }
    return realFetch(input, init);
  };
})();

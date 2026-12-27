"use strict";

/* Register the service worker and run the default search on first open. */
(() => {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* offline support is optional */
      });
    });
  }

  window.addEventListener("load", () => {
    setTimeout(() => {
      const grid = document.getElementById("grid");
      const button = document.getElementById("searchBtn");
      if (!grid || !button) return;
      if (grid.children.length) return;
      if (button.disabled) return;
      const status = document.getElementById("status");
      if (status && status.classList.contains("error")) return;
      button.click();
    }, 800);
  });
})();

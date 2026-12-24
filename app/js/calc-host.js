/* BenchSide: hosts the v2 calculator screen (calc-ui.js) in an isolated shadow root, so its own styles and the app's never touch.
 * Two roots: one for the screen itself, and one fixed layer for its sheets, pop-ups and toasts (drawn above the app's bottom bar).
 * The look of those comes from calc-skin.js (the v2 stylesheet, unchanged apart from :root -> :host and the page chrome dropped).
 * BenchCalcHost.mount(root, { esc, pref, setPref, haptic, guide }) */
(function (root) {
  "use strict";
  const CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  let layerHost = null, lyr = null, toastBox = null, from = null, toastT = 0, bound = false, back = null;
  const hosts = new Set();
  const theme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const syncTheme = () => hosts.forEach(h => { if (h.isConnected) h.setAttribute("data-theme", theme()); else hosts.delete(h); });
  const deepActive = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };

  function ensureLayer() {
    if (layerHost && layerHost.isConnected) return lyr;
    layerHost = document.createElement("div"); layerHost.id = "bcLayer";
    layerHost.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;z-index:85";
    const sr = layerHost.attachShadow({ mode: "open" });
    sr.innerHTML = `<style>${root.BENCH_CALC_CSS || ""}</style><div class="lyr" id="lyr"></div><div id="toastHost"></div>`;
    document.body.appendChild(layerHost); hosts.add(layerHost); syncTheme();
    lyr = sr.getElementById("lyr"); toastBox = sr.getElementById("toastHost");
    if (!bound) {
      bound = true;
      new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      document.addEventListener("keydown", e => { if (e.key === "Escape" && lyr && lyr.querySelector(".sheetbg")) { e.stopImmediatePropagation(); closeSheet(); } }, true);
      addEventListener("hashchange", () => { back = null; if (lyr) { lyr.innerHTML = ""; toastBox.innerHTML = ""; } });
    }
    return lyr;
  }
  function openSheet(html, opts = {}) {
    const L = ensureLayer(); closeSheet(); from = deepActive();
    const bg = document.createElement("div"); bg.className = "sheetbg";
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1" aria-label="${esc(opts.label || "Options")}"><div class="grab" aria-hidden="true"></div>${html}</div>`;
    bg.addEventListener("click", e => { if (e.target === bg || e.target.closest("[data-sheet-close]")) closeSheet(); });
    L.appendChild(bg); if (root.BSBack) back = BSBack.open(() => { back = null; closeSheet(); }); const sh = bg.firstChild; sh.focus({ preventScroll: true }); return sh;
  }
  function closeSheet() {
    const bg = lyr && lyr.querySelector(".sheetbg"); if (!bg) return; bg.remove(); if (back) { const done = back; back = null; done(); }
    if (from && from.isConnected) from.focus({ preventScroll: true }); from = null;
  }
  function toast(msg, action, fn) {
    ensureLayer();
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    toastBox.innerHTML = `<div class="toast" role="status"><div class="grow">${esc(msg)}</div><button type="button" id="toastBtn">${esc(action || "OK")}</button></div>`;
    toastBox.querySelector("#toastBtn").onclick = () => { toastBox.innerHTML = ""; if (fn) fn(); };
    clearTimeout(toastT); toastT = setTimeout(() => { toastBox.innerHTML = ""; }, fn ? 7000 : 2600);
  }
  const sheetHead = (title, sub) => {
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    return `<div class="shd"><div><h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ""}</div><button type="button" class="cl" data-sheet-close aria-label="Close">${CLOSE}</button></div>`;
  };

  function mount(slot, H) {
    if (!root.BenchCalcUI) { slot.innerHTML = '<div class="card">The calculator could not load. Reload the app and try again.</div>'; return null; }
    slot.innerHTML = ""; const host = document.createElement("div"); host.id = "calcShell"; host.className = "calcshell"; slot.appendChild(host);
    const sr = host.attachShadow({ mode: "open" });
    sr.innerHTML = `<style>${root.BENCH_CALC_CSS || ""}</style><style>.sci .keys{--rh:var(--fit-rh)!important}.sci:not(.m-base) .screen{flex:1 1 var(--fit-scr);min-height:var(--fit-scr)}.dock{display:none}@media (min-width:760px){.row{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:20px;align-items:stretch;padding:0 16px}.dock{display:block;position:relative;min-width:0;overflow:auto;max-height:calc(100vh - 110px);background:var(--card);border:2px solid var(--line);border-radius:22px;padding:14px 16px;margin-top:12px;box-sizing:border-box}}</style><div class="row"><div class="bcw"><div id="calcHost"></div></div><aside class="dock" id="dock" aria-label="History"></aside></div>`;
    hosts.add(host); syncTheme(); ensureLayer();
    const fit = () => { // fill the space between the app's header and bottom bar, as the v2 page does
      if (!host.isConnected) return; const top = BSFit.rect(host).top + scrollY, bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 64;
      const room = Math.round(BSFit.h() - top - bar - 2); host.style.minHeight = Math.max(420, room) + "px";
      // the scientific keypad: nine rows and the screen share what is left, so the last row is never under the bottom bar
      const b = sr.querySelector(".bc.sci .bar"), left = room - (b ? b.offsetHeight : 42) - 50, scr = Math.max(100, Math.min(132, left - 9 * 45)), rh = Math.max(38, Math.min(66, (left - scr) / 9));
      host.style.setProperty("--fit-scr", Math.floor(scr) + "px"); host.style.setProperty("--fit-rh", rh.toFixed(1) + "px");
    };
    const api = root.BenchCalcUI.mount(sr.getElementById("calcHost"), {
      $: (s, r = document) => r.querySelector(s), esc: H.esc, pref: H.pref, setPref: H.setPref, haptic: H.haptic,
      openSheet, closeSheet, sheetHead, toast, layer: () => ensureLayer(), guide: H.guide
    });
    fit(); requestAnimationFrame(fit); addEventListener("resize", fit); sr.addEventListener("click", () => requestAnimationFrame(fit));
    const dock = sr.getElementById("dock"), show = () => { if (host.isConnected) api.dock(dock); }; requestAnimationFrame(show); addEventListener("resize", show);
    return api;
  }
  root.BenchCalcHost = { mount, openSheet, closeSheet, toast, sheetHead };
})(window);

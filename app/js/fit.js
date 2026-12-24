/* One look on every phone. The app is drawn on a page 390 units wide and that page is fitted to the screen, so lines break in the same places and
   the spacing is the same on all of them. A taller phone shows more of the page, nothing else. Tablets and computers keep their real width.
   Also here: Settings > Text size (everything a step bigger or smaller) and Settings > Font.
   Runs in the head, before anything is drawn. A phone's browser and the Android app are fitted with the viewport tag; a frame or a computer,
   where that tag does nothing, with CSS zoom. */
(function () {
  "use strict";
  const DESIGN = 390, PHONE = 480, html = document.documentElement, meta = document.querySelector('meta[name="viewport"]');
  const SIZES = [["small", "Small", 0.92], ["normal", "Normal", 1], ["large", "Large", 1.12], ["xl", "Extra large", 1.25]];
  const FONTS = [["figtree", "Figtree", "The one BenchSide was drawn with"], ["atkinson-hyperlegible-next", "Atkinson", "Made for easy reading"], ["nunito", "Nunito", "Round and soft"], ["ibm-plex-sans", "Plex", "Plain and technical"], ["newsreader", "Newsreader", "Book headings, everything else in Figtree"]];
  const pref = (k, d) => { try { const v = JSON.parse(localStorage.getItem("benchside." + k)); return v == null ? d : v; } catch (e) { return d; } };
  const size = () => SIZES.find(s => s[0] === pref("textSize", "normal")) || SIZES[1], font = () => FONTS.find(f => f[0] === pref("font", "figtree")) || FONTS[0];
  let TAG = window.top === window && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) && !!meta;
  const vv = window.visualViewport;
  /** The screen's own width in ordinary units, whatever the page has been fitted to. The keyboard does not change it. */
  const raw = () => (TAG && vv ? vv.width * vv.scale : window.innerWidth);
  let was = "", k = 1;
  function fit() {
    const w = raw(); if (!(w > 0)) return;
    const next = (w < PHONE ? Math.max(0.78, w / DESIGN) : 1) * size()[2], key = Math.round(w) + "|" + next.toFixed(4); if (key === was) return; was = key; k = next;
    if (TAG) { const s = k.toFixed(5); meta.setAttribute("content", `width=${Math.round(w / k)},initial-scale=${s},minimum-scale=${s},maximum-scale=${s},user-scalable=no,viewport-fit=cover`); }
    else html.style.zoom = Math.abs(k - 1) < 0.002 ? "" : k.toFixed(4);
    units(); window.dispatchEvent(new Event("bs-fit"));
  }
  // --vw and --vh: a hundredth of what is really seen. --sat, --sab: the status bar and the swipe area keep their real size.
  function units() {
    const z = TAG ? 1 : k; if (z === 1) { html.style.removeProperty("--vw"); html.style.removeProperty("--vh"); } else { html.style.setProperty("--vw", window.innerWidth / z / 100 + "px"); html.style.setProperty("--vh", window.innerHeight / z / 100 + "px"); }
    html.style.setProperty("--vs", k.toFixed(4));
  }
  function face() {
    const id = font()[0]; let st = document.getElementById("bsFont"); html.style[id === "newsreader" ? "setProperty" : "removeProperty"]("--f-head", '"Newsreader",Georgia,serif');
    if (id === "figtree") { if (st) st.remove(); return; }
    if (!st) { st = document.createElement("style"); st.id = "bsFont"; document.head.appendChild(st); }
    const at = window.BENCHSIDE_FONTS ? w => window.BENCHSIDE_FONTS(id, w) : w => `fonts/${id}-latin-${w}-normal.woff2`; // every screen asks for "Figtree"; this answers with the font you picked
    st.textContent = [400, 500, 600, 700].map(w => `@font-face{font-family:"${id === "newsreader" ? "Newsreader" : "Figtree"}";font-style:normal;font-weight:${w};font-display:swap;src:url("${at(w)}") format("woff2")}`).join("");
  }
  const put = (key, v) => { try { localStorage.setItem("benchside." + key, JSON.stringify(v)); } catch (e) { /* storage is off */ } };
  window.BSFit = { SIZES, FONTS, size: () => size()[0], font: () => font()[0], scale: () => k, zoom: () => (TAG ? 1 : k),
    /** Where something is, and how big the window is, in the units a style uses. They differ only while CSS zoom does the fitting. */
    rect(e) { const q = e.getBoundingClientRect(), z = TAG ? 1 : k; return { left: q.left / z, right: q.right / z, top: q.top / z, bottom: q.bottom / z, width: q.width / z, height: q.height / z }; },
    w: () => window.innerWidth / (TAG ? 1 : k), h: () => window.innerHeight / (TAG ? 1 : k), setSize(id) { put("textSize", id); was = ""; fit(); }, setFont(id) { put("font", id); face(); } };
  fit(); face();
  // a WebView that doesn't follow the tag: use CSS zoom there instead
  if (TAG) window.addEventListener("load", () => setTimeout(() => {
    if (Math.abs(k - 1) < 0.01 || Math.abs(document.documentElement.clientWidth - raw() / k) < 6) return;
    TAG = false; meta.setAttribute("content", "width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"); was = ""; setTimeout(fit, 60);
  }, 400));
  const again = () => { fit(); units(); };
  window.addEventListener("resize", again); if (vv) vv.addEventListener("resize", again); window.addEventListener("orientationchange", () => setTimeout(again, 120));
  document.addEventListener("DOMContentLoaded", face); // after the app's own font list, so that this one wins
})();

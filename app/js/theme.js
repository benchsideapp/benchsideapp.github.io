/* BenchSide colours: the liquid, the buttons and the app icon follow one choice in Settings, named after lab dyes.
 * Loaded before the page is drawn. BSTheme.set(id) changes everything at once; the dark greys are in index.html.
 * scripts/make_icons.py and scripts/android/patch_icons.py read THEMES from this file, so keep one theme per line. */
(function () {
  "use strict";
  const THEMES = [
    { id: "amber", name: "Agar", amb: "#F2BE62", pale: "#F8D9A2", acc: "#965A0B", glow: ["#C67C1A", "#A9660F", "#8A4F08"] },
    { id: "phenol", name: "Phenol red", amb: "#F6A48E", pale: "#FBD0C4", acc: "#A83E28", glow: ["#D8664A", "#B84A31", "#94331F"] },
    { id: "ponceau", name: "Ponceau", amb: "#F2A2C0", pale: "#F8CFDE", acc: "#9E3063", glow: ["#CC5688", "#AC3C70", "#882552"] },
    { id: "violet", name: "Crystal violet", amb: "#C6ABEC", pale: "#E2D4F7", acc: "#6A3FA6", glow: ["#9366CF", "#754BB2", "#57318C"] },
    { id: "coomassie", name: "Coomassie", amb: "#92BEF0", pale: "#C9DFF8", acc: "#1F5FA8", glow: ["#4388D2", "#2B6CB6", "#184E8C"] },
    { id: "copper", name: "Copper sulfate", amb: "#7ED0CB", pale: "#BFE8E5", acc: "#0F6E6B", glow: ["#2B9C97", "#177C78", "#0B5C59"] },
    { id: "gfp", name: "GFP", amb: "#9DD68C", pale: "#CFECC6", acc: "#35702A", glow: ["#589A4A", "#407D34", "#2A5E20"] },
    { id: "graphite", name: "Graphite", amb: "#C0C8CA", pale: "#E0E5E6", acc: "#46545A", glow: ["#6E7E85", "#536268", "#3A474C"] }
  ];
  const INK = "#16201C", html = document.documentElement;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, p) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => Math.round(v * p + y[i] * (1 - p)).toString(16).padStart(2, "0")).join("").toUpperCase(); };
  const saved = () => { try { return JSON.parse(localStorage.getItem("benchside.tint")); } catch (e) { return null; } };
  const get = id => THEMES.find(t => t.id === id) || THEMES[0];
  const dark = () => html.getAttribute("data-theme") === "dark";

  /* Colours for the app's own pages and, as `map`, for the ambers that tool screens were drawn with. */
  const cache = {};
  function colours(t, isDark) {
    const k = t.id + isDark; if (cache[k]) return cache[k];
    const c = { pool: isDark ? mix(t.amb, "#23272A", 0.74) : t.amb, pale: isDark ? mix(t.amb, "#2A2D30", 0.42) : t.pale, acc: isDark ? mix(t.amb, "#FFFFFF", 0.94) : t.acc, accInk: isDark ? INK : "#FFFFFF",
      soft: isDark ? mix(t.amb, "#373A3C", 0.2) : mix(t.amb, "#FFFFFF", 0.38), note: isDark ? mix(t.amb, "#373A3C", 0.12) : mix(t.amb, "#FFFFFF", 0.18), chosen: isDark ? mix(t.amb, "#303335", 0.34) : t.amb };
    const deep = mix(t.acc, INK, 0.72);
    c.map = { "#965A0B": t.acc, "#F2BE62": t.amb, "#F8D9A2": t.pale, "#F5E6CC": mix(t.amb, "#FFFFFF", 0.38), "#F4E9D2": mix(t.amb, "#FFFFFF", 0.3), "#6E4208": deep, "#8A4E0E": deep, "#6B3F06": deep, "#8A5A00": deep, "#C98A2E": mix(t.acc, t.amb, 0.5), "#E7C89A": t.pale, "#FBF3E3": mix(t.amb, "#FFFFFF", 0.16), "#FBF6EC": mix(t.amb, "#FFFFFF", 0.1), "#FFF4E0": mix(t.amb, "#FFFFFF", 0.18) };
    return (cache[k] = c);
  }

  /* The logo in any theme, as an SVG picture: the same drawing as scripts/make_icons.py. */
  function mark(id) {
    const t = get(id || saved()), tick = (c, w) => `<path d="M245 356L284 396L393 288" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const art = `<defs><mask id="k" maskUnits="userSpaceOnUse" x="-200" y="-200" width="912" height="912"><rect x="-200" y="-200" width="912" height="912" fill="#fff"/>${tick("#000", 80)}</mask><clipPath id="i"><path d="M179 100V172Q179 186 171 198L80 352C66 377 80 404 104 404H330C356 404 372 388 372 366L258 198Q250 186 250 172V100Z"/></clipPath><linearGradient id="q" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(t.pale, "#FFFFFF", 0.7)}"/><stop offset="1" stop-color="${t.amb}"/></linearGradient><linearGradient id="g" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="${t.glow[0]}"/><stop offset=".55" stop-color="${t.glow[1]}"/><stop offset="1" stop-color="${t.glow[2]}"/></linearGradient></defs><rect width="512" height="512" rx="120" fill="url(#g)"/><g transform="translate(256 256) scale(.92) translate(-212 -250)"><g mask="url(#k)"><g clip-path="url(#i)"><path d="M60 300C104 306 140 298 176 282 214 265 250 264 286 279 296 283 306 288 316 290V420H60Z" fill="url(#q)"/></g><path fill="none" stroke="#fff" stroke-width="36" d="M162 98V170Q162 184 154 196L46 352C20 392 48 438 90 438H335C372 438 394 408 389 366C386 352 380 344 374 335L275 196Q267 184 267 170V98"/><rect x="108" y="55" width="213" height="53" rx="26.5" fill="#fff"/></g>${tick("#fff", 40)}</g>`;
    return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${art}</svg>`);
  }

  /* Android's clock, signal and battery icons. bars("dark") while something dark covers the top (the opening, the login page, a photo),
     bars(null) when it has gone, bars() to set them again. Android's own "DARK" means white icons. Does nothing in a browser. */
  const over = []; let sent = "";
  function bars(x) {
    if (x) over.push(x); else if (x === null) over.pop();
    const P = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.SystemBars; if (!P || !P.setStyle) return;
    const style = over.length || dark() ? "DARK" : "LIGHT"; if (style === sent && x !== undefined) return; sent = style;
    try { const r = P.setStyle({ style }); if (r && r.catch) r.catch(() => { sent = ""; }); } catch (e) { sent = ""; }
  }
  function apply() {
    const t = get(saved()), c = colours(t, dark()), s = html.style, put = (k, v) => s.setProperty(k, v);
    put("--amb", c.pool); put("--pale", c.pale); put("--accent", c.acc); put("--accent-ink", c.accInk); put("--accent-soft", c.soft); put("--warn-soft", c.note); put("--chosen", c.chosen); put("--glow", t.glow[1]); put("--fill", t.pale);
    html.setAttribute("data-tint", t.id);
    const i = document.querySelector('link[rel="icon"]'); if (i && t.id !== "amber") { i.type = "image/svg+xml"; i.href = mark(t.id); } else if (i) { i.type = "image/png"; i.href = "icons/mark.png"; }
    bars();
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", dark() ? "#2A2C2E" : "#F8F8F5");
  }
  function set(id) { try { localStorage.setItem("benchside.tint", JSON.stringify(get(id).id)); } catch (e) { /* storage is off */ } apply(); }
  window.BSTheme = { bars, THEMES, get, set, apply, mark, mix, id: () => get(saved()).id, now: isDark => colours(get(saved()), isDark === undefined ? dark() : isDark) };
  new MutationObserver(apply).observe(html, { attributes: true, attributeFilter: ["data-theme"] });
  apply();
})();

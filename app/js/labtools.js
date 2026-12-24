/* BenchSide: runs Gel / Blot (js/gel.js) and Photo Measure (js/photo-measure.js) as app screens.
 * Each tool lives in its own shadow root inside #bsScreen, so its styles and the app's never touch. Projects and photos are
 * kept by the tool itself in IndexedDB on this device: photos are far too large for the synced store.
 * BenchLab.mount(screen, "gel" | "measure", H)   H: { back, swap(el), haptic(kind), saveFile(name, b64, mime), nav(show), ladders(), saveLadder(item) }
 * BenchLab.unmount()   BenchLab.current() */
(function () {
  "use strict";
  const TOOLS = {
    gel: { id: "gelRoot", css: () => window.BENCH_GEL_CSS, tool: () => window.GelTool },
    measure: { id: "measureRoot", css: () => window.BENCH_MEASURE_CSS, tool: () => window.MeasureTool }
  };
  /* The app's look on top of each tool's own styles: plain top bar, ink outlines, amber for what is chosen. */
  const LOOK = (id, p) => `
#${id}{--line:#CFD6D2;--edge2:var(--t-out)!important;--edge:var(--t-out)!important;--accent:var(--t-acc)!important;--accent-ink:var(--t-acci)!important;--accent-soft:var(--t-soft)!important}
:root[data-theme="dark"] #${id},#${id}[data-theme="dark"],#${id}.${p}-dark{--bg:var(--t-bg);--surface:var(--t-sf);--surface-2:var(--t-sf2);--ink:var(--t-ink);--muted:var(--t-mut);--line:var(--t-line);--live:var(--t-live);--dead:var(--t-dead);--grid:var(--t-line)}
#${id}{--bg:var(--t-bg);background:var(--paper) var(--bg)}#${id} .${p}-head{background:var(--paper) var(--bg);border-bottom-color:transparent;border-radius:0}#${id} .${p}-head h1{font-family:var(--f-head,inherit)}
#${id} .${p}-head h1{font-size:20.5px;letter-spacing:-.04em}#${id} .${p}-head h1.item{font-size:18.5px;letter-spacing:-.02em}
#${id} .${p}-eg{border-color:var(--edge)}#${id} .${p}-eg i{background:var(--pale);color:var(--ink);border-color:var(--edge)}
#${id} .${p}-head h1 svg{box-sizing:content-box;padding:3px;border:2px solid var(--edge);border-radius:10px;background:color-mix(in srgb,var(--hue) 20%,var(--surface));transform:rotate(-4deg)}
#${id} .${p}-btn,#${id} .${p}-seg button{border-color:var(--edge);min-height:48px}#${id} input,#${id} select{border-color:var(--edge)!important}
#${id} .${p}-seg button[aria-pressed="true"],#${id} .${p}-seg button[aria-checked="true"],#${id} .${p}-seg button.on{background:var(--chosen)!important;color:var(--ink)!important;border-color:var(--edge)}
#${id} .${p}-foot{border-top-color:var(--edge)}`;
  let box = null, name = null, api = null, H = null, screen = "home", under = "home", pushed = false, timer = 0;

  const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

  /* The phone's back button closes a sheet or a project before it leaves the tool: opening a project adds one step to the
     history, and going back over that step is passed to the tool. */
  const deep = () => screen !== "home";
  function step() { if (deep() && !pushed) { pushed = true; try { history.pushState({ benchLab: name }, ""); } catch (e) { pushed = false; } } }
  window.addEventListener("popstate", () => {
    if (!pushed || !api || (history.state && history.state.benchLab)) return; pushed = false; // only a menu on top of the project was closed
    if (!deep()) return;
    api.back(); clearTimeout(timer); timer = setTimeout(step, 450); // still in the project (only a sheet was closed): be ready for the next press
  });

  window.BenchHost = {
    haptic: ms => H && H.haptic(ms >= 12 ? "long" : ms <= 5 ? "tick" : "tap"),
    close: () => H && H.back(),
    switchTool: el => H && H.swap(el),
    screen(s) {
      if (s !== "sheet") under = s; screen = s; if (!H) return; H.nav(s === "home");
      if (deep()) step(); else if (pushed) { pushed = false; history.back(); } // left with the on-screen button: drop the extra step
    },
    share: async (blob, file) => {
      const ok = await H.saveFile(file.replace(/[^\p{L}\p{N}_.\- ()]+/gu, "_"), await base64(blob), blob.type || "application/octet-stream");
      if (ok === false) { const e = new Error("cancelled"); e.name = "AbortError"; throw e; }
      return ok === "shared" ? "shared" : "downloaded";
    }
  };

  // The Ladders tool's own list: the ready-made ladders plus the ones the user saved there.
  const UNIT = { dna: "bp", protein: "kDa", rna: "nt" };
  const mine = () => ((H && H.ladders()) || []).filter(x => x && !x.deleted && Array.isArray(x.bands) && x.bands.length).map(x => ({ id: x.id, cat: UNIT[x.cat] ? x.cat : "dna", name: x.name || "Custom ladder", maker: x.maker || "Yours", no: "", unit: UNIT[x.cat] || "bp", custom: true, bands: x.bands.map(b => b.ref ? [b.s, 1] : [b.s]).sort((a, b) => b[0] - a[0]) }));
  window.BenchLadders = {
    list: cat => mine().concat(window.BENCH_LADDERS || []).filter(l => !cat || l.cat === cat),
    get: id => window.BenchLadders.list().find(l => l.id === id) || null,
    fit: points => window.GelEngine.logFit(points), fitPiecewise: points => window.GelEngine.piecewise(points),
    saveCustom: ({ name, cat, bands }) => { const id = "lad" + Date.now().toString(36); H.saveLadder({ id, kind: "ladder", name: String(name).slice(0, 80), maker: "", cat, bands: bands.slice().sort((a, b) => b.s - a.s).map(b => ({ s: b.s, ref: !!b.ref })), createdAt: Date.now() }); return id; }
  };

  function unmount() {
    clearTimeout(timer); if (api) api.unmount(); if (box) box.remove();
    if (H) H.nav(true); api = box = name = H = null; screen = under = "home"; pushed = false;
  }
  function mount(el, which, hooks) {
    if (name === which && api) return api; unmount();
    const T = TOOLS[which], tool = T.tool(); H = hooks; name = which;
    box = document.createElement("div"); box.className = "bs-lab"; box.style.cssText = "position:absolute;inset:0;z-index:0"; el.insertBefore(box, el.firstChild);
    if (!tool) { box.innerHTML = '<div class="card" style="margin:20px">This tool could not load. Reload the app and try again.</div>'; return null; }
    const sr = box.attachShadow({ mode: "open" }), css = document.createElement("style"), root = document.createElement("div");
    // the app's screen already starts below the status bar, so the tool adds no space of its own at the top
    css.textContent = T.css() + LOOK(T.id, T.id === "gelRoot" ? "gl" : "pm") + `\n#${T.id}{position:absolute;--top:0px}` + (window.BSFit && BSFit.w() < 340 ? `\n#${T.id} h1:not(.item) svg{display:none!important}` : ""); root.id = T.id; sr.append(css, root);
    return api = tool.mount(root);
  }
  window.BenchLab = { mount, unmount, editing: () => screen !== "home" && (screen !== "sheet" || under !== "home"), current: () => name, api: () => api,
    /** The phone's back gesture: closes the sheet or the project, straight away, however fast the presses come. */
    phoneBack() { if (!api || !deep()) return false; clearTimeout(timer); api.back(); timer = setTimeout(step, 450); return true; } };
})();

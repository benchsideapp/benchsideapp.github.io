/* BenchSide safety net. Loaded before everything else.
 *   BSSafe.note(where, error)      remember a problem on this device (last 12), for "Report a problem"
 *   BSSafe.log()                   the remembered problems, newest first
 *   BSSafe.card(host, opts)        the "this screen hit a problem" card, instead of an empty screen
 *   BSSafe.vault.save(items) / load()   a second copy of the user's data in IndexedDB. localStorage holds about 5 MB and can be
 *                                  cut short or damaged; the copy brings the data back (see Store.loadLocal in index.html)
 * Copying text never fails silently: navigator.clipboard.writeText falls back to the older copy command. */
(function () {
  "use strict";
  const KEY = "benchside.errlog";
  const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  function note(where, err) {
    const msg = String((err && err.message) || err || "unknown").slice(0, 200), at = String((err && err.stack) || "").split("\n").slice(1, 3).map(s => s.trim().replace(/https?:\/\/[^\s)]*\//g, "")).join(" < ").slice(0, 200);
    const l = read(), same = l[0] && l[0].msg === msg && l[0].where === where;
    if (same) { l[0].n = (l[0].n || 1) + 1; l[0].t = Date.now(); } else l.unshift({ t: Date.now(), where, msg, at, n: 1 });
    try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 12))); } catch (e) { /* storage full */ }
  }
  window.addEventListener("error", e => { if (e.message && !/ResizeObserver loop/.test(e.message)) note(location.hash || "#home", e.error || e.message); });
  window.addEventListener("unhandledrejection", e => note(location.hash || "#home", e.reason));

  /* ---- copy ---- */
  function oldCopy(text) {
    const a = document.activeElement, t = document.createElement("textarea");
    t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;font-size:16px";
    document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
    let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    t.remove(); if (a && a.focus) { try { a.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
    return ok;
  }
  try {
    const clip = navigator.clipboard, native = clip && clip.writeText ? clip.writeText.bind(clip) : null;
    const writeText = text => {
      text = String(text == null ? "" : text);
      const last = e => { if (oldCopy(text)) return; if (window.toast) window.toast("Your phone blocked the copy. Select the text and copy it by hand."); throw e || new Error("copy blocked"); };
      const p = native ? native(text).catch(last) : new Promise(ok => { last(); ok(); });
      p.catch(() => { /* callers that do not wait for the result must not raise an error */ });
      return p;
    };
    if (clip) Object.defineProperty(clip, "writeText", { value: writeText, configurable: true });
    else Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  } catch (e) { /* locked down: the native one stays */ }

  /* ---- second copy of the data ---- */
  const open = () => new Promise((ok, no) => {
    if (!window.indexedDB) return no(new Error("no IndexedDB"));
    const r = indexedDB.open("benchside-vault", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error || new Error("blocked"));
  });
  let db = null;
  const tx = async (mode, f) => { db = db || await open(); return new Promise((ok, no) => { const t = db.transaction("kv", mode), q = f(t.objectStore("kv")); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error("storage")); }); };
  let timer = 0, waiting = null;
  const flush = () => { clearTimeout(timer); timer = 0; if (!waiting) return Promise.resolve(true); const w = waiting; waiting = null; return tx("readwrite", s => s.put({ at: w.at, json: JSON.stringify(w.items) }, "items")).then(() => true, e => { note("vault", e); db = null; return false; }); };
  const vault = {
    save(items, at) { waiting = { items, at }; if (!timer) timer = setTimeout(flush, 1500); },
    flush, load: () => tx("readonly", s => s.get("items")).catch(() => null)
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  window.addEventListener("pagehide", flush);

  /* ---- the card ---- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function card(host, o) {
    const w = document.createElement("div"); w.className = "bs-oops"; w.setAttribute("role", "alert");
    w.innerHTML = `<div class="oops"><svg viewBox="0 0 96 96" width="96" height="96" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M38 12h20M42 12v24L22 74a7 7 0 0 0 6 10h40a7 7 0 0 0 6-10L54 36V12" /><path d="M31 60h34" /><path d="M47 60l-5 8 9 4-5 9" stroke="#C1532C"/></svg>
      <h2>This screen had a spill</h2><p>Your data is safe. ${esc(o.text || "Try again, or start this screen fresh.")}</p>
      <div class="oopsb"><button type="button" class="btn primary" data-o="retry">Try again</button>${o.reset ? '<button type="button" class="btn" data-o="reset">Start it fresh</button>' : ""}<button type="button" class="btn" data-o="home">Home</button></div></div>`;
    w.onclick = e => { const b = e.target.closest("[data-o]"); if (!b) return; const f = o[b.dataset.o]; w.remove(); if (f) f(); };
    host.appendChild(w); return w;
  }
  /* ---- the shape of saved items ----
     Items come from this phone, a backup file, Google Drive or an older version. A field of the wrong type (a list that is not a
     list, an empty entry in it) would stop every screen that reads it, so it is dropped here, once, on the way in. Only the known
     fields are looked at; anything else passes untouched. [..] = list of objects, "[]" = plain list, {} = object, "" = text. */
  const TIMER = { label: "" }, TODO = { text: "" };
  const STEP = { group: "", title: "", text: "", timers: [TIMER], todos: [TODO], links: [{}] };
  const SHAPE = {
    protocol: { desc: "", source: "", mats: [{ t: "" }], originals: [{ key: "", name: "" }], sampleNames: "[]", nodes: [{ name: "", desc: "", items: [{ label: "", rows: [{ t: "" }] }] }], materials: [{ name: "", amount: "", loc: "" }], steps: [STEP], runs: [{}] },
    run: { protocolTitle: "", events: [{}], sampleNames: "[]", summary: { materials: [{}], timers: [{ label: "" }], steps: [{ title: "", todos: [{ text: "" }], samples: [{ rows: [{ name: "" }] }], tables: [{ columns: "[]", rows: "[[]]" }] }] } }, cellcount: { chosen: "[]", live: {}, dead: {} }, bloodcount: { counters: [{ name: "" }] },
    mix: { desc: "", rows: [{ name: "", note: "" }], done: {} }, recipe: { desc: "", comps: [{ name: "", note: "" }], done: {}, disp: {} },
    culture: { desc: "", seed: { vessels: [{}], ticks: {} }, timers: [{}], passages: [{}] },
    plate: { plates: [{ name: "", wells: {} }], groups: [{ name: "" }], wells: {} }, counter: { hist: "[]", counters: [{ label: "" }] },
    equation: { expr: "", values: {}, units: {}, locks: {}, rnd: {} }, curve: { pts: [{}], samples: [{}], customParams: {} },
    note: { blocks: [{ text: "" }], body: "" }, dataset: { columns: "[]", rows: "[[]]", chart: {} }, daylist: { date: "", tasks: [{ t: "" }] },
    ladder: { bands: [{}], maker: "" }, timer: { label: "" },
    assay: { tool: "", rows: "[[]]", heads: "[]", refs: "[]", control: "", eff: {}, seq: "", picks: "[]", plates: [{ values: "[]?" }], blanks: "[]", labels: {}, warn: "[]" },
    reagent: { amount: "", unit: "", low: "", place: "", supplier: "", cat: "", lot: "", expiry: "", opened: "" }, freezer: { place: "", cells: {} }, boardmeta: { folders: [{ name: "" }] }
  };
  const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
  function mend(o, shape) {
    for (const k in shape) {
      if (!(k in o)) continue;
      const t = shape[k], v = o[k];
      if (t === "[]?") { if (!Array.isArray(v)) o[k] = []; } // a list where an empty place means something
      else if (t === "") { if (typeof v === "number") o[k] = String(v); else if (v != null && typeof v !== "string") o[k] = ""; }
      else if (t === "[]") { if (!Array.isArray(v)) { if (v != null) delete o[k]; } else if (v.some(x => x == null)) o[k] = v.filter(x => x != null); }
      else if (t === "[[]]") { if (!Array.isArray(v)) delete o[k]; else if (!v.every(Array.isArray)) o[k] = v.filter(Array.isArray); }
      else if (Array.isArray(t)) { if (!Array.isArray(v)) { if (v != null) delete o[k]; } else { if (!v.every(isObj)) o[k] = v.filter(isObj); o[k].forEach(x => mend(x, t[0])); } }
      else if (!isObj(v)) { if (v != null) delete o[k]; }
      else { for (const j in v) if (v[j] === null && (k === "wells")) delete v[j]; mend(v, t); }
    }
  }
  function fix(i) {
    try {
      ["name", "title", "notes"].forEach(k => { if (k in i && typeof i[k] !== "string") { if (typeof i[k] === "number") i[k] = String(i[k]); else delete i[k]; } });
      ["updatedAt", "createdAt", "edited"].forEach(k => { if (k in i && typeof i[k] !== "number") { const n = Date.parse(i[k]); if (n) i[k] = n; else delete i[k]; } });
      if (SHAPE[i.kind]) mend(i, SHAPE[i.kind]);
      if (i.kind === "cellcount" && i.type !== "small") i.type = "large";
      if (i.kind === "culture" && i.seed) { i.seed.vessels = i.seed.vessels || []; i.seed.ticks = i.seed.ticks || {}; }
      if (i.kind === "protocol" && Array.isArray(i.nodes)) { i.mats = i.mats || []; if (i.name == null) i.name = i.title || "Untitled protocol"; if (i.desc == null) i.desc = ""; i.nodes.forEach(n => { if (!Array.isArray(n.items)) n.items = []; if (n.name == null) n.name = "Step"; if (n.kind !== "group") n.kind = "step"; }); }
      if (i.kind === "protocol") { if ("gap" in i && !(i.gap >= 0 && i.gap <= 3600)) delete i.gap; (i.nodes || []).forEach(n => { n.items = n.items.filter(x => ((x.k !== "img" && x.k !== "pdf") || (typeof x.key === "string" && x.key)) && (x.k !== "table" || (x.r > 0 && x.c > 0 && Array.isArray(x.cells)))); n.items.forEach(x => { if (x.k === "todo" && !x.rows) x.rows = []; if (x.k === "timer") x.ms = Math.max(0, Number(x.ms) || 0); }); }); if (i.originals) i.originals = i.originals.filter(o => o.key); }
      if (i.kind === "run") { const t = Number(i.startedAt); i.startedAt = t > 0 ? t : i.createdAt || i.updatedAt || Date.now(); if (i.summary) { if (!isObj(i.summary)) delete i.summary; else ["steps", "timers", "materials"].forEach(k => { if (!i.summary[k]) i.summary[k] = []; }); } }
      if (i.kind === "assay") { const n = ASSAY[i.tool]; if (n) for (const k in n) if (i[k] == null) i[k] = JSON.parse(JSON.stringify(n[k])); if (i.plates) i.plates = i.plates.filter(p => p.rows > 0 && p.cols > 0 && p.rows <= 32 && p.cols <= 48); if (i.rows) i.rows.forEach(r => { for (let c = 0; c < r.length; c++) if (r[c] != null && typeof r[c] === "object") r[c] = ""; }); if (i.tool === "growth" || i.tool === "kinetics") { i.heads = i.heads.map(String); if (i.heads.length < 2) i.heads = ASSAY[i.tool].heads.slice(); } }
      if (i.kind === "freezer") { for (const k of ["rows", "cols"]) { const v = Math.round(Number(i[k])); i[k] = v >= 1 && v <= 16 ? v : 9; } i.cells = i.cells || {}; for (const k in i.cells) if (!isObj(i.cells[k])) delete i.cells[k]; }
      if (i.kind === "daylist" && !Array.isArray(i.tasks)) i.tasks = [];
      if (i.kind === "calevent") { const day = /^\d{4}-\d\d-\d\d$/, d = new Date(i.createdAt || i.created || Date.now()), t = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), hm = /^\d\d:\d\d$/;
        if (!day.test(i.startDate)) i.startDate = t; if (!day.test(i.endDate) || i.endDate < i.startDate) i.endDate = i.startDate; if (i.timed && !(hm.test(i.startTime) && hm.test(i.endTime))) i.timed = false; if (i.title == null) i.title = "Event"; if (i.type == null) i.type = "event"; }
      const need = NEED[i.kind]; if (need) for (const k in need) if (i[k] == null) i[k] = JSON.parse(JSON.stringify(need[k]));
    } catch (e) { note("item", e); }
    return i;
  }
  const ASSAY = {
    qpcr: { rows: [], refs: [], control: "", eff: {} }, growth: { heads: ["Time", "Culture 1"], rows: [], unit: "h", win: "5" }, kinetics: { heads: ["Substrate", "Rate 1"], rows: [], sUnit: "µM", vUnit: "µM", tUnit: "min", enz: "", enzUnit: "nM" },
    digest: { seq: "", circular: true, picks: [], show: "once", lad: "0" }, reader: { plates: [], cur: 0, blanks: [], labels: {}, mode: "look", warn: [] }
  };
  // fields a tool cannot open an item without (kinds that never had another format)
  const NEED = {
    cellcount: { name: "Cell count", type: "large", chosen: [0, 2, 6, 8], live: {}, dead: {}, dil: "1", dilMode: "n", area: "1", depth: "0.1", vol: "1", unit: "mL", dec: 2 },
    bloodcount: { name: "Sample", preset: "custom", counters: [], limit: 100 },
    mix: { name: "Mix", preset: "custom", desc: "", rx: 10, ov: 10, ovMode: "% extra", rxVol: 20, rxVolU: "µL", solvent: "Nuclease-free water", rows: [], done: {}, dec: 2 },
    recipe: { name: "Recipe", preset: "custom", desc: "", vol: 100, volU: "mL", solvent: "Deionised water", comps: [], done: {}, disp: {}, dec: 2 },
    culture: { name: "Cell line", line: "custom", type: "adherent", td: 24, dens: 1e5, maxP: 20, startP: 1, seedPct: 20, desc: "", seed: { conc: null, vol: null, vessels: [], ticks: {} }, tStart: 30, tTarget: 90, timers: [], passages: [] },
    curve: { name: "Curve", model: "linear", sig: 4, xLabel: "", yLabel: "", customExpr: "", customParams: {}, notes: "", pts: [], samples: [] },
    dataset: { name: "Untitled table", columns: ["A"], rows: [] }, reagent: { name: "Reagent" }, freezer: { name: "Box" }
  };
  window.BSSafe = { fix, note, log: read, card, vault };
})();

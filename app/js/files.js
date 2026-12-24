/* BenchSide files: photos and PDFs attached to protocol steps, kept on the device in IndexedDB.
 * They use the same layout as Gel / Blot and Photo Measure projects, so js/drive-host.js syncs and backs them up too:
 *   step/project/<id> {id, name, type, size, w, h, edited, folder: null, image: {key}}   step/blob/<key>
 * Exposes window.BSFiles. */
(function (root) {
  "use strict";
  const MAX_PDF = 25e6, SIDE = 1800;
  const mem = new Map(); let dbp = null;
  const memStore = { get: async k => mem.get(k), set: async (k, v) => { mem.set(k, v); }, del: async k => { mem.delete(k); }, list: async p => [...mem.keys()].filter(k => k.startsWith(p)) };
  const DEF = { store: null, storeIsMemory: false };
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((ok, no) => {
      if (!root.indexedDB) { no(new Error("no storage")); return; }
      const r = indexedDB.open("benchside-step", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("kv"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error("storage is busy"));
    }).catch(e => { DEF.storeIsMemory = true; if (root.BSSafe) BSSafe.note("files", e); return null; });
    return dbp;
  }
  const run = (mode, f) => open().then(db => (db ? new Promise((ok, no) => { const t = db.transaction("kv", mode), r = f(t.objectStore("kv")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error || new Error("The file could not be stored. This device may be out of space.")); }) : undefined));
  const viaDb = async (f, g) => ((await open()) ? f() : g());
  DEF.store = {
    get: k => viaDb(() => run("readonly", s => s.get(k)), () => memStore.get(k)),
    set: (k, v) => viaDb(() => run("readwrite", s => s.put(v, k)), () => memStore.set(k, v)),
    del: k => viaDb(() => run("readwrite", s => s.delete(k)), () => memStore.del(k)),
    list: p => viaDb(() => run("readonly", s => s.getAllKeys(IDBKeyRange.bound(p, p + "\uffff"))).then(l => l.map(String)), () => memStore.list(p))
  };
  const store = DEF.store, P = "step/project/", B = "step/blob/";
  const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, "").slice(0, n);
  /** What may come back from Drive or a backup file. */
  function clean(p) {
    if (!p || typeof p !== "object" || !/^[\w-]{1,60}$/.test(p.id || "") || !p.image || !/^[\w-]{1,60}$/.test(p.image.key || "")) return null;
    const t = p.type === "application/pdf" ? "application/pdf" : "image/jpeg"; const n = (v, m) => Math.max(0, Math.min(m, Math.round(Number(v) || 0)));
    return { id: p.id, name: str(p.name, 120) || "File", type: t, size: n(p.size, 1e9), w: n(p.w, 20000), h: n(p.h, 20000), edited: n(p.edited, 1e14), folder: null, image: { key: p.image.key } };
  }

  /** Photos are turned upright and made no larger than a step needs; PDFs are kept as they are. */
  async function shrink(file) {
    const url = URL.createObjectURL(file), img = new Image(); img.src = url;
    try { await img.decode(); } catch (e) { URL.revokeObjectURL(url); throw new Error("That picture could not be opened. Try a JPEG or PNG."); }
    const k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k)), c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
    const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.84)); if (!blob) throw new Error("That picture could not be saved."); return { blob, w, h };
  }
  async function add(file, name) {
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer()), pdf = String.fromCharCode(...head) === "%PDF-"; let blob = file, w = 0, h = 0;
    if (pdf) { if (file.size > MAX_PDF) throw new Error("That PDF is over 25 MB. Attach the pages you need instead."); blob = new Blob([file], { type: "application/pdf" }); }
    else { if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name || "")) throw new Error("That file is not a working PDF."); ({ blob, w, h } = await shrink(file)); }
    const id = "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), meta = clean({ id, name: name || file.name || (pdf ? "PDF" : "Photo"), type: blob.type, size: blob.size, w, h, edited: Date.now(), image: { key: id } });
    await store.set(B + id, blob); await store.set(P + id, meta); return meta;
  }
  const blob = key => store.get(B + key);
  const urls = new Map(), waiting = new Map();
  /** The address of a stored photo, or "" while it loads; then ready() is called. null when it is not on this device. */
  function url(key, ready) {
    if (urls.has(key)) return urls.get(key);
    if (!waiting.has(key)) { waiting.set(key, [ready]); blob(key).then(b => { urls.set(key, b ? URL.createObjectURL(b) : null); if (!b) setTimeout(() => urls.delete(key), 15000); }, () => urls.set(key, null)).then(() => { const l = waiting.get(key) || []; waiting.delete(key); l.forEach(f => { try { if (f) f(); } catch (e) { /* the screen is gone */ } }); }); } else if (ready) waiting.get(key).push(ready);
    return "";
  }
  /** Files that nothing points to any more go two weeks after this device first noticed. keep: every text a file could be mentioned in. */
  async function sweep(keep) {
    const S = "step/unused/", now = Date.now(); let n = 0;
    for (const k of await store.list(P)) {
      const p = await store.get(k); if (!p || !p.image) continue; const m = S + p.id, seen = await store.get(m);
      if (keep.includes(p.image.key)) { if (seen) await store.del(m); continue; } if (!seen) { await store.set(m, now); continue; } if (now - seen < 14 * 864e5) continue;
      await store.del(B + p.image.key); await store.del(k); await store.del(m); urls.delete(p.image.key); n++;
    }
    return n;
  }

  /* ---------- picking and looking ---------- */
  function pick(accept, camera) { return new Promise(ok => { const i = document.createElement("input"); i.type = "file"; i.accept = accept; if (camera) i.setAttribute("capture", "environment"); i.style.cssText = "position:fixed;left:-999px"; document.body.appendChild(i); i.onchange = () => { ok((i.files || [])[0] || null); i.remove(); }; i.oncancel = () => { ok(null); i.remove(); }; i.click(); }); }
  const CSS = `.bsv{position:fixed;inset:0;z-index:70;background:#1B1D1F;color:#FFFFFF;display:flex;flex-direction:column}.bsv header{display:flex;align-items:center;gap:8px;padding:calc(10px + var(--sa-t,0px)) 12px 10px}.bsv header b{flex:1;min-width:0;font-size:16.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bsv button{min-width:50px;height:50px;border:2px solid #8E9698;border-radius:15px;background:#34383A;color:#FFFFFF;font:inherit;font-size:15px;font-weight:700;padding:0 13px}.bsv .pg{flex:1;overflow:auto;overscroll-behavior:contain;padding:0 0 calc(20px + var(--sa-b,0px));touch-action:pan-x pan-y}.bsv .pg>*{display:block;margin:0 auto 12px;background:#FFFFFF}.bsv .pg p{background:none;padding:30px 24px;text-align:center;font-size:16px;line-height:1.5}`;
  async function view(f, tools) {
    if (!document.getElementById("bsvCss")) { const s = document.createElement("style"); s.id = "bsvCss"; s.textContent = CSS; document.head.appendChild(s); }
    const d = document.createElement("div"); d.className = "bsv"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", f.name || "File");
    d.innerHTML = `<header><b></b><button type="button" data-z aria-label="Zoom in">1×</button><button type="button" data-s>Share</button><button type="button" data-c aria-label="Close">✕</button></header><div class="pg"><p>Opening…</p></div>`; d.querySelector("b").textContent = f.name || "File";
    document.body.appendChild(d); const pg = d.querySelector(".pg"), zb = d.querySelector("[data-z]"); let z = 1, live = true, base = 0;
    const size = () => { pg.querySelectorAll("img,canvas").forEach(e => { e.style.width = Math.round((base || pg.clientWidth) * z) + "px"; e.style.maxWidth = "none"; e.style.height = "auto"; }); };
    const close = () => { if (!live) return; live = false; if (back) back(); if (window.BSTheme && BSTheme.bars) BSTheme.bars(null); d.remove(); removeEventListener("keydown", key); removeEventListener("hashchange", close); removeEventListener("resize", size); }, key = e => { if (e.key === "Escape") close(); };
    const back = window.BSBack ? BSBack.open(close) : null; if (window.BSTheme && BSTheme.bars) BSTheme.bars("dark");
    addEventListener("keydown", key); addEventListener("hashchange", close); addEventListener("resize", size); d.querySelector("[data-c]").onclick = close; d.querySelector("[data-c]").focus();
    zb.onclick = () => { const cx = (pg.scrollLeft + pg.clientWidth / 2) / z, cy = (pg.scrollTop + pg.clientHeight / 2) / z; z = z >= 4 ? 1 : z * 2; zb.textContent = z + "×"; size(); pg.scrollLeft = cx * z - pg.clientWidth / 2; pg.scrollTop = cy * z - pg.clientHeight / 2; };
    const b = await blob(f.key).catch(() => null); if (!live) return d;
    if (!b) { pg.innerHTML = "<p>This file is not on this device yet. It comes with the next sync, if sync is on and includes photos.</p>"; zb.hidden = true; d.querySelector("[data-s]").hidden = true; return d; }
    d.querySelector("[data-s]").onclick = () => tools.save(f.name, b);
    if (b.type === "application/pdf") {
      try {
        const lib = await tools.pdf(), doc = await lib.getDocument({ data: new Uint8Array(await b.arrayBuffer()) }).promise; if (!live) return d; pg.innerHTML = "";
        for (let i = 1; i <= Math.min(doc.numPages, 60) && live; i++) { const p = await doc.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(3, 1500 / v0.width) }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height; pg.appendChild(c); size(); await p.render({ canvasContext: c.getContext("2d"), viewport: v }).promise; }
        if (doc.numPages > 60 && live) { const p = document.createElement("p"); p.textContent = `Showing the first 60 of ${doc.numPages} pages. Share it to open the rest.`; pg.appendChild(p); }
      } catch (e) { if (live) pg.innerHTML = "<p>This PDF could not be shown here. Use Share to open it in another app.</p>"; }
    } else { const i = new Image(); i.alt = f.name || "Photo"; i.src = url(f.key) || URL.createObjectURL(b); i.onload = () => { const k = Math.min(pg.clientWidth / i.naturalWidth, (pg.clientHeight - 20) / i.naturalHeight, 1.5); base = Math.round(i.naturalWidth * k); size(); }; pg.innerHTML = ""; pg.appendChild(i); }
    return d;
  }
  root.BSFiles = { add, blob, url, sweep, pick, view, clean, def: DEF, eng: { clean }, meta: id => store.get(P + id) };
})(window);

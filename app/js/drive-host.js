/* What BenchSide puts in its Drive folder, and what goes into a backup file: the app's side of js/drive.js.
 * BenchProjects      Gel / Blot and Photo Measure projects and the files on protocol steps, which live in those tools' own storage on the device
 * BenchDocs.wanted() readable copies: protocols and notes as Google Docs, tables as Google Sheets */
(function (root) {
  "use strict";
  const STORES = {
    gel: { k: "gel", folder: "Gels", title: "Gel / Blot", eng: () => root.GelEngine, def: () => root.GelHostDefaults },
    measure: { k: "measure", folder: "Photo measurements", title: "Photo Measure", eng: () => root.MeasureEngine, def: () => root.MeasureHostDefaults },
    step: { k: "step", folder: "Protocol files", title: "Protocol", eng: () => root.BSFiles && root.BSFiles.eng, def: () => root.BSFiles && root.BSFiles.def } // js/files.js
  };
  const hash = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  const sigOf = (p, f) => hash(JSON.stringify(p) + (f ? f.name + f.color : ""));
  const okId = v => typeof v === "string" && /^[\w-]{1,60}$/.test(v);

  /** What a photo is, from its first bytes: a download can arrive without its type. "" when it is not a photo. */
  function imageType(b) {
    const at = (i, t) => [...t].every((c, k) => b[i + k] === c.charCodeAt(0));
    return b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : b[0] === 0x89 && at(1, "PNG") ? "image/png" : at(0, "RIFF") && at(8, "WEBP") ? "image/webp" : at(0, "GIF8") ? "image/gif" : at(0, "BM") ? "image/bmp" : at(4, "ftyp") ? "image/heic" : "";
  }
  const isPdf = b => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
  async function asPhoto(blob, app) { // protocol steps may also hold a PDF
    const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer()); if (app === "step" && isPdf(head)) return blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
    if (/^image\//.test(blob.type)) return blob;
    const t = imageType(head); return t ? new Blob([blob], { type: t }) : null;
  }

  /** One tool's projects, as js/drive.js wants them. */
  function host(app, sink = STORES[app].def().store) {
    const T = STORES[app], db = sink, P = T.k + "/project/", B = T.k + "/blob/", H = T.k + "/thumb/", D = T.k + "/folders";
    const folders = async () => { const l = await db.get(D); return Array.isArray(l) ? l : []; };
    const h = {
      async list() {
        const out = [], fl = await folders();
        for (const k of await db.list(P)) {
          const p = await db.get(k); if (!p || !okId(p.id) || k !== P + p.id) continue;
          const f = fl.find(x => x.id === p.folder) || null;
          out.push({ id: p.id, project: p, folder: f, edited: p.edited || 0, key: (p.image && p.image.key) || "", sig: sigOf(p, f), thumb: await db.get(H + p.id) });
        }
        return out;
      },
      photo: async key => (okId(key) && (await db.get(B + key))) || null,
      /** Store a project that came from Drive or a backup. Everything passes the tool's own checks first. */
      async put(d, key, blob) {
        const p = T.eng().clean(d.project); if (!p || !okId(p.id)) return null;
        if (key && !okId(key)) return null;
        if (p.image && p.image.key !== key) return null;
        let f = d.folder && okId(d.folder.id) ? { id: d.folder.id, name: String(d.folder.name || "Folder").slice(0, 60), color: String(d.folder.color || "").replace(/[^\w#(),.% -]/g, "").slice(0, 40) } : null;
        if (f) { const l = await folders(), was = l.find(x => x.id === f.id); if (!was) l.push(f); else Object.assign(was, { name: f.name, color: f.color }); await db.set(D, l); f = was || f; }
        if (blob && key) { const b = await asPhoto(blob, app); if (!b) return null; await db.set(B + key, b); }
        if (typeof d.thumb === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(d.thumb)) await db.set(H + p.id, d.thumb);
        const q = JSON.parse(JSON.stringify(p)); await db.set(P + p.id, q);
        return sigOf(q, p.folder && f && f.id === p.folder ? f : (await folders()).find(x => x.id === p.folder) || null);
      },
      async del(id) {
        const p = await db.get(P + id); await db.del(P + id); await db.del(H + id);
        const key = p && p.image && p.image.key; if (!key) return;
        for (const k of await db.list(P)) { const q = await db.get(k); if (q && q.image && q.image.key === key) return; }
        await db.del(B + key);
      },
      count: async () => (await db.list(P)).length,
      async clear() { for (const pre of [P, B, H]) for (const k of await db.list(pre)) await db.del(k); await db.del(D); }
    };
    return h;
  }

  const toUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
  function fromUrl(u) {
    const m = /^data:([a-z0-9.+/-]+);base64,/i.exec(u || ""); if (!m) return null;
    const s = atob(u.slice(m[0].length)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    const t = imageType(a) || (isPdf(a) ? "application/pdf" : ""); return t ? new Blob([a], { type: t }) : null;
  }
  const APPS = Object.keys(STORES).filter(a => STORES[a]);
  root.BenchProjects = {
    apps: APPS, host, info: a => STORES[a],
    // storeIsMemory: this phone would not give the tool any storage, so what it holds says nothing about what was deleted
    ready: () => APPS.every(a => STORES[a].eng() && STORES[a].def() && STORES[a].def().store && !STORES[a].def().storeIsMemory),
    async count() { let n = 0; for (const a of APPS) n += await host(a).count(); return n; },
    async clear() { for (const a of APPS) await host(a).clear(); },
    /** {n, bytes} for the backup question. */
    async size() { let n = 0, bytes = 0; const seen = new Set(); for (const a of APPS) for (const p of await host(a).list()) { n++; const b = p.key && !seen.has(a + p.key) && (await host(a).photo(p.key)); if (b) { seen.add(a + p.key); bytes += b.size; } } return { n, bytes }; },
    /** For a backup file: projects, and each photo once. only(app, project) picks some of them. */
    async pack(only) {
      const projects = [], photos = {};
      for (const a of APPS) for (const p of await host(a).list()) {
        if (only && !only(a, p)) continue; projects.push({ app: a, key: p.key, project: p.project, folder: p.folder, thumb: p.thumb || null });
        if (p.key && !photos[a + "/" + p.key]) { const b = await host(a).photo(p.key); if (b) photos[a + "/" + p.key] = await toUrl(b); }
      }
      return { projects, photos };
    },
    /** From a backup file. The newer edit stays, as with everything else. Returns how many came back. */
    async unpack(d) {
      let n = 0;
      for (const x of Array.isArray(d.projects) ? d.projects : []) {
        if (!x || !STORES[x.app] || !x.project) continue;
        const h = host(x.app), now = (await h.list()).find(p => p.id === x.project.id);
        if (now && now.edited >= (x.project.edited || 0)) continue;
        const key = x.key || "", photo = key && !(await h.photo(key)) ? fromUrl((d.photos || {})[x.app + "/" + key]) : null;
        if (key && !photo && !(await h.photo(key))) continue;
        if (await h.put(x, key, photo)) n++;
      }
      return n;
    }
  };

  /* ---------- copies to read ---------- */
  const e = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const lines = s => e(s).replace(/\n/g, "<br>");
  const table = (head, rows) => `<table border="1" cellpadding="5" style="border-collapse:collapse">${head ? `<tr>${head.map(h => `<th align="left">${e(h)}</th>`).join("")}</tr>` : ""}${rows.map(r => `<tr>${r.map(c => `<td>${lines(c)}</td>`).join("")}</tr>`).join("")}</table>`;
  const foot = `<p style="color:#777777;font-size:9pt">A copy from BenchSide. It is updated when you change the original in the app; edits made here are replaced.</p>`;
  const page = (title, body) => `<html><head><meta charset="utf-8"><title>${e(title)}</title></head><body>${body}${foot}</body></html>`;
  const plain = s => (Array.isArray(s) ? s : []);

  function protocolHtml(p, x) {
    const n = x.samples(p); let group = "";
    return page(p.title, `<h1>${e(p.title || "Untitled protocol")}</h1>${p.notes ? `<p>${lines(p.notes)}</p>` : ""}` +
      (plain(p.materials).length ? `<h2>Materials${n > 1 ? ` for ${n} samples` : ""}</h2>` + table(["Material", "Amount", "Cat. no.", "Location"], p.materials.map(m => [m.name, x.amount(m, n), m.cat || "", m.loc || ""])) : "") +
      `<h2>Steps</h2>` + plain(p.steps).map((s, i) => {
        const g = (s.group || "") !== group && s.group ? `<h3>${e(s.group)}</h3>` : ""; group = s.group || "";
        return `${g}<p><b>${i + 1}. ${e(x.stepName(s, i))}</b>${(s.title || "").trim() && s.text ? "<br>" + lines(s.text) : ""}</p>` +
          (plain(s.todos).length ? `<ul>${s.todos.map(t => `<li>${e(t.text)}</li>`).join("")}</ul>` : "") +
          plain(s.timers).map(t => `<p>Timer: ${e(t.label || "Timer")}, ${e(x.durText(t.seconds || 0))}</p>`).join("") +
          (s.table && s.table.columns ? table(s.table.columns, plain(s.table.rows)) : "");
      }).join(""));
  }
  function noteHtml(o) {
    const t = o.name || o.title || "Untitled note", blocks = Array.isArray(o.blocks) ? o.blocks : String(o.body || "").split("\n").map(s => ({ type: "text", text: s }));
    let out = "", list = ""; const close = () => { if (list) out += `</${list}>`; list = ""; };
    for (const b of blocks) {
      if (!b) continue; const kind = b.type === "bullet" || b.type === "todo" ? "ul" : b.type === "number" ? "ol" : "";
      if (kind !== list) { close(); if (kind) { out += `<${kind}>`; list = kind; } }
      let s = lines(b.text || ""); if (b.bold) s = `<b>${s}</b>`; if (b.italic) s = `<i>${s}</i>`; if (b.under) s = `<u>${s}</u>`; if (b.strike) s = `<s>${s}</s>`;
      if (b.type === "table") { const c = b.cols || 1, cells = plain(b.cells); out += table(null, Array.from({ length: b.rows || 0 }, (_, i) => cells.slice(i * c, (i + 1) * c))); }
      else out += kind ? `<li>${b.type === "todo" ? (b.done ? "☑ " : "☐ ") : ""}${s}</li>` : `<p>${s}</p>`;
    }
    close(); return page(t, `<h1>${e(t)}</h1>${out}`);
  }
  const DOC = "application/vnd.google-apps.document", SHEET = "application/vnd.google-apps.spreadsheet", HTML = "text/html; charset=UTF-8", CSV = "text/csv; charset=UTF-8";
  // a cell that would start a formula in Sheets stays text
  const cell = v => { const s = String(v == null ? "" : v); return /^[=@\t\r]/.test(s) || (/^[+-]/.test(s) && !/^[+-]?[\d.,]+(e[+-]?\d+)?$/i.test(s)) ? "'" + s : s; };
  root.BenchDocs = {
    protocolHtml, noteHtml,
    wanted(items, x) {
      const out = [];
      for (const o of items) {
        if (!o || o.binnedAt || o.example) continue; const at = o.updatedAt || 1;
        if (o.kind === "protocol") out.push({ id: o.id, at, folder: "Protocols", name: o.title || "Untitled protocol", type: HTML, as: DOC, body: () => protocolHtml(o, x) });
        else if (o.kind === "note" && (o.name || o.title || o.body || plain(o.blocks).some(b => b && b.text))) out.push({ id: o.id, at, folder: "Notes", name: o.name || o.title || "Untitled note", type: HTML, as: DOC, body: () => noteHtml(o) });
        else if (o.kind === "dataset") out.push({ id: o.id, at, folder: "Tables", name: o.name || "Untitled table", type: CSV, as: SHEET, body: () => x.csv(plain(o.columns).map(cell), plain(o.rows).map(r => plain(r).map(cell))) });
      }
      return out;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);

/* BenchSide report: the protocol, one run of it, its photos and any saved results with their graphs, in one PDF.
 * The PDF writer itself (jsPDF) lives in index.html; the app hands over its helpers in BSReport.init(ctx). */
(function () {
  "use strict";
  let X = null;
  const pl = (n, w) => n.toLocaleString("en-US") + " " + w + (n === 1 ? "" : "s");
  const fileText = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
  const TYPE = { qpcr: "qPCR", growth: "Growth curve", kinetics: "Enzyme kinetics", digest: "Restriction sites", reader: "Plate reader" };

  /* ---------- pieces ---------- */
  async function photo(w, f) {
    const b = window.BSFiles && f.key ? await BSFiles.blob(f.key).catch(() => null) : null; if (!b) { w.muted(`Photo${f.label ? ` "${f.label}"` : ""} is not on this device.`); return; }
    w.image(await fileText(b), f.w || 4, f.h || 3, { maxW: 300, maxH: 260, indent: 16 }); if (f.label) w.text(f.label, { size: 9.5, color: 90, indent: 16, gap: 4 });
  }
  /** The steps as written. p is the protocol the way the Protocols screen keeps it. */
  async function protocol(w, p, { photos = true, heads = true } = {}) {
    if (heads) w.h2("The protocol"); if (p.desc) w.text(p.desc);
    if ((p.mats || []).length) { w.text("Materials", { size: 12, bold: true, gap: 3, keep: 40 }); p.mats.forEach(m => w.text("- " + (m.t || ""), { gap: 1 })); w.space(4); }
    w.text("Steps", { size: 12, bold: true, gap: 3, keep: 40 }); let n = 0;
    for (const s of p.nodes || []) {
      if (s.kind === "group") { w.space(4); w.text(s.name || "Group", { size: 12, bold: true, color: 80, gap: 2 }); if (s.desc) w.text(s.desc, { gap: 2 }); await items(w, s, photos); continue; }
      n++; w.text(`${n}. ${s.name || "Step " + n}`, { bold: true, gap: 2, keep: 40 }); if (s.desc) w.text(s.desc, { indent: 16, gap: 2 }); await items(w, s, photos); w.space(4);
    }
    if (!n) w.muted("No steps yet.");
  }
  async function items(w, s, photos) {
    for (const x of s.items || []) {
      if (x.k === "timer") w.text(`Timer: ${x.label || "Timer"}, ${X.durText(Math.round((x.ms || 0) / 1000))}`, { indent: 16, size: 9.5, color: 70, gap: 1 });
      else if (x.k === "watch") w.text(`Stopwatch: ${x.label || "Stopwatch"}`, { indent: 16, size: 9.5, color: 70, gap: 1 });
      else if (x.k === "todo") (x.rows || []).forEach(r => w.check(false, r.t || "", 16));
      else if (x.k === "table") { const t = tableOf(x); w.space(2); w.table(t.columns, t.rows); }
      else if (x.k === "samples") w.text("One tick for each sample", { indent: 16, size: 9.5, color: 70, gap: 1 });
      else if (x.k === "link") w.text(linkText(x), { indent: 16, size: 9.5, color: 70, gap: 1 });
      else if (x.k === "pdf") w.text(`Attached PDF: ${x.label || "PDF"}`, { indent: 16, size: 9.5, color: 70, gap: 1 });
      else if (x.k === "img" && photos) await photo(w, x);
    }
  }
  const tableOf = x => ({ columns: (x.cells || []).slice(0, x.c), rows: Array.from({ length: Math.max(0, (x.r || 0) - 1) }, (_, i) => (x.cells || []).slice((i + 1) * x.c, (i + 2) * x.c)) });
  function linkText(x) { const id = x.itemId || x.lid || x.ref || "", nm = (id && X.linkName(id)) || x.item || "", info = id ? X.linkInfo(id) : ""; return `Uses: ${[X.toolName(x.tool), nm].filter(Boolean).join(", ")}${info ? ` (${info.replace(/ · /g, ", ")})` : ""}`; }

  const clock = t => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const filled = t => t && t.rows && t.rows.some(r => r.some(c => String(c == null ? "" : c).trim()));
  function run(w, r) {
    const sm = r.summary || { steps: [], timers: [] }, st = X.runStats(r);
    w.h2("The run"); w.text(`Started ${X.fmtStamp(r.startedAt)}${r.endedAt ? `, finished ${X.fmtStamp(r.endedAt)} (${X.fmtMins(r.endedAt - r.startedAt)})` : ", not finished"}`, { gap: 2 });
    w.text(`${st.stepsDone} of ${pl(st.steps, "step")} done${st.todos ? `, ${st.todosDone} of ${pl(st.todos, "to-do")} ticked` : ""}`, { gap: 6 });
    w.text("What was different this time", { bold: true, gap: 2 }); w.text(r.notes || "Nothing noted."); w.space(2);
    if (sm.samples > 1 || (r.sampleNames || []).length) { const names = (r.sampleNames || []).length ? r.sampleNames : Array.from({ length: sm.samples }, (_, i) => "Sample " + (i + 1)); w.text("Samples", { bold: true, gap: 2 }); w.table(["No.", "Name"], names.map((n, i) => [String(i + 1), n]), [0.12, 0.88]); }
    if (st.timers.length) { w.text("Timers", { bold: true, gap: 3, keep: 60 }); w.table(["Timer", "Started", "Ended", "Time"], st.timers.map(t => [t.label, t.startedAt ? clock(t.startedAt) : "", t.endedAt ? clock(t.endedAt) : t.watch ? "" : "not finished", t.ms ? X.fmtDur(t.ms) : ""]), [0.46, 0.18, 0.18, 0.18]); }
    if (st.skipped.length) { w.text("Left unticked", { bold: true, gap: 2, keep: 30 }); st.skipped.forEach(d => w.text(`Step ${d.step}: ${d.text}`, { gap: 1 })); w.space(4); }
    sm.steps.forEach(s => {
      const ts = (s.tables || (s.table ? [s.table] : [])).filter(filled), sp = s.samples || []; if (!ts.length && !sp.length) return;
      w.text(`Step ${s.n}: ${s.title}`, { bold: true, gap: 3, keep: 60 }); ts.forEach(t => w.table(t.columns, t.rows)); sp.forEach(q => w.table(["Sample", "Done"], q.rows.map(x => [x.name, x.done ? "yes" : "no"]), [0.8, 0.2]));
    });
  }

  /* ---------- results ---------- */
  /** An SVG drawn on this page as a JPEG for the PDF. */
  async function picture(svg, w, h) {
    const k = 1500 / w, img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace(/<svg([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, "")} width="${w}" height="${h}"${/font-family=/.test(a) ? "" : ' font-family="Figtree, Arial, Helvetica, sans-serif"'}>`)); await img.decode();
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext("2d"); g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.92);
  }
  const words = e => e.textContent.replace(/\s+/g, " ").trim();
  /** Walks a result pane and writes what it says: headings, graphs, tables, figures and notes. */
  async function pane(w, host) {
    const walk = async e => {
      if (e.dataset.report !== undefined) { if (e.dataset.report) w.text(e.dataset.report, { gap: 4 }); return; } // the tool says it in its own words, or leaves it out
      if (e.matches("button,details,input,select,textarea,.xpbar,.dtchips,.dtseg,label,.askhero")) return;
      if (e.matches("svg.xpsvg")) {
        const vb = (e.getAttribute("viewBox") || "0 0 380 280").split(/\s+/).map(Number); e.querySelectorAll("*").forEach(n => { const s = n.getAttribute("style") || "", cs = getComputedStyle(n); ["fill", "stroke"].forEach(a => { if (/var\(|color-mix/.test(s + (n.getAttribute(a) || "")) || n.getAttribute("class")) n.style[a] = cs[a]; }); });
        if (!e.getAttribute("xmlns")) e.setAttribute("xmlns", "http://www.w3.org/2000/svg"); w.image(await picture(e.outerHTML, vb[2], vb[3]), vb[2], vb[3], { maxW: 380, maxH: 420 }); return;
      }
      if (e.localName === "svg") return;
      if (e.localName === "h2" || e.localName === "h3") { const g = e.nextElementSibling, pic = g && (g.matches("svg.xpsvg") ? g : g.querySelector && !g.textContent.trim() ? g.querySelector("svg.xpsvg") : null) || (g && g.matches("svg") ? g : null); w.text(words(e), { bold: true, size: 11.5, gap: 3, keep: pic ? 300 : 60 }); return; }
      if (e.localName === "table") { const rows = [...e.rows].map(r => [...r.cells].map(words)); if (rows.length > 1) w.table(rows[0], rows.slice(1)); else if (rows.length) w.table(rows[0], []); return; }
      if (e.matches(".xpwarn")) { e.querySelectorAll("li").forEach(l => w.text("Note: " + words(l), { size: 9.5, gap: 2 })); return; }
      if (e.matches(".xpkv")) { w.table(["", ""], [...e.children].map(d => { const a = d.querySelector("small"), b = d.querySelector("b"), i = d.querySelector("i"); return [a ? words(a) : "", [b ? words(b) : "", i ? words(i) : ""].filter(Boolean).join(", ")]; }), [0.45, 0.55], { head: false }); return; }
      if (e.matches(".xpans")) { const b = e.querySelector(".xpbig"), s = [...e.children].filter(c => c !== b).map(words).filter(Boolean); if (b) w.text([...b.children].map(words).join(" ") || words(b), { bold: true, size: 13, gap: 2 }); s.forEach(t => w.text(t, { gap: 2 })); return; }
      if (e.localName === "p" || !e.children.length) { const t = words(e); if (t) w.text(t, { size: 9.5, color: 80, gap: 4 }); return; }
      for (const c of [...e.children]) await walk(c);
    };
    for (const c of [...host.children]) await walk(c);
  }
  async function assay(w, it) {
    const t = BSExp.T[it.tool]; if (!t || !t.ready(it)) { w.muted("Nothing has been entered here yet."); return; }
    const host = document.createElement("div"), c = JSON.parse(JSON.stringify(it)), last = t.report === undefined ? t.tabs.length - 1 : t.report; host.className = "dt xp"; host.setAttribute("aria-hidden", "true"); host.style.cssText = "position:fixed;left:-3000px;top:0;width:620px;" + X.cv(t.hue); document.body.appendChild(host);
    const none = () => {}, P = { it: c, root: host, panes: [host], save: none, later: none, draw: none, tab: none };
    BSExp.printing(true); try { t.draw(last, c, host, P); await pane(w, host); } finally { BSExp.printing(false); host.remove(); }
  }
  async function dataset(w, ds) {
    const c = await X.chartPicture(ds).catch(() => null); if (c) { w.image(c.url, c.w, c.h, { maxW: 420, maxH: 300 }); c.notes.forEach(n => w.text(n, { size: 9.5, color: 80, gap: 2 })); }
    const s = document.createElement("div"); s.innerHTML = X.statsHTML(ds); if (s.querySelector("table")) { w.text("Summary", { bold: true, gap: 3, keep: 60 }); await pane(w, s); }
    const rows = ds.rows || []; if (rows.length <= 60 && ds.columns.length <= 8) { w.text("Data", { bold: true, gap: 3, keep: 60 }); w.table(ds.columns, rows); } else w.muted(`The table has ${pl(rows.length, "row")} and ${pl(ds.columns.length, "column")}. Export it as CSV from Tables, stats & graphs for the full data.`);
  }
  async function curve(w, it) {
    const r = BSBoards.make("Curve").report(it), m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(r.svg); if (m) w.image(await picture(r.svg, +m[1], +m[2]), +m[1], +m[2], { maxW: 380, maxH: 320 });
    r.lines.forEach(l => w.text(l, { gap: 1 })); w.space(3); if (r.pts.length) { const off = r.pts.some(p => p[2]); w.table([it.xLabel || "x", it.yLabel || "y"].concat(off ? [""] : []), r.pts, off ? [0.4, 0.4, 0.2] : null); }
    if (r.unknowns.length) { w.text("Unknowns", { bold: true, gap: 3, keep: 60 }); w.table(["Name", "Reading", "Result", "Note"], r.unknowns, [0.28, 0.16, 0.26, 0.3]); }
  }
  const results = () => X.Store.list("assay").filter(i => TYPE[i.tool]).map(i => ({ it: i, type: TYPE[i.tool], go: assay })).concat(X.Store.list("dataset").map(i => ({ it: i, type: "Table and graph", go: dataset })), X.Store.list("curve").map(i => ({ it: i, type: "Standard curve", go: curve }))).sort((a, b) => X.byRecent(a.it, b.it));

  async function make({ title, who, p, r, steps, photos, picks }) {
    const w = await X.pdfWriter(title); w.h1(title);
    w.muted([who, "Made " + X.fmtStamp(Date.now())].filter(Boolean).join(", "));
    if (r) run(w, r);
    if (picks.length) { const room = q => (q.go === curve || q.go === dataset || q.it.tool === "growth" ? 330 : 140); w.h2("Results", room(picks[0]) + 50); for (const q of picks) { w.text(q.it.name || "Untitled", { size: 12.5, bold: true, gap: 1, keep: room(q) }); w.muted(q.type); try { await q.go(w, q.it); } catch (e) { if (window.BSSafe) BSSafe.note("report", e); w.muted("This one could not be drawn: " + (e.message || e)); } w.space(8); } }
    if (p && steps) await protocol(w, p, { photos });
    w.space(10); w.muted("Signed: ____________________________    Date: ______________");
    return w.save(X.slugify(title) + "-report.pdf");
  }

  /* ---------- the sheet ---------- */
  function open({ protocolId, runId } = {}) {
    const p = protocolId ? X.protocol(protocolId) : null, runs = protocolId ? X.runsFor(protocolId) : [], one = runId ? X.Store.get(runId) : null; if (one && !runs.some(r => r.id === one.id)) runs.unshift(one); if (!p && !runs.length) { X.toast("That protocol is not here any more."); return; }
    const e = X.esc, cur = one || runs[0], all = results(), text = JSON.stringify(p || {}), linked = new Set(all.filter(q => text.includes(`"${q.it.id}"`)).map(q => q.it.id)), pics = p ? (p.nodes || []).reduce((n, s) => n + (s.items || []).filter(x => x.k === "img").length, 0) : 0;
    const list = all.filter(q => linked.has(q.it.id)).concat(all.filter(q => !linked.has(q.it.id))), few = Math.max(5, linked.size); let more = false;
    const sw = (id, on, t, s = "") => `<label class="srow"><span class="grow"><span class="srowt">${t}</span>${s ? `<span class="srows">${s}</span>` : ""}</span><input type="checkbox" class="sw2" id="${id}" ${on ? "checked" : ""}></label>`;
    const row = q => `<label class="srow"><span class="grow"><span class="srowt" style="overflow-wrap:anywhere">${e(q.it.name || "Untitled")}</span><span class="srows">${q.type}, ${e(X.fmtWhen(q.it.updatedAt || q.it.createdAt || Date.now()))}${linked.has(q.it.id) ? ", linked in this protocol" : ""}</span></span><input type="checkbox" class="sw2" data-res="${e(q.it.id)}" ${linked.has(q.it.id) ? "checked" : ""}></label>`;
    const sh = X.openSheet(X.sheetHead("Make a report", "One PDF with the protocol, the run and the results you choose.") + `<div class="set2 stack" style="gap:12px">
      <div class="sgroup pad"><label class="sfld"><span>Title</span><input id="rpT" maxlength="100" value="${e((p && p.name) || (cur && cur.protocolTitle) || "Report")}"></label><label class="sfld"><span>Name on the report</span><input id="rpW" maxlength="60" value="${e(X.userName())}" placeholder="Leave empty for none"></label></div>
      <div class="sgroup">${p ? sw("rpS", true, "The protocol", pl((p.nodes || []).filter(n => n.kind === "step").length, "step") + " and the materials") : ""}${pics ? sw("rpP", true, "Photos on the steps", pl(pics, "photo")) : ""}${runs.length ? sw("rpR", true, "The run", "Times, ticks, tables and your notes") : ""}</div>
      ${runs.length > 1 ? `<div class="sgroup pad" id="rpRuns"><label class="sfld"><span>Which run</span><select id="rpRun">${runs.map(r => `<option value="${e(r.id)}" ${cur && r.id === cur.id ? "selected" : ""}>${e(X.fmtWhen(r.startedAt))}${r.endedAt ? ", " + X.fmtMins(r.endedAt - r.startedAt) : ""}</option>`).join("")}</select></label></div>` : ""}
      <div class="slabel" style="font-weight:700">Results and graphs</div>${list.length ? `<div class="sgroup" id="rpL">${list.slice(0, few).map(row).join("")}</div>${list.length > few ? `<button type="button" class="sbtn" id="rpM">Show all ${list.length}</button>` : ""}` : `<p class="small muted" style="margin:0">Saved qPCR runs, growth curves, kinetics, digests, plate readings, standard curves and tables show up here.</p>`}
      <p class="small" id="rpMsg" role="status" style="margin:0"></p><button type="button" class="sbtn pri" id="rpGo">Make the PDF</button></div>`, { label: "Make a report" });
    const q = s => sh.querySelector(s), on = s => !!(q(s) && q(s).checked);
    if (q("#rpM")) q("#rpM").onclick = () => { if (more) return; more = true; q("#rpL").insertAdjacentHTML("beforeend", list.slice(few).map(row).join("")); q("#rpM").remove(); };
    if (q("#rpR") && q("#rpRuns")) q("#rpR").onchange = () => { q("#rpRuns").hidden = !on("#rpR"); };
    q("#rpGo").onclick = async () => {
      const picks = [...sh.querySelectorAll("[data-res]:checked")].map(b => all.find(x => x.it.id === b.dataset.res)).filter(Boolean), r = on("#rpR") ? X.Store.get(q("#rpRun") ? q("#rpRun").value : cur.id) : null, steps = on("#rpS");
      if (!picks.length && !r && !steps) { q("#rpMsg").textContent = "Turn on at least one part."; return; }
      const b = q("#rpGo"); b.disabled = true; q("#rpMsg").textContent = "Making the PDF…";
      try { await make({ title: q("#rpT").value.trim() || "Report", who: q("#rpW").value.trim(), p, r, steps, photos: on("#rpP"), picks }); X.closeSheet(); }
      catch (err) { if (window.BSSafe) BSSafe.note("report", err); q("#rpMsg").textContent = "The PDF could not be made: " + (err.message || err); b.disabled = false; }
    };
  }
  window.BSReport = { init(ctx) { X = ctx; }, open, make, protocol, results };
})();

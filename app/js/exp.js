/* BenchSide experimental tools, part 1: the shared page frame, and qPCR, growth curves, enzyme kinetics, restriction
 * sites and plate reader. The maths is in js/assays.js (tested against outside references); this file only draws.
 * js/exp-store.js adds reagent stock and the freezer map. The app hands over its helpers in BSExp.init(ctx).
 * Every saved piece of work is one synced item: {kind:"assay", tool:"qpcr", name, ...}, opened at #x-<id>. */
(function () {
  "use strict";
  const A = window.BenchAssays, C = window.BenchCore;
  let X = null; // {Store, esc, cv, fmt, toast, haptic, openSheet, closeSheet, sheetHead, saveFile, copyText, newId, go, openTable, bin, art, byRecent, fmtWhen, loadXls}
  const T = {}; // tool id -> definition
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => X.esc(s), num = v => (v === "" || v === null || v === undefined ? NaN : C.toNumber(v));
  const pl = (n, w) => n.toLocaleString("en-US") + " " + w + (n === 1 ? "" : "s");
  const small = v => (v === "" || v === null || v === undefined ? NaN : C.toNumber(C.plainNumber(v, true))); // an OD or an efficiency is never in the thousands: 1,948 is 1.948
  const sig = (v, n = 3) => (Number.isFinite(v) ? X.fmt(v, n) : "–");
  const pText = p => (!Number.isFinite(p) ? "–" : p < 0.001 ? "<0.001" : p.toFixed(3));
  const ico = (d, w = 20, s = 2.2) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = { plus: '<path d="M12 5v14M5 12h14"/>', chev: '<path d="M9 5l7 7-7 7"/>', file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 11.500v5.500M9.500 14l2.500-2.500 2.500 2.500"/>', warn: '<path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>' };

  /* ---------- look ---------- */
  const CSS = `
.xp{--sm:100%}:root[data-theme="dark"] .xp{--sm:66%}
.xp .dttop{padding:0 2px;margin:-10px 0 -4px}.xpname{border:0!important;background:transparent!important;padding:0!important;min-height:48px!important;font:inherit!important;font-size:24px!important;font-weight:700!important;letter-spacing:-.03em;color:var(--ink);width:100%;border-radius:8px}.xpname:focus{outline:0;box-shadow:0 3px 0 var(--accent)}
.xp .dttabs{grid-template-columns:repeat(var(--n),minmax(0,1fr))}.xp .dttabs [aria-selected=true]{background:var(--chosen);color:var(--ink);box-shadow:0 0 0 2px var(--out)}
.xp .dtchip{border-color:var(--out);color:var(--ink)}.xp .dtchip[aria-pressed=true],.xp .dtseg [aria-checked=true]{background:var(--chosen);color:var(--ink)}
.xpgrid{display:flex;flex-direction:column;gap:14px}:root[data-theme="dark"] .xp .dtcard .th{color:color-mix(in srgb,var(--c) 52%,#fff);background:color-mix(in srgb,var(--c) 32%,var(--surface))}
.xpgrid .pane{display:none;flex-direction:column;gap:14px;min-width:0}.xp[data-tab="0"] [data-p="0"],.xp[data-tab="1"] [data-p="1"],.xp[data-tab="2"] [data-p="2"]{display:flex;animation:wIn .22s cubic-bezier(.2,.9,.3,1) backwards}
@media (min-width:760px){.xpgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:start}.xpgrid .pane,.xp[data-tab] .pane{display:flex}.xp .dttabs{display:none}.xpgrid .pane:nth-child(3){grid-column:1/-1}}
.xpt-w{border:2px solid var(--out);border-radius:16px;overflow:auto;max-height:calc(var(--vh,1vh)*52);overscroll-behavior:contain;background:var(--surface)}
.xpt{border-collapse:separate;border-spacing:0;width:100%}.xpt th,.xpt td{padding:0;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}.xpt tr>:last-child{border-right:0}
.xpt thead th{position:sticky;top:0;z-index:1;background:var(--surface-2);text-align:left;font-size:14px;font-weight:700;color:var(--ink);padding:0 10px;height:46px;white-space:nowrap}.xpt thead th:has(input){padding:0}
.xpt tbody tr:last-child td{border-bottom:0}.xpt thead th{vertical-align:middle}.xpt input{display:block;width:100%!important;field-sizing:content;min-width:74px;max-width:220px;min-height:48px!important;box-sizing:border-box;border:0!important;border-radius:0!important;background:transparent!important;color:var(--ink);font:inherit;font-size:16px;font-variant-numeric:tabular-nums;padding:4px 10px!important}.xpt th:only-child input,.xpt td input{max-width:none}.xpt thead input{font-size:14px;font-weight:700;min-height:46px!important}.xpt input:focus{outline:0;box-shadow:inset 0 0 0 2px var(--accent)}.xpbar .btn[data-x=import]{flex-basis:100%}.xp details summary{list-style:none}.xp details summary::-webkit-details-marker{display:none}.xp details summary svg{margin-left:auto;transition:transform .2s}.xp details[open] summary svg{transform:rotate(90deg)}
.xpbar{display:flex;gap:8px;flex-wrap:wrap}.xpbar .btn{flex:1 1 130px;justify-content:center;border:2px solid var(--out)}.xp .btn,.xps .btn{border:2px solid var(--out)}.xps .btn.danger{border-color:var(--dead)}
.xpbig{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.xpbig b{font-size:34px;letter-spacing:-.04em;line-height:1.05;font-variant-numeric:tabular-nums}.xpbig span{font-size:16px;font-weight:600;color:var(--muted)}
.xpans{border:2px solid var(--out);border-radius:20px;background:var(--pale);color:var(--ink);padding:14px 16px;display:flex;flex-direction:column;gap:6px}.xpans small{font-size:14.5px;font-weight:600}.xpans .xpbig span{color:inherit}
.xpkv{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}.xpkv div{border:2px solid var(--line);border-radius:14px;padding:9px 12px}.xpkv small{display:block;font-size:13.5px;font-weight:600;color:var(--muted)}.xpkv b{font-size:18.5px;font-variant-numeric:tabular-nums}.xpkv i{display:block;font-style:normal;font-size:13.5px;color:var(--muted)}
.xptab{width:100%;border-collapse:collapse;font-size:15px;font-variant-numeric:tabular-nums}.xptab th{font-size:13.5px;text-align:right;color:var(--muted);font-weight:600;padding:6px 5px;border-bottom:2px solid var(--out)}.xptab td{text-align:right;padding:10px 5px;border-bottom:1px solid var(--line)}.xptab tr>:first-child{text-align:left;font-weight:600;overflow-wrap:anywhere}.xptab tr:last-child td{border-bottom:0}.xptab td b{font-size:16.5px}
.xpwarn{display:flex;gap:10px;align-items:flex-start;padding:11px 13px;border:2px solid var(--out);border-radius:16px;background:var(--warn-soft);color:var(--ink);font-size:14.5px;line-height:1.4}.xpwarn svg{flex:0 0 auto;margin-top:1px}.xpwarn ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:7px;min-width:0}
.xpsvg{display:block;width:100%;height:auto;max-width:560px;margin:0 auto}.xpsvg text{font-family:Figtree,system-ui,sans-serif}
.xp .dtsec h2{font-size:19px;letter-spacing:-.02em}.xpmono{font-family:var(--f-mono);font-size:15px;line-height:1.5}
.xp textarea{border:2px solid var(--out);border-radius:16px;background:var(--surface);color:var(--ink);padding:12px;font-size:16px;width:100%;box-sizing:border-box}.xp label.f input,.xp label.f select,.xps label.f input,.xps label.f select,.xps label.f textarea,.xpsearch input{border:2px solid var(--out)!important;border-radius:15px;background:var(--surface);color:var(--ink);min-height:52px}
.xpsearch{position:relative}.xpsearch input{width:100%;box-sizing:border-box;border-radius:26px;font:inherit;font-size:16.5px;padding:0 18px 0 48px}.xpsearch svg{position:absolute;left:17px;top:16px;color:var(--muted);pointer-events:none}
.xpenz{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}.xpenz button{min-height:56px;border:2px solid var(--out);border-radius:15px;background:var(--surface);color:var(--ink);font:inherit;text-align:left;padding:6px 11px;display:flex;flex-direction:column;justify-content:center;line-height:1.2}.xpenz b{font-size:15.5px}.xpenz small{font-size:13px;color:var(--muted)}.xpenz [aria-pressed=true]{background:var(--chosen)}.xpenz [aria-pressed=true] small{color:var(--ink)}
.xpplate{overflow:auto;border:2px solid var(--out);border-radius:16px;padding:8px;background:var(--surface);touch-action:pan-x pan-y}.xpplate>div{display:grid;gap:3px;align-items:center}.xpplate .h{border:0;background:none;color:var(--muted);font:inherit;font-size:12.5px;font-weight:700;padding:0;min-width:0;min-height:22px}
.xpw{aspect-ratio:1;min-width:0;border:1.5px solid var(--out);border-radius:50%;padding:0;font:inherit;font-size:11.5px;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums;overflow:hidden;background:color-mix(in srgb,var(--heat) var(--v,0%),var(--surface))}.xpw.sel{box-shadow:0 0 0 3px var(--ink)}.xpw.blank{border-style:dashed;border-width:2.5px}.xpw.none{opacity:.35}.xpw.big{border-radius:12px;min-height:46px;aspect-ratio:auto}
.xpplate.roomy{max-height:calc(var(--vh,1vh)*62)}.roomy .h{min-height:44px;font-size:15px}
.xplane{font-size:14px}
.xp .xpnote{margin:0;font-size:14.5px;line-height:1.45;color:var(--muted)}
.xpmini{display:grid;gap:1.5px;width:46px}.xpmini i{aspect-ratio:1;border-radius:2px;background:color-mix(in srgb,var(--c) 22%,var(--surface))}.xpmini i.on{background:var(--c)}
.xpnew{font-size:14.5px;line-height:1.45;color:var(--muted);margin:0;padding:0 2px}
`;

  /* ---------- tables you type or paste into ---------- */
  const SHOW = 150;
  // g: {heads:[text], edit:[bool], num:[bool], rows:[[...]], ph:[...]}. Rows are stored without the empty one at the end.
  function gridHTML(g, label) {
    const row = (r, i) => `<tr>${g.heads.map((h, c) => `<td><input data-r="${i}" data-c="${c}" value="${esc(r[c] === undefined ? "" : r[c])}" ${g.num[c] ? 'inputmode="decimal"' : ""} ${i === 0 && !g.rows.length && g.ph ? `placeholder="${esc(g.ph[c] || "")}"` : ""} autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${esc(h || "Column " + (c + 1))}, row ${i + 1}"></td>`).join("")}</tr>`;
    g.html = row;
    return `<div class="xpt-w"><table class="xpt" aria-label="${esc(label)}"><thead><tr>${g.heads.map((h, c) => `<th>${g.edit && g.edit[c] ? `<input data-h="${c}" value="${esc(h)}" aria-label="Name of column ${c + 1}" placeholder="Name">` : esc(h)}</th>`).join("")}</tr></thead><tbody>${g.rows.slice(0, SHOW).map(row).join("")}${g.rows.length < SHOW ? row([], g.rows.length) : ""}</tbody></table></div>${g.rows.length > SHOW ? `<p class="xpnote">Showing the first ${SHOW} of ${g.rows.length} rows. The results use all of them.</p>` : ""}`;
  }
  const tidyRows = rows => { while (rows.length && !(rows[rows.length - 1] || []).some(x => String(x ?? "").trim())) rows.pop(); for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = []; return rows; };
  function gridWire(root, g, changed, redraw) {
    const t = $(".xpt", root); if (!t) return;
    const put = (r, c, v) => { while (g.rows.length <= r) g.rows.push([]); g.rows[r][c] = v; };
    t.addEventListener("input", e => {
      const el = e.target; if (el.dataset.h !== undefined) { g.heads[+el.dataset.h] = el.value; changed(); return; }
      if (el.dataset.r === undefined) return; const r = +el.dataset.r; put(r, +el.dataset.c, el.value.trim()); tidyRows(g.rows);
      const body = t.tBodies[0]; if (r === body.rows.length - 1 && el.value.trim() && body.rows.length < SHOW) body.insertAdjacentHTML("beforeend", g.html([], body.rows.length)); changed();
    });
    t.addEventListener("paste", e => {
      const el = e.target, s = (e.clipboardData || {}).getData && e.clipboardData.getData("text"); if (!s || !/[\t\n]/.test(s.trim()) || el.dataset.r === undefined) return;
      e.preventDefault(); s.replace(/\r/g, "").replace(/\n+$/, "").split("\n").forEach((l, i) => l.split("\t").forEach((v, j) => { const c = +el.dataset.c + j; if (c < g.heads.length) put(+el.dataset.r + i, c, v.trim()); }));
      settle(); tidyRows(g.rows); changed(); redraw(); X.toast("Pasted.");
    });
    const settle = () => { const t2 = C.settleCommas(g.rows.map(r => r || [])); if (t2.some((r, i) => r.some((v, c) => v !== (g.rows[i] || [])[c]))) { t2.forEach((r, i) => { g.rows[i] = r; }); return true; } return false; };
    t.addEventListener("change", e => { if (e.target.dataset.r !== undefined && /,/.test(e.target.value) && settle()) { $$("input[data-r]", t).forEach(i => { const v = (g.rows[+i.dataset.r] || [])[+i.dataset.c]; if (v !== undefined && i.value !== v) i.value = v; }); changed(); } });
    t.addEventListener("keydown", e => { if (e.key !== "Enter" || e.target.dataset.r === undefined) return; e.preventDefault(); const n = $(`[data-r="${+e.target.dataset.r + 1}"][data-c="${e.target.dataset.c}"]`, t); if (n) n.focus(); });
  }
  // one sheet for every "paste or open a file"; done(rows, name, text) may throw, and the message is shown
  function importSheet({ title, hint, ph, done }) {
    const sh = X.openSheet(X.sheetHead(title, hint) + `<div class="xps stack" style="gap:14px"><label class="dtpick">${ico(I.file, 26, 2)}<span><b>Open a file</b><small>CSV, TSV, text or Excel</small></span><input type="file" class="sr" accept=".csv,.tsv,.txt,.asc,.xlsx,.fa,.fasta,.gb,.gbk,.seq,text/*"></label>
      <label class="f">Or paste it here<textarea rows="6" placeholder="${esc(ph || "")}" spellcheck="false" autocapitalize="off"></textarea></label><p class="small" role="status" style="margin:0;color:var(--dead);font-weight:600"></p><button type="button" class="btn primary" data-go>Use this</button></div>`, { label: title });
    const say = m => { $("[role=status]", sh).textContent = m; };
    const run = (text, name, rows) => { if (!text.trim()) { say("Paste something or open a file first."); return; } try { done(C.settleCommas(rows || C.parseDelimited(text)), name, text); X.closeSheet(); } catch (e) { say(e.message || "That could not be read."); } };
    $("[data-go]", sh).onclick = () => run($("textarea", sh).value, "");
    $("input[type=file]", sh).onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return; const base = f.name.replace(/\.[^.]+$/, "");
      try { if (/\.xlsx$/i.test(f.name)) { const rows = await window.BSXlsx.read(await f.arrayBuffer()); run(rows.map(r => r.join("\t")).join("\n"), base, rows); } else run(await f.text(), base); } catch (err) { say(err.message || "That file could not be read."); }
      e.target.value = "";
    };
  }

  /* ---------- charts: one drawing for the screen and for a saved picture ---------- */
  const SER = ["#2F7FB0", "#C1532C", "#3E9B5C", "#8C5BB5", "#B98A12", "#C24A84", "#2A8CA6", "#6B7280", "#7F9A1C", "#A24BB0"];
  let PRINT = false; // a report draws the same result pane in paper colours
  const ser = (i, live) => { const k = SER[i % SER.length]; return live && !PRINT ? `color-mix(in srgb,${k} var(--sm),#fff)` : k; };
  const paint = live => (live && !PRINT ? { ink: "var(--ink)", mut: "var(--muted)", line: "var(--line)", card: "var(--surface)", amb: "var(--amb)" } : { ink: "#16201C", mut: "#55625C", line: "#DCE1DE", card: "#FFFFFF", amb: window.BSTheme ? BSTheme.now(false).pool : "#F2BE62" });
  function ticks(lo, hi, n = 5) { const raw = (hi - lo) / n, e = 10 ** Math.floor(Math.log10(raw)), f = raw / e, s = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * e, out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(+v.toPrecision(12)); return out; }
  function logTicks(lo, hi) { const all = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= lo * 0.999 && v <= hi * 1.001) all.push(v); } return all.length > 7 ? all.filter(v => /^1e|^1(0*)$|^0\.0*1$/.test(String(+v.toPrecision(3)))) : all; }
  function plot({ live, w = 380, h = 280, x, y, body, alt }) {
    const P = paint(live), L = 52, R = 14, Tp = 12, B = 46, lx = x.log ? Math.log10 : v => v, ly = y.log ? Math.log10 : v => v, x0 = lx(x.lo), x1 = lx(x.hi), y0 = ly(y.lo), y1 = ly(y.hi);
    const px = v => L + (lx(v) - x0) / (x1 - x0 || 1) * (w - L - R), py = v => h - B - (ly(v) - y0) / (y1 - y0 || 1) * (h - B - Tp), f = v => String(+v.toPrecision(3));
    const yt = y.ticks || (y.log ? logTicks(y.lo, y.hi) : ticks(y.lo, y.hi)), xt = x.ticks || (x.log ? logTicks(x.lo, x.hi) : ticks(x.lo, x.hi));
    return `<svg class="xpsvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(alt || "Chart")}">${yt.map(v => `<path d="M${L} ${py(v).toFixed(1)}H${w - R}" style="stroke:${P.line}" stroke-width="1"/><text x="${L - 7}" y="${(py(v) + 4.5).toFixed(1)}" text-anchor="end" font-size="13" style="fill:${P.mut}">${f(v)}</text>`).join("")}
      ${xt.map(v => `<text x="${px(v).toFixed(1)}" y="${h - B + 18}" text-anchor="middle" font-size="13" style="fill:${P.mut}">${esc(x.name ? x.name(v) : f(v))}</text>`).join("")}<path d="M${L} ${Tp}V${h - B}H${w - R}" fill="none" style="stroke:${P.ink}" stroke-width="2" stroke-linecap="round"/>
      <text x="${(L + w - R) / 2}" y="${h - 7}" text-anchor="middle" font-size="14" font-weight="600" style="fill:${P.ink}">${esc(x.label || "")}</text><text transform="translate(13 ${(Tp + h - B) / 2}) rotate(-90)" text-anchor="middle" font-size="14" font-weight="600" style="fill:${P.ink}">${esc(y.label || "")}</text>${body(px, py, P)}</svg>`;
  }
  const dot = (x, y, k, P, r = 4.6) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" style="fill:${k};stroke:${P.card}" stroke-width="1.5"/>`;
  const line = (pts, k, w = 2.6, x = "") => (pts.length > 1 ? `<path d="M${pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L")}" fill="none" style="stroke:${k}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${x}/>` : "");
  const fileName = s => (String(s || "BenchSide").replace(/[^\p{L}\p{N} ._-]+/gu, "").trim() || "BenchSide").slice(0, 60);
  async function savePng(svg, name) {
    const m = /viewBox="0 [\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg); if (!m) { X.toast("There is no chart to save yet."); return; }
    const w = +m[1], h = +m[2], k = 1400 / w;
    const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace("<svg ", `<svg font-family="Figtree, Arial, Helvetica, sans-serif" width="${w}" height="${h}" `));
    try { await img.decode(); } catch (e) { X.toast("The picture could not be made."); return; }
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext("2d"); g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    if (await X.saveFile(fileName(name) + ".png", c.toDataURL("image/png").split(",")[1], "image/png", true) === true) X.toast("Picture saved.");
  }
  const tsv = rows => rows.map(r => r.join("\t")).join("\n");
  const csv = rows => rows.map(r => r.map(v => { v = String(v ?? ""); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",")).join("\n");
  const warnHTML = w => (w && w.length ? `<div class="xpwarn">${ico(I.warn, 22, 2)}<ul>${w.slice(0, 6).map(t => `<li>${esc(t)}</li>`).join("")}${w.length > 6 ? `<li>and ${w.length - 6} more like these.</li>` : ""}</ul></div>` : "");
  const chips = (attr, list, on) => `<div class="dtchips">${list.map(v => `<button type="button" class="dtchip" data-x="${attr}" data-v="${esc(v)}" aria-pressed="${on(v)}">${esc(v)}</button>`).join("")}</div>`;
  const seg = (attr, list, cur, label) => `<div class="dtseg" role="radiogroup" aria-label="${label}">${list.map(([v, l]) => `<button type="button" role="radio" data-x="${attr}" data-v="${v}" aria-checked="${v === cur}">${l}</button>`).join("")}</div>`;
  const sel = (f, list, cur, label) => `<label class="f">${label}<select data-f="${f}">${list.map(v => (Array.isArray(v) ? v : [v, v])).map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
  const inp = (f, v, label, ph = "", type = "decimal") => `<label class="f">${label}<input data-f="${f}" value="${esc(v ?? "")}" placeholder="${esc(ph)}" ${type === "decimal" ? 'inputmode="decimal"' : ""} autocomplete="off"></label>`;
  const nothing = (id, text) => `<section class="dtsec"><div class="askhero" style="padding:6px 0">${X.art(id, 130)}<p>${esc(text)}</p></div></section>`;

  /* ---------- list and page ---------- */
  const tabOf = {};
  const save = it => X.Store.put(it, true);
  function create(tool, data, tab) { const it = Object.assign({ id: X.newId(), kind: "assay", tool, createdAt: Date.now() }, data); save(it); if (tab !== undefined) tabOf[it.id] = tab; X.go("x-" + it.id); return it; }
  function renderList(id) {
    const t = T[id], list = X.Store.list("assay").filter(i => i.tool === id).sort(X.byRecent), main = $("#main");
    main.innerHTML = `<div class="dt xp" style="${X.cv(t.hue)}"><button type="button" class="dtnew" data-x="new">${ico(I.plus, 20, 2.6)}${t.add}</button>${list.length ? `<div class="dtlist">${list.map(i => { let s = ""; try { s = t.sum(i); } catch (e) { s = ""; } return `<button type="button" class="dtcard" data-open="${esc(i.id)}"><span class="th">${X.icon(id, 38)}</span><span class="tx"><b>${esc(i.name || "Untitled")}</b><span>${esc(s)}</span><small>${esc(X.fmtWhen(i.updatedAt || i.createdAt))}</small></span>${ico(I.chev)}</button>`; }).join("")}</div>`
      : `<div class="askhero">${X.art(id, 180)}<h2>${t.none}</h2><p>${t.what}</p></div><button type="button" class="dtex" data-x="ex"><i>Recommended</i>${ico(I.plus, 18, 2.4)}${t.exName}</button>`}${t.extra ? t.extra() : ""}</div>`;
    main.onclick = e => { const o = e.target.closest("[data-open]"); if (o) { X.haptic("tap"); X.go("x-" + o.dataset.open); return; } const b = e.target.closest("[data-x]"); if (!b) return; X.haptic("tap"); if (b.dataset.x === "new") create(id, Object.assign({ name: t.fresh }, t.blank()), 0); else if (b.dataset.x === "ex") create(id, t.example(), t.exTab === undefined ? 1 : t.exTab); };
    if (t.extraWire) t.extraWire(main);
  }
  function renderItem(it) {
    const t = T[it.tool], main = $("#main"); let tab = tabOf[it.id] ?? (t.ready(it) ? t.home || 1 : 0);
    main.innerHTML = `<div class="dt xp" data-tab="${tab}" style="${X.cv(t.hue)};--n:${t.tabs.length}"><div class="dttop"><input class="xpname" data-f="name" value="${esc(it.name || "")}" aria-label="Name" placeholder="Name"></div><div class="dttabs" role="tablist">${t.tabs.map((l, i) => `<button type="button" role="tab" data-x="tab" data-v="${i}" aria-selected="${i === tab}">${l}</button>`).join("")}</div><div class="xpgrid">${t.tabs.map((_, i) => `<div class="pane" data-p="${i}"></div>`).join("")}</div></div>`;
    const root = main.firstElementChild, panes = $$(".pane", root); root.style.setProperty("--hdr", ($("#top").offsetHeight + 8) + "px");
    let timer = null;
    const P = { it, root, panes, save: () => save(it), draw: i => { if (i === undefined) { t.tabs.forEach((_, k) => t.draw(k, it, panes[k], P)); return; } t.draw(i, it, panes[i], P); },
      later: () => { save(it); clearTimeout(timer); timer = setTimeout(() => { if (root.isConnected) (t.outs || [t.tabs.length - 1]).forEach(k => P.draw(k)); }, 260); },
      tab: i => { tab = i; tabOf[it.id] = i; root.dataset.tab = i; $$(".dttabs button", root).forEach((b, k) => b.setAttribute("aria-selected", String(k === i))); window.scrollTo(0, 0); } };
    P.draw();
    main.onclick = e => { const b = e.target.closest("[data-x]"); if (!b || b.disabled) return; X.haptic("tap"); if (b.dataset.x === "tab") { P.tab(+b.dataset.v); return; } const f = t.acts[b.dataset.x]; if (f) f(it, b.dataset.v, P, b); };
    main.oninput = main.onchange = e => { const f = e.target.dataset && e.target.dataset.f; if (!f) return; if (e.type === "change" && e.target.tagName !== "SELECT") return; if (e.type === "input" && e.target.tagName === "SELECT") return; const k = f.split("."); if (k.length > 1) (it[k[0]] = it[k[0]] || {})[k.slice(1).join(".")] = e.target.value; else it[f] = e.target.value; if (f === "name") save(it); else { P.later(); if (t.changed) t.changed(f, it, P); } };
  }
  const dataPane = (host, it, P, { label, note, before = "", after = "", num: nums, edit, ph, title = "Readings" }) => {
    host.innerHTML = `${before}<section class="dtsec"><h2>${title}</h2><p class="xpnote">${note}</p><div data-gridbox></div><div class="xpbar"><button type="button" class="btn" data-x="import">Paste or open a file</button>${edit ? `<button type="button" class="btn" data-x="addcol">Add a column</button>` : ""}<button type="button" class="btn" data-x="clear" ${it.rows.length ? "" : "disabled"}>Clear</button></div></section>${after}`;
    const g = { heads: it.heads, edit, num: nums, rows: it.rows, ph }, box = $("[data-gridbox]", host);
    box.innerHTML = gridHTML(g, label); gridWire(box, g, () => { const c = $("[data-x=clear]", host); if (c) c.disabled = !it.rows.length; P.later(); }, () => P.draw(0));
  };
  const clearAct = (it, v, P) => { const old = it.rows; it.rows = []; P.save(); P.draw(); X.toast("Table cleared.", "Undo", () => { it.rows = old; P.save(); P.draw(); }); };

  /* ========== qPCR ========== */
  const HOUSE = /^(gapdh|actb|b-?actin|β-?actin|18s( rrna)?|rn18s1?|hprt1?|b2m|rplp0|36b4|tbp|gusb|ppia|ywhaz|rpob|16s( rrna)?|gyrb|act1|ef1a|ubq\d*)$/i, CTRL = /^(ctrl|control|untreated|vehicle|mock|wt|wild ?type|nc|dmso|pbs)\b/i;
  const qRows = it => it.rows.map(r => ({ sample: r[0], group: r[1], target: r[2], ct: r[3] }));
  const uniqCol = (it, c) => [...new Set(it.rows.map(r => String(r[c] || "").trim()).filter(Boolean))];
  const qGroups = it => { const g = uniqCol(it, 1); return g.length ? g : uniqCol(it, 0); };
  function qRead(rows) {
    if (!rows.length) throw new Error("Nothing to read there.");
    const find = (h, re) => h.findIndex(c => re.test(String(c).trim())); let hi = -1, at = null;
    for (let i = 0; i < Math.min(rows.length, 60); i++) { const h = rows[i], ct = find(h, /^(c[tqр]|cт|ct mean|cq mean|cp|ct value|cq value)$/i), s = find(h, /^(sample|sample[ _]name|samples|name)$/i), t = find(h, /^(target|target[ _]name|gene|detector|assay|primer|primers)$/i); if (ct >= 0 && s >= 0 && t >= 0) { hi = i; at = [s, find(h, /^(group|biological[ _](group|set)[ _]?(name)?|condition|treatment)$/i), t, ct]; break; } }
    let out;
    if (at) out = rows.slice(hi + 1).map(r => at.map(c => (c < 0 ? "" : String(r[c] ?? "").trim())));
    else { const w = Math.max(...rows.map(r => r.length)); if (w < 3) throw new Error("Needs columns named Sample, Target and Ct (or Cq)."); out = rows.map(r => (w >= 4 ? r.slice(0, 4) : [r[0], "", r[1], r[2]]).map(v => String(v ?? "").trim())); if (out.length && !Number.isFinite(num(out[0][3])) && !/undet|n\/?a/i.test(out[0][3])) out.shift(); }
    out = out.filter(r => r[0] && r[2]); if (!out.length) throw new Error("No wells with a sample and a target were found.");
    let guessed = false; if (!out.some(r => r[1])) { guessed = true; out.forEach(r => { r[1] = r[0].replace(/[\s_.-]*(rep|r|#|n)?[\s_.-]*\d+$/i, "") || r[0]; }); }
    return { rows: out, guessed };
  }
  const qAuto = it => { const t = uniqCol(it, 2), g = qGroups(it); it.refs = (it.refs || []).filter(r => t.includes(r)); if (!it.refs.length) { const h = t.filter(x => HOUSE.test(x)); if (h.length) it.refs = h; } if (!g.includes(it.control)) it.control = g.find(x => CTRL.test(x)) || g[0] || ""; };
  const qRun = it => A.qpcr({ rows: qRows(it), refs: it.refs, control: it.control, eff: Object.fromEntries(Object.entries(it.eff || {}).filter(x => String(x[1] ?? "").trim()).map(([k, v]) => [k, small(v)])) });
  const foldText = f => (f >= 100 ? f.toFixed(0) : f >= 10 ? f.toFixed(1) : f >= 0.1 ? f.toFixed(2) : sig(f, 2));
  function foldChart(res, target, live) {
    const r = res.results.filter(x => x.target === target), vals = r.flatMap(x => [x.fold, ...(x.ci95 || []), ...x.samples.map(s => s.fold)]).filter(v => v > 0 && Number.isFinite(v)).map(Math.log2);
    const lo = Math.max(-12, Math.min(-1, Math.floor(Math.min(...vals) - 0.15))), hi = Math.min(14, Math.max(1, Math.ceil(Math.max(...vals) + 0.15))), step = Math.max(1, Math.ceil((hi - lo) / 6)), tk = []; for (let v = 0; v <= hi; v += step) tk.push(2 ** v); for (let v = -step; v >= lo; v -= step) tk.push(2 ** v);
    const n = r.length, cut = Math.max(5, Math.floor(46 / n)), cl = v => Math.min(2 ** hi, Math.max(2 ** lo, v));
    return plot({ live, h: 270, x: { lo: -0.6, hi: n - 0.4, ticks: r.map((_, i) => i), name: i => (r[i].group.length > cut ? r[i].group.slice(0, cut - 1) + "…" : r[i].group) }, y: { lo: 2 ** lo, hi: 2 ** hi, log: true, ticks: tk, label: "Fold change" }, alt: `${target}: ` + r.map(x => `${x.group} ${foldText(x.fold)} fold`).join(", "),
      body: (px, py, P) => { const bw = Math.min(64, (px(1) - px(0)) * 0.62); return r.map((x, i) => { const X0 = px(i), a = py(1), b = py(cl(x.fold)), k = x.control ? P.card : ser(0, live); let s = `<rect x="${(X0 - bw / 2).toFixed(1)}" y="${Math.min(a, b).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, Math.abs(a - b)).toFixed(1)}" rx="4" style="fill:${k};stroke:${P.ink}" stroke-width="2"/>`;
        if (x.ci95) { const u = py(cl(x.ci95[1])), d = py(cl(x.ci95[0])); s += `<path d="M${X0} ${u}V${d}M${X0 - 8} ${u}h16M${X0 - 8} ${d}h16" fill="none" style="stroke:${P.ink}" stroke-width="2"/>`; }
        x.samples.forEach((q, j) => { s += `<circle cx="${(X0 + (j - (x.samples.length - 1) / 2) * Math.min(12, bw / (x.samples.length + 1))).toFixed(1)}" cy="${py(cl(q.fold)).toFixed(1)}" r="4.2" style="fill:${P.amb};stroke:${P.ink}" stroke-width="1.6"/>`; }); return s; }).join("") + `<path d="M52 ${py(1)}H366" style="stroke:${P.ink}" stroke-width="1.6" stroke-dasharray="2 4"/>`; } });
  }
  T.qpcr = {
    hue: "g4", tabs: ["Wells", "Result"], add: "New qPCR run", fresh: "qPCR run", none: "No qPCR runs yet", what: "Paste your Ct values and get fold changes by ΔΔCt, with ranges and p values from your real replicates.", exName: "Example run",
    blank: () => ({ rows: [], refs: [], control: "", eff: {} }), ready: it => it.rows.length > 3,
    sum: it => `${pl(uniqCol(it, 0).length, "sample")}, ${pl(uniqCol(it, 2).length, "target")}`,
    example() { const rows = [], ct = { IL6: [27.2, 22.9], TNF: [28.6, 25.1], GAPDH: [17.9, 17.95], ACTB: [17.1, 17.05] }, wob = [.11, -.14, .05, .16, -.08, -.03], tr = [.06, -.05]; ["Control", "LPS"].forEach((g, gi) => [1, 2, 3].forEach((n, i) => Object.keys(ct).forEach((t, k) => tr.forEach((d, j) => rows.push([`${g} ${n}`, g, t, (ct[t][gi] + (k < 2 ? 1.6 : 0.6) * wob[(gi * 3 + i + k) % 6] + d * (j + k ? 1 : .6)).toFixed(2)]))))); return { name: "Example: LPS on macrophages", rows, refs: ["GAPDH", "ACTB"], control: "Control", eff: {} }; },
    draw(i, it, host, P) {
      it.heads = ["Sample", "Group", "Target", "Ct"];
      if (i === 0) { dataPane(host, it, P, { title: "Wells", label: "qPCR wells", num: [0, 0, 0, 1], ph: ["Control 1", "Control", "GAPDH", "17.9"], note: "One row per well. Give technical repeats the same sample name: they are averaged first. The group is the condition you compare." }); return; }
      if (!it.rows.length) { host.innerHTML = nothing("qpcr", "Add your wells first. The fold changes appear here."); return; }
      const t = uniqCol(it, 2), g = qGroups(it); qAuto(it);
      const effs = Object.entries(it.eff || {}).filter(x => String(x[1]).trim()), setup = `<section class="dtsec" data-report="${esc(`Reference ${it.refs.length === 1 ? "gene" : "genes"}: ${it.refs.join(", ") || "none"}. Compared with: ${it.control || "none"}. Primer efficiency: ${effs.length ? effs.map(x => `${x[0]} ${x[1]}`).join(", ") + ", others 2" : "2 for every target"}.`)}"><h2>Set-up</h2><div class="dtf"><span>Reference genes, one or more</span>${chips("ref", t, v => it.refs.includes(v))}</div><div class="dtf"><span>Compare with this group</span>${chips("ctl", g, v => v === it.control)}</div>
        <details><summary style="cursor:pointer;font-weight:600;min-height:48px;display:flex;align-items:center">Primer efficiency${ico(I.chev)}</summary><p class="xpnote" style="margin-bottom:10px">2 means perfect doubling every cycle. Leave it empty for plain ΔΔCt, or type your measured values, such as 1.94.</p><div class="grid2">${t.map(x => inp("eff." + x, (it.eff || {})[x], esc(x), "2")).join("")}</div><button type="button" class="btn" data-x="effm" style="margin-top:12px;width:100%;justify-content:center">Measure it from a dilution series</button></details></section>`;
      let out = ""; try {
        if (!it.refs.length) out = `<section class="dtsec"><p class="xpnote">Choose your reference gene to see the result.</p></section>`;
        else { const r = qRun(it), ts = [...new Set(r.results.map(x => x.target))]; it._r = undefined;
          out = ts.map(x => { const rs = r.results.filter(q => q.target === x); return `<section class="dtsec"><h2>${esc(x)}</h2>${foldChart(r, x, true)}<div style="overflow-x:auto"><table class="xptab"><thead><tr><th>Group</th><th>Fold</th><th>95% range</th><th>p</th><th>n</th></tr></thead><tbody>${rs.map(q => `<tr><td>${esc(q.group)}</td><td><b>${foldText(q.fold)}</b></td><td>${q.ci95 ? foldText(q.ci95[0]) + " to " + foldText(q.ci95[1]) : "–"}</td><td>${q.control ? "–" : pText(q.p)}</td><td>${q.n}</td></tr>`).join("")}</tbody></table></div><button type="button" class="btn" data-x="png" data-v="${esc(x)}" style="justify-content:center">Save picture</button></section>`; }).join("") + warnHTML(r.warn)
            + `<div class="xpbar"><button type="button" class="btn" data-x="copy">Copy results</button><button type="button" class="btn" data-x="csv">Save CSV</button></div><p class="xpnote">Bars show the mean, lines the 95% range, dots each sample. p comes from Welch’s t-test on ΔCt and is not corrected for several comparisons. n counts samples, not wells.</p>`; }
      } catch (e) { out = warnHTML([e.message]); }
      host.innerHTML = setup.replace("<details>", P.effOpen ? "<details open>" : "<details>") + `<div data-out style="display:flex;flex-direction:column;gap:14px">${out}</div>`;
      const d = $("details", host); d.ontoggle = () => { P.effOpen = d.open; };
    },
    changed(f, it, P) { if (f.startsWith("eff.")) { const a = document.activeElement, k = a && a.dataset ? a.dataset.f : ""; setTimeout(() => { const n = k && $(`[data-f="${window.CSS.escape(k)}"]`, P.root); if (n && document.activeElement !== n) { n.focus(); const v = n.value; n.value = ""; n.value = v; } }, 300); } },
    acts: {
      ref(it, v, P) { it.refs = it.refs.includes(v) ? it.refs.filter(x => x !== v) : it.refs.concat(v); P.save(); P.draw(1); }, ctl(it, v, P) { it.control = v; P.save(); P.draw(1); }, clear: clearAct,
      import: (it, v, P) => importSheet({ title: "Add Ct values", hint: "A result file from the machine, or cells with Sample, Target and Ct.", ph: "Sample\tGroup\tTarget\tCt\nControl 1\tControl\tGAPDH\t17.9", done: rows => { const q = qRead(rows); it.rows = q.rows; it.refs = []; it.control = ""; qAuto(it); P.save(); P.draw(); X.toast(q.guessed ? "Read. Groups were guessed from the sample names, so check them." : `${pl(q.rows.length, "well")} read.`); } }),
      png: (it, v) => savePng(foldChart(qRun(it), v, false), `${it.name} ${v}`),
      copy(it) { X.copyText(tsv(qTable(it))); X.toast("Copied. Paste it into Excel or Sheets."); }, csv: it => X.saveFile(fileName(it.name) + ".csv", csv(qTable(it)), "text/csv"),
      effm(it, v, P) {
        const sh = X.openSheet(X.sheetHead("Primer efficiency", "From a dilution series of one sample") + `<div class="xps stack" style="gap:14px"><label class="f">Target<select>${uniqCol(it, 2).map(t => `<option>${esc(t)}</option>`).join("")}</select></label><label class="f">One per line: amount, Ct<textarea rows="6" inputmode="text" placeholder="1000, 17.2&#10;100, 20.6&#10;10, 23.9&#10;1, 27.3"></textarea></label><div data-o class="xpnote"></div><button type="button" class="btn primary" disabled>Use it</button></div>`, { label: "Primer efficiency" });
        let e = null; const b = $(".btn", sh); $("textarea", sh).oninput = ev => { const p = ev.target.value.split("\n").map(l => l.trim().split(/[,;\t ]+/)).filter(x => x.length > 1); try { const r = A.qpcrEfficiency(p.map(x => x[0]), p.map(x => x[1])); e = r.eff; $("[data-o]", sh).innerHTML = `<b style="font-size:20px;color:var(--ink)">${r.eff.toFixed(2)}</b> per cycle (${r.percent.toFixed(0)}%), slope ${r.slope.toFixed(2)}, R² ${r.r2.toFixed(3)}. ${r.ok ? "Good." : "Outside the usual 90 to 110%, or the line is not straight."}`; } catch (er) { e = null; $("[data-o]", sh).textContent = p.length ? er.message : ""; } b.disabled = !(e > 1 && e <= 2.2); };
        b.onclick = () => { (it.eff = it.eff || {})[$("select", sh).value] = String(+e.toFixed(3)); P.effOpen = true; P.save(); X.closeSheet(); P.draw(1); };
      }
    }
  };
  function qTable(it) { const r = qRun(it); return [["Target", "Group", "Samples", "Mean dCt", "SD dCt", "ddCt", "Fold change", "95% low", "95% high", "p"]].concat(r.results.map(x => [x.target, x.group, x.n, +x.dct.toFixed(3), Number.isFinite(x.sd) ? +x.sd.toFixed(3) : "", +x.ddct.toFixed(3), +x.fold.toPrecision(5), x.ci95 ? +x.ci95[0].toPrecision(5) : "", x.ci95 ? +x.ci95[1].toPrecision(5) : "", Number.isFinite(x.p) ? +x.p.toPrecision(4) : ""])); }

  /* ========== growth curves ========== */
  const hText = h => (!Number.isFinite(h) ? "–" : h < 2 ? `${sig(h * 60, 3)} min` : `${sig(h, 3)} h`);
  function gRun(it) {
    const k = it.unit === "min" ? 1 / 60 : 1, t = it.rows.map(r => num(r[0]) * k), bc = it.heads.findIndex((h, i) => i && /^(blank|media|medium)$/i.test(String(h).trim())), b0 = small(it.blank) || 0, out = [];
    for (let c = 1; c < it.heads.length; c++) {
      if (c === bc) continue; const od = it.rows.map(r => { const v = num(r[c]), b = bc > 0 ? num(r[bc]) : b0; return v - (Number.isFinite(b) ? b : NaN); }); if (!od.some(Number.isFinite)) continue;
      const s = { name: String(it.heads[c] || "Culture " + c), i: out.length, pts: t.map((x, i) => [x, od[i]]).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1])) };
      try { const lo = small(it.lo), hi = small(it.hi); s.fit = A.growth(t, od, { win: Math.round(num(it.win)) || 5, min: lo > 0 ? lo : 0.01, max: hi > 0 ? hi : Infinity }); } catch (e) { s.err = e.message; } out.push(s);
    }
    return out;
  }
  function gChart(ss, live) {
    const p = ss.flatMap(s => s.pts), xs = p.map(q => q[0]), ys = p.map(q => q[1]).filter(v => v > 0); if (!ys.length) return ""; const top = Math.max(...ys) * 1.35, low = Math.max(Math.min(...ys) * 0.8, top / 1e4);
    return plot({ live, h: 300, x: { lo: Math.min(0, ...xs), hi: Math.max(...xs) || 1, label: "Hours" }, y: { lo: low, hi: top, log: true, label: "OD, log scale" }, alt: "Growth curves", body: (px, py, P) => ss.map(s => { const k = ser(s.i, live); let o = ""; if (s.fit) { const f = s.fit, d = (f.to - f.from) * 0.12, seg = [f.from - d, f.to + d].map(t => [px(Math.max(Math.min(0, ...xs), t)), py(Math.min(top, Math.max(low, f.line(Math.max(Math.min(0, ...xs), t)))))]); o += line(seg, P.amb, 13, 'opacity=".55"'); } const q = s.pts.filter(v => v[1] >= low).map(v => [px(v[0]), py(v[1])]); return o + line(q, k, 1.8, 'opacity=".55"') + q.map(v => dot(v[0], v[1], k, P, q.length > 60 ? 2.6 : 4.2)).join(""); }).join("") });
  }
  T.growth = {
    hue: "g3", tabs: ["Readings", "Result"], add: "New growth curve", fresh: "Growth curve", none: "No growth curves yet", what: "Type or paste OD readings over time and get the growth rate, doubling time and lag of every culture.", exName: "Example curve",
    blank: () => ({ heads: ["Time", "Culture 1"], rows: [], unit: "h", blank: "", win: "5", lo: "", hi: "" }), ready: it => it.rows.length > 2, sum: it => `${pl(it.heads.length - 1, "culture")}, ${pl(it.rows.length, "reading")}`,
    example() { const f = (t, lag, mu, K, n0) => { const e = t < lag ? 0 : t - lag; return K / (1 + (K / n0 - 1) * Math.exp(-mu * e)); }, w = [.6, -.4, .2, -.7, .5, .1, -.3]; return { name: "Example: E. coli at 37 °C", heads: ["Time", "Wild type", "Mutant"], unit: "h", blank: "0.05", win: "5", lo: "", hi: "0.8", rows: Array.from({ length: 21 }, (_, i) => { const t = i * 0.5, j = 1 + w[i % 7] / 60; return [String(t), (0.05 + f(t, 0.9, 1.45, 1.6, 0.02) * j).toFixed(3), (0.05 + f(t, 1.6, 0.95, 1.2, 0.02) * (2 - j)).toFixed(3)]; }) }; },
    draw(i, it, host, P) {
      if (i === 0) { dataPane(host, it, P, { label: "OD readings", num: it.heads.map(() => 1), edit: it.heads.map((_, k) => k > 0), ph: ["0", "0.08"], note: "Time in the first column, one culture in each of the others. Name a column Blank to subtract it row by row.", after: `<section class="dtsec"><h2>Settings</h2><div class="dtf"><span>Time is in</span>${seg("unit", [["h", "Hours"], ["min", "Minutes"]], it.unit, "Unit of time")}</div><div class="grid2">${inp("blank", it.blank, "Blank OD", "0")}${inp("win", it.win, "Readings in the fit", "5")}</div><div class="grid2">${inp("lo", it.lo, "Lowest OD used", "0.01")}${inp("hi", it.hi, "Highest OD used", "No limit")}</div></section>` }); return; }
      if (!it.rows.length) { host.innerHTML = nothing("growth", "Add your readings first. The curve and its doubling time appear here."); return; }
      const ss = gRun(it); if (!ss.length) { host.innerHTML = nothing("growth", "Type the OD beside each time to see the curve."); return; }
      const chart = gChart(ss, true); if (!chart) { host.innerHTML = nothing("growth", "Every reading is at or below the blank, so there is no curve to draw. Check the blank on the Readings page."); return; }
      host.innerHTML = `<section class="dtsec">${chart}<div class="dtchips" style="gap:6px 14px">${ss.map(s => `<span style="display:inline-flex;align-items:center;gap:7px;font-size:14.5px;font-weight:600"><i style="width:13px;height:13px;border-radius:50%;background:${ser(s.i, true)}"></i>${esc(s.name)}</span>`).join("")}</div><button type="button" class="btn" data-x="png" style="justify-content:center">Save picture</button></section>
        ${ss.map(s => `<section class="dtsec"><h2><i style="width:13px;height:13px;border-radius:50%;background:${ser(s.i, true)}"></i>${esc(s.name)}</h2>${s.fit ? `<div class="xpans"><small>Doubling time</small><div class="xpbig"><b>${hText(s.fit.td)}</b></div></div><div class="xpkv"><div><small>Growth rate µ</small><b>${sig(s.fit.mu)} /h</b><i>± ${sig(s.fit.se, 2)}</i></div><div><small>Lag</small><b>${hText(s.fit.lag)}</b></div><div><small>Highest OD</small><b>${sig(s.fit.top)}</b></div><div><small>Fitted from</small><b>${sig(s.fit.from)} to ${sig(s.fit.to)} h</b><i>${s.fit.n} readings, R² ${s.fit.r2.toFixed(3)}</i></div></div>${warnHTML(s.fit.warn.filter(w => !/outside the range/.test(w)))}${s.fit.warn.filter(w => /outside the range/.test(w)).map(w => `<p class="xpnote">${esc(w)}</p>`).join("")}` : warnHTML([s.err])}</section>`).join("")}
        <div class="xpbar"><button type="button" class="btn" data-x="copy">Copy results</button><button type="button" class="btn" data-x="csv">Save CSV</button></div><p class="xpnote">The amber band is the steepest straight stretch of ln(OD), where the rate is read. ± is the standard error of that line, not of repeated cultures.</p>`;
    },
    acts: {
      unit(it, v, P) { it.unit = v; P.save(); P.draw(); }, clear: clearAct, addcol(it, v, P) { if (it.heads.length > 24) { X.toast("24 cultures is the most one table holds."); return; } it.heads.push("Culture " + it.heads.length); P.save(); P.draw(0); },
      import: (it, v, P) => importSheet({ title: "Add readings", hint: "Time in the first column, cultures beside it.", ph: "Time\tWT\tMutant\n0\t0.05\t0.05\n0.5\t0.07\t0.06", done: rows => { const head = !Number.isFinite(num(rows[0][0])) || !rows[0].slice(1).some(x => Number.isFinite(num(x))), body = head ? rows.slice(1) : rows, w = Math.min(25, Math.max(...rows.map(r => r.length))); const tm = s => { const m = /^(\d+):(\d\d)(?::(\d\d))?$/.exec(String(s).trim()); return m ? +m[1] + m[2] / 60 + (m[3] || 0) / 3600 : null; }; if (w < 2 || !body.length) throw new Error("Needs a time column and at least one column of readings."); const clock = body.length && tm(body[0][0]) !== null; it.rows = body.slice(0, 2000).map(r => Array.from({ length: w }, (_, c) => (c === 0 && clock ? String(+(tm(r[0]) ?? NaN).toFixed(4)) : String(r[c] ?? "")))); it.heads = Array.from({ length: w }, (_, c) => (c ? (head && String(rows[0][c] || "").trim()) || "Culture " + c : "Time")); if (clock) it.unit = "h"; else if (head && /min/i.test(rows[0][0])) it.unit = "min"; else if (head && /h/i.test(String(rows[0][0]).replace(/time/i, ""))) it.unit = "h"; P.save(); P.draw(); X.toast(`${pl(it.rows.length, "reading")} added. Time is in ${it.unit === "min" ? "minutes" : "hours"}.`); } }),
      png: it => savePng(gChart(gRun(it), false), it.name), copy(it) { X.copyText(tsv(gTable(it))); X.toast("Copied."); }, csv: it => X.saveFile(fileName(it.name) + ".csv", csv(gTable(it)), "text/csv")
    },
    extra: () => `<section class="dtsec" style="margin-top:4px"><h2>From two counts</h2><p class="xpnote">Doubling time when you only have a start and an end, for cells or bacteria.</p><div class="grid2">${inp("n0", "", "First count", "100000")}${inp("n1", "", "Second count", "800000")}</div>${inp("hr", "", "Hours between", "72")}<div class="xpans" data-o hidden></div></section>`,
    extraWire(main) { const o = $("[data-o]", main), v = k => $(`[data-f=${k}]`, main).value; main.oninput = () => { if (!v("n0") || !v("n1") || !v("hr")) { o.hidden = true; return; } o.hidden = false; try { const r = A.doubling(v("n0"), v("n1"), v("hr")); o.innerHTML = `<small>Doubling time</small><div class="xpbig"><b>${hText(r.td)}</b><span>${sig(r.doublings)} doublings</span></div>`; } catch (e) { o.innerHTML = `<small>${esc(e.message)}</small>`; } }; }
  };
  function gTable(it) { return [["Culture", "Growth rate per h", "SE", "Doubling time h", "Lag h", "Highest OD", "R2", "Fitted from h", "Fitted to h"]].concat(gRun(it).map(s => (s.fit ? [s.name, s.fit.mu, s.fit.se, s.fit.td, s.fit.lag, s.fit.top, s.fit.r2, s.fit.from, s.fit.to].map(v => (typeof v === "number" ? (Number.isFinite(v) ? +v.toPrecision(5) : "") : v)) : [s.name, s.err]))); }

  /* ========== enzyme kinetics ========== */
  const MOL = { nM: 1e-9, "µM": 1e-6, mM: 1e-3, M: 1 }, SEC = { s: 1, min: 60, h: 3600 };
  const kXY = it => { const S = [], V = []; it.rows.forEach(r => { for (let c = 1; c < it.heads.length; c++) if (String(r[0] ?? "") !== "" && String(r[c] ?? "") !== "") { S.push(num(r[0])); V.push(num(r[c])); } }); return { S, V }; };
  const kRun = it => { const { S, V } = kXY(it), r = A.michaelis(S, V), E = num(it.enz); r.vu = `${it.vUnit}/${it.tUnit}`; if (E > 0 && MOL[it.vUnit]) { r.kcat = r.Vmax * MOL[it.vUnit] / SEC[it.tUnit] / (E * MOL[it.enzUnit]); r.eff = MOL[it.sUnit] ? r.kcat / (r.Km * MOL[it.sUnit]) : NaN; } else r.kcat = r.eff = NaN; return r; };
  function kChart(it, r, live) {
    const { S, V } = kXY(it), pts = S.map((s, i) => [s, V[i]]).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1])), xm = Math.max(...pts.map(p => p[0])) * 1.06, ym = Math.max(r ? Math.min(r.Vmax, 1.6 * Math.max(...pts.map(p => p[1]))) : 0, ...pts.map(p => p[1])) * 1.1;
    return plot({ live, h: 300, x: { lo: 0, hi: xm, label: `Substrate (${it.sUnit})` }, y: { lo: Math.min(0, ...pts.map(p => p[1])), hi: ym, label: `Rate (${it.vUnit}/${it.tUnit})` }, alt: "Rate against substrate", body: (px, py, P) => { const k = ser(1, live); let o = ""; if (r) { if (r.Vmax < ym) o += `<path d="M52 ${py(r.Vmax).toFixed(1)}H366" style="stroke:${P.mut}" stroke-width="1.6" stroke-dasharray="5 5"/><text x="362" y="${(py(r.Vmax) - 6).toFixed(1)}" text-anchor="end" font-size="13" font-weight="600" style="fill:${P.ink}">Vmax</text>`; if (r.Km < xm) o += `<path d="M52 ${py(r.Vmax / 2).toFixed(1)}H${px(r.Km).toFixed(1)}V${py(0).toFixed(1)}" fill="none" style="stroke:${P.amb}" stroke-width="3.4"/><text x="${(px(r.Km) + 6).toFixed(1)}" y="${(py(0) - 8).toFixed(1)}" font-size="13" font-weight="600" style="fill:${P.ink}">Km</text>`; o += line(Array.from({ length: 121 }, (_, i) => { const s = xm * i / 120; return [px(s), py(r.curve(s))]; }), k); } return o + pts.map(p => dot(px(p[0]), py(p[1]), k, P, 5)).join(""); } });
  }
  const pm = (v, se) => `${sig(v)} ± ${sig(se, 2)}`;
  T.kinetics = {
    hue: "g2", tabs: ["Readings", "Result"], add: "New kinetics fit", fresh: "Enzyme kinetics", none: "No kinetics yet", what: "Enter rates at different substrate amounts and get Km, Vmax and kcat, fitted on the curve itself.", exName: "Example: puromycin data",
    blank: () => ({ heads: ["Substrate", "Rate 1", "Rate 2"], rows: [], sUnit: "µM", vUnit: "µM", tUnit: "min", enz: "", enzUnit: "nM" }), ready: it => it.rows.length > 2, sum: it => { try { const r = kRun(it); return `Km ${sig(r.Km)} ${it.sUnit}, Vmax ${sig(r.Vmax)}`; } catch (e) { return pl(it.rows.length, "concentration"); } },
    example: () => ({ name: "Example: puromycin (Treloar 1974)", heads: ["Substrate", "Rate 1", "Rate 2"], sUnit: "ppm", vUnit: "counts", tUnit: "min", enz: "", enzUnit: "nM", rows: [["0.02", "76", "47"], ["0.06", "97", "107"], ["0.11", "123", "139"], ["0.22", "159", "152"], ["0.56", "191", "201"], ["1.10", "207", "200"]] }),
    draw(i, it, host, P) {
      if (i === 0) { dataPane(host, it, P, { label: "Rates", num: it.heads.map(() => 1), ph: ["5", "1.2", "1.3"], edit: it.heads.map((_, k) => k > 0), note: "One row per substrate concentration, with the starting rate of each repeat beside it. Take off the no-enzyme blank first.", after: `<section class="dtsec"><h2>Units</h2>${sel("sUnit", ["nM", "µM", "mM", "M", "mg/mL", "ppm"], it.sUnit, "Substrate")}<div class="grid2">${sel("vUnit", ["nM", "µM", "mM", ["ΔA", "Absorbance"], ["RFU", "Fluorescence"], ["counts", "Counts"]], it.vUnit, "Rate, amount")}${sel("tUnit", [["s", "per second"], ["min", "per minute"], ["h", "per hour"]], it.tUnit, "Rate, time")}</div><div class="grid2">${inp("enz", it.enz, "Enzyme, for kcat", "Optional")}${sel("enzUnit", ["nM", "µM", "mM"], it.enzUnit, "Enzyme unit")}</div>${MOL[it.vUnit] ? "" : `<p class="xpnote">kcat needs the rate as a concentration (nM, µM or mM) per time.</p>`}</section>` }); return; }
      if (!it.rows.length) { host.innerHTML = nothing("kinetics", "Add your rates first. Km and Vmax appear here."); return; }
      let r = null, err = ""; try { r = kRun(it); } catch (e) { err = e.message; } const { S } = kXY(it);
      host.innerHTML = (r ? `<div class="grid2"><div class="xpans"><small>Km</small><div class="xpbig"><b>${sig(r.Km)}</b><span>${esc(it.sUnit)}</span></div></div><div class="xpans"><small>Vmax</small><div class="xpbig"><b>${sig(r.Vmax)}</b><span>${esc(r.vu)}</span></div></div></div>` : "") + warnHTML(r ? r.warn : [err]) + (S.length > 1 ? `<section class="dtsec">${kChart(it, r, true)}<button type="button" class="btn" data-x="png" style="justify-content:center">Save picture</button></section>` : "")
        + (r ? `<div class="xpkv"><div><small>Km ± SE</small><b>${pm(r.Km, r.seKm)}</b><i>95%: ${sig(r.ciKm[0])} to ${sig(r.ciKm[1])}</i></div><div><small>Vmax ± SE</small><b>${pm(r.Vmax, r.seVmax)}</b><i>95%: ${sig(r.ciVmax[0])} to ${sig(r.ciVmax[1])}</i></div>${Number.isFinite(r.kcat) ? `<div><small>kcat</small><b>${sig(r.kcat)} /s</b></div>` : ""}${Number.isFinite(r.eff) ? `<div><small>kcat/Km</small><b>${sig(r.eff)}</b><i>per M per s</i></div>` : ""}<div><small>R²</small><b>${r.r2.toFixed(4)}</b></div></div><div class="xpbar"><button type="button" class="btn" data-x="copy">Copy results</button><button type="button" class="btn" data-x="csv">Save CSV</button></div><p class="xpnote">Least-squares fit of v = Vmax·S ÷ (Km + S) to every reading. It does not use a Lineweaver-Burk line, which lets the smallest rates pull the answer.</p>` : "");
    },
    changed(f, it, P) { if (f === "vUnit") P.draw(0); },
    acts: { clear: clearAct, addcol(it, v, P) { if (it.heads.length > 12) { X.toast("12 repeats is the most one table holds."); return; } it.heads.push("Rate " + it.heads.length); P.save(); P.draw(0); },
      import: (it, v, P) => importSheet({ title: "Add rates", hint: "Substrate in the first column, repeats beside it.", ph: "0.02\t76\t47\n0.06\t97\t107", done: rows => { const head = !Number.isFinite(num(rows[0][0])), body = head ? rows.slice(1) : rows, w = Math.min(13, Math.max(...rows.map(r => r.length))); if (w < 2 || !body.length) throw new Error("Needs a substrate column and at least one column of rates."); it.rows = body.slice(0, 500).map(r => Array.from({ length: w }, (_, c) => String(r[c] ?? ""))); it.heads = Array.from({ length: w }, (_, c) => (c ? (head && String(rows[0][c] || "").trim()) || "Rate " + c : "Substrate")); P.save(); P.draw(); X.toast(`${pl(it.rows.length, "row")} added. Check the units.`); } }),
      png: it => { let r = null; try { r = kRun(it); } catch (e) { /* points only */ } savePng(kChart(it, r, false), it.name); }, copy(it) { X.copyText(tsv(kTable(it))); X.toast("Copied."); }, csv: it => X.saveFile(fileName(it.name) + ".csv", csv(kTable(it)), "text/csv") }
  };
  function kTable(it) { const r = kRun(it), f = v => (Number.isFinite(v) ? +v.toPrecision(5) : ""); return [["Value", "Estimate", "SE", "95% low", "95% high", "Unit"], ["Km", f(r.Km), f(r.seKm), f(r.ciKm[0]), f(r.ciKm[1]), it.sUnit], ["Vmax", f(r.Vmax), f(r.seVmax), f(r.ciVmax[0]), f(r.ciVmax[1]), r.vu]].concat(Number.isFinite(r.kcat) ? [["kcat", f(r.kcat), "", "", "", "1/s"]] : [], Number.isFinite(r.eff) ? [["kcat/Km", f(r.eff), "", "", "", "1/(M s)"]] : [], [["R2", f(r.r2), "", "", "", ""]]); }

  /* ========== restriction sites ========== */
  function readSeq(text) {
    text = String(text).replace(/\r/g, ""); let name = "", circular;
    const loc = /^LOCUS\s+(\S+)(.*)$/m.exec(text);
    if (loc) { name = loc[1]; circular = /circular/i.test(loc[2]) ? true : /linear/i.test(loc[2]) ? false : undefined; const o = text.search(/^ORIGIN/m); if (o < 0) throw new Error("This GenBank file has no sequence in it."); text = text.slice(o).replace(/^ORIGIN.*$/m, "").replace(/\/\/[\s\S]*$/, ""); }
    else if (/^\s*>/.test(text)) { const parts = text.trim().split(/^>/m).filter(Boolean); name = parts[0].split("\n")[0].trim().slice(0, 60); text = parts[0].split("\n").slice(1).join(""); }
    const seq = text.toUpperCase().replace(/[\s\d.*-]/g, "").replace(/U/g, "T"), bad = seq.replace(/[ACGTRYSWKMBDHVN]/g, "");
    if (bad) throw new Error(`This is not a DNA sequence: it has ${[...new Set(bad)].slice(0, 5).join(", ")} in it.`); if (seq.length < 4) throw new Error("No sequence found."); if (seq.length > 300000) throw new Error("The longest sequence it takes is 300,000 bases.");
    return { seq, name, circular };
  }
  const ALWAYS = { BclI: 1, MboI: 1, DpnII: 1 }, OVER = { ClaI: 1, XbaI: 1, NruI: 1, BspEI: 1, TaqI: 1 };
  function damNotes(it) {
    const out = [], n = it.seq.length, at = i => it.seq[((i % n) + n) % n];
    for (const e of it.picks) {
      if (e === "DpnI") out.push("DpnI cuts only DNA that dam+ E. coli has methylated. It leaves PCR products alone.");
      else if (ALWAYS[e]) out.push(`${e} is blocked by dam methylation. Grow the plasmid in a dam– strain, or use a PCR product.`);
      else if (OVER[e]) { const z = A.ENZYMES.find(x => x.name === e), L = z.site.length, hit = A.cuts(it.seq, e, it.circular).filter(c => { let s = ""; for (let i = c.site - 2; i < c.site + L + 2; i++) s += it.circular || (i >= 0 && i < n) ? at(i) : "-"; return s.includes("GATC"); }); if (hit.length) out.push(`${e}: ${hit.length === 1 ? "one site overlaps" : hit.length + " sites overlap"} GATC (cut at ${hit.map(c => c.at).join(", ")}). In plasmid from dam+ E. coli ${hit.length === 1 ? "it stays" : "they stay"} uncut.`); }
    }
    return out;
  }
  const digestOf = it => A.digest(it.seq, it.picks, it.circular);
  const LAD = [["1 kb", [10000, 8000, 6000, 5000, 4000, 3000, 2000, 1500, 1000, 500]], ["100 bp", [1517, 1200, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100]], ["1 kb plus", [10000, 8000, 6000, 5000, 4000, 3000, 2000, 1500, 1200, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100]]];
  function mapSVG(it, d, live) {
    const P = paint(live), n = it.seq.length, cs = d.cuts, few = cs.length <= 22, col = by => ser(it.picks.indexOf(by[0]), live), lab = c => `${c.by.join(" + ")} ${c.at.toLocaleString("en-US")}`;
    if (it.circular) {
      const W = 400, H = 330, cx = 200, cy = 165, R = 88, pos = cs.map(c => { const a = c.at / n * 2 * Math.PI - Math.PI / 2; return { c, a, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), side: Math.cos(a) >= 0 ? 1 : -1, ly: cy + (R + 26) * Math.sin(a) }; });
      if (few) for (const s of [1, -1]) { const q = pos.filter(p => p.side === s).sort((a, b) => a.ly - b.ly), g = Math.min(19, 300 / Math.max(1, q.length)); q.forEach((p, i) => { if (i) p.ly = Math.max(p.ly, q[i - 1].ly + g); }); const over = q.length ? q[q.length - 1].ly - 318 : 0; if (over > 0) for (let i = q.length - 1; i >= 0; i--) { q[i].ly = Math.min(q[i].ly, i === q.length - 1 ? 318 : q[i + 1].ly - g); } }
      const ys = few ? pos.map(p => p.ly) : [], v0 = Math.max(0, Math.min(cy - R - 14, ...ys.map(v => v - 12))), v1 = Math.min(H, Math.max(cy + R + 14, ...ys.map(v => v + 10)));
      return `<svg class="xpsvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 ${v0.toFixed(0)} ${W} ${(v1 - v0).toFixed(0)}" role="img" aria-label="Map with ${cs.length} cuts"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" style="stroke:${P.ink}" stroke-width="13"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" style="stroke:${P.amb}" stroke-width="9"/><path d="M${cx} ${cy - R - 11}v22" style="stroke:${P.ink}" stroke-width="2"/>
        ${pos.map(p => { const k = col(p.c.by), i = r => [cx + r * Math.cos(p.a), cy + r * Math.sin(p.a)], a = i(R - 9), b = i(R + 12), lx = cx + p.side * 112; return `<path d="M${a.map(v => v.toFixed(1)).join(" ")}L${b.map(v => v.toFixed(1)).join(" ")}" style="stroke:${k}" stroke-width="4" stroke-linecap="round"/>${few ? `<path d="M${b.map(v => v.toFixed(1)).join(" ")}L${lx} ${p.ly.toFixed(1)}" fill="none" style="stroke:${P.mut}" stroke-width="1.2"/><text x="${lx + p.side * 4}" y="${(p.ly + 4.5).toFixed(1)}" text-anchor="${p.side > 0 ? "start" : "end"}" font-size="${lab(p.c).length > 15 ? 10.5 : 13}" font-weight="600" style="fill:${P.ink}">${esc(lab(p.c))}</text>` : ""}`; }).join("")}
        <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="17" font-weight="700" style="fill:${P.ink}">${n.toLocaleString("en-US")} bp</text><text x="${cx}" y="${cy + 17}" text-anchor="middle" font-size="13" style="fill:${P.mut}">${pl(cs.length, "cut")}</text></svg>`;
    }
    const W = 400, rows = few ? Math.min(6, Math.max(1, Math.ceil(cs.length / 2))) : 0, y0 = 26 + rows * 20, H = y0 + 40, X0 = 16, X1 = 384, x = v => X0 + v / n * (X1 - X0);
    return `<svg class="xpsvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Map with ${cs.length} cuts"><path d="M${X0} ${y0}H${X1}" style="stroke:${P.ink}" stroke-width="13" stroke-linecap="round"/><path d="M${X0} ${y0}H${X1}" style="stroke:${P.amb}" stroke-width="9" stroke-linecap="round"/>${cs.map((c, i) => { const q = x(c.at), t = 16 + (i % Math.max(1, rows)) * 20, end = q > W - 110; return `<path d="M${q.toFixed(1)} ${y0 + 10}V${few ? t + 4 : y0 - 10}" style="stroke:${col(c.by)}" stroke-width="2.6"/>${few ? `<text x="${(q + (end ? -5 : 5)).toFixed(1)}" y="${t + 3}" text-anchor="${end ? "end" : "start"}" font-size="13" font-weight="600" style="fill:${P.ink};stroke:${P.card};paint-order:stroke" stroke-width="4">${esc(lab(c))}</text>` : ""}`; }).join("")}<text x="${X0}" y="${y0 + 30}" font-size="13" style="fill:${P.mut}">1</text><text x="${X1}" y="${y0 + 30}" text-anchor="end" font-size="13" style="fill:${P.mut}">${n.toLocaleString("en-US")} bp</text></svg>`;
  }
  function gelSVG(it, live) {
    const L = LAD[+it.lad || 0], lanes = [{ n: L[0], lad: true, f: L[1] }]; if (it.picks.length > 1) it.picks.slice(0, 5).forEach(e => { const d = A.digest(it.seq, [e], it.circular); lanes.push({ n: e, none: d.uncut, f: d.uncut ? [it.seq.length] : d.fragments.map(x => x.len) }); }); { const d = digestOf(it); lanes.push({ n: it.picks.length > 1 ? "Together" : it.picks[0], none: d.uncut, f: d.uncut ? [it.seq.length] : d.fragments.map(x => x.len) }); }
    const all = lanes.flatMap(l => l.f).concat(L[1]), hi = Math.log10(Math.max(...all) * 1.15), lo = Math.log10(Math.max(40, Math.min(...L[1]) * 0.7)), W = 400, H = 330, y = v => 40 + (hi - Math.log10(Math.max(v, 10 ** lo))) / (hi - lo) * 262, lw = (W - 62) / lanes.length;
    return `<svg class="xpsvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Predicted gel"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="#1B2A5C" stroke="#16201C" stroke-width="2"/>${L[1].filter((v, i, a) => !i || Math.abs(y(v) - y(a[i - 1])) > 11 || (i > 1 && Math.abs(y(v) - y(a[i - 2])) > 22 && i % 2 === 0)).map(v => `<text x="46" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11.5" fill="#D9E2F5">${v >= 1000 ? +(v / 1000).toFixed(1) + "k" : v}</text>`).join("")}
      ${lanes.map((l, i) => { const x = 54 + i * lw, w = lw * 0.7, big = Math.max(...l.f); return `<text x="${(x + w / 2).toFixed(1)}" y="20" text-anchor="middle" font-size="${lanes.length > 5 ? 10.5 : 12.5}" font-weight="600" fill="#FFFFFF">${esc(l.n)}</text><rect x="${x.toFixed(1)}" y="27" width="${w.toFixed(1)}" height="6" rx="2" fill="#0D1636"/>${l.f.map(v => `<rect x="${x.toFixed(1)}" y="${(y(v) - 2.4).toFixed(1)}" width="${w.toFixed(1)}" height="4.8" rx="2.4" fill="${l.lad ? "#FFD88A" : l.none ? "#8FA3D6" : "#7CF0C2"}" opacity="${(l.lad ? 0.95 : Math.max(0.45, Math.min(1, 0.45 + 0.6 * v / big))).toFixed(2)}"/>`).join("")}`; }).join("")}</svg>`;
  }
  T.digest = {
    hue: "g15", tabs: ["Sequence", "Enzymes", "Digest"], add: "New sequence", fresh: "Sequence", none: "No sequences yet", what: "Paste a plasmid or a PCR product, see which of 96 enzymes cut it, and get the fragments with a predicted gel.", exName: "Example plasmid", exTab: 2, home: 2, outs: [1, 2],
    blank: () => ({ seq: "", circular: true, picks: [], show: "once", lad: "0" }), ready: it => !!it.seq, sum: it => (it.seq ? `${it.seq.length.toLocaleString("en-US")} bp, ${it.circular ? "circular" : "linear"}${it.picks.length ? ", " + it.picks.join(" + ") : ""}` : "No sequence yet"),
    example() { let s = 7; const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, bad = /GAATTC|GGATCC|AAGCTT|CTCGAG|GCGGCCGC/g; let q = Array.from({ length: 4200 }, () => "ACGT"[Math.floor(r() * 4)]).join("").replace(bad, "ACACACAC".slice(0, 6)); const put = (i, t) => { q = q.slice(0, i) + t + q.slice(i + t.length); }; put(400, "GAATTC"); put(1310, "GGATCC"); put(2050, "AAGCTT"); put(2071, "CTCGAG"); put(3300, "GAATTC"); return { name: "Example plasmid (made up)", seq: q, circular: true, picks: ["EcoRI", "BamHI"], show: "once", lad: "0" }; },
    draw(i, it, host, P) {
      if (i === 0) {
        const gc = it.seq ? 100 * (it.seq.match(/[GCS]/g) || []).length / it.seq.length : 0;
        host.innerHTML = `<section class="dtsec"><h2>Sequence</h2>${it.seq ? `<div class="xpkv"><div><small>Length</small><b>${it.seq.length.toLocaleString("en-US")} bp</b></div><div><small>GC</small><b>${gc.toFixed(1)}%</b></div></div><div class="xpmono" style="overflow-wrap:anywhere;max-height:150px;overflow:auto;border:2px solid var(--line);border-radius:14px;padding:10px 12px">${esc(it.seq.slice(0, 600).replace(/(.{10})/g, "$1 "))}${it.seq.length > 600 ? "…" : ""}</div>` : `<p class="xpnote">Bases, FASTA or GenBank all work. Numbers and spaces are taken out.</p>`}<button type="button" class="btn ${it.seq ? "" : "primary"}" data-x="import" style="justify-content:center">${it.seq ? "Change the sequence" : "Paste or open a file"}</button><div class="dtf"><span>Shape</span>${seg("circ", [["1", "Circular"], ["0", "Linear"]], it.circular ? "1" : "0", "Shape of the DNA")}</div></section>`; return;
      }
      if (!it.seq) { host.innerHTML = nothing("digest", "Add a sequence first."); return; }
      if (i === 1) {
        const all = A.survey(it.seq, it.circular), q = (P.q || "").toLowerCase(), f = { once: e => e.n === 1, cut: e => e.n > 0, none: e => !e.n, all: () => true }[it.show] || (() => true), n = k => all.filter({ once: e => e.n === 1, cut: e => e.n > 0, none: e => !e.n }[k]).length, list = all.filter(e => (q ? e.name.toLowerCase().includes(q) || e.site.toLowerCase().includes(q) : f(e) || it.picks.includes(e.name)));
        const focus = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.q !== undefined, at = focus ? document.activeElement.selectionStart : 0;
        host.innerHTML = `<div class="xpsearch">${ico(I.search)}<input data-q placeholder="Name or site, such as GAATTC" value="${esc(P.q || "")}" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Search enzymes"></div>${seg("show", [["once", `Once (${n("once")})`], ["cut", `Cuts (${n("cut")})`], ["none", `Never (${n("none")})`]], q ? "" : it.show, "Which enzymes")}<div class="xpenz">${list.map(e => `<button type="button" data-x="pick" data-v="${e.name}" aria-pressed="${it.picks.includes(e.name)}"><b>${e.name}</b><small>${e.n ? pl(e.n, "cut") : "no cut"}, ${e.end === "blunt" ? "blunt" : e.end + " end"}</small></button>`).join("") || `<p class="xpnote">Nothing matches.</p>`}</div>${it.picks.length ? `<button type="button" class="btn primary" data-x="tab" data-v="2" style="justify-content:center">See the digest with ${esc(it.picks.join(" + "))}</button>` : ""}`;
        const s = $("[data-q]", host); s.oninput = e => { e.stopPropagation(); P.q = s.value; P.draw(1); }; if (focus) { s.focus(); s.setSelectionRange(at, at); } return;
      }
      if (!it.picks.length) { host.innerHTML = nothing("digest", "Pick one or more enzymes to see the fragments."); return; }
      const d = digestOf(it), fr = d.fragments, near = []; for (let k = 1; k < fr.length; k++) if (fr[k - 1].len / fr[k].len < 1.06) near.push(`${fr[k - 1].len} and ${fr[k].len}`);
      const w = damNotes(it), none = it.picks.filter(e => !A.cuts(it.seq, e, it.circular).length); if (none.length) w.unshift(`${none.join(" and ")} ${none.length > 1 ? "do" : "does"} not cut this sequence.`); if (near.length) w.push(`These run nearly together on a gel: ${near.slice(0, 3).join("; ")} bp.`);
      const pair = it.picks.length === 2 ? A.compatible(it.picks[0], it.picks[1]) : undefined, by = x => (x ? x.join("/") : "end");
      host.innerHTML = `<section class="dtsec"><h2>Map</h2>${mapSVG(it, d, true)}<div class="dtchips">${it.picks.map(e => `<button type="button" class="dtchip" data-x="pick" data-v="${e}" aria-pressed="true" aria-label="Remove ${e}"><i style="background:${ser(it.picks.indexOf(e), true)}"></i>${e} ×</button>`).join("")}</div></section>${warnHTML(w)}
        <section class="dtsec"><h2>Predicted gel</h2>${gelSVG(it, true)}${seg("lad", LAD.map((l, k) => [String(k), l[0]]), String(+it.lad || 0), "Ladder")}<div class="xpbar"><button type="button" class="btn" data-x="gelpng">Save gel</button><button type="button" class="btn" data-x="mappng">Save map</button></div>${it.circular ? `<p class="xpnote">Uncut plasmid is drawn at its full length. Real supercoiled plasmid runs faster.</p>` : ""}</section>
        <section class="dtsec"><h2>${d.uncut ? "Not cut" : pl(fr.length, "fragment")}</h2>${d.uncut ? "" : `<table class="xptab"><thead><tr><th>Length</th><th>From</th><th>To</th><th>Ends</th></tr></thead><tbody>${fr.slice(0, 60).map(x => `<tr><td><b>${x.len.toLocaleString("en-US")} bp</b></td><td>${(x.from + 1).toLocaleString("en-US")}</td><td>${(x.to || it.seq.length).toLocaleString("en-US")}</td><td>${esc(by(x.left))}, ${esc(by(x.right))}</td></tr>`).join("")}</tbody></table>${fr.length > 60 ? `<p class="xpnote">and ${fr.length - 60} smaller ones. The copy has them all.</p>` : ""}`}<div class="xpbar"><button type="button" class="btn" data-x="copy">Copy fragments</button></div>
        <p class="xpnote">${pair === true ? `<b style="color:var(--ink)">${esc(it.picks.join(" and "))} ends can be joined to each other.</b> ` : pair === false ? `${esc(it.picks.join(" and "))} ends cannot be joined to each other, so an insert goes in one way round. ` : pair === null ? "Whether these two ends can be joined depends on the bases at the cut. " : ""}Lengths are counted on the top strand. Check the maker’s chart for a shared buffer.</p></section>`;
    },
    acts: {
      circ(it, v, P) { it.circular = v === "1"; P.save(); P.draw(); }, show(it, v, P) { it.show = v; P.q = ""; P.save(); P.draw(1); }, lad(it, v, P) { it.lad = v; P.save(); P.draw(2); },
      pick(it, v, P) { it.picks = it.picks.includes(v) ? it.picks.filter(x => x !== v) : it.picks.concat(v); if (it.picks.length > 8) { it.picks.pop(); X.toast("Eight enzymes at once is the most."); } P.save(); P.draw(1); P.draw(2); },
      import: (it, v, P) => importSheet({ title: "Add a sequence", hint: "Bases, FASTA or GenBank.", ph: ">my plasmid\nGAATTCGCGGCCGC…", done: (rows, name, text) => { const q = readSeq(text); it.seq = q.seq; if (q.circular !== undefined) it.circular = q.circular; if (!it.name || it.name === "Sequence") { it.name = q.name || name || it.name; $(".xpname", P.root).value = it.name; } P.save(); P.draw(); P.tab(1); X.toast(`${q.seq.length.toLocaleString("en-US")} bases read.`); } }),
      gelpng: it => savePng(gelSVG(it, false), it.name + " gel"), mappng: it => savePng(mapSVG(it, digestOf(it), false), it.name + " map"),
      copy(it) { X.copyText(tsv([["Length bp", "From", "To", "Left end", "Right end"]].concat(digestOf(it).fragments.map(x => [x.len, x.from + 1, x.to || it.seq.length, x.left ? x.left.join("/") : "end", x.right ? x.right.join("/") : "end"])))); X.toast("Copied."); }
    }
  };

  /* ========== plate reader ========== */
  const wn = (r, c) => "ABCDEFGHIJKLMNOP"[r] + (c + 1);
  const rP = it => it.plates[it.cur || 0] || null;
  function rRun(it) {
    const p = rP(it), by = {}; if (!p) return null; const val = k => { const r = k.charCodeAt(0) - 65, c = +k.slice(1) - 1; return p.values[r * p.cols + c]; };
    const bl = (it.blanks || []).map(val).filter(v => v !== null && v !== undefined), b = bl.length ? bl.reduce((a, x) => a + x, 0) / bl.length : 0;
    Object.keys(it.labels || {}).forEach(k => { const v = val(k); if (v === null || v === undefined || (it.blanks || []).includes(k)) return; (by[it.labels[k]] = by[it.labels[k]] || []).push([k, v - b]); });
    const rows = Object.keys(by).map(n => { const v = by[n].map(x => x[1]), m = v.reduce((a, x) => a + x, 0) / v.length, sd = v.length > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1)) : NaN; return { name: n, wells: by[n].map(x => x[0]), v, m, sd, cv: sd / Math.abs(m) * 100 }; }).sort((x, y) => { const k = s => { const w = s.wells[0]; return (w.charCodeAt(0) - 65) * 100 + +w.slice(1); }; return k(x) - k(y); });
    return { b, nb: bl.length, rows, val };
  }
  T.reader = {
    hue: "g7", tabs: ["Plate", "Result"], add: "Open a reading", fresh: "Plate reading", none: "No plate readings yet", what: "Open the file from your plate reader, see the plate as a heat map, take off the blank and average the repeats.", exName: "Example plate", exTab: 0,
    blank: () => ({ plates: [], cur: 0, blanks: [], labels: {}, mode: "look", warn: [] }), ready: it => it.plates.length && Object.keys(it.labels || {}).length > 0, sum: it => (it.plates.length ? `${rP(it).wells} wells${it.plates.length > 1 ? `, ${it.plates.length} readings` : ""}` : "Nothing opened yet"),
    example() { const L = "ABCDEFGH", conc = [1000, 500, 250, 125, 62.5, 31.3, 15.6, 0], w = [3, -2, 1, -3, 2, 0, -1], lab = {}, bl = []; const t = "Results\n\t" + Array.from({ length: 12 }, (_, i) => i + 1).join("\t") + "\n" + [...L].map((l, r) => l + "\t" + Array.from({ length: 12 }, (_, c) => { const j = 1 + w[(r * 5 + c * 3) % 7] / 130; if (c < 3) { lab[l + (c + 1)] = `${conc[r]} pg/mL`; return (0.06 + 2.3 * conc[r] / (conc[r] + 420) * j).toFixed(3); } if (c === 11) { bl.push(l + 12); return (0.045 + w[r % 7] / 1500).toFixed(3); } const s = Math.floor((c - 3) / 2) + 1; if (r > 3 || s > 4) return ""; lab[l + (c + 1)] = `Sample ${L[r]}${s}`; return (0.2 + 0.31 * ((r * 3 + s * 2) % 6) * j).toFixed(3); }).join("\t")).join("\n") + "\n"; const p = A.plateReader(t); return Object.assign(this.blank(), { name: "Example: ELISA at 450 nm", plates: p.plates.map(x => Object.assign(x, { label: "450 nm" })), labels: lab, blanks: bl }); },
    draw(i, it, host, P) {
      const p = rP(it);
      if (!p) { host.innerHTML = `<section class="dtsec"><div class="askhero" style="padding:6px 0">${X.art("reader", 140)}<p>Works with files that show the plate as rows A, B, C under column numbers, or as a list of wells. BioTek, Tecan, CLARIOstar and SpectraMax exports usually do.</p></div>${i ? "" : `<button type="button" class="btn primary" data-x="import" style="justify-content:center">Paste or open a file</button>`}</section>`; return; }
      const R = rRun(it), vs = p.values.filter(v => v !== null), lo = Math.min(...vs), hi = Math.max(...vs);
      if (i === 0) {
        const mode = it.mode || "look", big = P.big === undefined ? mode !== "look" : P.big, wells = []; P.isBig = big; /* marking wells needs room for a gloved finger */ const cell = big ? 58 : 0;
        for (let r = 0; r < p.rows; r++) { wells.push(`<button type="button" class="h" data-x="line" data-v="r${r}" aria-label="Row ${"ABCDEFGHIJKLMNOP"[r]}">${"ABCDEFGHIJKLMNOP"[r]}</button>`); for (let c = 0; c < p.cols; c++) { const k = wn(r, c), v = p.values[r * p.cols + c], q = v === null ? 0 : (v - lo) / (hi - lo || 1); wells.push(`<button type="button" class="xpw ${big ? "big" : ""} ${v === null ? "none" : ""} ${(it.blanks || []).includes(k) ? "blank" : ""} ${P.sel === k ? "sel" : ""}" data-x="well" data-v="${k}" style="--v:${Math.round(8 + q * 92)}%${v === null ? ";--v:0%" : ""}" aria-label="${k}${v === null ? ", empty" : ", " + sig(v)}${(it.labels || {})[k] ? ", " + esc(it.labels[k]) : ""}">${big && v !== null ? sig(v) : ""}</button>`); } }
        const s = P.sel, sv = s ? R.val(s) : undefined, maps = X.Store.list("plate").filter(m => (m.plates || [])[0] && m.plates[0].rows === p.rows && m.plates[0].cols === p.cols);
        host.innerHTML = `${it.plates.length > 1 ? sel("cur", it.plates.map((x, k) => [String(k), x.label || "Reading " + (k + 1)]), String(it.cur || 0), "Reading") : ""}${warnHTML(it.warn)}<section class="dtsec" style="padding:14px 10px">${seg("mode", [["look", "Read"], ["blank", "Blank"], ["label", "Name"]], mode, "What a tap does")}
          ${mode === "label" ? `<label class="f">Name for the wells you tap<input data-lab value="${esc(P.lab || "")}" placeholder="Sample 1" autocomplete="off"></label>` : `<div class="xpans" style="min-height:64px;justify-content:center">${mode === "blank" ? `<small>Tap the blank wells, or a row letter or column number.</small><span style="font-size:15px">${R.nb ? `${pl(R.nb, "blank")}, mean ${sig(R.b)}` : "No blanks yet"}</span>` : s ? `<div class="xpbig"><b>${sv === null || sv === undefined ? "Empty" : sig(sv, 4)}</b><span>${s}${(it.labels || {})[s] ? ", " + esc(it.labels[s]) : ""}</span></div>` : `<small>Tap a well to read it. ${sig(lo)} is the lowest, ${sig(hi)} the highest.</small>`}</div>`}
          <div class="xpplate ${big ? "roomy" : ""}" style="--heat:var(--glow)"><div style="grid-template-columns:${big ? 44 : 18}px repeat(${p.cols},minmax(${cell}px,1fr));${big ? `min-width:${p.cols * 61 + 46}px` : ""}"><span></span>${Array.from({ length: p.cols }, (_, c) => `<button type="button" class="h" data-x="line" data-v="c${c}" aria-label="Column ${c + 1}">${c + 1}</button>`).join("")}${wells.join("")}</div></div>
          <div class="xpbar"><button type="button" class="btn" data-x="big" aria-pressed="${!!big}">${big ? "Whole plate" : "Show numbers"}</button><button type="button" class="btn" data-x="import">Open another</button></div>${maps.length ? `<label class="f">Take the names from a plate map<select data-map><option value="">Choose</option>${maps.map(m => `<option value="${esc(m.id)}">${esc(m.name || "Plate map")}</option>`).join("")}</select></label>` : ""}</section>`;
        const n = $("[data-lab]", host); if (n) n.oninput = () => { P.lab = n.value; };
        const m = $("[data-map]", host); if (m) m.onchange = () => { const w = ((X.Store.get(m.value) || {}).plates || [])[0]; if (!w) return; it.labels = {}; it.blanks = []; Object.keys(w.wells || {}).forEach(k => { const t = (w.wells[k].t || "").trim(); if (!t) return; if (/^blank$/i.test(t)) it.blanks.push(k); else it.labels[k] = t; }); P.save(); P.draw(); X.toast(`${pl(Object.keys(it.labels).length, "well")} named${it.blanks.length ? `, ${pl(it.blanks.length, "blank")} set` : ""}.`); };
        const pw = $(".xpplate", host); if (P.sx) { pw.scrollLeft = P.sx[0]; pw.scrollTop = P.sx[1]; } pw.onscroll = () => { P.sx = [pw.scrollLeft, pw.scrollTop]; }; return;
      }
      if (!R.rows.length) { host.innerHTML = nothing("reader", "Name some wells on the Plate tab. Wells with the same name are averaged here."); return; }
      host.innerHTML = `<section class="dtsec"><h2>${pl(R.rows.length, "sample")}</h2><p class="xpnote">${R.nb ? `The mean of ${pl(R.nb, "blank")} (${sig(R.b)}) is taken off.` : "No blank is taken off. Mark blank wells on the Plate tab if you have them."}</p><table class="xptab"><thead><tr><th>Name</th><th>Mean</th><th>SD</th><th>CV</th><th>n</th></tr></thead><tbody>${R.rows.map(r => `<tr><td>${esc(r.name)}</td><td><b>${sig(r.m)}</b></td><td>${sig(r.sd, 2)}</td><td>${Number.isFinite(r.cv) ? r.cv.toFixed(0) + "%" : "–"}</td><td>${r.v.length}</td></tr>`).join("")}</tbody></table><div class="xpbar"><button type="button" class="btn" data-x="copy">Copy</button><button type="button" class="btn" data-x="table">Open as a table</button></div><p class="xpnote" data-report>Open it as a table to plot it, compare groups or read unknowns off a standard curve.</p></section>`;
    },
    changed(f, it, P) { if (f === "cur") { it.cur = +it.cur || 0; P.save(); P.draw(); } },
    acts: {
      mode(it, v, P) { it.mode = v; P.save(); P.draw(0); if (v === "label") { const n = $("[data-lab]", P.root); if (n && !P.lab) n.focus(); } }, big(it, v, P) { P.big = !P.isBig; P.sx = null; P.draw(0); },
      well(it, k, P) { rTouch(it, [k], P); }, line(it, v, P) { const p = rP(it), i = +v.slice(1); if (it.mode === "look" || !it.mode) return; rTouch(it, v[0] === "r" ? Array.from({ length: p.cols }, (_, c) => wn(i, c)) : Array.from({ length: p.rows }, (_, r) => wn(r, i)), P); },
      import: (it, v, P) => importSheet({ title: "Open a reading", hint: "The file your plate reader exports, or the block copied from Excel.", ph: "\t1\t2\t3\t4\nA\t0.12\t0.13\t0.55\t0.54\nB\t…", done: (rows, name, text) => { const r = A.plateReader(text); it.plates = r.plates.slice(0, 200); it.cur = 0; it.warn = r.warn; it.blanks = []; it.labels = {}; P.sel = null; if (name && (!it.name || it.name === "Plate reading")) { it.name = name; $(".xpname", P.root).value = name; } P.save(); P.draw(); X.toast(`${pl(it.plates.length, "reading")} of ${it.plates[0].wells} wells.`); } }),
      copy(it) { X.copyText(tsv([["Name", "Mean", "SD", "CV %", "n"]].concat(rRun(it).rows.map(r => [r.name, +r.m.toPrecision(5), Number.isFinite(r.sd) ? +r.sd.toPrecision(4) : "", Number.isFinite(r.cv) ? +r.cv.toFixed(1) : "", r.v.length])))); X.toast("Copied."); },
      table(it) { const R = rRun(it), n = Math.max(...R.rows.map(r => r.v.length)); X.openTable(it.name, ["Name"].concat(Array.from({ length: n }, (_, i) => "Repeat " + (i + 1))), R.rows.map(r => [r.name].concat(r.v.map(v => String(+v.toPrecision(6)))))); }
    }
  };
  function rTouch(it, ks, P) {
    const m = it.mode || "look"; it.labels = it.labels || {}; it.blanks = it.blanks || [];
    if (m === "look") { P.sel = P.sel === ks[0] ? null : ks[0]; P.draw(0); return; }
    if (m === "blank") { const all = ks.every(k => it.blanks.includes(k)); it.blanks = all ? it.blanks.filter(k => !ks.includes(k)) : [...new Set(it.blanks.concat(ks))]; }
    else { const n = (P.lab || "").trim(); if (!n) { X.toast("Type a name first."); const e = $("[data-lab]", P.root); if (e) e.focus(); return; } const all = ks.every(k => it.labels[k] === n); ks.forEach(k => { if (all) delete it.labels[k]; else { it.labels[k] = n; it.blanks = it.blanks.filter(b => b !== k); } }); P.sel = ks.length === 1 && !all ? ks[0] : null; if (ks.length === 1) X.toast(all ? `${ks[0]} has no name now.` : `${ks[0]} is ${n}.`); }
    P.save(); P.draw();
  }

  window.BSExp = {
    T, _: { $, $$, ico, I, pl, sig, num, chips, seg, sel, inp, importSheet, csv, tsv, fileName, warnHTML, tabOf, get X() { return X; } },
    init(ctx) { X = ctx; const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); },
    ids: () => Object.keys(T), has: r => !!T[r] || r.startsWith("x-"),
    toolOf(r) { if (T[r]) return r; if (!r.startsWith("x-")) return null; const it = X && X.Store.get(r.slice(2)); return it ? (it.kind === "freezer" ? "freezer" : it.kind === "assay" && T[it.tool] ? it.tool : null) : null; },
    item: r => (r.startsWith("x-") && X ? X.Store.get(r.slice(2)) || null : null),
    render(r) {
      if (T[r]) { (T[r].list || renderList)(r); return true; }
      const it = this.item(r), id = this.toolOf(r); if (!it || !id || it.binnedAt) return false;
      (T[id].page || renderItem)(it); return true;
    },
    readSeq, qRead, printing(on) { PRINT = on; }
  };
})();

// BenchSide: reads the first sheet of an old .xls file on the device, with no download and no library.
// Three things carry that name: the real format of Excel 95 to 2003 (BIFF in an OLE file), and web pages, XML or plain text that many
// instruments save as .xls. A renamed .xlsx is passed on. Values come out as in xlsx-read.js: full numbers, dates as 2026-12-22 09:30.
(() => {
  "use strict";
  const bad = m => new Error(m || "That .xls file couldn't be read. Open it in Excel and save it as .xlsx or CSV.");
  // The OLE container: a small file system. Returns the bytes of the workbook inside it.
  function workbook(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), ss = 1 << v.getUint16(30, true), ms = 1 << v.getUint16(32, true), END = 0xFFFFFFFA;
    if (ss !== 512 && ss !== 4096) throw bad(); const off = s => (s + 1) * ss, per = ss / 4, cap = Math.ceil(buf.byteLength / ss) + 2;
    const u32 = p => (p + 4 <= buf.byteLength ? v.getUint32(p, true) : 0xFFFFFFFF), fatSecs = [];
    for (let i = 0; i < 109; i++) { const s = u32(76 + i * 4); if (s < END) fatSecs.push(s); }
    for (let s = u32(68), n = 0; s < END && n < cap; n++) { for (let i = 0; i < per - 1; i++) { const x = u32(off(s) + i * 4); if (x < END) fatSecs.push(x); } s = u32(off(s) + (per - 1) * 4); }
    const next = s => (Math.floor(s / per) < fatSecs.length ? u32(off(fatSecs[Math.floor(s / per)]) + (s % per) * 4) : 0xFFFFFFFF);
    const chain = s => { const l = []; for (; s < END && l.length < cap; s = next(s)) l.push(s); return l; };
    const join = (secs, size) => { const o = new Uint8Array(secs.length * ss); secs.forEach((s, i) => o.set(u.subarray(off(s), Math.min(off(s) + ss, u.length)), i * ss)); return size === undefined ? o : o.subarray(0, size); };
    const dir = join(chain(u32(48))), dv = new DataView(dir.buffer), ent = [];
    for (let p = 0; p + 128 <= dir.length; p += 128) { const nl = Math.min(64, dv.getUint16(p + 64, true)); let name = ""; for (let i = 0; i + 2 < nl; i += 2) name += String.fromCharCode(dv.getUint16(p + i, true)); ent.push({ name, type: dir[p + 66], start: dv.getUint32(p + 116, true), size: dv.getUint32(p + 120, true) }); }
    const root = ent.find(e => e.type === 5), wb = ent.find(e => e.type === 2 && /^(workbook|book)$/i.test(e.name)); if (!wb || !root) throw bad();
    if (wb.size >= u32(56)) return join(chain(wb.start), wb.size);
    const mini = join(chain(root.start), root.size), mf = join(chain(u32(60))), mv = new DataView(mf.buffer), out = new Uint8Array(Math.ceil(wb.size / ms) * ms);
    for (let s = wb.start, i = 0; s < END && i * ms < out.length; i++) { out.set(mini.subarray(s * ms, s * ms + ms), i * ms); s = s * 4 + 4 <= mf.length ? mv.getUint32(s * 4, true) : 0xFFFFFFFF; }
    return out.subarray(0, wb.size);
  }
  function records(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = [];
    for (let p = 0; p + 4 <= b.length;) { const id = v.getUint16(p, true), n = v.getUint16(p + 2, true); if (p + 4 + n > b.length) break; if (id || n) out.push({ id, at: p, p: p + 4, n }); p += 4 + n; }
    return { v, b, out };
  }
  const decoder = cp => { try { return new TextDecoder(cp === 1200 ? "utf-16le" : cp === 10000 ? "macintosh" : cp === 932 ? "shift_jis" : cp === 936 ? "gbk" : cp === 949 ? "euc-kr" : cp === 950 ? "big5" : cp >= 1250 && cp <= 1258 ? "windows-" + cp : "windows-1252"); } catch (e) { return new TextDecoder("windows-1252"); } };
  // The shared strings run over several records, and a string cut by a record's end repeats its "8 or 16 bit" flag in the next one.
  function strings(R, i) {
    const { v, b, out } = R, parts = [out[i]]; while (out[i + 1] && out[i + 1].id === 0x3C) parts.push(out[++i]);
    let k = 0, p = parts[0].p + 8, end = parts[0].p + parts[0].n; const total = v.getUint32(parts[0].p + 4, true), l = [];
    const turn = () => { k++; if (!parts[k]) return false; p = parts[k].p; end = p + parts[k].n; return true; };
    const skip = n => { while (n > 0) { if (p >= end && !turn()) return; const m = Math.min(n, end - p); p += m; n -= m; } };
    for (let s = 0; s < total; s++) {
      if (p >= end && !turn()) break;
      let n = v.getUint16(p, true), f = b[p + 2], t = ""; p += 3; let rich = 0, ext = 0;
      if (f & 8) { rich = v.getUint16(p, true); p += 2; } if (f & 4) { ext = v.getUint32(p, true); p += 4; }
      while (n > 0) {
        if (p >= end) { if (!turn()) break; f = b[p++]; }
        const w = f & 1 ? 2 : 1, m = Math.min(n, Math.floor((end - p) / w)); if (!m) { p = end; continue; }
        for (let j = 0; j < m; j++, p += w) t += String.fromCharCode(w === 2 ? v.getUint16(p, true) : b[p]); n -= m;
      }
      skip(rich * 4 + ext); l.push(t);
    }
    return l;
  }
  function biff(bytes) {
    const R = records(bytes), { v, b, out } = R; if (!out.length || (out[0].id & 0xFF) !== 9) throw bad();
    const v8 = v.getUint16(out[0].p, true) >= 0x600; let cp = 1252, b04 = false, sst = []; const fmts = new Map(), xf = [], sheets = [];
    const str = (p, wide) => { // wide: the length takes two bytes
      let n = wide ? v.getUint16(p, true) : b[p]; p += wide ? 2 : 1; if (!v8) return decoder(cp).decode(b.subarray(p, p + n));
      const f = b[p++]; if (f & 8) p += 2; if (f & 4) p += 4; let t = ""; for (; n > 0; n--) { t += String.fromCharCode(f & 1 ? v.getUint16(p, true) : b[p]); p += f & 1 ? 2 : 1; } return t; };
    let i = 0;
    for (; i < out.length; i++) {
      const { id, p, n } = out[i];
      if (id === 0x0A) break;
      if (id === 0x2F) throw bad("That .xls file has a password. Open it in Excel and save it without one.");
      if (id === 0x42) cp = v.getUint16(p, true); else if (id === 0x22) b04 = v.getUint16(p, true) === 1;
      else if (id === 0x41E && n > 3) fmts.set(v.getUint16(p, true), str(p + 2, v8)); else if (id === 0xE0) xf.push(v.getUint16(p + 2, true));
      else if (id === 0x85) sheets.push({ at: v.getUint32(p, true), hidden: b[p + 4] & 3, type: b[p + 5] }); else if (id === 0xFC) sst = strings(R, i);
    }
    const first = sheets.find(s => !s.type && !s.hidden) || sheets.find(s => !s.type), rows = []; if (!first) throw bad("That workbook has no sheets.");
    const isDate = xf.map(f => (fmts.has(f) ? window.BSXlsx.isDateFmt(fmts.get(f)) : f >= 14 && f <= 22 || f >= 45 && f <= 47));
    const put = (r, c, t) => { if (c < 1024) (rows[r] = rows[r] || [])[c] = String(t).trim(); }, num = (r, c, x, n) => put(r, c, isDate[x] && n >= 0 && n < 2958466 ? window.BSXlsx.dateText(n, b04) : String(+n.toPrecision(15)));
    const rk = p => { const x = v.getInt32(p, true); let n; if (x & 2) n = x >> 2; else { const d = new DataView(new ArrayBuffer(8)); d.setInt32(4, x & ~3, true); n = d.getFloat64(0, true); } return x & 1 ? n / 100 : n; };
    const ERR = { 0: "#NULL!", 7: "#DIV/0!", 15: "#VALUE!", 23: "#REF!", 29: "#NAME?", 36: "#NUM!", 42: "#N/A" }; let deep = 0, wait = null;
    for (i = out.findIndex(r => r.at === first.at); i >= 0 && i < out.length; i++) {
      const { id, p, n } = out[i]; if ((id & 0xFF) === 9 && id !== 0x9) { deep++; continue; } if (id === 0x0A) { if (--deep <= 0) break; continue; } if (deep !== 1) continue; // a chart inside the sheet has its own records
      const r = n >= 6 ? v.getUint16(p, true) : 0, c = n >= 6 ? v.getUint16(p + 2, true) : 0, x = n >= 6 ? v.getUint16(p + 4, true) : 0;
      if (id === 0x203) num(r, c, x, v.getFloat64(p + 6, true)); else if (id === 0x27E) num(r, c, x, rk(p + 6));
      else if (id === 0xBD) for (let q = p + 4, k = c; q + 6 <= p + n - 2; q += 6, k++) num(r, k, v.getUint16(q, true), rk(q + 2));
      else if (id === 0xFD) put(r, c, sst[v.getUint32(p + 6, true)] || ""); else if (id === 0x204 || id === 0xD6) put(r, c, str(p + 6, true));
      else if (id === 0x205) put(r, c, b[p + 7] ? ERR[b[p + 6]] || "#N/A" : b[p + 6] ? "TRUE" : "FALSE");
      else if (id === 0x06) { if (v.getUint16(p + 12, true) !== 0xFFFF) num(r, c, x, v.getFloat64(p + 6, true)); else { const k = b[p + 6]; if (k === 0) wait = [r, c]; else if (k === 1) put(r, c, b[p + 8] ? "TRUE" : "FALSE"); else if (k === 2) put(r, c, ERR[b[p + 8]] || "#N/A"); } }
      else if (id === 0x207 && wait) { put(wait[0], wait[1], str(p, true)); wait = null; }
    }
    return Array.from(rows, r => r || []);
  }
  function markup(t) { // a web page or Excel's 2003 XML
    const el = (n, tag) => Array.from(n.getElementsByTagNameNS("*", tag));
    if (/<\?mso-application|urn:schemas-microsoft-com:office:spreadsheet"/.test(t.slice(0, 3000)) && /<(\w+:)?Workbook/.test(t)) {
      const sh = el(new DOMParser().parseFromString(t.trim(), "application/xml"), "Worksheet")[0]; if (!sh) throw bad(); const rows = [], idx = n => +(Array.from(n.attributes).find(a => a.localName === "Index") || {}).value || 0;
      el(sh, "Row").forEach(r => { const k = idx(r); if (k) while (rows.length < Math.min(k - 1, 1e5)) rows.push([]); const o = []; el(r, "Cell").forEach(c => { const j = idx(c); if (j) while (o.length < Math.min(j - 1, 1023)) o.push(""); const d = el(c, "Data")[0]; o.push(d ? d.textContent.trim() : ""); }); rows.push(o); });
      return rows;
    }
    const tb = Array.from(new DOMParser().parseFromString(t, "text/html").querySelectorAll("table")).sort((a, b) => b.rows.length - a.rows.length)[0]; if (!tb) throw bad();
    return Array.from(tb.rows, r => Array.from(r.cells).flatMap(c => [c.textContent.replace(/\s+/g, " ").trim()].concat(Array(Math.min(50, Math.max(0, c.colSpan - 1))).fill(""))));
  }
  async function read(buf) {
    const u = new Uint8Array(buf); let rows;
    if (u[0] === 0x50 && u[1] === 0x4B) return window.BSXlsx.read(buf);
    if (u[0] === 0xD0 && u[1] === 0xCF && u[2] === 0x11 && u[3] === 0xE0) { try { rows = biff(workbook(buf)); } catch (e) { throw e instanceof RangeError || e instanceof TypeError ? bad() : e; } }
    else if (u[0] === 9 && (u[1] === 8 || u[1] === 4 || u[1] === 2 || u[1] === 0)) { try { rows = biff(u); } catch (e) { throw bad(); } }
    else {
      const t = new TextDecoder(u[0] === 0xFF && u[1] === 0xFE ? "utf-16le" : u[0] === 0xFE && u[1] === 0xFF ? "utf-16be" : "utf-8").decode(u);
      if (/^\s*(<|﻿<)/.test(t)) rows = markup(t); else if (/\0/.test(t.slice(0, 500))) throw bad(); else rows = window.BenchCore.parseDelimited(t);
    }
    const w = Math.max(0, ...rows.map(r => r.length)); rows = rows.map(r => Array.from({ length: w }, (_, i) => String(r[i] === undefined ? "" : r[i])));
    return rows.filter(r => r.some(Boolean));
  }
  window.BSXls = { read };
})();

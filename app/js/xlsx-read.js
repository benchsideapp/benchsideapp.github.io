// BenchSide: reads the first sheet of an .xlsx file on the device, with no download and no library.
// Numbers keep their full stored value (not the rounded text that the cell shows). Dates become 2026-12-22 or 2026-12-22 09:30.
(() => {
  "use strict";
  const xml = t => new DOMParser().parseFromString(t, "application/xml");
  const all = (n, tag) => Array.from(n.getElementsByTagNameNS("*", tag));
  async function unzip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), dec = new TextDecoder(), files = new Map();
    let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("That isn't an .xlsx file. Save it again from Excel or as CSV.");
    let p = v.getUint32(e + 16, true);
    for (let n = v.getUint16(e + 10, true); n > 0 && v.getUint32(p, true) === 0x02014b50; n--) {
      const nl = v.getUint16(p + 28, true);
      files.set(dec.decode(u.subarray(p + 46, p + 46 + nl)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) });
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async name => {
      const f = files.get(name); if (!f) return null;
      if (f.full > 2e8) throw new Error("That workbook is too large. Save the sheet you need as CSV.");
      const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = u.subarray(s, s + f.size);
      if (f.method === 0) return dec.decode(raw);
      return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    };
  }
  const isDateFmt = code => /[ymdhs]/i.test(String(code).replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]|_.|\*./gi, "")) && !/^general$/i.test(code);
  function dateText(serial, base1904) {
    const d = new Date(Math.round((serial + (base1904 ? 1462 : 0) - 25569) * 86400) * 1000), iso = d.toISOString();
    if (serial < 1) return iso.slice(11, 19).replace(/:00$/, "");
    return serial % 1 ? iso.slice(0, 16).replace("T", " ") : iso.slice(0, 10);
  }
  const colOf = ref => { let c = 0; for (const ch of ref) { const k = ch.charCodeAt(0) - 64; if (k < 1 || k > 26) break; c = c * 26 + k; } return c - 1; };
  async function read(buf) {
    const get = await unzip(buf), wbT = await get("xl/workbook.xml"); if (!wbT) throw new Error("That isn't an .xlsx file. Save it again from Excel or as CSV.");
    const wb = xml(wbT), rels = xml(await get("xl/_rels/workbook.xml.rels") || "<r/>"), sheets = all(wb, "sheet");
    const first = sheets.find(s => !/hidden/i.test(s.getAttribute("state") || "")) || sheets[0]; if (!first) throw new Error("That workbook has no sheets.");
    const id = Array.from(first.attributes).find(a => a.localName === "id" && a.name !== "id" && a.name !== "sheetId"), rel = all(rels, "Relationship").find(r => id && r.getAttribute("Id") === id.value), target = rel ? rel.getAttribute("Target") : "worksheets/sheet1.xml";
    const sheetT = await get(target.startsWith("/") ? target.slice(1) : "xl/" + target); if (!sheetT) throw new Error("The first sheet couldn't be read. Save it as CSV.");
    const sstT = await get("xl/sharedStrings.xml"), text = n => all(n, "t").filter(t => t.parentNode.localName !== "rPh").map(t => t.textContent).join(""), sst = sstT ? all(xml(sstT), "si").map(text) : [];
    const styT = await get("xl/styles.xml"), dates = new Set();
    if (styT) {
      const st = xml(styT), custom = new Map(all(st, "numFmt").map(f => [f.getAttribute("numFmtId"), f.getAttribute("formatCode") || ""])), xfs = all(st, "cellXfs")[0];
      if (xfs) all(xfs, "xf").forEach((x, i) => { const f = x.getAttribute("numFmtId") || "0"; if (custom.has(f) ? isDateFmt(custom.get(f)) : (+f >= 14 && +f <= 22) || (+f >= 45 && +f <= 47)) dates.add(i); });
    }
    const pr = all(wb, "workbookPr")[0], b04 = !!pr && /^(1|true)$/.test(pr.getAttribute("date1904") || "");
    const rows = [];
    all(xml(sheetT), "row").forEach(r => {
      const out = []; let c = -1;
      all(r, "c").forEach(cell => {
        const ref = cell.getAttribute("r"); c = ref ? colOf(ref) : c + 1; if (c > 1023) return;
        const t = cell.getAttribute("t"), vn = all(cell, "v")[0], raw = vn ? vn.textContent : "";
        out[c] = t === "s" ? sst[+raw] || "" : t === "inlineStr" ? text(cell) : t === "b" ? (raw === "1" ? "TRUE" : "FALSE") : t === "str" || t === "e" || t === "d" ? raw
          : raw === "" ? "" : dates.has(+(cell.getAttribute("s") || 0)) ? dateText(+raw, b04) : String(+(+raw).toPrecision(15));
      });
      rows.push(Array.from(out, x => String(x === undefined ? "" : x).trim()));
    });
    const w = Math.max(0, ...rows.map(r => r.length)); rows.forEach(r => { while (r.length < w) r.push(""); });
    return rows.filter(r => r.some(Boolean));
  }
  window.BSXlsx = { read, isDateFmt, dateText };
})();

/* BenchSide: Photo Measure. Built by tools/newtools/build.py; edit the parts there, not this file. */
/* MeasureEngine: every calculation in the tool. No DOM, no canvas, no storage.
   Positions are always in the original photo's pixels. k is "photo pixels per screen pixel" wherever a size on screen matters. */
(function (global) {
  "use strict";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const copy = o => JSON.parse(JSON.stringify(o));
  let seq = 0;
  const uid = p => p + Date.now().toString(36) + (seq++).toString(36);
  const GREY = "#6E6E6E", KINDS = { line: "Line", rect: "Rectangle", ellipse: "Ellipse", free: "Outline", colour: "Colour region" };

  /* ---------- units and numbers ---------- */
  const UNITS = { m: 1, cm: 1e-2, mm: 1e-3, "µm": 1e-6, nm: 1e-9, in: 0.0254 };
  const convert = (v, from, to, dim) => from === to ? v : v * Math.pow(UNITS[from] / UNITS[to], dim || 1);
  const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
  const sup = n => String(n).split("").map(c => SUP[c] || c).join("");
  // Three significant figures, no trailing zeros, no "e" notation.
  function fmt(v, sig) {
    if (!isFinite(v)) return "–"; if (v === 0) return "0";
    const n = sig || 3, a = Math.abs(v);
    if (a >= 1e6 || a < 1e-4) { let e = Math.floor(Math.log10(a)), m = +(v / Math.pow(10, e)).toPrecision(n); if (Math.abs(m) >= 10) { m /= 10; e++; } return m + " × 10" + sup(e); }
    return String(+v.toPrecision(n));
  }
  // Off by default. Only a clumsy reading is changed: under 0.1 or from 1000 up. Inches stay inches.
  function autoUnit(v, unit, dim) {
    const a = Math.abs(v), lo = dim === 2 ? 0.01 : 0.1, hi = dim === 2 ? 1e5 : 1e3;
    if (!a || unit === "in" || (a >= lo && a < hi)) return unit;
    return ["m", "cm", "mm", "µm", "nm"].find(u => Math.abs(convert(v, unit, u, dim)) >= lo) || "nm";
  }
  function reading(v, unit, dim, auto) {
    const u = auto ? autoUnit(v, unit, dim) : unit, n = convert(v, unit, u, dim);
    return { v: n, unit: u, text: fmt(n) + " " + u + (dim === 2 ? "²" : "") };
  }
  // TODO(unclear): what the chevrons on the length field do. Built as one step down or up, in a round amount for the size of the number.
  function step(v, dir, fine) {
    if (!(v > 0)) return dir > 0 ? 1 : v;
    const e = Math.floor(Math.log10(v * (dir < 0 ? 1 - 1e-9 : 1 + 1e-9))), s = Math.pow(10, fine ? e - 2 : e >= 1 ? e - 1 : e), n = +(Math.round(v / s) * s + dir * s).toPrecision(10);
    return n > 0 ? n : v;
  }

  /* ---------- number pad ---------- */
  // TODO(unclear): the "x10^x" key is never pressed in the recording. Built as an exponent: 3, x10^x, minus, 6 is 3 x 10^-6.
  function padKey(st, key) {
    let { m, e, fresh } = st;
    if (/^\d$/.test(key)) { if (e != null) { if (e.replace("-", "").length < 2) e += key; } else if (fresh) m = key; else if (m.replace(".", "").length < 15) m = m === "0" ? key : m + key; }
    else if (key === ".") { if (e == null) { if (fresh) m = "0."; else if (!m.includes(".")) m = (m || "0") + "."; } }
    else if (key === "neg") { if (e != null) e = e[0] === "-" ? e.slice(1) : "-" + e; }
    else if (key === "exp") { if (e == null && +m > 0) e = ""; else if (e === "") e = null; }
    else if (key === "back") { if (e != null) e = e === "" ? null : e.slice(0, -1); else m = m.slice(0, -1); }
    return { m, e, fresh: false };
  }
  const padValue = st => { const v = +(st.m || "x") * (st.e == null || st.e === "" || st.e === "-" ? 1 : Math.pow(10, +st.e)); return v > 0 && isFinite(v) ? +v.toPrecision(15) : null; };
  const padText = st => st.m + (st.e == null ? "" : " × 10" + (st.e === "" ? "ˣ" : sup(st.e)));
  function padFrom(v) {
    if (!(v > 0)) return { m: "", e: null, fresh: true };
    const s = String(+v.toPrecision(10)).split("e"); if (!s[1] && v < 1e-5) return { m: s[0], e: null, fresh: true };
    return { m: s[0], e: s[1] ? s[1].replace("+", "") : null, fresh: true };
  }

  /* ---------- geometry ---------- */
  const dist = l => Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
  function signedArea(pts) { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] - pts[0][0]) * (pts[i][1] - pts[0][1]) - (pts[i][0] - pts[0][0]) * (pts[j][1] - pts[0][1]); return s / 2; }
  const polyArea = pts => Math.abs(signedArea(pts));
  function polyPerimeter(pts) { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); return s; }
  function centroid(pts) { const A = signedArea(pts); let x = 0, y = 0; if (Math.abs(A) < 1e-9) { const b = box(pts); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; } for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const c = (pts[j][0] - pts[0][0]) * (pts[i][1] - pts[0][1]) - (pts[i][0] - pts[0][0]) * (pts[j][1] - pts[0][1]); x += (pts[j][0] + pts[i][0] - 2 * pts[0][0]) * c; y += (pts[j][1] + pts[i][1] - 2 * pts[0][1]) * c; } return { x: pts[0][0] + x / (6 * A), y: pts[0][1] + y / (6 * A) }; }
  function box(pts) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; pts.forEach(q => { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); }); return { x: a, y: b, w: c - a, h: d - b }; }
  function insidePoly(pts, x, y) { let r = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; }
  // An outline that crosses itself has no single area, so the user is told.
  function crosses(pts) {
    const n = pts.length, side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n]; const s = side(a, b, c), u = side(a, b, d); if ((s || u) && s * u <= 0 && side(c, d, a) * side(c, d, b) <= 0) return true; }
    return false;
  }
  // Light smoothing of a finger stroke: drop crowded points, then one pass of a 1-2-1 average round the closed outline.
  function smooth(pts, gap) {
    const o = [pts[0]]; pts.forEach(q => { const l = o[o.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) >= gap) o.push(q); });
    while (o.length > 3 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < gap) o.pop();
    if (o.length > 500) return smooth(o, gap * 1.5);
    const n = o.length; if (n < 8) return o.map(q => q.slice());
    return o.map((q, i) => { const a = o[(i + n - 1) % n], b = o[(i + 1) % n]; return [+((a[0] + 2 * q[0] + b[0]) / 4).toFixed(2), +((a[1] + 2 * q[1] + b[1]) / 4).toFixed(2)]; });
  }
  const segDist = (x, y, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy, t = L ? clamp(((x - x1) * dx + (y - y1) * dy) / L, 0, 1) : 0; return Math.hypot(x - x1 - t * dx, y - y1 - t * dy); };

  /* ---------- project ---------- */
  function newProject(name) {
    return { v: 1, id: uid("p"), name: name || "Measurement", created: Date.now(), edited: Date.now(), folder: null, trashed: null, tool: "scale", image: null,
      scale: { set: false, mode: "draw", line: { x1: 0, y1: 0, x2: 1, y2: 0 }, length: null, unit: "cm", upp: null, src: "draw" },
      shapes: [], side: "tl", show: true, names: false, auto: false, color: GREY, crop: null, cuts: [],
      bar: { on: true, length: 1, unit: "cm", corner: "br" }, out: { scale: 1, labels: true, bar: true, white: false } };
  }
  const visible = p => p.crop || { x: 0, y: 0, w: p.image ? p.image.w : 1, h: p.image ? p.image.h : 1 };
  function placePhoto(p, image) { // a new photo starts with no scale: one photo's scale says nothing about another's
    p.image = image; const y = image.h / 2; p.crop = null; p.cuts = []; p.shapes = [];
    p.scale = { set: false, mode: "draw", line: { x1: image.w * 0.22, y1: y, x2: image.w * 0.78, y2: y }, length: null, unit: p.scale.unit, upp: null, src: "draw" };
    return p;
  }

  /* ---------- scale ---------- */
  const calibrate = (length, px) => length > 0 && px >= 1 ? length / px : null;
  function rescale(s) { const d = dist(s.line); if (s.src === "pixel") s.length = s.upp ? s.upp * d : null; else s.upp = calibrate(s.length, d); return s; }
  const setLength = (p, v) => { Object.assign(p.scale, { length: v, src: "draw" }); return rescale(p.scale); };
  const setPixelSize = (p, v) => { Object.assign(p.scale, { upp: v, src: "pixel" }); return rescale(p.scale); };
  const moveRef = (p, line) => { p.scale.line = line; return rescale(p.scale); };
  // Before the scale is set this picks the unit. Afterwards it converts the shown values, and nothing moves.
  function setUnit(p, u) { const s = p.scale; if (s.set) { if (s.length) s.length = +convert(s.length, s.unit, u).toPrecision(12); if (s.upp) s.upp = convert(s.upp, s.unit, u); } s.unit = u; return s; }
  function refWarnings(p) { const d = dist(p.scale.line), w = []; if (p.scale.mode !== "draw" || !p.image) return w; if (d < 20) w.push("close"); else if (d < Math.max(p.image.w, p.image.h) * 0.1) w.push("short"); return w; }
  // About one pixel at each end of a line, and the same again for the reference line, which grows with the length.
  function uncertainty(p, s) {
    const u = p.scale.upp || 0, ends = Math.SQRT2 * u, len = s && s.kind === "line" ? dist(s) * u : null, rel = p.scale.src === "draw" ? Math.SQRT2 / Math.max(1, dist(p.scale.line)) : 0;
    return { pixel: u, ends, rel, scale: len == null ? null : len * rel, total: len == null ? null : Math.hypot(ends, len * rel) };
  }

  /* ---------- shapes ---------- */
  function newShape(kind, at) { return Object.assign({ id: uid("s"), kind, name: "" }, kind === "line" ? { x1: 0, y1: 0, x2: 0, y2: 0 } : kind === "free" ? { pts: [] } : kind === "colour" ? { x: 0, y: 0, rgb: [0, 0, 0], tol: 20, joined: false, n: 0, total: 0 } : { x: 0, y: 0, w: 0, h: 0 }, at); }
  function defaultShape(kind, r) { // sized to the part of the photo on screen, and marked as not yet used
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, w = r.w * 0.5, h = Math.min(r.h * 0.42, r.w * 0.5);
    return newShape(kind, Object.assign({ fresh: true }, kind === "line" ? { x1: cx - w * 0.55, y1: cy, x2: cx + w * 0.55, y2: cy } : { x: cx - w / 2, y: cy - h / 2, w, h }));
  }
  const bounds = s => s.kind === "line" ? { x: Math.min(s.x1, s.x2), y: Math.min(s.y1, s.y2), w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1) } : s.kind === "free" ? box(s.pts) : s.kind === "colour" ? { x: s.x, y: s.y, w: 0, h: 0 } : { x: s.x, y: s.y, w: s.w, h: s.h };
  function values(p, s) {
    const u = p.scale.upp || 0;
    if (s.kind === "line") return { length: dist(s) * u };
    if (s.kind === "rect") return { width: s.w * u, height: s.h * u, area: s.w * s.h * u * u, perimeter: 2 * (s.w + s.h) * u };
    if (s.kind === "ellipse") return { width: s.w * u, height: s.h * u, area: Math.PI / 4 * s.w * s.h * u * u };
    if (s.kind === "free") return { area: polyArea(s.pts) * u * u, perimeter: polyPerimeter(s.pts) * u };
    const v = visible(p), share = s.total ? s.n / s.total : 0; return { share, area: share * v.w * v.h * u * u };
  }
  function texts(p, s) {
    const v = values(p, s), L = n => reading(n, p.scale.unit, 1, p.auto).text, A = n => reading(n, p.scale.unit, 2, p.auto).text;
    return { length: v.length != null && L(v.length), width: v.width != null && L(v.width), height: v.height != null && L(v.height), area: v.area != null && A(v.area), perimeter: v.perimeter != null && L(v.perimeter), share: v.share != null && fmt(v.share * 100) + " % of image" };
  }
  function rowText(p, s) { const t = texts(p, s); return s.kind === "line" ? t.length : s.kind === "free" ? t.area + " · " + t.perimeter : s.kind === "colour" ? t.share + " · " + t.area : (t.width.split(" ").pop() === t.height.split(" ").pop() ? t.width.split(" ").slice(0, -1).join(" ") : t.width) + " × " + t.height + " · " + t.area; }
  function moveShape(s, dx, dy) { if (s.kind === "line") { s.x1 += dx; s.x2 += dx; s.y1 += dy; s.y2 += dy; } else if (s.kind === "free") s.pts = s.pts.map(q => [q[0] + dx, q[1] + dy]); else if (s.kind !== "colour") { s.x += dx; s.y += dy; } return s; }
  // Line handles sit just past the ends, so a finger does not hide the point being measured. (x, y) is the point, (hx, hy) the handle.
  function lineHandles(l, k) { const d = dist(l) || 1, ux = dist(l) ? (l.x2 - l.x1) / d : 1, uy = dist(l) ? (l.y2 - l.y1) / d : 0, o = 19 * k; return [{ id: "a", x: l.x1, y: l.y1, hx: l.x1 - ux * o, hy: l.y1 - uy * o }, { id: "b", x: l.x2, y: l.y2, hx: l.x2 + ux * o, hy: l.y2 + uy * o }]; }
  function handles(s, k) { return s.kind === "line" ? lineHandles(s, k) : s.kind === "rect" || s.kind === "ellipse" ? [["nw", 0, 0], ["ne", 1, 0], ["se", 1, 1], ["sw", 0, 1]].map(h => { const x = s.x + h[1] * s.w, y = s.y + h[2] * s.h; return { id: h[0], x, y, hx: x, hy: y }; }) : []; }
  const cornerRect = (r, id, x, y) => { const ax = id.includes("w") ? r.x + r.w : r.x, ay = id.includes("n") ? r.y + r.h : r.y; return { x: Math.min(ax, x), y: Math.min(ay, y), w: Math.abs(x - ax), h: Math.abs(y - ay) }; };
  function hit(s, x, y, tol) { // 0 inside, else the distance if near enough, else null
    let d = Infinity;
    if (s.kind === "line") d = segDist(x, y, s.x1, s.y1, s.x2, s.y2);
    else if (s.kind === "rect") d = Math.hypot(Math.max(s.x - x, 0, x - s.x - s.w), Math.max(s.y - y, 0, y - s.y - s.h));
    else if (s.kind === "ellipse") { const q = Math.hypot((x - s.x - s.w / 2) / (s.w / 2 || 1), (y - s.y - s.h / 2) / (s.h / 2 || 1)); d = q <= 1 ? 0 : (q - 1) * Math.min(s.w, s.h) / 2; }
    else if (s.kind === "free") { if (insidePoly(s.pts, x, y)) d = 0; else for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) d = Math.min(d, segDist(x, y, s.pts[j][0], s.pts[j][1], s.pts[i][0], s.pts[i][1])); }
    return d <= tol ? d : null;
  }

  /* ---------- crop ---------- */
  function resizeRect(r, id, x, y, lim, min) {
    let a = r.x, b = r.y, c = r.x + r.w, d = r.y + r.h;
    if (id.includes("w")) a = clamp(x, lim.x, c - min); if (id.includes("e")) c = clamp(x, a + min, lim.x + lim.w); if (id.includes("n")) b = clamp(y, lim.y, d - min); if (id.includes("s")) d = clamp(y, b + min, lim.y + lim.h);
    return { x: a, y: b, w: c - a, h: d - b };
  }
  const rectHandles = r => [["nw", 0, 0], ["n", 0.5, 0], ["ne", 1, 0], ["e", 1, 0.5], ["se", 1, 1], ["s", 0.5, 1], ["sw", 0, 1], ["w", 0, 0.5]].map(h => ({ id: h[0], x: r.x + h[1] * r.w, y: r.y + h[2] * r.h }));
  // Whole pixels only, nothing is resampled, so the scale stays true. Returns how many shapes were left outside.
  function applyCrop(p, r) {
    const x = clamp(Math.round(r.x), 0, p.image.w - 1), y = clamp(Math.round(r.y), 0, p.image.h - 1), c = { x, y, w: clamp(Math.round(r.x + r.w), x + 1, p.image.w) - x, h: clamp(Math.round(r.y + r.h), y + 1, p.image.h) - y };
    const n = p.shapes.length; p.crop = c.w === p.image.w && c.h === p.image.h ? null : c;
    // TODO(unclear): what a crop does to measurements. Here they keep their place on the photo.
    p.shapes = p.shapes.filter(s => { if (s.kind === "colour" && !s.joined) return true; const b = bounds(s); return b.x < c.x + c.w && b.x + b.w > c.x && b.y < c.y + c.h && b.y + b.h > c.y || (b.x >= c.x && b.x < c.x + c.w && b.y >= c.y && b.y < c.y + c.h); });
    return n - p.shapes.length;
  }

  /* ---------- colour ---------- */
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const lf = t => t > 0.008856451679 ? Math.cbrt(t) : t * 7.787037037 + 16 / 116;
  function labOf(r, g, b) { const R = LIN[r], G = LIN[g], B = LIN[b], x = lf((0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047), y = lf(0.2126729 * R + 0.7151522 * G + 0.0721750 * B), z = lf((0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }
  function toLab(d) { // RGBA bytes to L, a, b
    const n = d.length / 4, o = new Float32Array(n * 3); let last = -1, L = 0, A = 0, B = 0;
    for (let i = 0; i < n; i++) { const j = i * 4, c = d[j] << 16 | d[j + 1] << 8 | d[j + 2]; if (c !== last) { const q = labOf(d[j], d[j + 1], d[j + 2]); L = q[0]; A = q[1]; B = q[2]; last = c; } o[i * 3] = L; o[i * 3 + 1] = A; o[i * 3 + 2] = B; }
    return o;
  }
  /* Marks the pixels whose Lab distance to rgb is at most tol (100 % = 100 Lab units).
     px: { lab } or { rgba }. o: { rgb, tol, joined, sx, sy, box, alpha }. Only pixels inside box count, and see-through ones never match.
     TODO(unclear): whether the original matches the whole photo or only the connected patch. Both are here. */
  function select(px, w, h, o) {
    const T = labOf(o.rgb[0], o.rgb[1], o.rgb[2]), lim = o.tol * o.tol + 1e-6, b = o.box || { x: 0, y: 0, w, h }, x0 = clamp(Math.round(b.x), 0, w), y0 = clamp(Math.round(b.y), 0, h), x1 = clamp(Math.round(b.x + b.w), x0, w), y1 = clamp(Math.round(b.y + b.h), y0, h), mask = new Uint8Array(w * h);
    let n = 0, last = -1, was = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * w + x; if (o.alpha && o.alpha[i] < 128) continue;
      if (px.lab) { const j = i * 3, a = px.lab[j] - T[0], c = px.lab[j + 1] - T[1], e = px.lab[j + 2] - T[2]; if (a * a + c * c + e * e <= lim) { mask[i] = 1; n++; } }
      else { const j = i * 4, v = px.rgba[j] << 16 | px.rgba[j + 1] << 8 | px.rgba[j + 2]; if (v !== last) { const q = labOf(px.rgba[j], px.rgba[j + 1], px.rgba[j + 2]), a = q[0] - T[0], c = q[1] - T[1], e = q[2] - T[2]; was = a * a + c * c + e * e <= lim ? 1 : 0; last = v; } if (was) { mask[i] = 1; n++; } }
    }
    if (o.joined) { // keep only the patch that holds the tapped pixel
      const s = clamp(Math.floor(o.sy), 0, h - 1) * w + clamp(Math.floor(o.sx), 0, w - 1), keep = new Uint8Array(w * h); n = 0;
      let start = mask[s] ? s : -1; if (start < 0) for (let r = 1; r < 4 && start < 0; r++) for (let dy = -r; dy <= r && start < 0; dy++) for (let dx = -r; dx <= r; dx++) { const X = s % w + dx, Y = Math.floor(s / w) + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && mask[Y * w + X]) { start = Y * w + X; break; } }
      if (start >= 0) { const st = new Int32Array(w * h); let top = 0; st[top++] = start; keep[start] = 1; while (top) { const i = st[--top], x = i % w; n++; if (x > 0 && mask[i - 1] && !keep[i - 1]) { keep[i - 1] = 1; st[top++] = i - 1; } if (x < w - 1 && mask[i + 1] && !keep[i + 1]) { keep[i + 1] = 1; st[top++] = i + 1; } if (i >= w && mask[i - w] && !keep[i - w]) { keep[i - w] = 1; st[top++] = i - w; } if (i < w * (h - 1) && mask[i + w] && !keep[i + w]) { keep[i + w] = 1; st[top++] = i + w; } } }
      return { mask: keep, n, total: (x1 - x0) * (y1 - y0) };
    }
    return { mask, n, total: (x1 - x0) * (y1 - y0) };
  }
  // Turns a 0/1 mask into 0-255, with a soft edge r pixels wide (two box blurs).
  function feather(mask, w, h, r) {
    const n = Math.round(r / 2), o = new Uint8ClampedArray(w * h); if (n < 1) { for (let i = 0; i < o.length; i++) o[i] = mask[i] ? 255 : 0; return o; }
    let a = new Float32Array(w * h), b = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = mask[i];
    const run = (src, dst, len, lines, stride, jump) => { const d = 2 * n + 1; for (let l = 0; l < lines; l++) { const s = l * jump; let t = src[s] * n; for (let i = 0; i <= n; i++) t += src[s + Math.min(i, len - 1) * stride]; for (let i = 0; i < len; i++) { dst[s + i * stride] = t / d; t += src[s + Math.min(i + n + 1, len - 1) * stride] - src[s + Math.max(i - n, 0) * stride]; } } };
    for (let q = 0; q < 2; q++) { run(a, b, w, h, 1, w); run(b, a, h, w, w, 1); }
    for (let i = 0; i < o.length; i++) o[i] = a[i] * 255; return o;
  }

  /* ---------- drawing ---------- */
  const lum = c => { const n = parseInt(c.slice(1), 16); return (0.3 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255)); };
  const opposite = c => lum(c) > 140 ? "#1A1A1A" : "#FFFFFF";
  const exportUnit = p => { const v = visible(p); return Math.max(v.w / 380, v.h / 560); };
  const TEXT = 13.5;
  function barGeometry(p, k) {
    const b = p.bar, v = visible(p), L = p.scale.upp ? convert(b.length, b.unit, p.scale.unit) / p.scale.upp : 0, m = 14 * k, top = b.corner[0] === "t", left = b.corner[1] === "l";
    const x1 = left ? v.x + m : v.x + v.w - m - L, y = top ? v.y + m + 21 * k : v.y + v.h - m - 5 * k;
    return { length: L, x1, x2: x1 + L, y, ty: y - 15 * k, text: fmt(b.length, 6) + " " + b.unit, fits: L > 0 && L <= v.w - 2 * m, tiny: L > 0 && L < 3 * k };
  }
  /* Everything drawn on the photo, as a list both the screen and the PNG paint. measure(text, size) gives a text width.
     TODO(unclear): the two label buttons. Built as "above and left" or "below and right", for every shape at once. */
  function scene(p, k, measure, o) {
    o = o || {}; const ops = [], late = [], v = visible(p), col = p.color, halo = opposite(col), S = TEXT * k, up = p.side === "tl";
    const path = (d, x) => ops.push(Object.assign({ t: "path", d, stroke: col, w: 1.8 * k, halo }, x));
    const label = (x, y, text) => { const w = measure(text, S) / 2 + 4 * k, h = S * 0.7; late.push({ t: "text", x: v.w > 2 * w ? clamp(x, v.x + w, v.x + v.w - w) : v.x + v.w / 2, y: clamp(y, v.y + h, v.y + v.h - h), text, size: S, color: col, halo }); };
    if (o.shapes !== false && p.show && p.scale.upp) p.shapes.forEach(s => {
      if (o.placed && s.fresh) return;
      const t = texts(p, s), nm = p.names && s.name ? s.name + ": " : "";
      if (s.kind === "line") {
        const L = dist(s) || 1, ux = (s.x2 - s.x1) / L, uy = (s.y2 - s.y1) / L, q = 5 * k;
        path([["M", s.x1, s.y1], ["L", s.x2, s.y2]]); [[s.x1, s.y1], [s.x2, s.y2]].forEach(e => path([["M", e[0] - uy * q, e[1] + ux * q], ["L", e[0] + uy * q, e[1] - ux * q]]));
        let nx = -uy, ny = ux; if (ny > 0 || (Math.abs(ny) < 0.02 && nx > 0)) { nx = -nx; ny = -ny; } if (!up) { nx = -nx; ny = -ny; } // the side that is up, or left for an upright line
        const text = nm + t.length, off = Math.abs(nx) * measure(text, S) / 2 + Math.abs(ny) * S * 0.6 + 6 * k; label((s.x1 + s.x2) / 2 + nx * off, (s.y1 + s.y2) / 2 + ny * off, text);
      } else if (s.kind !== "colour") {
        const b = bounds(s), d = s.kind === "rect" ? [["M", s.x, s.y], ["L", s.x + s.w, s.y], ["L", s.x + s.w, s.y + s.h], ["L", s.x, s.y + s.h], ["Z"]] : s.kind === "ellipse" ? [["E", s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2]] : s.pts.map((q, i) => [i ? "L" : "M", q[0], q[1]]).concat([["Z"]]);
        path(d, { fill: col, alpha: s.kind === "free" ? 0.22 : 0.35 });
        const text = nm + t.area, fits = measure(text, S) + 10 * k <= b.w && S * 1.5 <= b.h, c = s.kind === "free" ? centroid(s.pts) : { x: b.x + b.w / 2, y: b.y + b.h / 2 }, gap = S * 0.6 + 6 * k;
        if (s.kind !== "free") { label(b.x + b.w / 2, up ? b.y - gap : b.y + b.h + gap, t.width); const w = measure(t.height, S) / 2 + 8 * k; label(up ? b.x - w : b.x + b.w + w, b.y + b.h / 2, t.height); }
        if (fits) label(c.x, c.y, text); else label(b.x + b.w / 2, s.kind === "free" ? (up ? b.y - gap : b.y + b.h + gap) : up ? b.y + b.h + gap : b.y - gap, text);
      }
    });
    if (p.bar.on && o.bar !== false && p.scale.set && p.scale.upp) {
      const b = barGeometry(p, k), q = 5 * k;
      if (b.fits && !b.tiny) { ops.push({ t: "path", d: [["M", b.x1, b.y - q], ["L", b.x1, b.y + q], ["M", b.x1, b.y], ["L", b.x2, b.y], ["M", b.x2, b.y - q], ["L", b.x2, b.y + q]], stroke: col, w: 2 * k, halo }); late.push({ t: "text", x: clamp((b.x1 + b.x2) / 2, v.x + measure(b.text, S) / 2 + 4 * k, v.x + v.w - measure(b.text, S) / 2 - 4 * k), y: b.ty, text: b.text, size: S, color: col, halo }); }
    }
    return ops.concat(o.labels === false ? late.filter((q, i) => p.bar.on && o.bar !== false && i === late.length - 1 && q.text === barGeometry(p, k).text && barGeometry(p, k).fits) : late);
  }
  const MAX_SIDE = 12000, MAX_AREA = 50e6;
  function exportSize(p, scale) { const v = visible(p), W = Math.round(v.w), H = Math.round(v.h), k = Math.min(1, MAX_SIDE / (W * scale), MAX_SIDE / (H * scale), Math.sqrt(MAX_AREA / (W * H * scale * scale))); return { w: Math.floor(W * scale * k + 1e-6), h: Math.floor(H * scale * k + 1e-6), capped: k < 1 }; }

  /* ---------- results as a table ---------- */
  function csv(p) {
    const n = v => v == null ? "" : String(+v.toPrecision(6)), q = t => { t = String(t); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    return ["name,kind,length,width,height,area,perimeter,unit,percent_of_image"].concat(p.shapes.map((s, i) => { if (s.fresh) return null; const v = values(p, s); return [q(s.name || KINDS[s.kind] + " " + (i + 1)), KINDS[s.kind].toLowerCase(), n(v.length), n(v.width), n(v.height), n(v.area), n(v.perimeter), p.scale.unit, v.share == null ? "" : n(v.share * 100)].join(","); }).filter(Boolean)).join("\r\n") + "\r\n";
  }

  /* ---------- reading a saved project ---------- */
  function clean(raw) {
    if (!raw || typeof raw !== "object" || !raw.scale || !Array.isArray(raw.shapes)) return null;
    const N = (v, d, lo, hi) => clamp(typeof v === "number" && isFinite(v) ? v : d, lo == null ? -1e6 : lo, hi == null ? 1e6 : hi), S = (v, d, n) => typeof v === "string" ? v.slice(0, n || 80) : d, O = (v, l) => l.includes(v) ? v : l[0], P = v => typeof v === "number" && v > 0 && isFinite(v) ? v : null, U = Object.keys(UNITS), A = v => Array.isArray(v) ? v : [];
    const p = newProject(S(raw.name, "Measurement")), s = raw.scale, l = s.line || {}, b = raw.bar || {}, o = raw.out || {}, rgb = v => [0, 1, 2].map(i => Math.round(N(A(v)[i], 0, 0, 255))), R = r => r && typeof r === "object" ? { x: N(r.x, 0, 0), y: N(r.y, 0, 0), w: N(r.w, 1, 1), h: N(r.h, 1, 1) } : null;
    p.id = S(raw.id, p.id, 60); p.created = N(raw.created, p.created, 0, 1e14); p.edited = N(raw.edited, p.edited, 0, 1e14); p.folder = S(raw.folder, null, 60); p.trashed = P(raw.trashed); p.tool = O(raw.tool, ["scale", "measure", "crop", "cut", "edit"]);
    if (raw.image && raw.image.w > 0 && raw.image.h > 0) p.image = { key: S(raw.image.key, "", 60), w: N(raw.image.w, 1, 1), h: N(raw.image.h, 1, 1), name: S(raw.image.name, "") };
    p.scale = { set: !!s.set, mode: O(s.mode, ["draw", "pixel"]), line: { x1: N(l.x1, 0), y1: N(l.y1, 0), x2: N(l.x2, 1), y2: N(l.y2, 0) }, length: P(s.length), unit: O(s.unit, ["cm"].concat(U)), upp: P(s.upp), src: O(s.src, ["draw", "pixel"]) }; if (!p.scale.upp) p.scale.set = false;
    p.shapes = raw.shapes.slice(0, 500).filter(q => q && KINDS[q.kind]).map(q => { const n = newShape(q.kind); n.name = S(q.name, "", 40); if (q.fresh) n.fresh = true; if (q.kind === "free") n.pts = A(q.pts).filter(Array.isArray).slice(0, 2000).map(t => [N(t[0], 0), N(t[1], 0)]); else if (q.kind === "colour") Object.assign(n, { x: N(q.x, 0), y: N(q.y, 0), rgb: rgb(q.rgb), tol: N(q.tol, 20, 0, 100), joined: !!q.joined, n: N(q.n, 0, 0, 1e9), total: N(q.total, 0, 0, 1e9) }); else (q.kind === "line" ? ["x1", "y1", "x2", "y2"] : ["x", "y", "w", "h"]).forEach(k => { n[k] = N(q[k], 0); }); return n; }).filter(q => q.kind !== "free" || q.pts.length > 2);
    p.side = O(raw.side, ["tl", "br"]); p.show = raw.show !== false; p.names = !!raw.names; p.auto = !!raw.auto; p.color = /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color : GREY; p.crop = R(raw.crop);
    p.cuts = A(raw.cuts).slice(0, 60).filter(Boolean).map(c => ({ x: N(c.x, 0), y: N(c.y, 0), rgb: rgb(c.rgb), tol: N(c.tol, 20, 0, 100), joined: c.joined !== false, feather: N(c.feather, 0, 0, 10), within: R(c.within) }));
    p.bar = { on: b.on !== false, length: P(b.length) || 1, unit: O(b.unit, ["cm"].concat(U)), corner: O(b.corner, ["br", "bl", "tr", "tl"]) }; p.out = { scale: O(o.scale, [1, 2]), labels: o.labels !== false, bar: o.bar !== false, white: !!o.white };
    return p;
  }

  /* ---------- history ---------- */
  const KEEP = ["image", "scale", "shapes", "side", "show", "names", "auto", "color", "crop", "cuts", "bar"];
  function history(p, limit) {
    const strip = q => JSON.stringify(KEEP.reduce((o, k) => { o[k] = q[k]; return o; }, {})); let past = [], now = strip(p), next = [];
    return { commit(q) { const s = strip(q); if (s === now) return false; past.push(now); if (past.length > (limit || 80)) past.shift(); now = s; next = []; return true; }, amend(q) { now = strip(q); },
      undo(q) { if (!past.length) return false; next.push(now); now = past.pop(); Object.assign(q, JSON.parse(now)); return true; }, redo(q) { if (!next.length) return false; past.push(now); now = next.pop(); Object.assign(q, JSON.parse(now)); return true; },
      get canUndo() { return past.length > 0; }, get canRedo() { return next.length > 0; } };
  }

  /* ---------- self-test ---------- */
  function selfTest() {
    const out = [], t = (name, f) => { let pass = false; try { pass = !!f(); } catch (e) { name += " (" + e.message + ")"; } out.push({ name, pass }); }, near = (a, b, e) => Math.abs(a - b) <= (e == null ? 1e-9 : e) * Math.max(1, Math.abs(b));
    const P = (w, h, upp) => { const p = placePhoto(newProject("t"), { key: "k", w: w || 1000, h: h || 800 }); if (upp) { setPixelSize(p, upp); p.scale.set = true; } return p; }, W = (s, z) => s.length * z * 0.55, ngon = (n, r) => Array.from({ length: n }, (_, i) => [500 + r * Math.cos(i / n * 2 * Math.PI), 400 + r * Math.sin(i / n * 2 * Math.PI)]);
    t("a known line sets the scale", () => { const p = P(); moveRef(p, { x1: 100, y1: 100, x2: 400, y2: 500 }); setLength(p, 25); return near(p.scale.upp, 0.05) && near(calibrate(3, 300), 0.01) && calibrate(3, 0) === null && calibrate(0, 100) === null; });
    t("typed pixel size and drawn length fill each other", () => { const p = P(); moveRef(p, { x1: 0, y1: 0, x2: 200, y2: 0 }); setPixelSize(p, 0.02); const a = p.scale.length; setLength(p, 10); return near(a, 4) && near(p.scale.upp, 0.05); });
    t("unit conversions return to where they started", () => { const u = Object.keys(UNITS); return u.every(a => u.every(b => near(convert(convert(7.3, a, b), b, a), 7.3) && near(convert(convert(7.3, a, b, 2), b, a, 2), 7.3))) && near(convert(1, "in", "cm"), 2.54) && near(convert(1, "m", "nm"), 1e9) && near(convert(1, "cm", "mm", 2), 100); });
    t("changing the unit later converts and moves nothing", () => { const p = P(1000, 800, 0.05), l = JSON.stringify(p.scale.line), s = newShape("line", { x1: 0, y1: 0, x2: 200, y2: 0 }); p.shapes = [s]; setUnit(p, "mm"); return near(values(p, s).length, 100) && JSON.stringify(p.scale.line) === l; });
    t("before the scale is set, the unit is only a choice", () => { const p = P(); setLength(p, 3); setUnit(p, "mm"); return p.scale.length === 3 && p.scale.unit === "mm"; });
    t("a 400 x 200 px rectangle at 0.05 cm per pixel is 20 x 10 cm and 200 cm²", () => { const p = P(1000, 800, 0.05), v = values(p, newShape("rect", { x: 10, y: 10, w: 400, h: 200 })); return near(v.width, 20) && near(v.height, 10) && near(v.area, 200) && near(v.perimeter, 60); });
    t("ellipse area is pi / 4 x width x height", () => near(values(P(1000, 800, 0.05), newShape("ellipse", { x: 0, y: 0, w: 400, h: 200 })).area, Math.PI / 4 * 200));
    t("a many-sided polygon approaches a circle", () => { const q = ngon(720, 100); return near(polyArea(q), Math.PI * 1e4, 2e-5) && near(polyPerimeter(q), 200 * Math.PI, 1e-5); });
    t("shoelace area of a concave polygon, either way round", () => { const L = [[0, 0], [40, 0], [40, 10], [10, 10], [10, 30], [0, 30]]; return polyArea(L) === 600 && polyArea(L.slice().reverse()) === 600 && polyPerimeter(L) === 140; });
    t("an outline that crosses itself is noticed", () => crosses([[0, 0], [10, 10], [10, 0], [0, 10]]) && crosses([[0, 0], [5, 5], [10, 10], [10, 0], [5, 5], [0, 10]]) && !crosses([[0, 0], [5, 0], [10, 0], [15, 0], [15, 9], [0, 9]]) && !crosses(ngon(60, 50)));
    t("smoothing hardly changes a drawn circle", () => { const q = smooth(ngon(200, 100), 3); return near(polyArea(q), Math.PI * 1e4, 0.005); });
    const img = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(f(x, y).concat(255), (y * w + x) * 4); return d; }, two = img(200, 150, (x, y) => (x >= 20 && x < 60 && y >= 30 && y < 60) || (x >= 120 && x < 130 && y >= 100 && y < 110) ? [200, 30, 30] : [235, 232, 225]);
    t("colour region counts a known square exactly", () => { const a = select({ lab: toLab(two) }, 200, 150, { rgb: [200, 30, 30], tol: 20 }), b = select({ rgba: two }, 200, 150, { rgb: [200, 30, 30], tol: 20 }); return a.n === 1300 && b.n === 1300 && a.total === 30000; });
    t("connected only keeps the tapped patch", () => select({ rgba: two }, 200, 150, { rgb: [200, 30, 30], tol: 20, joined: true, sx: 30, sy: 40 }).n === 1200);
    t("colour area uses the share of the visible photo", () => { const p = P(2000, 1500, 0.01), s = newShape("colour", { n: 1200, total: 30000 }); return near(values(p, s).area, 0.04 * 2000 * 1500 * 1e-4) && near(values(p, s).share, 0.04); });
    t("a crop limits what is counted", () => { const r = select({ rgba: two }, 200, 150, { rgb: [200, 30, 30], tol: 20, box: { x: 0, y: 0, w: 40, h: 150 } }); return r.n === 600 && r.total === 6000; });
    t("Lab values match the reference for white and red", () => { const w = labOf(255, 255, 255), r = labOf(255, 0, 0); return near(w[0], 100, 1e-3) && Math.abs(w[1]) < 0.02 && Math.abs(r[0] - 53.24) < 0.02 && Math.abs(r[1] - 80.09) < 0.03 && Math.abs(r[2] - 67.2) < 0.03; });
    t("feather softens the edge and keeps the middle", () => { const m = new Uint8Array(400); for (let y = 0; y < 20; y++) for (let x = 0; x < 10; x++) m[y * 20 + x] = 1; const a = feather(m, 20, 20, 0), b = feather(m, 20, 20, 4); return a[205] === 255 && a[215] === 0 && b[200] === 255 && b[219] === 0 && b[210] > 30 && b[210] < 225; });
    t("a crop keeps the pixel size and drops only shapes outside", () => { const p = P(1000, 800, 0.05); p.shapes = [newShape("rect", { x: 300, y: 300, w: 100, h: 50 }), newShape("line", { x1: 5, y1: 5, x2: 40, y2: 5 }), newShape("line", { x1: 150, y1: 400, x2: 260, y2: 400 })]; const n = applyCrop(p, { x: 200.4, y: 199.7, w: 500, h: 400 }); return n === 1 && p.scale.upp === 0.05 && p.shapes[0].x === 300 && p.crop.x === 200 && p.crop.w === 500 && near(values(p, p.shapes[0]).width, 5); });
    t("export size is the visible photo times the scale", () => { const p = P(4000, 3000); const a = exportSize(p, 1), b = exportSize(p, 2); p.crop = { x: 0, y: 0, w: 771, h: 960 }; const c = exportSize(p, 2); return a.w === 4000 && a.h === 3000 && b.w === 8000 && b.h === 6000 && c.w === 1542 && c.h === 1920 && !b.capped && exportSize(P(8000, 6000), 2).capped; });
    t("scale bar length follows the scale", () => { const p = P(1000, 800, 0.05); p.bar = { on: true, length: 30, unit: "mm", corner: "bl" }; const b = barGeometry(p, 1); p.bar.length = 9000; return near(b.length, 60) && near(b.x2 - b.x1, 60) && b.fits && b.x1 === 14 && !barGeometry(p, 1).fits; });
    t("label side moves every label", () => { const p = P(1000, 800, 0.05); p.bar.on = false; p.shapes = [newShape("rect", { x: 300, y: 300, w: 300, h: 200 }), newShape("line", { x1: 300, y1: 600, x2: 500, y2: 600 })]; const g = () => scene(p, 1, W).filter(o => o.t === "text"), a = g(); p.side = "br"; const b = g(); return a[0].y < 300 && a[1].x < 300 && a[3].y < 600 && b[0].y > 500 && b[1].x > 600 && b[3].y > 600 && a[2].y === b[2].y; });
    t("labels stay inside the picture", () => { const p = P(1000, 800, 0.05); p.shapes = [newShape("rect", { x: 0, y: 0, w: 900, h: 700 })]; return scene(p, 2, W).filter(o => o.t === "text").every(o => o.x - W(o.text, o.size) / 2 >= 0 && o.y - o.size / 2 >= 0); });
    t("numbers show three figures without trailing zeros", () => fmt(10.62) === "10.6" && fmt(69.04) === "69" && fmt(0.8304) === "0.83" && fmt(558.7) === "559" && fmt(0.0000123) === "1.23 × 10⁻⁵" && fmt(9999999) === "1 × 10⁷" && fmt(1234) === "1230" && reading(200, "cm", 2).text === "200 cm²");
    t("auto units: 0.0003 m reads 0.3 mm, 10.6 cm is left alone", () => reading(0.0003, "m", 1, true).text === "0.3 mm" && reading(10.6, "cm", 1, true).text === "10.6 cm" && reading(1500, "mm", 1, true).text === "1.5 m" && reading(0.0003, "m", 1, false).unit === "m");
    t("number pad, exponent key included", () => { const type = (...k) => k.reduce(padKey, { m: "", e: null, fresh: true }); const a = type("3", "exp", "neg", "6"); return near(padValue(a), 3e-6) && padText(a) === "3 × 10⁻⁶" && padValue(type("0", ".", "5")) === 0.5 && padValue(type("1", ".", ".", "2")) === 1.2 && padValue(type()) === null && padValue(type("4", "2", "back")) === 4 && padKey(padFrom(12), "7").m === "7" && near(padValue(padFrom(3.2e-9)), 3.2e-9); });
    t("steps are round and reversible", () => step(3, 1) === 4 && step(3, -1) === 2 && step(1, -1) === 0.9 && step(0.9, 1) === 1 && step(25, 1) === 26 && step(10, -1) === 9 && step(null, 1) === 1 && step(0.5, 1) === 0.6);
    t("a short or tiny reference is flagged", () => { const p = P(1000, 800); moveRef(p, { x1: 0, y1: 0, x2: 60, y2: 0 }); const a = refWarnings(p)[0]; moveRef(p, { x1: 0, y1: 0, x2: 12, y2: 0 }); const b = refWarnings(p)[0]; moveRef(p, { x1: 0, y1: 0, x2: 300, y2: 0 }); return a === "short" && b === "close" && !refWarnings(p).length; });
    t("uncertainty is about one pixel at each end, plus the reference", () => { const p = P(); moveRef(p, { x1: 0, y1: 0, x2: 109, y2: 0 }); setLength(p, 3); const s = newShape("line", { x1: 0, y1: 0, x2: 400, y2: 0 }), u = uncertainty(p, s); return near(u.ends, Math.SQRT2 * 3 / 109) && u.scale > u.ends && u.total > u.scale; });
    t("the table has one line per shape and guards formulas", () => { const p = P(1000, 800, 0.05); p.shapes = [newShape("rect", { x: 0, y: 0, w: 400, h: 200, name: "=A1,x" }), newShape("line", { x1: 0, y1: 0, x2: 100, y2: 0 })]; const c = csv(p).split("\r\n"); return c.length === 4 && c[1] === '"\'=A1,x",rectangle,,20,10,200,60,cm,' && c[2] === "Line 2,line,5,,,,,cm,"; });
    t("a shape nobody placed stays out of the table and the picture", () => { const p = P(1000, 800, 0.05); p.bar.on = false; p.shapes = [defaultShape("line", { x: 0, y: 0, w: 900, h: 700 }), newShape("line", { x1: 0, y1: 0, x2: 100, y2: 0 })]; return csv(p).split("\r\n").length === 3 && scene(p, 1, W, { placed: true }).filter(o => o.t === "text").length === 1 && scene(p, 1, W).filter(o => o.t === "text").length === 2; });
    t("undo and redo", () => { const p = P(1000, 800, 0.05), h = history(p); p.shapes.push(newShape("rect", { x: 1, y: 1, w: 5, h: 5 })); h.commit(p); p.crop = { x: 0, y: 0, w: 9, h: 9 }; h.commit(p); const same = h.commit(p); h.undo(p); const a = p.crop === null && p.shapes.length === 1; h.undo(p); const b = !p.shapes.length; h.redo(p); h.redo(p); return !same && a && b && p.crop.w === 9 && !h.canRedo && h.canUndo; });
    t("a damaged project cannot get in", () => { const p = P(1000, 800, 0.05); p.shapes = [newShape("free", { pts: [[0, 0], [5, 0], [5, 5]] })]; const c = clean(copy(p)); const bad = clean({ scale: { unit: "<b>", upp: -1, set: true }, shapes: [{ kind: "x" }, { kind: "rect", x: "1" }], color: "red" }); return clean(null) === null && clean({}) === null && c.shapes[0].pts.length === 3 && bad.scale.unit === "cm" && !bad.scale.set && bad.shapes.length === 1 && bad.color === GREY; });
    return out;
  }

  global.MeasureEngine = { UNITS, KINDS, GREY, TEXT, clamp, copy, uid, sup, convert, fmt, autoUnit, reading, step, padKey, padValue, padText, padFrom, dist, polyArea, polyPerimeter, centroid, crosses, smooth, insidePoly, newProject, placePhoto, visible, calibrate, setLength, setPixelSize, setUnit, moveRef, refWarnings, uncertainty,
    newShape, defaultShape, bounds, values, texts, rowText, moveShape, lineHandles, handles, cornerRect, hit, resizeRect, rectHandles, applyCrop, labOf, toLab, select, feather, opposite, exportUnit, barGeometry, scene, exportSize, csv, clean, history, selfTest };
})(typeof window !== "undefined" ? window : globalThis);

/* Fallbacks for the hooks the app provides (window.BenchHost), so this file also runs alone.
   Anything the app defines wins. Delete this block when the app supplies every hook. */
(function () {
  "use strict";
  const D = window.MeasureHostDefaults = {};

  D.haptic = ms => { // browsers refuse to vibrate before the first tap
    const u = navigator.userActivation;
    if (navigator.vibrate && u && u.hasBeenActive) navigator.vibrate(ms || 8);
  };

  let toastTimer;
  D.toast = (msg, root) => { // the tool passes its own root, so this also works inside a shadow root
    if (!root) return;
    let t = root.querySelector(".pm-toast");
    if (!t) { t = document.createElement("div"); t.className = "pm-toast"; t.setAttribute("role", "status"); root.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  };

  D.pickImage = source => new Promise(done => {
    const i = document.createElement("input");
    i.type = "file"; i.accept = "image/*"; if (source === "camera") i.setAttribute("capture", "environment");
    i.style.cssText = "position:fixed;left:-99px;width:1px;height:1px;opacity:0";
    const end = f => { i.remove(); done(f || null); };
    i.onchange = () => end(i.files[0]); i.addEventListener("cancel", () => end(null));
    document.body.appendChild(i); i.click();
  });

  D.share = async (blob, filename) => {
    const a = document.createElement("a"), u = URL.createObjectURL(blob);
    a.href = u; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    return "downloaded";
  };

  // IndexedDB key-value store. list(prefix) returns the matching keys.
  D.store = (() => {
    let db; const memory = new Map(); D.storeIsMemory = false;
    const open = () => db || (db = new Promise(ok => {
      const fail = () => { D.storeIsMemory = true; ok(null); };
      try {
        const r = indexedDB.open("benchside-measure", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("kv");
        r.onsuccess = () => ok(r.result); r.onerror = fail; r.onblocked = fail;
      } catch (e) { fail(); }
    }));
    const run = async (mode, f, plain) => {
      const d = await open();
      if (!d) return plain();
      return new Promise((ok, no) => { const t = d.transaction("kv", mode), q = f(t.objectStore("kv")); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error("storage")); });
    };
    return {
      get: k => run("readonly", s => s.get(k), () => memory.get(k)),
      set: (k, v) => run("readwrite", s => s.put(v, k), () => { memory.set(k, v); }).then(() => undefined),
      del: k => run("readwrite", s => s.delete(k), () => { memory.delete(k); }).then(() => undefined),
      list: p => run("readonly", s => s.getAllKeys(IDBKeyRange.bound(p, p + "\uffff")), () => Array.from(memory.keys()).filter(k => k.startsWith(p)))
    };
  })();

  D.quickAccess = () => false; // only the app has a bar to put the tool in
})();

/* The interface. MeasureTool.mount(root) builds the tool inside any element, including one in a shadow root.
   It returns { back(), flush(), project(), toScreen(x, y), unmount() }. back() is for the phone's back button:
   it returns false when there is nothing left to close. */
(function () {
  "use strict";
  const E = window.MeasureEngine, D = window.MeasureHostDefaults || {};
  const FONT = 'Figtree, system-ui, -apple-system, "Segoe UI", sans-serif', WORK = 2560, PICK = 1024, PANEL = 398, PINK = [230, 0, 140];
  const K = { p: "measure/project/", b: "measure/blob/", t: "measure/thumb/", f: "measure/prefs", d: "measure/folders" };
  const TOOLS = [["scale", "Scale", "ruler"], ["measure", "Measure", "measure"], ["crop", "Crop", "crop"], ["cut", "Background", "cut"]];
  const KIND = [["line", "Line"], ["rect", "Rectangle"], ["ellipse", "Ellipse"], ["free", "Freehand"], ["colour", "Colour region"]];
  const COLOURS = [["#6E6E6E", "Grey"], ["#FFFFFF", "White"], ["#111111", "Black"]], UNIT = ["m", "cm", "mm", "µm", "nm", "in"];
  const I = {
    guide: "M4 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-7a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h7z", swaptool: "M7 4L3 8l4 4M3 8h13M17 12l4 4-4 4M21 16H8", newfolder: "M3 6h6l2 2h10v11H3zM12 11v5M9.5 13.5h5", moveto: "M3 6h6l2 2h10v11H3zM10 13.500h6M13.500 11l2.500 2.500-2.500 2.500", select: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12l3 3 5-6", house: "M3.500 11L12 4l8.500 7M5.500 9.500V20h13V9.500", dots: "M5 12v.01M12 12v.01M19 12v.01",
    back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6", more: "M12 5v.01M12 12v.01M12 19v.01", help: "M9 9.3a3 3 0 1 1 4.4 2.6c-1 .6-1.4 1.1-1.4 2.1M12 17.6v.01", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6L6 18", check: "M5 13l4 4L19 7",
    folder: "M3 7a2 2 0 0 1 2-2h4l2.500 2.500H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", restore: "M4 12a8 8 0 1 1 2.500 5.800M4 6v6h6", pencil: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3", trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5", copy: "M8 8h12v12H8zM4 16V4h12", sort: "M7 4v16M7 20l-3-3M7 20l3-3M13 6h8M13 12h6M13 18h4", star: "M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z",
    ruler: "M3 15L15 3l6 6L9 21zM7 11l2 2M10 8l3 3M13 5l2 2", measure: "M4 20V4M4 20h16M8 16L18 6M13 6h5v5", crop: "M6 2v16h16M2 6h16v16", cut: "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18M15.500 5v.01M19 8v.01M17 12v.01M20 15v.01M15.500 19v.01", undo: "M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10h-2", redo: "M15 6l5 5-5 5M20 11H10a5 5 0 0 0 0 10h2",
    photo: "M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15 9v.01", camera: "M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7", grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", list: "M4 6h16M4 12h16M4 18h16", share: "M12 15V4M8 8l4-4 4 4M5 13v7h14v-7", save: "M12 4v10M8 10l4 4 4-4M5 14v5h14v-5", warn: "M12 3l10 18H2zM12 10v5M12 18v.01", info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8v.01",
    line: "M5 19L19 5M3 17l4 4M17 3l4 4", rect: "M4 6h16v12H4z", ellipse: "M12 5a8.500 7 0 1 0 0 14 8.500 7 0 0 0 0-14", free: "M6 18c-4-4-2-11 3-12s4 3 8 2 6 4 3 8-8 1-9 4-3 0-5-2z", colour: "M14 6l4 4M12 8l4 4M13 9l-8 8v2h2l8-8M15.500 4.500a2.100 2.100 0 0 1 4 4L17 11l-4-4z", move: "M12 3v18M3 12h18M9.500 5.500L12 3l2.500 2.500M9.500 18.500L12 21l2.500-2.500M5.500 9.500L3 12l2.500 2.500M18.500 9.500L21 12l-2.500 2.500", erase: "M8 6h13v12H8l-5-6zM12 10l4 4M16 10l-4 4", tick: "M12 9v3M12 12v3"
  };
const svg = (d, s, w) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const ic = (n, s) => { const t = document.createElement("template"); t.innerHTML = n === "bracket" ? "" : svg(I[n], s || 22, n === "more" || n === "dots" ? 4 : 2); return t.content.firstChild || document.createTextNode("{ }"); };
  function el(tag, at, ...kids) {
    const n = document.createElement(tag);
    for (const k in at || {}) {
      const v = at[k];
      if (v == null || v === false) continue;
      if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else if (k === "value") n.value = v; else if (k === "style") n.style.cssText = v; else n.setAttribute(k, v === true ? "" : v);
    }
    kids.flat(3).forEach(k => { if (k != null && k !== false) n.append(k); });
    return n;
  }
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const free = c => { if (c) c.width = c.height = 0; };
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Text widths, in the same font the picture is painted with.
  const mctx = canvas(1, 1).getContext("2d"), widths = new Map(), fontOf = size => "700 " + size + "px " + FONT;
  function measure(text, size) { let w = widths.get(text); if (w == null) { mctx.font = fontOf(100); w = mctx.measureText(text).width / 100; if (widths.size > 3000) widths.clear(); widths.set(text, w); } return w * size; }
  // Paints MeasureEngine.scene() operations. The screen and the PNG both come through here.
  function paint(c, ops) {
    ops.forEach(o => {
      c.save(); c.lineJoin = "round";
      if (o.t === "text") { c.font = fontOf(o.size); c.textAlign = "center"; c.textBaseline = "middle"; c.strokeStyle = o.halo; c.lineWidth = o.size * 0.3; c.strokeText(o.text, o.x, o.y); c.fillStyle = o.color; c.fillText(o.text, o.x, o.y); }
      else {
        c.beginPath(); o.d.forEach(q => { if (q[0] === "M") c.moveTo(q[1], q[2]); else if (q[0] === "L") c.lineTo(q[1], q[2]); else if (q[0] === "E") c.ellipse(q[1], q[2], q[3], q[4], 0, 0, 7); else c.closePath(); });
        if (o.fill) { c.globalAlpha = o.alpha; c.fillStyle = o.fill; c.fill(); }
        c.lineCap = "round"; c.globalAlpha = 0.6; c.strokeStyle = o.halo; c.lineWidth = o.w * 2.1; c.stroke(); c.globalAlpha = 1; c.strokeStyle = o.stroke; c.lineWidth = o.w; c.stroke();
      }
      c.restore();
    });
  }
  const toBlob = (c, type, q) => new Promise(ok => c.toBlob(ok, type || "image/png", q));
  const decode = blob => createImageBitmap(blob, { imageOrientation: "from-image" });
  const fileName = s => (s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").trim().slice(0, 60) || "measurement");
  const ago = t => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const whole = v => v.toLocaleString("en-US");

  function mount(root) {
    if (root.measureTool) return root.measureTool;
    let p = null, hist = null, img = null, screen = "home", dead = false;
    let kind = "line", active = null, armed = false, editing = false, naming = null, crop = null, cut = null, grab = null, tol = 20;
    let sheetH = null, typing = false, tallest = 0, busy = false, wide = false, pad = null;
    const view = { k: 1, x: 0, y: 0, auto: true }, layers = [];
    let prefs = { sort: "edited", view: "grid", quick: false };

    /* ---------- hooks ---------- */
    const host = k => { const h = window.BenchHost; return h && h[k] != null ? (typeof h[k] === "function" ? h[k].bind(h) : h[k]) : D[k]; };
    const buzz = ms => { try { host("haptic")(ms || 8); } catch (e) { /* no motor */ } };
    const toast = m => { const h = window.BenchHost; if (h && h.toast) h.toast(m); else D.toast(m, root); };
    const store = () => host("store");
    const keys = async prefix => (await store().list(prefix) || []).map(k => typeof k === "string" ? k : k && k.key).filter(k => k && k.startsWith(prefix));
    const shape = id => p.shapes.find(s => s.id === id), act1 = () => active && shape(active) || null, ready = () => p.scale.set && !editing;

    root.addEventListener("pointerdown", () => { const t = root.querySelector(".pm-toast"); if (t) t.hidden = true; }, true); // a message never stays in the way of the next touch
    root.tabIndex = -1; root.replaceChildren();
    const app = el("div", { class: "pm-app" }); root.append(app);

/* ---------- menus, dialogs and sheets ---------- */
    function layer(node, o) {
      o = o || {};
      const note = root.querySelector(".pm-toast"); if (note) note.hidden = true;
      const was = root.getRootNode().activeElement, back = el("div", { class: "pm-layer" + (o.clear ? " clear" : "") }, node);
      const close = v => { const i = layers.indexOf(me); if (i < 0) return; layers.splice(i, 1); back.remove(); tell(layers.length ? "sheet" : screen); if (was && was.isConnected && was.focus && !was.matches("input,canvas")) was.focus({ preventScroll: true }); if (o.done) o.done(v); };
      const me = { close };
      back.addEventListener("pointerdown", e => { if (e.target === back) { e.preventDefault(); e.stopPropagation(); setTimeout(() => close(null), 0); } });
      back.addEventListener("keydown", e => {
        if (e.key !== "Tab") return;
        const f = Array.from(back.querySelectorAll("button:not(:disabled),input,select")).filter(q => q.offsetParent), a = root.getRootNode().activeElement;
        if (f.length && (e.shiftKey ? a === f[0] : a === f[f.length - 1])) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
      });
      layers.push(me); root.append(back); tell("sheet");
      return close;
    }
    function menu(anchor, make, pad) {
      const box = el("div", { class: "pm-menu" + (pad ? " pad" : ""), role: pad ? "group" : "menu" }), close = layer(box, { clear: true });
      box.append(...make(close).filter(Boolean));
      const r = root.getBoundingClientRect(), a = anchor.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
      box.style.left = E.clamp(a.right - r.left - w, 10, Math.max(10, r.width - w - 10)) + "px";
      const below = a.bottom - r.top + 6, H = box.parentNode.clientHeight;
      box.style.top = (below + h <= H - 10 ? below : Math.max(10, Math.min(a.top - r.top - h - 6, H - h - 10))) + "px";
      const f = box.querySelector("button"); if (f && !pad) f.focus({ preventScroll: true });
      return close;
    }
    const mi = (close, icon, text, fn, red) => el("button", { class: red ? "pm-red" : "", role: "menuitem", onclick: () => { close(); fn(); } }, ic(icon, 21), text);
    function ask(o) {
      return new Promise(done => {
        const inp = o.input == null ? null : el("input", { class: "pm-in", value: o.input, maxlength: 60, "aria-label": o.title, enterkeyhint: "done", autocomplete: "off" });
        const yes = () => { if (inp && !inp.value.trim()) return inp.focus(); close(inp ? inp.value.trim() : true); };
        const box = el("div", { class: "pm-dlg", role: "dialog", "aria-modal": "true", "aria-label": o.title }, el("h2", null, o.title), o.text && el("p", null, o.text), inp,
          el("div", { class: "end" }, o.only ? null : el("button", { class: "pm-btn", onclick: () => close(null) }, "Cancel"), el("button", { class: "pm-btn " + (o.danger ? "danger" : "main"), onclick: yes }, o.ok || "OK")));
        const close = layer(box, { done });
        if (inp) { inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); yes(); } }; inp.focus(); inp.select(); } else box.querySelector(".end").lastChild.focus();
      });
    }
    function sheet(title, make, done) {
      const scroll = el("div", { class: "scroll" }), top = el("div"), box = el("div", { class: "pm-up", role: "dialog", "aria-modal": "true", "aria-label": title },
        el("header", null, el("h2", null, title), el("button", { class: "pm-ib soft", "aria-label": "Close", onclick: () => close(null) }, ic("x"))), top, scroll);
      const close = layer(box, { done });
      make(scroll, close, top);
      return close;
    }
    /* ---------- tool guide: the same card and questions as every other BenchSide tool ---------- */
    const LEAD = "Set the scale once from something you know the length of, then measure anything lying flat beside it.", GUIDE = [["What is this tool for?", "Measuring things in a photo: lengths, areas and colour regions, in real units, with a scale bar for the figure. Seedlings, colonies, wounds, gels and micrographs all work."], ["How do I take a good photo?", "Lay a ruler, or anything whose size you know, flat beside the object. Hold the phone straight above it, not at an angle, and fill the frame."], ["How do I set the scale?", "Drag the two ends of the line onto marks a known distance apart, then type that distance. Use the longest stretch you can. For microscope images, type the pixel size instead."], ["What can I measure?", "A line, a rectangle, an ellipse, an outline you draw with a finger, or every pixel of one colour. Drag the round handles to fit a shape, and drag its middle to move it."], ["What does “not placed yet” mean?", "The shape is still where it first appeared. It is left out of the saved picture and the copied table until you move it, so a made-up number cannot slip into your results."], ["How exact is it?", "Tap How exact is this? under a line. It counts about one pixel at each end, plus the same for the reference line. Tilt and lens distortion are not corrected, so things at another height than the ruler read wrong."], ["What does colour region do?", "It selects every pixel close to the colour you tap. Tolerance sets how close, and Connected only keeps the patch you tapped. Even lighting matters more than anything else here."], ["How do I get my numbers out?", "Copy results puts a table on the clipboard, with six figures, for a spreadsheet. Export image saves the picture with the measurements and scale bar."]];
    function guide() {
      const h = window.BenchHost; if (h && h.guide) return h.guide("photo-measure", LEAD, GUIDE);
      sheet("Photo Measure guide", s => {
        const rows = GUIDE.map((g, i) => { const a = el("p", { hidden: i > 0 }, g[1]), b = el("button", { "aria-expanded": String(i === 0), onclick: () => { const on = a.hidden; rows.forEach(r => { r.a.hidden = true; r.b.setAttribute("aria-expanded", "false"); }); a.hidden = !on; b.setAttribute("aria-expanded", String(on)); buzz(5); } }, el("span", null, g[0]), ic("down", 18)); return { a, b, n: el("div", { class: "pm-qa" }, b, a) }; });
        s.append(el("div", { class: "pm-lead" }, LEAD), ...rows.map(r => r.n));
      });
    }

    /* ---------- header ---------- */
    const tell = s => { const h = window.BenchHost; if (h && h.screen) h.screen(s); }; // lets the app hide its bottom bar while a project is open
    function header(title, onback, onmenu, icon, onname) {
      const h = window.BenchHost, can = onback || (h && h.close && (() => host("close")())), t = el("span", null, title);
      return el("header", { class: "pm-head" }, can ? el("button", { class: "pm-ib", "aria-label": "Back", onclick: can }, ic("back")) : el("span", { style: "width:44px" }),
        el("h1", { class: onname ? "item" : "" }, icon, onname ? el("button", { class: "name", "aria-label": "Rename project", onclick: onname }, t, ic("pencil", 16)) : t),
        h && h.switchTool ? el("button", { class: "pm-ib", "aria-label": "Switch tool", title: "Switch tool", onclick: e => { buzz(); host("switchTool")(e.currentTarget); } }, ic("swaptool", 24)) : null,
        onmenu ? el("button", { class: "pm-ib", "aria-label": "More options", "aria-haspopup": "menu", onclick: e => onmenu(e.currentTarget) }, ic("more")) : el("span", { style: "width:44px" }));
    }

    const HOME = { title: "Photo Measure", tint: "var(--g14)", mark: () => { const m = el("span", { style: "display:grid;flex:none;color:var(--g14)", "aria-hidden": "true" }); m.innerHTML = window.BSIcons ? BSIcons.svg("measure", 28) : ""; return m; } };
    const SORT = [["edited", "Last edited"], ["created", "Newest first"], ["name", "Name A to Z"]];
    const homeMenu = a => menu(a, c => [
      mi(c, "guide", "Tool guide", guide),
      mi(c, "sort", "Sort: " + (SORT.find(s => s[0] === prefs.sort) || SORT[0])[1], () => menu(a, c2 => SORT.map(s => { const b = mi(c2, "check", s[1], () => { prefs.sort = s[0]; savePrefs(); }); if (prefs.sort !== s[0]) b.firstChild.style.visibility = "hidden"; return b; }))),
      prefs.view === "grid" ? mi(c, "list", "List view", () => { prefs.view = "list"; savePrefs(); }) : mi(c, "grid", "Grid view", () => { prefs.view = "grid"; savePrefs(); }),
      folder ? mi(c, "pencil", "Rename folder", () => folderEdit(folders.find(f => f.id === folder))) : null, folder ? mi(c, "trash", "Delete folder", () => folderDelete(folders.find(f => f.id === folder)), true) : null,
      !folder && window.BenchHost && window.BenchHost.quickAccess ? mi(c, "star", prefs.quick ? "Remove from bottom bar" : "Put in bottom bar", async () => { const on = !prefs.quick; if (await host("quickAccess")("photo-measure", on) === false) return; prefs.quick = on; savePrefs(); }) : null]);

    /* ---------- home: projects, folders and trash ---------- */
    let folder = null, picked = null, folders = [], turn = 0, warned = false; // folder: the one that is open, or null. picked: ids while selecting.
    const FCOL = [["Rose", "#F2C7D8"], ["Sky", "#BFDCF0"], ["Butter", "#F3E3A6"], ["Mint", "#BFE3CB"], ["Peach", "#F6D3BE"], ["Stone", "#D9DEDC"]];
    const day = t => new Date(t).setHours(0, 0, 0, 0), gone = t => { const d = Math.round((day(Date.now()) - day(t)) / 864e5); return "Deleted " + (d <= 0 ? "today" : d === 1 ? "yesterday" : d < 30 ? d + " days ago" : ago(t)); };
    const some = (n, one, many) => n + " " + (n === 1 ? one : many);
    // After a long press, lifting the finger must not press whatever the menu put under it.
    const eatClick = () => { const eat = c => { c.stopPropagation(); c.preventDefault(); }; root.addEventListener("click", eat, { capture: true, once: true }); root.addEventListener("pointerdown", () => root.removeEventListener("click", eat, true), { capture: true, once: true }); };
    async function everything() { const l = []; for (const k of await keys(K.p)) { const q = E.clean(await store().get(k)); if (q) l.push(q); } return l; }
    const folderArt = c => { const t = document.createElement("template"); t.innerHTML = `<svg width="96" height="74" viewBox="0 0 96 74" aria-hidden="true"><path d="M4 10a6 6 0 0 1 6-6h22l8 8h46a6 6 0 0 1 6 6v46a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z" stroke="var(--edge)" stroke-width="2"/><path d="M4 22h88" stroke="#16201C" stroke-width="2" opacity=".35"/></svg>`; const s = t.content.firstChild; s.firstElementChild.setAttribute("fill", c); return s; };
    async function home() {
      screen = "home"; tell("home"); root.style.setProperty("--step", HOME.tint); root.style.setProperty("--tb", "100px"); const me = ++turn; let all = [];
      try { prefs = Object.assign(prefs, await store().get(K.f)); folders = await store().get(K.d) || []; all = await everything(); } catch (e) { toast("Your saved projects could not be read."); }
      if (screen !== "home" || dead || me !== turn) return;
      if (folder && !folders.some(f => f.id === folder)) folder = null;
      const known = id => folders.some(f => f.id === id), live = all.filter(q => !q.trashed), bin = all.filter(q => q.trashed), list = live.filter(q => folder ? q.folder === folder : !known(q.folder)), old = app.querySelector(".pm-home"), y = old ? old.scrollTop : 0;
      list.sort((a, b) => prefs.sort === "name" ? a.name.localeCompare(b.name, undefined, { numeric: true }) : b[prefs.sort] - a[prefs.sort]);
      if (picked) { picked = new Set(Array.from(picked).filter(id => list.some(q => q.id === id))); if (!list.length) picked = null; }
      const box = el("div", { class: "pm-col" + (old ? " still" : "") }); if (old) box.style.animation = "none";
      if (picked) box.append(el("div", { class: "pm-picked" }));
      else box.append(el("div", { class: "pm-new" }, el("button", { class: "pm-btn main", onclick: camera }, ic("plus", 20), "New measurement"),
        folder ? null : el("button", { class: "pm-ib", "aria-label": "New folder", title: "New folder", onclick: () => folderEdit() }, ic("newfolder")),
        bin.length ? el("button", { class: "pm-ib pm-bin", "aria-label": "Trash, " + some(bin.length, "project", "projects"), title: "Trash", onclick: trashSheet }, ic("trash"), el("i", null, bin.length > 99 ? "99+" : bin.length)) : null));
      if (folder && !picked) box.append(el("div", { class: "pm-crumb" }, el("button", { onclick: () => { folder = null; home(); } }, ic("house", 18), "Home"), el("i", null, "›"), el("span", null, folders.find(f => f.id === folder).name)));
      if (!folder && !picked && folders.length) box.append(el("div", { class: "pm-folders" }, folders.map(f => { const n = live.filter(q => q.folder === f.id).length; return el("button", { "aria-label": "Folder " + f.name + ", " + some(n, "project", "projects"), onclick: () => { folder = f.id; buzz(); home(); } }, folderArt(f.color || FCOL[0][1]), el("b", null, f.name), el("span", null, some(n, "project", "projects"))); })));
      if (!live.length && !folder) box.append(el("div", { class: "pm-empty" }, art(), el("h2", null, "No measurements yet"), el("p", null, "Photograph something beside a ruler, set the scale, and measure lengths, areas and colours.")), el("button", { class: "pm-eg", onclick: example }, el("i", null, "Recommended"), ic("plus", 18), "Example measurement"));
      else if (!list.length && folder) box.append(el("p", { class: "pm-hint", style: "text-align:center;padding:36px 20px;font-size:16px" }, "This folder is empty. Open a project’s menu and choose Move to."));
      else {
        const grid = el("div", { class: "pm-grid" + (prefs.view === "list" ? " list" : "") });
        list.forEach((q, i) => {
          const pic = el("img", { class: "pic", alt: "" }), more = a => cardMenu(a, q); thumbInto(pic, q);
          let timer, held = false; const stop = () => clearTimeout(timer);
          const open = el("button", { class: "open", "aria-pressed": picked ? String(picked.has(q.id)) : null, onclick: () => { if (held) { held = false; return; } if (!picked) return openProject(q.id); buzz(5); if (picked.has(q.id)) picked.delete(q.id); else picked.add(q.id); open.setAttribute("aria-pressed", picked.has(q.id)); pickBar(); },
            onpointerdown: e => { held = false; if (picked) return; const x = e.clientX, y = e.clientY; stop(); timer = setTimeout(() => { held = true; buzz(15); more(dots); eatClick(); }, 520); open.onpointermove = m => { if (Math.hypot(m.clientX - x, m.clientY - y) > 8) stop(); }; },
            onpointerup: stop, onpointercancel: stop, onpointerleave: stop, oncontextmenu: e => { e.preventDefault(); if (!held && !picked) { stop(); more(dots); } } }, pic, el("span", { class: "t" }, el("b", null, q.name), el("small", null, SUB(q))), picked ? el("span", { class: "tick" }, ic("check", 16)) : null);
          const dots = el("button", { class: "pm-ib soft", "aria-label": "Options for " + q.name, onclick: e => more(e.currentTarget) }, ic("dots"));
          const card = el("div", { class: "pm-card" }, open, picked ? null : dots); card.style.animation = old ? "none" : ""; card.style.animationDelay = Math.min(i, 8) * 40 + "ms"; grid.append(card);
        });
        box.append(grid);
      }
      const main = el("main", { class: "pm-home" }, box); app.replaceChildren(header(HOME.title, null, homeMenu, HOME.mark()), main); layout(); main.scrollTop = y; pickBar();
      if (D.storeIsMemory && !warned && !(window.BenchHost && window.BenchHost.store)) { warned = true; toast("This browser blocks storage. Projects are lost when you close the page."); }
    }
    const SUB = q => !q.scale.set ? "Scale not set" : some(q.shapes.filter(s => !s.fresh).length, "measurement", "measurements");
    const thumbInto = (pic, q) => store().get(K.t + q.id).then(t => { if (typeof t === "string" && t.startsWith("data:image/")) pic.src = t; else pic.style.visibility = "hidden"; }).catch(() => {});
    const savePrefs = () => { store().set(K.f, prefs).catch(() => {}); home(); };
    const cardMenu = (a, q) => menu(a, c => [
      mi(c, "pencil", "Rename", async () => { const n = await ask({ title: "Rename project", input: q.name, ok: "Save" }); if (n) { q.name = n; q.edited = Date.now(); await put(q); home(); } }),
      mi(c, "copy", "Duplicate", () => duplicate([q.id])), mi(c, "select", "Select", () => { picked = new Set([q.id]); home(); }), mi(c, "moveto", "Move to…", () => moveSheet([q.id])), mi(c, "trash", "Delete", () => toTrash([q.id]), true)]);
    function pickBar() {
      const bar = app.querySelector(".pm-picked"); if (!bar || !picked) return; const n = picked.size, ids = () => Array.from(picked), done = () => { picked = null; home(); }, b = (text, fn, cls) => el("button", { class: "pm-btn " + (cls || ""), disabled: !n, onclick: fn }, text);
      const stopper = b("Cancel", done); stopper.disabled = false;
      bar.replaceChildren(el("span", { role: "status" }, n ? n + " selected" : "Tap projects to select"), el("div", null, stopper, b("Duplicate", async () => { await duplicate(ids(), true); done(); }), b("Move", () => moveSheet(ids(), () => { picked = null; })), b("Delete", async () => { const l = ids(); picked = null; await toTrash(l); }, "danger")));
    }
    const each = async (ids, f) => { for (const id of ids) { const q = E.clean(await store().get(K.p + id)); if (q) await f(q); } };
    async function duplicate(ids, quiet) { await each(ids, async q => { const t = await store().get(K.t + q.id); q.id = E.uid("d"); q.name = q.name.slice(0, 73) + " (copy)"; q.created = q.edited = Date.now(); await put(q); if (t) await store().set(K.t + q.id, t); }); if (!quiet) home(); }
    async function toTrash(ids) { await each(ids, async q => { q.trashed = Date.now(); await put(q); }); toast(ids.length === 1 ? "Moved to the trash" : ids.length + " projects moved to the trash"); home(); }
    // One sheet makes a folder or changes its name and colour. Resolves with the folder, or null.
    function folderEdit(f, back) {
      return new Promise(done => {
        let col = f && f.color || FCOL[folders.length % FCOL.length][1], made = null;
        sheet(f ? "Rename folder" : "New folder", (s, close) => {
          const inp = el("input", { class: "pm-in", value: f ? f.name : "", maxlength: 40, "aria-label": "Folder name", enterkeyhint: "done", autocomplete: "off" }), cols = el("div", { class: "pm-cols", role: "group", "aria-label": "Folder colour" }, FCOL.map(c => el("button", { "aria-label": c[0], "aria-pressed": String(c[1] === col), style: "background:" + c[1], onclick: e => { col = c[1]; Array.from(cols.children).forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); buzz(5); } })));
          const go = async () => { const n = inp.value.trim(); if (!n) return inp.focus(); if (f) Object.assign(f, { name: n, color: col }); else { made = { id: E.uid("f"), name: n, color: col }; folders.push(made); } await store().set(K.d, folders).catch(() => toast("Could not save. Check the free space on this device.")); close(); done(f || made); if (!back) home(); };
          inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); go(); } };
          s.append(el("label", null, el("span", { class: "pm-cap" }, "Folder name"), inp), el("div", null, el("span", { class: "pm-cap" }, "Colour"), cols), el("button", { class: "pm-btn main wide", style: "min-height:58px;border-radius:18px;font-size:18px", onclick: go }, f ? "Save" : "Create folder")); setTimeout(() => inp.focus(), 60);
        }, () => done(f || made));
      });
    }
    async function folderDelete(f) {
      if (!await ask({ title: "Delete this folder?", text: "The folder goes away. The projects inside move back to Home.", ok: "Delete folder", danger: true })) return;
      folders = folders.filter(q => q.id !== f.id); await store().set(K.d, folders); for (const q of await everything()) if (q.folder === f.id) { q.folder = null; await put(q); } folder = null; home();
    }
    async function moveSheet(ids, after) {
      const now = []; await each(ids, async q => { now.push(folders.some(f => f.id === q.folder) ? q.folder : null); }); const same = now.every(f => f === now[0]) ? now[0] : undefined;
      sheet(ids.length === 1 ? "Move to…" : "Move " + ids.length + " projects to…", (s, close) => {
        const go = async f => { close(); await each(ids, async q => { q.folder = f; await put(q); }); if (after) after(); toast(f ? "Moved to " + folders.find(q => q.id === f).name : "Moved to Home"); home(); };
        const row = (f, on) => el("div", { class: "pm-pick" }, el("button", { "aria-pressed": String(on), onclick: () => go(f.id) }, el("i", { class: "pm-dot", style: "background:" + (f.color || "var(--surface)") }), el("b", null, f.name), on ? ic("check", 18) : null));
        s.append(row({ id: null, name: "Home" }, same === null), ...folders.map(f => row(f, same === f.id)), el("button", { class: "pm-add", onclick: async () => { const f = await folderEdit(null, true); if (f) go(f.id); } }, ic("plus", 20), "New folder"));
      });
    }
    async function trashSheet() {
      let bin = (await everything()).filter(q => q.trashed).sort((a, b) => b.trashed - a.trashed);
      sheet("Trash", s => {
        const fill = () => s.replaceChildren(...(bin.length ? [el("p", { class: "pm-hint" }, "Deleted projects stay here until you empty the trash."),
          el("button", { class: "pm-btn danger wide", onclick: async () => { if (!await ask({ title: "Empty the trash?", text: (bin.length === 1 ? "1 project and its photo" : bin.length + " projects and their photos") + " will be deleted from this device. This cannot be undone.", ok: "Empty trash", danger: true })) return; for (const q of bin) await wipe(q); bin = []; fill(); home(); } }, ic("trash", 18), "Empty trash"),
          ...bin.map(q => { const pic = el("img", { class: "pic", alt: "" }); thumbInto(pic, q); return el("div", { class: "pm-pick" }, pic, el("div", { class: "txt" }, el("b", null, q.name), el("span", null, gone(q.trashed))),
            el("button", { class: "pm-ib back", "aria-label": "Restore " + q.name, title: "Restore", onclick: async () => { q.trashed = null; if (!folders.some(f => f.id === q.folder)) q.folder = null; await put(q); bin = bin.filter(k => k !== q); fill(); home(); } }, ic("restore", 20)),
            el("button", { class: "pm-ib kill", "aria-label": "Delete " + q.name + " forever", title: "Delete forever", onclick: async () => { if (!await ask({ title: "Delete “" + q.name + "” forever?", text: "This deletes the project and its photo from this device. It cannot be undone.", ok: "Delete forever", danger: true })) return; await wipe(q); bin = bin.filter(k => k !== q); fill(); home(); } }, ic("trash", 20))); })]
          : [el("p", { class: "pm-hint", style: "text-align:center;padding:20px 0 10px;font-size:16px" }, "Nothing here. Deleted projects show up in this list.")]));
        fill();
      });
    }
    const put = async q => { try { await store().set(K.p + q.id, E.copy(q)); return true; } catch (e) { toast("Could not save. Check the free space on this device."); return false; } };
    async function wipe(q) {
      await store().del(K.p + q.id); await store().del(K.t + q.id);
      if (q.image) await dropBlobs([q.image.key]);
    }
    async function dropBlobs(list) { // a duplicated project shares its photo, so look before deleting
      const used = new Set();
      for (const k of await keys(K.p)) { const q = await store().get(k); if (q && q.image) used.add(q.image.key); }
      for (const k of list) if (!used.has(k)) await store().del(K.b + k);
    }
    function art() { // a leaf on paper, with a ruler
      const t = document.createElement("template");
      t.innerHTML = `<svg width="150" height="122" viewBox="0 0 150 122" fill="none" stroke="var(--edge)" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="20" y="8" width="110" height="106" rx="10" fill="var(--g14)" fill-opacity=".2"/><path d="M49 68C44 40 66 24 101 26c2 30-16 50-44 46z" fill="var(--g3)"/><path d="M44 78c10-16 24-30 42-40M62 57l-2-14M73 48l14 2"/><rect x="30" y="88" width="90" height="18" rx="4" fill="var(--g5)"/><path d="M39 88v8M48 88v5M57 88v8M66 88v5M75 88v8M84 88v5M93 88v8M102 88v5M111 88v8" stroke-width="2"/></svg>`;
      if (window.BSArt) t.innerHTML = BSArt.svg("measure", 180);
      return t.content.firstChild;
    }

/* ---------- camera ---------- */
    let stream = null, visit = 0;
    const stopCam = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
    async function camera() {
      screen = "camera"; tell("camera"); root.style.setProperty("--tb", "100px"); const nextName = await freeName(); const me = ++visit, here = () => screen === "camera" && me === visit; let busy = false, lost = 0;
      const native = window.BenchHost && window.BenchHost.pickImage, main = el("main", { class: "pm-cam" });
      app.replaceChildren(header(nextName, home2), main);
      const pick = async from => { let f = null; try { f = await host("pickImage")(from); } catch (e) { toast(from === "camera" ? "The camera could not be opened." : "The photo could not be opened."); } if (f && screen === "camera") { stopCam(); startWith(f); } };
      const links = () => [el("button", { class: "link", onclick: () => pick("gallery") }, "Choose from library")];
      const intro = (text, label, go) => main.replaceChildren(ic("camera", 52), el("p", null, text), el("button", { class: "pm-btn main", onclick: go }, label), ...links());
      const again = () => setTimeout(() => { if (here()) start(); }, 800); // the device needs a moment before it can be opened again
      const start = async () => {
        if (native) return pick("camera");
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return pick("camera");
        if (busy || stream) return; // the permission check and a tap can both ask
        busy = true; let s = null;
        try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 4096 }, height: { ideal: 3072 } } }); }
        catch (e) { busy = false; if (!here()) return; if (e.name !== "NotAllowedError" && lost > 0 && lost++ < 3) return again(); lost = 0; return intro(e.name === "NotFoundError" ? "No camera was found. Choose a photo instead." : "Camera access is blocked. Allow it in the settings for this page, then try again.", "Try again", start); }
        busy = false; if (!here()) return s.getTracks().forEach(t => t.stop());
        stream = s;
        // a call or another app can take the camera away: try again twice, then say so
        const gone = () => { if (!here() || stream !== s) return; stopCam(); const b = main.querySelector(".pm-shut"); if (b) b.disabled = true; if (lost++ < 2) again(); else { lost = 0; intro("The camera stopped. Another app may be using it.", "Try again", start); } };
        s.getVideoTracks()[0].addEventListener("ended", gone);
        const v = el("video", { playsinline: true, muted: true, "aria-label": "Camera view" }); v.muted = true; v.srcObject = stream; v.play().catch(() => {});
        let snapping = false;
        const snap = async () => {
          if (shut.disabled || stream !== s) return; const track = s.getVideoTracks()[0]; if (track.readyState === "ended") return gone(); shut.disabled = snapping = true; let f = null; buzz(15);
          try { if (window.ImageCapture) { f = await new ImageCapture(track).takePhoto(); const m = await decode(f); if (m.width * m.height < v.videoWidth * v.videoHeight / 2) f = null; m.close(); } } catch (e) { f = null; }
          if (!f) { const c = canvas(v.videoWidth, v.videoHeight); c.getContext("2d").drawImage(v, 0, 0); f = await toBlob(c, "image/jpeg", 0.95); free(c); }
          if (here()) { stopCam(); startWith(f); }
        };
        // the shutter waits for the first real frame
        const l = links(), shut = el("button", { class: "pm-shut", "aria-label": "Take photo", onclick: snap, disabled: true }), ready = () => { if (v.readyState >= 2 && v.videoWidth > 16) shut.disabled = false; };
        v.addEventListener("loadeddata", ready); v.addEventListener("resize", ready);
        const poll = setInterval(() => { if (!here() || stream !== s) return clearInterval(poll); if (s.getVideoTracks()[0].readyState === "ended") return gone(); if (!snapping) ready(); }, 200); // in case an event came too early
        main.replaceChildren(v, el("div", { class: "bar" }, l[0], shut, el("span", { style: "width:112px" })));
      };
      intro("Allow camera access to take photos directly in the app.", native ? "Take a photo" : "Enable camera", start);
      if (!native) try { const s = await navigator.permissions.query({ name: "camera" }); if (s.state === "granted" && here()) start(); } catch (e) { /* not supported */ }
    }
    const home2 = () => { stopCam(); home(); };
    const freeName = async () => { let n = 1; try { const used = (await everything()).map(q => q.name); while (used.includes("Measurement " + n)) n++; } catch (e) { /* the store will complain later */ } return "Measurement " + n; };
    async function startWith(file, name) {
      const q = E.newProject(name || await freeName()); q.folder = folder;
      if (!await attach(q, file)) return screen === "camera" ? camera() : home();
      await put(q); enter(q); return true;
    }
    async function attach(q, file) { // stores the original file untouched
      wait(true);
      try {
        const bmp = await decode(file), image = { key: E.uid("i"), w: bmp.width, h: bmp.height, name: String(file.name || "").slice(0, 80) };
        await store().set(K.b + image.key, file); drop(); img = working(bmp, image.key); E.placePhoto(q, image); return true;
      } catch (e) { await ask({ title: "That photo could not be added", text: e && e.name === "QuotaExceededError" ? "This device is out of space for it." : "Try a JPEG or PNG picture.", only: true }); return false; } finally { wait(false); }
    }
    const drop = () => { if (img) [img.work, img.shown !== img.work && img.shown, img.cut, img.mask].forEach(c => c && free(c)); img = null; };
    // Screen-sized copies: one to look at, one of at most 1024 px to read colours from. The full-size bitmap is let go at once.
    function working(bmp, key) {
      const cutTo = (from, w, h, max) => { const k = Math.min(1, max / Math.max(w, h)), c = canvas(w * k, h * k), x = c.getContext("2d", max === PICK ? { willReadFrequently: true } : undefined); x.imageSmoothingQuality = "high"; x.drawImage(from, 0, 0, c.width, c.height); return c; };
      const work = cutTo(bmp, bmp.width, bmp.height, WORK), W = bmp.width; if (bmp.close) bmp.close();
      const s = cutTo(work, work.width, work.height, PICK), d = s.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, s.width, s.height).data, sel = { w: s.width, h: s.height, q: s.width / W, data: d, lab: null, own: null, alpha: null };
      for (let i = 3; i < d.length; i += 4) if (d[i] < 128) { sel.own = new Uint8Array(sel.w * sel.h); for (let j = 0; j < sel.own.length; j++) sel.own[j] = d[j * 4 + 3]; break; }
      sel.alpha = sel.own; free(s); return { key, work, shown: work, cut: null, cutKey: "[]", sel };
    }
    function wait(on, text) { let b = root.querySelector(".pm-wait"); if (b) b.remove(); if (on) root.append(b = el("div", { class: "pm-layer pm-wait" }, el("div", { class: "pm-dlg", role: "status" }, el("h2", null, text || "Opening the photo…")))); }
    const pause = ms => new Promise(r => setTimeout(r, ms || 30));

    /* ---------- example ---------- */
    async function example() { // pale paper, a ruler with a true 100 px per cm, and a seedling
      const W = 1200, H = 1600, c = canvas(W, H), x = c.getContext("2d"), g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#F3F0E6"); g.addColorStop(1, "#E9E4D6"); x.fillStyle = g; x.fillRect(0, 0, W, H);
      const leaf = (x0, y0, a, L, w) => { x.save(); x.translate(x0, y0); x.rotate(a); const q = x.createLinearGradient(0, 0, L, 0); q.addColorStop(0, "#4F8A3A"); q.addColorStop(1, "#6BAA4C"); x.fillStyle = q; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * 0.25, -w, L * 0.8, -w * 0.9, L, 0); x.bezierCurveTo(L * 0.8, w * 0.9, L * 0.25, w, 0, 0); x.fill(); x.strokeStyle = "#A6CF85"; x.lineWidth = 5; x.beginPath(); x.moveTo(10, 0); x.lineTo(L * 0.9, 0); x.stroke(); x.restore(); };
      x.lineCap = "round"; x.strokeStyle = "#CDB98C"; x.lineWidth = 13; x.beginPath(); x.moveTo(600, 760); x.bezierCurveTo(585, 900, 635, 1000, 600, 1130); x.bezierCurveTo(585, 1190, 610, 1220, 604, 1260); x.stroke();
      x.lineWidth = 5; [[598, 850, 520, 900], [606, 930, 700, 975], [616, 1000, 545, 1070], [607, 1090, 680, 1150]].forEach(q => { x.beginPath(); x.moveTo(q[0], q[1]); x.quadraticCurveTo((q[0] + q[2]) / 2, q[1] + 8, q[2], q[3]); x.stroke(); });
      x.strokeStyle = "#5F9646"; x.lineWidth = 17; x.beginPath(); x.moveTo(600, 770); x.bezierCurveTo(612, 640, 588, 540, 600, 400); x.stroke(); leaf(600, 420, -2.75, 270, 90); leaf(600, 420, -0.4, 285, 92); leaf(598, 560, -2.5, 150, 46); leaf(600, 590, -0.65, 165, 48);
      const rx = 100, ry = 1370; x.fillStyle = "#E3C878"; x.fillRect(rx - 40, ry, 1080, 150); x.strokeStyle = "#7A6530"; x.lineWidth = 3; x.strokeRect(rx - 40, ry, 1080, 150); x.lineCap = "butt"; x.strokeStyle = "#2B2414"; x.fillStyle = "#2B2414"; x.font = "600 40px " + FONT; x.textAlign = "center";
      for (let i = 0; i <= 100; i++) { x.lineWidth = i % 10 ? 2 : 4; x.beginPath(); x.moveTo(rx + i * 10, ry); x.lineTo(rx + i * 10, ry + (i % 10 ? i % 5 ? 24 : 38 : 56)); x.stroke(); if (i % 10 === 0) x.fillText(String(i / 10), rx + i * 10, ry + 104); } x.font = "600 28px " + FONT; x.fillText("cm", rx + 1000, ry + 138);
      const d = x.getImageData(0, 0, W, H); let r = 7; for (let i = 0; i < d.data.length; i += 4) { r = (r * 16807) % 2147483647; const n = (r / 2147483647 - 0.5) * 6; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0);
      const f = await toBlob(c, "image/png"); free(c); if (await startWith(f, "Example seedling")) toast("A drawn example with a centimetre ruler");
    }

    /* ---------- saving ---------- */
    let timer = null, thumbTimer = null, chain = Promise.resolve();
    function save() { clearTimeout(timer); timer = setTimeout(flush, 350); clearTimeout(thumbTimer); thumbTimer = setTimeout(thumb, 1500); }
    function flush() { clearTimeout(timer); timer = null; if (!p) return chain; const q = E.copy(p); return chain = chain.then(() => put(q)); }
    async function thumb() {
      clearTimeout(thumbTimer); if (!p || !img || img.key !== p.image.key) return;
      const id = p.id, c = canvas(260, 260), x = c.getContext("2d"), v = E.visible(p), k = Math.max(260 / v.w, 260 / v.h), q = img.work.width / p.image.w, w = 260 / k, h = 260 / k;
      x.fillStyle = "#fff"; x.fillRect(0, 0, 260, 260); x.imageSmoothingQuality = "high"; x.drawImage(img.shown, (v.x + (v.w - w) / 2) * q, (v.y + (v.h - h) / 2) * q, w * q, h * q, 0, 0, 260, 260);
      const u = c.toDataURL("image/jpeg", 0.8); free(c); await store().set(K.t + id, u).catch(() => {});
    }
    function changed() { p.edited = Date.now(); if (hist.commit(p)) save(); syncUndo(); if (view.auto) fit(true); redraw(); }

    /* ---------- colour regions and cut-outs ---------- */
    const pickBox = r => ({ x: r.x * img.sel.q, y: r.y * img.sel.q, w: r.w * img.sel.q, h: r.h * img.sel.q });
    const same = a => JSON.stringify([a.rgb, a.tol, a.joined, a.joined && [a.x, a.y]]);
    async function lab() { // the slow part, done once per photo
      if (!img || img.sel.lab) return !!img; const me = img; busyBox.textContent = "Reading the image colours…"; busyBox.hidden = false; await pause(40); if (img !== me) return false; me.sel.lab = E.toLab(me.sel.data); busyBox.hidden = true; return true;
    }
    const selection = (a, alpha) => { const s = img.sel, r = E.select({ lab: s.lab }, s.w, s.h, { rgb: a.rgb, tol: a.tol, joined: a.joined, sx: a.x * s.q, sy: a.y * s.q, box: pickBox(E.visible(p)), alpha: alpha || s.alpha }); return r; };
    function count(s) { const r = selection(s); s.n = r.n; s.total = r.total; return r; }
    async function recount() { const l = p.shapes.filter(s => s.kind === "colour"); if (l.length && await lab() && p) l.forEach(count); }
    let overKey = ""; // the pink overlay for the colour row or background colour in use
    function overlay() {
      const a = p.tool === "cut" ? cut : p.tool === "measure" && p.show ? act1() : null; if (!a || !a.rgb || !img.sel.lab) return null;
      const key = [same(a), JSON.stringify(p.crop), img.cutKey].join("|"); if (key === overKey && img.mask) return img.mask;
      const s = img.sel, m = selection(a).mask, d = new ImageData(s.w, s.h); for (let i = 0; i < m.length; i++) if (m[i]) { d.data[i * 4] = PINK[0]; d.data[i * 4 + 1] = PINK[1]; d.data[i * 4 + 2] = PINK[2]; d.data[i * 4 + 3] = 150; }
      img.mask = img.mask || canvas(s.w, s.h); img.mask.getContext("2d").putImageData(d, 0, 0); overKey = key; return img.mask;
    }
    // Rebuilds the see-through mask from the list of cut-outs. The original photo is never changed.
    function cutOut() {
      const key = JSON.stringify(p.cuts); if (!img || key === img.cutKey) return; img.cutKey = key; const w = img.work.width, h = img.work.height, q = w / p.image.w;
      if (img.shown !== img.work) free(img.shown); if (img.cut) free(img.cut); img.shown = img.work; img.cut = null; img.sel.alpha = img.sel.own; if (!p.cuts.length) return;
      const t = canvas(w, h), tx = t.getContext("2d", { willReadFrequently: true }); tx.drawImage(img.work, 0, 0); const src = tx.getImageData(0, 0, w, h), out = new Uint8ClampedArray(w * h);
      p.cuts.forEach(c => { const b = c.within || { x: 0, y: 0, w: p.image.w, h: p.image.h }, r = E.select({ rgba: src.data }, w, h, { rgb: c.rgb, tol: c.tol, joined: c.joined, sx: c.x * q, sy: c.y * q, box: { x: b.x * q, y: b.y * q, w: b.w * q, h: b.h * q } }), f = E.feather(r.mask, w, h, c.feather * q); for (let i = 0; i < out.length; i++) if (f[i] > out[i]) out[i] = f[i]; });
      for (let i = 0; i < out.length; i++) { src.data[i * 4] = src.data[i * 4 + 1] = src.data[i * 4 + 2] = 0; src.data[i * 4 + 3] = out[i]; } tx.putImageData(src, 0, 0); img.cut = t;
      const s = canvas(w, h), sx2 = s.getContext("2d"); sx2.drawImage(img.work, 0, 0); sx2.globalCompositeOperation = "destination-out"; sx2.drawImage(t, 0, 0); img.shown = s;
      const m = canvas(img.sel.w, img.sel.h), mx = m.getContext("2d", { willReadFrequently: true }); mx.drawImage(s, 0, 0, m.width, m.height); const d = mx.getImageData(0, 0, m.width, m.height).data, al = new Uint8Array(m.width * m.height); for (let i = 0; i < al.length; i++) al[i] = d[i * 4 + 3]; img.sel.alpha = al; free(m);
    }
    async function settle(text) { // after anything that changes which part of the photo counts
      if (JSON.stringify(p.cuts) !== (img && img.cutKey)) { busyBox.textContent = text || "Updating the photo…"; busyBox.hidden = false; await pause(40); if (!p || !img) return; cutOut(); busyBox.hidden = true; }
      await recount();
    }

    /* ---------- editor ---------- */
    const cv = el("canvas", { "aria-label": "Photo" }), stage = el("div", { class: "pm-stage" }, cv), bUndo = el("button", { class: "pm-ib", "aria-label": "Undo", onclick: () => travel("undo") }, ic("undo")), bRedo = el("button", { class: "pm-ib", "aria-label": "Redo", onclick: () => travel("redo") }, ic("redo"));
    const fLeft = el("div", { class: "pm-float", style: "left:12px" }, bUndo, bRedo), fRight = el("div", { class: "pm-float", style: "top:10px;right:12px" }, el("button", { class: "pm-btn main pm-out", "aria-label": "Export image", onclick: exportSheet }, ic("save", 19), el("span", null, "Export image"))), busyBox = el("div", { class: "pm-busy", role: "status", hidden: true });
    stage.append(fLeft, fRight, busyBox);
    const grip = el("div", { class: "pm-grip", role: "separator", "aria-orientation": "horizontal", "aria-label": "Resize panel", tabindex: 0 }), title = el("div", { class: "pm-title" }), body = el("div", { class: "pm-body" }), padBox = el("div", { class: "pm-pad", role: "group", "aria-label": "Number pad", hidden: true }), foot = el("nav", { class: "pm-foot", "aria-label": "Tools" });
    const panel = el("section", { class: "pm-sheet" }, grip, el("div", { class: "pm-pane" }, title, body, padBox, foot)), edit = el("main", { class: "pm-edit" }, stage, panel), c2 = cv.getContext("2d");
    let head = null;

    async function openProject(id) {
      const q = E.clean(await store().get(K.p + id)); if (!q || !q.image) { toast("That project could not be opened."); return home(); }
      wait(true); try { const b = await store().get(K.b + q.image.key), bmp = await decode(b); drop(); img = working(bmp, q.image.key); } catch (e) { wait(false); return ask({ title: "The photo for this project is missing", text: "The project cannot be opened without it.", only: true }); }
      wait(false); enter(q);
    }
    function enter(q) {
      p = q; hist = E.history(p); screen = "edit"; tell("edit"); editing = false; naming = null; sheetH = null; view.auto = true; crop = cut = grab = null; pad = null; picked = null; if (!p.scale.set) p.tool = "scale"; else if (p.tool === "edit") p.tool = "scale";
      const l = p.shapes[p.shapes.length - 1]; active = l ? l.id : null; kind = l ? l.kind : "line"; armed = false; setHead(); app.replaceChildren(head, edit); go(p.tool); settle().then(() => { if (p === q) { render(); redraw(); } });
    }
    function setHead() { const h = header(p.name, leave, editMenu, null, rename); if (head && head.isConnected) head.replaceWith(h); head = h; }
    // a tap that lands while a project is closing, or on its screen after it has closed, does nothing
    ["pointerdown", "click", "input", "change"].forEach(k => root.addEventListener(k, e => { if (root.inert || (!p && edit && edit.contains(e.target))) { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); } }, true));
    async function leave() { root.inert = true; try { await leaveNow(); } finally { root.inert = false; } }
    async function leaveNow() { if (typing) blurField(); closePad(); await flush(); await thumb(); p = null; hist = null; drop(); home(); }
    async function rename() { const n = await ask({ title: "Rename project", input: p.name, ok: "Save" }); if (n && p) { p.name = n; p.edited = Date.now(); setHead(); save(); } }
    const editMenu = a => p && menu(a, c => [mi(c, "guide", "Tool guide", guide), mi(c, "pencil", "Rename", rename), p.scale.set ? mi(c, "share", "Share", exportPNG) : null, mi(c, "trash", "Delete", async () => {
      if (!await ask({ title: "Delete this measurement?", text: "The project goes to the trash. You can restore it from there.", ok: "Delete", danger: true })) return;
      clearTimeout(timer); clearTimeout(thumbTimer); timer = null; await chain; const id = p.id; await flush(); await thumb(); p = null; drop(); await toTrash([id]); }, true)]);
    async function travel(way) {
      if (typing) blurField(); closePad(); if (!hist[way](p)) return;
      if (active && !shape(active)) active = null; if (!act1() && p.shapes.length && !armed) { active = p.shapes[p.shapes.length - 1].id; kind = act1().kind; } naming = null; cut = null; crop = null; buzz();
      if (!p.scale.set) { p.tool = "scale"; editing = false; } else if (!p.scale.upp) { p.tool = "scale"; editing = true; }
      if (p.tool === "crop") crop = null; save(); render(); if (view.auto) fit(true); redraw();
      const q = p; await settle(); if (p === q) { hist.amend(p); render(); redraw(); }
    }

    function go(tool) {
      if (typing) blurField(); closePad(); const was = p.tool; p.tool = tool; naming = null; cut = null; crop = null; if (tool !== "scale") editing = false; if (tool === "crop") crop = { r: p.crop ? Object.assign({}, p.crop) : inset(), base: "" }; if (crop) crop.base = JSON.stringify(crop.r);
      if (tool === "measure" && !p.shapes.length && !armed) { kind = "line"; add("line"); changed(); }
      if (tool === "cut" || (tool === "measure" && kind === "colour")) lab().then(redraw);
      if (was !== tool) save(); sheetH = null; view.auto = true; render(true); fit(was !== tool);
    }
    const inset = () => ({ x: p.image.w * 0.05, y: p.image.h * 0.05, w: p.image.w * 0.9, h: p.image.h * 0.9 });
    const area = () => p.tool === "crop" ? { x: 0, y: 0, w: p.image.w, h: p.image.h } : E.visible(p);
    function render(top) {
      if (!p) return; const y = body.scrollTop, q = (!ready() ? PANES.set : PANES[p.tool])();
      title.replaceChildren(el("div", null, el("b", null, q.title), q.text ? el("p", null, q.text) : null), q.on || "");
      body.replaceChildren(...q.body.flat(2).filter(Boolean)); body.hidden = !body.children.length; root.classList.toggle("pm-typing", !!pad);
      foot.hidden = !ready() || !!pad; foot.replaceChildren(...TOOLS.map(t => el("button", { "aria-pressed": String(p.tool === t[0]), onclick: () => { if (p.tool === t[0]) return nudge(); buzz(); go(t[0]); } }, ic(t[2], 22), t[1])));
      fRight.hidden = !ready(); syncUndo(); syncPad(); layout(); body.scrollTop = top ? 0 : y;
    }
    function syncUndo() { bUndo.hidden = !hist.canUndo; bRedo.hidden = !hist.canRedo; }

    /* ---------- number pad ---------- */
    // A field shows a number and opens our own pad, so the phone's keyboard does not cover the photo.
    function openPad(o) { if (typing) blurField(); if (pad) closePad(); pad = { o, st: E.padFrom(o.get()), base: o.get(), touched: false }; buzz(); sheetH = null; render(); requestAnimationFrame(() => { const f = body.querySelector(".pm-numv.on"); if (f) f.scrollIntoView({ block: "nearest" }); }); }
    function closePad() { if (!pad) return; const q = pad; pad = null; if (q.touched) { const v = E.padValue(q.st); if (v == null && !q.o.empty) q.o.set(q.base); if (p) changed(); } if (p) { render(); redraw(); } }
    function press(k) { if (!pad) return; buzz(5); pad.st = E.padKey(pad.st, k); pad.touched = true; const v = E.padValue(pad.st); if (v != null || pad.o.empty) pad.o.set(v); render(); redraw(); }
    function syncPad() {
      padBox.hidden = !pad; if (!pad) return padBox.replaceChildren(); const e = pad.st.e != null, key = (k, label, node, cls) => el("button", { class: cls || "", "aria-label": label, onclick: () => press(k) }, node);
      if (padBox.children.length) { const b = padBox.querySelector("[data-exp]"); b.setAttribute("aria-pressed", e); b.nextSibling.hidden = !e; return; }
      const exp = key("exp", "Times ten to the power", el("span", null, "×10", el("sup", null, "x"))); exp.dataset.exp = ""; exp.setAttribute("aria-pressed", e);
      padBox.append(el("div", { class: "bar" }, exp, key("neg", "Minus sign for the power", "+/−"), el("span", { class: "sp" }), el("button", { class: "done", onclick: closePad }, ic("check", 20), "Done")), el("div", { class: "keys" }, "123456789".split("").map(d => key(d, d, d)), key(".", "Decimal point", "."), key("0", "0", "0"), key("back", "Delete digit", svgNode("M9 6h12v12H9l-6-6zM12.500 9.500l5 5M17.500 9.500l-5 5"))));
      padBox.querySelector("[data-exp]").nextSibling.hidden = !e;
    }
    const svgNode = d => { const t = document.createElement("template"); t.innerHTML = svg(d, 24); return t.content.firstChild; };
    function number(o) { // { id, label, hint, get, set, steps, empty, sig }
      const on = pad && pad.o.id === o.id, v = o.get(), text = on ? E.padText(pad.st) : v ? E.padText(E.padFrom(+v.toPrecision(o.sig || 6))) : "", bump = d => el("button", { class: "pm-ib soft", "aria-label": o.label + (d < 0 ? " down" : " up"), onclick: () => { closePad(); o.set(E.step(o.get(), d, o.fine)); buzz(5); changed(); render(); } }, ic(d < 0 ? "back" : "next", 20));
      return el("div", { class: "pm-num" + (on ? " on" : "") }, o.steps ? bump(-1) : null, el("button", { class: "pm-numv" + (on ? " on" : "") + (on && pad.st.fresh && text ? " all" : ""), "aria-label": o.label, "aria-expanded": String(!!on), onclick: () => on ? null : openPad(o) }, text ? el("span", null, text) : on ? null : el("em", null, o.hint || ""), on ? el("i") : null), o.steps ? bump(1) : null);
    }
    const unitPick = (label, cur, set) => el("button", { class: "pm-btn pm-unit", "aria-label": label + ": " + cur, "aria-haspopup": "menu", onclick: e => { closePad(); const at = e.currentTarget.isConnected ? e.currentTarget : body.querySelector(".pm-unit"); menu(at, c => UNIT.map(u => { const b = mi(c, "check", u, () => { set(u); changed(); render(); }); if (u !== cur) b.firstChild.style.visibility = "hidden"; return b; })); } }, cur, ic("down", 18));

    /* ---------- controls ---------- */
    function slider(o) {
      const range = el("input", { type: "range", min: o.min, max: o.max, step: 1, "aria-label": o.label }), val = el("output", { class: "pm-val" }), show = v => { range.value = v; range.style.setProperty("--p", (v - o.min) / (o.max - o.min) * 100 + "%"); val.textContent = v + o.unit; };
      range.oninput = () => { o.set(+range.value); show(+range.value); redraw(); }; range.onchange = () => { if (o.done) o.done(); }; show(o.get());
      return el("div", { class: "pm-sl" }, el("span", { class: "lab" }, o.label), range, val);
    }
    const sw = (label, on, set) => { const b = el("button", { class: "pm-sw", role: "switch", "aria-checked": String(on), "aria-label": label, onclick: () => { const v = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", v); buzz(5); set(v); } }, el("i")); return b; };
    const toggle = (label, on, set, sub) => el("div", { class: "pm-row" }, el("span", { class: "lab" }, el("span", null, label, sub ? el("small", null, sub) : null)), el("span", { class: "sp" }), sw(label, on, set));
    const seg = (label, list, cur, set, cls) => { const box = el("div", { class: "pm-seg " + (cls || ""), role: "group", "aria-label": label }, list.map(o => el("button", { "aria-label": o[2] || o[1], "aria-pressed": String(o[0] === cur), onclick: e => { Array.from(box.children).forEach(b => b.setAttribute("aria-pressed", b === e.currentTarget)); set(o[0]); } }, o[1]))); return box; };
    const small = d => { const t = document.createElement("template"); t.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
    function swatch() { // one colour for the measurements and the scale bar
      const dot = el("i", { style: "background:" + p.color });
      return el("button", { class: "pm-swatch", "aria-label": "Colour of measurements", onclick: e => menu(e.currentTarget, close => [el("div", { class: "pm-pal" }, COLOURS.map(c => el("button", { class: "pm-swatch", "aria-label": c[1], "aria-pressed": String(c[0] === p.color), onclick: () => { close(); p.color = c[0]; dot.style.background = c[0]; changed(); } }, el("i", { style: "background:" + c[0] }))), el("label", { class: "cust" }, "Another colour", el("input", { type: "color", value: p.color, "aria-label": "Another colour", oninput: q => { p.color = q.target.value; dot.style.background = p.color; redraw(); }, onchange: () => changed() })))], true) }, dot);
    }
    const note = (icon, text, warn) => el("div", { class: "pm-note" + (warn ? " warn" : "") }, ic(icon, 20), el("div", null, text));

    /* ---------- the panels ---------- */
    const lengthField = () => number({ id: "len", label: "Known length", hint: "Reference length", get: () => p.scale.src === "draw" || !p.scale.length ? p.scale.length : +p.scale.length.toPrecision(4), set: v => E.setLength(p, v), steps: true, empty: true });
    function roundBar() { // about a quarter of the picture, as 1, 2 or 5 times a power of ten
      const t = E.convert(E.visible(p).w * 0.25 * p.scale.upp, p.scale.unit, p.bar.unit), e = Math.pow(10, Math.floor(Math.log10(t))); p.bar.length = +((t / e >= 5 ? 5 : t / e >= 2 ? 2 : 1) * e).toPrecision(6);
    }
    function finish() {
      closePad(); if (!p.scale.upp) return; const first = !p.scale.set; p.scale.set = true; editing = false; buzz(12);
      if (first) { p.bar.on = true; p.bar.unit = p.scale.unit; p.bar.length = p.scale.src === "draw" ? p.scale.length : 1; const b = E.barGeometry(p, E.exportUnit(p)); if (!b.fits || b.length < E.visible(p).w * 0.06) roundBar(); }
      if (first) p.bar.corner = calmCorner();
      p.tool = "scale"; go("measure"); changed();
    }
    function calmCorner() { // the corner where the photo varies least under the bar
      if (!img) return "br"; const s = img.sel, keep = p.bar.corner, d = s.data; let best = null;
      ["br", "bl", "tl", "tr"].forEach(k => { p.bar.corner = k; const g = E.barGeometry(p, E.exportUnit(p)), u = E.exportUnit(p), x0 = Math.max(0, Math.floor((g.x1 - 8 * u) * s.q)), x1 = Math.min(s.w, Math.ceil((g.x2 + 8 * u) * s.q)), y0 = Math.max(0, Math.floor((g.ty - 12 * u) * s.q)), y1 = Math.min(s.h, Math.ceil((g.y + 8 * u) * s.q)); let n = 0, a = 0, b = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * s.w + x) * 4, v = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; n++; a += v; b += v * v; }
        const sd = n ? Math.sqrt(Math.max(0, b / n - (a / n) * (a / n))) : 1e9; if (!best || sd < best.sd * 0.8) best = { k, sd }; });
      p.bar.corner = keep; return best.k;
    }
    const PANES = {
      set() {
        const s = p.scale, draw = s.mode === "draw", warn = E.refWarnings(p)[0];
        return { title: "Set the scale", text: draw ? "Drag the ends onto a length you know." : "Type how big one pixel is.", body: [
          seg("How to set the scale", [["draw", "Draw length"], ["pixel", "Pixel size"]], s.mode, v => { closePad(); s.mode = v; changed(); render(); }, "wide"),
          draw ? [el("div", null, el("span", { class: "pm-cap" }, "Known length"), el("div", { class: "pm-line" }, lengthField(), unitPick("Unit", s.unit, u => E.setUnit(p, u)))), warn ? note("warn", warn === "close" ? "The two ends are very close together. Zoom in, or use a longer reference." : "A short reference amplifies errors. Use the longest one you can.", true) : null]
            : [el("div", null, el("span", { class: "pm-cap" }, "1 pixel ="), el("div", { class: "pm-line" }, number({ id: "upp", label: "Size of one pixel", hint: "Size of one pixel", get: () => s.upp, set: v => E.setPixelSize(p, v), empty: true, sig: 10 }), unitPick("Unit", s.unit, u => E.setUnit(p, u)))), note("info", `This is for the photo at its own size, ${p.image.w} × ${p.image.h} px. A copy that was resized has a different pixel size.`)],
          pad ? null : el("button", { class: "pm-btn main wide", disabled: !s.upp || warn === "close" && s.src === "draw", onclick: finish }, "Continue", ic("next", 18))] };
      },
      scale() {
        const b = p.bar, g = E.barGeometry(p, E.exportUnit(p)), cur = b.corner, spot = (id, name, d) => [id, small('<rect x="2.500" y="4" width="19" height="16" rx="2.500"/>' + `<path d="${d}" stroke-width="3.500"/>`), name];
        return { title: "Scale bar", text: b.on ? "Drawn on the photo and the export." : "", on: sw("Scale bar", b.on, v => { closePad(); b.on = v; changed(); render(); }), body: [
          // TODO(unclear): whether the bar must use the reference length. Here any length works.
          b.on ? [el("div", { class: "pm-line" }, number({ id: "bar", label: "Scale bar length", hint: "Length", get: () => b.length, set: v => { if (v) b.length = v; }, steps: true }), unitPick("Scale bar unit", b.unit, u => { b.length = +E.convert(b.length, b.unit, u).toPrecision(8); b.unit = u; }), swatch()),
            g.tiny ? note("warn", "This bar is too short to see at this scale.", true) : !g.fits ? note("warn", "This bar is longer than the picture, so it is not drawn.", true) : null,
            el("div", { class: "pm-row" }, el("span", { class: "lab" }, "Corner"), el("span", { class: "sp" }), seg("Corner", [spot("tl", "Top left", "M6 8h6"), spot("tr", "Top right", "M12 8h6"), spot("bl", "Bottom left", "M6 16h6"), spot("br", "Bottom right", "M12 16h6")], cur, v => { b.corner = v; changed(); }, "four"))] : null,
          el("button", { class: "pm-btn text", onclick: () => { closePad(); editing = true; view.auto = true; render(true); fit(true); } }, ic("ruler", 20), "Edit scale")] };
      },
      measure() {
        if (!p.show) return { title: "Object measurement", text: "", on: master(), body: [] };
        const a = act1(), free = kind === "free", col = kind === "colour";
        return { title: "Object measurement", text: "", on: master(), body: [
          el("div", { class: "pm-kinds", role: "group", "aria-label": "Shapes" }, KIND.map(k => el("button", { "aria-label": k[1], title: k[1], "aria-pressed": String(kind === k[0]), onclick: () => choose(k[0]) }, ic(k[0], 23))), swatch()),
          free || col ? el("p", { class: "pm-hint" }, free ? (armed ? "Draw around the object with one finger. The outline closes by itself." : "Drag inside the outline to move it.") : armed || !a ? "Tap a colour in the photo to select everything like it." : "Tap another colour to change this selection.") : null,
          el("div", { class: "pm-list" }, p.shapes.map(rowOf), !armed ? el("button", { class: "pm-add", onclick: () => { if (kind === "free" || kind === "colour") { armed = true; active = null; } else { add(kind); changed(); } buzz(); render(); redraw(); const l = body.querySelector(".pm-item.on"); if (l) l.scrollIntoView({ block: "nearest" }); } }, ic("plus", 20), "Add measurement") : null),
          el("div", { class: "pm-row" }, el("span", { class: "lab" }, "Label side"), el("span", { class: "sp" }), seg("Label side", [["tl", small('<rect x="8" y="8" width="12" height="12" rx="1.500"/><path d="M10 3.500h8M3.500 10v8" stroke-width="3"/>'), "Labels above and left"], ["br", small('<rect x="4" y="4" width="12" height="12" rx="1.500"/><path d="M6 20.500h8M20.500 6v8" stroke-width="3"/>'), "Labels below and right"]], p.side, v => { p.side = v; changed(); })),
          p.shapes.some(s => s.name) ? toggle("Names on the photo", p.names, v => { p.names = v; changed(); }) : null,
          toggle("Auto units", p.auto, v => { p.auto = v; changed(); render(); }, "Shows 0.0003 m as 0.3 mm"),
          p.shapes.some(s => !s.fresh) ? el("button", { class: "pm-btn wide", onclick: copyResults }, ic("copy", 20), "Copy results") : null] };
      },
      crop() {
        const same = crop && JSON.stringify(crop.r) === crop.base;
        return { title: "Crop", text: "Drag the frame. The scale stays the same.", body: [el("div", { class: "pm-row" }, p.crop ? el("button", { class: "pm-btn", onclick: () => { p.crop = null; settle().then(() => { changed(); go("crop"); render(); }); } }, ic("restore", 20), "Reset crop") : null, el("button", { class: "pm-btn main", style: "flex:1", disabled: same, onclick: applyCrop }, ic("check", 20), "Apply"))] };
      },
      cut() { // IMPROVISED: the original has background removal on another system only
        return { title: "Remove background", text: cut ? "Pink shows what will go." : "Tap the colour you want to remove.", body: [
          cut ? [slider({ label: "Tolerance", min: 0, max: 100, unit: " %", get: () => cut.tol, set: v => { cut.tol = v; } }), toggle("Connected only", cut.joined, v => { cut.joined = v; redraw(); }, "Leaves the same colour elsewhere"), slider({ label: "Soft edge", min: 0, max: 10, unit: " px", get: () => cut.feather, set: v => { cut.feather = v; } })] : null,
          !p.cuts.length && !cut ? null : el("div", { class: "pm-row" }, p.cuts.length ? el("button", { class: "pm-btn", onclick: () => { p.cuts = []; cut = null; settle().then(() => { changed(); render(); }); } }, ic("restore", 20), "Put it back") : null, cut ? el("button", { class: "pm-btn main", style: "flex:1", onclick: async () => { const c = cut; cut = null; p.cuts.push({ x: c.x, y: c.y, rgb: c.rgb, tol: c.tol, joined: c.joined, feather: c.feather, within: p.crop ? Object.assign({}, p.crop) : null }); buzz(12); const q = p; await settle("Removing the background…"); if (p === q) { changed(); render(); } } }, ic("erase", 20), "Remove") : null)].filter(n => n && (n.length == null || n.length)) };
      }
    };
    // TODO(unclear): what the master switch hides and whether it is kept. Here it hides every measurement, on the photo and in the export, and is saved.
    const master = () => sw("Object measurement", p.show, v => { p.show = v; naming = null; sheetH = null; changed(); render(); });
    function add(k) { const v = E.visible(p), a = { x: E.clamp(-view.x / view.k, v.x, v.x + v.w), y: E.clamp(-view.y / view.k, v.y, v.y + v.h) }, s = seen(), b = { x: E.clamp((s.w - view.x) / view.k, a.x, v.x + v.w), y: E.clamp((s.h - view.y) / view.k, a.y, v.y + v.h) }, r = b.x - a.x > v.w * 0.02 && b.y - a.y > v.h * 0.02 && !view.auto ? { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y } : v; const n = E.defaultShape(k, r); p.shapes.push(n); active = n.id; armed = false; return n; }
    // Changing the shape converts a shape nobody has touched yet. A measurement that was made is never overwritten; a new one is added.
    function choose(k) {
      const a = act1(); buzz(5); naming = null; if (k === kind && (a || armed)) return;
      if (a && a.fresh) p.shapes = p.shapes.filter(s => s !== a);
      kind = k; if (k === "free" || k === "colour") { armed = true; active = null; if (k === "colour") lab().then(redraw); } else { const boxed = a && a.fresh && a.kind !== "line" && k !== "line"; const n = add(k); if (boxed) Object.assign(n, { x: a.x, y: a.y, w: a.w, h: a.h }); }
      changed(); render(); redraw();
    }
    function pickShape(id) { const s = shape(id); if (!s) return; if (active !== id) naming = null; active = id; kind = s.kind; armed = false; if (kind === "colour") lab().then(redraw); render(); redraw(); }
    const nameOf = (s, i) => s.name || E.KINDS[s.kind] + " " + (i + 1);
    function rowOf(s, i) {
      const on = s.id === active, nm = nameOf(s, i), t = E.texts(p, s); let main;
      if (naming === s.id) { const inp = el("input", { class: "pm-in", value: s.name, placeholder: E.KINDS[s.kind] + " " + (i + 1), maxlength: 40, "aria-label": "Name of " + nm, enterkeyhint: "done", autocomplete: "off", oninput: () => { s.name = inp.value; redraw(); }, onblur: () => { s.name = inp.value.trim(); if (s.name) delete s.fresh; if (naming === s.id) naming = null; changed(); setTimeout(() => { if (p) render(); }, 0); } }); main = el("div", { class: "nm" }, inp); setTimeout(() => { if (inp.isConnected) inp.focus(); }, 0); }
      else main = el("button", { class: "main", "aria-pressed": String(on), "aria-label": nm + ", " + E.rowText(p, s), onclick: () => pickShape(s.id) }, ic(s.kind, 21), el("span", null, el("small", null, nm, s.fresh ? el("span", { class: "pm-wait-tag" }, "not placed yet") : null), el("b", { "data-v": s.id }, E.rowText(p, s))));
      const kill = p.shapes.length > 1 || s.kind === "free" || s.kind === "colour" ? el("button", { class: "pm-ib soft red", "aria-label": "Delete " + nm, onclick: () => remove(s.id) }, ic("trash", 20)) : null, more = [];
      if (on && s.kind === "line") more.push(el("button", { class: "pm-btn text", onclick: e => exact(e.currentTarget, s) }, ic("info", 19), "How exact is this?"));
      if (s.kind === "free" && on && E.crosses(s.pts)) more.push(note("warn", "This outline crosses itself, so its area is not reliable.", true));
      if (on && s.kind === "colour") more.push(el("div", { class: "pm-row" }, el("button", { class: "pm-btn chip", "aria-label": "Tolerance " + s.tol + " %", onclick: e => menu(e.currentTarget, () => [slider({ label: "Tolerance", min: 0, max: 100, unit: " %", get: () => s.tol, set: v => { s.tol = tol = v; if (img.sel.lab) count(s); live(s); }, done: () => { changed(); render(); } }), el("p", { class: "pm-hint", style: "max-width:270px" }, "How far a colour may be from the one you tapped.")], true) }, el("i", { style: `background:rgb(${s.rgb})` }), s.tol + " %", ic("down", 16)), el("span", { class: "sp" }), el("span", { class: "lab" }, "Connected only"), sw("Connected only", s.joined, v => { s.joined = v; if (img.sel.lab) count(s); changed(); render(); })), el("p", { class: "pm-hint" }, `${whole(s.n)} of ${whole(s.total)} pixels in a reduced copy.`));
      return el("div", { class: "pm-item" + (on ? " on" : "") }, el("div", { class: "r" }, main, on && naming !== s.id ? el("button", { class: "pm-ib soft", "aria-label": "Name " + nm, onclick: () => { naming = s.id; render(); } }, ic("pencil", 19)) : null, kill), more.length && naming !== s.id ? el("div", { class: "m" }, more) : null);
    }
    const live = s => { const b = body.querySelector(`[data-v="${s.id}"]`); if (b) b.textContent = E.rowText(p, s); };
    function remove(id) { const i = p.shapes.findIndex(s => s.id === id); p.shapes.splice(i, 1); if (active === id) { const n = p.shapes[Math.min(i, p.shapes.length - 1)]; active = n ? n.id : null; if (n) { kind = n.kind; armed = false; if (kind === "colour") lab().then(redraw); } else armed = kind === "free" || kind === "colour"; } buzz(); changed(); render(); }
    function exact(a, s) {
      const u = E.uncertainty(p, s), r = v => E.fmt(v, 2) + " " + p.scale.unit;
      menu(a, () => [el("div", { class: "pm-help", style: "max-width:286px" }, el("div", null, el("b", null, "One pixel is " + E.fmt(u.pixel) + " " + p.scale.unit)), el("div", null, el("b", null, "This line: ± " + r(u.total)), el("span", null, `Placing its ends gives ± ${r(u.ends)}.` + (u.scale ? ` The reference line adds ± ${r(u.scale)}.` : ""))), el("div", null, el("span", null, "This counts one pixel at each end and nothing else. It is true only for a flat object in the same plane as the ruler, photographed straight on.")))], true);
    }
    async function copyResults() {
      const t = E.csv(p); buzz(); try { if (!navigator.clipboard) throw 0; await navigator.clipboard.writeText(t); toast("Copied. Paste it into a spreadsheet."); }
      catch (e) { try { await host("share")(new Blob(["\ufeff" + t], { type: "text/csv" }), fileName(p.name) + ".csv"); toast("Saved as a table."); } catch (x) { if (!x || x.name !== "AbortError") toast("The results could not be copied."); } }
    }
    async function applyCrop() {
      const n = E.applyCrop(p, crop.r); if (active && !shape(active)) { const l = p.shapes[p.shapes.length - 1]; active = l ? l.id : null; if (l) kind = l.kind; } buzz(12); const q = p; await settle(); if (p !== q) return; let cutBar = ""; if (p.bar.on && !E.barGeometry(p, E.exportUnit(p)).fits) { roundBar(); p.bar.corner = calmCorner(); cutBar = " The scale bar is now " + E.fmt(p.bar.length, 6) + " " + p.bar.unit + "."; } changed(); go("crop"); render();
      toast(n ? (n === 1 ? "1 measurement was" : n + " measurements were") + " outside the crop and removed. Undo brings " + (n === 1 ? "it" : "them") + " back." : "Cropped. The scale is unchanged." + cutBar);
    }

    /* ---------- layout of the sheet and the view ---------- */
    let sheetPx = 0;
    function layout() {
      const W = root.clientWidth, H = root.clientHeight, vv = window.visualViewport, kb = vv && Math.abs(vv.scale - 1) < 0.02 ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      root.style.setProperty("--kb", kb > 80 ? kb + "px" : "0px"); if (!typing) tallest = H; const short = typing && (kb > 80 || H < tallest - 120);
      root.classList.toggle("pm-wide", W >= 720); root.classList.toggle("pm-narrow", W < 384); root.classList.toggle("pm-side", W >= 720 && screen === "edit"); root.classList.toggle("pm-short", H - (kb > 80 ? kb : 0) < 560); root.classList.toggle("pm-tight", H < 720);
      if (screen !== "edit" || !p) return;
      const before = wide; wide = W >= 720; const EH = edit.clientHeight, g = wide ? 0 : grip.offsetHeight, fixed = g + title.offsetHeight + padBox.offsetHeight + (foot.hidden ? 8 : foot.offsetHeight) + 2, some = body.hidden ? 0 : 28;
      if (wide) { panel.style.height = "100%"; sheetPx = 0; }
      else {
        const kids = Array.from(body.children), natural = fixed + (kids.length ? kids.reduce((s, k) => s + k.offsetHeight + 10, 14) : 0), room = pad ? EH - 110 : EH * (p.tool === "measure" ? 0.5 : 0.62), def = Math.min(natural, Math.max(fixed + (some ? 66 : 0), room));
        sheetPx = Math.round(E.clamp(short ? EH - 60 : sheetH == null ? def : sheetH, fixed + (sheetH === 0 ? 0 : some && Math.min(some, 28)), Math.max(fixed, Math.min(natural + 0, EH - 56)))); panel.style.height = sheetPx + "px"; root.style.setProperty("--tb", sheetPx + 12 + "px");
      }
      fLeft.style.bottom = (wide ? 12 : sheetPx - g + 10) + "px"; fRight.style.right = (wide ? PANEL : 0) + 12 + "px"; const roomy = EH - sheetPx > 128 || wide; fLeft.style.visibility = EH - sheetPx > 40 || wide ? "" : "hidden"; fRight.style.visibility = roomy && !(p.tool === "crop" && !wide && EH - sheetPx < 320) ? "" : "hidden"; // it must not cover a corner of the crop frame
     
      peek(); if (before !== wide) view.auto = true; if (view.auto) fit(false); redraw();
    }
    const peek = () => body.classList.toggle("more", body.scrollHeight - body.clientHeight - body.scrollTop > 6); body.addEventListener("scroll", peek, { passive: true });
    const seen = () => ({ w: edit.clientWidth - (wide ? PANEL : 0), h: edit.clientHeight - (wide ? 0 : sheetPx) });
    let glide = null, fitK = 1;
    function fit(soft) {
      if (!p || screen !== "edit" || !img) return; const v = seen(), b = area(), t = v.h > 300 && !fRight.hidden ? 62 : 12, kf = Math.min((v.w - 24) / b.w, (v.h - t - 12) / b.h), u = (v.w - b.w * kf) / 2 > 62 || v.h < 380 ? 12 : 58, // the undo buttons sit beside a narrow photo
         k = Math.max(1e-4, Math.min((v.w - 24) / b.w, (v.h - t - u) / b.h, 8)), to = { k, x: (v.w - b.w * k) / 2 - b.x * k, y: t + Math.max(0, (v.h - t - u - b.h * k) / 2) - b.y * k }; fitK = k;
      cancelAnimationFrame(glide); if (!soft || calm()) { Object.assign(view, to); return redraw(); }
      const from = { k: view.k, x: view.x, y: view.y }, t0 = performance.now(), tick = n => { const w = Math.min(1, (n - t0) / 190), e = 1 - Math.pow(1 - w, 3); ["k", "x", "y"].forEach(q => { view[q] = from[q] + (to[q] - from[q]) * e; }); draw(); if (w < 1) glide = requestAnimationFrame(tick); }; glide = requestAnimationFrame(tick);
    }
    const nudge = () => { sheetH = sheetH === 0 ? null : 0; layout(); };
    { let g = null; const down = e => { if (wide || e.target.closest("button")) return; g = { y: e.clientY, h: sheetPx, m: false }; e.currentTarget.setPointerCapture(e.pointerId); }, move = e => { if (!g) return; const d = g.y - e.clientY; if (!g.m && Math.abs(d) < 5) return; g.m = true; sheetH = Math.max(1, g.h + d); layout(); }, up = e => { if (!g) return; const tap = !g.m && e.type === "pointerup"; g = null; if (tap && e.currentTarget === grip) nudge(); };
      [grip, title].forEach(n => { n.addEventListener("pointerdown", down); n.addEventListener("pointermove", move); n.addEventListener("pointerup", up); n.addEventListener("pointercancel", up); });
      grip.addEventListener("keydown", e => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); sheetH = Math.max(1, sheetPx + (e.key === "ArrowUp" ? 40 : -40)); layout(); } if (e.key === "Enter" || e.key === " ") { e.preventDefault(); nudge(); } }); }
    const blurField = () => { const a = root.getRootNode().activeElement; if (a && a.blur) a.blur(); }, isText = n => n && n.matches && n.matches("input:not([type=range]):not([type=color]):not([type=file])");
    body.addEventListener("focusin", e => { if (isText(e.target)) { typing = true; layout(); setTimeout(() => { if (e.target && e.target.isConnected) e.target.scrollIntoView({ block: "nearest" }); }, 60); } });
    body.addEventListener("focusout", () => { if (typing) setTimeout(() => { if (isText(root.getRootNode().activeElement)) return; typing = false; if (p) layout(); }, 0); });
    body.addEventListener("keydown", e => { if (e.key === "Enter" && isText(e.target)) { e.preventDefault(); e.target.blur(); } });

    /* ---------- drawing ---------- */
    const dpr = () => Math.min(3, window.devicePixelRatio || 1), sx = x => x * view.k + view.x, sy = y => y * view.k + view.y, cssVar = n => getComputedStyle(root).getPropertyValue(n).trim();
    let queued = false, inks = null;
    function redraw() { if (queued || !p) return; queued = true; requestAnimationFrame(() => { queued = false; draw(); }); }
    const line = (c, pts, col, w, dash) => { c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); };
    function photo(c, v, r) { // the part r of the photo, through view v
      const q = img.work.width / p.image.w, x = r.x * v.k + v.x, y = r.y * v.k + v.y, w = r.w * v.k, h = r.h * v.k;
      if (p.cuts.length || img.sel.own) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = "#fff"; c.fillRect(x, y, w, h); c.fillStyle = "#D5DAD8"; const n = 9, x0 = Math.max(0, Math.floor(-x / n)), y0 = Math.max(0, Math.floor(-y / n)); for (let j = y0; j * n < h && j * n + y < cv.clientHeight; j++) for (let i = x0 + (x0 + j) % 2; i * n < w && i * n + x < cv.clientWidth; i += 2) c.fillRect(x + i * n, y + j * n, n, n); c.restore(); }
      c.imageSmoothingEnabled = v.k * dpr() / q < 3; c.imageSmoothingQuality = "high"; c.drawImage(img.shown, r.x * q, r.y * q, r.w * q, r.h * q, x, y, w, h);
      const o = overlay(); if (o) { const s = img.sel.q; c.imageSmoothingEnabled = false; c.drawImage(o, r.x * s, r.y * s, r.w * s, r.h * s, x, y, w, h); } c.imageSmoothingEnabled = true;
    }
    function shapes(c, v, k) { const t = p.tool, e = !ready(); c.save(); c.translate(v.x, v.y); c.scale(v.k, v.k); if (t === "crop") c.globalAlpha = 1; paint(c, E.scene(p, 1 / k, measure, { shapes: !e && t !== "cut", bar: !e && t !== "crop" && t !== "cut" })); if (stroke) { c.beginPath(); stroke.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.lineCap = c.lineJoin = "round"; c.strokeStyle = E.opposite(p.color); c.lineWidth = 5 / view.k; c.stroke(); c.strokeStyle = p.color; c.lineWidth = 2.5 / view.k; c.stroke(); } c.restore(); }
    let stroke = null;
    const GLYPH = new Path2D(I.move);
    function knob(c, x, y, held) { c.beginPath(); c.arc(x, y, 13, 0, 7); c.fillStyle = held ? "#9AA5A1" : "#FFFFFF"; c.fill(); c.lineWidth = 2; c.strokeStyle = "#16201C"; c.stroke(); c.save(); c.translate(x, y); c.scale(0.72, 0.72); c.translate(-12, -12); c.lineWidth = 2.3; c.lineCap = c.lineJoin = "round"; c.stroke(GLYPH); c.restore(); }
    function refLine(c, handles) {
      const l = p.scale.line, a = [sx(l.x1), sy(l.y1)], b = [sx(l.x2), sy(l.y2)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d; c.lineCap = "round";
      [["#FFFFFF", 5], ["#16201C", 2.2]].forEach(s => { line(c, [a, b], s[0], s[1]); [a, b].forEach(q => line(c, [[q[0] - uy * 8, q[1] + ux * 8], [q[0] + uy * 8, q[1] - ux * 8]], s[0], s[1])); });
      if (handles) E.lineHandles(l, 1 / view.k).forEach(h => knob(c, sx(h.hx), sy(h.hy), grab && grab.id === h.id)); c.lineCap = "butt";
      const t = p.scale.length ? E.fmt(p.scale.length, p.scale.src === "draw" ? 6 : 4) + " " + p.scale.unit : "– " + p.scale.unit; c.font = fontOf(14); const w = c.measureText(t).width + 18; let nx = -uy, ny = ux; if (ny > 0 || (Math.abs(ny) < 0.02 && nx > 0)) { nx = -nx; ny = -ny; } const m = Math.abs(nx) * w / 2 + Math.abs(ny) * 14 + 10, s = seen(), x = E.clamp((a[0] + b[0]) / 2 + nx * m, w / 2 + 6, Math.max(w / 2 + 6, s.w - w / 2 - 6)), y = E.clamp((a[1] + b[1]) / 2 + ny * m, 20, Math.max(20, s.h - 20));
      c.beginPath(); c.roundRect(x - w / 2, y - 14, w, 28, 8); c.fillStyle = "#FFFFFF"; c.fill(); c.lineWidth = 1.6; c.strokeStyle = "#16201C"; c.stroke(); c.fillStyle = "#16201C"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, x, y + 0.5);
    }
    function frame(c, r) { // the crop frame: grid, corners and edges
      const x = sx(r.x), y = sy(r.y), w = r.w * view.k, h = r.h * view.k; [1 / 3, 2 / 3].forEach(t => { [["rgba(0,0,0,.4)", 2.4], ["rgba(255,255,255,.85)", 1]].forEach(s => { line(c, [[x + w * t, y], [x + w * t, y + h]], s[0], s[1]); line(c, [[x, y + h * t], [x + w, y + h * t]], s[0], s[1]); }); }); line(c, [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], "#fff", 1.6);
      const L = Math.min(22, w / 4, h / 4); c.lineCap = "round"; [["#16201C", 7], ["#fff", 4.5]].forEach(s => { [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(k => line(c, [[k[0] + k[2] * L, k[1]], [k[0], k[1]], [k[0], k[1] + k[3] * L]], s[0], s[1])); [[x + w / 2, y, 1, 0], [x + w / 2, y + h, 1, 0], [x, y + h / 2, 0, 1], [x + w, y + h / 2, 0, 1]].forEach(k => line(c, [[k[0] - k[2] * 13, k[1] - k[3] * 13], [k[0] + k[2] * 13, k[1] + k[3] * 13]], s[0], s[1])); }); c.lineCap = "butt";
    }
    function draw() {
      if (!p || !img || screen !== "edit" || !stage.isConnected) return; const W = stage.clientWidth, H = stage.clientHeight, d = dpr(), c = c2; if (!W || !H) return;
      if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); } if (!inks) inks = { bg: cssVar("--bg"), grid: cssVar("--grid"), line: cssVar("--line") };
      c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = inks.bg; c.fillRect(0, 0, W, H); const g = 22, ox = ((view.x % g) + g) % g, oy = ((view.y % g) + g) % g; c.strokeStyle = inks.grid; c.lineWidth = 1; c.beginPath(); for (let x = ox; x < W; x += g) { c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, H); } for (let y = oy; y < H; y += g) { c.moveTo(0, Math.round(y) + 0.5); c.lineTo(W, Math.round(y) + 0.5); } c.stroke();
      const r = area(), v = { k: view.k, x: view.x, y: view.y }; photo(c, v, r); c.strokeStyle = inks.line; c.lineWidth = 1; c.strokeRect(sx(r.x) - 0.5, sy(r.y) - 0.5, r.w * view.k + 1, r.h * view.k + 1); shapes(c, v, view.k);
      if (p.tool === "crop" && crop) { const q = crop.r; c.fillStyle = "rgba(16,20,19,.68)"; c.beginPath(); c.rect(sx(r.x), sy(r.y), r.w * view.k, r.h * view.k); c.rect(sx(q.x), sy(q.y), q.w * view.k, q.h * view.k); c.fill("evenodd"); frame(c, q); }
      if (!ready() && p.scale.mode === "draw") refLine(c, true);
      const a = p.tool === "measure" && p.show && act1(); if (a) E.handles(a, 1 / view.k).forEach(h => knob(c, sx(h.hx), sy(h.hy), grab && grab.id === h.id));
      const on = !!(grab && grab.x != null); fLeft.style.opacity = fRight.style.opacity = on ? 0 : 1; if (on) lens(c);
    }
    // While a handle is held: a magnifier in a corner the finger is not in, and hairlines right across the stage.
    function lens(c) {
      const s = seen(), X = sx(grab.x), Y = sy(grab.y), S = Math.min(112, s.h * 0.55), k = Math.max(view.k * 2.6, Math.min(6, view.k * 6)); line(c, [[0, Y], [s.w, Y]], "rgba(255,255,255,.75)", 2.4); line(c, [[X, 0], [X, s.h]], "rgba(255,255,255,.75)", 2.4); line(c, [[0, Y], [s.w, Y]], "#16201C", 0.9); line(c, [[X, 0], [X, s.h]], "#16201C", 0.9);
      const near = (x, y) => grab.fx > x - 34 && grab.fx < x + S + 34 && grab.fy > y - 34 && grab.fy < y + S + 34, spots = [[10, s.h - S - 10], [10, 10], [s.w - S - 10, s.h - S - 10], [s.w - S - 10, 10]], [x, y] = spots.find(q => !near(q[0], q[1])) || spots[1];
      c.save(); c.beginPath(); c.roundRect(x, y, S, S, 18); c.clip(); c.fillStyle = inks.bg; c.fillRect(x, y, S, S); const v = { k, x: x + S / 2 - grab.x * k, y: y + S / 2 - grab.y * k }, r = area(), h = S / 2 / k, b = { x: Math.max(r.x, grab.x - h), y: Math.max(r.y, grab.y - h) }; b.w = Math.min(r.x + r.w, grab.x + h) - b.x; b.h = Math.min(r.y + r.h, grab.y + h) - b.y; if (b.w > 0 && b.h > 0) photo(c, v, b);
      [["#fff", 3], ["#C62828", 1.3]].forEach(q => { line(c, [[x, y + S / 2], [x + S, y + S / 2]], q[0], q[1]); line(c, [[x + S / 2, y], [x + S / 2, y + S]], q[0], q[1]); }); c.restore(); c.beginPath(); c.roundRect(x, y, S, S, 18); c.lineWidth = 5; c.strokeStyle = "#fff"; c.stroke(); c.lineWidth = 2; c.strokeStyle = "#16201C"; c.stroke();
    }

    /* ---------- touch and mouse on the stage ---------- */
    const pts = new Map(); let act = null, pinch = null, lastTap = null;
    const at = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return { sx: x, sy: y, x: (x - view.x) / view.k, y: (y - view.y) / view.k }; };
    const nearest = (list, q, max) => { let b = null; list.forEach(h => { const d = Math.min(Math.hypot(sx(h.hx) - q.sx, sy(h.hy) - q.sy), Math.hypot(sx(h.x) - q.sx, sy(h.y) - q.sy) + 6); if (d <= max && (!b || d < b.d)) b = { h, d }; }); return b && b.h; };
    const pan = extra => { const v = { x: view.x, y: view.y }; return Object.assign({ move: (q, dx, dy) => { view.auto = false; view.x = v.x + dx * view.k; view.y = v.y + dy * view.k; }, still: true }, extra); };
    const within = (x, y) => { const v = area(); return { x: E.clamp(x, v.x, v.x + v.w), y: E.clamp(y, v.y, v.y + v.h) }; };
    const track = (h, q, set) => { buzz(6); grab = { id: h.id }; return { move: (m, dx, dy) => { const t = within(h.x + dx, h.y + dy); set(t); Object.assign(grab, { x: t.x, y: t.y, fx: m.sx, fy: m.sy }); } }; };
    const dropColour = (q, f) => { const s = img.sel, v = E.visible(p); if (q.x < v.x || q.y < v.y || q.x >= v.x + v.w || q.y >= v.y + v.h) return toast("Tap inside the photo."); const i = E.clamp(Math.floor(q.y * s.q), 0, s.h - 1) * s.w + E.clamp(Math.floor(q.x * s.q), 0, s.w - 1); if (s.alpha && s.alpha[i] < 128) return toast("There is nothing left at that spot."); f([s.data[i * 4], s.data[i * 4 + 1], s.data[i * 4 + 2]]); };
    const START = {
      set(q) {
        if (p.scale.mode !== "draw") return pan(); const l0 = Object.assign({}, p.scale.line), h = nearest(E.lineHandles(l0, 1 / view.k), q, 27);
        if (h) return track(h, q, t => E.moveRef(p, h.id === "a" ? { x1: t.x, y1: t.y, x2: l0.x2, y2: l0.y2 } : { x1: l0.x1, y1: l0.y1, x2: t.x, y2: t.y }));
        if (E.hit({ kind: "line", ...l0 }, q.x, q.y, 14 / view.k) != null) return { move: (m, dx, dy) => { const v = area(), b = E.bounds({ kind: "line", ...l0 }), x = E.clamp(dx, v.x - b.x, v.x + v.w - b.x - b.w), y = E.clamp(dy, v.y - b.y, v.y + v.h - b.y - b.h); E.moveRef(p, { x1: l0.x1 + x, y1: l0.y1 + y, x2: l0.x2 + x, y2: l0.y2 + y }); } };
        return pan();
      },
      scale: () => pan(),
      measure(q) {
        if (!p.show) return pan(); const a = act1();
        if (kind === "colour") return pan({ tap: () => tapColour(q) });
        if (kind === "free" && armed) return { move: m => { const t = within(m.x, m.y); if (!stroke) { const f = within(q.x, q.y); stroke = [[f.x, f.y]]; } stroke.push([t.x, t.y]); }, end: endStroke, tap: () => { const s = under(q); if (s) pickShape(s.id); } };
        const h = a && nearest(E.handles(a, 1 / view.k), q, 27), s0 = a && E.copy(a);
        if (h) return track(h, q, t => { delete a.fresh; if (a.kind === "line") Object.assign(a, h.id === "a" ? { x1: t.x, y1: t.y } : { x2: t.x, y2: t.y }); else Object.assign(a, E.cornerRect(s0, h.id, t.x, t.y)); live(a); });
        if (a && a.kind !== "colour" && E.hit(a, q.x, q.y, 14 / view.k) != null) return { move: (m, dx, dy) => { const v = area(), b = E.bounds(s0), n = E.copy(s0); E.moveShape(n, E.clamp(dx, v.x - b.x - b.w / 2, v.x + v.w - b.x - b.w / 2), E.clamp(dy, v.y - b.y - b.h / 2, v.y + v.h - b.y - b.h / 2)); delete n.fresh; Object.assign(a, n); delete a.fresh; }, tap: () => { const s = under(q, a); if (s) pickShape(s.id); } };
        return pan({ tap: () => { const s = under(q); if (s) pickShape(s.id); else return true; } });
      },
      crop(q) {
        const r0 = Object.assign({}, crop.r), lim = area(), edge = E.rectHandles(r0).map(h => Object.assign(h, { hx: h.x, hy: h.y })), n = nearest(edge, q, 26), tolr = 16 / view.k; let id = n && n.id;
        if (!id) { const inY = q.y > r0.y && q.y < r0.y + r0.h, inX = q.x > r0.x && q.x < r0.x + r0.w; if (inY && Math.abs(q.x - r0.x) < tolr) id = "w"; else if (inY && Math.abs(q.x - r0.x - r0.w) < tolr) id = "e"; else if (inX && Math.abs(q.y - r0.y) < tolr) id = "n"; else if (inX && Math.abs(q.y - r0.y - r0.h) < tolr) id = "s"; }
        if (id) { const h = edge.find(k => k.id === id); return { move: (m, dx, dy) => { crop.r = E.resizeRect(r0, id, h.x + dx, h.y + dy, lim, Math.min(16, lim.w, lim.h)); }, end: () => render() }; }
        if (q.x > r0.x && q.x < r0.x + r0.w && q.y > r0.y && q.y < r0.y + r0.h) return { move: (m, dx, dy) => { crop.r = { x: E.clamp(r0.x + dx, lim.x, lim.x + lim.w - r0.w), y: E.clamp(r0.y + dy, lim.y, lim.y + lim.h - r0.h), w: r0.w, h: r0.h }; }, end: () => render(), tap: () => true };
        return pan();
      },
      cut: q => pan({ tap: () => dropColour(q, async rgb => { cut = { x: q.x, y: q.y, rgb, tol: cut ? cut.tol : 15, joined: cut ? cut.joined : true, feather: cut ? cut.feather : 1 }; buzz(); render(); await lab(); redraw(); }) })
    };
    const under = (q, not) => { let b = null; p.shapes.forEach(s => { if (s === not) return; const d = E.hit(s, q.x, q.y, 14 / view.k); if (d == null) return; const z = E.bounds(s), size = s.kind === "line" ? 0 : z.w * z.h; if (!b || size <= b.size) b = { s, size }; }); return b && b.s; };
    function tapColour(q) {
      dropColour(q, async rgb => { let s = act1(); if (!s || s.kind !== "colour" || armed) { s = E.newShape("colour", { tol }); p.shapes.push(s); active = s.id; armed = false; } Object.assign(s, { x: q.x, y: q.y, rgb }); buzz(); const o = p; render(); if (await lab() && p === o && shape(s.id)) { count(s); changed(); render(); redraw(); } });
    }
    function endStroke() {
      const raw = stroke; stroke = null; if (!raw) return; const o = E.smooth(raw, 1.5 / view.k); const b = o.length > 4 && E.bounds({ kind: "free", pts: o }); if (!b || b.w * view.k < 6 || b.h * view.k < 6) return toast("Draw all the way around the object.");
      const s = E.newShape("free", { pts: o }); p.shapes.push(s); active = s.id; armed = true; buzz(12); changed(); render(); const l = body.querySelector(".pm-item.on"); if (l) l.scrollIntoView({ block: "nearest" });
    }
    const undoAct = () => { if (act && act.moved && !act.g.still) { Object.assign(p, JSON.parse(act.snap)); if (act.crop) crop.r = act.crop; } stroke = null; grab = null; act = null; };
    cv.addEventListener("pointerdown", e => {
      if (e.button || !p || !img) return; if (typing) blurField(); if (pad) closePad(); cancelAnimationFrame(glide); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ }
      const q = at(e); pts.set(e.pointerId, q);
      if (pts.size === 1) { act = { q, snap: JSON.stringify(p), crop: crop && Object.assign({}, crop.r), moved: false }; act.g = START[!ready() ? "set" : p.tool](q); redraw(); }
      else if (pts.size === 2) { undoAct(); const [a, b] = Array.from(pts.values()), m = { sx: (a.sx + b.sx) / 2, sy: (a.sy + b.sy) / 2 }; pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1, k: view.k, x: (m.sx - view.x) / view.k, y: (m.sy - view.y) / view.k }; if (p.tool === "measure") render(); redraw(); }
    });
    const limitK = k => E.clamp(k, fitK * 0.4, Math.max(12, fitK * 8));
    cv.addEventListener("pointermove", e => {
      if (!pts.has(e.pointerId) || !p) return; const q = at(e); pts.set(e.pointerId, q);
      if (pinch && pts.size >= 2) { const [a, b] = Array.from(pts.values()); view.auto = false; view.k = limitK(pinch.k * Math.hypot(a.sx - b.sx, a.sy - b.sy) / pinch.d); view.x = (a.sx + b.sx) / 2 - pinch.x * view.k; view.y = (a.sy + b.sy) / 2 - pinch.y * view.k; return redraw(); }
      if (!act) return; if (!act.moved && Math.hypot(q.sx - act.q.sx, q.sy - act.q.sy) < 5) return; act.moved = true; const v = act.g.still ? act.v || (act.v = view.k) : view.k; act.g.move(q, (q.sx - act.q.sx) / v, (q.sy - act.q.sy) / v); redraw();
    });
    const lift = e => {
      if (!pts.has(e.pointerId)) return; const q = at(e); pts.delete(e.pointerId); if (!p) return; if (pinch) { if (pts.size < 2) { pinch = null; act = null; } return redraw(); } if (!act) return; if (e.type === "pointercancel") { undoAct(); render(); return redraw(); }
      const a = act, g = a.g, now = Date.now(), held = !!grab; act = null; grab = null; let empty = false;
      if (a.moved) { if (g.end) g.end(q); } else empty = g.tap ? g.tap(q) !== false && p.tool !== "measure" || !under(q) : true;
      if (!a.moved && !held) { if (lastTap && now - lastTap.t < 320 && Math.hypot(lastTap.x - q.sx, lastTap.y - q.sy) < 24 && empty) { view.auto = true; fit(true); } lastTap = { t: now, x: q.sx, y: q.sy }; }
      if (p) { if (!g.still && a.moved) { changed(); render(); } redraw(); }
    };
    cv.addEventListener("mousedown", e => e.preventDefault()); cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift); cv.addEventListener("contextmenu", e => e.preventDefault());
    cv.addEventListener("wheel", e => { e.preventDefault(); if (!p) return; const q = at(e), k = limitK(view.k * Math.exp(-e.deltaY * 0.0015)); cancelAnimationFrame(glide); view.auto = false; view.x = q.sx - q.x * k; view.y = q.sy - q.y * k; view.k = k; redraw(); }, { passive: false });
    const onkey = e => {
      if (dead || !root.isConnected || !root.clientWidth) return; // hidden behind another tool: leave its keys alone
      const t = e.composedPath()[0], k = e.key, m = e.ctrlKey || e.metaKey;
      if (k === "Escape") { if (layers.length) layers[layers.length - 1].close(null); else if (pad) closePad(); else if (typing) blurField(); return; }
      if (!p || layers.length || isText(t)) return;
      if (pad && !m) { const n = /^\d$/.test(k) ? k : k === "." || k === "," ? "." : k === "Backspace" ? "back" : k === "-" ? "neg" : k === "e" || k === "E" ? "exp" : null; if (n) { e.preventDefault(); return press(n); } if (k === "Enter") { e.preventDefault(); return closePad(); } }
      if (m && k.toLowerCase() === "z") { e.preventDefault(); travel(e.shiftKey ? "redo" : "undo"); } else if (m && k.toLowerCase() === "y") { e.preventDefault(); travel("redo"); }
      else if (k === "Delete" && p.tool === "measure" && p.show && act1() && ready()) { e.preventDefault(); remove(active); }
      else if (k.startsWith("Arrow") && p.tool === "measure" && p.show && ready() && act1() && act1().kind !== "colour" && !(t.matches && t.matches("input,[role=separator]"))) { e.preventDefault(); const n = (e.shiftKey ? 10 : 1), a = act1(); E.moveShape(a, k === "ArrowLeft" ? -n : k === "ArrowRight" ? n : 0, k === "ArrowUp" ? -n : k === "ArrowDown" ? n : 0); delete a.fresh; changed(); }
    };
    window.addEventListener("keydown", onkey);

    /* ---------- export ---------- */
    function exportSheet() {
      closePad(); sheet("Export image", (s, close) => {
        const info = el("p", { class: "pm-hint" }), size = () => { const z = E.exportSize(p, p.out.scale); info.textContent = `${z.w} × ${z.h} pixels${z.capped ? ", the largest this tool makes safely on a phone" : p.out.scale === 1 ? ", the photo’s own size" : ""}.`; }, keep = (k, v) => { p.out[k] = v; size(); save(); }; size();
        s.append(el("div", { class: "pm-row" }, el("span", { class: "lab" }, "Size"), el("span", { class: "sp" }), seg("Size", [[1, "1×"], [2, "2×"]], p.out.scale, v => keep("scale", v))), info,
          ...[p.show && p.shapes.some(q => q.kind !== "colour") ? toggle("Include labels", p.out.labels, v => keep("labels", v)) : null, p.bar.on ? toggle("Include scale bar", p.out.bar, v => keep("bar", v)) : null, p.cuts.length || img.sel.own ? el("div", { class: "pm-row" }, el("span", { class: "lab" }, "Page"), el("span", { class: "sp" }), seg("Page", [[false, "Transparent"], [true, "White"]], p.out.white, v => keep("white", v))) : null].filter(Boolean),
          ...(p.show && p.shapes.some(q => q.fresh) ? [note("info", some(p.shapes.filter(q => q.fresh).length, "shape has", "shapes have") + " not been placed yet and will be left out.")] : []),
          el("button", { class: "pm-btn main wide", onclick: () => { close(); exportPNG(); } }, ic("save", 20), "Save picture"));
      });
    }
    // Paints from the original photo. Only two large bitmaps exist at once: the decoded photo and the picture itself.
    async function picture(scale) {
      const z = E.exportSize(p, scale), c = canvas(z.w, z.h), x = c.getContext("2d"), v = E.visible(p), kx = z.w / v.w, ky = z.h / v.h; let src = null, rough = false; if (!x) throw new Error("canvas");
      try { src = await decode(await store().get(K.b + p.image.key)); } catch (e) { rough = true; }
      x.setTransform(kx, 0, 0, ky, -v.x * kx, -v.y * ky); x.imageSmoothingQuality = "high"; x.drawImage(src || img.work, 0, 0, p.image.w, p.image.h); if (src) src.close();
      if (img.cut) { x.globalCompositeOperation = "destination-out"; x.drawImage(img.cut, 0, 0, p.image.w, p.image.h); } if (p.out.white) { x.globalCompositeOperation = "destination-over"; x.fillStyle = "#FFFFFF"; x.fillRect(v.x - 1, v.y - 1, v.w + 2, v.h + 2); } x.globalCompositeOperation = "source-over";
      paint(x, E.scene(p, E.exportUnit(p), measure, { labels: p.out.labels, bar: p.out.bar, placed: true })); const blob = await toBlob(c); free(c); if (!blob) throw new Error("too big"); return { blob, w: z.w, h: z.h, rough };
    }
    async function exportPNG() {
      if (busy || !p) return; busy = true; closePad(); wait(true, "Making the picture…"); await pause();
      try {
        let o; try { o = await picture(p.out.scale); } catch (e) { if (p.out.scale === 1) throw e; o = await picture(1); toast("There was not enough memory for that size, so this is 1×."); }
        wait(false); const how = await host("share")(o.blob, fileName(p.name) + ".png"); buzz(15); if (o.rough) toast("The original photo could not be read, so this uses the preview copy."); else if (how === "downloaded") toast(`Saved, ${o.w} × ${o.h} pixels.`);
      } catch (e) { if (!e || e.name !== "AbortError") ask({ title: "The picture could not be made", text: "Try size 1×, or close other apps and try again.", only: true }); }
      busy = false; wait(false);
    }

    /* ---------- theme, size, lifetime ---------- */
    const theme = () => { root.classList.toggle("pm-dark", document.documentElement.dataset.theme === "dark" || root.dataset.theme === "dark"); inks = null; redraw(); };
    const watch = new MutationObserver(theme); watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); watch.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    const size = new ResizeObserver(layout); size.observe(root); if (window.visualViewport) { visualViewport.addEventListener("resize", layout); visualViewport.addEventListener("scroll", layout); }
    const away = () => { if (document.visibilityState === "hidden" && p) { flush(); thumb(); } }; document.addEventListener("visibilitychange", away); window.addEventListener("pagehide", flush);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { widths.clear(); redraw(); });
    theme(); layout(); home();

    return root.measureTool = {
      back() { if (layers.length) { layers[layers.length - 1].close(null); return true; } if (pad) { closePad(); return true; } if (typing) { blurField(); return true; } if (screen === "edit" && p) { if (editing && p.scale.upp) { editing = false; render(true); fit(true); } else leave(); return true; } if (screen === "camera") { home2(); return true; } if (picked) { picked = null; home(); return true; } if (folder) { folder = null; home(); return true; } return false; },
      flush, project: () => p && E.copy(p), toScreen: (x, y) => { const r = cv.getBoundingClientRect(); return { x: r.left + sx(x), y: r.top + sy(y) }; },
      unmount() { dead = true; flush(); stopCam(); watch.disconnect(); size.disconnect(); window.removeEventListener("keydown", onkey); window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", away); if (window.visualViewport) { visualViewport.removeEventListener("resize", layout); visualViewport.removeEventListener("scroll", layout); } root.replaceChildren(); delete root.measureTool; }
    };
  }

  window.MeasureTool = { mount };
  const start = () => { const here = document.getElementById("measureRoot"); if (here) mount(here); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

window.BENCH_MEASURE_CSS = `
#measureRoot{--bg:#F2F2F0;--surface:#FFFFFF;--surface-2:#E7EBE9;--ink:#16201C;--muted:#5A6862;--line:#D2D9D6;--accent:#965A0B;--accent-ink:#FFFFFF;--accent-soft:#F5E6CC;--live:#25764A;--dead:#AE3434;--info:#2B5F8C;--g1:#2F7FB0;--g3:#3E9B5C;--g5:#C99A1E;--g6:#C24A84;--g14:#2A8CA6;--r:16px;--edge:var(--ink);--step:var(--g1);--grid:#E3E6E3;--top:env(safe-area-inset-top,0px);--bot:env(safe-area-inset-bottom,0px);--kb:0px;--step-soft:color-mix(in srgb,var(--step) 15%,var(--surface));--step-ink:color-mix(in srgb,var(--step) 62%,var(--ink))}
:root[data-theme="dark"] #measureRoot,#measureRoot[data-theme="dark"],#measureRoot.pm-dark{--bg:#0A0A0A;--surface:#161616;--surface-2:#222222;--ink:#EDEDED;--muted:#A3A3A3;--line:#303030;--accent:#E2A048;--accent-ink:#1A1206;--accent-soft:#2E2416;--live:#5CBF89;--dead:#EF7B7B;--info:#7EB3E0;--edge:#6B6B6B;--grid:#1B1B1B;color-scheme:dark}
#measureRoot{position:fixed;inset:0;overflow:hidden;background:var(--bg);color:var(--ink);font:500 16px/1.35 Figtree,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%;user-select:none;-webkit-user-select:none;text-align:left;outline:none}
#measureRoot *,#measureRoot *::before,#measureRoot *::after{box-sizing:border-box}
#measureRoot [hidden]{display:none!important}
#measureRoot button,#measureRoot input,#measureRoot select{font:inherit;color:inherit;margin:0;letter-spacing:inherit}
#measureRoot button{background:none;border:0;padding:0;cursor:pointer;touch-action:manipulation}
#measureRoot button:disabled{cursor:default}
#measureRoot :focus-visible{outline:3px solid var(--info);outline-offset:2px}
#measureRoot svg{display:block;flex:none}
#measureRoot h1,#measureRoot h2,#measureRoot p{margin:0}
#measureRoot .pm-app{position:absolute;inset:0 0 var(--kb) 0;display:flex;flex-direction:column}

/* header */
#measureRoot .pm-head h1{flex:1;min-width:0;font-size:18px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:9px}
#measureRoot .pm-head h1 span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#measureRoot .pm-ib{width:44px;height:44px;flex:none;display:grid;place-items:center;border-radius:12px;border:2px solid var(--edge);background:var(--surface)}
#measureRoot .pm-ib.soft{border-color:transparent;background:none}
#measureRoot .pm-ib:active,#measureRoot .pm-btn:active{transform:translateY(1px)}
#measureRoot .pm-ib.red,#measureRoot .pm-red{color:var(--dead)}

/* buttons */
#measureRoot .pm-btn{min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:8px 14px;border-radius:13px;border:2px solid var(--edge);background:var(--surface);font-size:15px;font-weight:600;line-height:1.2;text-align:center}
#measureRoot .pm-btn.main{background:var(--accent);color:var(--accent-ink)}
#measureRoot .pm-btn.danger{background:var(--dead);color:var(--surface)}
#measureRoot .pm-btn.wide{width:100%}
#measureRoot .pm-btn:disabled{opacity:.45}
#measureRoot .pm-btn.text{border-color:transparent;background:none;color:var(--info);padding:8px 6px}
#measureRoot .pm-btn.text.pm-red{color:var(--dead)}
#measureRoot .pm-btn[aria-pressed="true"]{background:var(--step-soft)}

/* home */
#measureRoot .pm-home{flex:1;overflow:auto;padding:14px 14px calc(24px + var(--bot));overscroll-behavior:contain}
#measureRoot .pm-home>div{max-width:980px;margin:0 auto}
#measureRoot .pm-new{display:flex;gap:10px}
#measureRoot .pm-new .main{flex:1;min-height:50px;font-size:16px}
#measureRoot .pm-new .pm-ib{width:50px;height:50px;border-radius:13px}
#measureRoot .pm-empty{text-align:center;padding:44px 0 18px}
#measureRoot .pm-empty svg{margin:0 auto 14px}
#measureRoot .pm-empty h2{font-size:19px;font-weight:700}
#measureRoot .pm-empty p{color:var(--muted);margin-top:4px}
#measureRoot .pm-eg{position:relative;width:100%;min-height:56px;border:2px dashed var(--muted);border-radius:var(--r);background:var(--surface);font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px}
#measureRoot .pm-eg i{position:absolute;right:14px;top:-13px;font-style:normal;font-size:13px;font-weight:600;padding:2px 10px;border-radius:99px;border:2px solid var(--edge);background:var(--accent-soft)}

/* camera */
#measureRoot .pm-cam{flex:1;position:relative;background:#101413;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px 28px calc(24px + var(--bot));text-align:center;overflow:auto}
#measureRoot .pm-cam video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
#measureRoot .pm-cam p{max-width:300px}
#measureRoot .pm-cam .pm-btn{border-color:#fff}
#measureRoot .pm-cam .link{color:#fff;text-decoration:underline;text-underline-offset:4px;min-height:44px;padding:0 12px;font-weight:600}
#measureRoot .pm-cam .bar{position:absolute;left:0;right:0;bottom:0;padding:12px 14px calc(14px + var(--bot));display:flex;align-items:center;justify-content:space-between;background:rgba(0,0,0,.55)}
#measureRoot .pm-shut{width:68px;height:68px;border-radius:50%;background:#fff;border:5px solid #101413;box-shadow:0 0 0 3px #fff}
#measureRoot .pm-shut:disabled{opacity:.4}
#measureRoot .pm-cam .bar .link{width:112px;padding:0;font-size:14px}

/* editor */
#measureRoot .pm-edit{flex:1;position:relative;overflow:hidden;min-height:0}
#measureRoot .pm-stage{position:absolute;inset:0;touch-action:none;overflow:hidden}
#measureRoot .pm-stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#measureRoot .pm-float{position:absolute;display:flex;gap:8px;z-index:2}
#measureRoot .pm-float .pm-ib{box-shadow:0 1px 4px rgba(0,0,0,.18)}
#measureRoot .pm-busy{position:absolute;inset:0;display:grid;place-items:center;font-weight:600;color:var(--muted);pointer-events:none}
#measureRoot .pm-sheet{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;z-index:3;pointer-events:none}
#measureRoot .pm-grip{position:relative;height:22px;flex:none;touch-action:none;cursor:grab;display:grid;place-items:center}
#measureRoot .pm-grip::before{content:"";position:absolute;left:0;right:0;top:-11px;height:44px;margin:0 auto;width:120px}
#measureRoot .pm-grip::after{content:"";width:86px;height:24px;margin-bottom:-4px;border:2px solid var(--edge);border-bottom:0;border-radius:12px 12px 0 0;background:linear-gradient(var(--edge),var(--edge)) center 7px/24px 2px no-repeat,linear-gradient(var(--edge),var(--edge)) center 12px/24px 2px no-repeat,var(--surface)}
#measureRoot .pm-grip::before,#measureRoot .pm-grip::after,#measureRoot .pm-pane{pointer-events:auto}
#measureRoot .pm-pane{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--bg);border:2px solid var(--edge);border-width:2px 0 0;border-radius:18px 18px 0 0;overflow:hidden}
#measureRoot .pm-title{flex:none;display:flex;align-items:center;gap:11px;min-height:58px;padding:6px 10px 6px 14px;background:var(--step-soft);border-bottom:2px solid var(--step);touch-action:none}
#measureRoot .pm-title>svg{color:var(--step-ink)}
#measureRoot .pm-title div{flex:1;min-width:0}
#measureRoot .pm-title small{font-size:13px;color:var(--muted);font-weight:600;margin-left:6px}
#measureRoot .pm-title p{font-size:14px;color:var(--muted);line-height:1.25}
#measureRoot .pm-body{flex:1;min-height:0;overflow:auto;padding:12px 14px 16px;overscroll-behavior:contain;display:flex;flex-direction:column;gap:12px}
#measureRoot .pm-body>*{flex:none}

/* rows and controls */
#measureRoot .pm-row{display:flex;align-items:center;gap:10px;min-height:44px}
#measureRoot .pm-row>.lab{font-size:15px;font-weight:600;display:flex;align-items:center;gap:7px}
#measureRoot .pm-row .sp{flex:1}
#measureRoot .pm-sl{display:grid;grid-template-columns:112px 1fr 62px;align-items:center;gap:8px;min-height:44px}
#measureRoot .pm-sl .lab{font-size:15px;font-weight:600;display:flex;align-items:center;gap:7px;min-height:44px;touch-action:manipulation}
#measureRoot .pm-sl.b{grid-template-columns:112px 1fr 52px 44px}
#measureRoot input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:44px;background:none;touch-action:pan-y;cursor:pointer}
#measureRoot input[type=range]::-webkit-slider-runnable-track{height:10px;border-radius:9px;border:2px solid var(--edge);background:linear-gradient(90deg,var(--step) var(--p,50%),var(--surface-2) var(--p,50%))}
#measureRoot input[type=range]::-moz-range-track{height:8px;border-radius:9px;border:2px solid var(--edge);background:linear-gradient(90deg,var(--step) var(--p,50%),var(--surface-2) var(--p,50%))}
#measureRoot input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:28px;margin-top:-11px;border-radius:8px;border:2px solid var(--edge);background:var(--surface)}
#measureRoot input[type=range]::-moz-range-thumb{width:16px;height:24px;border-radius:8px;border:2px solid var(--edge);background:var(--surface)}
#measureRoot input[type=range]:focus-visible{outline-offset:-6px;border-radius:12px}
#measureRoot .pm-val{width:100%;height:44px;border:0;background:none;text-align:right;font-weight:600;font-size:15px;font-variant-numeric:tabular-nums;padding:0 2px;user-select:text;-webkit-user-select:text}
#measureRoot .pm-val:focus,#measureRoot .pm-in:focus{outline:2px solid var(--step);outline-offset:-2px;border-radius:10px}
#measureRoot .pm-sw{width:52px;height:44px;display:grid;place-items:center;flex:none}
#measureRoot .pm-sw i{width:52px;height:30px;border-radius:99px;border:2px solid var(--edge);background:var(--surface-2);position:relative;transition:background .15s}
#measureRoot .pm-sw i::after{content:"";position:absolute;left:2px;top:2px;width:22px;height:22px;border-radius:50%;border:2px solid var(--edge);background:var(--surface);transition:left .15s}
#measureRoot .pm-sw[aria-checked="true"] i{background:var(--step)}
#measureRoot .pm-sw[aria-checked="true"] i::after{left:24px}
#measureRoot .pm-seg{display:flex;gap:6px}
#measureRoot .pm-seg button{min-width:48px;height:44px;padding:0 10px;border-radius:12px;border:2px solid var(--line);background:var(--surface);display:grid;place-items:center;font-weight:600;font-size:15px}
#measureRoot .pm-seg button[aria-pressed="true"],#measureRoot .pm-b[aria-pressed="true"]{border-color:var(--edge);background:var(--step-soft);color:var(--step-ink)}
#measureRoot .pm-b{width:44px;height:44px;border-radius:12px;border:2px solid var(--line);background:var(--surface);font-weight:700}
#measureRoot .pm-in{width:100%;height:46px;border:2px solid var(--edge);border-radius:12px;background:var(--surface);padding:0 12px;font-weight:600;user-select:text;-webkit-user-select:text}
#measureRoot .pm-in::placeholder{color:var(--muted);font-weight:500;opacity:1}
#measureRoot .pm-sel{position:relative;display:block}
#measureRoot .pm-sel select{-webkit-appearance:none;appearance:none;width:100%;height:46px;border:2px solid var(--edge);border-radius:12px;background:var(--surface);padding:0 34px 0 12px;font-weight:600;text-overflow:ellipsis}
#measureRoot .pm-sel svg{position:absolute;right:9px;top:13px;pointer-events:none}
#measureRoot .pm-hint{font-size:14px;color:var(--muted)}
#measureRoot .pm-note{display:flex;gap:9px;font-size:14px;padding:10px 12px;border-radius:12px;background:var(--step-soft)}
#measureRoot .pm-note.warn{background:color-mix(in srgb,var(--dead) 13%,var(--surface))}
#measureRoot .pm-note svg{margin-top:1px}

#measureRoot .pm-add{min-height:50px;border:2px dashed var(--muted);border-radius:14px;color:var(--muted);font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px}
#measureRoot .pm-list{display:flex;flex-direction:column;gap:8px}

#measureRoot .pm-cap{display:block;font-size:13px;font-weight:600;color:var(--muted);margin-bottom:3px}
#measureRoot .pm-swatch{width:44px;height:44px;border-radius:12px;border:2px solid var(--edge);padding:4px;background:var(--surface)}
#measureRoot .pm-swatch i{display:block;width:100%;height:100%;border-radius:7px;box-shadow:inset 0 0 0 1px rgba(128,128,128,.5)}
#measureRoot .pm-pal{display:grid;grid-template-columns:repeat(5,44px);gap:8px}
#measureRoot .pm-pal .cust{position:relative;grid-column:1/-1;height:44px;border:2px solid var(--edge);border-radius:12px;display:grid;place-items:center;font-weight:600;font-size:15px}
#measureRoot .pm-pal .cust input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}

/* layer: menus, dialogs, sheets */
#measureRoot .pm-layer{position:absolute;inset:0 0 var(--kb) 0;z-index:20;background:rgba(0,0,0,.42);animation:pm-fade .14s}
#measureRoot .pm-layer.clear{background:none}
#measureRoot .pm-menu{position:absolute;min-width:216px;max-width:calc(100% - 20px);max-height:calc(100% - 20px);overflow:auto;background:var(--surface);border:2px solid var(--edge);border-radius:var(--r);padding:5px;box-shadow:0 8px 28px rgba(0,0,0,.25)}
#measureRoot .pm-menu.pad{padding:10px 14px}
#measureRoot .pm-menu>button{width:100%;min-height:46px;display:flex;align-items:center;gap:11px;padding:0 12px;border-radius:10px;font-weight:600;text-align:left}
#measureRoot .pm-menu>button:active{background:var(--surface-2)}
#measureRoot .pm-menu>small{display:block;padding:8px 12px 2px;color:var(--muted);font-weight:600;font-size:13px}
#measureRoot .pm-menu hr{border:0;border-top:2px solid var(--line);margin:4px 8px}
#measureRoot .pm-dlg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(360px,calc(100% - 32px));max-height:calc(100% - 24px);overflow:auto;background:var(--surface);border:2px solid var(--edge);border-radius:20px;padding:18px}
#measureRoot .pm-dlg h2{font-size:19px;font-weight:700}
#measureRoot .pm-dlg p{margin-top:6px;color:var(--muted)}
#measureRoot .pm-dlg .pm-in{margin-top:12px}
#measureRoot .pm-dlg .end{display:flex;gap:10px;margin-top:18px}
#measureRoot .pm-dlg .end>*{flex:1}
#measureRoot .pm-up{position:absolute;left:0;right:0;bottom:0;margin:0 auto;max-width:560px;max-height:min(88%,720px);display:flex;flex-direction:column;background:var(--bg);border:2px solid var(--edge);border-bottom:0;border-radius:20px 20px 0 0;animation:pm-up .2s ease-out}
#measureRoot .pm-up header{display:flex;align-items:center;gap:8px;padding:10px 10px 8px 16px}
#measureRoot .pm-up header h2{flex:1;font-size:18px;font-weight:700}
#measureRoot .pm-up .find{padding:0 16px 10px}
#measureRoot .pm-up .scroll{overflow:auto;padding:0 16px calc(18px + var(--bot));overscroll-behavior:contain;display:flex;flex-direction:column;gap:8px}
#measureRoot .pm-up .scroll>small{font-weight:700;color:var(--muted);font-size:14px;margin-top:6px}
#measureRoot .pm-pick{display:flex;align-items:stretch;border:2px solid var(--edge);border-radius:14px;background:var(--surface);flex:none}
#measureRoot .pm-pick>button:first-child{flex:1;min-width:0;text-align:left;padding:9px 13px;min-height:50px}
#measureRoot .pm-pick b{display:block;font-weight:600}
#measureRoot .pm-pick span{display:block;font-size:14px;color:var(--muted)}
#measureRoot .pm-pick .note{margin-top:4px;font-size:13px}
#measureRoot .pm-pick .pm-ib{align-self:center}
#measureRoot .pm-help{display:flex;flex-direction:column;gap:10px}
#measureRoot .pm-help b{display:block}
#measureRoot .pm-help span{color:var(--muted);font-size:15px}
#measureRoot .pm-toast{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--top) + 66px);max-width:calc(100% - 32px);width:max-content;background:var(--ink);color:var(--bg);font-weight:600;font-size:15px;padding:10px 16px;border-radius:14px;z-index:40;pointer-events:none;animation:pm-fade .15s}
@keyframes pm-fade{from{opacity:0}}
@keyframes pm-up{from{transform:translateY(40px);opacity:0}}

/* wide: the sheet becomes a side panel */
#measureRoot.pm-wide .pm-sheet{left:auto;top:0;width:398px}
#measureRoot.pm-wide .pm-grip{display:none}
#measureRoot.pm-wide .pm-pane{border-width:0 0 0 2px;border-radius:0}
#measureRoot.pm-wide .pm-title{touch-action:auto}
#measureRoot.pm-wide .pm-up{bottom:auto;top:50%;transform:translateY(-50%);animation:pm-fade .15s;border-bottom:2px solid var(--edge);border-radius:20px}

#measureRoot.pm-side .pm-toast{left:calc((100% - 398px) / 2);max-width:calc(100% - 430px)}


/* short: split screen */
#measureRoot.pm-short .pm-head{padding-top:calc(var(--top) + 3px);padding-bottom:3px}
#measureRoot.pm-short .pm-title{min-height:46px;padding-top:0;padding-bottom:0}
#measureRoot.pm-short .pm-title p{display:none}
#measureRoot.pm-short .pm-body{padding-top:6px;gap:6px}
@media (prefers-reduced-motion:reduce){
#measureRoot *,#measureRoot *::before,#measureRoot *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
/* folders, trash and selecting */
#measureRoot .pm-bin{position:relative}
#measureRoot .pm-bin i{position:absolute;right:-7px;top:-8px;min-width:24px;height:24px;padding:0 5px;border-radius:99px;background:var(--dead);color:var(--surface);border:2px solid var(--bg);font:700 13px/20px Figtree,system-ui,sans-serif;text-align:center}
#measureRoot .pm-in-folder{display:flex;align-items:center;gap:8px;margin-top:10px;min-height:44px}
#measureRoot .pm-in-folder b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
#measureRoot .pm-card .tick{position:absolute;right:8px;top:8px;width:30px;height:30px;border-radius:50%;border:2px solid var(--edge);background:var(--surface);display:grid;place-items:center;color:transparent}
#measureRoot .pm-card .open[aria-pressed="true"] .tick{background:var(--accent);color:var(--accent-ink)}
#measureRoot .pm-card:has(.open[aria-pressed="true"]){box-shadow:0 0 0 3px var(--accent)}
#measureRoot .pm-pickbar{flex:none;display:grid;grid-template-columns:1.2fr 1fr 1fr 1fr;gap:4px;padding:6px 10px calc(6px + var(--bot));background:var(--surface);border-top:2px solid var(--edge)}
#measureRoot .pm-pickbar button{min-height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:13px;font-weight:600;border-radius:12px}
#measureRoot .pm-pickbar button:disabled{opacity:.4}
#measureRoot .pm-pick>button[aria-pressed]{display:flex;align-items:center;gap:11px}
#measureRoot .pm-pick>button[aria-pressed] b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#measureRoot .pm-pick>button[aria-pressed="true"]{background:var(--accent-soft);border-radius:12px}
#measureRoot .pm-pick>.pic{width:54px;height:54px;object-fit:cover;border-radius:12px 0 0 12px;background:var(--surface-2);flex:none}
#measureRoot .pm-pick>.txt{flex:1;min-width:0;padding:6px 4px 6px 12px}
#measureRoot .pm-pick>.txt b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* Photo Measure's own parts */
#measureRoot{--step:var(--g14)}
#measureRoot .pm-head{flex:none;display:flex;align-items:center;gap:4px;padding:calc(var(--top) + 6px) 8px 6px;background:color-mix(in srgb,var(--g14) 14%,var(--surface));border-bottom:2px solid var(--edge);z-index:5}
#measureRoot .pm-head .name{max-width:100%;min-height:44px;min-width:44px;font-weight:700;display:block}
#measureRoot .pm-head .name span{display:block}
#measureRoot .pm-title b{font-size:17px;font-weight:700}
#measureRoot .pm-title{border-bottom:0;min-height:56px;padding:8px 14px}
#measureRoot .pm-title p{margin-top:1px}

/* cards */
#measureRoot .pm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:14px 12px;margin-top:16px}
#measureRoot .pm-card{position:relative;min-width:0}
#measureRoot .pm-card>.open{display:block;width:100%;text-align:left;border-radius:var(--r)}
#measureRoot .pm-card .pic{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:var(--surface-2);border:2px solid var(--edge);border-radius:var(--r)}
#measureRoot .pm-card .t{display:block;padding:5px 2px 0}
#measureRoot .pm-card b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;font-weight:600;font-size:14px;line-height:1.25}
#measureRoot .pm-card small{display:none;color:var(--muted);font-size:13px}
#measureRoot .pm-grid:not(.list) .pm-card>.pm-ib{position:absolute;right:0;top:0;background:none}
#measureRoot .pm-grid:not(.list) .pm-card>.pm-ib svg{width:30px;height:30px;padding:4px;border-radius:50%;background:var(--surface);border:2px solid var(--edge)}
#measureRoot .pm-grid:not(.list) .pm-card:has(.open[aria-pressed="true"]){box-shadow:none}
#measureRoot .pm-grid:not(.list) .open[aria-pressed="true"] .pic{outline:3px solid var(--accent);outline-offset:1px}
#measureRoot .pm-grid.list{grid-template-columns:1fr;gap:10px}
#measureRoot .list .pm-card{display:flex;align-items:center;background:var(--surface);border:2px solid var(--edge);border-radius:var(--r);overflow:hidden;padding-right:4px}
#measureRoot .list .open{display:flex;align-items:center;flex:1;min-width:0;border-radius:0}
#measureRoot .list .pic{width:64px;height:60px;aspect-ratio:auto;flex:none;border:0;border-radius:0}
#measureRoot .list .t{flex:1;min-width:0;padding:4px 8px 4px 13px}
#measureRoot .list small{display:block}
#measureRoot .list .tick{position:static!important;margin-right:8px}
#measureRoot .pm-item{border:2px solid var(--line);border-radius:14px;background:var(--surface)}
#measureRoot .pm-item.on{border-color:var(--edge);background:var(--step-soft)}
#measureRoot .pm-item .r{display:flex;align-items:center;padding-right:2px}
#measureRoot .pm-item .main{flex:1;min-width:0;min-height:52px;display:flex;align-items:center;gap:11px;padding:4px 4px 5px 12px;text-align:left}
#measureRoot .pm-item .main span{min-width:0}
#measureRoot .pm-item small{display:block;font-size:13px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#measureRoot .pm-item b{display:block;font-weight:700;font-size:16px;font-variant-numeric:tabular-nums;line-height:1.25}
#measureRoot .pm-item .nm{flex:1;padding:4px}
#measureRoot .pm-item .m{padding:0 12px 8px;border-top:1px solid var(--line)}
#measureRoot .pm-item .m .pm-note{margin-top:8px}
#measureRoot .pm-item .pm-btn.text{padding-left:0}
#measureRoot .pm-item .pm-row>.lab{font-size:14px}
#measureRoot .pm-item .chip{padding:6px 10px;gap:7px;font-variant-numeric:tabular-nums}
#measureRoot .pm-item .chip i{width:20px;height:20px;border-radius:50%;border:2px solid var(--edge)}
#measureRoot .pm-add{min-height:50px;width:100%;border:2px dashed var(--muted);border-radius:14px;color:var(--muted);font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;flex:none}

/* editor */
#measureRoot .pm-float{transition:opacity .1s}
#measureRoot .pm-out{border-radius:99px;padding:8px 16px 8px 13px;box-shadow:0 1px 5px rgba(0,0,0,.25)}
#measureRoot .pm-busy{inset:auto;left:50%;top:34%;transform:translate(-50%,-50%);display:block;padding:10px 16px;border-radius:14px;background:var(--surface);color:var(--ink);border:2px solid var(--edge);width:max-content;max-width:90%}
#measureRoot.pm-side .pm-busy{left:calc((100% - 398px) / 2)}
#measureRoot .pm-body{gap:10px;padding-top:2px;background:var(--step-soft)}
#measureRoot .pm-pane{background:var(--step-soft)}
#measureRoot .pm-sl{grid-template-columns:92px 1fr 52px}
#measureRoot .pm-foot{flex:none;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:8px 10px calc(8px + var(--bot));background:var(--surface);border-top:2px solid var(--edge)}
#measureRoot .pm-foot button{min-height:54px;min-width:0;border-radius:13px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:13px;font-weight:600;border:2px solid transparent}
#measureRoot .pm-foot button[aria-pressed="true"]{background:color-mix(in srgb,var(--g14) 74%,#000);color:#fff;border-color:var(--edge)}
#measureRoot .pm-seg.wide{display:grid;grid-template-columns:1fr 1fr}
#measureRoot .pm-seg.four{display:grid;grid-template-columns:54px 54px}
#measureRoot .pm-seg button[aria-pressed="true"]{background:var(--surface);color:var(--ink);box-shadow:inset 0 0 0 2px var(--step)}
#measureRoot .pm-seg button{background:color-mix(in srgb,var(--surface) 55%,transparent)}
#measureRoot .pm-row small{display:block;font-size:13px;font-weight:500;color:var(--muted)}
#measureRoot .pm-cap{display:block;font-size:14px;font-weight:600;margin-bottom:4px}
#measureRoot .pm-line{display:flex;gap:8px}
#measureRoot .pm-num{flex:1;min-width:0;display:flex;align-items:center;height:48px;border:2px solid var(--edge);border-radius:13px;background:var(--surface)}
#measureRoot .pm-num.on{box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 60%,transparent)}
#measureRoot .pm-numv{flex:1;min-width:0;height:44px;padding:0 8px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:17px;font-variant-numeric:tabular-nums;overflow:hidden}
#measureRoot .pm-numv span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#measureRoot .pm-numv.all span{background:var(--accent-soft);border-radius:4px}
#measureRoot .pm-numv em{font-style:normal;font-weight:500;color:var(--muted);font-size:15px;white-space:nowrap}
#measureRoot .pm-numv i{width:2px;height:22px;background:var(--accent);margin-left:1px;animation:pm-blink 1s steps(2) infinite}
@keyframes pm-blink{50%{opacity:0}}
#measureRoot .pm-unit{min-height:48px;min-width:74px;padding:6px 10px;font-size:16px}
#measureRoot .pm-line .pm-swatch{height:48px;width:48px}
#measureRoot .pm-kinds{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}
#measureRoot .pm-kinds button{height:48px;width:100%;min-width:0;border-radius:12px;border:2px solid var(--edge);background:var(--surface);display:grid;place-items:center}
#measureRoot .pm-kinds .pm-swatch{display:block}
#measureRoot .pm-kinds button[aria-pressed="true"]{background:color-mix(in srgb,var(--g14) 74%,#000);color:#fff}
#measureRoot .pm-pal{grid-template-columns:repeat(3,64px)}
#measureRoot .pm-pal .pm-swatch{width:64px}
#measureRoot .pm-pad{flex:none;background:var(--surface);border-top:2px solid var(--edge);padding:6px 8px calc(8px + var(--bot))}
#measureRoot .pm-pad .bar{display:flex;align-items:center;gap:6px;margin-bottom:6px}
#measureRoot .pm-pad .bar button{min-height:44px;min-width:58px;padding:0 12px;border-radius:12px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px}
#measureRoot .pm-pad .bar button:not(.done){border:2px solid var(--line)}
#measureRoot .pm-pad .bar [aria-pressed="true"]{background:var(--accent-soft);border-color:var(--edge)}
#measureRoot .pm-pad .bar .done{color:var(--accent);font-size:17px}
#measureRoot .pm-pad .sp{flex:1}
#measureRoot .pm-pad sup{font-size:11px;line-height:0}
#measureRoot .pm-pad .keys{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
#measureRoot .pm-pad .keys button{min-height:48px;border-radius:12px;background:var(--surface-2);font-size:21px;font-weight:600;display:grid;place-items:center}
#measureRoot .pm-pad .keys button:active{background:var(--line)}
#measureRoot.pm-short .pm-pad .keys button{min-height:44px}
#measureRoot.pm-short .pm-pad .keys{gap:4px}
#measureRoot.pm-short .pm-foot{padding-top:4px;padding-bottom:calc(4px + var(--bot))}
#measureRoot.pm-short .pm-foot button{min-height:46px;flex-direction:row;gap:5px;font-size:13px}
#measureRoot.pm-short .pm-foot svg{width:18px;height:18px}
#measureRoot.pm-narrow .pm-foot{padding-left:6px;padding-right:6px;gap:3px}
@media (prefers-reduced-motion:reduce){
#measureRoot .pm-numv i{animation:none!important}
}

#measureRoot .pm-body.more{-webkit-mask:linear-gradient(#000 calc(100% - 34px),rgba(0,0,0,.12));mask:linear-gradient(#000 calc(100% - 34px),rgba(0,0,0,.12))}
#measureRoot.pm-short .pm-pad .keys{grid-template-columns:repeat(6,1fr)}
#measureRoot.pm-short.pm-typing .pm-title{display:none}
#measureRoot.pm-tight.pm-typing .pm-seg{display:none}
#measureRoot.pm-typing .pm-body.more{-webkit-mask:none;mask:none}
#measureRoot.pm-short .pm-out span{display:none}
#measureRoot.pm-short .pm-out{padding:0;width:46px;height:46px}
#measureRoot.pm-short.pm-typing .pm-body{padding-top:10px}
/* ===== BenchSide look: the same header, buttons, cards, menus, sheets and dialogs as the app's other tools ===== */
#measureRoot{--line:#C4CDC9;--edge2:#B9BDBB;--dead:#C8323C;--hue:var(--g14);--ease:cubic-bezier(.2,1,.3,1);--tint:color-mix(in srgb,var(--hue) 15%,#FFFFFF);--deep:color-mix(in srgb,var(--hue) 60%,var(--ink));--on:color-mix(in srgb,var(--step) 24%,var(--surface));--scrim:rgba(22,32,28,.28);--tb:100px}
:root[data-theme="dark"] #measureRoot,#measureRoot[data-theme="dark"],#measureRoot.pm-dark{--line:#3A3F3D;--edge2:#4A4F4D;--dead:#EF7B7B;--edge:#DADDDB;--tint:color-mix(in srgb,var(--hue) 26%,#101010);--deep:color-mix(in srgb,var(--hue) 45%,#FFFFFF);--on:color-mix(in srgb,var(--step) 34%,#141414);--scrim:rgba(0,0,0,.55)}
#measureRoot{font-weight:500}
#measureRoot button{transition:transform 220ms cubic-bezier(.3,1.6,.5,1),background-color 160ms ease,color 160ms ease}
#measureRoot button:not(:disabled):active{transform:scale(.96);transition:transform 80ms ease-out}
#measureRoot .pm-foot button:active,#measureRoot .pm-pad .keys button:active{transform:scale(.94)}

/* header */
#measureRoot .pm-head{flex:none;box-sizing:border-box;min-height:calc(76px + var(--top));padding:var(--top) 10px 0;gap:6px;background:var(--tint);border-bottom:2px solid var(--hue);border-radius:0 0 24px 24px}
#measureRoot .pm-head h1{font-size:20px;gap:8px;animation:pm-rise 260ms var(--ease) backwards}
#measureRoot .pm-head h1.item{font-size:18px}
#measureRoot .pm-head .name{display:flex;align-items:center;justify-content:center;gap:6px;min-height:44px;max-width:100%;font-weight:700}
#measureRoot .pm-head .name span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal;overflow-wrap:anywhere;line-height:1.2}
#measureRoot .pm-head .name svg{color:var(--deep)}
#measureRoot .pm-ib,#measureRoot .pm-ib.soft{border-radius:14px}
#measureRoot .pm-head .pm-ib,#measureRoot .pm-new .pm-ib,#measureRoot .pm-up header .pm-ib{border:2px solid var(--edge2);background:var(--surface)}

/* buttons and fields */
#measureRoot .pm-btn{min-height:50px;border-radius:16px;font-size:16px;font-weight:600}
#measureRoot .pm-btn.main{font-weight:700}
#measureRoot .pm-btn.danger{color:#FFFFFF;background:#C8323C;font-weight:700}
#measureRoot .pm-btn.text{min-height:44px;color:var(--accent);font-weight:600}
#measureRoot .pm-in,#measureRoot .pm-sel select{height:48px;border-color:var(--line);border-radius:14px;font-weight:600}
#measureRoot .pm-sel svg{top:14px}
#measureRoot .pm-in:focus{outline:none;border-color:var(--edge);background:color-mix(in srgb,var(--accent) 7%,var(--surface));border-radius:14px}
#measureRoot .pm-seg button{border-radius:14px;height:46px;border-color:var(--line);background:var(--surface);font-weight:600}
#measureRoot .pm-seg button[aria-pressed="true"],#measureRoot .pm-b[aria-pressed="true"]{border-color:var(--edge);background:var(--on);color:var(--ink);box-shadow:none}
#measureRoot .pm-b{border-radius:14px;height:46px}
#measureRoot .pm-sw i{background:var(--surface-2)}
#measureRoot .pm-sw i::after{top:3px;left:4px;width:20px;height:20px}
#measureRoot .pm-sw[aria-checked="true"] i::after{left:24px}
#measureRoot .pm-add{min-height:54px;border-radius:18px;background:var(--surface);color:var(--ink);font-weight:600;border-color:var(--muted)}
#measureRoot .pm-note{border-radius:14px;background:color-mix(in srgb,var(--step) 13%,var(--surface));line-height:1.4}
#measureRoot .pm-note.warn{background:color-mix(in srgb,#C98A2E 15%,var(--surface));border:2px solid #C98A2E}
#measureRoot .pm-swatch{border-radius:14px}
#measureRoot .pm-swatch i{border-radius:9px}

/* list page */
#measureRoot .pm-home{padding:14px 16px calc(120px + var(--bot));scrollbar-width:none}
#measureRoot .pm-home::-webkit-scrollbar{display:none}
#measureRoot .pm-col{display:flex;flex-direction:column;gap:12px;animation:pm-rise 280ms var(--ease) backwards}
#measureRoot .pm-new .main{min-height:52px;font-size:17px}
#measureRoot .pm-new .pm-ib{width:52px;height:52px;border-radius:16px}
#measureRoot .pm-bin i{background:#C8323C;color:#fff}
#measureRoot .pm-picked{display:flex;flex-direction:column;gap:6px}
#measureRoot .pm-picked>span{font-size:15px;font-weight:600;color:var(--muted)}
#measureRoot .pm-picked>div{display:grid;grid-template-columns:1fr 1.15fr 1fr 1fr;gap:6px}
#measureRoot .pm-picked .pm-btn{min-height:52px;padding:4px;font-size:15px}
#measureRoot .pm-crumb{display:flex;align-items:center;gap:6px;font-weight:600}
#measureRoot .pm-crumb button{min-height:44px;display:flex;align-items:center;gap:6px;padding:0 6px;color:var(--deep);font-weight:600}
#measureRoot .pm-crumb i{font-style:normal;color:var(--muted)}
#measureRoot .pm-folders{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:10px}
#measureRoot .pm-folders button{display:flex;flex-direction:column;align-items:center;gap:4px}
#measureRoot .pm-folders b{font-size:15px;font-weight:600;line-height:1.2;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
#measureRoot .pm-folders span{font-size:13px;color:var(--muted);margin-top:-3px}
#measureRoot .pm-grid,#measureRoot .pm-grid.list{margin:0;gap:12px}
#measureRoot .pm-grid:not(.list){grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}
#measureRoot .pm-grid .pm-card{position:relative;display:block;background:var(--surface);border:2px solid var(--edge);border-radius:20px;padding:0;overflow:hidden;animation:pm-rise 300ms var(--ease) backwards}
#measureRoot .pm-grid .pm-card>.open{display:block;width:100%;border-radius:0}
#measureRoot .pm-grid .pm-card .pic{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;background:var(--surface-2);border:0;border-bottom:2px solid var(--edge);border-radius:0}
#measureRoot .pm-grid .pm-card .t{display:block;padding:9px 10px 12px;min-height:0;text-align:center}
#measureRoot .pm-grid .pm-card b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;white-space:normal;overflow-wrap:anywhere;font-size:16px;font-weight:700;line-height:1.2}
#measureRoot .pm-grid .pm-card small{display:block;font-size:13.5px;color:var(--muted);line-height:1.3;margin-top:2px}
#measureRoot .pm-grid .pm-card>.pm-ib{position:absolute;top:4px;right:4px;bottom:auto;background:none;border:0}
#measureRoot .pm-grid .pm-card>.pm-ib svg{width:32px;height:32px;padding:6px;border:0;border-radius:11px;background:var(--surface);box-shadow:0 1px 4px rgba(0,0,0,.25)}
#measureRoot .pm-grid.list .pm-card>.open{display:flex;align-items:center}
#measureRoot .pm-grid.list .pm-card .pic{width:78px;height:66px;flex:none;aspect-ratio:auto;border-bottom:0;border-right:2px solid var(--edge)}
#measureRoot .pm-grid.list .pm-card .t{flex:1;min-width:0;text-align:left;padding:8px 48px 8px 12px}
#measureRoot .pm-grid.list .pm-card>.pm-ib{top:9px}
#measureRoot .pm-grid.list .pm-card>.pm-ib svg{box-shadow:none;background:none}
#measureRoot .pm-grid .pm-card .tick,#measureRoot .pm-grid.list .pm-card .tick{position:absolute!important;left:8px;top:8px;right:auto;margin:0;width:28px;height:28px;border-radius:9px;border:2px solid var(--edge);background:var(--surface);display:grid;place-items:center;color:transparent}
#measureRoot .pm-grid .pm-card .open[aria-pressed="true"] .tick{background:var(--hue);color:#fff}
#measureRoot .pm-grid .pm-card:has(.open[aria-pressed="true"]){background:var(--tint);border-color:var(--hue);box-shadow:none}
#measureRoot .pm-grid .pm-card .open[aria-pressed="true"] .pic{outline:none}
#measureRoot .pm-empty{padding:30px 8px 0;display:flex;flex-direction:column;align-items:center;gap:12px;animation:pm-rise 320ms ease backwards}
#measureRoot .pm-empty svg{margin:0}
#measureRoot .pm-empty h2{font-size:20px}
#measureRoot .pm-empty p{margin:0;max-width:290px;line-height:1.4}
#measureRoot .pm-eg{min-height:58px;margin-top:10px;border-radius:18px;border-color:var(--hue);font-size:17px;font-weight:600}
#measureRoot .pm-eg i{top:-12px;height:22px;padding:0 9px;border-radius:11px;border:1.5px solid var(--hue);background:var(--tint);color:var(--deep);font-size:12px;font-weight:700;display:grid;place-items:center}

/* menus, sheets, dialogs, toast */
#measureRoot .pm-layer{background:var(--scrim)}
#measureRoot .pm-layer.clear{background:color-mix(in srgb,var(--scrim) 78%,transparent)}
#measureRoot .pm-menu{border-radius:18px;padding:6px;box-shadow:0 14px 34px rgba(22,32,28,.22);animation:pm-pop 170ms cubic-bezier(.2,1.2,.4,1) backwards;transform-origin:top right}
#measureRoot .pm-menu>button{min-height:50px;font-size:16px;gap:12px;border-radius:12px}
#measureRoot .pm-dlg{border-radius:24px;padding:20px;animation:pm-dlg 200ms cubic-bezier(.2,1.3,.4,1) backwards}
#measureRoot .pm-dlg h2{font-size:20px}
#measureRoot .pm-dlg p{margin-top:8px;line-height:1.45}
#measureRoot .pm-dlg .end>*{min-height:52px}
#measureRoot .pm-up{border:0;border-radius:26px 26px 0 0;background:var(--surface);box-shadow:0 -12px 36px rgba(22,32,28,.22);animation:pm-sheet 320ms var(--ease) backwards;max-height:min(86%,720px)}
#measureRoot .pm-up::before{content:"";width:44px;height:5px;border-radius:3px;background:var(--line);margin:10px auto 0;flex:none}
#measureRoot .pm-up header{padding:10px 18px 12px}
#measureRoot .pm-up header h2{font-size:20px}
#measureRoot .pm-up .find{padding:0 18px 12px}
#measureRoot .pm-up .scroll{padding:0 18px calc(26px + var(--bot));gap:12px;scrollbar-width:none}
#measureRoot .pm-up .scroll>*{flex:none}
#measureRoot.pm-wide .pm-up{border:2px solid var(--edge);border-radius:26px}
#measureRoot .pm-pick{border-radius:16px;align-items:center}
#measureRoot .pm-pick>button:first-child{min-height:56px}
#measureRoot .pm-pick>button[aria-pressed="true"]{background:var(--tint)}
#measureRoot .pm-pick .kill{border:2px solid var(--edge);background:#C8323C;color:#fff;margin-right:6px}
#measureRoot .pm-pick .back{border:2px solid var(--edge);background:var(--surface);margin-right:6px}
#measureRoot .pm-dot{width:26px;height:20px;border-radius:5px;border:2px solid var(--edge);flex:none}
#measureRoot .pm-cols{display:flex;gap:10px;flex-wrap:wrap}
#measureRoot .pm-cols button{width:48px;height:48px;border-radius:14px;border:2px solid var(--line)}
#measureRoot .pm-cols button[aria-pressed="true"]{border:3px solid var(--edge)}
#measureRoot .pm-lead{background:var(--tint);border:2px solid var(--hue);border-radius:18px;padding:14px;line-height:1.45}
#measureRoot .pm-qa{border:2px solid var(--edge);border-radius:16px;overflow:hidden}
#measureRoot .pm-qa button{width:100%;min-height:54px;display:flex;align-items:center;gap:10px;padding:8px 14px;text-align:left;font-weight:600;background:var(--surface)}
#measureRoot .pm-qa button span{flex:1}
#measureRoot .pm-qa button svg{transition:transform 200ms}
#measureRoot .pm-qa button[aria-expanded="true"] svg{transform:rotate(180deg)}
#measureRoot .pm-qa p{padding:0 14px 14px;font-size:15px;line-height:1.5;color:var(--muted)}
#measureRoot .pm-toast{top:auto;bottom:var(--tb);border-radius:14px;padding:12px 16px;font-size:16px;font-weight:500;line-height:1.3;text-align:center;background:#16201C;color:#fff;animation:pm-toast 260ms cubic-bezier(.2,1.2,.4,1) backwards}
#measureRoot.pm-dark .pm-toast{background:#EDEDED;color:#111}
#measureRoot.pm-side .pm-toast{bottom:24px}

/* editor: the panel is a BenchSide sheet */
#measureRoot .pm-grip{height:0;z-index:2}
#measureRoot .pm-grip::before{top:-12px;height:36px;width:160px}
#measureRoot .pm-grip::after{position:absolute;top:8px;left:50%;width:44px;height:5px;margin-left:-22px;border:0;border-radius:3px;background:color-mix(in srgb,var(--step) 38%,var(--line))}
#measureRoot .pm-pane{border:0;border-radius:26px 26px 0 0;background:var(--surface);box-shadow:0 -10px 30px rgba(22,32,28,.18)}
#measureRoot .pm-title{min-height:66px;padding:18px 14px 8px 18px;background:color-mix(in srgb,var(--step) 14%,var(--surface));border-bottom:2px solid var(--step)}
#measureRoot .pm-title b{font-size:17px}
#measureRoot .pm-title .pm-ib{border-color:var(--edge2)}
#measureRoot .pm-body{background:var(--surface);padding:14px 16px 18px;gap:12px;scrollbar-width:none}
#measureRoot .pm-float .pm-ib{border-color:var(--edge2);box-shadow:0 2px 8px rgba(22,32,28,.14)}
#measureRoot.pm-wide .pm-pane{border-left:2px solid var(--line);border-radius:0;box-shadow:none}
#measureRoot.pm-wide .pm-title{padding-top:10px}
#measureRoot.pm-short .pm-title{min-height:50px;padding-top:14px;padding-bottom:2px}
#measureRoot.pm-short .pm-head{min-height:calc(56px + var(--top))}
@keyframes pm-rise{from{opacity:0;transform:translateY(12px)}}
@keyframes pm-pop{from{opacity:0;transform:scale(.85)}}
@keyframes pm-dlg{from{opacity:0;transform:translate(-50%,-50%) scale(.9)}}
@keyframes pm-sheet{0%{transform:translateY(100%)}72%{transform:translateY(-8px)}100%{transform:none}}
@keyframes pm-toast{from{opacity:0;transform:translate(-50%,16px)}}
@media (prefers-reduced-motion:reduce){
#measureRoot *,#measureRoot *::before,#measureRoot *::after{animation:none!important;transition:none!important}
}
/* photo measure only */
#measureRoot .pm-body.more{-webkit-mask:none;mask:none}
#measureRoot .pm-title{min-height:62px}
#measureRoot .pm-item{border-radius:18px}
#measureRoot .pm-item.on{background:var(--tint)}
#measureRoot .pm-num,#measureRoot .pm-unit{border-color:var(--line);border-radius:14px;height:50px;min-height:50px}
#measureRoot .pm-num.on{border-color:var(--edge);box-shadow:none;background:color-mix(in srgb,var(--accent) 7%,var(--surface))}
#measureRoot .pm-unit{border-color:var(--edge)}
#measureRoot .pm-line .pm-swatch{height:50px;width:50px}
#measureRoot .pm-kinds button{height:50px;border-radius:14px;border-color:var(--line)}
#measureRoot .pm-kinds .pm-swatch{border-color:var(--edge)}
#measureRoot .pm-kinds button[aria-pressed="true"]{background:var(--on);color:var(--ink);border-color:var(--edge)}
#measureRoot .pm-foot{border-top-color:var(--line);padding:8px 10px calc(10px + var(--bot))}
#measureRoot .pm-foot button{border-radius:16px;font-size:12.5px;font-weight:600;color:var(--muted);min-height:56px}
#measureRoot .pm-foot button[aria-pressed="true"]{background:var(--on);color:var(--ink);border-color:var(--edge)}
#measureRoot .pm-out{border-radius:16px;min-height:46px}
#measureRoot .pm-pad{background:var(--bg);border-top:2px solid var(--edge);padding:12px 12px calc(16px + var(--bot))}
#measureRoot .pm-pad .bar{margin-bottom:10px}
#measureRoot .pm-pad .bar button,#measureRoot .pm-pad .bar button:not(.done){min-height:48px;border:2px solid var(--edge);border-radius:14px;background:var(--surface)}
#measureRoot .pm-pad .bar .done{background:var(--accent);color:var(--accent-ink);font-size:16px;padding:0 16px}
#measureRoot .pm-pad .bar [aria-pressed="true"]{background:var(--accent-soft)}
#measureRoot .pm-pad .keys{gap:8px}
#measureRoot .pm-pad .keys button{min-height:52px;border-radius:16px;border:2px solid var(--line);background:var(--surface);font-size:23px;font-weight:600}
#measureRoot .pm-wait-tag{display:inline-block;margin-left:6px;padding:0 7px;border-radius:8px;background:color-mix(in srgb,#C98A2E 20%,var(--surface));color:var(--ink);font-size:12px;font-weight:600}
#measureRoot.pm-short .pm-pad{padding:6px 8px}
#measureRoot.pm-short .pm-foot button{min-height:46px}
#measureRoot.pm-narrow .pm-out span{display:none}
#measureRoot.pm-narrow .pm-out{padding:0;width:48px;height:48px}
`;

/* BenchSide: Gel / Blot labeller. Built by tools/newtools/build.py; edit the parts there, not this file. */
/* GelEngine: every calculation in the tool. No DOM, no canvas, no storage.
   Positions are in page units; photo.scale is units per original pixel. */
(function (global) {
  "use strict";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rad = d => d * Math.PI / 180;
  const copy = o => JSON.parse(JSON.stringify(o));
  let seq = 0;
  const uid = p => p + Date.now().toString(36) + (seq++).toString(36);
  const GEL_W = 250, INK = "#111111";

  /* ---------- project ---------- */
  function newProject(name) {
    return {
      v: 1, id: uid("g"), name: name || "Untitled gel", created: Date.now(), edited: Date.now(), folder: null, trashed: null, step: "image",
      image: null,
      photo: { cx: 180, cy: 200, scale: 1, rot: 0, invert: false, bright: 0, contrast: 0 },
      crop: { x: 55, y: 90, w: GEL_W, h: 220 },
      page: { x: 0, y: 0, w: 360, h: 370, auto: true, white: true, scale: 1, axis: true },
      lanes: { list: [], width: 24, top: 0, bottom: 0, font: 14, bold: true, rot: 0, dx: 0, dy: 0, lock: false },
      ladders: [], ladderStyle: { ticks: "out" }, annots: []
    };
  }
  // Put a new photo on the page: the crop box starts as the whole photo.
  function placePhoto(p, image) {
    p.image = image;
    const scale = Math.min(GEL_W / image.w, 340 / image.h), w = image.w * scale, h = image.h * scale;
    p.crop = { x: 180 - w / 2, y: 90, w, h };
    p.photo = { cx: 180, cy: 90 + h / 2, scale, rot: 0, invert: false, bright: 0, contrast: 0 };
    autoPage(p, null, true);
    return p;
  }
  function clearAnnotations(p) { p.lanes.list = []; p.ladders = []; p.annots = []; return p; }

  /* ---------- photo and crop ---------- */
  function toPage(ph, img, x, y) {
    const c = Math.cos(rad(ph.rot)), s = Math.sin(rad(ph.rot)), u = (x - img.w / 2) * ph.scale, v = (y - img.h / 2) * ph.scale;
    return { x: ph.cx + u * c - v * s, y: ph.cy + u * s + v * c };
  }
  function toPhoto(ph, img, x, y) {
    const c = Math.cos(rad(ph.rot)), s = Math.sin(rad(ph.rot)), u = x - ph.cx, v = y - ph.cy;
    return { x: (u * c + v * s) / ph.scale + img.w / 2, y: (-u * s + v * c) / ph.scale + img.h / 2 };
  }
  const centre = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const turn = (pt, o, deg) => {
    const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)), x = pt.x - o.x, y = pt.y - o.y;
    return { x: o.x + x * c - y * s, y: o.y + x * s + y * c };
  };
  const wrap180 = d => { d = ((d + 180) % 360 + 360) % 360 - 180; return d === -180 ? 180 : d; };
  // Free rotation turns the photo about the middle of the crop, so what the user is looking at stays put.
  function rotatePhoto(p, deg) {
    const o = centre(p.crop), n = turn({ x: p.photo.cx, y: p.photo.cy }, o, deg - p.photo.rot);
    p.photo.cx = n.x; p.photo.cy = n.y; p.photo.rot = deg;
    return p;
  }
  // Moves and scales everything that sits on the gel, about one point.
  function mapContent(p, f, k) {
    p.lanes.list.forEach(l => { l.x = f({ x: l.x, y: 0 }).x; });
    if (p.lanes.list.length) { p.lanes.top = f({ x: 0, y: p.lanes.top }).y; p.lanes.bottom = f({ x: 0, y: p.lanes.bottom }).y; p.lanes.width *= k; }
    p.ladders.forEach(l => l.bands.forEach(b => { b.y = f({ x: 0, y: b.y }).y; }));
    p.annots.forEach(a => {
      const put = (x, y) => { const n = f({ x: a[x], y: a[y] }); a[x] = n.x; a[y] = n.y; };
      if (a.kind === "arrow") { put("x1", "y1"); put("x2", "y2"); }
      else if (a.kind === "edge") a.y = f({ x: 0, y: a.y }).y;
      else if (a.kind === "pen") a.pts = a.pts.map(q => { const n = f({ x: q[0], y: q[1] }); return [n.x, n.y]; });
      else { put("x", "y"); if (a.w != null) { a.w *= k; a.h *= k; } }
    });
  }
  function movePhoto(p, dx, dy) {
    p.photo.cx += dx; p.photo.cy += dy;
    mapContent(p, q => ({ x: q.x + dx, y: q.y + dy }), 1);
    return p;
  }
  function scalePhoto(p, k, at) {
    const s = clamp(p.photo.scale * k, 1e-4, 200); k = s / p.photo.scale;
    const f = q => ({ x: at.x + (q.x - at.x) * k, y: at.y + (q.y - at.y) * k }), n = f({ x: p.photo.cx, y: p.photo.cy });
    p.photo.cx = n.x; p.photo.cy = n.y; p.photo.scale = s;
    mapContent(p, f, k);
    return p;
  }
  // After a tight crop, bring the gel back to its usual width so text sizes keep their meaning.
  function normalise(p) {
    const k = GEL_W / p.crop.w;
    if (!p.image || p.lanes.list.length || p.annots.length || Math.abs(k - 1) < 0.02) return false;
    const h = Math.min(p.crop.h * k, 400), kk = h / p.crop.h, at = { x: p.crop.x, y: p.crop.y };
    scalePhoto(p, kk, at);
    p.crop.w *= kk; p.crop.h = h;
    movePhoto(p, 180 - p.crop.w / 2 - p.crop.x, 90 - p.crop.y);
    p.crop.x = 180 - p.crop.w / 2; p.crop.y = 90;
    autoPage(p, null, true);
    return true;
  }
  // A quarter turn clockwise. The crop turns with the photo, and lanes keep their share of the new gel width.
  function rotate90(p) {
    const o = centre(p.crop), c = p.crop, L = p.lanes;
    const n = turn({ x: p.photo.cx, y: p.photo.cy }, o, 90);
    const frac = L.list.map(l => (l.x - c.x) / c.w), t = (L.top - c.y) / c.h, b = (L.bottom - c.y) / c.h, wf = L.width / c.w;
    const bands = p.ladders.map(l => l.bands.map(q => (q.y - c.y) / c.h));
    p.photo.cx = n.x; p.photo.cy = n.y; p.photo.rot = wrap180(p.photo.rot + 90);
    p.crop = { x: o.x - c.h / 2, y: o.y - c.w / 2, w: c.h, h: c.w };
    const d = p.crop;
    L.list.forEach((l, i) => { l.x = d.x + frac[i] * d.w; });
    if (L.list.length) { L.top = d.y + t * d.h; L.bottom = d.y + b * d.h; L.width = wf * d.w; }
    p.ladders.forEach((l, i) => l.bands.forEach((q, j) => { q.y = d.y + bands[i][j] * d.h; q.set = false; })); // the bands now run another way
    p.annots.forEach(a => {
      const go = (x, y) => { const q = turn({ x: a[x], y: a[y] }, o, 90); a[x] = q.x; a[y] = q.y; };
      if (a.kind === "arrow") { go("x1", "y1"); go("x2", "y2"); }
      else if (a.kind === "edge") a.y = d.y + (a.y - c.y) / c.h * d.h;
      else if (a.kind === "pen") a.pts = a.pts.map(q => { const m = turn({ x: q[0], y: q[1] }, o, 90); return [m.x, m.y]; });
      else if (a.w != null) { const m = turn({ x: a.x + a.w / 2, y: a.y + a.h / 2 }, o, 90); [a.w, a.h] = [a.h, a.w]; a.x = m.x - a.w / 2; a.y = m.y - a.h / 2; }
      else go("x", "y");
    });
    autoPage(p, null, p.page.auto);
    return p;
  }
  // Drag one of eight handles ("n", "se", ...) of a rectangle to a point.
  function resizeRect(r, id, x, y, min) {
    let x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h; min = min || 20;
    if (id.includes("w")) x0 = Math.min(x, x1 - min);
    if (id.includes("e")) x1 = Math.max(x, x0 + min);
    if (id.includes("n")) y0 = Math.min(y, y1 - min);
    if (id.includes("s")) y1 = Math.max(y, y0 + min);
    return Object.assign({}, r, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  const rectHandles = r => [["nw", 0, 0], ["n", .5, 0], ["ne", 1, 0], ["e", 1, .5], ["se", 1, 1], ["s", .5, 1], ["sw", 0, 1], ["w", 0, .5]]
    .map(h => ({ id: h[0], x: r.x + r.w * h[1], y: r.y + r.h * h[2] }));

  // One 256-step table for invert, then contrast about mid-grey, then brightness.
  function lut(ph) {
    const t = new Uint8ClampedArray(256), c = ph.contrast / 100, k = c >= 0 ? 1 + c * 3 : 1 + c, b = ph.bright / 100 * 255;
    for (let i = 0; i < 256; i++) t[i] = Math.round(((ph.invert ? 255 - i : i) - 127.5) * k + 127.5 + b);
    return t;
  }
  const plainPhoto = ph => !ph.invert && !ph.bright && !ph.contrast;

  /* ---------- lanes ---------- */
  function laneName(i) { let s = ""; i++; while (i > 0) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; }
  function makeLanes(p, n) {
    const c = p.crop, step = c.w / n, L = p.lanes;
    L.width = step * 0.74;
    if (!L.top || L.top < c.y || L.bottom > c.y + c.h || L.bottom <= L.top) { L.top = c.y + c.h * 0.1; L.bottom = c.y + c.h * 0.94; }
    L.list = Array.from({ length: n }, (_, i) => ({ id: uid("l"), name: laneName(i), x: c.x + step * (i + 0.5), pinned: false }));
    return p;
  }
  /* Finds the lanes in a grey picture of the gel (d: W x H values, NaN where there is no photo).
     Bands and wells change the brightness quickly down a lane, and the gaps between lanes stay smooth. So: how busy is each
     column, then the evenly spaced comb that puts its teeth on busy columns and its gaps on quiet ones.
     Returns { n, at, width } in pixels, or null when no comb stands out. */
  function findLanes(d, W, H) {
    const b = gelBox(d, W, H); if (!b) return comb(d, W, H);
    const w = b.x1 - b.x0, h = b.y1 - b.y0, s = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s[y * w + x] = d[(y + b.y0) * W + x + b.x0];
    const f = comb(s, w, h); if (!f) return comb(d, W, H);
    f.at = f.at.map(x => x + b.x0); f.top = b.y0; f.bottom = b.y1; return f;
  }
  // The gel inside a photo with a plain surround (a dark box, a light table), or null when the gel fills the frame.
  function gelBox(d, W, H) {
    const m = Math.max(2, Math.round(Math.min(W, H) * 0.02)), rim = [], all = [];
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const v = d[y * W + x]; if (v !== v) continue; all.push(v); if (x < m || y < m || x >= W - m || y >= H - m) rim.push(v); }
    if (rim.length < 40) return null; rim.sort((a, b) => a - b); all.sort((a, b) => a - b);
    const bg = rim[rim.length >> 1], spread = rim[Math.floor(rim.length * 0.9)] - rim[Math.floor(rim.length * 0.1)], far = Math.max(all[Math.floor(all.length * 0.9)] - bg, bg - all[Math.floor(all.length * 0.1)]), cut = Math.max(far * 0.3, 10);
    if (spread > cut) return null; // the surround is not plain
    const col = new Float64Array(W), row = new Float64Array(H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs(d[y * W + x] - bg) > cut) { col[x]++; row[y]++; }
    const span = (a, n) => { const top = Array.from(a).sort((x, y) => y - x)[Math.floor(n * 0.2)] * 0.6; let i = 0, j = n - 1; while (i < n && a[i] < top) i++; while (j > i && a[j] < top) j--; return [i, j + 1]; };
    const [x0, x1] = span(col, W), [y0, y1] = span(row, H), w = x1 - x0, h = y1 - y0;
    if (w < W * 0.35 || h < H * 0.25 || (w > W * 0.96 && h > H * 0.96)) return null;
    let fill = 0; for (let x = x0; x < x1; x++) fill += col[x]; if (fill < w * h * 0.6) return null; // a gel is a filled sheet, not a few bright bands
    const ix = Math.round(w * 0.025), iy = Math.round(h * 0.05); return { x0: x0 + ix, x1: x1 - ix, y0: y0 + iy, y1: y1 - iy }; // step inside its bright rim
  }
  function comb(d, W, H) {
    const e = new Float64Array(W), hw = Math.max(3, Math.round(H / 24)), pre = new Float64Array(H + 1), cnt = new Float64Array(H + 1);
    for (let x = 0; x < W; x++) {
      for (let y = 0; y < H; y++) { const v = d[y * W + x], ok = v === v; pre[y + 1] = pre[y] + (ok ? v : 0); cnt[y + 1] = cnt[y] + (ok ? 1 : 0); }
      const q = []; for (let y = 0; y < H; y++) { const v = d[y * W + x]; if (v !== v) continue; const a = Math.max(0, y - hw), b = Math.min(H, y + hw + 1), n = cnt[b] - cnt[a]; q.push(Math.abs(v - (pre[b] - pre[a]) / n)); }
      if (q.length < H / 3) continue; q.sort((a, b) => b - a); const m = Math.max(4, Math.round(q.length * 0.12)); let s = 0; for (let i = 0; i < m; i++) s += q[i]; e[x] = s / m; // the busiest eighth of the column
    }
    const sm = (src, r) => { const o = new Float64Array(W); for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let k = Math.max(0, x - r); k <= Math.min(W - 1, x + r); k++) { s += src[k]; n++; } o[x] = s / n; } return o; };
    const s = sm(e, Math.max(1, Math.round(W / 200))), sorted = Array.from(s).sort((a, b) => a - b), low = sorted[Math.floor(W * 0.15)], high = sorted[Math.floor(W * 0.9)];
    if (!(high > low * 1.35 + 0.8)) return null;
    // Local contrast: a faint lane between two bright ones still counts, and a very bright one cannot outvote the rest.
    const R = Math.round(W / 7), v = new Float64Array(W);
    for (let x = 0; x < W; x++) { let lo = Infinity, hi = 0; for (let k = Math.max(0, x - R); k <= Math.min(W - 1, x + R); k++) { if (s[k] < lo) lo = s[k]; if (s[k] > hi) hi = s[k]; } const span = Math.max(hi - lo, (high - low) * 0.35); v[x] = Math.pow(clamp((s[x] - lo) / span, 0, 1), 0.6); }
    const c = new Float64Array(W + 1); for (let x = 0; x < W; x++) c[x + 1] = c[x] + v[x];
    const mean = (a, b) => { a = clamp(a, 0, W); b = clamp(b, 0, W); const i = Math.floor(a), j = Math.floor(b), f = q => c[q] + (q < W ? v[q] : 0) * 0; return b - a < 0.5 ? v[clamp(i, 0, W - 1)] : (f(j) + (j < W ? v[j] * (b - j) : 0) - f(i) - (i < W ? v[i] * (a - i) : 0)) / (b - a); };
    let best = null;
    for (let n = 2; n <= 20; n++) {
      const lo = W * 0.35 / n, hi = W / n;
      for (let st = Math.max(lo, 8); st <= hi + 1e-9; st += Math.max(0.35, st * 0.008)) for (let x0 = st / 2; x0 + st * (n - 1) + st / 2 <= W + 1e-6; x0 += Math.max(1, st * 0.05)) {
        let on = 0, off = 0, least = 1; for (let i = 0; i < n; i++) { const m = x0 + i * st, q = mean(m - st * 0.24, m + st * 0.24); on += q; if (q < least) least = q; } for (let i = 0; i <= n; i++) { const m = x0 + (i - 0.5) * st; off += mean(m - st * 0.08, m + st * 0.08); }
        const outside = (c[clamp(Math.round(x0 - st / 2), 0, W)] + c[W] - c[clamp(Math.round(x0 + st * (n - 0.5)), 0, W)]) / Math.max(1, c[W]); // busy columns the comb leaves out
        const score = on / n - off / (n + 1) - outside * 1.1 + Math.min(least, 0.25) * 0.5; if (!best || score > best.score) best = { score, n, st, x0, on: on / n, off: off / (n + 1) };
      }
    }
    if (!best || best.on - best.off < 0.22) return null;
    // Settle each lane on the middle of its own busy stretch, a little way at most.
    const at = [], ws = []; for (let i = 0; i < best.n; i++) { const m = best.x0 + i * best.st, a = Math.max(0, Math.round(m - best.st / 2)), b = Math.min(W - 1, Math.round(m + best.st / 2)); let top = 0; for (let x = a; x <= b; x++) top = Math.max(top, v[x]); let l = -1, r = -1; for (let x = a; x <= b; x++) if (v[x] >= top * 0.6) { if (l < 0) l = x; r = x; } const mid = l < 0 ? m : clamp((l + r) / 2, m - best.st * 0.18, m + best.st * 0.18); at.push(mid); if (l >= 0) ws.push(r - l + 1); }
    ws.sort((a, b) => a - b); return { n: best.n, at, width: clamp(ws.length ? ws[ws.length >> 1] : best.st * 0.74, best.st * 0.5, best.st * 0.9) };
  }
  // Lanes at given places. They count as placed by hand, so moving an end lane does not shift them.
  function setLanes(p, xs, width) { makeLanes(p, xs.length); p.lanes.width = width; p.lanes.list.forEach((l, i) => { l.x = xs[i]; l.pinned = true; }); return p; }
  // TODO(unclear): whether the first and last lanes are anchors. Here they re-space every lane not moved by hand.
  function respace(list) {
    const n = list.length;
    let a = 0;
    for (let i = 1; i < n; i++) {
      if (i !== n - 1 && !list[i].pinned) continue;
      for (let j = a + 1; j < i; j++) list[j].x = list[a].x + (list[i].x - list[a].x) * (j - a) / (i - a);
      a = i;
    }
  }
  function moveLane(p, i, x) {
    const l = p.lanes.list, c = p.crop, gap = 4;
    const lo = i ? l[i === l.length - 1 ? 0 : i - 1].x + gap : c.x, hi = i < l.length - 1 ? l[i ? i + 1 : l.length - 1].x - gap : c.x + c.w;
    l[i].x = clamp(x, lo, Math.max(lo, hi));
    if (i === 0 || i === l.length - 1) respace(l); else l[i].pinned = true;
    return p;
  }
  function moveLaneBand(p, dy) {
    const L = p.lanes, c = p.crop, d = clamp(dy, c.y - L.top, c.y + c.h - L.bottom);
    L.top += d; L.bottom += d;
    return p;
  }
  function moveLaneEdge(p, edge, y) {
    const L = p.lanes, c = p.crop;
    if (edge === "top") L.top = clamp(y, c.y, L.bottom - 20); else L.bottom = clamp(y, L.top + 20, c.y + c.h);
    return p;
  }
  function setLaneWidth(p, w) { p.lanes.width = clamp(w, 4, p.crop.w / Math.max(1, p.lanes.list.length) * 1.6); return p; }
  function addLane(p) {
    const L = p.lanes, l = L.list, c = p.crop;
    if (!l.length) return makeLanes(p, 1);
    const last = l[l.length - 1], step = l.length > 1 ? (last.x - l[0].x) / (l.length - 1) : L.width * 1.3;
    const used = new Set(l.map(q => q.name)); let k = l.length; while (used.has(laneName(k))) k++;
    last.pinned = true; // it stops being the last lane, so it must not drift
    l.push({ id: uid("l"), name: laneName(k), x: Math.max(last.x + 4, Math.min(last.x + step, c.x + c.w - L.width / 2)), pinned: false });
    return p;
  }
  function removeLane(p, id) {
    p.lanes.list = p.lanes.list.filter(l => l.id !== id);
    p.ladders = p.ladders.filter(l => l.lane !== id);
    if (!p.lanes.list.length) p.ladders = [];
    return p;
  }
  const laneRect = (p, l) => ({ x: l.x - p.lanes.width / 2, y: p.lanes.top, w: p.lanes.width, h: p.lanes.bottom - p.lanes.top });

  // Lane names above the gel. If level names would touch, shrink them a little; if that is not enough, slant them.
  function layoutLabels(p, measure) {
    const L = p.lanes, l = L.list.filter(q => q.name.trim()), y = p.crop.y - 6;
    let size = L.font, rot = L.rot, adjusted = null;
    if (rot === 0 && !L.lock && l.length > 1) { // locked: exactly the angle and size that were chosen
      const need = Math.max.apply(null, l.slice(1).map((q, i) => ((measure(q.name, 1, L.bold) + measure(l[i].name, 1, L.bold)) / 2 + 0.35) / Math.max(1, q.x - l[i].x)));
      if (need * size > 1) {
        const fit = Math.floor(2 / need) / 2;
        if (fit >= Math.max(7, L.font * 0.7)) { size = fit; adjusted = "font"; } else { rot = 45; adjusted = "slant"; }
      }
    }
    const items = l.map(q => ({ id: q.id, text: q.name, x: q.x + (L.dx || 0) + (q.ox || 0), y: (rot === 0 ? y : y - 1) - (L.dy || 0) - (q.oy || 0), w: measure(q.name, size, L.bold) }));
    return { items, size, rot, adjusted };
  }
  // The space a label really takes on the page, whatever its angle and wherever it was moved.
  function labelBox(i, size, rot) {
    const h = size * 0.6, k = 0.7072;
    return rot === 0 ? { x: i.x - i.w / 2, y: i.y - size * 1.1, w: i.w, h: size * 1.25 } : rot === 45 ? { x: i.x - h * k, y: i.y - (i.w + h) * k, w: (i.w + 2 * h) * k, h: (i.w + 2 * h) * k } : { x: i.x - h, y: i.y - i.w, w: 2 * h, h: i.w + 1 };
  }
  const labelBoxes = (p, measure) => { const o = layoutLabels(p, measure); return o.items.map(i => Object.assign(labelBox(i, o.size, o.rot), { id: i.id })); };
  // Grows the page, even one the user sized by hand, until every lane label is on it. Labels are never cut off in the picture.
  function holdLabels(p, measure) {
    const g = p.page, m = 8; let x = g.x, y = g.y, x1 = g.x + g.w, y1 = g.y + g.h;
    if (p.lanes.list.length) labelBoxes(p, measure).forEach(b => { x = Math.min(x, b.x - m); y = Math.min(y, b.y - m); x1 = Math.max(x1, b.x + b.w + m); y1 = Math.max(y1, b.y + b.h + m); });
    Object.assign(g, { x, y, w: x1 - x, h: y1 - y }); return p;
  }
  const resetLabels = p => { p.lanes.dx = p.lanes.dy = 0; p.lanes.list.forEach(l => { delete l.ox; delete l.oy; }); return p; };
  // A saved layout keeps positions as shares of the gel, so it fits a gel of any size.
  function layoutOf(p, name) {
    const c = p.crop, L = p.lanes;
    return { id: uid("y"), name, saved: Date.now(), width: L.width / c.w, top: (L.top - c.y) / c.h, bottom: (L.bottom - c.y) / c.h, font: L.font, bold: L.bold, rot: L.rot, dx: L.dx, dy: L.dy, lock: L.lock,
      lanes: L.list.map(l => ({ name: l.name, x: (l.x - c.x) / c.w, pinned: l.pinned, ox: l.ox || 0, oy: l.oy || 0 })) };
  }
  function applyLayout(p, y) {
    const c = p.crop;
    p.lanes = { width: y.width * c.w, top: c.y + y.top * c.h, bottom: c.y + y.bottom * c.h, font: y.font, bold: y.bold, rot: y.rot, dx: y.dx || 0, dy: y.dy || 0, lock: !!y.lock,
      list: y.lanes.map(l => ({ id: uid("l"), name: l.name, x: c.x + l.x * c.w, pinned: l.pinned, ox: l.ox || 0, oy: l.oy || 0 })) };
    p.ladders = [];
    return p;
  }

  /* ---------- ladder ---------- */
  // log10(size) = a + b * d, least squares.
  function logFit(points) {
    const q = points.filter(t => t.s > 0 && isFinite(t.d)), n = q.length;
    if (n < 2) return null;
    let mx = 0, my = 0; q.forEach(t => { mx += t.d / n; my += Math.log10(t.s) / n; });
    let xx = 0, xy = 0, yy = 0; q.forEach(t => { const u = t.d - mx, v = Math.log10(t.s) - my; xx += u * u; xy += u * v; yy += v * v; });
    if (!xx) return null;
    const b = xy / xx, a = my - b * mx, lo = Math.min.apply(null, q.map(t => t.d)), hi = Math.max.apply(null, q.map(t => t.d));
    return { a, b, n, r2: yy ? xy * xy / (xx * yy) : 1, sizeAt: d => Math.pow(10, a + b * d), distAt: s => (Math.log10(s) - a) / b, extrapolated: d => d < lo - 1e-9 || d > hi + 1e-9 };
  }
  // Straight lines of log10(size) between neighbouring bands; the fitted line outside them.
  function piecewise(points) {
    const f = logFit(points);
    if (!f) return null;
    const q = points.filter(t => t.s > 0 && isFinite(t.d)).slice().sort((u, v) => u.d - v.d);
    const seg = (v, k) => { for (let i = 1; i < q.length; i++) if ((k(q[i - 1]) - v) * (k(q[i]) - v) <= 0 && k(q[i]) !== k(q[i - 1])) return [q[i - 1], q[i], (v - k(q[i - 1])) / (k(q[i]) - k(q[i - 1]))]; return null; };
    return Object.assign({}, f, {
      sizeAt: d => { const s = seg(d, t => t.d); return s ? Math.pow(10, Math.log10(s[0].s) + (Math.log10(s[1].s) - Math.log10(s[0].s)) * s[2]) : f.sizeAt(d); },
      distAt: z => { const s = seg(Math.log10(z), t => Math.log10(t.s)); return s ? s[0].d + (s[1].d - s[0].d) * s[2] : f.distAt(z); }
    });
  }
  const runOf = (p, y) => (y - p.lanes.top) / (p.image ? p.photo.scale : 1); // distance from the wells, in photo pixels
  // Only markers that were put on a band count: found in the photo, dragged or tapped. The rest are just waiting.
  const placed = lad => lad.bands.filter(b => b.set);
  const ladderPoints = (p, lad) => placed(lad).map(b => ({ d: runOf(p, b.y), s: b.s }));
  function estimate(p, lad, y, fitters) {
    const pts = ladderPoints(p, lad), f = (fitters && fitters.fitPiecewise || piecewise)(pts);
    if (!f) return null;
    const d = runOf(p, y), size = f.sizeAt(d);
    return isFinite(size) && size > 0 ? { size, d, extrapolated: f.extrapolated(d) } : null;
  }
  const sortBands = lad => { lad.bands.sort((u, v) => v.s - u.s); return lad; };
  function spaceBands(lad, y0, y1) {
    sortBands(lad);
    const b = lad.bands, n = b.length;
    if (n < 2) { if (n) b[0].y = y0; return lad; }
    const a = Math.log10(b[0].s), z = Math.log10(b[n - 1].s);
    b.forEach(q => { q.y = a === z ? y0 : y0 + (y1 - y0) * (a - Math.log10(q.s)) / (a - z); });
    return lad;
  }
  // Only the two end bands stay "in place": the rest were put on the line by calculation, so they must not count towards the fit.
  function refit(lad) { sortBands(lad); const b = lad.bands; if (b.length < 2) return lad; spaceBands(lad, b[0].y, b[b.length - 1].y); b.forEach((q, i) => { if (i && i < b.length - 1) q.set = false; }); return lad; }
  const unplace = lad => { lad.bands.forEach(b => { b.set = false; }); return lad; };
  function newLadder(p, lane, side) { return { id: uid("m"), lane: lane || null, preset: null, name: "", cat: "protein", unit: "kDa", side: side || "left", auto: false, bands: [] }; }
  function presetBands(lad, preset) {
    Object.assign(lad, { preset: preset.id, name: preset.name, cat: preset.unit === "kDa" ? "protein" : preset.cat === "rna" ? "rna" : "dna", unit: preset.unit }); // digests and native standards sit under "Other" in the list
    lad.bands = preset.bands.map(b => ({ id: uid("b"), s: b[0], ref: b[1] ? 1 : 0, colour: b[2] || null, y: 0, set: false }));
    return sortBands(lad);
  }
  // Typed bands stack near the foot of the lane, ready to be dragged. Once two are placed, a new one lands where the line expects it.
  function addBand(p, lad, s) {
    if (!(s > 0) || !isFinite(s) || lad.bands.some(b => b.s === s)) return null;
    const L = p.lanes, on = placed(lad), f = on.length > 1 ? logFit(on.map(b => ({ d: b.y, s: b.s }))) : null;
    const y = f && f.b < 0 ? f.distAt(s) : L.bottom - 8;
    const b = { id: uid("b"), s, ref: 0, colour: null, y: clamp(y, p.crop.y, p.crop.y + p.crop.h), set: false };
    lad.bands.push(b); lad.preset = null; sortBands(lad);
    if (!(f && f.b < 0)) { const w = lad.bands.filter(q => !q.set); w.forEach((q, i) => { q.y = clamp(L.bottom - 8 - (w.length - 1 - i) * 7, p.crop.y, p.crop.y + p.crop.h); }); }
    return b;
  }
  const PER = { bp: 1, nt: 1, kb: 1000 };
  function convertUnit(lad, unit) {
    const a = PER[lad.unit], b = PER[unit];
    if (a && b && a !== b) lad.bands.forEach(q => { q.s = +(q.s * a / b).toPrecision(6); });
    lad.unit = unit;
    lad.cat = unit === "kDa" ? "protein" : unit === "nt" ? "rna" : lad.cat === "rna" ? "rna" : "dna";
    return lad;
  }
  function checkLadder(p, lad, fitter) {
    const b = lad.bands, on = placed(lad).length, f = on > 1 ? (fitter || logFit)(ladderPoints(p, lad)) : null, warn = [];
    if (on > 1 && on < 4) warn.push("few");
    if (b.some((q, i) => i && q.y <= b[i - 1].y)) warn.push("order");
    if (f && f.r2 < 0.98) warn.push("r2");
    return { n: on, r2: f ? f.r2 : null, fit: f, warn };
  }
  function fmtSize(s, unit) {
    const d = s >= 1000 ? 0 : s >= 100 ? 0 : s >= 10 ? (unit === "kDa" ? 0 : 1) : s >= 1 ? 1 : 2;
    return unit === "bp" || unit === "nt" ? String(Math.round(s >= 1000 ? +s.toPrecision(3) : s)) : String(+s.toFixed(d));
  }

  // A ladder band is printed exactly as the maker lists it. Only estimates are rounded.
  const fmtBand = s => String(+(+s).toPrecision(6));

  // Bands in a one-dimensional lane profile. Returns [{ at, h }] with sub-sample centres, whichever way round the gel is exposed.
  function findPeaks(profile) {
    const n = profile.length;
    if (n < 12) return [];
    const g = (src, r) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let k = -3 * r; k <= 3 * r; k++) { const j = i + k; if (j < 0 || j >= n) continue; const q = Math.exp(-k * k / (2 * r * r)); s += src[j] * q; w += q; } o[i] = s / w; } return o; };
    const sm = g(profile, Math.max(1, Math.round(n / 500))), R = Math.max(6, Math.round(n / 22)), med = new Float64Array(n);
    for (let i = 0; i < n; i++) { const w = Array.prototype.slice.call(sm, Math.max(0, i - 2 * R), Math.min(n, i + 2 * R + 1)).sort((a, b) => a - b); med[i] = w[w.length >> 1]; }
    const base = g(med, R), dev = Array.from(sm, (v, i) => v - base[i]);
    const s = dev.slice().sort((a, b) => a - b), up = s[Math.floor(n * 0.985)], down = -s[Math.floor(n * 0.015)], sign = up >= down ? 1 : -1;
    const v = dev.map(q => q * sign), noise = s.map(q => Math.abs(q)).sort((a, b) => a - b)[Math.floor(n * 0.45)], top = Math.max(up, down);
    const floor = Math.max(top * 0.09, noise * 3, 1e-9), out = [];
    for (let i = 2; i < n - 2; i++) {
      if (v[i] < floor || v[i] < v[i - 1] || v[i] <= v[i + 1]) continue;
      let l = i, r = i; while (l > 0 && v[l - 1] <= v[l]) l--; while (r < n - 1 && v[r + 1] <= v[r]) r++; // <= walks across the flat top of an over-exposed band
      if (v[i] - Math.max(v[l], v[r]) < floor * 0.6) continue;
      let a = i, b = i, sw = 0, sx = 0; const half = v[i] * 0.6; while (a > l && v[a - 1] > half) a--; while (b < r && v[b + 1] > half) b++;
      for (let k = a; k <= b; k++) { const w = v[k] - half * 0.9; sw += w; sx += w * k; }
      out.push({ at: sw > 0 ? sx / sw : i, h: v[i] });
    }
    return out;
  }
  // Match a ladder (sizes, largest first) to peaks: try every pair of anchors, keep the line that explains most bands.
  // Returns one position per size, and which of them sit on a real peak.
  function matchBands(peaks, sizes, length) {
    const n = sizes.length, m = peaks.length, L = sizes.map(s => Math.log10(s)), tol = length * 0.03;
    if (n < 3 || m < 3) return null;
    const hmax = Math.max.apply(null, peaks.map(q => q.h));
    let best = null;
    for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
      if (L[i] === L[j]) continue;
      for (let k = 0; k < m - 1; k++) for (let l = k + 1; l < m; l++) {
        const b = (peaks[l].at - peaks[k].at) / (L[j] - L[i]), a = peaks[k].at - b * L[i];
        const y0 = a + b * L[0], y1 = a + b * L[n - 1];
        if (y0 < -length * 0.06 || y1 > length * 1.06 || y1 - y0 < length * 0.2) continue;
        const got = assign(peaks, L.map(v => a + b * v), tol);
        let score = 0; got.forEach(q => { if (q) score += 1 - Math.pow(q.e / tol, 2) * 0.5; });
        const inside = peaks.filter(q => q.at > y0 - tol && q.at < y1 + tol && q.h > hmax * 0.3).length, used = got.filter(q => q && peaks[q.k].h > hmax * 0.3).length;
        score -= (inside - used) * 0.5;
        if (!best || score > best.score + 1e-9) best = { score, a, b, got };
      }
    }
    if (!best) return null;
    let on = best.got.map((q, i) => q ? { x: L[i], y: peaks[q.k].at } : null), hits = on.filter(Boolean).length;
    // Real gels bend a little: refine with a gentle curve through the matched bands, then match once more.
    if (hits >= 4) {
      const c = quad(on.filter(Boolean)), pred = L.map(v => c[0] + c[1] * v + c[2] * v * v);
      if (pred.every((y, i) => !i || y > pred[i - 1])) { const g = assign(peaks, pred, tol), o2 = g.map((q, i) => q ? { x: L[i], y: peaks[q.k].at } : null), h2 = o2.filter(Boolean).length; if (h2 >= hits) { on = o2; hits = h2; best.pred = pred; } }
    }
    if (hits < Math.max(3, Math.ceil(n * 0.6))) return null;
    const known = on.map((q, i) => q ? { d: q.y, s: sizes[i] } : null).filter(Boolean), f = piecewise(known);
    return { at: on.map((q, i) => q ? q.y : f.distAt(sizes[i])), hit: on.map(Boolean), hits };
  }
  function assign(peaks, want, tol) { // nearest peak for each expected place, in order, each peak used once
    const out = []; let last = -1;
    want.forEach((y, i) => {
      let b = null; const lim = Math.min(tol, i + 1 < want.length ? Math.abs(want[i + 1] - y) * 0.75 : tol, i ? Math.abs(y - want[i - 1]) * 0.75 : tol);
      for (let k = last + 1; k < peaks.length; k++) { const e = Math.abs(peaks[k].at - y); if (e <= lim && (!b || e < b.e)) b = { k, e }; }
      if (b) last = b.k; out.push(b);
    });
    return out;
  }
  function quad(q) { // least-squares parabola
    const mx = q.reduce((s, t) => s + t.x, 0) / q.length, S = [0, 0, 0, 0, 0], T = [0, 0, 0];
    q.forEach(t => { const x = t.x - mx; for (let k = 0; k < 5; k++) S[k] += Math.pow(x, k); for (let k = 0; k < 3; k++) T[k] += t.y * Math.pow(x, k); });
    const M = [[S[0], S[1], S[2], T[0]], [S[1], S[2], S[3], T[1]], [S[2], S[3], S[4], T[2]]];
    for (let i = 0; i < 3; i++) { let r = i; for (let j = i + 1; j < 3; j++) if (Math.abs(M[j][i]) > Math.abs(M[r][i])) r = j; [M[i], M[r]] = [M[r], M[i]]; if (Math.abs(M[i][i]) < 1e-12) return [q[0].y, 0, 0]; for (let j = 0; j < 3; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k < 4; k++) M[j][k] -= f * M[i][k]; } }
    const c = M.map((r, i) => r[3] / r[i]);
    return [c[0] - c[1] * mx + c[2] * mx * mx, c[1] - 2 * c[2] * mx, c[2]];
  }
  // Push labels apart to a minimum gap while keeping each as near its band as possible.
  function spread(ys, gap) {
    const g = ys.map(y => ({ sum: y, n: 1, y }));
    const o = []; g.forEach(b => { o.push(b); while (o.length > 1) { const v = o[o.length - 1], u = o[o.length - 2]; if (u.y + (u.n - 1) * gap / 2 + gap <= v.y - (v.n - 1) * gap / 2) break; u.sum = u.y * u.n + v.y * v.n; u.n += v.n; u.y = u.sum / u.n; o.pop(); } });
    const out = []; o.forEach(b => { for (let i = 0; i < b.n; i++) out.push(b.y + (i - (b.n - 1) / 2) * gap); });
    return out;
  }

  /* ---------- annotations ---------- */
  const KIND = { box: "Box", ellipse: "Circle", label: "Label", arrow: "Arrow", edge: "Edge arrow", bracket: "Bracket", pen: "Drawing" };
  // TODO(unclear): the recording shows only the icons of the circle, bracket and pen tools; their controls here are our own.
  function newAnnot(p, kind, at) {
    const n = p.annots.filter(a => a.kind === kind).length + 1, a = { id: uid("a"), kind, name: KIND[kind] + " " + n, color: INK, auto: kind !== "edge" }; // auto = black or white, whichever shows, until a colour is picked
    const text = { text: "", font: 13, bold: false };
    if (kind === "box" || kind === "ellipse") Object.assign(a, text, { x: at.x - 25, y: at.y - 14, w: 50, h: 28, rot: 0, dash: "solid", bw: 1.5, radius: 0, fill: 0 });
    if (kind === "label") Object.assign(a, text, { x: at.x, y: at.y, rot: 0, boxed: false, dash: "solid", bw: 1.5, radius: 6, fill: 0 }); // TODO(unclear): Label and Tag are one tool with a switch
    if (kind === "arrow") Object.assign(a, text, { x1: at.x + 34, y1: at.y - 22, x2: at.x, y2: at.y, head: "solid", sw: 2 });
    if (kind === "edge") Object.assign(a, text, { side: at.x < p.crop.x + p.crop.w / 2 ? "left" : "right", y: clamp(at.y, p.crop.y, p.crop.y + p.crop.h), len: 24, head: "solid", sw: 2 });
    if (kind === "bracket") Object.assign(a, { x: at.x - 5, y: at.y - 24, w: 10, h: 48, flip: false, sw: 1.5 });
    if (kind === "pen") Object.assign(a, { pts: [[at.x, at.y]], sw: 2.5 });
    return a;
  }
  const boxOf = (a, measure) => {
    if (a.kind !== "label") return { x: a.x, y: a.y, w: a.w, h: a.h };
    const lines = (a.text || "Label").split("\n"), w = Math.max.apply(null, lines.map(t => measure(t, a.font, a.bold))), h = lines.length * a.font * 1.2, px = a.boxed ? 7 : 0, py = a.boxed ? 4 : 0;
    return { x: a.x - w / 2 - px, y: a.y - h / 2 - py, w: w + 2 * px, h: h + 2 * py };
  };
  function axisWidth(p, side, measure) {
    if (!p.page.axis) return 0;
    let w = 0;
    p.ladders.forEach(l => { if (l.side === side && l.bands.length) w += 16 + Math.max.apply(null, l.bands.map(b => measure(fmtBand(b.s), 11, !!b.ref)).concat(measure(l.unit, 11, false))); });
    return w ? w + 4 : 0;
  }
  function edgeLine(p, a, measure) {
    const left = a.side === "left", tip = left ? p.crop.x - 3 - axisWidth(p, "left", measure) : p.crop.x + p.crop.w + 3 + axisWidth(p, "right", measure);
    return { x1: left ? tip - a.len : tip + a.len, y1: a.y, x2: tip, y2: a.y };
  }
  function bounds(p, a, measure) {
    if (a.kind === "arrow" || a.kind === "edge") {
      const l = a.kind === "edge" ? edgeLine(p, a, measure) : a, t = arrowText(l, a, measure), xs = [l.x1, l.x2], ys = [l.y1, l.y2], m = a.sw * 2 + 2;
      if (t) { xs.push(t.x - t.w / 2, t.x + t.w / 2); ys.push(t.y - a.font * 0.6, t.y + a.font * 0.6); }
      return rectOf(xs, ys, m);
    }
    if (a.kind === "pen") return rectOf(a.pts.map(q => q[0]), a.pts.map(q => q[1]), a.sw);
    const b = boxOf(a, measure);
    if (!a.rot) return b;
    const o = centre(b), c = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(q => turn({ x: q[0], y: q[1] }, o, a.rot));
    return rectOf(c.map(q => q.x), c.map(q => q.y), 0);
  }
  function rectOf(xs, ys, m) { const x = Math.min.apply(null, xs) - m, y = Math.min.apply(null, ys) - m; return { x, y, w: Math.max.apply(null, xs) + m - x, h: Math.max.apply(null, ys) + m - y }; }
  function arrowText(l, a, measure) {
    if (!a.text) return null;
    const dx = l.x1 - l.x2, dy = l.y1 - l.y2, h = Math.hypot(dx, dy) || 1, w = measure(a.text, a.font, a.bold);
    return { x: l.x1 + dx / h * (w / 2 * Math.abs(dx / h) + a.font * 0.6 * Math.abs(dy / h) + 4), y: l.y1 + dy / h * (w / 2 * Math.abs(dx / h) + a.font * 0.6 * Math.abs(dy / h) + 4), w };
  }
  const segDist = (x, y, a, b, c, d) => { const u = c - a, v = d - b, t = clamp(((x - a) * u + (y - b) * v) / (u * u + v * v || 1), 0, 1); return Math.hypot(x - a - t * u, y - b - t * v); };
  // Distance from a point to an annotation; 0 when inside. The tool picks the nearest one under the finger.
  function distance(p, a, x, y, measure) {
    if (a.kind === "arrow" || a.kind === "edge") { const l = a.kind === "edge" ? edgeLine(p, a, measure) : a, t = arrowText(l, a, measure), d = segDist(x, y, l.x1, l.y1, l.x2, l.y2); return t ? Math.min(d, Math.hypot(Math.max(0, Math.abs(x - t.x) - t.w / 2), Math.max(0, Math.abs(y - t.y) - a.font * 0.6))) : d; }
    if (a.kind === "pen") return a.pts.length < 2 ? Math.hypot(x - a.pts[0][0], y - a.pts[0][1]) : Math.min.apply(null, a.pts.slice(1).map((q, i) => segDist(x, y, a.pts[i][0], a.pts[i][1], q[0], q[1])));
    const b = boxOf(a, measure), o = centre(b), q = a.rot ? turn({ x, y }, o, -a.rot) : { x, y };
    return Math.hypot(Math.max(0, Math.abs(q.x - o.x) - b.w / 2), Math.max(0, Math.abs(q.y - o.y) - b.h / 2));
  }
  function hit(p, x, y, tol, measure) {
    let best = null;
    p.annots.forEach(a => { const d = distance(p, a, x, y, measure); if (d <= tol && (!best || d <= best.d)) best = { a, d }; });
    return best ? best.a : null;
  }
  function handles(p, a, measure) {
    if (a.kind === "arrow") return [{ id: "tail", x: a.x1, y: a.y1 }, { id: "tip", x: a.x2, y: a.y2 }];
    if (a.kind === "edge") { const l = edgeLine(p, a, measure); return [{ id: "tail", x: l.x1, y: l.y1 }]; }
    if (a.kind === "box" || a.kind === "ellipse") return rectHandles(a).filter(h => h.id.length === 2);
    if (a.kind === "bracket") return rectHandles(a).filter(h => h.id === "n" || h.id === "s" || h.id === (a.flip ? "e" : "w"));
    return [];
  }
  function dragHandle(p, a, id, x, y) {
    if (a.kind === "arrow") { if (id === "tail") { a.x1 = x; a.y1 = y; } else { a.x2 = x; a.y2 = y; } }
    else if (a.kind === "edge") a.len = clamp(a.side === "left" ? a._tip - x : x - a._tip, 10, 120);
    else Object.assign(a, resizeRect(a, id, x, y, a.kind === "bracket" ? (id === "n" || id === "s" ? 12 : 4) : 6));
    return a;
  }
  function moveAnnot(p, a, dx, dy) {
    if (a.kind === "arrow") { a.x1 += dx; a.x2 += dx; a.y1 += dy; a.y2 += dy; }
    else if (a.kind === "edge") a.y = clamp(a.y + dy, p.crop.y, p.crop.y + p.crop.h);
    else if (a.kind === "pen") a.pts = a.pts.map(q => [q[0] + dx, q[1] + dy]);
    else { a.x += dx; a.y += dy; }
    return a;
  }
  // Drop near-duplicate points, then average neighbours, keeping both ends where the finger was.
  function smooth(pts, gap) {
    const q = pts.filter((t, i) => i === 0 || i === pts.length - 1 || Math.hypot(t[0] - pts[i - 1][0], t[1] - pts[i - 1][1]) > (gap || 0.6));
    let o = q;
    for (let k = 0; k < 2; k++) o = o.map((t, i) => i === 0 || i === o.length - 1 ? t : [(o[i - 1][0] + 2 * t[0] + o[i + 1][0]) / 4, (o[i - 1][1] + 2 * t[1] + o[i + 1][1]) / 4]);
    return o.map(t => [+t[0].toFixed(2), +t[1].toFixed(2)]);
  }

  /* ---------- the drawing, as a list of operations ---------- */
  // { t: "text", ... } or { t: "path", d: [["M", x, y], ...], stroke, w, dash, fill, alpha }
  function rrect(b, r) {
    r = clamp(r, 0, Math.min(b.w, b.h) / 2); const { x, y, w, h } = b, k = r * 0.4477;
    if (!r) return [["M", x, y], ["L", x + w, y], ["L", x + w, y + h], ["L", x, y + h], ["Z"]];
    return [["M", x + r, y], ["L", x + w - r, y], ["C", x + w - k, y, x + w, y + k, x + w, y + r], ["L", x + w, y + h - r], ["C", x + w, y + h - k, x + w - k, y + h, x + w - r, y + h],
      ["L", x + r, y + h], ["C", x + k, y + h, x, y + h - k, x, y + h - r], ["L", x, y + r], ["C", x, y + k, x + k, y, x + r, y], ["Z"]];
  }
  function oval(b) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = b.w / 2, ry = b.h / 2, k = 0.5523;
    return [["M", cx + rx, cy], ["C", cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry], ["C", cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy], ["C", cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry], ["C", cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy], ["Z"]];
  }
  const dashOf = (d, w) => d === "dash" ? [Math.max(4, w * 3), Math.max(3, w * 2)] : d === "dot" ? [0.01, Math.max(2.5, w * 2)] : null;
  function arrowOps(l, a) {
    const dx = l.x2 - l.x1, dy = l.y2 - l.y1, h = Math.hypot(dx, dy) || 1, ux = dx / h, uy = dy / h, s = Math.min(h, 4 + a.sw * 2.6), v = s * 0.55;
    const L = [l.x2 - ux * s - uy * v, l.y2 - uy * s + ux * v], R = [l.x2 - ux * s + uy * v, l.y2 - uy * s - ux * v], back = a.head === "solid" ? s * 0.8 : 0;
    const o = [{ t: "path", d: [["M", l.x1, l.y1], ["L", l.x2 - ux * back, l.y2 - uy * back]], stroke: a.color, w: a.sw, cap: a.head === "solid" ? "butt" : "round" }];
    if (a.head === "solid") o.push({ t: "path", d: [["M", l.x2, l.y2], ["L", L[0], L[1]], ["L", R[0], R[1]], ["Z"]], fill: a.color, alpha: 1 });
    if (a.head === "open") o.push({ t: "path", d: [["M", L[0], L[1]], ["L", l.x2, l.y2], ["L", R[0], R[1]]], stroke: a.color, w: a.sw, cap: "round" });
    return o;
  }
  function scene(p, measure, opts) {
    opts = opts || {};
    const o = [], c = p.crop;
    if (opts.lanes !== false && p.lanes.list.length) {
      const L = layoutLabels(p, measure);
      L.items.forEach(i => o.push({ t: "text", text: i.text, x: i.x, y: i.y, size: L.size, bold: p.lanes.bold, color: INK, align: L.rot === 0 ? "center" : "left", base: L.rot === 0 ? "bottom" : "middle", rot: -L.rot }));
    }
    if (p.page.axis && opts.axis !== false) {
      const col = { left: 0, right: 0 };
      p.ladders.forEach(lad => {
        if (!lad.bands.length) return;
        const left = lad.side === "left", dir = left ? -1 : 1, edge = (left ? c.x : c.x + c.w) + dir * col[lad.side], b = lad.bands.slice().sort((u, v) => u.y - v.y);
        const ys = spread(b.map(q => q.y), 11.5), ticks = p.ladderStyle.ticks, tx = edge + dir * 13;
        let wide = measure(lad.unit, 11, false);
        b.forEach((q, i) => {
          const text = fmtBand(q.s), moved = Math.abs(ys[i] - q.y) > 0.4; wide = Math.max(wide, measure(text, 11, !!q.ref));
          if (ticks === "out") o.push({ t: "path", d: moved ? [["M", edge + dir, q.y], ["L", edge + dir * 4, q.y], ["L", edge + dir * 8, ys[i]], ["L", edge + dir * 11, ys[i]]] : [["M", edge + dir, q.y], ["L", edge + dir * 11, q.y]], stroke: INK, w: 1 });
          if (ticks === "in") [["#FFFFFF", 2.6], [INK, 1]].forEach(s => o.push({ t: "path", d: [["M", edge, q.y], ["L", edge - dir * 7, q.y]], stroke: s[0], w: s[1] }));
          if (ticks !== "out" && moved) o.push({ t: "path", d: [["M", edge + dir * 2, q.y], ["L", edge + dir * 11, ys[i]]], stroke: INK, w: 0.6 });
          o.push({ t: "text", text, x: tx, y: ys[i], size: 11, bold: !!q.ref, color: INK, align: left ? "right" : "left", base: "middle", rot: 0 });
        });
        o.push({ t: "text", text: lad.unit, x: tx, y: Math.min(ys[0] - 14, c.y + 4), size: 11, bold: false, color: INK, align: left ? "right" : "left", base: "middle", rot: 0 });
        col[lad.side] += wide + 16;
      });
    }
    if (opts.annots !== false) p.annots.forEach(a => {
      if (a.kind === "arrow" || a.kind === "edge") {
        const l = a.kind === "edge" ? edgeLine(p, a, measure) : a, t = arrowText(l, a, measure);
        arrowOps(l, a).forEach(q => o.push(q));
        if (t) o.push({ t: "text", text: a.text, x: t.x, y: t.y, size: a.font, bold: a.bold, color: a.color, align: "center", base: "middle", rot: 0 });
      } else if (a.kind === "pen") {
        const q = a.pts, d = [["M", q[0][0], q[0][1]]];
        for (let i = 1; i < q.length - 1; i++) d.push(["Q", q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2]);
        d.push(["L", q[q.length - 1][0] + (q.length < 2 ? 0.01 : 0), q[q.length - 1][1]]);
        o.push({ t: "path", d, stroke: a.color, w: a.sw, cap: "round" });
      } else if (a.kind === "bracket") {
        const x0 = a.flip ? a.x : a.x + a.w, x1 = a.flip ? a.x + a.w : a.x, m = (x0 + x1) / 2, y = a.y, h = a.h, my = y + h / 2, r = Math.min(h / 4, a.w);
        o.push({ t: "path", d: [["M", x0, y], ["Q", m, y, m, y + r], ["L", m, my - r], ["Q", m, my, x1, my], ["Q", m, my, m, my + r], ["L", m, y + h - r], ["Q", m, y + h, x0, y + h]], stroke: a.color, w: a.sw, cap: "round" });
      } else {
        const b = boxOf(a, measure), m = centre(b), framed = a.kind !== "label" || a.boxed;
        if (framed) o.push({ t: "path", d: a.kind === "ellipse" ? oval(b) : rrect(b, a.radius), stroke: a.color, w: a.bw, dash: dashOf(a.dash, a.bw), cap: a.dash === "dot" ? "round" : "butt", fill: a.fill ? a.color : null, alpha: a.fill / 100, rot: a.rot, ox: m.x, oy: m.y });
        const text = a.text || (a.kind === "label" ? "Label" : "");
        if (text) text.split("\n").forEach((line, i, all) => o.push({ t: "text", text: line, x: m.x, y: m.y, dy: (i - (all.length - 1) / 2) * a.font * 1.2, size: a.font, bold: a.bold, color: a.color, align: "center", base: "middle", rot: a.rot || 0 }));
      }
    });
    return o;
  }

  /* ---------- page and export ---------- */
  function contentBounds(p, measure) {
    let r = { x: p.crop.x, y: p.crop.y, x1: p.crop.x + p.crop.w, y1: p.crop.y + p.crop.h };
    const add = b => { r.x = Math.min(r.x, b.x); r.y = Math.min(r.y, b.y); r.x1 = Math.max(r.x1, b.x + b.w); r.y1 = Math.max(r.y1, b.y + b.h); };
    if (measure) {
      if (p.lanes.list.length) labelBoxes(p, measure).forEach(add);
      const wl = axisWidth(p, "left", measure), wr = axisWidth(p, "right", measure);
      if (wl) r.x = Math.min(r.x, p.crop.x - wl); if (wr) r.x1 = Math.max(r.x1, p.crop.x + p.crop.w + wr);
      if (wl || wr) p.ladders.forEach(l => l.bands.forEach(b => add({ x: p.crop.x, y: b.y - 7, w: 1, h: 14 })));
      p.annots.forEach(a => add(bounds(p, a, measure)));
    }
    return { x: r.x, y: r.y, w: r.x1 - r.x, h: r.y1 - r.y };
  }
  // fresh = lay the page out again. Otherwise it keeps the user's arrangement and only grows when something would be cut off.
  function autoPage(p, measure, fresh) {
    if (!p.page.auto && !fresh) return p;
    const b = contentBounds(p, measure), c = p.crop, x = Math.min(b.x - 14, c.x - 40), y = Math.min(b.y - 14, c.y - 44), x1 = Math.max(b.x + b.w + 14, c.x + c.w + 40), y1 = Math.max(b.y + b.h + 14, c.y + c.h + 30);
    if (fresh) Object.assign(p.page, { x, y, w: x1 - x, h: y1 - y });
    else {
      const g = p.page, a = Math.min(g.x, b.x - 14), d = Math.min(g.y, b.y - 14), e = Math.max(g.x + g.w, b.x + b.w + 14), f = Math.max(g.y + g.h, b.y + b.h + 14);
      Object.assign(g, { x: a, y: d, w: e - a, h: f - d });
    }
    return p;
  }
  // TODO(unclear): what sets the PNG's resolution in the original. Here 1x is the photo's own resolution.
  const MAX_SIDE = 12000, MAX_AREA = 48e6;
  function exportSize(p, scale) {
    const native = p.image ? Math.max(2, 1 / p.photo.scale) : 3, W = Math.round(p.page.w * native), H = Math.round(p.page.h * native);
    const k = Math.min(1, MAX_SIDE / (W * scale), MAX_SIDE / (H * scale), Math.sqrt(MAX_AREA / (W * scale * H * scale)));
    return k === 1 ? { w: W * scale, h: H * scale, density: W * scale / p.page.w, page: { w: W, h: H }, capped: false }
      : { w: Math.floor(W * scale * k), h: Math.floor(H * scale * k), density: Math.floor(W * scale * k) / p.page.w, page: { w: W, h: H }, capped: true };
  }

  /* ---------- reading a saved file ---------- */
  // Copies only what a project may hold, with every value checked, so a damaged or foreign file cannot break the tool.
  function clean(raw) {
    if (!raw || typeof raw !== "object" || !raw.crop || !raw.lanes) return null;
    const N = (v, d, lo, hi) => { v = typeof v === "number" && isFinite(v) ? v : d; return clamp(v, lo == null ? -1e5 : lo, hi == null ? 1e5 : hi); };
    const S = (v, d, n) => typeof v === "string" ? v.slice(0, n || 80) : d, O = (v, l) => l.includes(v) ? v : l[0], A = v => Array.isArray(v) ? v : [];
    const col = v => /^#[0-9a-f]{6}$/i.test(v) ? v : INK, p = newProject(S(raw.name, "Imported gel")), q = raw.photo || {}, g = raw.page || {}, L = raw.lanes, ids = {};
    p.created = N(raw.created, Date.now(), 0, 1e14); p.edited = N(raw.edited, Date.now(), 0, 1e14); if (raw.id) p.id = S(raw.id, p.id, 60); p.folder = S(raw.folder, null, 60); p.trashed = raw.trashed > 0 ? N(raw.trashed, null, 0, 1e14) : null;
    p.step = O(raw.step, ["image", "lanes", "ladder", "highlight", "export"]);
    if (raw.image && raw.image.w > 0 && raw.image.h > 0) p.image = { key: S(raw.image.key, "", 60), w: N(raw.image.w, 1, 1), h: N(raw.image.h, 1, 1), name: S(raw.image.name, "") };
    p.photo = { cx: N(q.cx, 180), cy: N(q.cy, 200), scale: N(q.scale, 1, 1e-4, 200), rot: N(q.rot, 0, -180, 180), invert: !!q.invert, bright: N(q.bright, 0, -100, 100), contrast: N(q.contrast, 0, -100, 100), lock: !!q.lock };
    p.crop = { x: N(raw.crop.x, 55), y: N(raw.crop.y, 90), w: N(raw.crop.w, 250, 4), h: N(raw.crop.h, 220, 4) };
    p.page = { x: N(g.x, 0), y: N(g.y, 0), w: N(g.w, 360, 20), h: N(g.h, 370, 20), auto: g.auto !== false, white: g.white !== false, scale: O(g.scale, [1, 2, 3]), axis: g.axis !== false };
    p.lanes = { width: N(L.width, 24, 1), top: N(L.top, p.crop.y), bottom: N(L.bottom, p.crop.y + p.crop.h), font: N(L.font, 14, 6, 40), bold: L.bold !== false, rot: O(L.rot, [0, 45, 90]), dx: N(L.dx, 0, -400, 400), dy: N(L.dy, 0, -400, 400), lock: !!L.lock,
      list: A(L.list).slice(0, 60).map(l => { const id = uid("l"); ids[l.id] = id; return { id, name: S(l.name, ""), x: N(l.x, 0), pinned: !!l.pinned, ox: N(l.ox, 0, -2000, 2000), oy: N(l.oy, 0, -2000, 2000) }; }) };
    p.ladders = A(raw.ladders).slice(0, 2).map(l => ({ id: uid("m"), lane: ids[l.lane] || null, preset: S(l.preset, null), name: S(l.name, ""), cat: O(l.cat, ["protein", "dna", "rna"]), unit: O(l.unit, ["kDa", "kb", "bp", "nt"]), side: O(l.side, ["left", "right"]), auto: !!l.auto,
      bands: A(l.bands).filter(b => b && b.s > 0 && isFinite(b.s)).slice(0, 60).map(b => ({ id: uid("b"), s: b.s, ref: b.ref ? 1 : 0, colour: O(b.colour, [null, "orange", "green", "pink"]), y: N(b.y, 0), set: !!b.set })) }));
    p.ladderStyle = { ticks: O(raw.ladderStyle && raw.ladderStyle.ticks, ["out", "in", "none"]) };
    p.annots = A(raw.annots).slice(0, 500).filter(a => a && KIND[a.kind]).map(a => {
      const n = newAnnot(p, a.kind, { x: 0, y: 0 });
      Object.keys(n).forEach(k => {
        if (k === "id" || k === "kind") return;
        if (k === "pts") { const t = A(a.pts).filter(q => Array.isArray(q)).slice(0, 5000).map(q => [N(q[0], 0), N(q[1], 0)]); n.pts = t.length ? t : [[0, 0]]; }
        else if (k === "color") n.color = col(a.color);
        else if (k === "auto") n.auto = a.auto === true;
        else if (k === "dash") n.dash = O(a.dash, ["solid", "dash", "dot"]);
        else if (k === "head") n.head = O(a.head, ["solid", "open", "none"]);
        else if (k === "side") n.side = O(a.side, ["left", "right"]);
        else if (typeof n[k] === "number") n[k] = N(a[k], n[k], ["w", "h", "font", "sw", "bw", "len"].includes(k) ? 0.5 : null);
        else if (typeof n[k] === "boolean") n[k] = !!a[k];
        else n[k] = S(a[k], n[k], 300);
      });
      return n;
    });
    return p;
  }

  /* ---------- history ---------- */
  const strip = p => { const q = copy(p); ["step", "name", "edited", "created", "id", "v", "folder", "trashed"].forEach(k => delete q[k]); return JSON.stringify(q); };
  function history(p, limit) {
    let past = [], now = strip(p), next = [];
    const load = (t, s) => Object.assign(t, JSON.parse(s));
    return {
      commit(q) { const s = strip(q); if (s === now) return false; past.push(now); if (past.length > (limit || 80)) past.shift(); now = s; next = []; return true; },
      amend(q) { now = strip(q); },
      undo(q) { if (!past.length) return false; next.push(now); now = past.pop(); load(q, now); return true; },
      redo(q) { if (!next.length) return false; past.push(now); now = next.pop(); load(q, now); return true; },
      get canUndo() { return past.length > 0; }, get canRedo() { return next.length > 0; }
    };
  }

  /* ---------- a made-up gel for the example project and the tests ---------- */
  // Wells at the same height, ladder bands on a known log line, samples between them. Photo pixels.
  function exampleSpec(sizes) {
    const W = 1200, H = 900, n = 7, x0 = 130, step = (W - 2 * x0) / (n - 1), well = 118, a = Math.log10(sizes[0]), z = Math.log10(sizes[sizes.length - 1]);
    const yOf = s => 190 + (790 - 190) * (a - Math.log10(s)) / (a - z), big = sizes[0], pick = f => Math.pow(10, z + (a - z) * f);
    const lanes = Array.from({ length: n }, (_, i) => ({ x: x0 + i * step, bands: [] }));
    lanes[0].bands = sizes.map((s, i) => ({ s, y: yOf(s), i: i % 4 === 2 ? 1 : 0.62 }));
    [[[0.66, 1]], [[0.66, 0.9], [0.4, 0.5]], [[0.4, 1]], [[0.78, 0.35], [0.66, 0.35], [0.52, 0.4], [0.4, 0.45], [0.25, 0.5]], [[0.52, 0.8]], [[0.52, 0.45], [0.2, 0.9]]]
      .forEach((l, i) => { lanes[i + 1].bands = l.map(b => ({ s: pick(b[0]), y: yOf(pick(b[0])), i: b[1] })); });
    return { W, H, well, width: 84, lanes, big };
  }

  /* ---------- self-test ---------- */
  function selfTest() {
    const out = [], near = (a, b, e) => Math.abs(a - b) <= (e || 1e-6);
    const t = (name, f) => { let pass = false; try { pass = !!f(); } catch (e) { name += " (" + e.message + ")"; } out.push({ name, pass }); };
    const M = (s, z) => s.length * z * 0.55, img = { key: "k", w: 1200, h: 900 }, P = () => placePhoto(newProject("t"), Object.assign({}, img));
    const LAD = [250, 130, 100, 70, 55, 35, 25, 15, 10];
    t("photo to page and back is exact at 33 degrees", () => { const p = P(); rotatePhoto(p, 33); const a = toPage(p.photo, img, 317, 641), b = toPhoto(p.photo, img, a.x, a.y); return near(b.x, 317) && near(b.y, 641); });
    t("rotation keeps the point under the crop centre", () => { const p = P(); p.crop = { x: 70, y: 100, w: 90, h: 60 }; const o = centre(p.crop), a = toPhoto(p.photo, img, o.x, o.y); rotatePhoto(p, -47.5); const b = toPhoto(p.photo, img, o.x, o.y); return near(a.x, b.x) && near(a.y, b.y); });
    t("a crop handle moves only its own edges", () => { const r = resizeRect({ x: 10, y: 10, w: 100, h: 80 }, "se", 90, 70); return r.x === 10 && r.y === 10 && r.w === 80 && r.h === 60 && resizeRect(r, "w", 500, 0, 20).w === 20; });
    t("pinching scales the photo about the fingers", () => { const p = P(), at = { x: 130, y: 150 }, a = toPhoto(p.photo, img, at.x, at.y); scalePhoto(p, 1.7, at); const b = toPhoto(p.photo, img, at.x, at.y); return near(a.x, b.x) && near(a.y, b.y) && near(p.photo.scale, GEL_W / 1200 * 1.7); });
    t("brightness, contrast and invert tables", () => { const z = { invert: false, bright: 0, contrast: 0 }, i = lut(z), v = lut({ invert: true, bright: 0, contrast: 0 }), b = lut({ invert: false, bright: 100, contrast: 0 }), c = lut({ invert: false, bright: 0, contrast: -100 }); return i.every((q, k) => q === k) && v.every((q, k) => q === 255 - k) && b[0] === 255 && c[0] === c[255]; });
    t("lanes are evenly spaced across the gel", () => { const p = makeLanes(P(), 7), l = p.lanes.list; return l.length === 7 && near(l[0].x - p.crop.x, p.crop.w / 14) && l.every((q, i) => !i || near(q.x - l[i - 1].x, p.crop.w / 7)); });
    t("ladder sizes are printed exactly", () => fmtBand(1517) === "1517" && fmtBand(23130) === "23130" && fmtBand(1.517) === "1.517" && fmtBand(75) === "75");
    t("spacing markers by calculation never counts as evidence", () => { const p = makeLanes(P(), 3), l = presetBands(newLadder(p, p.lanes.list[0].id), { id: "x", name: "x", cat: "protein", unit: "kDa", bands: LAD.map(s => [s]) }); l.bands.forEach((b, i) => { b.y = 120 + i * 17 + (i % 2) * 9; b.set = true; }); refit(l); p.ladders = [l]; const a = checkLadder(p, l); rotate90(p); return a.n === 2 && a.warn.includes("few") && checkLadder(p, l).n === 0; });
    t("lanes are found in a gel with margins, gaps and faint lanes", () => { let ok = true; [[7, 60, 330, 1], [10, 30, 370, 1], [4, 90, 300, -1], [12, 20, 380, 1], [15, 14, 386, -1]].forEach(([n, a, b, sign], v) => { const W = 400, H = 300, st = (b - a) / n, d = new Float32Array(W * H); let r = 9 + v; const R = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < W * H; i++) d[i] = 128 + (R() - 0.5) * 12 + (i % W) * 0.05; for (let k = 0; k < n; k++) { const c = a + st * (k + 0.5), m = 2 + Math.floor(R() * 4); for (let q = 0; q < m; q++) { const y = 50 + R() * 220, h = (k % 3 === 1 ? 26 : 70) * sign; for (let j = -6; j <= 6; j++) for (let x = Math.round(c - st * 0.36); x <= c + st * 0.36; x++) { const i = (Math.round(y) + j) * W + x; if (i >= 0 && i < W * H) d[i] += h * Math.exp(-j * j / 8); } } } const f = findLanes(d, W, H); ok = ok && !!f && f.n === n && f.at.every((x, k) => Math.abs(x - (a + st * (k + 0.5))) < st * 0.15); }); return ok; });
    t("a photo without lanes is turned down", () => { const W = 200, H = 150, d = new Float32Array(W * H); let r = 5; for (let i = 0; i < d.length; i++) { r = (r * 16807) % 2147483647; d[i] = 90 + (r / 2147483647) * 10; } return findLanes(d, W, H) === null; });
    t("moving the last lane re-spaces lanes not moved by hand", () => { const p = makeLanes(P(), 5), l = p.lanes.list; moveLane(p, 2, l[2].x + 6); const x = l[2].x; moveLane(p, 4, l[4].x - 20); return l[2].x === x && near(l[3].x, (x + l[4].x) / 2) && near(l[1].x, (l[0].x + x) / 2); });
    t("lane geometry after a 90 degree turn", () => {
      const p = makeLanes(P(), 4), c = Object.assign({}, p.crop), f = p.lanes.list.map(l => (l.x - c.x) / c.w), q = toPhoto(p.photo, img, c.x, c.y + c.h); // bottom left goes to top left
      rotate90(p); const d = p.crop, r = toPage(p.photo, img, q.x, q.y);
      return near(d.w, c.h) && near(d.h, c.w) && near(r.x, d.x) && near(r.y, d.y) && p.lanes.list.every((l, i) => near((l.x - d.x) / d.w, f[i])) && p.lanes.top > d.y && p.lanes.bottom < d.y + d.h;
    });
    t("four quarter turns return to the start", () => { const p = makeLanes(P(), 4), s = JSON.parse(strip(p)); for (let i = 0; i < 4; i++) rotate90(p); return near(p.photo.cx, s.photo.cx) && near(p.photo.cy, s.photo.cy) && near(p.photo.rot, 0) && near(p.crop.x, s.crop.x) && p.lanes.list.every((l, i) => near(l.x, s.lanes.list[i].x)); });
    t("log fit recovers a known line within 1e-6", () => { const a = 2.6, b = -0.00213, f = logFit(LAD.map(s => ({ s, d: (Math.log10(s) - a) / b }))); return near(f.a, a) && near(f.b, b, 1e-9) && near(f.r2, 1) && near(f.sizeAt(f.distAt(42)), 42) && f.extrapolated(0) && !f.extrapolated((Math.log10(40) - a) / b); });
    t("piecewise passes through every band and is log-linear between", () => { const q = LAD.map((s, i) => ({ s, d: 100 + i * 60 + (i % 3) * 9 })), f = piecewise(q); return q.every(k => near(f.sizeAt(k.d), k.s) && near(f.distAt(k.s), k.d)) && near(f.sizeAt((q[2].d + q[3].d) / 2), Math.sqrt(100 * 70)); });
    t("outside the ladder the straight line is used and flagged", () => { const q = LAD.map((s, i) => ({ s, d: 100 + i * 60 })), f = piecewise(q), g = logFit(q); return near(f.sizeAt(20), g.sizeAt(20)) && f.extrapolated(20) && f.extrapolated(900) && !f.extrapolated(300); });
    t("moving the well line changes neither R-squared nor an estimate", () => { const p = makeLanes(P(), 3), l = presetBands(newLadder(p, p.lanes.list[0].id), { id: "x", name: "x", cat: "protein", unit: "kDa", bands: LAD.map(s => [s]) }); l.bands.forEach((b, i) => { b.y = 120 + i * 14 + (i % 2) * 3; b.set = true; }); const a = estimate(p, l, 171), r = checkLadder(p, l).r2; p.lanes.top += 9; return near(a.size, estimate(p, l, 171).size) && near(r, checkLadder(p, l).r2); });
    t("fit again spaces bands on a log scale between the end bands", () => { const l = { bands: [{ s: 10, y: 200 }, { s: 1000, y: 100 }, { s: 100, y: 190 }] }; refit(l); return l.bands[1].s === 100 && near(l.bands[1].y, 150); });
    t("ladder checks: few bands, wrong order, poor fit", () => { const p = makeLanes(P(), 3), l = newLadder(p, null); l.bands = [{ s: 100, y: 200, set: true }, { s: 50, y: 150, set: true }, { s: 20, y: 260, set: true }]; const w = checkLadder(p, l).warn; return w.includes("few") && w.includes("order") && w.includes("r2"); });
    t("typed bands wait in the right order and do not count until placed", () => { const p = makeLanes(P(), 3), l = newLadder(p, p.lanes.list[0].id); [20, 200, 50].forEach(s => addBand(p, l, s)); const wait = l.bands.every((b, i) => !i || b.y > l.bands[i - 1].y) && checkLadder(p, l).r2 === null && estimate(p, l, 150) === null; l.bands[0].y = 130; l.bands[2].y = 230; l.bands[0].set = l.bands[2].set = true; l.bands[1].y = 131; return wait && near(estimate(p, l, 180).size, Math.sqrt(4000)); });
    t("bp and kb convert, kDa only relabels", () => { const l = { unit: "bp", cat: "dna", bands: [{ s: 1500 }] }; convertUnit(l, "kb"); const a = l.bands[0].s; convertUnit(l, "bp"); const b = l.bands[0].s; convertUnit(l, "kDa"); return a === 1.5 && b === 1500 && l.bands[0].s === 1500; });
    t("bands are found and matched in a noisy, curved lane", () => {
      const n = 700, y = LAD.map(s => { const u = (Math.log10(250) - Math.log10(s)) / Math.log10(25); return 60 + 560 * (u + 0.10 * u * (1 - u)); }), v = new Float64Array(n); let r = 7;
      for (let i = 0; i < n; i++) { r = (r * 16807) % 2147483647; v[i] = 30 + i * 0.02 + (r / 2147483647 - 0.5) * 6; y.forEach((c, k) => { v[i] += (k === 3 ? 120 : 70) * Math.exp(-Math.pow((i - c) / 4, 2) / 2); }); }
      const ok = f => { const m = matchBands(findPeaks(f), LAD, n); return m && m.hits === 9 && m.at.every((q, i) => near(q, y[i], 1)); };
      return ok(v) && ok(v.map(q => 255 - q));
    });
    t("over-exposed bands with flat tops are found within one sample", () => { const c = [60, 140, 201, 300, 380], v = Array.from({ length: 450 }, (_, i) => Math.min(255, 40 + c.reduce((s, q) => s + 900 * Math.exp(-Math.pow((i - q) / 6, 2) / 2), 0))), q = findPeaks(v); return q.length === 5 && q.every((k, i) => near(k.at, c[i], 1)); });
    t("long level names shrink or slant instead of overlapping", () => { const p = makeLanes(P(), 7); const a = layoutLabels(p, M).adjusted; p.lanes.list.forEach(l => { l.name = "Contr"; }); const b = layoutLabels(p, M); p.lanes.list.forEach(l => { l.name = "Knockout 24 h"; }); const c = layoutLabels(p, M); return a === null && b.adjusted === "font" && b.size < 14 && c.rot === 45; });
    t("locked labels keep the angle and size that were chosen", () => { const p = makeLanes(P(), 7); p.lanes.list.forEach(l => { l.name = "Knockout 24 h"; }); const a = layoutLabels(p, M); p.lanes.lock = true; const b = layoutLabels(p, M); return a.rot === 45 && b.rot === 0 && b.size === 14 && b.adjusted === null; });
    t("labels move together and one by one, and survive a save", () => { const p = makeLanes(P(), 3), y = layoutLabels(p, M).items; p.lanes.dx = 5; p.lanes.dy = 9; p.lanes.list[1].ox = -3; p.lanes.list[1].oy = 4; const q = layoutLabels(clean(copy(p)), M).items; resetLabels(p); const z = layoutLabels(p, M).items; return near(q[0].x, y[0].x + 5) && near(q[0].y, y[0].y - 9) && near(q[1].x, y[1].x + 2) && near(q[1].y, y[1].y - 13) && near(z[1].x, y[1].x); });
    t("the page always holds every label, at any angle, even when sized by hand", () => [0, 45, 90].every(rot => { const p = makeLanes(P(), 7); p.lanes.list.forEach((l, i) => { l.name = "Knockout sample number " + i; }); Object.assign(p.lanes, { rot, lock: true, font: 22, dy: 30, dx: 20 }); Object.assign(p.page, { x: p.crop.x, y: p.crop.y, w: p.crop.w, h: p.crop.h, auto: false }); holdLabels(p, M); const g = p.page; return labelBoxes(p, M).every(b => b.x >= g.x && b.y >= g.y && b.x + b.w <= g.x + g.w && b.y + b.h <= g.y + g.h); }));
    t("axis labels keep their distance and order", () => { const y = spread([10, 11, 12, 40, 80, 81], 10); return y.every((q, i) => !i || q - y[i - 1] >= 10 - 1e-9) && near((y[0] + y[1] + y[2]) / 3, 11) && near(y[3], 40, 8); });
    t("annotations: hit, move and resize", () => { const p = P(), a = newAnnot(p, "box", { x: 100, y: 100 }); p.annots.push(a); const h = hit(p, 100, 100, 5, M) === a && !hit(p, 200, 200, 5, M); moveAnnot(p, a, 10, 5); dragHandle(p, a, "se", 200, 180); return h && a.x === 85 && near(a.x + a.w, 200) && near(a.y + a.h, 180); });
    t("export size is page pixels times the scale", () => { const p = P(), a = exportSize(p, 1), b = exportSize(p, 3); return a.w === Math.round(p.page.w * 1200 / GEL_W) && b.w === a.page.w * 3 && b.h === a.page.h * 3 && !b.capped; });
    t("a 50 megapixel photo is capped to a safe size", () => { const p = placePhoto(newProject("t"), { key: "k", w: 8160, h: 6120 }), a = exportSize(p, 3); return a.capped && a.w * a.h <= MAX_AREA && Math.abs(a.w / a.h - p.page.w / p.page.h) < 0.01; });
    t("the page keeps its arrangement and grows only when needed", () => { const p = P(), a = Object.assign({}, p.page); autoPage(p, M); const same = near(a.w, p.page.w) && near(a.x, p.page.x); p.annots.push(newAnnot(p, "label", { x: p.crop.x + 400, y: 200 })); autoPage(p, M); return same && p.page.w > a.w + 60 && near(p.page.x, a.x); });
    t("a project file survives a round trip and rubbish is rejected", () => { const p = makeLanes(P(), 3); p.ladders.push(presetBands(newLadder(p, p.lanes.list[0].id), { id: "x", name: "x", cat: "dna", unit: "bp", bands: [[500, 1], [100]] })); Object.keys(KIND).forEach(k => p.annots.push(newAnnot(p, k, { x: 90, y: 120 }))); const q = clean(copy(p)), bad = clean({ crop: {}, lanes: { list: [{ x: "?" }] }, annots: [{ kind: "box", color: "url(x)", w: "9" }, { kind: "zz" }] }); return q.annots.length === 7 && q.ladders[0].lane === q.lanes.list[0].id && near(q.lanes.list[2].x, p.lanes.list[2].x) && clean({}) === null && clean(null) === null && bad.annots.length === 1 && bad.annots[0].color === INK; });
    t("undo and redo", () => { const p = P(), h = history(p); makeLanes(p, 3); h.commit(p); p.photo.bright = 20; h.commit(p); const same = h.commit(p); h.undo(p); const a = p.photo.bright === 0 && p.lanes.list.length === 3; h.undo(p); const b = !p.lanes.list.length && !h.canUndo; h.redo(p); h.redo(p); return !same && a && b && p.photo.bright === 20 && p.lanes.list.length === 3 && !h.canRedo; });
    t("a saved layout fits a gel of another size", () => { const p = makeLanes(P(), 5); moveLane(p, 1, p.lanes.list[1].x + 5); const y = layoutOf(p, "n"), q = placePhoto(newProject("u"), { key: "z", w: 500, h: 900 }); applyLayout(q, y); return q.lanes.list.length === 5 && near((q.lanes.list[1].x - q.crop.x) / q.crop.w, (p.lanes.list[1].x - p.crop.x) / p.crop.w); });
    return out;
  }

  global.GelEngine = { clamp, copy, uid, INK, KIND, newProject, placePhoto, clearAnnotations, toPage, toPhoto, rotatePhoto, rotate90, movePhoto, scalePhoto, normalise, resizeRect, rectHandles, lut, plainPhoto,
    laneName, makeLanes, moveLane, moveLaneBand, moveLaneEdge, setLaneWidth, addLane, removeLane, laneRect, layoutLabels, labelBoxes, holdLabels, resetLabels, layoutOf, applyLayout,
    logFit, piecewise, estimate, ladderPoints, spaceBands, refit, placed, newLadder, presetBands, addBand, convertUnit, checkLadder, fmtSize, fmtBand, findLanes, setLanes, unplace, findPeaks, matchBands, spread,
    newAnnot, bounds, hit, distance, handles, dragHandle, moveAnnot, edgeLine, smooth, scene, contentBounds, autoPage, exportSize, clean, history, exampleSpec, selfTest };
})(typeof window !== "undefined" ? window : globalThis);

/* Fallbacks for the hooks the app provides (window.BenchHost, window.BenchLadders), so this file also runs alone.
   Anything the app defines wins. Delete this block when the app supplies every hook. */
(function () {
  "use strict";
  const D = window.GelHostDefaults = {};

  D.haptic = ms => { // browsers refuse to vibrate before the first tap
    const u = navigator.userActivation;
    if (navigator.vibrate && u && u.hasBeenActive) navigator.vibrate(ms || 8);
  };

  let toastTimer;
  D.toast = (msg, root) => { // the tool passes its own root, so this also works inside a shadow root
    if (!root) return;
    let t = root.querySelector(".gl-toast");
    if (!t) { t = document.createElement("div"); t.className = "gl-toast"; t.setAttribute("role", "status"); root.appendChild(t); }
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
        const r = indexedDB.open("benchside-gel", 1);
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
})();

/* The interface. GelTool.mount(root) builds the tool inside any element, including one in a shadow root.
   It returns { back(), flush(), project(), toScreen(x, y), unmount() }. back() is for the phone's back button:
   it returns false when there is nothing left to close. */
(function () {
  "use strict";
  const E = window.GelEngine, D = window.GelHostDefaults || {};
  const FONT = 'Figtree, system-ui, -apple-system, "Segoe UI", sans-serif', WORK = 2560, PANEL = 398, SMALL = 1000;
  const K = { p: "gel/project/", b: "gel/blob/", t: "gel/thumb/", y: "gel/layouts", f: "gel/prefs", d: "gel/folders" };
  const STEPS = [
    { id: "image", name: "Image", text: "Crop, straighten and adjust the photo.", col: "--g1", icon: "crop" },
    { id: "lanes", name: "Lanes", text: "Put a lane over each sample and name it.", col: "--g3", icon: "lanes" },
    { id: "ladder", name: "Ladder", text: "Mark the ladder to draw the size axis.", col: "--g5", icon: "ladderic" },
    { id: "highlight", name: "Highlight", text: "Optional: boxes, arrows and notes.", col: "--g6", icon: "mark" },
    { id: "export", name: "Export", text: "Drag the page edges, then save the picture.", col: "--g14", icon: "save" }
  ];
  const TOOLS = [["box", "Box", "Drag on the gel to draw a box, or tap to place one."], ["ellipse", "Circle", "Drag on the gel to draw a circle, or tap to place one."], ["label", "Text", "Tap where the text should go."],
    ["arrow", "Arrow", "Drag from the tail to the tip."], ["edge", "Edge arrow", "Tap beside the gel, level with the band the arrow should point at."], ["bracket", "Bracket", "Drag down the gel to draw a bracket, or tap to place one."], ["pen", "Pen", "Draw on the gel with your finger."]];
  const COLOURS = [["#111111", "Black"], ["#FFFFFF", "White"], ["#7A7F7C", "Grey"], ["#C62828", "Red"], ["#D9771E", "Orange"], ["#D9A400", "Yellow"], ["#2E8B57", "Green"], ["#1C8C9C", "Teal"], ["#1F5FBF", "Blue"], ["#C24A84", "Pink"]];
  const I = {
    lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3",
    guide: "M4 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-7a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h7z", swaptool: "M7 4L3 8l4 4M3 8h13M17 12l4 4-4 4M21 16H8", newfolder: "M3 6h6l2 2h10v11H3zM12 11v5M9.5 13.5h5", moveto: "M3 6h6l2 2h10v11H3zM10 13.500h6M13.500 11l2.500 2.500-2.500 2.500", select: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12l3 3 5-6", house: "M3.500 11L12 4l8.500 7M5.500 9.500V20h13V9.500", dots: "M5 12v.01M12 12v.01M19 12v.01", sort: "M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3", star: "M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z",
    back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6", more: "M12 5v.01M12 12v.01M12 19v.01", help: "M9 9.3a3 3 0 1 1 4.4 2.6c-1 .6-1.4 1.1-1.4 2.1M12 17.6v.01", plus: "M12 5v14M5 12h14",
    folder: "M3 7a2 2 0 0 1 2-2h4l2.500 2.500H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", restore: "M4 12a8 8 0 1 1 2.500 5.800M4 6v6h6",
    file: "M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 10v6M9.5 13.5L12 16l2.5-2.5", pencil: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3", trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5", copy: "M8 8h12v12H8zM4 16V4h12",
    crop: "M6 2v16h16M2 6h16v16", lanes: "M4 6c3-2 5 2 8 0s5 2 8 0M4 12c3-2 5 2 8 0s5 2 8 0M4 18c3-2 5 2 8 0s5 2 8 0", ladderic: "M7 4v16M7 5h9M7 10h6M7 15h9M7 20h6", mark: "M10 14H4V4h14v6M12 11l8 3-3.5 1.5L15 19z", save: "M12 4v10M8 10l4 4 4-4M5 14v5h14v-5",
    eye: "M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6", eyeoff: "M4 4l16 16M9.5 5.8A10 10 0 0 1 12 5.5C18.400 5.5 22 12 22 12a17 17 0 0 1-3 3.600M6 7.500A16 16 0 0 0 2 12s3.600 6.500 10 6.500a10 10 0 0 0 4-.8M10 10a3 3 0 0 0 4 4",
    undo: "M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10h-2", redo: "M15 6l5 5-5 5M20 11H10a5 5 0 0 0 0 10h2", turn: "M20 12a8 8 0 1 1-2.600-5.900M20 3v4.500h-4.500", half: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M12 8h5M12 12h8M12 16h5", sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M5 19l1.400-1.400M17.600 6.400L19 5",
    tune: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5", book: "M6 3h12v18l-6-4-6 4z", photo: "M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15 9v.01", camera: "M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7", grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", list: "M4 6h16M4 12h16M4 18h16", check: "M5 13l4 4L19 7", share: "M12 15V4M8 8l4-4 4 4M5 13v7h14v-7", x: "M6 6l12 12M18 6L6 18",
    box: "M4 6h16v12H4z", ellipse: "M12 5a8.500 7 0 1 0 0 14 8.500 7 0 0 0 0-14", arrow: "M4 12h16M14 6l6 6-6 6", edge: "M3 4v16M21 12H8M13 7l-5 5 5 5", pen: "M4 19c2-6 5-1 7-5s0-8 4-9 5 5 2 7M4 19v.01", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5", ruler: "M3 15L15 3l6 6L9 21zM7 11l2 2M10 8l3 3M13 5l2 2", warn: "M12 3l10 18H2zM12 10v5M12 18v.01", even: "M4 4v16M20 4v16M12 7v10M8 12h.01M16 12h.01", wand: "M5 19L15 9M17 3v4M15 5h4M19 11v3M17.500 12.500h3", swap: "M4 8h15l-4-4M20 16H5l4 4"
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
  const mctx = canvas(1, 1).getContext("2d"), widths = new Map();
  const fontOf = (size, bold) => (bold ? 700 : 500) + " " + size + "px " + FONT;
  function measure(text, size, bold) {
    const k = (bold ? "b" : "n") + text; let w = widths.get(k);
    if (w == null) { mctx.font = fontOf(100, bold); w = mctx.measureText(text).width / 100; if (widths.size > 3000) widths.clear(); widths.set(k, w); }
    return w * size;
  }
  // Paints GelEngine.scene() operations. The preview and the PNG both come through here.
  function paint(c, ops) {
    ops.forEach(o => {
      c.save();
      if (o.t === "text") {
        c.translate(o.x, o.y); if (o.rot) c.rotate(o.rot * Math.PI / 180);
        c.font = fontOf(o.size, o.bold); c.textAlign = o.align; c.textBaseline = o.base === "bottom" ? "alphabetic" : "middle"; c.fillStyle = o.color;
        c.fillText(o.text, 0, (o.dy || 0) + (o.base === "bottom" ? -o.size * 0.12 : o.size * 0.04));
      } else {
        if (o.rot) { c.translate(o.ox, o.oy); c.rotate(o.rot * Math.PI / 180); c.translate(-o.ox, -o.oy); }
        c.beginPath();
        o.d.forEach(q => { const a = q.slice(1); if (q[0] === "M") c.moveTo(...a); else if (q[0] === "L") c.lineTo(...a); else if (q[0] === "C") c.bezierCurveTo(...a); else if (q[0] === "Q") c.quadraticCurveTo(...a); else c.closePath(); });
        if (o.fill) { c.globalAlpha = o.alpha == null ? 1 : o.alpha; c.fillStyle = o.fill; c.fill(); c.globalAlpha = 1; }
        if (o.stroke && o.w > 0) { c.strokeStyle = o.stroke; c.lineWidth = o.w; c.lineCap = o.cap || "butt"; c.lineJoin = o.cap === "round" ? "round" : "miter"; if (o.dash) c.setLineDash(o.dash); c.stroke(); }
      }
      c.restore();
    });
  }
  // Applies the brightness, contrast and invert table to canvas pixels, a strip at a time. See-through pixels are left alone.
  function applyLut(c, table, x, y, w, h) {
    x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y)); w = Math.min(c.canvas.width - x, Math.ceil(w)); h = Math.min(c.canvas.height - y, Math.ceil(h));
    if (w <= 0 || h <= 0) return;
    for (let r = 0; r < h; r += 512) {
      const n = Math.min(512, h - r), d = c.getImageData(x, y + r, w, n), a = d.data;
      for (let i = 0; i < a.length; i += 4) if (a[i + 3]) { a[i] = table[a[i]]; a[i + 1] = table[a[i + 1]]; a[i + 2] = table[a[i + 2]]; }
      c.putImageData(d, x, y + r);
    }
  }
  const toBlob = (c, type, q) => new Promise(ok => c.toBlob(ok, type || "image/png", q));
  const decode = blob => createImageBitmap(blob, { imageOrientation: "from-image" });
  const fileName = s => (s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").trim().slice(0, 60) || "gel");
  const ago = t => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

  function mount(root) {
    if (root.gelTool) return root.gelTool;
    let p = null, hist = null, img = null, step = "image", screen = "home", dead = false;
    let sel = null, tool = null, laneSel = null, measuring = false, reading = null, hidden = false, wheelN = 6, bandsShut = {}, sheetH = null, typing = false, tallest = 0, live = false, busy = false, wide = false, rot0 = 0;
    const view = { k: 1, x: 0, y: 0, auto: true }, dropped = new Set(), layers = [];
    let prefs = { sort: "edited", view: "grid" };

    /* ---------- hooks ---------- */
    const host = k => { const h = window.BenchHost; return h && h[k] != null ? (typeof h[k] === "function" ? h[k].bind(h) : h[k]) : D[k]; };
    const ladders = () => (window.BenchHost && window.BenchHost.ladders) || window.BenchLadders;
    const buzz = ms => { try { host("haptic")(ms || 8); } catch (e) { /* no motor */ } };
    const toast = m => { const h = window.BenchHost; if (h && h.toast) h.toast(m); else D.toast(m, root); };
    const store = () => host("store");
    const keys = async prefix => (await store().list(prefix) || []).map(k => typeof k === "string" ? k : k && k.key).filter(k => k && k.startsWith(prefix));
    const S = id => STEPS.find(s => s.id === id);
    const lane = id => p.lanes.list.find(l => l.id === id);
    const annot = id => p.annots.find(a => a.id === id);

    root.addEventListener("pointerdown", () => { const t = root.querySelector(".gl-toast"); if (t) t.hidden = true; }, true); // a message never stays in the way of the next touch
    root.tabIndex = -1; root.replaceChildren();
    const app = el("div", { class: "gl-app" }); root.append(app);

    /* ---------- menus, dialogs and sheets ---------- */
    function layer(node, o) {
      o = o || {};
      const note = root.querySelector(".gl-toast"); if (note) note.hidden = true;
      const was = root.getRootNode().activeElement, back = el("div", { class: "gl-layer" + (o.clear ? " clear" : "") }, node);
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
      const box = el("div", { class: "gl-menu" + (pad ? " pad" : ""), role: pad ? "group" : "menu" }), close = layer(box, { clear: true });
      box.append(...make(close).filter(Boolean));
      const r = root.getBoundingClientRect(), a = anchor.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
      box.style.left = E.clamp(a.right - r.left - w, 10, Math.max(10, r.width - w - 10)) + "px";
      const below = a.bottom - r.top + 6, H = box.parentNode.clientHeight;
      box.style.top = (below + h <= H - 10 ? below : Math.max(10, Math.min(a.top - r.top - h - 6, H - h - 10))) + "px";
      const f = box.querySelector("button"); if (f && !pad) f.focus({ preventScroll: true });
      return close;
    }
    const mi = (close, icon, text, fn, red) => el("button", { class: red ? "gl-red" : "", role: "menuitem", onclick: () => { close(); fn(); } }, ic(icon, 21), text);
    function ask(o) {
      return new Promise(done => {
        const inp = o.input == null ? null : el("input", { class: "gl-in", value: o.input, maxlength: 60, "aria-label": o.title, enterkeyhint: "done", autocomplete: "off" });
        const yes = () => { if (inp && !inp.value.trim()) return inp.focus(); close(inp ? inp.value.trim() : true); };
        const box = el("div", { class: "gl-dlg", role: "dialog", "aria-modal": "true", "aria-label": o.title }, el("h2", null, o.title), o.text && el("p", null, o.text), inp,
          el("div", { class: "end" }, o.only ? null : el("button", { class: "gl-btn", onclick: () => close(null) }, "Cancel"), el("button", { class: "gl-btn " + (o.danger ? "danger" : "main"), onclick: yes }, o.ok || "OK")));
        const close = layer(box, { done });
        if (inp) { inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); yes(); } }; inp.focus(); inp.select(); } else box.querySelector(".end").lastChild.focus();
      });
    }
    function sheet(title, make, done) {
      const scroll = el("div", { class: "scroll" }), top = el("div"), box = el("div", { class: "gl-up", role: "dialog", "aria-modal": "true", "aria-label": title },
        el("header", null, el("h2", null, title), el("button", { class: "gl-ib soft", "aria-label": "Close", onclick: () => close(null) }, ic("x"))), top, scroll);
      const close = layer(box, { done });
      make(scroll, close, top);
      return close;
    }
    /* ---------- tool guide: the same card and questions as every other BenchSide tool ---------- */
    const LEAD = "Label a gel or blot in five steps: straighten the photo, mark the lanes, place the ladder, point things out, and save the figure.", GUIDE = [["What is this tool for?", "Turning a gel or blot photo into a labelled figure: crop and straighten it, name the lanes, draw the size axis from your ladder, add arrows and boxes, and save a PNG."], ["Does it change my photo?", "No. The original stays untouched. Crop, rotation, brightness, contrast and invert are applied when the picture is drawn, and the same setting always covers the whole gel."], ["My lane names are cut off or too close. What can I do?", "In Lanes, open Lane names. Pick 0°, 45° or 90°, change the size, and use Up, down and Side to side to move every name. Drag one name on the picture to move only that one. The page grows so names are never cut off in the saved picture."], ["How do I add lanes?", "Tap Find lanes in the photo, or pick the number yourself. Drag a round handle to move one lane, the arrows on the first lane to change the width and height, and set the top edge at the bottom of the wells."], ["How does the ladder work?", "Pick your ladder. BenchSide looks for its bands in the marker lane and puts a marker on each one it finds. A filled marker is in place, and an empty one is only a guess, so drag it onto its band or tap it if it is already right."], ["What does R² tell me?", "How well log size against distance fits a straight line, using only the markers that are in place. Below 0.98, or with fewer than four markers, check the markers before you trust a size."], ["Can I trust a measured size?", "Treat it as an estimate. It depends on the gel, the buffer and how the protein or DNA runs. A band outside the ladder is marked as extrapolated."], ["Where do the ladders come from?", "From the Ladders tool, including any you saved there. A list you type here can be saved back to it. Lots differ, so check the sheet that came with yours."], ["Is it fine to adjust a figure for a paper?", "Even changes to the whole image are usually accepted if you say so in the legend. Do not hide bands, and keep the original file. Check the journal’s image rules."]];
    function guide() {
      const h = window.BenchHost; if (h && h.guide) return h.guide("gel", LEAD, GUIDE);
      sheet("Gel labeller guide", s => {
        const rows = GUIDE.map((g, i) => { const a = el("p", { hidden: i > 0 }, g[1]), b = el("button", { "aria-expanded": String(i === 0), onclick: () => { const on = a.hidden; rows.forEach(r => { r.a.hidden = true; r.b.setAttribute("aria-expanded", "false"); }); a.hidden = !on; b.setAttribute("aria-expanded", String(on)); buzz(5); } }, el("span", null, g[0]), ic("down", 18)); return { a, b, n: el("div", { class: "gl-qa" }, b, a) }; });
        s.append(el("div", { class: "gl-lead" }, LEAD), ...rows.map(r => r.n));
      });
    }

    /* ---------- header ---------- */
    const tell = s => { const h = window.BenchHost; if (h && h.screen) h.screen(s); }; // lets the app hide its bottom bar while a project is open
    function header(title, onback, onmenu, icon, onname) {
      const h = window.BenchHost, can = onback || (h && h.close && (() => host("close")())), t = el("span", null, title);
      return el("header", { class: "gl-head" }, can ? el("button", { class: "gl-ib", "aria-label": "Back", onclick: can }, ic("back")) : el("span", { style: "width:44px" }),
        el("h1", { class: onname ? "item" : "" }, icon, onname ? el("button", { class: "name", "aria-label": "Rename project", onclick: onname }, t, ic("pencil", 16)) : t),
        h && h.switchTool ? el("button", { class: "gl-ib", "aria-label": "Switch tool", title: "Switch tool", onclick: e => { buzz(); host("switchTool")(e.currentTarget); } }, ic("swaptool", 24)) : null,
        onmenu ? el("button", { class: "gl-ib", "aria-label": "More options", "aria-haspopup": "menu", onclick: e => onmenu(e.currentTarget) }, ic("more")) : el("span", { style: "width:44px" }));
    }

    const HOME = { title: "Gel / Blot", tint: "var(--g6)", mark: () => { const m = el("span", { style: "display:grid;flex:none;color:var(--g6)", "aria-hidden": "true" }); m.innerHTML = window.BSIcons ? BSIcons.svg("gel", 28) : ""; return m; } };
    const SORT = [["edited", "Last edited"], ["created", "Newest first"], ["name", "Name A to Z"]];
    const homeMenu = a => menu(a, c => [
      mi(c, "guide", "Tool guide", guide),
      mi(c, "sort", "Sort: " + (SORT.find(s => s[0] === prefs.sort) || SORT[0])[1], () => menu(a, c2 => SORT.map(s => { const b = mi(c2, "check", s[1], () => { prefs.sort = s[0]; savePrefs(); }); if (prefs.sort !== s[0]) b.firstChild.style.visibility = "hidden"; return b; }))),
      prefs.view === "grid" ? mi(c, "list", "List view", () => { prefs.view = "list"; savePrefs(); }) : mi(c, "grid", "Grid view", () => { prefs.view = "grid"; savePrefs(); }),
      folder ? mi(c, "pencil", "Rename folder", () => folderEdit(folders.find(f => f.id === folder))) : null, folder ? mi(c, "trash", "Delete folder", () => folderDelete(folders.find(f => f.id === folder)), true) : null,
      !folder && window.BenchHost && window.BenchHost.quickAccess ? mi(c, "star", prefs.quick ? "Remove from bottom bar" : "Put in bottom bar", async () => { const on = !prefs.quick; if (await host("quickAccess")("gel", on) === false) return; prefs.quick = on; savePrefs(); }) : null, mi(c, "file", "Open a project file", importFile)]);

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
      const known = id => folders.some(f => f.id === id), live = all.filter(q => !q.trashed), bin = all.filter(q => q.trashed), list = live.filter(q => folder ? q.folder === folder : !known(q.folder)), old = app.querySelector(".gl-home"), y = old ? old.scrollTop : 0;
      list.sort((a, b) => prefs.sort === "name" ? a.name.localeCompare(b.name, undefined, { numeric: true }) : b[prefs.sort] - a[prefs.sort]);
      if (picked) { picked = new Set(Array.from(picked).filter(id => list.some(q => q.id === id))); if (!list.length) picked = null; }
      const box = el("div", { class: "gl-col" + (old ? " still" : "") }); if (old) box.style.animation = "none";
      if (picked) box.append(el("div", { class: "gl-picked" }));
      else box.append(el("div", { class: "gl-new" }, el("button", { class: "gl-btn main", onclick: camera }, ic("plus", 20), "New gel"),
        folder ? null : el("button", { class: "gl-ib", "aria-label": "New folder", title: "New folder", onclick: () => folderEdit() }, ic("newfolder")),
        bin.length ? el("button", { class: "gl-ib gl-bin", "aria-label": "Trash, " + some(bin.length, "project", "projects"), title: "Trash", onclick: trashSheet }, ic("trash"), el("i", null, bin.length > 99 ? "99+" : bin.length)) : null));
      if (folder && !picked) box.append(el("div", { class: "gl-crumb" }, el("button", { onclick: () => { folder = null; home(); } }, ic("house", 18), "Home"), el("i", null, "›"), el("span", null, folders.find(f => f.id === folder).name)));
      if (!folder && !picked && folders.length) box.append(el("div", { class: "gl-folders" }, folders.map(f => { const n = live.filter(q => q.folder === f.id).length; return el("button", { "aria-label": "Folder " + f.name + ", " + some(n, "project", "projects"), onclick: () => { folder = f.id; buzz(); home(); } }, folderArt(f.color || FCOL[0][1]), el("b", null, f.name), el("span", null, some(n, "project", "projects"))); })));
      if (!live.length && !folder) box.append(el("div", { class: "gl-empty" }, art(), el("h2", null, "No gels yet"), el("p", null, "Label lanes, draw the size axis from your ladder, add arrows and boxes, and save a figure.")), el("button", { class: "gl-eg", onclick: example }, el("i", null, "Recommended"), ic("plus", 18), "Example gel"));
      else if (!list.length && folder) box.append(el("p", { class: "gl-hint", style: "text-align:center;padding:36px 20px;font-size:16px" }, "This folder is empty. Open a project’s menu and choose Move to."));
      else {
        const grid = el("div", { class: "gl-grid" + (prefs.view === "list" ? " list" : "") });
        list.forEach((q, i) => {
          const pic = el("img", { class: "pic", alt: "" }), more = a => cardMenu(a, q); thumbInto(pic, q);
          let timer, held = false; const stop = () => clearTimeout(timer);
          const open = el("button", { class: "open", "aria-pressed": picked ? String(picked.has(q.id)) : null, onclick: () => { if (held) { held = false; return; } if (!picked) return openProject(q.id); buzz(5); if (picked.has(q.id)) picked.delete(q.id); else picked.add(q.id); open.setAttribute("aria-pressed", picked.has(q.id)); pickBar(); },
            onpointerdown: e => { held = false; if (picked) return; const x = e.clientX, y = e.clientY; stop(); timer = setTimeout(() => { held = true; buzz(15); more(dots); eatClick(); }, 520); open.onpointermove = m => { if (Math.hypot(m.clientX - x, m.clientY - y) > 8) stop(); }; },
            onpointerup: stop, onpointercancel: stop, onpointerleave: stop, oncontextmenu: e => { e.preventDefault(); if (!held && !picked) { stop(); more(dots); } } }, pic, el("span", { class: "t" }, el("b", null, q.name), el("small", null, SUB(q))), picked ? el("span", { class: "tick" }, ic("check", 16)) : null);
          const dots = el("button", { class: "gl-ib soft", "aria-label": "Options for " + q.name, onclick: e => more(e.currentTarget) }, ic("dots"));
          const card = el("div", { class: "gl-card" }, open, picked ? null : dots); card.style.animation = old ? "none" : ""; card.style.animationDelay = Math.min(i, 8) * 40 + "ms"; grid.append(card);
        });
        box.append(grid);
      }
      const main = el("main", { class: "gl-home" }, box); app.replaceChildren(header(HOME.title, null, homeMenu, HOME.mark()), main); layout(); main.scrollTop = y; pickBar();
      if (D.storeIsMemory && !warned && !(window.BenchHost && window.BenchHost.store)) { warned = true; toast("This browser blocks storage. Projects are lost when you close the page."); }
    }
    const SUB = q => { const n = q.lanes.list.length, l = q.ladders.find(k => k.bands.length); return n ? some(n, "lane", "lanes") + (l && l.preset ? " · " + l.name.replace(/( Prestained)?( Protein| DNA| RNA)?( Ladder| Standard.*)$/, "") : l ? " · own ladder" : "") : q.image ? "No lanes yet" : "Plan without a photo"; };
    const thumbInto = (pic, q) => store().get(K.t + q.id).then(t => { if (typeof t === "string" && t.startsWith("data:image/")) pic.src = t; else pic.style.visibility = "hidden"; }).catch(() => {});
    const savePrefs = () => { store().set(K.f, prefs).catch(() => {}); home(); };
    const cardMenu = (a, q) => menu(a, c => [
      mi(c, "pencil", "Rename", async () => { const n = await ask({ title: "Rename project", input: q.name, ok: "Save" }); if (n) { q.name = n; q.edited = Date.now(); await put(q); home(); } }),
      mi(c, "copy", "Duplicate", () => duplicate([q.id])), mi(c, "select", "Select", () => { picked = new Set([q.id]); home(); }), mi(c, "moveto", "Move to…", () => moveSheet([q.id])), mi(c, "trash", "Delete", () => toTrash([q.id]), true)]);
    function pickBar() {
      const bar = app.querySelector(".gl-picked"); if (!bar || !picked) return; const n = picked.size, ids = () => Array.from(picked), done = () => { picked = null; home(); }, b = (text, fn, cls) => el("button", { class: "gl-btn " + (cls || ""), disabled: !n, onclick: fn }, text);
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
          const inp = el("input", { class: "gl-in", value: f ? f.name : "", maxlength: 40, "aria-label": "Folder name", enterkeyhint: "done", autocomplete: "off" }), cols = el("div", { class: "gl-cols", role: "group", "aria-label": "Folder colour" }, FCOL.map(c => el("button", { "aria-label": c[0], "aria-pressed": String(c[1] === col), style: "background:" + c[1], onclick: e => { col = c[1]; Array.from(cols.children).forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); buzz(5); } })));
          const go = async () => { const n = inp.value.trim(); if (!n) return inp.focus(); if (f) Object.assign(f, { name: n, color: col }); else { made = { id: E.uid("f"), name: n, color: col }; folders.push(made); } await store().set(K.d, folders).catch(() => toast("Could not save. Check the free space on this device.")); close(); done(f || made); if (!back) home(); };
          inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); go(); } };
          s.append(el("label", null, el("span", { class: "gl-cap" }, "Folder name"), inp), el("div", null, el("span", { class: "gl-cap" }, "Colour"), cols), el("button", { class: "gl-btn main wide", style: "min-height:58px;border-radius:18px;font-size:18px", onclick: go }, f ? "Save" : "Create folder")); setTimeout(() => inp.focus(), 60);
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
        const row = (f, on) => el("div", { class: "gl-pick" }, el("button", { "aria-pressed": String(on), onclick: () => go(f.id) }, el("i", { class: "gl-dot", style: "background:" + (f.color || "var(--surface)") }), el("b", null, f.name), on ? ic("check", 18) : null));
        s.append(row({ id: null, name: "Home" }, same === null), ...folders.map(f => row(f, same === f.id)), el("button", { class: "gl-add", onclick: async () => { const f = await folderEdit(null, true); if (f) go(f.id); } }, ic("plus", 20), "New folder"));
      });
    }
    async function trashSheet() {
      let bin = (await everything()).filter(q => q.trashed).sort((a, b) => b.trashed - a.trashed);
      sheet("Trash", s => {
        const fill = () => s.replaceChildren(...(bin.length ? [el("p", { class: "gl-hint" }, "Deleted projects stay here until you empty the trash."),
          el("button", { class: "gl-btn danger wide", onclick: async () => { if (!await ask({ title: "Empty the trash?", text: (bin.length === 1 ? "1 project and its photo" : bin.length + " projects and their photos") + " will be deleted from this device. This cannot be undone.", ok: "Empty trash", danger: true })) return; for (const q of bin) await wipe(q); bin = []; fill(); home(); } }, ic("trash", 18), "Empty trash"),
          ...bin.map(q => { const pic = el("img", { class: "pic", alt: "" }); thumbInto(pic, q); return el("div", { class: "gl-pick" }, pic, el("div", { class: "txt" }, el("b", null, q.name), el("span", null, gone(q.trashed))),
            el("button", { class: "gl-ib back", "aria-label": "Restore " + q.name, title: "Restore", onclick: async () => { q.trashed = null; if (!folders.some(f => f.id === q.folder)) q.folder = null; await put(q); bin = bin.filter(k => k !== q); fill(); home(); } }, ic("restore", 20)),
            el("button", { class: "gl-ib kill", "aria-label": "Delete " + q.name + " forever", title: "Delete forever", onclick: async () => { if (!await ask({ title: "Delete “" + q.name + "” forever?", text: "This deletes the project and its photo from this device. It cannot be undone.", ok: "Delete forever", danger: true })) return; await wipe(q); bin = bin.filter(k => k !== q); fill(); home(); } }, ic("trash", 20))); })]
          : [el("p", { class: "gl-hint", style: "text-align:center;padding:20px 0 10px;font-size:16px" }, "Nothing here. Deleted projects show up in this list.")]));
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
    function art() { // a little gel on a light box
      const t = document.createElement("template"), bar = (x, y, c, o) => `<rect x="${x}" y="${y}" width="14" height="5" rx="2.500" fill="${c}" opacity="${o || 1}"/>`;
      t.innerHTML = `<svg width="150" height="118" viewBox="0 0 150 118" fill="none" aria-hidden="true"><rect x="8" y="92" width="134" height="18" rx="7" fill="var(--surface-2)" stroke="var(--edge)" stroke-width="2.500"/><circle cx="126" cy="101" r="3" fill="var(--live)"/><rect x="20" y="10" width="110" height="78" rx="9" fill="var(--g14)" fill-opacity=".22" stroke="var(--edge)" stroke-width="2.500"/>` +
        [30, 53, 76, 99].map(x => `<path d="M${x + 1} 19v4h16v-4" stroke="var(--edge)" stroke-width="2" stroke-linejoin="round"/>`).join("") + [34, 43, 52, 61, 71].map((y, i) => bar(32, y, "var(--g5)", i === 2 ? 1 : 0.75)).join("") + bar(55, 47, "var(--g6)") + bar(78, 47, "var(--g6)", 0.6) + bar(78, 66, "var(--g6)") + bar(101, 57, "var(--g6)") + "</svg>";
      if (window.BSArt) t.innerHTML = BSArt.svg("gel", 180);
      return t.content.firstChild;
    }

    /* ---------- camera ---------- */
    let stream = null, visit = 0;
    const stopCam = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
    async function camera() {
      screen = "camera"; tell("camera"); root.style.setProperty("--tb", "100px"); const me = ++visit, here = () => screen === "camera" && me === visit; let busy = false, lost = 0;
      const native = window.BenchHost && window.BenchHost.pickImage, main = el("main", { class: "gl-cam" });
      app.replaceChildren(header("New gel", home2, null), main);
      const pick = async from => { let f = null; try { f = await host("pickImage")(from); } catch (e) { toast(from === "camera" ? "The camera could not be opened." : "The photo could not be opened."); } if (f && screen === "camera") { stopCam(); startWith(f); } };
      const links = () => [el("button", { class: "link", onclick: () => pick("gallery") }, "Choose from library"), el("button", { class: "link", onclick: () => { stopCam(); startWith(null); } }, "Plan without image")];
      const intro = (text, label, go) => main.replaceChildren(ic("camera", 52), el("p", null, text), el("button", { class: "gl-btn main", onclick: go }, label), ...links());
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
        const gone = () => { if (!here() || stream !== s) return; stopCam(); const b = main.querySelector(".gl-shut"); if (b) b.disabled = true; if (lost++ < 2) again(); else { lost = 0; intro("The camera stopped. Another app may be using it.", "Try again", start); } };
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
        const l = links(), shut = el("button", { class: "gl-shut", "aria-label": "Take photo", onclick: snap, disabled: true }), ready = () => { if (v.readyState >= 2 && v.videoWidth > 16) shut.disabled = false; };
        v.addEventListener("loadeddata", ready); v.addEventListener("resize", ready);
        const poll = setInterval(() => { if (!here() || stream !== s) return clearInterval(poll); if (s.getVideoTracks()[0].readyState === "ended") return gone(); if (!snapping) ready(); }, 200); // in case an event came too early
        main.replaceChildren(v, el("div", { class: "bar" }, l[0], shut, l[1]));
      };
      intro("Allow camera access to take photos directly in the app.", native ? "Take a photo" : "Enable camera", start);
      if (!native) try { const s = await navigator.permissions.query({ name: "camera" }); if (s.state === "granted" && here()) start(); } catch (e) { /* not supported */ }
    }
    const home2 = () => { stopCam(); home(); };
    async function startWith(file, name) {
      let n = 1; const used = (await everything().catch(() => [])).map(q => q.name); while (used.includes("Gel " + n)) n++; const q = E.newProject(name || "Gel " + n); q.folder = folder;
      if (file && !await attach(q, file)) return screen === "camera" ? camera() : home();
      if (!file) E.autoPage(q, measure, true);
      await put(q); enter(q);
      return true;
    }
    // Stores the original file untouched and puts it on the page.
    async function attach(q, file) {
      wait(true);
      try {
        const bmp = await decode(file), image = { key: E.uid("i"), w: bmp.width, h: bmp.height, name: String(file.name || "").slice(0, 80) };
        await store().set(K.b + image.key, file);
        free2(img); img = working(bmp, image.key);
        if (q.lanes.list.length || q.annots.length) { // a photo added to a plan is fitted into the plan
          const c = q.crop; q.image = image; q.photo = { cx: c.x + c.w / 2, cy: c.y + c.h / 2, scale: Math.min(c.w / image.w, c.h / image.h), rot: 0, invert: false, bright: 0, contrast: 0 }; q.ladders.forEach(E.unplace); // markers set on another photo prove nothing here
        } else E.placePhoto(q, image);
        return true;
      } catch (e) {
        await ask({ title: "That photo could not be added", text: e && e.name === "QuotaExceededError" ? "This device is out of space for it." : "Try a JPEG or PNG picture.", only: true });
        return false;
      } finally { wait(false); }
    }
    const free2 = i => { if (i) [i.work, i.mini, i.workAdj, i.miniAdj].forEach(free); };
    function working(bmp, key) { // screen-sized copies; the full-size bitmap is let go at once
      const cut = (from, w, h, max) => { const k = Math.min(1, max / Math.max(w, h)), c = canvas(w * k, h * k), x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(from, 0, 0, c.width, c.height); return c; };
      const work = cut(bmp, bmp.width, bmp.height, WORK); if (bmp.close) bmp.close();
      return { key, work, mini: cut(work, work.width, work.height, SMALL) };
    }
    function wait(on, text) { let b = root.querySelector(".gl-wait"); if (b) b.remove(); if (on) root.append(b = el("div", { class: "gl-layer gl-wait" }, el("div", { class: "gl-dlg", role: "status" }, el("h2", null, text || "Opening the photo…")))); }

    /* ---------- example, project files ---------- */
    async function example() {
      const all = ladders().list(), lad = all.find(l => l.cat === "protein" && !l.custom) || all[0];
      if (!lad) return toast("No ladders are available for the example.");
      wheelN = 7; const spec = E.exampleSpec(lad.bands.map(b => b[0])), c = canvas(spec.W, spec.H), x = c.getContext("2d");
      const g = x.createLinearGradient(0, 0, 0, spec.H); g.addColorStop(0, "#1d2321"); g.addColorStop(0.5, "#262d2a"); g.addColorStop(1, "#1a1f1d"); x.fillStyle = g; x.fillRect(0, 0, spec.W, spec.H);
      x.filter = "blur(2px)";
      spec.lanes.forEach(l => {
        const w = spec.width; x.fillStyle = "rgba(255,255,255,.035)"; x.fillRect(l.x - w / 2, spec.well, w, spec.H - spec.well - 60);
        x.strokeStyle = "rgba(255,255,255,.30)"; x.lineWidth = 3; x.strokeRect(l.x - w / 2, spec.well - 34, w, 32);
        l.bands.forEach(b => { const q = x.createLinearGradient(0, b.y - 9, 0, b.y + 9); q.addColorStop(0, "rgba(232,244,238,0)"); q.addColorStop(0.5, `rgba(232,244,238,${b.i})`); q.addColorStop(1, "rgba(232,244,238,0)"); x.fillStyle = q; x.beginPath(); x.roundRect(l.x - w / 2 + 3, b.y - 9, w - 6, 18, 7); x.fill(); });
      });
      x.filter = "none";
      const d = x.getImageData(0, 0, spec.W, spec.H); let r = 11; for (let i = 0; i < d.data.length; i += 4) { r = (r * 16807) % 2147483647; const n = (r / 2147483647 - 0.5) * 14; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0);
      const f = await toBlob(c, "image/png"); free(c);
      if (await startWith(f, "Example gel")) toast("A made-up gel, with " + lad.name.split(" ")[0] + " in lane 1");
    }
    const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
    async function saveFile() {
      wait(true, "Making the file…");
      try {
        const o = E.copy(p), blob = p.image ? await store().get(K.b + p.image.key) : null;
        const f = new Blob([JSON.stringify({ app: "benchside-gel", v: 1, project: o, photo: blob ? await b64(blob) : null })], { type: "application/json" });
        wait(false); await host("share")(f, fileName(p.name) + ".gel.json");
      } catch (e) { wait(false); if (!e || e.name !== "AbortError") toast("The project file could not be made."); }
    }
    function importFile() {
      const i = el("input", { type: "file", accept: ".json,application/json", style: "position:absolute;width:1px;height:1px;opacity:0" });
      i.onchange = async () => {
        const f = i.files[0]; i.remove(); if (!f) return;
        try {
          const o = JSON.parse(await f.text()), q = E.clean(o && o.project); if (!q || o.app !== "benchside-gel") throw 0;
          q.id = E.uid("g"); q.created = q.edited = Date.now(); q.trashed = null; q.folder = folder;
          const m = /^data:(image\/[a-z0-9.+-]+);base64,/i.exec(o.photo || "");
          if (q.image && m) { const s = atob(o.photo.slice(m[0].length)), a = new Uint8Array(s.length); for (let k = 0; k < s.length; k++) a[k] = s.charCodeAt(k); const b = new Blob([a], { type: m[1] }), t = await decode(b); q.image.w = t.width; q.image.h = t.height; t.close(); q.image.key = E.uid("i"); await store().set(K.b + q.image.key, b); } else q.image = null;
          if (await put(q)) enter(q);
        } catch (e) { ask({ title: "That file did not open", text: "Choose a file made with “Save project file” in this tool.", only: true }); }
      };
      i.addEventListener("cancel", () => i.remove()); root.append(i); i.click();
    }

    /* ---------- saving ---------- */
    let timer = null, thumbTimer = null, chain = Promise.resolve();
    function save() { clearTimeout(timer); timer = setTimeout(flush, 350); clearTimeout(thumbTimer); thumbTimer = setTimeout(thumb, 1500); }
    function flush() { clearTimeout(timer); timer = null; if (!p) return chain; const q = E.copy(p); return chain = chain.then(() => put(q)); }
    async function thumb() {
      clearTimeout(thumbTimer); if (!p) return;
      const id = p.id, c = canvas(320, 240), x = c.getContext("2d"), g = p.crop, k = Math.max(320 / g.w, 240 / g.h);
      x.fillStyle = "#fff"; x.fillRect(0, 0, 320, 240); content(x, { k, x: 160 - (g.x + g.w / 2) * k, y: 120 - (g.y + g.h / 2) * k }, { bare: true });
      const u = c.toDataURL("image/jpeg", 0.8); free(c);
      await store().set(K.t + id, u).catch(() => {});
    }
    let probe = null;
    // Is the page dark at this point? Marks that still have their automatic colour use the answer.
    function inkAt(x, y) {
      const r = p.crop; if (!p.image || !img || x < r.x || y < r.y || x > r.x + r.w || y > r.y + r.h) return E.INK;
      const o = E.toPhoto(p.photo, p.image, x, y), k = img.mini.width / p.image.w, n = Math.max(3, Math.round(img.mini.width / 60)), a = Math.round(o.x * k - n / 2), b = Math.round(o.y * k - n / 2);
      if (a < 0 || b < 0 || a + n > img.mini.width || b + n > img.mini.height) return E.INK;
      probe = probe || canvas(64, 64).getContext("2d", { willReadFrequently: true }); probe.clearRect(0, 0, n, n); probe.drawImage(img.mini, a, b, n, n, 0, 0, n, n);
      const d = probe.getImageData(0, 0, n, n).data, t = E.lut(p.photo); let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.3 * t[d[i]] + 0.59 * t[d[i + 1]] + 0.11 * t[d[i + 2]];
      return s / (d.length / 4) < 120 ? "#FFFFFF" : E.INK;
    }
    const autoInk = a => { if (a.auto) { const b = E.bounds(p, a, measure); a.color = inkAt(b.x + b.w / 2, b.y + b.h / 2); } };
    function changed() { p.annots.forEach(autoInk); p.edited = Date.now(); E.autoPage(p, measure); if (step === "lanes") E.holdLabels(p, measure); if (hist.commit(p)) save(); syncBar(); if (view.auto) fit(true); redraw(); }

    /* ---------- editor ---------- */
    const cv = el("canvas", { "aria-label": "Gel page" }), stage = el("div", { class: "gl-stage" }, cv), bUndo = el("button", { class: "gl-ib", "aria-label": "Undo", onclick: () => travel("undo") }, ic("undo")), bRedo = el("button", { class: "gl-ib", "aria-label": "Redo", onclick: () => travel("redo") }, ic("redo")), bEye = el("button", { class: "gl-ib" });
    const fLeft = el("div", { class: "gl-float", style: "left:12px" }, bUndo, bRedo), fRight = el("div", { class: "gl-float" }, bEye), busyBox = el("div", { class: "gl-busy", hidden: true }, "Opening the photo…");
    stage.append(busyBox, fLeft, fRight);
    const grip = el("div", { class: "gl-grip", role: "separator", "aria-orientation": "horizontal", "aria-label": "Resize panel", tabindex: 0 }), title = el("div", { class: "gl-title" }), body = el("div", { class: "gl-body" }), foot = el("div", { class: "gl-foot" });
    const panel = el("section", { class: "gl-sheet" }, grip, el("div", { class: "gl-pane" }, title, body, foot)), edit = el("main", { class: "gl-edit" }, stage, panel), c2 = cv.getContext("2d");
    let head = null;

    async function openProject(id) {
      const q = E.clean(await store().get(K.p + id));
      if (!q) { toast("That project could not be opened."); return home(); }
      enter(q);
    }
    function enter(q) {
      p = q; hist = E.history(p); step = p.step === "ladder" && !p.lanes.list.length ? "lanes" : p.step; screen = "edit"; tell("edit"); picked = null;
      sel = tool = laneSel = reading = null; measuring = hidden = false; sheetH = null; view.auto = true; dropped.clear(); bandsShut = {};
      setHead(); app.replaceChildren(head, edit); go(step); needPhoto();
    }
    function setHead() { const h = header(p.name, leave, editMenu, null, rename); if (head && head.isConnected) head.replaceWith(h); head = h; }
    // a tap that lands while a project is closing, or on its screen after it has closed, does nothing
    ["pointerdown", "click", "input", "change"].forEach(k => root.addEventListener(k, e => { if (root.inert || (!p && edit && edit.contains(e.target))) { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); } }, true));
    async function leave() { root.inert = true; try { await leaveNow(); } finally { root.inert = false; } }
    async function leaveNow() { // back to the list
      if (typing) blurField();
      await flush(); await thumb();
      const gone = Array.from(dropped).filter(k => !p.image || k !== p.image.key); p = null; hist = null; free2(img); img = null;
      if (gone.length) await dropBlobs(gone).catch(() => {});
      home();
    }
    async function needPhoto() { // after opening a project, or undoing a change of photo
      const q = p; if (!q || !q.image || (img && img.key === q.image.key)) { busyBox.hidden = true; return redraw(); }
      const key = q.image.key; busyBox.hidden = false;
      try { const b = await store().get(K.b + key), bmp = await decode(b); if (p !== q || !p.image || p.image.key !== key) { bmp.close(); return; } free2(img); img = working(bmp, key); }
      catch (e) { if (p === q) toast("The photo for this project is missing. Your labels are kept."); }
      busyBox.hidden = true; redraw();
    }
    async function rename() { const n = await ask({ title: "Rename project", input: p.name, ok: "Save" }); if (n && p) { p.name = n; p.edited = Date.now(); setHead(); save(); } }
    const editMenu = a => p && menu(a, c => [mi(c, "guide", "Tool guide", guide), mi(c, "pencil", "Rename", rename), mi(c, "share", "Share picture", exportPNG), mi(c, "file", "Save project file", saveFile), el("hr"),
      mi(c, "turn", "Clear annotations", async () => { if (await ask({ title: "Clear annotations?", text: "This removes every lane, label, box and callout. The photograph is kept.", ok: "Clear", danger: true })) { E.clearAnnotations(p); E.autoPage(p, measure, true); p.page.auto = true; sel = laneSel = reading = null; measuring = false; changed(); go(step === "ladder" ? "lanes" : step); } }, true),
      mi(c, "trash", "Delete project", async () => { if (await ask({ title: "Delete “" + p.name + "”?", text: "It goes to the trash. You can restore it from there.", ok: "Delete", danger: true })) { clearTimeout(timer); clearTimeout(thumbTimer); timer = null; await flush(); await thumb(); const id = p.id, gone = Array.from(dropped).filter(k => !p.image || k !== p.image.key); p = null; free2(img); img = null; if (gone.length) await dropBlobs(gone).catch(() => {}); await toTrash([id]); } }, true)]);
    function travel(way) {
      if (typing) blurField();
      if (!hist[way](p)) return;
      if (sel && !annot(sel)) sel = null; if (laneSel && !lane(laneSel)) laneSel = null; reading = null; buzz();
      if (step === "ladder" && !p.lanes.list.length) return go("lanes"), save();
      save(); render(); needPhoto(); if (view.auto) fit(true);
    }

    const whole = () => { if (!p.image || p.photo.rot % 90) return false; const w = p.image.w * p.photo.scale, h = p.image.h * p.photo.scale, t = Math.abs(p.photo.rot) === 90, W = t ? h : w, H = t ? w : h, c = p.crop; return Math.abs(c.x - (p.photo.cx - W / 2)) < 0.6 && Math.abs(c.y - (p.photo.cy - H / 2)) < 0.6 && Math.abs(c.w - W) < 0.6 && Math.abs(c.h - H) < 0.6; };
    const touched = id => id === "image" ? !!p.image && (!!p.photo.rot || !E.plainPhoto(p.photo) || !whole()) : id === "lanes" ? p.lanes.list.length > 0 : id === "ladder" ? p.ladders.some(l => l.bands.length) : id === "highlight" ? p.annots.length > 0 : false;
    const order = () => STEPS.filter(s => s.id !== "ladder" || p.lanes.list.length);
    function go(id) {
      if (typing) blurField();
      if (step === "image" && id !== "image" && p.photo.rot !== rot0) { const l = p.ladders.filter(q => E.placed(q).length); if (l.length) { l.forEach(q => q.lane && p.image ? place(q, true) : E.unplace(q)); hist.commit(p); save(); toast("The photo was turned. Check the ladder markers."); } }
      if (id === "image") rot0 = p.photo.rot;
      if (step === "image" && id !== "image" && !whole() && E.normalise(p)) { hist.commit(p); save(); }
      const same = step === id; step = p.step = id; tool = null; measuring = false; reading = null; if (id !== "highlight") sel = null; if (id !== "lanes") laneSel = null;
      if (!same) save();
      view.auto = true; render(true); fit(!same);
    }
    function render(top) {
      if (!p) return;
      const s = S(step), o = order(), y = body.scrollTop;
      root.style.setProperty("--step", `var(${s.col})`);
      const setting = step === "lanes" && p.lanes.list.length ? laneSettings : step === "ladder" ? ladderSettings : null;
      title.replaceChildren(ic(s.icon, 26), el("div", null, el("b", null, s.name), el("small", null, o.indexOf(s) + 1 + "/" + o.length), el("p", null, s.text)), setting ? el("button", { class: "gl-ib", "aria-label": s.name + " settings", onclick: e => setting(e.currentTarget) }, ic("tune")) : "");
      body.replaceChildren(...PANES[step]().flat(2).filter(Boolean));
      syncBar(); layout(); body.scrollTop = top ? 0 : y;
    }
    function syncBar() {
      const o = order(), i = o.findIndex(s => s.id === step), last = step === "export";
      foot.className = "gl-foot" + (last ? " two" : "");
      const main = typing ? el("button", { class: "gl-btn main", onpointerdown: e => e.preventDefault(), onclick: blurField }, ic("check", 18), "Done")
        : last ? el("button", { class: "gl-btn main", onclick: exportPNG, disabled: busy }, busy ? "Making the picture…" : "Export as PNG", busy ? null : ic("save", 20))
          : el("button", { class: "gl-btn main", onclick: () => go(o[i + 1].id) }, touched(step) ? "Next" : "Skip", ic("next", 18));
      foot.replaceChildren(el("button", { class: "gl-ib", "aria-label": "Previous step", disabled: i === 0, style: i === 0 ? "opacity:.35" : "", onclick: () => go(o[i - 1].id) }, ic("back")),
        el("nav", { class: "gl-pills", "aria-label": "Steps" }, STEPS.map(s => { const off = !o.includes(s); return el("button", { class: (s.id === step ? "now " : "") + (touched(s.id) ? "done" : ""), style: `--p:var(${s.col})`, "aria-label": s.name, "aria-current": s.id === step ? "step" : null, disabled: off, title: off ? "Create lanes first" : s.name, onclick: () => go(s.id) }, el("i", null, ic(s.icon, 19))); })), main);
      bUndo.hidden = !hist.canUndo; bRedo.hidden = !hist.canRedo; syncEye();
    }
    const syncEye = () => { bEye.replaceChildren(ic(hidden ? "eyeoff" : "eye")); bEye.setAttribute("aria-label", hidden ? "Show guides" : "Hide guides"); bEye.setAttribute("aria-pressed", hidden); };
    // Tap to toggle, or hold to look at the clean picture for a moment.
    { let t = 0, was = false; const off = () => { if (!t) return; const held = Date.now() - t > 350; t = 0; hidden = held ? was : !was; syncEye(); redraw(); };
      bEye.addEventListener("pointerdown", e => { bEye.setPointerCapture(e.pointerId); t = Date.now(); was = hidden; hidden = true; redraw(); }); bEye.addEventListener("pointerup", off); bEye.addEventListener("pointercancel", off);
      bEye.addEventListener("click", e => { if (e.detail === 0) { hidden = !hidden; syncEye(); redraw(); } }); bEye.addEventListener("contextmenu", e => e.preventDefault()); }

    /* ---------- layout of the sheet and the view ---------- */
    let sheetPx = 0;
    function layout() {
      const W = root.clientWidth, H = root.clientHeight, vv = window.visualViewport;
      const kb = vv && Math.abs(vv.scale - 1) < 0.02 ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      root.style.setProperty("--kb", kb > 80 ? kb + "px" : "0px");
      if (!typing) tallest = H;
      const short = typing && (kb > 80 || H < tallest - 120);
      root.classList.toggle("gl-wide", W >= 720); root.classList.toggle("gl-narrow", W < 384); root.classList.toggle("gl-side", W >= 720 && screen === "edit"); root.classList.toggle("gl-short", H - (kb > 80 ? kb : 0) < 560);
      if (screen !== "edit" || !p) return;
      const before = wide; wide = W >= 720;
      const EH = edit.clientHeight, g = wide ? 0 : grip.offsetHeight, min = g + title.offsetHeight + foot.offsetHeight + 30;
      if (wide) { panel.style.height = "100%"; sheetPx = 0; }
      else {
        const kids = Array.from(body.children), natural = min + kids.reduce((s, k) => s + k.offsetHeight + 12, -10), def = Math.min(natural, Math.max(min + 60, EH * 0.52));
        sheetPx = Math.round(E.clamp(short ? EH - 60 : sheetH == null ? def : sheetH, min, Math.max(min, EH - 56))); panel.style.height = sheetPx + "px"; root.style.setProperty("--tb", sheetPx + 12 + "px");
      }
      const r = wide ? PANEL : 0, b = wide ? 12 : sheetPx - g + 10; fLeft.style.bottom = fRight.style.bottom = b + "px"; fRight.style.right = r + 12 + "px";
      fLeft.style.visibility = fRight.style.visibility = EH - sheetPx > 40 ? "" : "hidden";
      if (before !== wide) view.auto = true;
      if (view.auto) fit(false); redraw();
    }
    const seen = () => ({ w: edit.clientWidth - (wide ? PANEL : 0), h: edit.clientHeight - (wide ? 0 : sheetPx) });
    let glide = null;
    function fit(soft) {
      if (!p || screen !== "edit") return;
      const v = seen(), full = step === "image" || step === "export", b = full ? p.page : E.contentBounds(p, measure), k0 = v.h > 260 ? 58 : 10, side = step === "lanes" && p.lanes.list.length ? 26 : 12, bottom = full && !wide ? 10 : k0;
      const k = E.clamp(Math.min((v.w - 2 * side) / b.w, (v.h - 12 - bottom) / b.h), 0.1, 4), room = v.h - 12 - bottom - b.h * k, to = { k, x: (v.w - b.w * k) / 2 - b.x * k, y: 12 + Math.max(0, room / 2, Math.min(room, 50)) - b.y * k };
      cancelAnimationFrame(glide);
      if (!soft || calm()) { Object.assign(view, to); return redraw(); }
      const from = { k: view.k, x: view.x, y: view.y }, t0 = performance.now(), tick = t => { const u = Math.min(1, (t - t0) / 190), e = 1 - Math.pow(1 - u, 3); ["k", "x", "y"].forEach(q => { view[q] = from[q] + (to[q] - from[q]) * e; }); draw(); if (u < 1) glide = requestAnimationFrame(tick); };
      glide = requestAnimationFrame(tick);
    }
    { let g = null; const down = e => { if (wide || e.target.closest("button")) return; g = { y: e.clientY, h: sheetPx, t: Date.now(), m: false }; e.currentTarget.setPointerCapture(e.pointerId); }, move = e => { if (!g) return; const d = g.y - e.clientY; if (!g.m && Math.abs(d) < 5) return; g.m = true; sheetH = Math.max(60, g.h + d); layout(); };
      const up = e => { if (!g) return; const tap = !g.m && e.type === "pointerup"; g = null; if (tap && e.currentTarget === grip) nudge(); }, nudge = () => { const small = title.offsetHeight + foot.offsetHeight + grip.offsetHeight + 40; sheetH = sheetPx > small ? 0 : null; layout(); };
      [grip, title].forEach(n => { n.addEventListener("pointerdown", down); n.addEventListener("pointermove", move); n.addEventListener("pointerup", up); n.addEventListener("pointercancel", up); });
      grip.addEventListener("keydown", e => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); sheetH = sheetPx + (e.key === "ArrowUp" ? 40 : -40); layout(); } if (e.key === "Enter" || e.key === " ") { e.preventDefault(); nudge(); } }); }
    const blurField = () => { const a = root.getRootNode().activeElement; if (a && a.blur) a.blur(); };
    const isText = n => n && n.matches && n.matches('input:not([type=range]):not([type=color]):not([type=file])');
    body.addEventListener("focusin", e => { if (isText(e.target)) { typing = true; syncBar(); layout(); setTimeout(() => { if (e.target && e.target.isConnected) e.target.scrollIntoView({ block: "nearest" }); }, 60); } });
    body.addEventListener("focusout", () => { if (typing) setTimeout(() => { if (isText(root.getRootNode().activeElement)) return; typing = false; if (p) { syncBar(); layout(); } }, 0); });
    body.addEventListener("keydown", e => { if (e.key === "Enter" && isText(e.target)) { e.preventDefault(); if (!e.target.dataset.keep) e.target.blur(); } });

    /* ---------- drawing ---------- */
    function photoCanvas(px) { // px = how large the photo is on screen
      const ph = p.photo, small = live || px <= SMALL, raw = small ? img.mini : img.work;
      if (E.plainPhoto(ph)) return raw;
      const k = small ? "miniAdj" : "workAdj", sig = [ph.invert, ph.bright, ph.contrast].join();
      if (!img[k]) { img[k] = canvas(raw.width, raw.height); img[k].getContext("2d", { willReadFrequently: true }); }
      if (img[k].sig !== sig) { const x = img[k].getContext("2d"); x.clearRect(0, 0, raw.width, raw.height); x.drawImage(raw, 0, 0); applyLut(x, E.lut(ph), 0, 0, raw.width, raw.height); img[k].sig = sig; }
      return img[k];
    }
    function putPhoto(c, src) { const ph = p.photo, w = p.image.w * ph.scale, h = p.image.h * ph.scale; c.save(); c.translate(ph.cx, ph.cy); c.rotate(ph.rot * Math.PI / 180); c.imageSmoothingQuality = "high"; c.drawImage(src, -w / 2, -h / 2, w, h); c.restore(); }
    function outline(c) { c.fillStyle = "#F4F6F5"; c.fillRect(p.crop.x, p.crop.y, p.crop.w, p.crop.h); c.strokeStyle = "#111"; c.lineWidth = 1; c.strokeRect(p.crop.x, p.crop.y, p.crop.w, p.crop.h); }
    function content(c, v, o) {
      const g = p.page, r = p.crop;
      c.save(); c.translate(v.x, v.y); c.scale(v.k, v.k);
      if (!o.bare) {
        c.fillStyle = "#FFFFFF"; c.fillRect(g.x, g.y, g.w, g.h);
        if (step === "export" && !p.page.white) { const q = 8; c.save(); c.beginPath(); c.rect(g.x, g.y, g.w, g.h); c.clip(); c.fillStyle = "#DDE2E0"; for (let y = 0; y * q < g.h; y++) for (let x = y % 2; x * q < g.w; x += 2) c.fillRect(g.x + x * q, g.y + y * q, q, q); c.restore(); }
      }
      if (p.image && img) {
        const src = photoCanvas(Math.max(p.image.w, p.image.h) * p.photo.scale * v.k * (o.bare ? 1 : dpr()));
        if (o.ghost) { c.globalAlpha = 0.32; putPhoto(c, src); c.globalAlpha = 1; }
        c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); putPhoto(c, src); c.restore();
      } else outline(c);
      if (!o.bare) paint(c, E.scene(p, measure));
      c.restore();
    }
    const dpr = () => Math.min(3, window.devicePixelRatio || 1), sx = x => x * view.k + view.x, sy = y => y * view.k + view.y;
    const cssVar = n => getComputedStyle(root).getPropertyValue(n).trim();
    let queued = false, loupe = null, inks = null;
    function redraw() { if (queued || !p) return; queued = true; requestAnimationFrame(() => { queued = false; draw(); }); }
    function draw() {
      if (!p || screen !== "edit" || !stage.isConnected) return;
      const W = stage.clientWidth, H = stage.clientHeight, d = dpr(), c = c2; if (!W || !H) return;
      if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
      if (!inks) inks = { bg: cssVar("--bg"), grid: cssVar("--grid"), step: cssVar(S(step).col), line: cssVar("--line") };
      c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = inks.bg; c.fillRect(0, 0, W, H);
      const g = 22, ox = ((view.x % g) + g) % g, oy = ((view.y % g) + g) % g; c.strokeStyle = inks.grid; c.lineWidth = 1; c.beginPath(); for (let x = ox; x < W; x += g) { c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, H); } for (let y = oy; y < H; y += g) { c.moveTo(0, Math.round(y) + 0.5); c.lineTo(W, Math.round(y) + 0.5); } c.stroke();
      content(c, view, { ghost: step === "image" && !hidden });
      const q = p.page; c.strokeStyle = inks.line; c.strokeRect(sx(q.x) - 0.5, sy(q.y) - 0.5, q.w * view.k + 1, q.h * view.k + 1);
      if (!hidden) guides(c);
      if (loupe) lens(c, W);
    }
    const line = (c, pts, col, w, dash) => { c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); };
    function frame(c, r, col, corner) { // rectangle with a 3 x 3 grid and eight handles
      const x = sx(r.x), y = sy(r.y), w = r.w * view.k, h = r.h * view.k, n = corner;
      [["rgba(0,0,0,.35)", 2.6], ["rgba(255,255,255,.9)", 1.2]].forEach(s => { [1 / 3, 2 / 3].forEach(t => { line(c, [[x + w * t, y], [x + w * t, y + h]], s[0], s[1]); line(c, [[x, y + h * t], [x + w, y + h * t]], s[0], s[1]); }); });
      line(c, [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], col, 1.5);
      const L = Math.min(20, w / 4, h / 4); c.lineCap = "round";
      [["#fff", 7], [col, 4]].forEach(s => { [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(k => line(c, [[k[0] + k[2] * L, k[1]], [k[0], k[1]], [k[0], k[1] + k[3] * L]], s[0], s[1])); [[x + w / 2, y, 1, 0], [x + w / 2, y + h, 1, 0], [x, y + h / 2, 0, 1], [x + w, y + h / 2, 0, 1]].forEach(k => line(c, [[k[0] - k[2] * n, k[1] - k[3] * n], [k[0] + k[2] * n, k[1] + k[3] * n]], s[0], s[1])); });
      c.lineCap = "butt";
    }
    const PATH = {}; const glyph = (c, n, x, y, s, col) => { PATH[n] = PATH[n] || new Path2D(n); c.save(); c.translate(x, y); c.scale(s / 24, s / 24); c.translate(-12, -12); c.strokeStyle = col; c.lineWidth = 2.4; c.lineCap = c.lineJoin = "round"; c.stroke(PATH[n]); c.restore(); };
    function knob(c, x, y, r, n, col, on) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = on ? col : "rgba(255,255,255,.94)"; c.fill(); c.lineWidth = 1.6; c.strokeStyle = col; c.stroke(); if (r > 6) glyph(c, n, x, y, r * 1.35, on ? "#fff" : col); }
    const G = { move: "M12 4v16M4 12h16M9.500 6.500L12 4l2.500 2.500M9.500 17.500L12 20l2.500-2.500M6.500 9.500L4 12l2.500 2.500M17.500 9.500L20 12l-2.500 2.500", up: I.up, down: I.down, left: "M15 6l-6 6 6 6", right: "M9 6l6 6-6 6", ud: "M8.500 5v13M5.500 8l3-3 3 3M15.500 19V6M12.500 16l3 3 3-3" };
    const GREEN = "#227A45", BLUE = "#2B62C4", GOLD = "#8A6508";
    function laneKnobs() {
      const L = p.lanes, l = L.list; if (!l.length) return [];
      const gap = l.length > 1 ? Math.min(...l.slice(1).map((q, i) => (q.x - l[i].x) * view.k)) : 60, r = E.clamp(gap * 0.46, 6, 15), a = l[0], my = (L.top + L.bottom) / 2, wy = L.top + (L.bottom - L.top) * 0.8, off = 16 / view.k;
      return l.map((q, i) => ({ t: "lane", i, x: q.x, y: my, r, g: G.move })).concat([{ t: "top", x: a.x, y: L.top, r: 14, g: G.up }, { t: "bottom", x: a.x, y: L.bottom, r: 14, g: G.down }, { t: "wl", x: a.x - L.width / 2 - off, y: wy, r: 13, g: G.left }, { t: "wr", x: a.x + L.width / 2 + off, y: wy, r: 13, g: G.right }]);
    }
    const ladX = l => { const q = lane(l.lane); return q ? q.x : l.side === "left" ? p.crop.x : p.crop.x + p.crop.w; };
    const markers = () => p.ladders.flatMap(l => l.bands.map(b => ({ t: "band", l, b, x: ladX(l), y: b.y })));
    let active = null; // what the finger holds: a lane index, "all", or a band id
    function laneBoxes(c, L, solid) { L.list.forEach((l, i) => { const r = { x: sx(l.x - L.width / 2), y: sy(L.top), w: L.width * view.k, h: (L.bottom - L.top) * view.k }, on = solid(l, i); c.lineWidth = on ? 3.4 : 3; c.strokeStyle = on ? "rgba(255,255,255,.7)" : "rgba(255,255,255,.4)"; c.strokeRect(r.x, r.y, r.w, r.h); c.lineWidth = 1.8; c.strokeStyle = on ? GREEN : BLUE; c.setLineDash(on ? [] : [7, 5]); c.strokeRect(r.x, r.y, r.w, r.h); c.setLineDash([]); }); }
    function guides(c) {
      const L = p.lanes, n = L.list.length;
      if (step === "image" && p.image) { if (p.photo.lock) line(c, [[sx(p.crop.x), sy(p.crop.y)], [sx(p.crop.x + p.crop.w), sy(p.crop.y)], [sx(p.crop.x + p.crop.w), sy(p.crop.y + p.crop.h)], [sx(p.crop.x), sy(p.crop.y + p.crop.h)], [sx(p.crop.x), sy(p.crop.y)]], "#1F6FB2", 2); else frame(c, p.crop, "#1F6FB2", 13); }
      if (step === "export") frame(c, p.page, inks.step, 13);
      if (step === "lanes" && !n) { const q = E.makeLanes(E.copy(p), wheelN); laneBoxes(c, q.lanes, () => false); }
      if (n && (step === "lanes" || step === "ladder" || step === "highlight")) {
        if (step === "highlight") c.globalAlpha = 0.45;
        laneBoxes(c, L, (l, i) => i === 0 || i === n - 1 || active === "all" || active === i || l.id === laneSel); c.globalAlpha = 1;
      }
      if (step === "lanes") laneKnobs().forEach(k => knob(c, sx(k.x), sy(k.y), k.r, k.g, GREEN, k.t === "lane" && active === k.i));
      if (step === "ladder") {
        p.ladders.forEach(l => { const w = lane(l.lane) ? L.width / 2 : 10; l.bands.forEach(b => { const x = ladX(l), y = sy(b.y); [[sx(x - w) - 5, sx(x - w) + 2], [sx(x + w) - 2, sx(x + w) + 5]].forEach(([a, z]) => { line(c, [[a, y], [z, y]], "rgba(255,255,255,.9)", 3.4); line(c, [[a, y], [z, y]], GOLD, 1.8); }); }); });
        // a marker is never bigger than the gap to its neighbour, so the bands below stay in sight
      const all = markers(); all.slice().reverse().forEach(m => { if (active === m.b.id) return; const gap = Math.min(...all.filter(q => q !== m && Math.abs(q.x - m.x) < 1).map(q => Math.abs(sy(q.y) - sy(m.y))), 99); knob(c, sx(m.x), sy(m.y), E.clamp(gap * 0.4, 3.5, Math.max(3.5, Math.min(11, L.width * view.k * 0.3))), G.ud, GOLD, m.b.set); });
        if (reading) { const y = sy(reading.y); line(c, [[sx(p.crop.x), y], [sx(p.crop.x + p.crop.w), y]], "rgba(255,255,255,.9)", 3.5); line(c, [[sx(p.crop.x), y], [sx(p.crop.x + p.crop.w), y]], "#C62828", 1.6, [7, 4]); knob(c, sx(reading.x), y, 6, G.ud, "#C62828", true); }
      }
      if (step === "highlight" && sel && annot(sel)) {
        const a = annot(sel), b = E.bounds(p, a, measure), x = sx(b.x) - 5, y = sy(b.y) - 5, w = b.w * view.k + 10, h = b.h * view.k + 10, o = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
        line(c, o, "#fff", 3); line(c, o, inks.step, 1.5, [5, 4]);
        E.handles(p, a, measure).forEach(q => { c.beginPath(); c.arc(sx(q.x), sy(q.y), 7, 0, 7); c.fillStyle = "#fff"; c.fill(); c.lineWidth = 2.5; c.strokeStyle = inks.step; c.stroke(); });
      }
    }
    function lens(c, W) { // a magnifier, because the finger covers the band
      const R = 58, x = sx(loupe.x) > (wide ? W - PANEL : W) / 2 ? R + 12 : (wide ? W - PANEL : W) - R - 12, y = R + 12, k = view.k * 2.6;
      c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip(); c.fillStyle = "#fff"; c.fillRect(x - R, y - R, 2 * R, 2 * R); content(c, { k, x: x - loupe.x * k, y: y - loupe.y * k }, {});
      line(c, [[x - R, y], [x + R, y]], "rgba(255,255,255,.9)", 3.5); line(c, [[x - R, y], [x + R, y]], "#C62828", 1.4); c.restore();
      c.beginPath(); c.arc(x, y, R, 0, 7); c.lineWidth = 3; c.strokeStyle = "#fff"; c.stroke(); c.lineWidth = 1.5; c.strokeStyle = "#16201C"; c.stroke();
    }

    /* ---------- touch and mouse on the stage ---------- */
    const pts = new Map(); let act = null, pinch = null, lastTap = null;
    const at = e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return { sx: x, sy: y, x: (x - view.x) / view.k, y: (y - view.y) / view.k }; };
    const nearest = (list, q, max) => { let b = null; list.forEach(h => { const d = Math.hypot(sx(h.x) - q.sx, sy(h.y) - q.sy); if (d <= max && (!b || d < b.d)) b = { h, d }; }); return b; };
    const pan = () => { const v = { x: view.x, y: view.y }; return { move: (q, dx, dy) => { view.auto = false; view.x = v.x + dx * view.k; view.y = v.y + dy * view.k; }, still: true }; };
    const inside = (r, q) => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h;
    const START = {
      image(q) {
        if (!p.image || p.photo.lock) return pan();
        const n = !hidden && nearest(E.rectHandles(p.crop), q, 26), r0 = Object.assign({}, p.crop);
        if (n) return { move: (m, dx, dy) => { p.crop = E.resizeRect(r0, n.h.id, n.h.x + dx, n.h.y + dy, 24); snapCrop(n.h.id); view.auto = false; } };
        const o = E.toPhoto(p.photo, p.image, q.x, q.y), on = o.x >= 0 && o.y >= 0 && o.x <= p.image.w && o.y <= p.image.h;
        if (!on && !inside(p.crop, q)) return pan();
        const w = whole(); let X = 0, Y = 0;
        return { move: (m, dx, dy) => { E.movePhoto(p, dx - X, dy - Y); if (w) { p.crop.x += dx - X; p.crop.y += dy - Y; } X = dx; Y = dy; view.auto = false; } };
      },
      lanes(q) {
        const n = !hidden && nearest(laneKnobs(), q, 24);
        if (!n && p.lanes.list.length) { // a lane name: drag it anywhere
          const pad = b => ({ dx: Math.max(0, (34 / view.k - b.w) / 2), dy: Math.max(0, (34 / view.k - b.h) / 2) }), far = b => Math.hypot(b.x + b.w / 2 - q.x, b.y + b.h / 2 - q.y);
          const b = E.labelBoxes(p, measure).filter(b => { const m = pad(b); return q.x >= b.x - m.dx && q.x <= b.x + b.w + m.dx && q.y >= b.y - m.dy && q.y <= b.y + b.h + m.dy; }).sort((u, v) => far(u) - far(v))[0];
          if (b) { const l = lane(b.id), ox = l.ox || 0, oy = l.oy || 0; laneSel = l.id; buzz(); return { tap: () => render(), end: () => { view.auto = true; render(); }, move: (m, dx, dy) => { l.ox = ox + dx; l.oy = oy - dy; if (Math.abs(l.ox) < 3 / view.k) l.ox = 0; if (Math.abs(l.oy) < 3 / view.k) l.oy = 0; } }; }
        }
        if (!n) return Object.assign(pan(), { tap: () => { const l = p.lanes.list.find(l => Math.abs(l.x - q.x) < p.lanes.width / 2 && q.y > p.lanes.top && q.y < p.lanes.bottom); laneSel = l ? l.id : null; render(); } });
        const h = n.h, L = p.lanes, was = E.copy(L); let axis = null; if (h.t === "lane") { laneSel = L.list[h.i].id; active = h.i; } else active = "all"; buzz();
        return { tap: () => render(), end: () => render(), move: (m, dx, dy) => {
          if (h.t === "lane") { axis = axis || (Math.abs(dx) >= Math.abs(dy) ? "x" : "y"); p.lanes.list.forEach((l, i) => { l.x = was.list[i].x; l.pinned = was.list[i].pinned; }); if (axis === "x") E.moveLane(p, h.i, was.list[h.i].x + dx); else { p.lanes.top = was.top; p.lanes.bottom = was.bottom; E.moveLaneBand(p, dy); active = "all"; } }
          else if (h.t === "top" || h.t === "bottom") E.moveLaneEdge(p, h.t, was[h.t] + dy); else E.setLaneWidth(p, was.width + (h.t === "wr" ? 2 : -2) * dx);
        } };
      },
      ladder(q) {
        if (measuring) return { tap: () => read(q), move: m => { loupe = { x: m.x, y: m.y }; }, end: m => { loupe = null; read(m); }, still: true };
        const n = !hidden && nearest(markers(), q, 26); if (!n) return pan();
        const b = n.h.b, y = b.y; active = b.id; buzz();
        return { move: (m, dx, dy) => { b.y = E.clamp(y + dy, p.crop.y, p.crop.y + p.crop.h); b.set = true; loupe = { x: n.h.x, y: b.y }; }, tap: () => { b.set = true; reading = null; render(); }, end: () => { loupe = null; reading = null; render(); } };
      },
      highlight(q) {
        const a = sel && annot(sel), hs = a && !hidden ? nearest(E.handles(p, a, measure), q, 24) : null, on = a && E.distance(p, a, q.x, q.y, measure) * view.k;
        if (hs && (on > 0.01 || hs.d < 15 || a.kind === "arrow" || a.kind === "edge")) { const h = hs.h; return { move: (m, dx, dy) => { if (a.kind === "edge") a._tip = E.edgeLine(p, a, measure).x2; E.dragHandle(p, a, h.id, h.x + dx, h.y + dy); delete a._tip; } }; }
        const drag = b => { let X = 0, Y = 0; return (m, dx, dy) => { E.moveAnnot(p, b, dx - X, dy - Y); X = dx; Y = dy; }; };
        const under = E.hit(p, q.x, q.y, 14 / view.k, measure), pick = () => { sel = under.id; render(); reveal(); };
        if (a && on < 14) return { move: drag(a), tap: () => { if (under && under !== a) pick(); } };
        if (!tool) return under ? { move: (m, dx, dy) => { if (sel !== under.id) { sel = under.id; } const f = act.f || (act.f = drag(under)); f(m, dx, dy); }, tap: pick, end: () => { render(); reveal(); } } : Object.assign(pan(), { tap: () => { if (sel) { sel = null; render(); } } });
        let n = null; const add = o => { n = E.newAnnot(p, tool, o); p.annots.push(n); sel = n.id; if (n.auto) n.color = inkAt(o.x, o.y); }, done = () => { if (!n) return; if (n.kind === "pen") n.pts = E.smooth(n.pts, 1 / view.k); autoInk(n); buzz(); render(); reveal(n.kind === "label"); };
        return { tap: () => { if (under) return pick(); add(q); done(); }, end: () => { if (n && n.w != null && (n.w < 5 || n.h < 5)) { if (n.kind === "bracket") { n.w = Math.max(n.w, 8); n.h = Math.max(n.h, 16); } else { n.w = Math.max(n.w, 10); n.h = Math.max(n.h, 8); } } done(); }, move: m => {
          if (!n) add(q);
          if (n.kind === "arrow") Object.assign(n, { x1: q.x, y1: q.y, x2: m.x, y2: m.y }); else if (n.kind === "pen") n.pts.push([m.x, m.y]); else if (n.kind === "edge") n.y = E.clamp(m.y, p.crop.y, p.crop.y + p.crop.h); else if (n.kind === "label") { n.x = m.x; n.y = m.y; }
          else Object.assign(n, { x: Math.min(q.x, m.x), y: Math.min(q.y, m.y), w: Math.abs(m.x - q.x), h: Math.abs(m.y - q.y) });
        } };
      },
      // TODO(unclear): what the page handles do in the original. Here they set the edge of the saved picture; nothing on the page is resized.
      export(q) {
        const n = !hidden && nearest(E.rectHandles(p.page), q, 28), r0 = Object.assign({}, p.page); if (!n) return pan();
        return { move: (m, dx, dy) => { p.page = E.resizeRect(r0, n.h.id, n.h.x + dx, n.h.y + dy, 60); p.page.auto = false; view.auto = false; }, end: () => { view.auto = true; render(); fit(true); } };
      }
    };
    function snapCrop(id) { // crop edges click onto the edge of the photo
      if (p.photo.rot % 90) return; const t = Math.abs(p.photo.rot) === 90, w = (t ? p.image.h : p.image.w) * p.photo.scale, h = (t ? p.image.w : p.image.h) * p.photo.scale, x = p.photo.cx - w / 2, y = p.photo.cy - h / 2, c = p.crop, s = 7 / view.k, r = { x: c.x, y: c.y, x1: c.x + c.w, y1: c.y + c.h };
      if (id.includes("w") && Math.abs(r.x - x) < s) r.x = x; if (id.includes("e") && Math.abs(r.x1 - x - w) < s) r.x1 = x + w; if (id.includes("n") && Math.abs(r.y - y) < s) r.y = y; if (id.includes("s") && Math.abs(r.y1 - y - h) < s) r.y1 = y + h;
      Object.assign(c, { x: r.x, y: r.y, w: r.x1 - r.x, h: r.y1 - r.y });
    }
    const undoAct = () => { if (act && act.moved && !act.g.still) { Object.assign(p, JSON.parse(act.snap)); if (sel && !annot(sel)) sel = null; } act = null; active = null; loupe = null; };
    cv.addEventListener("pointerdown", e => {
      if (e.button || !p) return;
      if (typing) blurField(); cancelAnimationFrame(glide); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ }
      const q = at(e); pts.set(e.pointerId, q);
      if (pts.size === 1) { act = { q, snap: JSON.stringify(p), moved: false, view: { x: view.x, y: view.y, k: view.k } }; act.g = START[step](q); redraw(); }
      else if (pts.size === 2) { undoAct(); const [a, b] = Array.from(pts.values()), m = { sx: (a.sx + b.sx) / 2, sy: (a.sy + b.sy) / 2 }, o = { x: (m.sx - view.x) / view.k, y: (m.sy - view.y) / view.k }; pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1, m, v: { k: view.k, x: view.x, y: view.y }, photo: step === "image" && !!p.image && !p.photo.lock && inside(p.crop, o), whole: whole(), o, k: 1, mx: 0, my: 0 }; redraw(); }
    });
    cv.addEventListener("pointermove", e => {
      if (!pts.has(e.pointerId) || !p) return; const q = at(e); pts.set(e.pointerId, q);
      if (pinch && pts.size >= 2) {
        const [a, b] = Array.from(pts.values()), k = Math.hypot(a.sx - b.sx, a.sy - b.sy) / pinch.d, m = { sx: (a.sx + b.sx) / 2, sy: (a.sy + b.sy) / 2 }; view.auto = false;
        if (pinch.photo) { // pinching on the photo resizes the photo; an uncropped photo takes its crop box along
          const f = k / pinch.k, c = p.crop, o = { x: (m.sx - view.x) / view.k, y: (m.sy - view.y) / view.k }, dx = (m.sx - pinch.m.sx) / view.k - pinch.mx, dy = (m.sy - pinch.m.sy) / view.k - pinch.my;
          E.movePhoto(p, dx, dy); if (pinch.whole) { c.x += dx; c.y += dy; } const s0 = p.photo.scale; E.scalePhoto(p, f, o); const r = p.photo.scale / s0; if (pinch.whole) { c.x = o.x + (c.x - o.x) * r; c.y = o.y + (c.y - o.y) * r; c.w *= r; c.h *= r; } pinch.k = k; pinch.mx += dx; pinch.my += dy;
        } else { const nk = E.clamp(pinch.v.k * k, 0.15, 12); view.k = nk; view.x = m.sx - pinch.o.x * nk; view.y = m.sy - pinch.o.y * nk; }
        return redraw();
      }
      if (!act) return; const dx = (q.sx - act.q.sx) / view.k, dy = (q.sy - act.q.sy) / view.k;
      if (!act.moved && Math.hypot(q.sx - act.q.sx, q.sy - act.q.sy) < 5) return;
      act.moved = true; if (act.g.move) act.g.move(q, dx, dy); redraw();
    });
    const lift = e => {
      if (!pts.has(e.pointerId)) return; const q = at(e), gone = e.type === "pointercancel"; pts.delete(e.pointerId); if (!p) return;
      if (pinch) { if (pts.size < 2) { const ph = pinch.photo; pinch = null; act = null; if (ph) changed(); } return redraw(); }
      if (!act) return;
      if (gone) { undoAct(); return redraw(); }
      const a = act, g = a.g, now = Date.now(); active = null; loupe = null;
      if (a.moved) { if (g.end) g.end(q); } else if (g.tap) g.tap(q); else if (lastTap && now - lastTap.t < 320 && Math.hypot(lastTap.x - q.sx, lastTap.y - q.sy) < 24) { view.auto = true; fit(true); }
      if (!a.moved) lastTap = { t: now, x: q.sx, y: q.sy };
      act = null; if (p) { changed(); }
    };
    cv.addEventListener("mousedown", e => e.preventDefault()); // keeps the focus where a new label put it
    cv.addEventListener("pointerup", lift); cv.addEventListener("pointercancel", lift);
    cv.addEventListener("wheel", e => { e.preventDefault(); if (!p) return; const q = at(e), k = E.clamp(view.k * Math.exp(-e.deltaY * 0.0015), 0.15, 12); cancelAnimationFrame(glide); view.auto = false; view.x = q.sx - q.x * k; view.y = q.sy - q.y * k; view.k = k; redraw(); }, { passive: false });
    cv.addEventListener("contextmenu", e => e.preventDefault());
    // TODO(unclear): keyboard use is not shown. Ctrl+Z, Ctrl+Y, Delete, arrow keys and Escape are a bonus.
    const onkey = e => {
      if (dead || !root.isConnected || !root.clientWidth) return; // hidden behind another tool: leave its keys alone
      const t = e.composedPath()[0];
      if (e.key === "Escape") { if (layers.length) layers[layers.length - 1].close(null); else if (typing) blurField(); else if (sel || tool) { sel = tool = null; render(); redraw(); } return; }
      if (!p || layers.length || isText(t) || (t.matches && t.matches("select"))) return;
      const m = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (m && k === "z") { e.preventDefault(); travel(e.shiftKey ? "redo" : "undo"); } else if (m && k === "y") { e.preventDefault(); travel("redo"); }
      else if ((k === "delete" || k === "backspace") && sel) { e.preventDefault(); remove(sel); }
      else if (sel && k.startsWith("arrow") && !(t.matches && t.matches("input"))) { e.preventDefault(); const n = e.shiftKey ? 5 : 1; E.moveAnnot(p, annot(sel), k === "arrowleft" ? -n : k === "arrowright" ? n : 0, k === "arrowup" ? -n : k === "arrowdown" ? n : 0); changed(); }
    };
    window.addEventListener("keydown", onkey);

    /* ---------- controls ---------- */
    function slider(o) {
      const range = el("input", { type: "range", min: o.min, max: o.max, step: o.step || 1, "aria-label": o.label }), val = el("input", { class: "gl-val", inputmode: "decimal", "aria-label": o.label + " value", enterkeyhint: "done", autocomplete: "off" });
      const show = v => { range.value = v; range.style.setProperty("--p", (v - o.min) / (o.max - o.min) * 100 + "%"); val.value = (+(+v).toFixed(1)) + (o.unit || ""); };
      const set = v => { o.set(v); show(v); redraw(); };
      range.oninput = () => { live = true; let v = +range.value; if (o.snap) { const z = Math.round(v / o.snap) * o.snap; if (Math.abs(v - z) <= 2) { if (v !== z && o.get() !== z) buzz(4); v = z; } } set(v); };
      range.onchange = () => { live = false; changed(); };
      val.onfocus = () => { val.value = +(+o.get()).toFixed(2); val.select(); };
      val.onblur = () => { const v = parseFloat(val.value.replace(",", ".").replace("−", "-")); if (isFinite(v) && Math.abs(v - o.get()) > 0.001) { set(E.clamp(v, o.min, o.max)); changed(); } else show(o.get()); };
      let t = 0; const lab = el("span", { class: "lab", title: "Double-tap to reset", onclick: () => { const n = Date.now(); if (n - t < 380) { t = 0; set(o.def); buzz(); changed(); } else t = n; } }, o.icon ? ic(o.icon, 19) : null, o.label);
      show(o.get());
      return el("div", { class: "gl-sl" + (o.bold ? " b" : "") }, lab, range, val, o.bold || null);
    }
    const toggle = (label, on, set, icon) => { const b = el("button", { class: "gl-sw", role: "switch", "aria-checked": String(on), "aria-label": label, onclick: () => { const v = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", v); set(v); changed(); } }, el("i")); return el("div", { class: "gl-row" }, el("span", { class: "lab" }, icon ? ic(icon, 19) : null, label), el("span", { class: "sp" }), b); };
    const seg = (label, list, cur, set) => { const box = el("div", { class: "gl-seg", role: "group", "aria-label": label }, list.map(o => el("button", { "aria-label": o[2] || o[1], "aria-pressed": String(o[0] === cur), onclick: e => { Array.from(box.children).forEach(b => b.setAttribute("aria-pressed", b === e.currentTarget)); set(o[0]); changed(); } }, o[1]))); return box; };
    const bold = (get, set) => { const b = el("button", { class: "gl-b", "aria-label": "Bold", "aria-pressed": String(get()), onclick: () => { set(!get()); b.setAttribute("aria-pressed", get()); changed(); } }, "B"); return b; };
    const mini = (d, w) => { const t = document.createElement("template"); t.innerHTML = `<svg width="${w || 28}" height="24" viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
    function swatch(a) { // TODO(unclear): only a colour swatch is seen in the recording; the palette is ours
      const dot = el("i", { style: "background:" + a.color }), pick = c => { a.color = c; a.auto = false; dot.style.background = c; changed(); };
      return el("button", { class: "gl-swatch", "aria-label": "Colour", onclick: e => menu(e.currentTarget, close => [el("div", { class: "gl-pal" }, COLOURS.map(c => el("button", { class: "gl-swatch", "aria-label": c[1], "aria-pressed": String(c[0] === a.color), onclick: () => { close(); pick(c[0]); } }, el("i", { style: "background:" + c[0] }))), el("label", { class: "cust" }, "Another colour", el("input", { type: "color", value: a.color, "aria-label": "Another colour", oninput: q => { a.color = q.target.value; a.auto = false; dot.style.background = a.color; redraw(); }, onchange: () => changed() })))], true) }, dot);
    }

    /* ---------- the five steps ---------- */
    const PANES = {
      image() {
        if (!p.image) return [el("div", { class: "gl-note" }, ic("photo", 20), "This is a plan without a photo. You can add one at any time."), addPhoto("Add a photo", true)];
        const h = p.photo, s = (label, icon, k, unit) => slider({ label, icon, min: -100, max: 100, def: 0, unit: "%", get: () => p.photo[k], set: v => { p.photo[k] = v; } });
        const fixed = !!p.photo.lock, still = n => { if (fixed) { n.style.opacity = 0.45; n.querySelectorAll("input,button").forEach(k => { k.disabled = true; }); } return n; };
        const zero = el("button", { class: "gl-btn", style: "flex:1;padding:6px", "aria-label": "Set the turn to 0 degrees", "aria-pressed": String(p.photo.rot === 0), onclick: () => { E.rotatePhoto(p, 0); buzz(); changed(); render(); } }, "0°");
        const nudge = d => el("button", { class: "gl-btn", style: "flex:1;padding:6px", "aria-label": (d < 0 ? "Turn left " : "Turn right ") + Math.abs(d) + " degrees", onclick: () => { const r = E.clamp(+(p.photo.rot + d).toFixed(1), -180, 180); E.rotatePhoto(p, r); changed(); render(); } }, (d < 0 ? "−" : "+") + Math.abs(d) + "°");
        return [still(slider({ label: "Rotate", icon: "turn", min: -180, max: 180, step: 0.5, def: 0, snap: 90, unit: "°", get: () => p.photo.rot, set: v => E.rotatePhoto(p, v) })), still(el("div", { class: "gl-row", style: "gap:6px" }, nudge(-1), nudge(-0.2), zero, nudge(0.2), nudge(1))),
          toggle("Lock photo", fixed, v => { p.photo.lock = v; setTimeout(render, 0); }, "lock"), fixed ? el("p", { class: "gl-hint" }, "The turn, crop and position stay as they are. Pinch and drag now only move your view.") : null,
          toggle("Invert", h.invert, v => { p.photo.invert = v; }, "half"), s("Brightness", "sun", "bright"), s("Contrast", "half", "contrast"),
          el("p", { class: "gl-hint" }, fixed ? "Double-tap a name to reset it." : "Double-tap a name to reset it. Drag or pinch the photo to move or resize it."), addPhoto("Use another photo")];
      },
      lanes() {
        if (!p.lanes.list.length) {
          const chips = el("div", { class: "gl-chips", "aria-hidden": "true" }), fill = () => chips.replaceChildren(...Array.from({ length: wheelN }, (_, i) => el("span", null, E.laneName(i))));
          fill();
          return [el("p", { class: "gl-hint", style: "text-align:center" }, "How many lanes does your gel have?"), wheel(fill), chips,
            el("button", { class: "gl-btn main wide", onclick: () => { E.makeLanes(p, wheelN); buzz(12); changed(); render(true); fit(true); } }, ic("lanes", 20), "Create lanes"),
            p.image ? el("button", { class: "gl-btn wide", onclick: findLanes }, ic("wand", 20), "Find lanes in the photo") : null,
            el("button", { class: "gl-btn wide", onclick: () => layouts(false) }, ic("book", 20), "Load a saved layout"), sideways()];
        }
        const L = E.layoutLabels(p, measure), n = p.lanes.list.length;
        return [el("div", { class: "gl-row" }, el("button", { class: "gl-btn", onclick: () => { p.lanes.list.forEach(l => { l.pinned = false; }); E.moveLane(p, n - 1, p.lanes.list[n - 1].x); changed(); render(); }, disabled: n < 3 }, ic("even", 20), "Space evenly"), el("span", { class: "sp" }), el("button", { class: "gl-btn", onclick: () => layouts(true) }, ic("book", 20), "Layouts")),
          nameCard(), laneHint(L), el("p", { class: "gl-hint" }, "Drag a name on the picture to move just that one."), el("div", { class: "gl-list" }, p.lanes.list.map((l, i) => {
            const inp = el("input", { value: l.name, maxlength: 40, "aria-label": "Name of lane " + (i + 1), enterkeyhint: "done", autocomplete: "off", onfocus: () => { laneSel = l.id; body.querySelectorAll(".gl-item").forEach(r => r.classList.toggle("on", r === row)); redraw(); setTimeout(() => inp.isConnected && inp.select(), 0); }, oninput: () => { l.name = inp.value; hintBox(); redraw(); }, onblur: () => { if (!inp.value.trim()) inp.value = l.name = E.laneName(i); changed(); hintBox(); } });
            const row = el("div", { class: "gl-item" + (l.id === laneSel ? " on" : "") }, inp, el("button", { class: "gl-ib soft", "aria-label": "Rename lane " + (i + 1), onclick: () => inp.focus() }, ic("pencil", 19)), el("button", { class: "gl-ib soft red", "aria-label": "Delete lane " + (i + 1), onclick: () => { E.removeLane(p, l.id); changed(); render(); } }, ic("trash", 20)));
            return row;
          }), el("button", { class: "gl-add", onclick: () => { E.addLane(p); buzz(); changed(); render(); body.scrollTop = 1e6; } }, ic("plus", 20), "Add lane")), sideways()];
      },
      ladder() {
        if (!p.ladders.length) { const g = p.lanes.list.find(l => /ladder|marker|^mw?$/i.test(l.name.trim())) || p.lanes.list[0]; p.ladders.push(E.newLadder(p, g.id)); hist.amend(p); }
        const any = p.ladders.some(l => E.placed(l).length > 1); if (!any) measuring = false;
        return [p.ladders.map(ladderCard), p.ladders.length < 2 ? el("button", { class: "gl-btn wide", onclick: () => { const u = p.ladders[0], free = p.lanes.list.filter(l => l.id !== u.lane), l = E.newLadder(p, free.length ? free[free.length - 1].id : null, u.side === "left" ? "right" : "left"); p.ladders.push(l); changed(); render(); } }, ic("plus", 20), "Add a second ladder") : null,
          el("button", { class: "gl-btn wide", "aria-pressed": String(measuring), disabled: !any, onclick: () => { measuring = !measuring; reading = null; render(); redraw(); } }, ic("ruler", 20), measuring ? "Stop measuring" : "Measure a band"),
          measuring ? readout() : null];
      },
      highlight() {
        const t = TOOLS.find(q => q[0] === tool);
        return [el("div", { class: "gl-tools", role: "group", "aria-label": "Tools" }, TOOLS.map(q => el("button", { "aria-label": q[1], title: q[1], "aria-pressed": String(tool === q[0]), onclick: () => { tool = tool === q[0] ? null : q[0]; sel = null; render(); redraw(); } }, q[0] === "label" ? "Aa" : ic(q[0], 22)))),
          el("p", { class: "gl-hint" }, t ? t[2] : p.annots.length ? "Pick a tool to add more, or tap something on the gel to change it." : "Pick a tool, then use it on the gel."),
          p.annots.slice().reverse().map(card)];
      },
      export() {
        const info = el("p", { class: "gl-hint" }), size = () => { const z = E.exportSize(p, p.page.scale); info.textContent = `${z.w} × ${z.h} pixels${z.capped ? ", the largest this tool makes safely on a phone" : ""}.`; }; size();
        return [el("div", { class: "gl-row" }, el("span", { class: "lab" }, "Size"), el("span", { class: "sp" }), seg("Size", [[1, "1×"], [2, "2×"], [3, "3×"]], p.page.scale, v => { p.page.scale = v; size(); })), info,
          el("div", { class: "gl-row" }, el("span", { class: "lab" }, "Page"), el("span", { class: "sp" }), seg("Page", [[true, "White"], [false, "Transparent"]], p.page.white, v => { p.page.white = v; })),
          toggle("Include ladder axis", p.page.axis, v => { p.page.axis = v; }),
          el("button", { class: "gl-btn wide", onclick: () => { const b = E.contentBounds(p, measure); Object.assign(p.page, { x: b.x - 14, y: b.y - 14, w: b.w + 28, h: b.h + 28, auto: true }); view.auto = true; changed(); render(); fit(true); } }, ic("crop", 20), "Fit page to contents")];
      }
    };
    const addPhoto = (text, main) => el("button", { class: "gl-btn wide" + (main ? " main" : ""), onclick: e => menu(e.currentTarget, c => [mi(c, "camera", "Take a photo", () => swap("camera")), mi(c, "photo", "Choose from library", () => swap("gallery"))]) }, ic("photo", 20), text);
    async function swap(from) { let f = null; try { f = await host("pickImage")(from); } catch (e) { toast("The photo could not be opened."); } if (!f || !p) return; const old = p.image; if (await attach(p, f)) { if (old) dropped.add(old.key); view.auto = true; changed(); render(); fit(); } }
    const sideways = () => el("button", { class: "gl-btn wide", onclick: () => { if (p.photo.lock) return toast("The photo is locked. Unlock it in the Image step."); E.rotate90(p); view.auto = true; buzz(); changed(); fit(true); } }, ic("turn", 20), "Lanes run sideways? Rotate the image 90°");
    function wheel(fill) {
      const run = el("div", { class: "run", role: "listbox", "aria-label": "Number of lanes", tabindex: 0 }), items = Array.from({ length: 19 }, (_, i) => el("button", { role: "option", tabindex: -1, onclick: () => to(i, true) }, String(i + 2)));
      const to = (i, soft) => run.scrollTo({ left: i * 56, behavior: soft && !calm() ? "smooth" : "instant" }), mark = () => { items.forEach((b, i) => { b.classList.toggle("on", i === wheelN - 2); b.setAttribute("aria-selected", i === wheelN - 2); }); };
      run.append(...items); mark(); let ready = false;
      run.onscroll = () => { if (!ready) return; const n = E.clamp(Math.round(run.scrollLeft / 56), 0, 18) + 2; if (n !== wheelN) { wheelN = n; buzz(4); mark(); fill(); redraw(); } };
      run.onkeydown = e => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); to(E.clamp(wheelN - 2 + d, 0, 18)); } };
      requestAnimationFrame(() => { to(wheelN - 2); requestAnimationFrame(() => { ready = true; }); });
      return el("div", { class: "gl-wheel" }, el("div", { class: "frame" }), run);
    }
    const laneHint = L => el("div", { class: "gl-note", "data-hint": "", hidden: !L.adjusted }, L.adjusted === "font" ? `Names shown at size ${L.size} so they do not overlap.` : "Names are slanted so they do not overlap.");
    const hintBox = () => { const h = body.querySelector(".gl-namehead span"); if (h) h.textContent = p.lanes.rot + "°, size " + p.lanes.font + (p.lanes.lock ? ", locked" : ""); const b = body.querySelector("[data-hint]"); if (b) b.replaceWith(laneHint(E.layoutLabels(p, measure))); };
    let namesOpen = false;
    const laneSettings = () => { namesOpen = !namesOpen; sheetH = null; render(namesOpen); };
    const nameCard = () => el("div", { class: "gl-box" + (namesOpen ? " open" : " shut") }, el("button", { class: "gl-namehead", "aria-expanded": String(namesOpen), onclick: laneSettings }, el("b", null, "Lane names"), el("span", null, p.lanes.rot + "°, size " + p.lanes.font + (p.lanes.lock ? ", locked" : "")), ic(namesOpen ? "up" : "down", 20)), !namesOpen ? null : [slider({ label: "Font size", min: 6, max: 40, def: 14, get: () => p.lanes.font, set: v => { p.lanes.font = v; hintBox(); }, bold: bold(() => p.lanes.bold, v => { p.lanes.bold = v; hintBox(); }) }), el("div", { class: "gl-row" }, el("span", { class: "lab" }, "Angle"), el("span", { class: "sp" }), seg("Label rotation", [[0, "0°"], [45, "45°"], [90, "90°"]], p.lanes.rot, v => { p.lanes.rot = v; view.auto = true; hintBox(); })),
      toggle("Lock size and angle", !!p.lanes.lock, v => { p.lanes.lock = v; view.auto = true; hintBox(); }, "lock"), el("p", { class: "gl-hint", style: "margin-top:-6px" }, "Unlocked, long names shrink or slant so they do not touch."),
      slider({ label: "Up, down", min: -60, max: 120, def: 0, snap: 180, get: () => p.lanes.dy || 0, set: v => { p.lanes.dy = v; view.auto = true; } }), slider({ label: "Side to side", min: -60, max: 60, def: 0, snap: 180, get: () => p.lanes.dx || 0, set: v => { p.lanes.dx = v; view.auto = true; } }),
      el("button", { class: "gl-btn wide", style: "margin:6px 0 4px", onclick: () => { E.resetLabels(p); view.auto = true; buzz(); changed(); render(); } }, ic("restore", 18), "Put names back")]);
    async function layouts(cansave) {
      let list = []; try { list = await store().get(K.y) || []; } catch (e) { /* none */ }
      sheet("Lane layouts", (s, close) => {
        const fill = () => s.replaceChildren(...[cansave ? el("button", { class: "gl-btn main wide", onclick: async () => { const n = await ask({ title: "Name this layout", input: p.name, ok: "Save" }); if (n) { list.unshift(E.layoutOf(p, n)); await store().set(K.y, list); fill(); } } }, ic("plus", 20), "Save this layout") : null,
          el("p", { class: "gl-hint" }, list.length ? "Tap a layout to use it on this gel." : "Nothing saved yet. A layout keeps the number of lanes, their names and their positions. Save one from the Layouts button once a gel has lanes."),
          ...list.map(y => el("div", { class: "gl-pick" }, el("button", { onclick: () => { E.applyLayout(p, y); close(); changed(); render(true); fit(true); } }, el("b", null, y.name), el("span", null, y.lanes.length + (y.lanes.length === 1 ? " lane: " : " lanes: ") + y.lanes.map(l => l.name).join(", ").slice(0, 70))), el("button", { class: "gl-ib soft red", "aria-label": "Delete layout " + y.name, onclick: async () => { if (await ask({ title: "Delete “" + y.name + "”?", text: "Gels that already use it keep their lanes.", ok: "Delete", danger: true })) { list = list.filter(q => q !== y); await store().set(K.y, list); fill(); } } }, ic("trash", 20))))].filter(Boolean));
        fill();
      });
    }

    /* ---------- ladder ---------- */
    const DOT = { orange: "#E07B1A", green: "#2E9B57", pink: "#D2508E" };
    function ladderCard(l, i) {
      const two = p.ladders.length > 1, shut = bandsShut[l.id], st = E.checkLadder(p, l, ladders().fit && (q => ladders().fit(q))), names = { few: "Fewer than 4 markers in place, so sizes will be rough.", order: "A smaller band sits above a larger one. Check the markers.", r2: "The bands do not fit a straight line well (R² below 0.98). Check the markers." };
      const inp = el("input", { placeholder: "Add band", inputmode: "decimal", enterkeyhint: "done", "aria-label": "Band size to add", autocomplete: "off", "data-keep": "1", "data-add": l.id });
      const add = refocus => { const s = parseFloat(inp.value.replace(",", ".")); if (!inp.value.trim()) return false; inp.value = ""; if (!E.addBand(p, l, s)) { toast(s > 0 ? "That band is already in the list." : "Type a size above zero."); return false; } reading = null; changed(); render(); if (refocus) { const n = body.querySelector(`[data-add="${l.id}"]`); n.focus({ preventScroll: true }); n.scrollIntoView({ block: "nearest" }); } return true; };
      inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (!add(true)) inp.blur(); } }; inp.onblur = () => { if (inp.isConnected) setTimeout(() => inp.isConnected && add(false), 0); };
      return el("div", { class: "gl-list" }, two ? el("div", { class: "gl-row" }, el("span", { class: "lab" }, "Ladder " + (i + 1)), el("span", { class: "sp" }), i ? el("button", { class: "gl-btn text gl-red", onclick: () => { p.ladders.splice(i, 1); reading = null; changed(); render(); } }, "Remove") : null) : null,
        el("div", { class: "gl-two" }, el("label", null, el("span", { class: "gl-cap" }, "Marker lane"), el("span", { class: "gl-sel" }, el("select", { onchange: e => { l.lane = e.target.value || null; reading = null; if (l.preset) place(l, true); changed(); render(); } }, el("option", { value: "" }, "None"), p.lanes.list.map((q, k) => { const o = el("option", { value: q.id }, q.name || "Lane " + (k + 1)); o.selected = q.id === l.lane; return o; })), ic("down", 20))),
          el("div", null, el("span", { class: "gl-cap" }, "Ladder"), el("button", { class: "gl-btn", onclick: () => presets(l) }, l.name && l.preset ? null : ic("ladderic", 19), el("span", null, l.preset ? l.name : l.bands.length ? "My own bands" : "Choose a ladder")))),
        el("div", { class: "gl-box" + (shut ? " shut" : "") }, el("div", { class: "gl-row" }, el("b", { style: "flex:1" }, `Bands (${l.bands.length})`), el("span", { class: "gl-sel", style: "width:86px" }, el("select", { "aria-label": "Unit", onchange: e => { E.convertUnit(l, e.target.value); changed(); render(); } }, ["kDa", "kb", "bp", "nt"].map(u => { const o = el("option", null, u); o.selected = u === l.unit; return o; })), ic("down", 20)), el("button", { class: "gl-ib soft", "aria-label": shut ? "Show bands" : "Hide bands", "aria-expanded": String(!shut), onclick: () => { bandsShut[l.id] = !shut; render(); } }, ic(shut ? "down" : "up"))),
          shut ? null : [l.bands.length > 1 ? [el("p", { class: "gl-hint" }, "Drag a marker onto its band. Only that marker moves. Filled markers are in place."), el("div", { class: "gl-row", style: "gap:4px" }, p.image && l.lane ? el("button", { class: "gl-btn text", onclick: () => { place(l); changed(); render(); } }, ic("wand", 19), "Find bands") : null, el("span", { class: "sp" }), el("button", { class: "gl-btn text", onclick: () => { E.refit(l); reading = null; changed(); render(); } }, "Fit again"))] : null,
            l.bands.map(b => el("div", { class: "gl-band" }, b.colour ? el("span", { class: "dot", style: "background:" + DOT[b.colour], title: b.colour }) : null, el("b", { style: "flex:1;font-weight:" + (b.ref ? 700 : 600) }, E.fmtBand(b.s), b.ref ? el("em", null, "  reference") : null), el("em", null, l.unit), el("button", { class: "gl-ib soft red", "aria-label": "Delete band " + b.s, onclick: () => { l.bands = l.bands.filter(q => q.id !== b.id); l.preset = null; reading = null; changed(); render(); } }, ic("trash", 19)))),
            el("div", { class: "gl-band" }, inp, el("em", null, l.unit)),
            !l.preset && l.bands.length > 1 ? el("button", { class: "gl-btn text", onclick: async () => { const n = await ask({ title: "Save as my ladder", text: "It will also show in the Ladders tool.", input: "", ok: "Save" }); if (!n) return; const k = l.unit === "kb" ? 1000 : 1, id = ladders().saveCustom({ name: n, cat: l.cat, bands: l.bands.map(b => ({ s: b.s * k, ref: b.ref })) }); l.preset = (await id) || null; l.name = n; changed(); render(); toast("Saved to your ladders."); } }, ic("book", 19), "Save as my ladder") : null]),
        st.r2 != null && l.auto ? el("div", { class: "gl-note warn" }, ic("warn", 20), el("div", null, el("b", null, "Check the ladder before you use the sizes."), el("div", null, `BenchSide found ${st.n} of ${l.bands.length} bands by looking for a pattern that fits, so R² (${(Math.floor(st.r2 * 1e4) / 1e4).toFixed(4)}) cannot tell you if this is the right ladder. Make sure the bright reference bands match your lane.`), el("button", { class: "gl-btn", style: "margin-top:10px;width:100%", onclick: () => { l.auto = false; changed(); render(); toast("Ladder marked as checked"); } }, ic("check", 18), "The markers are right"))) : st.r2 != null ? el("div", { class: "gl-note" + (st.warn.length ? " warn" : "") }, ic(st.warn.length ? "warn" : "check", 20), el("div", null, `R² ${st.r2 > 0.99995 ? "1.0000" : (Math.floor(st.r2 * 1e4) / 1e4).toFixed(4)} for ${st.n} bands`, st.warn.map(w => el("div", null, names[w])))) : l.bands.length > 1 ? el("div", { class: "gl-note" }, ic("ladderic", 20), "Drag at least two markers onto their bands, or tap a marker that is already on its band. The fit shows here.") : null);
    }
    const ladderSettings = a => menu(a, () => { const t = { out: '<path d="M10 3v18M10 7H4M10 12H4M10 17H4"/>', in: '<path d="M10 3v18M10 7h6M10 12h6M10 17h6"/>', none: '<path d="M10 3v18"/>' }; return [p.ladders.map((l, i) => [el("span", { class: "gl-cap", style: "margin:4px 0" }, p.ladders.length > 1 ? "Position of ladder " + (i + 1) : "Position"), seg("Position", [["left", mini('<rect x="10" y="4" width="13" height="16" rx="2"/><path d="M5 5v14"/>'), "Left of the gel"], ["right", mini('<rect x="5" y="4" width="13" height="16" rx="2"/><path d="M23 5v14"/>'), "Right of the gel"]], l.side, v => { l.side = v; })]), el("span", { class: "gl-cap", style: "margin:10px 0 4px" }, "Tick marks"), seg("Tick marks", [["out", mini(t.out), "Outside"], ["in", mini(t.in), "Inside"], ["none", mini(t.none), "None"]], p.ladderStyle.ticks, v => { p.ladderStyle.ticks = v; })].flat(3); }, true);
    // Reads the cropped gel from the untouched photo, small, and asks the engine where the lanes are.
    function findLanes() {
      if (!img || !p.image) return toast("The photo is still opening.");
      const r = p.crop, W = 480, H = Math.round(E.clamp(W * r.h / r.w, 200, 700)), c = canvas(W, H), x = c.getContext("2d", { willReadFrequently: true });
      x.scale(W / r.w, H / r.h); x.translate(-r.x, -r.y); putPhoto(x, img.work); const d = x.getImageData(0, 0, W, H).data, v = new Float32Array(W * H); free(c);
      for (let i = 0; i < v.length; i++) v[i] = d[i * 4 + 3] < 200 ? NaN : 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
      const f = E.findLanes(v, W, H);
      if (!f) return toast("The lanes could not be found. Pick the number instead.");
      wheelN = E.clamp(f.n, 2, 20); E.setLanes(p, f.at.map(q => r.x + q / W * r.w), f.width / W * r.w); if (f.top != null) { p.lanes.top = r.y + f.top / H * r.h; p.lanes.bottom = r.y + f.bottom / H * r.h; } buzz(12); changed(); render(true); fit(true); toast("Found " + f.n + " lanes. Drag any that are off.");
    }
    // Brightness down a lane, read from the untouched photo.
    function profile(l, y0, y1) {
      if (!img || !p.image) return null;
      const u = p.photo.scale * p.image.w / img.work.width, w = p.lanes.width * 0.6, N = Math.round(E.clamp((y1 - y0) / u, 100, 3000)), W = Math.round(E.clamp(w / u, 4, 80)), c = canvas(W, N), x = c.getContext("2d", { willReadFrequently: true });
      x.scale(W / w, N / (y1 - y0)); x.translate(-(l.x - w / 2), -y0); putPhoto(x, img.work);
      const d = x.getImageData(0, 0, W, N).data, out = []; for (let r = 0; r < N; r++) { let s = 0, n = 0; for (let k = 0; k < W; k++) { const i = (r * W + k) * 4; if (d[i + 3] > 250) { s += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; n++; } } out.push(n ? s / n : out[r - 1]); }
      free(c); const f = out.find(v => v != null); return f == null ? null : { v: out.map(v => v == null ? f : v), y: i => y0 + (i + 0.5) / N * (y1 - y0), N };
    }
    function place(l, quiet) { // put the markers on the bands of the photo when they can be found, else space them on a log scale
      const q = lane(l.lane), L = p.lanes, f = q && profile(q, L.top, p.crop.y + p.crop.h), m = f && E.matchBands(E.findPeaks(f.v), l.bands.map(b => b.s), f.N);
      if (m) { l.bands.forEach((b, i) => { b.y = E.clamp(f.y(m.at[i]), p.crop.y, p.crop.y + p.crop.h); b.set = m.hit[i]; }); l.auto = true; if (!quiet) toast(m.hits === l.bands.length ? `Found ${m.hits} bands. Check them against your ladder.` : `Found ${m.hits} of ${l.bands.length} bands. The rest are estimated, so check them.`); }
      else { const h = L.bottom - L.top; l.auto = false; E.unplace(E.spaceBands(l, L.top + h * 0.08, L.bottom - h * 0.06)); if (!quiet) toast(p.image && q ? "The bands could not be matched to the photo. Drag each marker onto its band." : "Drag each marker onto its band."); }
      reading = null;
    }
    // The Ladders tool's list, drawn the way the Ladders tool draws it.
    const BANDCOL = { orange: "#D97A2B", green: "#3E9B5C", pink: "#C84B84", dna: "#1F5F86", protein: "#2F7FB0", rna: "#8A2F5B" };
    const num = n => (+n).toLocaleString("en-US", { maximumFractionDigits: 3 });
    function ladderHit(q, w) { // words in the name or maker, a catalogue number, or a band size ("500", "1 kb")
      if (!w) return true; const m = /^(\d+(?:[.,]\d+)?)\s*(kb|k|bp|nt|kda|da)?$/.exec(w);
      if (m) { let n = parseFloat(m[1].replace(",", ".")); if (m[2] === "kb" || m[2] === "k") n *= 1000; if (m[2] === "da") n /= 1000; if (q.bands.some(b => Math.abs(b[0] - n) < 1e-9)) return true; }
      const hay = [q.name, q.maker, q.no].join(" ").toLowerCase(); return w.split(/\s+/).every(k => hay.includes(k));
    }
    function thumbLane(q) { const s = q.bands.map(b => Math.log10(b[0])), hi = Math.max(...s), span = Math.max(0.01, hi - Math.min(...s)); return el("i", { "aria-hidden": "true" }, q.bands.map((b, i) => el("u", { style: `top:${(8 + (hi - s[i]) / span * 84).toFixed(1)}%;height:${b[1] ? 3.5 : 2}px;background:${BANDCOL[b[2]] || BANDCOL[q.cat === "other" ? (q.unit === "kDa" ? "protein" : "dna") : q.cat]}` }))); }
    function presets(l) {
      let cat = (l.preset && (ladders().get(l.preset) || {}).cat) || l.cat; const KIND = [["dna", "DNA"], ["protein", "Protein"], ["rna", "RNA"], ["other", "Other"]];
      sheet("Choose a ladder", (s, close, top) => {
        const inp = el("input", { class: "gl-in", type: "search", placeholder: "Name, maker or band size", "aria-label": "Search ladders", autocomplete: "off" }), cats = el("div", { class: "gl-cats", role: "group", "aria-label": "Kind of ladder" }); top.className = "find"; top.append(inp, cats);
        const fill = () => {
          const w = inp.value.trim().toLowerCase(), all = ladders().list().filter(q => ladderHit(q, w)), n = c => all.filter(q => q.cat === c).length; if (w && !n(cat)) cat = KIND.map(c => c[0]).find(n) || cat;
          cats.replaceChildren(...KIND.map(c => el("button", { "aria-pressed": String(cat === c[0]), onclick: () => { cat = c[0]; buzz(5); fill(); s.scrollTop = 0; } }, c[1] + " · " + n(c[0]))));
          const rows = all.filter(q => q.cat === cat).map(q => el("button", { class: "gl-lad" + (q.id === l.preset ? " on" : ""), "aria-pressed": String(q.id === l.preset), onclick: () => { close(); E.presetBands(l, q); place(l); changed(); render(); } }, thumbLane(q), el("span", null, el("b", null, q.name), el("small", null, [q.maker, q.no].filter(Boolean).join(" · ")), q.note ? el("small", null, q.note) : null, el("em", null, el("strong", null, num(q.bands[q.bands.length - 1][0]) + "–" + num(q.bands[0][0]) + " " + q.unit), q.bands.length + " bands", q.chk ? el("q", null, "Not confirmed") : null)), q.id === l.preset ? ic("check", 20) : ic("next", 18)));
          s.replaceChildren(...(rows.length ? rows : [el("p", { class: "gl-hint", style: "text-align:center;padding:20px 8px;font-size:16px" }, "No ladder matches. Try a maker, or a band size such as 500 or 1 kb. You can also type your own bands.")]), el("p", { class: "gl-hint", style: "font-size:13px" }, "This is your Ladders tool’s list. Lots differ, so check the sheet that came with yours."));
        };
        inp.oninput = fill; fill();
      });
    }
    function read(q) { // measure one band
      const l = p.lanes.list.map(k => ({ k, d: Math.abs(k.x - q.x) })).sort((a, b) => a.d - b.d)[0];
      if (!l || l.d > p.lanes.width * 0.8 || q.y < p.crop.y || q.y > p.crop.y + p.crop.h) { toast("Tap a band inside a lane."); return; }
      let y = q.y; const f = profile(l.k, p.lanes.top, p.crop.y + p.crop.h);
      if (f) { const n = E.findPeaks(f.v).map(t => f.y(t.at)).sort((a, b) => Math.abs(a - q.y) - Math.abs(b - q.y))[0]; if (n != null && Math.abs(n - q.y) * view.k < 16) y = n; }
      const use = p.ladders.filter(t => E.placed(t).length > 1).sort((a, b) => Math.abs(ladX(a) - l.k.x) - Math.abs(ladX(b) - l.k.x))[0], e = use && E.estimate(p, use, y, ladders());
      if (!e) return toast("Place at least two ladder bands first.");
      reading = { x: l.k.x, y, lane: l.k.name, unit: use.unit, size: e.size, extra: e.extrapolated, raw: !!use.auto }; buzz(); render(); const m = body.querySelector(".gl-meas"); if (m) m.scrollIntoView({ block: "nearest" }); redraw();
    }
    const about = r => "~" + E.fmtSize(r.unit === "kDa" ? +r.size.toPrecision(3) : r.size, r.unit) + " " + r.unit;
    const readout = () => reading ? el("div", { class: "gl-list" }, el("div", { class: "gl-meas" }, el("div", null, el("b", null, about(reading)), reading.extra ? el("span", { class: "gl-tag" }, "extrapolated") : null, el("p", { class: "gl-hint" }, "Lane " + reading.lane + ". An estimate: the gel and buffer system affect it." + (reading.extra ? " This band is outside the ladder." : "") + (reading.raw ? " The ladder has not been checked yet." : ""))),
      el("button", { class: "gl-btn", onclick: () => { const a = E.newAnnot(p, "label", { x: reading.x, y: reading.y - 8 }); Object.assign(a, { text: about(reading), font: 9, bold: true }); p.annots.push(a); changed(); toast("Added as a label. Change it in Highlight."); } }, "Add label"))) : el("p", { class: "gl-hint" }, "Tap a band in any lane to estimate its size. Drag to use the magnifier.");

    /* ---------- annotations ---------- */
    function remove(id) { p.annots = p.annots.filter(a => a.id !== id); if (sel === id) sel = null; changed(); render(); }
    function reveal(focus) { const c = body.querySelector(".gl-box.open"); if (!c) return; if (focus) { const t = c.querySelector("[data-text]"); if (t) { t.focus(); return; } } const y = c.getBoundingClientRect().top - body.getBoundingClientRect().top; if (y < 0 || y > body.clientHeight * 0.62) c.scrollIntoView({ block: "start" }); }
    function card(a) {
      const open = a.id === sel, flip = () => { sel = open ? null : a.id; tool = null; render(); redraw(); if (sel) reveal(); };
      const name = el("input", { value: a.name, maxlength: 40, size: Math.max(5, a.name.length), "aria-label": "Name", readonly: true, tabindex: -1, enterkeyhint: "done", oninput: () => { a.name = name.value; }, onblur: () => { name.readOnly = true; if (!name.value.trim()) name.value = a.name = E.KIND[a.kind]; changed(); } });
      const top = el("div", { class: "gl-ch" }, name, el("button", { class: "gl-ib soft", "aria-label": "Rename " + a.name, onclick: () => { name.readOnly = false; name.focus(); name.select(); } }, ic("pencil", 18)), el("button", { class: "tog", "aria-label": (open ? "Close " : "Open ") + a.name, "aria-expanded": String(open), onclick: flip }, ic(open ? "up" : "down")));
      if (!open) return el("div", { class: "gl-box shut" }, top);
      const num = (label, k, min, max, st, def, unit, b) => slider({ label, min, max, step: st, def, unit, get: () => a[k], set: v => { a[k] = v; }, bold: b });
      const text = ph => el("input", { class: "gl-in", value: a.text, placeholder: ph, maxlength: 80, "aria-label": "Text", enterkeyhint: "done", autocomplete: "off", "data-text": "1", oninput: e => { a.text = e.target.value; redraw(); }, onblur: () => changed() });
      const font = () => num("Font size", "font", 6, 40, 1, 13, "", bold(() => a.bold, v => { a.bold = v; })), sp = el("span", { class: "sp" });
      const dash = () => seg("Line", [["solid", mini('<path d="M3 12h22"/>'), "Solid"], ["dash", mini('<path d="M3 12h5M12 12h5M21 12h4"/>'), "Dashed"], ["dot", mini('<path d="M4 12v.01M9 12v.01M14 12v.01M19 12v.01M24 12v.01"/>'), "Dotted"]], a.dash, v => { a.dash = v; });
      const heads = () => seg("Arrow style", [["solid", mini('<path d="M3 12h14"/><path d="M17 7l8 5-8 5z" fill="currentColor"/>'), "Solid head"], ["open", mini('<path d="M3 12h22M18 6l7 6-7 6"/>'), "Open head"], ["none", mini('<path d="M3 12h22"/>'), "Plain line"]], a.head, v => { a.head = v; });
      const row = el("div", { class: "gl-row" }, swatch(a), sp), rows = [row], frame = () => [num("Border width", "bw", 0.5, 10, 0.5, 1.5), a.kind === "ellipse" ? null : num("Corner radius", "radius", 0, 30, 1, 0), num("Fill opacity", "fill", 0, 100, 1, 0, "%")];
      if (a.kind === "box" || a.kind === "ellipse") { row.append(dash()); rows.push(text("Text inside, if you want it"), font(), frame()); }
      if (a.kind === "label") { row.append(seg("Kind", [[false, "Label"], [true, "Tag"]], a.boxed, v => { a.boxed = v; if (/^(Label|Tag) \d+$/.test(a.name)) a.name = a.name.replace(/^\w+/, v ? "Tag" : "Label"); setTimeout(render, 0); })); rows.push(text("e.g. His-tagged protein"), font(), num("Rotation", "rot", -180, 180, 1, 0, "°")); if (a.boxed) rows.push(el("div", { class: "gl-row" }, el("span", { class: "lab" }, "Line"), el("span", { class: "sp" }), dash()), frame()); }
      if (a.kind === "arrow" || a.kind === "edge") { row.append(heads()); rows.push(text("Text at the tail, if you want it"), font(), num("Stroke width", "sw", 1, 8, 0.5, 2)); }
      if (a.kind === "bracket") { row.append(el("button", { class: "gl-btn", onclick: () => { a.flip = !a.flip; changed(); } }, ic("swap", 20), "Flip")); rows.push(num("Stroke width", "sw", 0.5, 8, 0.5, 1.5)); }
      if (a.kind === "pen") rows.push(num("Stroke width", "sw", 0.5, 12, 0.5, 2.5));
      rows.push(el("button", { class: "gl-btn text gl-red", style: "align-self:flex-end", onclick: () => { buzz(); remove(a.id); } }, ic("trash", 19), "Delete"));
      return el("div", { class: "gl-box open" }, top, rows);
    }

    /* ---------- export ---------- */
    // Paints from the original photo. Only two large bitmaps exist at once: the decoded photo and the picture itself.
    async function render2(scale) {
      const z = E.exportSize(p, scale), c = canvas(z.w, z.h), x = c.getContext("2d"), g = p.page, r = p.crop, kx = z.w / g.w, ky = z.h / g.h; let rough = false;
      if (!x) throw new Error("canvas");
      x.setTransform(kx, 0, 0, ky, -g.x * kx, -g.y * ky);
      if (p.image) {
        let src = null; try { src = await decode(await store().get(K.b + p.image.key)); } catch (e) { rough = true; if (!img) throw e; }
        x.save(); x.beginPath(); x.rect(r.x, r.y, r.w, r.h); x.clip(); putPhoto(x, src || img.work); x.restore(); if (src) src.close();
        if (!E.plainPhoto(p.photo)) applyLut(x, E.lut(p.photo), (r.x - g.x) * kx - 1, (r.y - g.y) * ky - 1, r.w * kx + 3, r.h * ky + 3);
      } else outline(x);
      if (g.white) { x.globalCompositeOperation = "destination-over"; x.fillStyle = "#FFFFFF"; x.fillRect(g.x - 1, g.y - 1, g.w + 2, g.h + 2); x.globalCompositeOperation = "source-over"; }
      paint(x, E.scene(p, measure));
      const blob = await toBlob(c); free(c); if (!blob) throw new Error("too big");
      return { blob, w: z.w, h: z.h, rough };
    }
    async function exportPNG() {
      if (busy) return; busy = true; if (step === "export") syncBar(); else wait(true, "Making the picture…");
      await new Promise(r => setTimeout(r, 30));
      try {
        let o; try { o = await render2(p.page.scale); } catch (e) { if (p.page.scale === 1) throw e; o = await render2(1); toast("There was not enough memory for that size, so this is 1×."); }
        wait(false); const how = await host("share")(o.blob, fileName(p.name) + ".png"); buzz(15);
        if (o.rough) toast("The original photo could not be read, so this uses the preview copy."); else if (how === "downloaded") toast(`Saved, ${o.w} × ${o.h} pixels.`);
      } catch (e) { if (!e || e.name !== "AbortError") ask({ title: "The picture could not be made", text: "Try size 1×, or close other apps and try again.", only: true }); }
      busy = false; wait(false); if (p) syncBar();
    }

    /* ---------- theme, size, lifetime ---------- */
    const theme = () => { root.classList.toggle("gl-dark", document.documentElement.dataset.theme === "dark" || root.dataset.theme === "dark"); inks = null; redraw(); };
    const watch = new MutationObserver(theme); watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); watch.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    new MutationObserver(() => { inks = null; }).observe(root, { attributes: true, attributeFilter: ["style"] });
    const size = new ResizeObserver(layout); size.observe(root); if (window.visualViewport) { visualViewport.addEventListener("resize", layout); visualViewport.addEventListener("scroll", layout); }
    const away = () => { if (document.visibilityState === "hidden" && p) { flush(); thumb(); } }; document.addEventListener("visibilitychange", away); window.addEventListener("pagehide", flush);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { widths.clear(); redraw(); });
    theme(); layout(); home();

    return root.gelTool = {
      back() { if (layers.length) { layers[layers.length - 1].close(null); return true; } if (typing) { blurField(); return true; } if (screen === "edit" && p) { leave(); return true; } if (screen === "camera") { home2(); return true; } if (picked) { picked = null; home(); return true; } if (folder) { folder = null; home(); return true; } return false; },
      flush, project: () => p && E.copy(p), toScreen: (x, y) => { const r = cv.getBoundingClientRect(); return { x: r.left + sx(x), y: r.top + sy(y) }; },
      unmount() { dead = true; flush(); stopCam(); watch.disconnect(); size.disconnect(); window.removeEventListener("keydown", onkey); window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", away); if (window.visualViewport) { visualViewport.removeEventListener("resize", layout); visualViewport.removeEventListener("scroll", layout); } root.replaceChildren(); delete root.gelTool; }
    };
  }

  window.GelTool = { mount };
  const start = () => { const here = document.getElementById("gelRoot"); if (here) mount(here); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

/* The ready-made ladders, copied from tools/parts/ladders_head.js so both tools show the same list. */
window.BENCH_LADDERS = [
      {"id":"neb1k","cat":"dna","name":"1 kb DNA Ladder","maker":"New England Biolabs","no":"N3232","unit":"bp","bands":[[10000],[8000],[6000],[5000],[4000],[3000,1],[2000],[1500],[1000],[500]]},
      {"id":"neb1kp","cat":"dna","name":"1 kb Plus DNA Ladder","maker":"New England Biolabs","no":"N3200","unit":"bp","bands":[[10000],[8000],[6000],[5000],[4000],[3000,1],[2000],[1500],[1200],[1000,1],[900],[800],[700],[600],[500,1],[400],[300],[200],[100]]},
      {"id":"neb100","cat":"dna","name":"100 bp DNA Ladder","maker":"New England Biolabs","no":"N3231","unit":"bp","bands":[[1517],[1200],[1000,1],[900],[800],[700],[600],[500,1],[400],[300],[200],[100]]},
      {"id":"neb50","cat":"dna","name":"50 bp DNA Ladder","maker":"New England Biolabs","no":"N3236","unit":"bp","bands":[[1350],[916],[766],[700],[650],[600],[550],[500,1],[450],[400],[350],[300],[250],[200,1],[150],[100],[50]]},
      {"id":"neblmw","cat":"dna","name":"Low Molecular Weight DNA Ladder","maker":"New England Biolabs","no":"N3233","unit":"bp","bands":[[766],[500],[350],[300],[250],[200,1],[150],[100],[75],[50],[25]]},
      {"id":"gr1k","cat":"dna","name":"GeneRuler 1 kb DNA Ladder","maker":"Thermo Scientific","no":"SM0311","unit":"bp","bands":[[10000],[8000],[6000,1],[5000],[4000],[3500],[3000,1],[2500],[2000],[1500],[1000,1],[750],[500],[250]]},
      {"id":"gr1kp","cat":"dna","name":"GeneRuler 1 kb Plus DNA Ladder","maker":"Thermo Scientific","no":"SM1331","unit":"bp","bands":[[20000],[10000],[7000],[5000,1],[4000],[3000],[2000],[1500,1],[1000],[700],[500,1],[400],[300],[200],[75]]},
      {"id":"gr100","cat":"dna","name":"GeneRuler 100 bp DNA Ladder","maker":"Thermo Scientific","no":"SM0241","unit":"bp","bands":[[1000],[900],[800],[700],[600],[500,1],[400],[300],[200],[100]]},
      {"id":"gr100p","cat":"dna","name":"GeneRuler 100 bp Plus DNA Ladder","maker":"Thermo Scientific","no":"SM0321","unit":"bp","bands":[[3000],[2000],[1500],[1200],[1000,1],[900],[800],[700],[600],[500,1],[400],[300],[200],[100]]},
      {"id":"gr50","cat":"dna","name":"GeneRuler 50 bp DNA Ladder","maker":"Thermo Scientific","no":"SM0371","unit":"bp","bands":[[1000],[900],[800],[700],[600],[500,1],[400],[300],[250,1],[200],[150],[100],[50]]},
      {"id":"grlow","cat":"dna","name":"GeneRuler Low Range DNA Ladder","maker":"Thermo Scientific","no":"SM1191","unit":"bp","bands":[[700],[500],[400],[300,1],[200],[150],[100,1],[75],[50],[25]],"note":"For 2.5 to 3% agarose or 5 to 10% polyacrylamide gels."},
      {"id":"grulow","cat":"dna","name":"GeneRuler Ultra Low Range DNA Ladder","maker":"Thermo Scientific","no":"SM1211","unit":"bp","bands":[[300],[200],[150],[100],[75],[50,1],[35],[25],[20],[15],[10]],"note":"For 5% agarose or 8 to 10% polyacrylamide gels."},
      {"id":"inv1kp","cat":"dna","name":"1 Kb Plus DNA Ladder","maker":"Invitrogen","no":"10787018","unit":"bp","bands":[[15000],[10000],[8000],[7000],[6000],[5000],[4000],[3000],[2000],[1500,1],[1000],[850],[650],[500],[400],[300],[200],[100]],"note":"The current version. Older tubes have a 1650 bp reference band instead of 1500 bp: use the older version below."},
      {"id":"inv1kpold","cat":"dna","name":"1 Kb Plus DNA Ladder (older version)","maker":"Invitrogen","no":"10787-018","unit":"bp","bands":[[12000],[11000],[10000],[9000],[8000],[7000],[6000],[5000],[4000],[3000],[2000],[1650,1],[1000],[850],[650],[500],[400],[300],[200],[100]],"note":"The earlier version, with a 1650 bp reference band."},
      {"id":"pm1k","cat":"dna","name":"1 kb DNA Ladder","maker":"Promega","no":"G5711","unit":"bp","bands":[[10000],[8000],[6000],[5000],[4000],[3000,1],[2500],[2000],[1500],[1000,1],[750],[500],[250]],"note":"The smallest band is two fragments, 253 and 250 bp, that run together."},
      {"id":"pm100","cat":"dna","name":"100 bp DNA Ladder","maker":"Promega","no":"G2101","unit":"bp","bands":[[1500],[1000],[900],[800],[700],[600],[500,1],[400],[300],[200],[100]]},
      {"id":"pm50","cat":"dna","name":"50 bp DNA Step Ladder","maker":"Promega","no":"G4521","unit":"bp","bands":[[1800],[800,1],[750],[700],[650],[600],[550],[500],[450],[400],[350],[300],[250],[200],[150],[100],[50]]},
      {"id":"pm25","cat":"dna","name":"25 bp DNA Step Ladder","maker":"Promega","no":"G4511","unit":"bp","bands":[[1800],[300,1],[275],[250],[225],[200],[175],[150],[125],[100],[75],[50],[25]]},
      {"id":"pm10","cat":"dna","name":"10 bp DNA Step Ladder","maker":"Promega","no":"G4471","unit":"bp","bands":[[100],[90],[80],[70],[60],[50],[40],[30],[20],[10]],"note":"For polyacrylamide or very high percentage agarose gels."},
      {"id":"pr","cat":"protein","name":"PageRuler Prestained Protein Ladder","maker":"Thermo Scientific","no":"26616","unit":"kDa","bands":[[180],[130],[100],[70,1,"orange"],[55],[40],[35],[25],[15],[10,1,"green"]],"note":"Apparent sizes in a Tris-glycine gel. They shift in other gel systems."},
      {"id":"prplus","cat":"protein","name":"PageRuler Plus Prestained Protein Ladder","maker":"Thermo Scientific","no":"26619","unit":"kDa","bands":[[250],[130],[100],[70,1],[55],[35],[25,1],[15],[10]],"note":"Apparent sizes shift between gel and buffer systems."},
      {"id":"dual","cat":"protein","name":"Precision Plus Protein Dual Color","maker":"Bio-Rad","no":"1610374","unit":"kDa","bands":[[250],[150],[100],[75,1,"pink"],[50],[37],[25,1,"pink"],[20],[15],[10]],"note":"Apparent sizes shift between gel and buffer systems."},
      {"id":"nebblue","cat":"protein","name":"Blue Prestained Protein Standard, Broad Range","maker":"New England Biolabs","no":"P7718","unit":"kDa","bands":[[250],[180],[130],[95],[72],[55],[43],[34],[26],[17],[11]],"note":"Apparent sizes shift between gel and buffer systems."},
      {"id":"prun","cat":"protein","name":"PageRuler Unstained Protein Ladder","maker":"Thermo Scientific","no":"26614","unit":"kDa","bands":[[200],[150],[120],[100],[85],[70],[60],[50],[40],[30],[25],[20],[15],[10]],"note":"Unstained: it shows after you stain the gel."},
      {"id":"prunlow","cat":"protein","name":"PageRuler Unstained Low Range","maker":"Thermo Scientific","no":"26632","unit":"kDa","bands":[[100],[30],[25],[20],[15],[10],[5],[3.4]],"chk":true,"note":"For small proteins and peptides on Tris-tricine gels. Unstained."},
      {"id":"spbroad","cat":"protein","name":"Spectra Multicolor Broad Range","maker":"Thermo Scientific","no":"26634","unit":"kDa","bands":[[260],[140],[100],[70],[50],[40],[35],[25],[15],[10]],"note":"Prestained in blue, orange, green and pink. Apparent sizes shift between gel and buffer systems."},
      {"id":"sphigh","cat":"protein","name":"Spectra Multicolor High Range","maker":"Thermo Scientific","no":"26625","unit":"kDa","bands":[[300],[250],[180],[130],[100],[70],[50],[40]],"note":"Prestained in blue, orange and green. For large proteins. Apparent sizes shift between gel and buffer systems."},
      {"id":"ibright","cat":"protein","name":"iBright Prestained Protein Ladder","maker":"Invitrogen","no":"LC5615","unit":"kDa","bands":[[250],[130],[95],[80],[70],[55],[43],[34],[30],[26],[15],[11]],"note":"Apparent sizes shift between gel and buffer systems."},
      {"id":"sharp","cat":"protein","name":"Novex Sharp Prestained Protein Standard","maker":"Invitrogen","no":"LC5800","unit":"kDa","bands":[[260],[160],[110],[80],[60],[50],[40],[30],[20],[15],[10],[3.5]],"note":"Apparent sizes shift between gel and buffer systems."},
      {"id":"himark","cat":"protein","name":"HiMark Prestained Protein Standard","maker":"Invitrogen","no":"LC5699","unit":"kDa","bands":[[460],[268],[238],[171],[117],[71],[55],[41],[31]],"note":"For very large proteins on Tris-acetate gels. Sizes differ in other gels."},
      {"id":"allblue","cat":"protein","name":"Precision Plus Protein All Blue","maker":"Bio-Rad","no":"1610373","unit":"kDa","bands":[[250],[150],[100],[75,1],[50,1],[37],[25,1],[20],[15],[10]],"note":"Apparent sizes shift between gel and buffer systems."},
      {"id":"kaleido","cat":"protein","name":"Precision Plus Protein Kaleidoscope","maker":"Bio-Rad","no":"1610375","unit":"kDa","bands":[[250],[150],[100],[75],[50],[37],[25],[20],[15],[10]],"note":"Bands have different colours: match them with the card in your box. Apparent sizes shift between gel and buffer systems."},
      {"id":"ppun","cat":"protein","name":"Precision Plus Protein Unstained","maker":"Bio-Rad","no":"1610363","unit":"kDa","bands":[[250],[150],[100],[75,1],[50,1],[37],[25,1],[20],[15],[10]],"note":"Unstained: it shows after you stain the gel, or on a stain-free gel."},
      {"id":"xtra","cat":"protein","name":"Precision Plus Protein Dual Xtra","maker":"Bio-Rad","no":"1610377","unit":"kDa","bands":[[250],[150],[100],[75,1,"pink"],[50],[37],[25,1,"pink"],[20],[15],[10],[5],[2,1,"pink"]],"note":"Adds 5 and 2 kDa bands for small proteins. Apparent sizes shift between gel and buffer systems."},
      {"id":"ribo","cat":"rna","name":"RiboRuler High Range RNA Ladder","maker":"Thermo Scientific","no":"SM1821","unit":"nt","bands":[[6000],[4000],[3000],[2000],[1500],[1000],[500],[200]]},
      {"id":"nebssrna","cat":"rna","name":"ssRNA Ladder","maker":"New England Biolabs","no":"N0362","unit":"nt","bands":[[9000],[7000],[5000],[3000,1],[2000],[1000],[500]]},
      {"id":"ribolow","cat":"rna","name":"RiboRuler Low Range RNA Ladder","maker":"Thermo Scientific","no":"SM1831","unit":"nt","bands":[[1000],[800],[600],[400],[300],[200],[100]]},
      {"id":"millen","cat":"rna","name":"Millennium RNA Markers","maker":"Invitrogen","no":"AM7150","unit":"nt","bands":[[9000],[6000],[5000],[4000],[3000],[2500],[2000],[1500],[1000],[500]]},
      {"id":"neblowrna","cat":"rna","name":"Low Range ssRNA Ladder","maker":"New England Biolabs","no":"N0364","unit":"nt","bands":[[1000],[500],[300,1],[150],[80],[50]]},
      {"id":"nebdsrna","cat":"rna","name":"dsRNA Ladder","maker":"New England Biolabs","no":"N0363","unit":"bp","bands":[[500],[300],[150],[80,1],[50],[30],[21]],"note":"Double-stranded RNA, so sizes are in base pairs. Use native gels."},
      {"id":"nebmirna","cat":"rna","name":"microRNA Marker","maker":"New England Biolabs","no":"N2102","unit":"nt","bands":[[25],[21],[17]],"note":"For denaturing polyacrylamide gels."},
      {"id":"lhind","cat":"other","name":"Lambda DNA / HindIII digest","maker":"Several makers","no":"","unit":"bp","bands":[[23130],[9416],[6557],[4361],[2322],[2027],[564],[125]],"note":"The fragments add up to the whole genome, 48,502 bp. The 125 bp band is faint and often missing. The 23,130 and 4,361 bp pieces can stick together: heat to 60 °C for 3 minutes before loading."},
      {"id":"leco","cat":"other","name":"Lambda DNA / EcoRI digest","maker":"Several makers","no":"","unit":"bp","bands":[[21226],[7421],[5804],[5643],[4878],[3530]],"note":"The fragments add up to the whole genome, 48,502 bp. The 5,804 and 5,643 bp bands run close together."},
      {"id":"lecohind","cat":"other","name":"Lambda DNA / EcoRI + HindIII digest","maker":"Several makers","no":"","unit":"bp","bands":[[21226],[5148],[4973],[4268],[3530],[2027],[1904],[1584],[1375],[947],[831],[564],[125]],"note":"The fragments add up to the whole genome, 48,502 bp. The 5,148 and 4,973 bp bands run close together."},
      {"id":"lbste","cat":"other","name":"Lambda DNA / BstEII digest","maker":"Several makers","no":"","unit":"bp","bands":[[8454],[7242],[6369],[5686],[4822],[4324],[3675],[2323],[1929],[1371],[1264],[702],[224],[117]],"note":"The fragments add up to the whole genome, 48,502 bp. The 8,454 and 5,686 bp pieces can stick together: heat before loading."},
      {"id":"phihae","cat":"other","name":"φX174 DNA / HaeIII digest","maker":"Several makers","no":"","unit":"bp","bands":[[1353],[1078],[872],[603],[310],[281],[271],[234],[194],[118],[72]],"note":"The fragments add up to the whole genome, 5,386 bp. The 281 and 271 bp bands often run as one."},
      {"id":"pucmsp","cat":"other","name":"pUC19 DNA / MspI digest","maker":"Several makers","no":"","unit":"bp","bands":[[501],[489],[404],[331],[242],[190],[147],[111],[110],[67],[34],[26]],"note":"With its two 34 bp fragments, it adds up to the whole plasmid, 2,686 bp. The 501 and 489, and the 111 and 110 bp bands, often run as one."},
      {"id":"natmark","cat":"other","name":"NativeMark Unstained Protein Standard","maker":"Invitrogen","no":"LC0725","unit":"kDa","bands":[[1236],[1048],[720],[480],[242],[146],[66],[20]],"note":"For native gels only. Never use it on an SDS gel: the sizes would be wrong."}
];

window.BENCH_GEL_CSS = `
#gelRoot{--bg:#F2F2F0;--surface:#FFFFFF;--surface-2:#E7EBE9;--ink:#16201C;--muted:#5A6862;--line:#D2D9D6;--accent:#965A0B;--accent-ink:#FFFFFF;--accent-soft:#F5E6CC;--live:#25764A;--dead:#AE3434;--info:#2B5F8C;--g1:#2F7FB0;--g3:#3E9B5C;--g5:#C99A1E;--g6:#C24A84;--g14:#2A8CA6;--r:16px;--edge:var(--ink);--step:var(--g1);--grid:#E3E6E3;--top:env(safe-area-inset-top,0px);--bot:env(safe-area-inset-bottom,0px);--kb:0px;--step-soft:color-mix(in srgb,var(--step) 15%,var(--surface));--step-ink:color-mix(in srgb,var(--step) 62%,var(--ink))}
:root[data-theme="dark"] #gelRoot,#gelRoot[data-theme="dark"],#gelRoot.gl-dark{--bg:#0A0A0A;--surface:#161616;--surface-2:#222222;--ink:#EDEDED;--muted:#A3A3A3;--line:#303030;--accent:#E2A048;--accent-ink:#1A1206;--accent-soft:#2E2416;--live:#5CBF89;--dead:#EF7B7B;--info:#7EB3E0;--edge:#6B6B6B;--grid:#1B1B1B;color-scheme:dark}
#gelRoot{position:fixed;inset:0;overflow:hidden;background:var(--bg);color:var(--ink);font:500 16px/1.35 Figtree,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%;user-select:none;-webkit-user-select:none;text-align:left;outline:none}
#gelRoot *,#gelRoot *::before,#gelRoot *::after{box-sizing:border-box}
#gelRoot [hidden]{display:none!important}
#gelRoot button,#gelRoot input,#gelRoot select{font:inherit;color:inherit;margin:0;letter-spacing:inherit}
#gelRoot button{background:none;border:0;padding:0;cursor:pointer;touch-action:manipulation}
#gelRoot button:disabled{cursor:default}
#gelRoot :focus-visible{outline:3px solid var(--info);outline-offset:2px}
#gelRoot svg{display:block;flex:none}
#gelRoot h1,#gelRoot h2,#gelRoot p{margin:0}
#gelRoot .gl-app{position:absolute;inset:0 0 var(--kb) 0;display:flex;flex-direction:column}

/* header */
#gelRoot .gl-head{flex:none;display:flex;align-items:center;gap:6px;padding:calc(var(--top) + 6px) 10px 6px;background:var(--surface);border-bottom:2px solid var(--edge);z-index:5}
#gelRoot .gl-head h1{flex:1;min-width:0;font-size:18px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:9px}
#gelRoot .gl-head h1 span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#gelRoot .gl-ib{width:44px;height:44px;flex:none;display:grid;place-items:center;border-radius:12px;border:2px solid var(--edge);background:var(--surface)}
#gelRoot .gl-ib.soft{border-color:transparent;background:none}
#gelRoot .gl-ib:active,#gelRoot .gl-btn:active{transform:translateY(1px)}
#gelRoot .gl-ib.red,#gelRoot .gl-red{color:var(--dead)}

/* buttons */
#gelRoot .gl-btn{min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:8px 14px;border-radius:13px;border:2px solid var(--edge);background:var(--surface);font-size:15px;font-weight:600;line-height:1.2;text-align:center}
#gelRoot .gl-btn.main{background:var(--accent);color:var(--accent-ink)}
#gelRoot .gl-btn.danger{background:var(--dead);color:var(--surface)}
#gelRoot .gl-btn.wide{width:100%}
#gelRoot .gl-btn:disabled{opacity:.45}
#gelRoot .gl-btn.text{border-color:transparent;background:none;color:var(--info);padding:8px 6px}
#gelRoot .gl-btn.text.gl-red{color:var(--dead)}
#gelRoot .gl-btn[aria-pressed="true"]{background:var(--step-soft)}

/* home */
#gelRoot .gl-home{flex:1;overflow:auto;padding:14px 14px calc(24px + var(--bot));overscroll-behavior:contain}
#gelRoot .gl-home>div{max-width:980px;margin:0 auto}
#gelRoot .gl-new{display:flex;gap:10px}
#gelRoot .gl-new .main{flex:1;min-height:50px;font-size:16px}
#gelRoot .gl-new .gl-ib{width:50px;height:50px;border-radius:13px}
#gelRoot .gl-empty{text-align:center;padding:44px 0 18px}
#gelRoot .gl-empty svg{margin:0 auto 14px}
#gelRoot .gl-empty h2{font-size:19px;font-weight:700}
#gelRoot .gl-empty p{color:var(--muted);margin-top:4px}
#gelRoot .gl-eg{position:relative;width:100%;min-height:56px;border:2px dashed var(--muted);border-radius:var(--r);background:var(--surface);font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px}
#gelRoot .gl-eg i{position:absolute;right:14px;top:-13px;font-style:normal;font-size:13px;font-weight:600;padding:2px 10px;border-radius:99px;border:2px solid var(--edge);background:var(--accent-soft)}
#gelRoot .gl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;margin-top:16px}
#gelRoot .gl-card{position:relative;background:var(--surface);border:2px solid var(--edge);border-radius:var(--r);overflow:hidden}
#gelRoot .gl-card>.open{display:block;width:100%;text-align:left}
#gelRoot .gl-card .pic{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;background:var(--surface-2)}
#gelRoot .gl-card .t{display:block;padding:8px 44px 10px 12px;min-height:56px}
#gelRoot .gl-card b{display:block;font-weight:600;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#gelRoot .gl-card small{color:var(--muted);font-size:13px}
#gelRoot .gl-card .gl-ib{position:absolute;right:2px;bottom:6px}
#gelRoot .gl-grid.list{grid-template-columns:1fr;gap:10px}
#gelRoot .list .open{display:flex;align-items:center}
#gelRoot .list .pic{width:76px;height:60px;aspect-ratio:auto;flex:none}
#gelRoot .list .t{flex:1;min-width:0}

/* camera */
#gelRoot .gl-cam{flex:1;position:relative;background:#101413;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px 28px calc(24px + var(--bot));text-align:center;overflow:auto}
#gelRoot .gl-cam video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
#gelRoot .gl-cam p{max-width:300px}
#gelRoot .gl-cam .gl-btn{border-color:#fff}
#gelRoot .gl-cam .link{color:#fff;text-decoration:underline;text-underline-offset:4px;min-height:44px;padding:0 12px;font-weight:600}
#gelRoot .gl-cam .bar{position:absolute;left:0;right:0;bottom:0;padding:12px 14px calc(14px + var(--bot));display:flex;align-items:center;justify-content:space-between;background:rgba(0,0,0,.55)}
#gelRoot .gl-shut{width:68px;height:68px;border-radius:50%;background:#fff;border:5px solid #101413;box-shadow:0 0 0 3px #fff}
#gelRoot .gl-shut:disabled{opacity:.4}
#gelRoot .gl-cam .bar .link{width:112px;padding:0;font-size:14px}

/* editor */
#gelRoot .gl-edit{flex:1;position:relative;overflow:hidden;min-height:0}
#gelRoot .gl-stage{position:absolute;inset:0;touch-action:none;overflow:hidden}
#gelRoot .gl-stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#gelRoot .gl-float{position:absolute;display:flex;gap:8px;z-index:2}
#gelRoot .gl-float .gl-ib{box-shadow:0 1px 4px rgba(0,0,0,.18)}
#gelRoot .gl-round{border-radius:50%}
#gelRoot .gl-busy{position:absolute;inset:0;display:grid;place-items:center;font-weight:600;color:var(--muted);pointer-events:none}
#gelRoot .gl-sheet{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;z-index:3;pointer-events:none}
#gelRoot .gl-grip{position:relative;height:22px;flex:none;touch-action:none;cursor:grab;display:grid;place-items:center}
#gelRoot .gl-grip::before{content:"";position:absolute;left:0;right:0;top:-11px;height:44px;margin:0 auto;width:120px}
#gelRoot .gl-grip::after{content:"";width:86px;height:24px;margin-bottom:-4px;border:2px solid var(--edge);border-bottom:0;border-radius:12px 12px 0 0;background:linear-gradient(var(--edge),var(--edge)) center 7px/24px 2px no-repeat,linear-gradient(var(--edge),var(--edge)) center 12px/24px 2px no-repeat,var(--surface)}
#gelRoot .gl-grip::before,#gelRoot .gl-grip::after,#gelRoot .gl-pane{pointer-events:auto}
#gelRoot .gl-pane{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--bg);border:2px solid var(--edge);border-width:2px 0 0;border-radius:18px 18px 0 0;overflow:hidden}
#gelRoot .gl-title{flex:none;display:flex;align-items:center;gap:11px;min-height:58px;padding:6px 10px 6px 14px;background:var(--step-soft);border-bottom:2px solid var(--step);touch-action:none}
#gelRoot .gl-title>svg{color:var(--step-ink)}
#gelRoot .gl-title div{flex:1;min-width:0}
#gelRoot .gl-title b{font-size:16px;font-weight:700}
#gelRoot .gl-title small{font-size:13px;color:var(--muted);font-weight:600;margin-left:6px}
#gelRoot .gl-title p{font-size:14px;color:var(--muted);line-height:1.25}
#gelRoot .gl-body{flex:1;min-height:0;overflow:auto;padding:12px 14px 16px;overscroll-behavior:contain;display:flex;flex-direction:column;gap:12px}
#gelRoot .gl-body>*{flex:none}
#gelRoot .gl-foot{flex:none;display:flex;align-items:center;gap:6px;padding:8px 12px calc(8px + var(--bot));background:var(--surface);border-top:2px solid var(--line)}
#gelRoot .gl-foot .main{margin-left:auto;min-width:80px;padding:8px 12px}
#gelRoot .gl-pills{display:flex;flex:1;justify-content:center;min-width:0}
#gelRoot .gl-pills button{flex:0 1 44px;min-width:34px;height:44px;display:grid;place-items:center}
#gelRoot .gl-pills i{width:36px;height:36px;border-radius:50%;border:2px solid var(--line);display:grid;place-items:center;color:var(--muted);background:var(--surface)}
#gelRoot .gl-pills .done i{background:color-mix(in srgb,var(--p) 78%,#000);border-color:transparent;color:#fff}
#gelRoot .gl-pills .now i{border-color:var(--edge);box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--p);color:var(--ink);background:color-mix(in srgb,var(--p) 26%,var(--surface))}
#gelRoot .gl-pills .now.done i{background:color-mix(in srgb,var(--p) 78%,#000);color:#fff}
#gelRoot .gl-pills button:disabled{opacity:.4}
#gelRoot .gl-foot.two{flex-wrap:wrap}
#gelRoot .gl-foot.two .main{flex-basis:100%;min-height:48px}

/* rows and controls */
#gelRoot .gl-row{display:flex;align-items:center;gap:10px;min-height:44px}
#gelRoot .gl-row>.lab{font-size:15px;font-weight:600;display:flex;align-items:center;gap:7px}
#gelRoot .gl-row .sp{flex:1}
#gelRoot .gl-sl{display:grid;grid-template-columns:112px 1fr 62px;align-items:center;gap:8px;min-height:44px}
#gelRoot .gl-sl .lab{font-size:15px;font-weight:600;display:flex;align-items:center;gap:7px;min-height:44px;touch-action:manipulation}
#gelRoot .gl-sl.b{grid-template-columns:112px 1fr 52px 44px}
#gelRoot input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:44px;background:none;touch-action:pan-y;cursor:pointer}
#gelRoot input[type=range]::-webkit-slider-runnable-track{height:10px;border-radius:9px;border:2px solid var(--edge);background:linear-gradient(90deg,var(--step) var(--p,50%),var(--surface-2) var(--p,50%))}
#gelRoot input[type=range]::-moz-range-track{height:8px;border-radius:9px;border:2px solid var(--edge);background:linear-gradient(90deg,var(--step) var(--p,50%),var(--surface-2) var(--p,50%))}
#gelRoot input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:28px;margin-top:-11px;border-radius:8px;border:2px solid var(--edge);background:var(--surface)}
#gelRoot input[type=range]::-moz-range-thumb{width:16px;height:24px;border-radius:8px;border:2px solid var(--edge);background:var(--surface)}
#gelRoot input[type=range]:focus-visible{outline-offset:-6px;border-radius:12px}
#gelRoot .gl-val{width:100%;height:44px;border:0;background:none;text-align:right;font-weight:600;font-size:15px;font-variant-numeric:tabular-nums;padding:0 2px;user-select:text;-webkit-user-select:text}
#gelRoot .gl-val:focus,#gelRoot .gl-in:focus{outline:2px solid var(--step);outline-offset:-2px;border-radius:10px}
#gelRoot .gl-sw{width:52px;height:44px;display:grid;place-items:center;flex:none}
#gelRoot .gl-sw i{width:52px;height:30px;border-radius:99px;border:2px solid var(--edge);background:var(--surface-2);position:relative;transition:background .15s}
#gelRoot .gl-sw i::after{content:"";position:absolute;left:2px;top:2px;width:22px;height:22px;border-radius:50%;border:2px solid var(--edge);background:var(--surface);transition:left .15s}
#gelRoot .gl-sw[aria-checked="true"] i{background:var(--step)}
#gelRoot .gl-sw[aria-checked="true"] i::after{left:24px}
#gelRoot .gl-seg{display:flex;gap:6px}
#gelRoot .gl-seg button{min-width:48px;height:44px;padding:0 10px;border-radius:12px;border:2px solid var(--line);background:var(--surface);display:grid;place-items:center;font-weight:600;font-size:15px}
#gelRoot .gl-seg button[aria-pressed="true"],#gelRoot .gl-b[aria-pressed="true"]{border-color:var(--edge);background:var(--step-soft);color:var(--step-ink)}
#gelRoot .gl-b{width:44px;height:44px;border-radius:12px;border:2px solid var(--line);background:var(--surface);font-weight:700}
#gelRoot .gl-in{width:100%;height:46px;border:2px solid var(--edge);border-radius:12px;background:var(--surface);padding:0 12px;font-weight:600;user-select:text;-webkit-user-select:text}
#gelRoot .gl-in::placeholder{color:var(--muted);font-weight:500;opacity:1}
#gelRoot .gl-sel{position:relative;display:block}
#gelRoot .gl-sel select{-webkit-appearance:none;appearance:none;width:100%;height:46px;border:2px solid var(--edge);border-radius:12px;background:var(--surface);padding:0 34px 0 12px;font-weight:600;text-overflow:ellipsis}
#gelRoot .gl-sel svg{position:absolute;right:9px;top:13px;pointer-events:none}
#gelRoot .gl-hint{font-size:14px;color:var(--muted)}
#gelRoot .gl-note{display:flex;gap:9px;font-size:14px;padding:10px 12px;border-radius:12px;background:var(--step-soft)}
#gelRoot .gl-note.warn{background:color-mix(in srgb,var(--dead) 13%,var(--surface))}
#gelRoot .gl-note svg{margin-top:1px}

/* lanes */
#gelRoot .gl-wheel{position:relative;height:60px}
#gelRoot .gl-wheel .frame{position:absolute;left:50%;top:2px;width:60px;height:56px;margin-left:-30px;border:2px solid var(--edge);border-radius:14px;background:var(--surface)}
#gelRoot .gl-wheel .run{position:absolute;inset:0;overflow-x:auto;scroll-snap-type:x mandatory;display:flex;scrollbar-width:none;padding:0 calc(50% - 28px);-webkit-mask:linear-gradient(90deg,transparent,#000 36%,#000 64%,transparent);mask:linear-gradient(90deg,transparent,#000 36%,#000 64%,transparent)}
#gelRoot .gl-wheel .run::-webkit-scrollbar{display:none}
#gelRoot .gl-wheel button{flex:0 0 56px;height:60px;scroll-snap-align:center;font-size:18px;font-weight:600;color:var(--muted);font-variant-numeric:tabular-nums}
#gelRoot .gl-wheel button.on{font-size:24px;font-weight:700;color:var(--ink)}
#gelRoot .gl-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:5px}
#gelRoot .gl-chips span{min-width:26px;padding:2px 6px;text-align:center;border-radius:8px;background:var(--step-soft);font-size:13px;font-weight:600}
#gelRoot .gl-item{display:flex;align-items:center;border:2px solid var(--edge);border-radius:14px;background:var(--surface);padding-left:4px;min-height:50px}
#gelRoot .gl-item.on{background:var(--step-soft);border-color:var(--step)}
#gelRoot .gl-item input{flex:1;min-width:0;height:46px;border:0;background:none;padding:0 8px;font-weight:600;font-size:16px;user-select:text;-webkit-user-select:text;outline:none}
#gelRoot .gl-add{min-height:50px;border:2px dashed var(--muted);border-radius:14px;color:var(--muted);font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px}
#gelRoot .gl-list{display:flex;flex-direction:column;gap:8px}

/* ladder and highlight cards */
#gelRoot .gl-box{border:2px solid var(--edge);border-radius:var(--r);background:var(--surface);padding:4px 12px 10px;display:flex;flex-direction:column}
#gelRoot .gl-box.shut{padding-bottom:4px}
#gelRoot .gl-box.open{gap:8px}
#gelRoot .gl-box.open .gl-ch{margin-bottom:-6px}
#gelRoot .gl-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#gelRoot .gl-two label,#gelRoot .gl-two>div{min-width:0}
#gelRoot .gl-cap{display:block;font-size:13px;font-weight:600;color:var(--muted);margin-bottom:3px}
#gelRoot .gl-two .gl-btn{width:100%;min-height:46px;padding:4px 8px}
#gelRoot .gl-two .gl-btn span{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
#gelRoot .gl-band{display:flex;align-items:center;gap:8px;min-height:44px;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
#gelRoot .gl-band input{flex:1;min-width:0;height:44px;border:0;background:none;font-weight:600;padding:0;outline:none;user-select:text;-webkit-user-select:text}
#gelRoot .gl-band em{font-style:normal;color:var(--muted);font-size:14px}
#gelRoot .gl-band .dot{width:12px;height:12px;border-radius:50%;flex:none;border:2px solid var(--edge)}
#gelRoot .gl-tools{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}
#gelRoot .gl-tools button{height:48px;min-width:0;border-radius:12px;border:2px solid var(--edge);background:var(--surface);display:grid;place-items:center;font-weight:700;font-size:17px}
#gelRoot .gl-tools button[aria-pressed="true"]{background:var(--step);color:#fff}
#gelRoot .gl-ch{display:flex;align-items:center;min-height:44px}
#gelRoot .gl-ch input{flex:0 1 auto;min-width:40px;height:44px;border:0;background:none;padding:0;font-weight:700;font-size:16px;outline:none;user-select:text;-webkit-user-select:text;field-sizing:content;max-width:60%}
#gelRoot .gl-ch input:read-only{pointer-events:none}
#gelRoot .gl-ch .tog{flex:1;height:44px;display:flex;align-items:center;justify-content:flex-end;padding-right:4px}
#gelRoot .gl-swatch{width:44px;height:44px;border-radius:12px;border:2px solid var(--edge);padding:4px;background:var(--surface)}
#gelRoot .gl-swatch i{display:block;width:100%;height:100%;border-radius:7px;box-shadow:inset 0 0 0 1px rgba(128,128,128,.5)}
#gelRoot .gl-pal{display:grid;grid-template-columns:repeat(5,44px);gap:8px}
#gelRoot .gl-pal .cust{position:relative;grid-column:1/-1;height:44px;border:2px solid var(--edge);border-radius:12px;display:grid;place-items:center;font-weight:600;font-size:15px}
#gelRoot .gl-pal .cust input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
#gelRoot .gl-meas{display:flex;align-items:center;gap:10px;border:2px solid var(--edge);border-radius:var(--r);background:var(--surface);padding:10px 12px}
#gelRoot .gl-meas b{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
#gelRoot .gl-meas div{flex:1;min-width:0}
#gelRoot .gl-tag{display:inline-block;margin-left:8px;padding:1px 8px;border-radius:99px;background:var(--dead);color:var(--surface);font-size:13px;font-weight:600;vertical-align:4px}

/* layer: menus, dialogs, sheets */
#gelRoot .gl-layer{position:absolute;inset:0 0 var(--kb) 0;z-index:20;background:rgba(0,0,0,.42);animation:gl-fade .14s}
#gelRoot .gl-layer.clear{background:none}
#gelRoot .gl-menu{position:absolute;min-width:216px;max-width:calc(100% - 20px);max-height:calc(100% - 20px);overflow:auto;background:var(--surface);border:2px solid var(--edge);border-radius:var(--r);padding:5px;box-shadow:0 8px 28px rgba(0,0,0,.25)}
#gelRoot .gl-menu.pad{padding:10px 14px}
#gelRoot .gl-menu>button{width:100%;min-height:46px;display:flex;align-items:center;gap:11px;padding:0 12px;border-radius:10px;font-weight:600;text-align:left}
#gelRoot .gl-menu>button:active{background:var(--surface-2)}
#gelRoot .gl-menu>small{display:block;padding:8px 12px 2px;color:var(--muted);font-weight:600;font-size:13px}
#gelRoot .gl-menu hr{border:0;border-top:2px solid var(--line);margin:4px 8px}
#gelRoot .gl-dlg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(360px,calc(100% - 32px));max-height:calc(100% - 24px);overflow:auto;background:var(--surface);border:2px solid var(--edge);border-radius:20px;padding:18px}
#gelRoot .gl-dlg h2{font-size:19px;font-weight:700}
#gelRoot .gl-dlg p{margin-top:6px;color:var(--muted)}
#gelRoot .gl-dlg .gl-in{margin-top:12px}
#gelRoot .gl-dlg .end{display:flex;gap:10px;margin-top:18px}
#gelRoot .gl-dlg .end>*{flex:1}
#gelRoot .gl-up{position:absolute;left:0;right:0;bottom:0;margin:0 auto;max-width:560px;max-height:min(88%,720px);display:flex;flex-direction:column;background:var(--bg);border:2px solid var(--edge);border-bottom:0;border-radius:20px 20px 0 0;animation:gl-up .2s ease-out}
#gelRoot .gl-up header{display:flex;align-items:center;gap:8px;padding:10px 10px 8px 16px}
#gelRoot .gl-up header h2{flex:1;font-size:18px;font-weight:700}
#gelRoot .gl-up .find{padding:0 16px 10px}
#gelRoot .gl-up .scroll{overflow:auto;padding:0 16px calc(18px + var(--bot));overscroll-behavior:contain;display:flex;flex-direction:column;gap:8px}
#gelRoot .gl-up .scroll>small{font-weight:700;color:var(--muted);font-size:14px;margin-top:6px}
#gelRoot .gl-pick{display:flex;align-items:stretch;border:2px solid var(--edge);border-radius:14px;background:var(--surface);flex:none}
#gelRoot .gl-pick>button:first-child{flex:1;min-width:0;text-align:left;padding:9px 13px;min-height:50px}
#gelRoot .gl-pick b{display:block;font-weight:600}
#gelRoot .gl-pick span{display:block;font-size:14px;color:var(--muted)}
#gelRoot .gl-pick .note{margin-top:4px;font-size:13px}
#gelRoot .gl-pick .gl-ib{align-self:center}
#gelRoot .gl-help{display:flex;flex-direction:column;gap:10px}
#gelRoot .gl-help b{display:block}
#gelRoot .gl-help span{color:var(--muted);font-size:15px}
#gelRoot .gl-toast{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--top) + 66px);max-width:calc(100% - 32px);width:max-content;background:var(--ink);color:var(--bg);font-weight:600;font-size:15px;padding:10px 16px;border-radius:14px;z-index:40;pointer-events:none;animation:gl-fade .15s}
@keyframes gl-fade{from{opacity:0}}
@keyframes gl-up{from{transform:translateY(40px);opacity:0}}

/* wide: the sheet becomes a side panel */
#gelRoot.gl-wide .gl-sheet{left:auto;top:0;width:398px}
#gelRoot.gl-wide .gl-grip{display:none}
#gelRoot.gl-wide .gl-pane{border-width:0 0 0 2px;border-radius:0}
#gelRoot.gl-wide .gl-title{touch-action:auto}
#gelRoot.gl-wide .gl-up{bottom:auto;top:50%;transform:translateY(-50%);animation:gl-fade .15s;border-bottom:2px solid var(--edge);border-radius:20px}

#gelRoot.gl-side .gl-toast{left:calc((100% - 398px) / 2);max-width:calc(100% - 430px)}

/* narrow phones: keep the step buttons at 44 px */
#gelRoot.gl-narrow .gl-foot{padding-left:8px;padding-right:8px;gap:4px}
#gelRoot.gl-narrow .gl-foot .main{min-width:0;padding:8px 9px}
#gelRoot.gl-narrow .gl-foot:not(.two) .main svg{display:none}
#gelRoot.gl-narrow .gl-tools{gap:3px}
#gelRoot.gl-narrow .gl-body{padding-left:10px;padding-right:10px}

/* short: split screen */
#gelRoot.gl-short .gl-head{padding-top:calc(var(--top) + 3px);padding-bottom:3px}
#gelRoot.gl-short .gl-title{min-height:46px;padding-top:0;padding-bottom:0}
#gelRoot.gl-short .gl-title p{display:none}
#gelRoot.gl-short .gl-foot{padding-top:4px;padding-bottom:calc(4px + var(--bot))}
#gelRoot.gl-short .gl-body{padding-top:6px;gap:6px}
@media (prefers-reduced-motion:reduce){
#gelRoot *,#gelRoot *::before,#gelRoot *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
}
/* folders, trash and selecting */
#gelRoot .gl-bin{position:relative}
#gelRoot .gl-bin i{position:absolute;right:-7px;top:-8px;min-width:24px;height:24px;padding:0 5px;border-radius:99px;background:var(--dead);color:var(--surface);border:2px solid var(--bg);font:700 13px/20px Figtree,system-ui,sans-serif;text-align:center}
#gelRoot .gl-in-folder{display:flex;align-items:center;gap:8px;margin-top:10px;min-height:44px}
#gelRoot .gl-in-folder b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
#gelRoot .gl-card .tick{position:absolute;right:8px;top:8px;width:30px;height:30px;border-radius:50%;border:2px solid var(--edge);background:var(--surface);display:grid;place-items:center;color:transparent}
#gelRoot .gl-card .open[aria-pressed="true"] .tick{background:var(--accent);color:var(--accent-ink)}
#gelRoot .gl-card:has(.open[aria-pressed="true"]){box-shadow:0 0 0 3px var(--accent)}
#gelRoot .gl-pickbar{flex:none;display:grid;grid-template-columns:1.2fr 1fr 1fr 1fr;gap:4px;padding:6px 10px calc(6px + var(--bot));background:var(--surface);border-top:2px solid var(--edge)}
#gelRoot .gl-pickbar button{min-height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:13px;font-weight:600;border-radius:12px}
#gelRoot .gl-pickbar button:disabled{opacity:.4}
#gelRoot .gl-pick>button[aria-pressed]{display:flex;align-items:center;gap:11px}
#gelRoot .gl-pick>button[aria-pressed] b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#gelRoot .gl-pick>button[aria-pressed="true"]{background:var(--accent-soft);border-radius:12px}
#gelRoot .gl-pick>.pic{width:54px;height:54px;object-fit:cover;border-radius:12px 0 0 12px;background:var(--surface-2);flex:none}
#gelRoot .gl-pick>.txt{flex:1;min-width:0;padding:6px 4px 6px 12px}
#gelRoot .gl-pick>.txt b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* ===== BenchSide look: the same header, buttons, cards, menus, sheets and dialogs as the app's other tools ===== */
#gelRoot{--line:#C4CDC9;--edge2:#B9BDBB;--dead:#C8323C;--hue:var(--g6);--ease:cubic-bezier(.2,1,.3,1);--tint:color-mix(in srgb,var(--hue) 15%,#FFFFFF);--deep:color-mix(in srgb,var(--hue) 60%,var(--ink));--on:color-mix(in srgb,var(--step) 24%,var(--surface));--scrim:rgba(22,32,28,.28);--tb:100px}
:root[data-theme="dark"] #gelRoot,#gelRoot[data-theme="dark"],#gelRoot.gl-dark{--line:#3A3F3D;--edge2:#4A4F4D;--dead:#EF7B7B;--edge:#DADDDB;--tint:color-mix(in srgb,var(--hue) 26%,#101010);--deep:color-mix(in srgb,var(--hue) 45%,#FFFFFF);--on:color-mix(in srgb,var(--step) 34%,#141414);--scrim:rgba(0,0,0,.55)}
#gelRoot{font-weight:500}
#gelRoot button{transition:transform 220ms cubic-bezier(.3,1.6,.5,1),background-color 160ms ease,color 160ms ease}
#gelRoot button:not(:disabled):active{transform:scale(.96);transition:transform 80ms ease-out}
#gelRoot .gl-foot button:active,#gelRoot .gl-pad .keys button:active{transform:scale(.94)}

/* header */
#gelRoot .gl-head{flex:none;box-sizing:border-box;min-height:calc(76px + var(--top));padding:var(--top) 10px 0;gap:6px;background:var(--tint);border-bottom:2px solid var(--hue);border-radius:0 0 24px 24px}
#gelRoot .gl-head h1{font-size:20px;gap:8px;animation:gl-rise 260ms var(--ease) backwards}
#gelRoot .gl-head h1.item{font-size:18px}
#gelRoot .gl-head .name{display:flex;align-items:center;justify-content:center;gap:6px;min-height:44px;max-width:100%;font-weight:700}
#gelRoot .gl-head .name span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal;overflow-wrap:anywhere;line-height:1.2}
#gelRoot .gl-head .name svg{color:var(--deep)}
#gelRoot .gl-ib,#gelRoot .gl-ib.soft{border-radius:14px}
#gelRoot .gl-head .gl-ib,#gelRoot .gl-new .gl-ib,#gelRoot .gl-up header .gl-ib{border:2px solid var(--edge2);background:var(--surface)}

/* buttons and fields */
#gelRoot .gl-btn{min-height:50px;border-radius:16px;font-size:16px;font-weight:600}
#gelRoot .gl-btn.main{font-weight:700}
#gelRoot .gl-btn.danger{color:#FFFFFF;background:#C8323C;font-weight:700}
#gelRoot .gl-btn.text{min-height:44px;color:var(--accent);font-weight:600}
#gelRoot .gl-in,#gelRoot .gl-sel select{height:48px;border-color:var(--line);border-radius:14px;font-weight:600}
#gelRoot .gl-sel svg{top:14px}
#gelRoot .gl-in:focus{outline:none;border-color:var(--edge);background:color-mix(in srgb,var(--accent) 7%,var(--surface));border-radius:14px}
#gelRoot .gl-seg button{border-radius:14px;height:46px;border-color:var(--line);background:var(--surface);font-weight:600}
#gelRoot .gl-seg button[aria-pressed="true"],#gelRoot .gl-b[aria-pressed="true"]{border-color:var(--edge);background:var(--on);color:var(--ink);box-shadow:none}
#gelRoot .gl-b{border-radius:14px;height:46px}
#gelRoot .gl-sw i{background:var(--surface-2)}
#gelRoot .gl-sw i::after{top:3px;left:4px;width:20px;height:20px}
#gelRoot .gl-sw[aria-checked="true"] i::after{left:24px}
#gelRoot .gl-add{min-height:54px;border-radius:18px;background:var(--surface);color:var(--ink);font-weight:600;border-color:var(--muted)}
#gelRoot .gl-note{border-radius:14px;background:color-mix(in srgb,var(--step) 13%,var(--surface));line-height:1.4}
#gelRoot .gl-note.warn{background:color-mix(in srgb,#C98A2E 15%,var(--surface));border:2px solid #C98A2E}
#gelRoot .gl-swatch{border-radius:14px}
#gelRoot .gl-swatch i{border-radius:9px}

/* list page */
#gelRoot .gl-home{padding:14px 16px calc(120px + var(--bot));scrollbar-width:none}
#gelRoot .gl-home::-webkit-scrollbar{display:none}
#gelRoot .gl-col{display:flex;flex-direction:column;gap:12px;animation:gl-rise 280ms var(--ease) backwards}
#gelRoot .gl-new .main{min-height:52px;font-size:17px}
#gelRoot .gl-new .gl-ib{width:52px;height:52px;border-radius:16px}
#gelRoot .gl-bin i{background:#C8323C;color:#fff}
#gelRoot .gl-picked{display:flex;flex-direction:column;gap:6px}
#gelRoot .gl-picked>span{font-size:15px;font-weight:600;color:var(--muted)}
#gelRoot .gl-picked>div{display:grid;grid-template-columns:1fr 1.15fr 1fr 1fr;gap:6px}
#gelRoot .gl-picked .gl-btn{min-height:52px;padding:4px;font-size:15px}
#gelRoot .gl-crumb{display:flex;align-items:center;gap:6px;font-weight:600}
#gelRoot .gl-crumb button{min-height:44px;display:flex;align-items:center;gap:6px;padding:0 6px;color:var(--deep);font-weight:600}
#gelRoot .gl-crumb i{font-style:normal;color:var(--muted)}
#gelRoot .gl-folders{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:10px}
#gelRoot .gl-folders button{display:flex;flex-direction:column;align-items:center;gap:4px}
#gelRoot .gl-folders b{font-size:15px;font-weight:600;line-height:1.2;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
#gelRoot .gl-folders span{font-size:13px;color:var(--muted);margin-top:-3px}
#gelRoot .gl-grid,#gelRoot .gl-grid.list{margin:0;gap:12px}
#gelRoot .gl-grid:not(.list){grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}
#gelRoot .gl-grid .gl-card{position:relative;display:block;background:var(--surface);border:2px solid var(--edge);border-radius:20px;padding:0;overflow:hidden;animation:gl-rise 300ms var(--ease) backwards}
#gelRoot .gl-grid .gl-card>.open{display:block;width:100%;border-radius:0}
#gelRoot .gl-grid .gl-card .pic{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;background:var(--surface-2);border:0;border-bottom:2px solid var(--edge);border-radius:0}
#gelRoot .gl-grid .gl-card .t{display:block;padding:9px 10px 12px;min-height:0;text-align:center}
#gelRoot .gl-grid .gl-card b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;white-space:normal;overflow-wrap:anywhere;font-size:16px;font-weight:700;line-height:1.2}
#gelRoot .gl-grid .gl-card small{display:block;font-size:13.5px;color:var(--muted);line-height:1.3;margin-top:2px}
#gelRoot .gl-grid .gl-card>.gl-ib{position:absolute;top:4px;right:4px;bottom:auto;background:none;border:0}
#gelRoot .gl-grid .gl-card>.gl-ib svg{width:32px;height:32px;padding:6px;border:0;border-radius:11px;background:var(--surface);box-shadow:0 1px 4px rgba(0,0,0,.25)}
#gelRoot .gl-grid.list .gl-card>.open{display:flex;align-items:center}
#gelRoot .gl-grid.list .gl-card .pic{width:78px;height:66px;flex:none;aspect-ratio:auto;border-bottom:0;border-right:2px solid var(--edge)}
#gelRoot .gl-grid.list .gl-card .t{flex:1;min-width:0;text-align:left;padding:8px 48px 8px 12px}
#gelRoot .gl-grid.list .gl-card>.gl-ib{top:9px}
#gelRoot .gl-grid.list .gl-card>.gl-ib svg{box-shadow:none;background:none}
#gelRoot .gl-grid .gl-card .tick,#gelRoot .gl-grid.list .gl-card .tick{position:absolute!important;left:8px;top:8px;right:auto;margin:0;width:28px;height:28px;border-radius:9px;border:2px solid var(--edge);background:var(--surface);display:grid;place-items:center;color:transparent}
#gelRoot .gl-grid .gl-card .open[aria-pressed="true"] .tick{background:var(--hue);color:#fff}
#gelRoot .gl-grid .gl-card:has(.open[aria-pressed="true"]){background:var(--tint);border-color:var(--hue);box-shadow:none}
#gelRoot .gl-grid .gl-card .open[aria-pressed="true"] .pic{outline:none}
#gelRoot .gl-empty{padding:30px 8px 0;display:flex;flex-direction:column;align-items:center;gap:12px;animation:gl-rise 320ms ease backwards}
#gelRoot .gl-empty svg{margin:0}
#gelRoot .gl-empty h2{font-size:20px}
#gelRoot .gl-empty p{margin:0;max-width:290px;line-height:1.4}
#gelRoot .gl-eg{min-height:58px;margin-top:10px;border-radius:18px;border-color:var(--hue);font-size:17px;font-weight:600}
#gelRoot .gl-eg i{top:-12px;height:22px;padding:0 9px;border-radius:11px;border:1.5px solid var(--hue);background:var(--tint);color:var(--deep);font-size:12px;font-weight:700;display:grid;place-items:center}

/* menus, sheets, dialogs, toast */
#gelRoot .gl-layer{background:var(--scrim)}
#gelRoot .gl-layer.clear{background:color-mix(in srgb,var(--scrim) 78%,transparent)}
#gelRoot .gl-menu{border-radius:18px;padding:6px;box-shadow:0 14px 34px rgba(22,32,28,.22);animation:gl-pop 170ms cubic-bezier(.2,1.2,.4,1) backwards;transform-origin:top right}
#gelRoot .gl-menu>button{min-height:50px;font-size:16px;gap:12px;border-radius:12px}
#gelRoot .gl-dlg{border-radius:24px;padding:20px;animation:gl-dlg 200ms cubic-bezier(.2,1.3,.4,1) backwards}
#gelRoot .gl-dlg h2{font-size:20px}
#gelRoot .gl-dlg p{margin-top:8px;line-height:1.45}
#gelRoot .gl-dlg .end>*{min-height:52px}
#gelRoot .gl-up{border:0;border-radius:26px 26px 0 0;background:var(--surface);box-shadow:0 -12px 36px rgba(22,32,28,.22);animation:gl-sheet 320ms var(--ease) backwards;max-height:min(86%,720px)}
#gelRoot .gl-up::before{content:"";width:44px;height:5px;border-radius:3px;background:var(--line);margin:10px auto 0;flex:none}
#gelRoot .gl-up header{padding:10px 18px 12px}
#gelRoot .gl-up header h2{font-size:20px}
#gelRoot .gl-up .find{padding:0 18px 12px}
#gelRoot .gl-up .scroll{padding:0 18px calc(26px + var(--bot));gap:12px;scrollbar-width:none}
#gelRoot .gl-up .scroll>*{flex:none}
#gelRoot.gl-wide .gl-up{border:2px solid var(--edge);border-radius:26px}
#gelRoot .gl-pick{border-radius:16px;align-items:center}
#gelRoot .gl-pick>button:first-child{min-height:56px}
#gelRoot .gl-pick>button[aria-pressed="true"]{background:var(--tint)}
#gelRoot .gl-pick .kill{border:2px solid var(--edge);background:#C8323C;color:#fff;margin-right:6px}
#gelRoot .gl-pick .back{border:2px solid var(--edge);background:var(--surface);margin-right:6px}
#gelRoot .gl-dot{width:26px;height:20px;border-radius:5px;border:2px solid var(--edge);flex:none}
#gelRoot .gl-cols{display:flex;gap:10px;flex-wrap:wrap}
#gelRoot .gl-cols button{width:48px;height:48px;border-radius:14px;border:2px solid var(--line)}
#gelRoot .gl-cols button[aria-pressed="true"]{border:3px solid var(--edge)}
#gelRoot .gl-lead{background:var(--tint);border:2px solid var(--hue);border-radius:18px;padding:14px;line-height:1.45}
#gelRoot .gl-qa{border:2px solid var(--edge);border-radius:16px;overflow:hidden}
#gelRoot .gl-qa button{width:100%;min-height:54px;display:flex;align-items:center;gap:10px;padding:8px 14px;text-align:left;font-weight:600;background:var(--surface)}
#gelRoot .gl-qa button span{flex:1}
#gelRoot .gl-qa button svg{transition:transform 200ms}
#gelRoot .gl-qa button[aria-expanded="true"] svg{transform:rotate(180deg)}
#gelRoot .gl-qa p{padding:0 14px 14px;font-size:15px;line-height:1.5;color:var(--muted)}
#gelRoot .gl-toast{top:auto;bottom:var(--tb);border-radius:14px;padding:12px 16px;font-size:16px;font-weight:500;line-height:1.3;text-align:center;background:#16201C;color:#fff;animation:gl-toast 260ms cubic-bezier(.2,1.2,.4,1) backwards}
#gelRoot.gl-dark .gl-toast{background:#EDEDED;color:#111}
#gelRoot.gl-side .gl-toast{bottom:24px}

/* editor: the panel is a BenchSide sheet */
#gelRoot .gl-grip{height:0;z-index:2}
#gelRoot .gl-grip::before{top:-12px;height:36px;width:160px}
#gelRoot .gl-grip::after{position:absolute;top:8px;left:50%;width:44px;height:5px;margin-left:-22px;border:0;border-radius:3px;background:color-mix(in srgb,var(--step) 38%,var(--line))}
#gelRoot .gl-pane{border:0;border-radius:26px 26px 0 0;background:var(--surface);box-shadow:0 -10px 30px rgba(22,32,28,.18)}
#gelRoot .gl-title{min-height:66px;padding:18px 14px 8px 18px;background:color-mix(in srgb,var(--step) 14%,var(--surface));border-bottom:2px solid var(--step)}
#gelRoot .gl-title b{font-size:17px}
#gelRoot .gl-title .gl-ib{border-color:var(--edge2)}
#gelRoot .gl-body{background:var(--surface);padding:14px 16px 18px;gap:12px;scrollbar-width:none}
#gelRoot .gl-float .gl-ib{border-color:var(--edge2);box-shadow:0 2px 8px rgba(22,32,28,.14)}
#gelRoot.gl-wide .gl-pane{border-left:2px solid var(--line);border-radius:0;box-shadow:none}
#gelRoot.gl-wide .gl-title{padding-top:10px}
#gelRoot.gl-short .gl-title{min-height:50px;padding-top:14px;padding-bottom:2px}
#gelRoot.gl-short .gl-head{min-height:calc(56px + var(--top))}
@keyframes gl-rise{from{opacity:0;transform:translateY(12px)}}
@keyframes gl-pop{from{opacity:0;transform:scale(.85)}}
@keyframes gl-dlg{from{opacity:0;transform:translate(-50%,-50%) scale(.9)}}
@keyframes gl-sheet{0%{transform:translateY(100%)}72%{transform:translateY(-8px)}100%{transform:none}}
@keyframes gl-toast{from{opacity:0;transform:translate(-50%,16px)}}
@media (prefers-reduced-motion:reduce){
#gelRoot *,#gelRoot *::before,#gelRoot *::after{animation:none!important;transition:none!important}
}
/* gel labeller only */
#gelRoot .gl-item{border-radius:16px;min-height:52px}
#gelRoot .gl-box,#gelRoot .gl-meas{border-radius:20px}
#gelRoot .gl-tools button{border-radius:14px;border-color:var(--line)}
#gelRoot .gl-tools button[aria-pressed="true"]{background:var(--on);color:var(--ink);border-color:var(--edge)}
#gelRoot .gl-two .gl-btn{min-height:48px;border-radius:14px;border-color:var(--line);font-size:15px}
#gelRoot .gl-wheel .frame{border-radius:16px}
#gelRoot .gl-foot{border-top-color:var(--line)}
#gelRoot .gl-foot .gl-ib{border-color:var(--edge2)}
#gelRoot .gl-foot .main{min-height:46px}
#gelRoot .gl-cats{display:grid;grid-template-columns:repeat(4,auto);gap:6px;margin-top:10px}
#gelRoot .gl-cats button{min-height:46px;padding:0 6px;white-space:nowrap;border:2px solid var(--line);border-radius:14px;font-weight:600;font-size:15px;background:var(--surface)}
#gelRoot .gl-cats button[aria-pressed="true"]{border-color:var(--edge);background:var(--on)}
#gelRoot .gl-lad{flex:none;width:100%;min-height:92px;border:2px solid var(--edge);border-radius:20px;background:var(--surface);padding:10px 12px;display:flex;align-items:center;gap:12px;text-align:left}
#gelRoot .gl-lad.on{background:var(--on)}
#gelRoot .gl-lad>i{flex:0 0 40px;height:72px;border-radius:10px;border:1.5px solid #16201C;background:#ECF0EF;position:relative;overflow:hidden}
#gelRoot .gl-lad>i u{position:absolute;left:5px;right:5px;border-radius:2px;transform:translateY(-50%)}
#gelRoot .gl-lad>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
#gelRoot .gl-lad b{font-size:16.5px;font-weight:700;line-height:1.2;overflow-wrap:anywhere}
#gelRoot .gl-lad small{font-size:13.5px;color:var(--muted);line-height:1.3}
#gelRoot .gl-lad em{font-style:normal;display:flex;flex-wrap:wrap;gap:6px;margin-top:3px;align-items:center;font-size:12.5px;font-weight:600;color:var(--muted)}
#gelRoot .gl-lad em strong{font-weight:700;color:var(--ink);border:1.5px solid var(--edge);border-radius:8px;background:var(--on);padding:2px 8px}
#gelRoot .gl-lad em q{quotes:none;font-weight:700;color:#8A4E0E}
#gelRoot.gl-dark .gl-lad em q{color:#E2A048}
#gelRoot .gl-sl{grid-template-columns:116px 1fr 58px}
#gelRoot .gl-namehead{display:flex;align-items:center;gap:10px;min-height:46px;width:100%;text-align:left}
#gelRoot .gl-namehead b{font-weight:700;font-size:16px}
#gelRoot .gl-namehead span{flex:1;text-align:right;font-size:14px;color:var(--muted)}
#gelRoot .gl-box.open .gl-sl.b{grid-template-columns:96px 1fr 40px 46px}
#gelRoot .gl-box.open .gl-sl{grid-template-columns:96px 1fr 48px}
`;

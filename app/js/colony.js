/* Colony counting, without the page: finds the dish in a plate photo, then the spots on it.
 * px is RGBA (canvas image data). Used by the Colony counter; tested in tests/js/colony.test.mjs. */
(function (root) {
  "use strict";
  // least-squares circle through points [[x, y], ...]
  function fitCircle(p) {
    let sx = 0, sy = 0; const n = p.length; p.forEach(q => { sx += q[0]; sy += q[1]; }); const mx = sx / n, my = sy / n;
    let uu = 0, vv = 0, uv = 0, uuu = 0, vvv = 0, uvv = 0, vuu = 0;
    p.forEach(q => { const u = q[0] - mx, v = q[1] - my; uu += u * u; vv += v * v; uv += u * v; uuu += u * u * u; vvv += v * v * v; uvv += u * v * v; vuu += v * u * u; });
    const d = 2 * (uu * vv - uv * uv); if (Math.abs(d) < 1e-6) return null;
    const a = ((uuu + uvv) * vv - (vvv + vuu) * uv) / d, b = ((vvv + vuu) * uu - (uuu + uvv) * uv) / d;
    return { cx: a + mx, cy: b + my, r: Math.sqrt(a * a + b * b + (uu + vv) / n) };
  }
  const median = a => { const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };

  /** The agar: grown outwards from the middle of the photo over pixels of the agar's colour, then a circle through its edge.
   *  Returns {cx, cy, r} in pixels, or null when the edge is not a clear circle (the caller then uses the middle of the photo). */
  function findDish(px, W, H) {
    const f = Math.max(1, Math.max(W, H) / 260), w = Math.floor(W / f), h = Math.floor(H / f), c = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)], k = Math.max(1, Math.floor(f));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // small copy, averaged
      const X = Math.floor(x * f), Y = Math.floor(y * f); let n = 0, s0 = 0, s1 = 0, s2 = 0;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const q = (Math.min(H - 1, Y + j) * W + Math.min(W - 1, X + i)) * 4; s0 += px[q]; s1 += px[q + 1]; s2 += px[q + 2]; n++; }
      const o = y * w + x; c[0][o] = s0 / n; c[1][o] = s1 / n; c[2][o] = s2 / n;
    }
    const mid = [[], [], []], q = Math.min(w, h) * .16;
    for (let y = Math.floor(h / 2 - q); y < h / 2 + q; y++) for (let x = Math.floor(w / 2 - q); x < w / 2 + q; x++) for (let i = 0; i < 3; i++) mid[i].push(c[i][y * w + x]);
    const agar = mid.map(median), dist = o => Math.hypot(c[0][o] - agar[0], c[1][o] - agar[1], c[2][o] - agar[2]);
    const spread = median(Array.from({ length: mid[0].length }, (_, i) => Math.hypot(mid[0][i] - agar[0], mid[1][i] - agar[1], mid[2][i] - agar[2])));
    const near = Math.max(26, Math.min(60, spread * 5)), step = Math.max(9, spread * 2.5), seen = new Uint8Array(w * h), st = [];
    for (let y = Math.floor(h / 2 - q); y < h / 2 + q; y++) for (let x = Math.floor(w / 2 - q); x < w / 2 + q; x++) { const o = y * w + x; if (dist(o) < near) { seen[o] = 1; st.push(o); } }
    while (st.length) { // light can fall off slowly across the plate, so a neighbour may also be a little different
      const o = st.pop(), x = o % w, y = (o - x) / w;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= w || b >= h) continue; const n = b * w + a; if (seen[n]) continue;
        const g = Math.hypot(c[0][n] - c[0][o], c[1][n] - c[1][o], c[2][n] - c[2][o]); if (dist(n) < near || (g < step * .5 && dist(n) < near * 1.8)) { seen[n] = 1; st.push(n); } }
    }
    let sx = 0, sy = 0, n = 0; for (let o = 0; o < seen.length; o++) if (seen[o]) { sx += o % w; sy += Math.floor(o / w); n++; }
    if (n < w * h * .08) return null;
    let cx = sx / n, cy = sy / n, fit = null, cut = 0;
    for (let round = 0; round < 3; round++) {
      let pts = []; cut = 0;
      for (let a = 0; a < 120; a++) { const t = a / 120 * 2 * Math.PI, dx = Math.cos(t), dy = Math.sin(t); let last = 0, r = 0, edge = false;
        for (; ; r += .5) { const x = Math.round(cx + dx * r), y = Math.round(cy + dy * r); if (x < 0 || y < 0 || x >= w || y >= h) { edge = true; break; } if (seen[y * w + x]) last = r; else if (r - last > Math.min(w, h) * .07) break; }
        if (edge && r - last < 2) cut++; else pts.push([cx + dx * last, cy + dy * last]); }
      if (pts.length < 45) return null; // the plate runs past the photo on most sides
      fit = fitCircle(pts); if (!fit) return null;
      for (let trim = 0; trim < 3; trim++) { const e = pts.map(p => Math.abs(Math.hypot(p[0] - fit.cx, p[1] - fit.cy) - fit.r)), lim = Math.max(1.2, median(e) * 2.5), keep = pts.filter((p, i) => e[i] <= lim); if (keep.length < 40) break; pts = keep; fit = fitCircle(pts) || fit; }
      const off = pts.map(p => Math.abs(Math.hypot(p[0] - fit.cx, p[1] - fit.cy) - fit.r)); fit.err = median(off) / fit.r; fit.n = pts.length; cx = fit.cx; cy = fit.cy;
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) return null;
    }
    const small = Math.min(w, h);
    if (fit.err > .025 || fit.n < 60 || fit.r < small * .18 || fit.r > small * .62) return null;
    return { cx: (fit.cx + .5) * f, cy: (fit.cy + .5) * f, r: fit.r * f };
  }

  /** Spots inside a circle. o = {cx, cy, r, pol: "auto"|"light"|"dark", sens: 1-10, minA}. Returns [{x, y, a, n}] */
  function count(px, W, H, o) {
    const gray = new Float32Array(W * H);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) gray[i] = 0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2];
    const I = new Float64Array((W + 1) * (H + 1)), M = new Float64Array((W + 1) * (H + 1)), rr2 = o.r * o.r, inR = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) { let row = 0, m = 0; for (let x = 0; x < W; x++) { const i = y * W + x; if ((x - o.cx) ** 2 + (y - o.cy) ** 2 <= rr2) { inR[i] = 1; row += gray[i]; m++; } const k = (y + 1) * (W + 1) + x + 1; I[k] = I[k - W - 1] + row; M[k] = M[k - W - 1] + m; } }
    const R = Math.max(8, Math.round(o.r * 0.087)), diff = new Float32Array(W * H); let sum = 0, sum2 = 0, cnt = 0;
    // each pixel against the average of the agar around it; the rim and the bench outside the circle never count
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!inR[i]) continue;
      const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(H, y + R + 1), box = A => A[y1 * (W + 1) + x1] - A[y0 * (W + 1) + x1] - A[y1 * (W + 1) + x0] + A[y0 * (W + 1) + x0];
      const d = gray[i] - box(I) / box(M); diff[i] = d; sum += d; sum2 += d * d; cnt++;
    }
    if (!cnt) return [];
    const m = sum / cnt, sd = Math.sqrt(Math.max(1e-6, sum2 / cnt - m * m));
    let pol = o.pol === "light" ? 1 : o.pol === "dark" ? -1 : 0;
    if (!pol) { let s3 = 0; for (let i = 0; i < diff.length; i++) if (inR[i]) s3 += ((diff[i] - m) / sd) ** 3; pol = s3 >= 0 ? 1 : -1; }
    const thr = (4 - (o.sens - 1) * (2.5 / 9)) * sd, mask = new Uint8Array(W * H);
    for (let i = 0; i < mask.length; i++) if (inR[i] && pol * (diff[i] - m) > thr) mask[i] = 1;
    const comps = [], stack = new Int32Array(W * H), maxA = 0.02 * Math.PI * rr2;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] !== 1) continue;
      let sp = 0, a = 0, sx = 0, sy = 0; stack[sp++] = i; mask[i] = 2;
      while (sp) {
        const p = stack[--sp], x = p % W, y = (p - x) / W; a++; sx += x; sy += y;
        if (x > 0 && mask[p - 1] === 1) { mask[p - 1] = 2; stack[sp++] = p - 1; }
        if (x < W - 1 && mask[p + 1] === 1) { mask[p + 1] = 2; stack[sp++] = p + 1; }
        if (y > 0 && mask[p - W] === 1) { mask[p - W] = 2; stack[sp++] = p - W; }
        if (y < H - 1 && mask[p + W] === 1) { mask[p + W] = 2; stack[sp++] = p + W; }
      }
      if (a >= o.minA && a <= maxA) comps.push({ x: sx / a, y: sy / a, a });
      if (comps.length > 5000) break;
    }
    const areas = comps.map(c => c.a).sort((p, q) => p - q), med = areas.length ? areas[Math.floor(areas.length / 2)] : 1;
    comps.forEach(c => { c.n = c.a > 2.2 * med && areas.length >= 5 ? Math.round(c.a / med) : 1; });
    return comps;
  }
  root.BSColony = { findDish, count, fitCircle };
})(typeof window !== "undefined" ? window : globalThis);

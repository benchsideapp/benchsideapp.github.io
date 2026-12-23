/* BenchSide core: pure functions with no DOM access, shared by the app UI, the assistant's tools and the tests.
 * Exposes window.BenchCore (or globalThis.BenchCore under Node). */
(function (root) {
  "use strict";

  /* ---------------- scientific expression evaluator ----------------
   * Safe recursive-descent parser (no eval). Supports + - * / ^, unary minus, postfix % and !,
   * implicit multiplication (2pi, 3(4+1), (1+2)(3+4)), functions and lab constants. */
  const CONSTANTS = {
    pi: Math.PI, e: Math.E,
    NA: 6.02214076e23,   // Avogadro, 1/mol
    R: 8.314462618,      // gas constant, J/(mol·K)
    F: 96485.33212,      // Faraday, C/mol
    kB: 1.380649e-23,    // Boltzmann, J/K
    h: 6.62607015e-34,   // Planck, J·s
    c: 299792458         // speed of light, m/s
  };
  const FUNCS = {
    sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp,
    ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2,
    floor: Math.floor, ceil: Math.ceil, round: Math.round,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    min: Math.min, max: Math.max
  };
  const TRIG = { sin: Math.sin, cos: Math.cos, tan: Math.tan };
  const ITRIG = { asin: Math.asin, acos: Math.acos, atan: Math.atan };

  function tokenize(src) {
    const s = String(src)
      .replace(/×/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-")
      .replace(/π/g, "pi").replace(/²/g, "^2").replace(/³/g, "^3");
    const out = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      const num = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      if (num) { out.push({ t: "num", v: parseFloat(num[0]) }); i += num[0].length; continue; }
      const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
      if (id) { out.push({ t: "id", v: id[0] }); i += id[0].length; continue; }
      if ("+-*/^(),%!√".includes(ch)) { out.push({ t: "op", v: ch }); i++; continue; }
      throw new Error(`Unexpected “${ch}”`);
    }
    return out;
  }

  function evaluate(src, opts = {}) {
    const deg = !!opts.degrees, ans = opts.ans, vars = opts.vars || {};
    const toks = tokenize(src);
    if (!toks.length) throw new Error("Empty expression");
    let p = 0;
    const peek = () => toks[p], next = () => toks[p++];
    const isOp = (tk, v) => tk && tk.t === "op" && tk.v === v;
    const startsOperand = tk => tk && (tk.t === "num" || tk.t === "id" || isOp(tk, "(") || isOp(tk, "√"));

    function expr() {
      let v = term();
      while (isOp(peek(), "+") || isOp(peek(), "-")) { const o = next().v; const r = term(); v = o === "+" ? v + r : v - r; }
      return v;
    }
    function term() {
      let v = unary();
      for (;;) {
        if (isOp(peek(), "*")) { next(); v *= unary(); }
        else if (isOp(peek(), "/")) { next(); const d = unary(); v /= d; }
        else if (startsOperand(peek())) v *= unary(); // implicit multiplication
        else return v;
      }
    }
    function unary() {
      if (isOp(peek(), "-")) { next(); return -unary(); }
      if (isOp(peek(), "+")) { next(); return unary(); }
      if (isOp(peek(), "√")) { next(); return Math.sqrt(power()); } // √9×2 = 6
      return power();
    }
    function power() {
      const b = postfix();
      if (isOp(peek(), "^")) { next(); return Math.pow(b, unary()); } // right-assoc, allows 2^-3
      return b;
    }
    function postfix() {
      let v = primary();
      for (;;) {
        if (isOp(peek(), "%")) { next(); v /= 100; }
        else if (isOp(peek(), "!")) { next(); v = factorial(v); }
        else return v;
      }
    }
    function args() {
      if (!isOp(peek(), "(")) throw new Error("Expected “(” after function");
      next();
      const a = [expr()];
      while (isOp(peek(), ",")) { next(); a.push(expr()); }
      if (!isOp(next(), ")")) throw new Error("Missing “)”");
      return a;
    }
    function primary() {
      const tk = next();
      if (!tk) throw new Error("Expression ends too early");
      if (tk.t === "num") return tk.v;
      if (isOp(tk, "(")) { const v = expr(); if (!isOp(next(), ")")) throw new Error("Missing “)”"); return v; }
      if (tk.t === "id") {
        const name = tk.v;
        if (name in TRIG) { const [x] = args(); return TRIG[name](deg ? x * Math.PI / 180 : x); }
        if (name in ITRIG) { const [x] = args(); const r = ITRIG[name](x); return deg ? r * 180 / Math.PI : r; }
        if (name in FUNCS) return FUNCS[name](...args());
        if (Object.prototype.hasOwnProperty.call(vars, name)) { const raw = vars[name], v = raw === "" || raw == null ? NaN : Number(raw); if (!Number.isFinite(v)) throw new Error(`Give a value for “${name}”`); return v; }
        if (name === "ans") { if (ans === undefined || !isFinite(ans)) throw new Error("No previous answer"); return ans; }
        if (name in CONSTANTS) return CONSTANTS[name];
        throw new Error(`Unknown name “${name}”`);
      }
      throw new Error(`Unexpected “${tk.v}”`);
    }
    function factorial(n) {
      if (n < 0 || !Number.isInteger(n)) throw new Error("Factorial needs a whole number ≥ 0");
      if (n > 170) return Infinity;
      let r = 1; for (let k = 2; k <= n; k++) r *= k; return r;
    }

    const v = expr();
    if (p < toks.length) throw new Error(`Unexpected “${toks[p].v}”`);
    if (Number.isNaN(v)) throw new Error("Not a number (check the domain, e.g. sqrt of a negative)");
    return v;
  }

  /* ---------------- delimited text (CSV / TSV / pasted cells) ---------------- */
  function detectDelimiter(text) {
    const first = String(text).split(/\r?\n/).find(l => l.trim()) || "";
    if (first.includes("\t")) return "\t";
    const semi = (first.match(/;/g) || []).length, comma = (first.match(/,/g) || []).length;
    return semi > comma ? ";" : ",";
  }
  function parseDelimited(text, delim) {
    text = String(text || "").replace(/^\uFEFF/, "");
    delim = delim || detectDelimiter(text);
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"' && cell === "") q = true;
      else if (ch === delim) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    const clean = rows.map(r => r.map(c => c.trim())).filter(r => r.some(c => c !== ""));
    const width = Math.max(0, ...clean.map(r => r.length));
    return clean.map(r => r.concat(Array(width - r.length).fill("")));
  }
  /* Numbers as people type them: 0.045 and 0,045, 1,234.5 and 1.234,5, 1 000. Only "1,234" can mean two things: then the
   * device's own language decides, unless the table around it settles it (settleCommas). */
  const COMMA = (() => { try { return new Intl.NumberFormat().formatToParts(1.5).some(p => p.type === "decimal" && p.value === ","); } catch (e) { return false; } })();
  function plainNumber(v, comma = COMMA) {
    let s = String(v ?? "").trim().replace(/\u2212/g, "-"); if (/^[-+]?\d{1,3}([ \u00a0\u2009\u202f]\d{3})+([.,]\d*)?$/.test(s)) s = s.replace(/[ \u00a0\u2009\u202f]/g, "");
    if (!s.includes(",")) return s;
    if (s.includes(".")) return s.lastIndexOf(".") > s.lastIndexOf(",") ? (/^[-+]?\d{1,3}(,\d{3})+\./.test(s) ? s.replace(/,/g, "") : s) : /^[-+]?\d{1,3}(\.\d{3})+,\d*([eE][-+]?\d+)?$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s;
    if (s.indexOf(",") !== s.lastIndexOf(",")) return /^[-+]?\d{1,3}(,\d{2,3})*,\d{3}$/.test(s) ? s.replace(/,/g, "") : s; // 1,234,567 and 12,34,567
    return !comma && /^[-+]?[1-9]\d{0,2},\d{3}(\D|$)/.test(s) ? s.replace(",", "") : s.replace(",", ".");
  }
  /** Rows where some number can only be a decimal comma (0,12 or 3,5) and none has a decimal point: every comma in them is a decimal one. */
  function settleCommas(rows) {
    let yes = false; const one = /^[-+\u2212]?\d*,\d+([eE][-+]?\d+)?$/;
    for (const r of rows) for (const v of r) { const s = String(v ?? "").trim(); if (/^[-+\u2212]?\d*\.\d+([eE][-+]?\d+)?$/.test(s)) return rows; if (one.test(s) && !/^[-+\u2212]?[1-9]\d{0,2},\d{3}$/.test(s)) yes = true; }
    return yes ? rows.map(r => r.map(v => (one.test(String(v ?? "").trim()) ? String(v).trim().replace(",", ".") : v))) : rows;
  }
  function toNumber(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    const s = plainNumber(v);
    if (!s || !/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return NaN;
    return Number(s);
  }
  // Treat row 0 as a header unless it looks like data (mostly numeric where the column below is numeric).
  function looksLikeHeader(rows) {
    if (rows.length < 2) return false;
    const h = rows[0];
    const numericHeader = h.filter(c => !isNaN(toNumber(c))).length;
    return numericHeader < Math.ceil(h.length / 2);
  }
  function toDataset(rows, hasHeader) {
    if (hasHeader === undefined) hasHeader = looksLikeHeader(rows);
    const width = rows.length ? rows[0].length : 0;
    const columns = hasHeader ? rows[0].map((c, i) => c || `Column ${i + 1}`) : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
    return { columns: dedupeNames(columns), rows: hasHeader ? rows.slice(1) : rows };
  }
  function dedupeNames(names) {
    const seen = {};
    return names.map(n => { const k = String(n).trim() || "Column"; seen[k] = (seen[k] || 0) + 1; return seen[k] > 1 ? `${k} (${seen[k]})` : k; });
  }
  function toDelimited(columns, rows, delim = ",") {
    const q = v => { const s = String(v ?? ""); return /[",\n\r\t;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [columns, ...rows].map(r => r.map(q).join(delim)).join("\n");
  }

  /* ---------------- statistics ---------------- */
  function columnValues(ds, col) {
    const i = typeof col === "number" ? col : ds.columns.indexOf(col);
    return i < 0 ? [] : ds.rows.map(r => toNumber(r[i]));
  }
  function isNumericColumn(ds, col) {
    const vals = columnValues(ds, col), filled = ds.rows.filter(r => String(r[typeof col === "number" ? col : ds.columns.indexOf(col)] ?? "").trim() !== "").length;
    const nums = vals.filter(v => !isNaN(v)).length;
    return filled > 0 && nums / filled >= 0.8;
  }
  function describe(values) {
    const v = values.filter(x => typeof x === "number" && !isNaN(x));
    const n = v.length;
    if (!n) return { n: 0 };
    const mean = v.reduce((a, b) => a + b, 0) / n;
    const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : NaN;
    const sorted = [...v].sort((a, b) => a - b);
    const q = f => { const pos = (n - 1) * f, lo = Math.floor(pos), hi = Math.ceil(pos); return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo); };
    return { n, mean, sd, sem: n > 1 ? sd / Math.sqrt(n) : NaN, min: sorted[0], max: sorted[n - 1], median: q(0.5), cv: mean !== 0 && n > 1 ? 100 * sd / Math.abs(mean) : NaN };
  }
  function linearFit(xs, ys) {
    const pts = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) => isFinite(x) && isFinite(y));
    const n = pts.length;
    if (n < 2) return null;
    const mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
    let sxx = 0, sxy = 0, syy = 0;
    pts.forEach(([x, y]) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); syy += (y - my) ** 2; });
    if (sxx === 0) return null;
    const slope = sxy / sxx, intercept = my - slope * mx;
    const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
    return { slope, intercept, r2, n };
  }
  function groupMeans(ds, xCol, yCol) {
    const xi = ds.columns.indexOf(xCol), yi = ds.columns.indexOf(yCol);
    const groups = new Map();
    ds.rows.forEach(r => { const k = String(r[xi] ?? "").trim(); const v = toNumber(r[yi]); if (!k || isNaN(v)) return; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(v); });
    return [...groups.entries()].map(([label, vals]) => ({ label, ...describe(vals) }));
  }

  /* ---------------- first-guess chart for a dataset ---------------- */
  function autoChart(ds) {
    const cols = ds.columns, numeric = cols.filter(c => isNumericColumn(ds, c));
    if (!cols.length || !ds.rows.length) return { type: "none", x: null, ys: [] };
    const x = cols[0];
    if (numeric.includes(x)) {
      const ys = numeric.filter(c => c !== x).slice(0, 6);
      if (!ys.length) return { type: "line", x: "#", ys: [x], reason: "One numeric column: plotted against row number." };
      const xv = columnValues(ds, x).filter(v => !isNaN(v));
      const mono = xv.every((v, i) => i === 0 || v > xv[i - 1]) || xv.every((v, i) => i === 0 || v < xv[i - 1]);
      return mono
        ? { type: "line", x, ys, reason: `${x} increases steadily, so this is a line chart of ${ys.join(", ")} against it.` }
        : { type: "scatter", x, ys, reason: `${x} is numeric but not ordered, so this is a scatter plot.` };
    }
    const ys = numeric.slice(0, 6);
    if (!ys.length) return { type: "none", x, ys: [], reason: "No numeric columns to plot." };
    const labels = ds.rows.map(r => String(r[0] ?? "").trim()).filter(Boolean);
    const repeats = new Set(labels).size < labels.length;
    return repeats
      ? { type: "meansd", x, ys: ys.slice(0, 3), reason: `${x} has repeated groups, so this shows the mean ± SD of each group.` }
      : { type: "bar", x, ys, reason: `${x} names categories, so this is a bar chart.` };
  }


  /* ---------------- hypothesis tests ----------------
   * Exact p-values via the regularized incomplete beta function (Numerical Recipes, Lentz continued fraction). */
  function logGamma(x) {
    const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - logGamma(1 - x);
    x -= 1; let a = c[0]; const t = x + g + 0.5;
    for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  function betacf(x, a, b) {
    const FPMIN = 1e-300; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
    for (let m = 1; m <= 300; m++) {
      const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d;
      const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break;
    }
    return h;
  }
  function betaInc(x, a, b) { // regularized I_x(a, b)
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(x, a, b) / a : 1 - bt * betacf(1 - x, b, a) / b;
  }
  const tTwoSidedP = (t, df) => betaInc(df / (df + t * t), df / 2, 0.5);
  const fUpperP = (F, d1, d2) => F <= 0 ? 1 : betaInc(d2 / (d2 + d1 * F), d2 / 2, d1 / 2);
  function tCritical(df, alpha = 0.05) { // two-sided critical value by bisection
    let lo = 0, hi = 1000;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (tTwoSidedP(mid, df) > alpha) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  const clean = v => v.map(Number).filter(x => Number.isFinite(x));
  function meanVar(v) { const n = v.length, m = v.reduce((a, b) => a + b, 0) / n; return { n, mean: m, var: n > 1 ? v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1) : NaN }; }

  /** Welch's two-sample t-test (unequal variances). */
  function welchT(a, b) {
    a = clean(a); b = clean(b);
    if (a.length < 2 || b.length < 2) throw new Error("Each group needs at least 2 values");
    const A = meanVar(a), B = meanVar(b), sa = A.var / A.n, sb = B.var / B.n, se = Math.sqrt(sa + sb);
    if (se === 0) throw new Error("Both groups have zero variance");
    const t = (A.mean - B.mean) / se, df = (sa + sb) ** 2 / (sa ** 2 / (A.n - 1) + sb ** 2 / (B.n - 1));
    const p = tTwoSidedP(t, df), tc = tCritical(df), diff = A.mean - B.mean;
    return { test: "Welch t-test", t, df, p, meanA: A.mean, meanB: B.mean, nA: A.n, nB: B.n, diff, ci95: [diff - tc * se, diff + tc * se] };
  }
  /** Paired t-test on equal-length samples (pairs with a missing value are dropped). */
  function pairedT(a, b) {
    const d = [];
    for (let i = 0; i < Math.min(a.length, b.length); i++) { const x = Number(a[i]), y = Number(b[i]); if (Number.isFinite(x) && Number.isFinite(y)) d.push(x - y); }
    if (d.length < 2) throw new Error("Need at least 2 complete pairs");
    const D = meanVar(d), se = Math.sqrt(D.var / D.n);
    if (se === 0) throw new Error("All differences are identical");
    const t = D.mean / se, df = D.n - 1, tc = tCritical(df);
    return { test: "Paired t-test", t, df, p: tTwoSidedP(t, df), nPairs: D.n, diff: D.mean, ci95: [D.mean - tc * se, D.mean + tc * se] };
  }
  /** One-way ANOVA. groups: [{label, values}] */
  function anova1(groups) {
    const gs = groups.map(g => ({ label: g.label, v: clean(g.values) })).filter(g => g.v.length);
    if (gs.length < 2) throw new Error("ANOVA needs at least 2 groups");
    const all = gs.flatMap(g => g.v), N = all.length, k = gs.length, grand = all.reduce((a, b) => a + b, 0) / N;
    if (N - k < 1) throw new Error("Not enough replicates for ANOVA");
    let ssb = 0, ssw = 0;
    gs.forEach(g => { const m = g.v.reduce((a, b) => a + b, 0) / g.v.length; ssb += g.v.length * (m - grand) ** 2; g.v.forEach(x => { ssw += (x - m) ** 2; }); });
    const df1 = k - 1, df2 = N - k, F = (ssb / df1) / (ssw / df2);
    return { test: "One-way ANOVA", F, df1, df2, p: ssw === 0 ? 0 : fUpperP(F, df1, df2), etaSquared: ssb / (ssb + ssw), groups: gs.map(g => ({ label: g.label, n: g.v.length, mean: g.v.reduce((a, b) => a + b, 0) / g.v.length })) };
  }
  /** All pairwise Welch t-tests with Holm-adjusted p-values (a post-hoc for ANOVA). */
  function pairwiseWelchHolm(groups) {
    const pairs = [];
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      try { const r = welchT(groups[i].values, groups[j].values); pairs.push({ a: groups[i].label, b: groups[j].label, diff: r.diff, p: r.p }); } catch { /* skip pairs without 2 values each */ }
    }
    const order = pairs.map((x, i) => i).sort((i, j) => pairs[i].p - pairs[j].p);
    let running = 0;
    order.forEach((idx, rank) => { running = Math.max(running, Math.min(1, (pairs.length - rank) * pairs[idx].p)); pairs[idx].pHolm = running; });
    return pairs;
  }

  /* ---------------- standard curves ---------------- */
  function quadFit(xs, ys) { // y = a + b x + c x^2 by least squares
    const pts = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) => isFinite(x) && isFinite(y));
    if (pts.length < 3) return null;
    let S = [0, 0, 0, 0, 0], T = [0, 0, 0];
    pts.forEach(([x, y]) => { for (let k = 0; k < 5; k++) S[k] += x ** k; for (let k = 0; k < 3; k++) T[k] += y * x ** k; });
    const M = [[S[0], S[1], S[2], T[0]], [S[1], S[2], S[3], T[1]], [S[2], S[3], S[4], T[2]]];
    for (let c = 0; c < 3; c++) { // Gauss-Jordan
      let piv = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      [M[c], M[piv]] = [M[piv], M[c]]; if (Math.abs(M[c][c]) < 1e-15) return null;
      for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; }
    }
    const a = M[0][3] / M[0][0], b = M[1][3] / M[1][1], c = M[2][3] / M[2][2];
    const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const ssr = pts.reduce((s, [x, y]) => s + (y - (a + b * x + c * x * x)) ** 2, 0), sst = pts.reduce((s, p) => s + (p[1] - my) ** 2, 0);
    return { a, b, c, r2: sst ? 1 - ssr / sst : 1, n: pts.length };
  }
  /**
   * Fit a standard curve (x = known concentration, y = signal) and read unknown signals back to concentration.
   * model: "linear" | "quadratic". Unknowns outside the standards' signal range are flagged as extrapolated.
   */
  function standardCurve(xs, ys, unknowns, model = "linear", dilution = 1) {
    const pts = xs.map((x, i) => [Number(x), Number(ys[i])]).filter(([x, y]) => isFinite(x) && isFinite(y));
    const yMin = Math.min(...pts.map(p => p[1])), yMax = Math.max(...pts.map(p => p[1]));
    const xMin = Math.min(...pts.map(p => p[0])), xMax = Math.max(...pts.map(p => p[0]));
    let fit, invert;
    if (model === "quadratic") {
      fit = quadFit(pts.map(p => p[0]), pts.map(p => p[1]));
      if (!fit) throw new Error("A quadratic curve needs at least 3 standards");
      invert = y => {
        const { a, b, c } = fit;
        if (Math.abs(c) < 1e-14) return (y - a) / b;
        const disc = b * b - 4 * c * (a - y); if (disc < 0) return NaN;
        const r1 = (-b + Math.sqrt(disc)) / (2 * c), r2 = (-b - Math.sqrt(disc)) / (2 * c);
        const span = xMax - xMin, inR = r => r >= xMin - span && r <= xMax + span; // prefer the root near the standards
        const c1 = inR(r1), c2 = inR(r2);
        if (c1 && !c2) return r1; if (c2 && !c1) return r2;
        const mid = (xMin + xMax) / 2; return Math.abs(r1 - mid) <= Math.abs(r2 - mid) ? r1 : r2;
      };
    } else {
      fit = linearFit(pts.map(p => p[0]), pts.map(p => p[1]));
      if (!fit) throw new Error("A linear curve needs at least 2 standards with different concentrations");
      if (fit.slope === 0) throw new Error("The standards' signal doesn't change with concentration");
      invert = y => (y - fit.intercept) / fit.slope;
    }
    const results = (unknowns || []).map(u => {
      const y = Number(u.signal);
      if (!isFinite(y)) return { label: u.label, signal: u.signal, conc: NaN, note: "not a number" };
      const x = invert(y), conc = x * (Number(dilution) || 1);
      const outside = y < yMin || y > yMax;
      return { label: u.label, signal: y, conc, note: !isFinite(x) ? "no solution on this curve" : outside ? (y < yMin ? "below lowest standard: extrapolated" : "above highest standard: extrapolated, dilute and re-run") : "" };
    });
    return { model, fit, range: { yMin, yMax, xMin, xMax }, results };
  }

  /* ---------------- bench math used by the assistant ---------------- */
  function solveDilution({ c1, c2, v1, v2 }) {
    const vals = { c1, c2, v1, v2 }, missing = Object.keys(vals).filter(k => vals[k] === undefined || vals[k] === null || vals[k] === "");
    if (missing.length !== 1) throw new Error("Give exactly three of c1, c2, v1, v2");
    const n = k => { const x = Number(vals[k]); if (!(x > 0)) throw new Error(`${k} must be a positive number`); return x; };
    const m = missing[0];
    if (m === "v1") vals.v1 = n("c2") * n("v2") / n("c1");
    if (m === "v2") vals.v2 = n("c1") * n("v1") / n("c2");
    if (m === "c1") vals.c1 = n("c2") * n("v2") / n("v1");
    if (m === "c2") vals.c2 = n("c1") * n("v1") / n("v2");
    return { ...Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, Number(v)])), solved: m, diluent: Number(vals.v2) - Number(vals.v1) };
  }
  function solveMolarity({ mw, mass_g, concentration_M, volume_L }) {
    if (!(Number(mw) > 0)) throw new Error("mw (g/mol) must be a positive number");
    const vals = { mass_g, concentration_M, volume_L }, missing = Object.keys(vals).filter(k => vals[k] === undefined || vals[k] === null || vals[k] === "");
    if (missing.length !== 1) throw new Error("Give exactly two of mass_g, concentration_M, volume_L");
    const W = Number(mw), m = Number(mass_g), c = Number(concentration_M), v = Number(volume_L);
    if (missing[0] === "mass_g") return { mass_g: c * v * W, solved: "mass_g" };
    if (missing[0] === "concentration_M") return { concentration_M: m / W / v, solved: "concentration_M" };
    return { volume_L: m / W / c, solved: "volume_L" };
  }


  /* ---------------- reference library: elements, formulas, sequences ---------------- */
  // Standard atomic weights (IUPAC, via the periodictable package). Elements with no stable isotope use the
  // mass number of the longest-lived isotope; NO_STD_WEIGHT marks them.
  const ELEMENTS = "H,Hydrogen,1.008;He,Helium,4.0026;Li,Lithium,6.94;Be,Beryllium,9.0122;B,Boron,10.81;C,Carbon,12.011;N,Nitrogen,14.007;O,Oxygen,15.999;F,Fluorine,18.9984;Ne,Neon,20.1797;Na,Sodium,22.9898;Mg,Magnesium,24.305;Al,Aluminum,26.9815;Si,Silicon,28.085;P,Phosphorus,30.9738;S,Sulfur,32.06;Cl,Chlorine,35.45;Ar,Argon,39.95;K,Potassium,39.0983;Ca,Calcium,40.078;Sc,Scandium,44.9559;Ti,Titanium,47.867;V,Vanadium,50.9415;Cr,Chromium,51.9961;Mn,Manganese,54.938;Fe,Iron,55.845;Co,Cobalt,58.9332;Ni,Nickel,58.6934;Cu,Copper,63.546;Zn,Zinc,65.38;Ga,Gallium,69.723;Ge,Germanium,72.63;As,Arsenic,74.9216;Se,Selenium,78.971;Br,Bromine,79.904;Kr,Krypton,83.798;Rb,Rubidium,85.4678;Sr,Strontium,87.62;Y,Yttrium,88.9058;Zr,Zirconium,91.224;Nb,Niobium,92.9064;Mo,Molybdenum,95.95;Tc,Technetium,98;Ru,Ruthenium,101.07;Rh,Rhodium,102.905;Pd,Palladium,106.42;Ag,Silver,107.868;Cd,Cadmium,112.414;In,Indium,114.818;Sn,Tin,118.71;Sb,Antimony,121.76;Te,Tellurium,127.6;I,Iodine,126.904;Xe,Xenon,131.293;Cs,Cesium,132.905;Ba,Barium,137.327;La,Lanthanum,138.905;Ce,Cerium,140.116;Pr,Praseodymium,140.908;Nd,Neodymium,144.242;Pm,Promethium,145;Sm,Samarium,150.36;Eu,Europium,151.964;Gd,Gadolinium,157.25;Tb,Terbium,158.925;Dy,Dysprosium,162.5;Ho,Holmium,164.93;Er,Erbium,167.259;Tm,Thulium,168.934;Yb,Ytterbium,173.045;Lu,Lutetium,174.967;Hf,Hafnium,178.486;Ta,Tantalum,180.948;W,Tungsten,183.84;Re,Rhenium,186.207;Os,Osmium,190.23;Ir,Iridium,192.217;Pt,Platinum,195.084;Au,Gold,196.967;Hg,Mercury,200.592;Tl,Thallium,204.38;Pb,Lead,207.2;Bi,Bismuth,208.98;Po,Polonium,209;At,Astatine,210;Rn,Radon,222;Fr,Francium,223;Ra,Radium,226;Ac,Actinium,227;Th,Thorium,232.038;Pa,Protactinium,231.036;U,Uranium,238.029;Np,Neptunium,237;Pu,Plutonium,244;Am,Americium,243;Cm,Curium,247;Bk,Berkelium,247;Cf,Californium,251;Es,Einsteinium,252;Fm,Fermium,257;Md,Mendelevium,258;No,Nobelium,259;Lr,Lawrencium,262;Rf,Rutherfordium,261;Db,Dubnium,262;Sg,Seaborgium,266;Bh,Bohrium,264;Hs,Hassium,277;Mt,Meitnerium,268;Ds,Darmstadtium,281;Rg,Roentgenium,272;Cn,Copernicium,285;Nh,Nihonium,286;Fl,Flerovium,289;Mc,Moscovium,289;Lv,Livermorium,293;Ts,Tennessine,294;Og,Oganesson,294".split(";").map((r, i) => { const [symbol, name, mass] = r.split(","); return { z: i + 1, symbol, name, mass: Number(mass) }; });
  const NO_STD_WEIGHT = new Set([43, 61, 84, 85, 86, 87, 88, 89, ...Array.from({ length: 26 }, (_, k) => 93 + k)]);
  const EL = Object.fromEntries(ELEMENTS.map(e => [e.symbol, e]));
  function elementCategory(z) {
    if ([1, 6, 7, 8, 15, 16, 34].includes(z)) return "nonmetal";
    if ([9, 17, 35, 53, 85, 117].includes(z)) return "halogen";
    if ([2, 10, 18, 36, 54, 86, 118].includes(z)) return "noble gas";
    if ([3, 11, 19, 37, 55, 87].includes(z)) return "alkali metal";
    if ([4, 12, 20, 38, 56, 88].includes(z)) return "alkaline earth";
    if ([5, 14, 32, 33, 51, 52].includes(z)) return "metalloid";
    if (z >= 57 && z <= 71) return "lanthanide";
    if (z >= 89 && z <= 103) return "actinide";
    if ((z >= 21 && z <= 30) || (z >= 39 && z <= 48) || (z >= 72 && z <= 80) || (z >= 104 && z <= 112)) return "transition metal";
    return "post-transition metal";
  }
  // Row (period) and column (group, 1-18) in the standard 18-column layout; La-Lu and Ac-Lr sit in rows 8 and 9.
  function elementPosition(z) {
    if (z >= 57 && z <= 71) return { row: 8, col: z - 57 + 3, period: 6 };
    if (z >= 89 && z <= 103) return { row: 9, col: z - 89 + 3, period: 7 };
    const starts = [1, 3, 11, 19, 37, 55, 87, 119];
    let period = 1; while (z >= starts[period]) period++;
    const k = z - starts[period - 1];
    const col = period === 1 ? (z === 1 ? 1 : 18) : period <= 3 ? (k < 2 ? k + 1 : k + 11) : period <= 5 ? k + 1 : (k < 2 ? k + 1 : k - 13);
    return { row: period, col, period };
  }
  // Molar mass from a formula: NaCl, Ca(OH)2, CuSO4·5H2O, CuSO4*5H2O, [Fe(CN)6]3-, C4H11NO3.
  function formulaMass(src) {
    const s = String(src || "").replace(/\s+/g, "").replace(/[⁺⁻][0-9]*$|[0-9]*[+-]$/, "").replace(/[₀-₉]/g, d => String("₀₁₂₃₄₅₆₇₈₉".indexOf(d)));
    if (!s) throw new Error("Type a formula, e.g. NaCl or CuSO4·5H2O");
    const parts = s.split(/[·•*.]/);
    let total = 0; const counts = {};
    for (const part of parts) {
      const m = /^(\d+(?:\.\d+)?)?(.+)$/.exec(part); if (!m) throw new Error("Couldn't read “" + part + "”");
      const mult = m[1] ? Number(m[1]) : 1, body = m[2];
      let i = 0;
      const group = () => {
        const c = {};
        while (i < body.length) {
          const ch = body[i];
          if (ch === "(" || ch === "[") { i++; const inner = group(); const close = body[i]; if (close !== ")" && close !== "]") throw new Error("Missing closing bracket"); i++; const n = num(); for (const k in inner) c[k] = (c[k] || 0) + inner[k] * n; }
          else if (ch === ")" || ch === "]") return c;
          else { const em = /^[A-Z][a-z]?/.exec(body.slice(i)); if (!em || !EL[em[0]]) throw new Error("Unknown element at “" + body.slice(i, i + 3) + "”"); i += em[0].length; const n = num(); c[em[0]] = (c[em[0]] || 0) + n; }
        }
        return c;
      };
      const num = () => { const nm = /^\d+(?:\.\d+)?/.exec(body.slice(i)); if (!nm) return 1; i += nm[0].length; return Number(nm[0]); };
      const c = group(); if (i < body.length) throw new Error("Unexpected “" + body[i] + "”");
      for (const k in c) { counts[k] = (counts[k] || 0) + c[k] * mult; total += EL[k].mass * c[k] * mult; }
    }
    return { mass: total, counts };
  }
  const AA = {
    A: ["Ala", "Alanine", "nonpolar"], R: ["Arg", "Arginine", "basic"], N: ["Asn", "Asparagine", "polar"], D: ["Asp", "Aspartic acid", "acidic"],
    C: ["Cys", "Cysteine", "polar"], E: ["Glu", "Glutamic acid", "acidic"], Q: ["Gln", "Glutamine", "polar"], G: ["Gly", "Glycine", "nonpolar"],
    H: ["His", "Histidine", "basic"], I: ["Ile", "Isoleucine", "nonpolar"], L: ["Leu", "Leucine", "nonpolar"], K: ["Lys", "Lysine", "basic"],
    M: ["Met", "Methionine", "nonpolar"], F: ["Phe", "Phenylalanine", "aromatic"], P: ["Pro", "Proline", "nonpolar"], S: ["Ser", "Serine", "polar"],
    T: ["Thr", "Threonine", "polar"], W: ["Trp", "Tryptophan", "aromatic"], Y: ["Tyr", "Tyrosine", "aromatic"], V: ["Val", "Valine", "nonpolar"]
  };
  // Free amino acid average masses (Biopython IUPACData.protein_weights).
  const AA_MW = { A: 89.0932, C: 121.1582, D: 133.1027, E: 147.1293, F: 165.1891, G: 75.0666, H: 155.1546, I: 131.1729, K: 146.1876, L: 131.1729, M: 149.2113, N: 132.1179, P: 115.1305, Q: 146.1445, R: 174.201, S: 105.0926, T: 119.1192, V: 117.1463, W: 204.2252, Y: 181.1885 };
  // Kyte-Doolittle hydropathy and side-chain pKa (Lehninger) for the reference card.
  const AA_KD = { A: 1.8, R: -4.5, N: -3.5, D: -3.5, C: 2.5, E: -3.5, Q: -3.5, G: -0.4, H: -3.2, I: 4.5, L: 3.8, K: -3.9, M: 1.9, F: 2.8, P: -1.6, S: -0.8, T: -0.7, W: -0.9, Y: -1.3, V: 4.2 };
  const AA_PKR = { D: 3.65, E: 4.25, H: 6.0, C: 8.18, Y: 10.07, K: 10.53, R: 12.48 };
  const AA_PI = { A: 6.01, R: 10.76, N: 5.41, D: 2.77, C: 5.07, E: 3.22, Q: 5.65, G: 5.97, H: 7.59, I: 6.02, L: 5.98, K: 9.74, M: 5.74, F: 5.48, P: 6.48, S: 5.68, T: 5.87, W: 5.89, Y: 5.66, V: 5.97 };
  const BASES = "TCAG";
  const CODE = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
  const CODONS = {}; let ci = 0;
  for (const a of BASES) for (const b of BASES) for (const c of BASES) CODONS[a + b + c] = CODE[ci++];
  const cleanSeq = (s, alphabet) => String(s || "").replace(/^>.*$/gm, "").toUpperCase().replace(/U/g, alphabet === "dna" ? "T" : "U").replace(alphabet === "dna" ? /[^ACGTN]/g : /[^A-Z]/g, "");
  const COMP = { A: "T", T: "A", G: "C", C: "G", N: "N" };
  const revComp = s => cleanSeq(s, "dna").split("").reverse().map(b => COMP[b]).join("");
  function translate(s, frame = 0) {
    const d = cleanSeq(s, "dna"); let out = "";
    for (let i = frame; i + 3 <= d.length; i += 3) out += CODONS[d.slice(i, i + 3)] || "X";
    return out;
  }
  const NN = { "AA/TT": [-7.9, -22.2], "AT/TA": [-7.2, -20.4], "TA/AT": [-7.2, -21.3], "CA/GT": [-8.5, -22.7], "GT/CA": [-8.4, -22.4], "CT/GA": [-7.8, -21.0], "GA/CT": [-8.2, -22.2], "CG/GC": [-10.6, -27.2], "GC/CG": [-9.8, -24.4], "GG/CC": [-8.0, -19.9] };
  // Nearest-neighbour Tm (Allawi & SantaLucia 1997 table, Na+ salt correction on ΔS), matching Biopython Tm_NN defaults.
  function tmNN(seq, { naMM = 50, primerNM = 25, mgMM = 0, dntpMM = 0 } = {}) {
    const s = cleanSeq(seq, "dna").replace(/N/g, "");
    if (s.length < 2) return NaN;
    const c = s.split("").map(b => COMP[b]).join("");
    let dh = 0, ds = 0;
    const ends = s[0] + s[s.length - 1], at = (ends.match(/[AT]/g) || []).length, gc = 2 - at;
    dh += 2.3 * at + 0.1 * gc; ds += 4.1 * at - 2.8 * gc;
    for (let i = 0; i < s.length - 1; i++) {
      const k = s.slice(i, i + 2) + "/" + c.slice(i, i + 2), r = k.split("").reverse().join("");
      const v = NN[k] || NN[r]; dh += v[0]; ds += v[1];
    }
    // free Mg2+ (dNTPs bind it one to one) counts as extra Na+: von Ahsen 2001, as in Biopython
    const mono = naMM + (mgMM > dntpMM ? 120 * Math.sqrt(mgMM - dntpMM) : 0);
    ds += 0.368 * (s.length - 1) * Math.log(mono / 1000);
    const k = (primerNM - primerNM / 2) * 1e-9;
    return (1000 * dh) / (ds + 1.987 * Math.log(k)) - 273.15;
  }
  function dnaStats(seq) {
    const s = cleanSeq(seq, "dna"), n = s.length, cnt = { A: 0, C: 0, G: 0, T: 0, N: 0 };
    for (const b of s) cnt[b]++;
    const gc = n ? (cnt.G + cnt.C) / (n - cnt.N || 1) : NaN;
    // ssDNA MW (Biopython molecular_weight, linear single strand): sum of nucleotide weights − (n−1) × water.
    const W = { A: 331.2218, C: 307.1971, G: 347.2212, T: 322.2085 }, water = 18.0153;
    let ss = 0; for (const b of "ACGT") ss += W[b] * cnt[b];
    ss = n ? ss - (n - cnt.N - 1) * water : NaN;
    // The weights above carry a 5' phosphate (as after a restriction digest). Ordered primers end in 5'-OH: one HPO3 (79.98) lighter.
    const dd = n ? ss + W.A * cnt.T + W.T * cnt.A + W.C * cnt.G + W.G * cnt.C - (n - cnt.N - 1) * water : NaN;
    return { length: n, counts: cnt, gc, mwSingle: ss, mwOligo: ss - 79.9799, mwDouble: dd, tmWallace: 2 * (cnt.A + cnt.T) + 4 * (cnt.G + cnt.C) };
  }
  const PKPOS = { Nterm: 7.5, K: 10.0, R: 12.0, H: 5.98 }, PKNEG = { Cterm: 3.55, D: 4.05, E: 4.45, C: 9.0, Y: 10.0 };
  const PKN = { A: 7.59, M: 7.0, S: 6.93, P: 8.36, T: 6.82, V: 7.44, E: 7.7 }, PKC = { D: 4.55, E: 4.75 };
  function proteinStats(seq) {
    const s = cleanSeq(seq, "protein").replace(/\*/g, ""), n = s.length, cnt = {};
    for (const a of s) cnt[a] = (cnt[a] || 0) + 1;
    const unknown = Object.keys(cnt).filter(a => !AA_MW[a]);
    let mw = NaN, ext = [NaN, NaN], pi = NaN, charge7 = NaN;
    if (n && !unknown.length) {
      mw = s.split("").reduce((t, a) => t + AA_MW[a], 0) - (n - 1) * 18.0153;
      const W = cnt.W || 0, Y = cnt.Y || 0, C = cnt.C || 0;
      ext = [W * 5500 + Y * 1490, W * 5500 + Y * 1490 + Math.floor(C / 2) * 125];
      const pos = Object.assign({}, PKPOS), neg = Object.assign({}, PKNEG);
      if (PKN[s[0]]) pos.Nterm = PKN[s[0]];
      if (PKC[s[n - 1]]) neg.Cterm = PKC[s[n - 1]];
      const amt = k => (k === "Nterm" || k === "Cterm" ? 1 : cnt[k] || 0);
      const charge = pH => { let q = 0; for (const k in pos) q += amt(k) / (Math.pow(10, pH - pos[k]) + 1); for (const k in neg) q -= amt(k) / (Math.pow(10, neg[k] - pH) + 1); return q; };
      let lo = 4.05, hi = 12, pH = 7.775;
      while (hi - lo > 0.0001) { if (charge(pH) > 0) lo = pH; else hi = pH; pH = (lo + hi) / 2; }
      pi = pH; charge7 = charge(7);
    }
    return { length: n, counts: cnt, unknown, mw, ext280: ext, pi, chargeAt7: charge7 };
  }
  // Letters that cleanSeq had to leave out, so a tool can say so instead of quietly changing the sequence.
  function readSeq(raw, alphabet) {
    const text = String(raw || ""), recs = text.split(/^(?=>)/m).filter(r => r.trim()), first = recs[0] || "";
    const body = first.replace(/^>.*$/gm, ""), name = (/^>\s*(.*)$/m.exec(first) || [0, ""])[1].trim(), up = body.toUpperCase();
    const bad = {}; for (const c of up.replace(/[\s\d*.\-]/g, "")) if (alphabet === "dna" ? !/[ACGTUN]/.test(c) : !/[A-Z]/.test(c)) bad[c] = (bad[c] || 0) + 1;
    return { seq: cleanSeq(body, alphabet), name, records: recs.length, dropped: Object.keys(bad), droppedN: Object.values(bad).reduce((a, b) => a + b, 0), rna: alphabet === "dna" && /U/.test(up) && !/T/.test(up) };
  }
  // Longest run of base pairs between two strands lying head to tail (a dimer), and the longest run that uses a 3' end.
  function dimerRun(a, b) {
    const x = cleanSeq(a, "dna"), y = cleanSeq(b, "dna").split("").reverse().join(""); let best = 0, end3 = 0;
    for (let sh = -(y.length - 1); sh < x.length; sh++) { let run = 0;
      for (let i = Math.max(0, sh); i < Math.min(x.length, sh + y.length); i++) { const ok = x[i] !== "N" && COMP[x[i]] === y[i - sh]; run = ok ? run + 1 : 0; if (run > best) best = run;
        if (ok && i === x.length - 1 && run > end3) end3 = run; if (ok && i - run + 1 === sh && run > end3) end3 = run; } }
    return { run: best, end3 };
  }
  // Longest stem the strand can fold into, with at least 3 bases in the loop.
  function hairpinStem(a) {
    const x = cleanSeq(a, "dna"), n = x.length; let best = 0;
    for (let i = 0; i < n; i++) for (let j = i + 4; j < n; j++) { let k = 0; while (j - k - (i + k) > 3 && x[i + k] !== "N" && COMP[x[i + k]] === x[j - k]) k++; if (k > best) best = k; }
    return best;
  }
  // Open reading frames, ATG to stop, in all six frames. start and end are positions on the strand you pasted, counted from 1.
  function findORFs(seq, minAA = 30) {
    const d = cleanSeq(seq, "dna"), n = d.length, out = [];
    [[d, 1], [revComp(d), -1]].forEach(([s, dir]) => { for (let f = 0; f < 3; f++) { let from = -1;
      for (let i = f; i + 3 <= n; i += 3) { const c = s.slice(i, i + 3); if (from < 0 && c === "ATG") from = i;
        else if (from >= 0 && CODONS[c] === "*") { const aa = (i - from) / 3; if (aa >= minAA) out.push({ frame: dir * (f + 1), start: dir > 0 ? from + 1 : n - from, end: dir > 0 ? i + 3 : n - i - 2, aa, protein: translate(s.slice(from, i)) }); from = -1; } }
      if (from >= 0) { const p = translate(s.slice(from)); if (p.length >= minAA) out.push({ frame: dir * (f + 1), start: dir > 0 ? from + 1 : n - from, end: dir > 0 ? from + p.length * 3 : n - from - p.length * 3 + 1, aa: p.length, protein: p, open: true }); } } });
    return out.sort((a, b) => b.aa - a.aa);
  }
  // Kyte-Doolittle: the average (GRAVY) and a sliding-window profile.
  function hydropathy(seq, win = 9) {
    const v = cleanSeq(seq, "protein").replace(/\*/g, "").split("").map(a => AA_KD[a]); if (!v.length || v.some(x => x == null)) return { gravy: NaN, profile: [] };
    const profile = []; for (let i = 0; i + win <= v.length; i++) { let t = 0; for (let k = 0; k < win; k++) t += v[i + k]; profile.push(t / win); }
    return { gravy: v.reduce((a, b) => a + b, 0) / v.length, profile };
  }
  // Gel band sizing: fit log10(size) vs migration distance through the ladder bands you measured.
  function bandSize(points, distance) {
    const pts = points.filter(p => Number.isFinite(p.distance) && p.size > 0);
    if (pts.length < 2) return null;
    const f = linearFit(pts.map(p => p.distance), pts.map(p => Math.log10(p.size)));
    if (!f) return null;
    const ds = pts.map(p => p.distance);
    return { size: Math.pow(10, f.slope * distance + f.intercept), r2: f.r2, n: f.n, outside: distance < Math.min(...ds) || distance > Math.max(...ds) };
  }
  // Variables of a custom equation: identifiers that aren't functions, constants or "ans".
  function equationVariables(src) {
    const seen = [];
    for (const tk of tokenize(src)) if (tk.t === "id" && !(tk.v in FUNCS) && !(tk.v in TRIG) && !(tk.v in ITRIG) && !(tk.v in CONSTANTS) && tk.v !== "ans" && !seen.includes(tk.v)) seen.push(tk.v);
    return seen;
  }

  root.BenchCore = {
    evaluate, CONSTANTS, tokenize,
    detectDelimiter, parseDelimited, plainNumber, settleCommas, toNumber, looksLikeHeader, toDataset, toDelimited, dedupeNames,
    columnValues, isNumericColumn, describe, linearFit, groupMeans, autoChart,
    solveDilution, solveMolarity,
    betaInc, tTwoSidedP, fUpperP, tCritical, welchT, pairedT, anova1, pairwiseWelchHolm, quadFit, standardCurve,
    ELEMENTS, NO_STD_WEIGHT, elementCategory, elementPosition, formulaMass, AA, AA_MW, AA_KD, AA_PKR, AA_PI, CODONS,
    cleanSeq, readSeq, dimerRun, hairpinStem, findORFs, hydropathy, revComp, translate, tmNN, dnaStats, proteinStats, bandSize, equationVariables
  };
})(typeof window !== "undefined" ? window : globalThis);

/* BenchSide assays: the maths behind qPCR, growth curves, enzyme kinetics, restriction digests and plate-reader files.
 * Pure functions, no DOM. Needs js/core.js first. Exposes window.BenchAssays. */
(function (root) {
  "use strict";
  const C = root.BenchCore;
  const num = v => (v === null || v === undefined || v === "" ? NaN : typeof v === "number" ? v : C.toNumber(v));
  const mean = v => v.reduce((a, b) => a + b, 0) / v.length;
  const sd = v => { if (v.length < 2) return NaN; const m = mean(v); return Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1)); };
  const uniq = v => [...new Set(v)];

  /* ---------- qPCR: relative expression ----------
   * rows: [{sample, group, target, ct}], one per well. Technical replicates are averaged first, so n is the number of samples.
   * Each Ct is weighted by log2(efficiency), so 2 for every target is the usual delta-delta-Ct and measured
   * efficiencies give the Pfaffl ratio. Several reference genes are averaged (the geometric mean of their amounts). */
  function qpcr({ rows, refs, control, eff = {} }) {
    refs = (Array.isArray(refs) ? refs : [refs]).filter(Boolean);
    if (!refs.length) throw new Error("Choose a reference gene");
    const warn = [], cells = {}, groupOf = {}, order = [];
    let blank = 0;
    for (const r of rows) {
      const s = String(r.sample || "").trim(), t = String(r.target || "").trim(), g = String(r.group || r.sample || "").trim(), ct = num(r.ct);
      if (!s || !t) continue;
      if (groupOf[s] === undefined) { groupOf[s] = g; order.push(s); } else if (groupOf[s] !== g) throw new Error(`${s} is in two groups: ${groupOf[s]} and ${g}`);
      if (!Number.isFinite(ct) || ct <= 0) { blank++; continue; }
      ((cells[s] = cells[s] || {})[t] = cells[s][t] || []).push(ct);
    }
    if (blank) warn.push(`${blank} well${blank === 1 ? " has" : "s have"} no Ct and ${blank === 1 ? "is" : "are"} left out. A target that did not amplify has no fold change.`);
    const targets = uniq(rows.map(r => String(r.target || "").trim()).filter(Boolean)), missing = refs.filter(r => !targets.includes(r));
    if (missing.length) throw new Error(`No wells for the reference gene ${missing.join(", ")}`);
    const E = t => { const e = num(eff[t]); if (!Number.isFinite(e)) return 2; if (e <= 1 || e > 2.2) throw new Error(`Efficiency for ${t} should be between 1 and 2 (2 is perfect doubling)`); return e; };
    const wells = [];
    for (const s of order) for (const t of targets) {
      const v = (cells[s] || {})[t]; if (!v) continue;
      const w = { sample: s, group: groupOf[s], target: t, n: v.length, ct: mean(v), sd: sd(v) }; wells.push(w);
      if (w.sd > 0.5) warn.push(`${s}, ${t}: the replicates spread by ${w.sd.toFixed(2)} Ct (SD). Over 0.5 usually means a pipetting error.`);
      if (w.ct > 35) warn.push(`${s}, ${t}: a mean Ct of ${w.ct.toFixed(1)} is late. Above about 35 the amount is unreliable.`);
    }
    const L = (s, t) => { const v = (cells[s] || {})[t]; return v ? mean(v) * Math.log2(E(t)) : NaN; };
    const groups = uniq(order.map(s => groupOf[s]));
    if (control === undefined || control === "") control = groups[0];
    if (!groups.includes(control)) throw new Error(`No samples in the control group ${control}`);
    const out = [];
    for (const t of targets.filter(x => !refs.includes(x))) {
      const d = {}; // delta per sample
      for (const s of order) { const rf = refs.map(r => L(s, r)), x = L(s, t); if (Number.isFinite(x) && rf.every(Number.isFinite)) (d[groupOf[s]] = d[groupOf[s]] || []).push({ sample: s, dct: x - mean(rf) }); }
      if (!d[control]) { warn.push(`${t}: no complete sample in ${control}, so there is nothing to compare with.`); continue; }
      const base = d[control].map(x => x.dct), m0 = mean(base);
      for (const g of groups) {
        if (!d[g]) continue; const v = d[g].map(x => x.dct), dd = mean(v) - m0;
        const r = { target: t, group: g, n: v.length, dct: mean(v), sd: sd(v), ddct: dd, fold: 2 ** -dd, control: g === control, samples: d[g].map(x => ({ sample: x.sample, dct: x.dct, fold: 2 ** -(x.dct - m0) })), p: NaN, ci95: null };
        if (g !== control && v.length > 1 && base.length > 1) { try { const w = C.welchT(v, base); r.p = w.p; r.ci95 = [2 ** -w.ci95[1], 2 ** -w.ci95[0]]; } catch { /* no spread to test */ } }
        out.push(r);
      }
      if (Object.values(d).some(x => x.length < 3)) warn.push(`${t}: fewer than 3 samples in a group. Technical replicates do not count, so treat the p value and interval with care.`);
    }
    return { results: out, wells, control, groups, targets, warn: uniq(warn) };
  }
  /** Efficiency from a dilution series: amounts (any unit) against Ct. */
  function qpcrEfficiency(amounts, cts) {
    const p = amounts.map((a, i) => [Math.log10(num(a)), num(cts[i])]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
    if (uniq(p.map(x => x[0])).length < 3) throw new Error("Needs at least 3 different amounts");
    const f = C.linearFit(p.map(x => x[0]), p.map(x => x[1])); if (f.slope >= 0) throw new Error("Ct should fall as the amount rises");
    const e = 10 ** (-1 / f.slope); return { slope: f.slope, intercept: f.intercept, r2: f.r2, eff: e, percent: (e - 1) * 100, ok: e >= 1.9 && e <= 2.1 && f.r2 >= 0.98 };
  }

  /* ---------- growth curves ----------
   * mu is the steepest straight stretch of ln(OD) against time, over `win` points in a row. */
  function growth(times, ods, { blank = 0, win = 5, min = 0.01, max = Infinity } = {}) {
    const p = times.map((t, i) => [num(t), num(ods[i]) - blank]).filter(([t, y]) => Number.isFinite(t) && Number.isFinite(y)).sort((a, b) => a[0] - b[0]);
    const use = p.filter(([, y]) => y >= min && y <= max), warn = [];
    if (p.length - use.length) warn.push(`${p.length - use.length} point${p.length - use.length === 1 ? " is" : "s are"} outside the range used for the fit.`);
    win = Math.max(3, Math.min(win, use.length));
    if (use.length < 3) throw new Error("Needs at least 3 readings above the blank");
    let best = null;
    for (let i = 0; i + win <= use.length; i++) {
      const w = use.slice(i, i + win), f = C.linearFit(w.map(x => x[0]), w.map(x => Math.log(x[1])));
      if (f && (!best || f.slope > best.mu)) best = { mu: f.slope, b: f.intercept, r2: f.r2, from: w[0][0], to: w[win - 1][0], n: win };
    }
    if (!best || best.mu <= 0) throw new Error("These readings do not rise");
    const y0 = use[0][1], top = Math.max(...p.map(x => x[1])), sx = use.filter(x => x[0] >= best.from && x[0] <= best.to), mx = mean(sx.map(x => x[0]));
    const sse = sx.reduce((a, [t, y]) => a + (Math.log(y) - best.b - best.mu * t) ** 2, 0), sxx = sx.reduce((a, [t]) => a + (t - mx) ** 2, 0), se = best.n > 2 ? Math.sqrt(sse / (best.n - 2) / sxx) : NaN;
    const lag = Math.max(0, (Math.log(y0) - best.b) / best.mu - use[0][0]);
    if (best.r2 < 0.98) warn.push(`The steepest stretch is not very straight (R² ${best.r2.toFixed(3)}). Take readings closer together.`);
    if (top > 0.8 && max === Infinity) warn.push("Above an OD of about 0.4 to 0.8 most readers stop being linear. Dilute dense samples, or leave high readings out of the fit.");
    return { mu: best.mu, se, td: Math.LN2 / best.mu, r2: best.r2, from: best.from, to: best.to, n: best.n, lag, top, start: y0, line: t => Math.exp(best.b + best.mu * t), warn };
  }
  /** Doubling time from two counts. */
  function doubling(n0, n1, hours) {
    n0 = num(n0); n1 = num(n1); hours = num(hours);
    if (!(n0 > 0 && n1 > 0 && hours > 0)) throw new Error("Enter two counts and the time between them");
    if (n1 <= n0) throw new Error("The second count is not higher, so there is no doubling time");
    const d = Math.log2(n1 / n0); return { doublings: d, td: hours / d, mu: Math.LN2 * d / hours };
  }

  /* ---------- enzyme kinetics: v = Vmax S / (Km + S) ----------
   * Least squares on the curve itself, not on a double-reciprocal line, which gives small rates too much weight.
   * For any Km the best Vmax follows directly, so only Km is searched. */
  function michaelis(S, V, { enzyme } = {}) {
    const p = S.map((s, i) => [num(s), num(V[i])]).filter(([s, v]) => Number.isFinite(s) && Number.isFinite(v) && s >= 0), warn = [];
    const pos = uniq(p.filter(x => x[0] > 0).map(x => x[0])).sort((a, b) => a - b);
    if (pos.length < 3 || p.length < 4) throw new Error("Needs at least 4 readings at 3 different concentrations");
    const at = K => { let a = 0, b = 0; for (const [s, v] of p) { const x = s / (K + s); a += x * v; b += x * x; } const Vm = a / b; let q = 0; for (const [s, v] of p) q += (v - Vm * s / (K + s)) ** 2; return { Vm, q }; };
    const lo = Math.log(pos[0] / 1000), hi = Math.log(pos[pos.length - 1] * 1000), N = 400; let k = 0, bq = Infinity;
    for (let i = 0; i <= N; i++) { const q = at(Math.exp(lo + (hi - lo) * i / N)).q; if (q < bq) { bq = q; k = i; } }
    if (k === 0 || k === N) throw new Error(k ? "The rates never level off, so Km and Vmax cannot be told apart. Add higher concentrations." : "The rates are already at their maximum. Add lower concentrations.");
    let a = lo + (hi - lo) * (k - 1) / N, b = lo + (hi - lo) * (k + 1) / N; const g = (Math.sqrt(5) - 1) / 2;
    for (let i = 0; i < 90; i++) { const c = b - g * (b - a), d = a + g * (b - a); if (at(Math.exp(c)).q < at(Math.exp(d)).q) b = d; else a = c; }
    const Km = Math.exp((a + b) / 2), { Vm, q } = at(Km); if (!(Vm > 0)) throw new Error("The rates do not rise with the substrate");
    const df = p.length - 2, s2 = q / df; let A = 0, B = 0, D = 0; // J'J for (Vmax, Km)
    for (const [s] of p) { const j = s / (Km + s), h = -Vm * s / (Km + s) ** 2; A += j * j; B += j * h; D += h * h; }
    const det = A * D - B * B, seV = Math.sqrt(s2 * D / det), seK = Math.sqrt(s2 * A / det), t = C.tCritical(df), m = mean(p.map(x => x[1])), tot = p.reduce((z, x) => z + (x[1] - m) ** 2, 0);
    if (pos[pos.length - 1] < 2 * Km) warn.push("The highest concentration is under 2 × Km, so Vmax is a guess beyond your data. Try to reach 5 × Km.");
    if (pos[0] > Km) warn.push("Every concentration is above Km, so Km is poorly pinned down. Add some below it.");
    const hiV = p.filter(x => x[0] === pos[pos.length - 1]).map(x => x[1]), peak = Math.max(...pos.map(s => mean(p.filter(x => x[0] === s).map(x => x[1]))));
    if (mean(hiV) < 0.85 * peak) warn.push("The rate falls at the highest concentration. That can be substrate inhibition, which this curve does not describe.");
    if (seK / Km > 0.3) warn.push("Km is uncertain by more than 30%. More concentrations around it would help.");
    const E = num(enzyme), kcat = E > 0 ? Vm / E : NaN;
    return { Km, Vmax: Vm, seKm: seK, seVmax: seV, ciKm: [Km - t * seK, Km + t * seK], ciVmax: [Vm - t * seV, Vm + t * seV], r2: tot ? 1 - q / tot : NaN, sy: Math.sqrt(s2), df, kcat, kcatKm: kcat / Km, curve: s => Vm * s / (Km + s), warn };
  }

  /* ---------- restriction digests ----------
   * name, site, where the top strand is cut and where the bottom strand is cut, counted from the start of the site (REBASE). */
  const ENZYMES = [
    ["AatII","GACGTC",5,1], ["AccI","GTMKAC",2,4], ["AflII","CTTAAG",1,5], ["AgeI","ACCGGT",1,5], ["AluI","AGCT",2,2], ["ApaI","GGGCCC",5,1],
    ["ApaLI","GTGCAC",1,5], ["AscI","GGCGCGCC",2,6], ["AvaI","CYCGRG",1,5], ["AvrII","CCTAGG",1,5], ["BamHI","GGATCC",1,5], ["BbsI","GAAGAC",8,12],
    ["BbvCI","CCTCAGC",2,5], ["BclI","TGATCA",1,5], ["BglI","GCCNNNNNGGC",7,4], ["BglII","AGATCT",1,5], ["BsaI","GGTCTC",7,11],
    ["BseYI","CCCAGC",1,5], ["BsgI","GTGCAG",22,20], ["BsiWI","CGTACG",1,5], ["BsmBI","CGTCTC",7,11], ["BspEI","TCCGGA",1,5], ["BspHI","TCATGA",1,5],
    ["BspQI","GCTCTTC",8,11], ["BsrGI","TGTACA",1,5], ["BssHII","GCGCGC",1,5], ["BstBI","TTCGAA",2,4], ["BstEII","GGTNACC",1,6],
    ["BstXI","CCANNNNNNTGG",8,4], ["ClaI","ATCGAT",2,4], ["DpnI","GATC",2,2], ["DpnII","GATC",0,4], ["DraI","TTTAAA",3,3], ["DraIII","CACNNNGTG",6,3],
    ["EagI","CGGCCG",1,5], ["Ecl136II","GAGCTC",3,3], ["Eco53kI","GAGCTC",3,3], ["EcoO109I","RGGNCCY",2,5], ["EcoRI","GAATTC",1,5],
    ["EcoRV","GATATC",3,3], ["FseI","GGCCGGCC",6,2], ["FspI","TGCGCA",3,3], ["HaeII","RGCGCY",5,1], ["HaeIII","GGCC",2,2], ["HhaI","GCGC",3,1],
    ["HincII","GTYRAC",3,3], ["HindIII","AAGCTT",1,5], ["HinfI","GANTC",1,4], ["HpaI","GTTAAC",3,3], ["HpaII","CCGG",1,3], ["KpnI","GGTACC",5,1],
    ["MboI","GATC",0,4], ["MfeI","CAATTG",1,5], ["MluI","ACGCGT",1,5], ["MscI","TGGCCA",3,3], ["MseI","TTAA",1,3], ["MspI","CCGG",1,3],
    ["NaeI","GCCGGC",3,3], ["NarI","GGCGCC",2,4], ["NcoI","CCATGG",1,5], ["NdeI","CATATG",2,4], ["NheI","GCTAGC",1,5], ["NotI","GCGGCCGC",2,6],
    ["NruI","TCGCGA",3,3], ["NsiI","ATGCAT",5,1], ["PacI","TTAATTAA",5,3], ["PciI","ACATGT",1,5], ["PmeI","GTTTAAAC",4,4], ["PmlI","CACGTG",3,3],
    ["PsiI","TTATAA",3,3], ["PstI","CTGCAG",5,1], ["PvuI","CGATCG",4,2], ["PvuII","CAGCTG",3,3], ["RsaI","GTAC",2,2], ["SacI","GAGCTC",5,1],
    ["SacII","CCGCGG",4,2], ["SalI","GTCGAC",1,5], ["SapI","GCTCTTC",8,11], ["SbfI","CCTGCAGG",6,2], ["ScaI","AGTACT",3,3],
    ["SfiI","GGCCNNNNNGGCC",8,5], ["SmaI","CCCGGG",3,3], ["SnaBI","TACGTA",3,3], ["SpeI","ACTAGT",1,5], ["SphI","GCATGC",5,1], ["SspI","AATATT",3,3],
    ["StuI","AGGCCT",3,3], ["StyI","CCWWGG",1,5], ["SwaI","ATTTAAAT",4,4], ["TaqI","TCGA",1,3], ["XbaI","TCTAGA",1,5], ["XcmI","CCANNNNNNNNNTGG",8,7],
    ["XhoI","CTCGAG",1,5], ["XmaI","CCCGGG",1,5], ["XmnI","GAANNNNTTC",5,5], ["ZraI","GACGTC",3,3]
  ].map(([name, site, top, bottom]) => ({ name, site, top, bottom, end: top === bottom ? "blunt" : top < bottom ? "5′" : "3′", over: Math.abs(top - bottom) }));
  const IU = { A: "A", C: "C", G: "G", T: "T", U: "T", R: "AG", Y: "CT", S: "CG", W: "AT", K: "GT", M: "AC", B: "CGT", D: "AGT", H: "ACT", V: "ACG", N: "ACGT" };
  const COMP = { A: "T", C: "G", G: "C", T: "A", R: "Y", Y: "R", S: "S", W: "W", K: "M", M: "K", B: "V", V: "B", D: "H", H: "D", N: "N" };
  const rc = s => [...s].reverse().map(c => COMP[c] || "N").join("");
  const siteRe = s => new RegExp("(?=" + [...s].map(c => (IU[c].length > 1 ? "[" + IU[c] + "]" : IU[c])).join("") + ")", "g");
  /** Where one enzyme cuts: 0-based index of the base after the cut on the top strand, with the site and the overhang. */
  function cuts(seq, enz, circular = false) {
    const e = typeof enz === "string" ? ENZYMES.find(x => x.name === enz) : enz; if (!e) throw new Error(`${enz} is not in the list`);
    seq = String(seq).toUpperCase().replace(/U/g, "T"); const n = seq.length, L = e.site.length, out = [], r = rc(e.site); if (n < L) return out;
    const text = circular ? seq + seq.slice(0, L - 1) : seq;
    const add = (i, strand) => {
      let t = strand > 0 ? i + e.top : i + L - e.bottom, b = strand > 0 ? i + e.bottom : i + L - e.top;
      if (!circular && (t <= 0 || b <= 0 || t >= n || b >= n)) return; // too close to the end to cut
      const lo = Math.min(t, b), at = k => seq[((k % n) + n) % n]; let over = ""; for (let k = lo; k < Math.max(t, b); k++) over += at(k);
      out.push({ at: ((t % n) + n) % n, bottom: ((b % n) + n) % n, site: i, strand, over, end: e.end });
    };
    const scan = (site, strand) => { for (const m of text.matchAll(siteRe(site))) if (m.index < n) add(m.index, strand); };
    scan(e.site, 1); if (r !== e.site) scan(r, -1);
    return out.sort((a, b) => a.at - b.at || a.strand - b.strand);
  }
  /** One digest with one or more enzymes: fragment lengths on the top strand, longest first. */
  function digest(seq, names, circular = false) {
    seq = String(seq).toUpperCase(); const n = seq.length, at = {};
    for (const k of names) for (const c of cuts(seq, k, circular)) (at[c.at] = at[c.at] || []).push(k);
    const pos = Object.keys(at).map(Number).sort((a, b) => a - b), frag = [], piece = (from, to, len, l, r) => frag.push({ from, to, len, left: l, right: r });
    if (!pos.length) return { cuts: [], fragments: [{ from: 0, to: n, len: n, left: null, right: null }], circular, uncut: true };
    if (circular) pos.forEach((p, i) => { const q = pos[(i + 1) % pos.length], len = i + 1 < pos.length ? q - p : n - p + q; piece(p, q, len, at[p], at[q]); });
    else [0, ...pos].forEach((p, i, all) => { const q = i + 1 < all.length ? all[i + 1] : n; piece(p, q, q - p, i ? at[p] : null, i + 1 < all.length ? at[q] : null); });
    return { cuts: pos.map(p => ({ at: p, by: at[p] })), fragments: frag.sort((a, b) => b.len - a.len), circular, uncut: false };
  }
  /** Every enzyme in the list against a sequence: {name, n, at[]}. */
  const survey = (seq, circular = false) => ENZYMES.map(e => { const c = cuts(seq, e, circular); return { name: e.name, site: e.site, end: e.end, n: uniq(c.map(x => x.at)).length, at: uniq(c.map(x => x.at)) }; });
  /** Can two cut ends be joined? Same kind of end and the same overhang. */
  function compatible(a, b) {
    const A = ENZYMES.find(x => x.name === a), B = ENZYMES.find(x => x.name === b); if (!A || !B) return null;
    if (A.end === "blunt" && B.end === "blunt") return true; if (A.end !== B.end || A.over !== B.over) return false;
    const o = e => { const lo = Math.min(e.top, e.bottom), hi = Math.max(e.top, e.bottom); return hi <= e.site.length ? e.site.slice(lo, hi) : "N"; };
    const x = o(A), y = o(B); return /[^ACGT]/.test(x + y) ? null : x === y; // null: depends on the sequence
  }

  /* ---------- plate-reader files ----------
   * Finds every plate in pasted text or a CSV: a block of rows A, B, C... with one value per column (BioTek, Tecan, CLARIOstar),
   * a bare block under a row of column numbers (SpectraMax), or a list of wells with values. */
  const SIZES = { 6: [2, 3], 12: [3, 4], 24: [4, 6], 48: [6, 8], 96: [8, 12], 384: [16, 24] };
  function readCell(s) {
    s = String(s === undefined ? "" : s).trim().replace(/^"|"$/g, ""); if (!s) return null;
    if (/^(o\.?vrflw|overflow|over|\*+|#+sat|saturated|>+\s*\d*\.?\d*|<+)$/i.test(s)) return "over";
    const v = num(s); return Number.isFinite(v) ? v : undefined; // undefined: not a reading
  }
  function plateReader(text) {
    text = String(text || "").replace(/\r\n?/g, "\n"); const raw = text.split("\n"), count = c => raw.reduce((a, l) => a + l.split(c).length - 1, 0);
    const d = count("\t") ? "\t" : count(";") ? ";" : ","; let semi = d !== ","; // with ; or tabs a comma is a decimal
    const rows = raw.map(l => l.split(d).map(c => { c = c.trim().replace(/^"|"$/g, ""); return semi && /^-?\d+,\d+$/.test(c) ? c.replace(",", ".") : c; }));
    const plates = [], warn = []; let last = "";
    const make = (nr, nc, label, get) => { const values = []; let over = 0, got = 0; for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { let v = get(r, c); if (v === "over") { over++; v = null; } if (v === undefined) v = null; if (v !== null) got++; values.push(v); } plates.push({ rows: nr, cols: nc, wells: nr * nc, label, values, over, got }); };
    const letter = s => (/^[A-P]$/i.test(s || "") ? s.toUpperCase().charCodeAt(0) - 65 : -1);
    const dims = n => Object.values(SIZES).find(([, c]) => c === n);
    const header = cells => { const i = cells.findIndex((c, k) => c === "1" && cells[k + 1] === "2" && cells[k + 2] === "3"); if (i < 0) return null; let n = 1; while (cells[i + n] === String(n + 1)) n++; return dims(n) ? { col: i, n } : null; };
    for (let i = 0; i < rows.length; i++) {
      const h = header(rows[i]), text1 = rows[i].filter(Boolean);
      if (!h) { if (text1.length && text1.length <= 3 && letter(rows[i][0]) < 0 && !/^[\d.,\s:-]+$/.test(text1.join(""))) last = text1.join(" "); continue; }
      const [nr, nc] = dims(h.n), body = []; let j = i + 1, lettered = false;
      // BioTek repeats each row for every wavelength, with the letter only on the first line and the name at the end
      const L0 = h.col - 1;
      while (j < rows.length && body.length < nr * 12) {
        const c = rows[j], k = L0 >= 0 ? letter(c[L0]) : -1, vals = c.slice(h.col, h.col + nc).map(readCell);
        if (header(c)) break;
        if (vals.every(v => v === null || v === undefined)) { if (k >= 0) { body.push({ k, vals, tail: "" }); lettered = true; j++; continue; } break; }
        if (vals.some(v => v === undefined)) break;
        if (k >= 0) lettered = true; body.push({ k, vals, tail: (c[h.col + nc] || "").trim() }); j++;
      }
      if (!body.length) continue;
      if (lettered) {
        const layers = []; let row = -1, layer = 0;
        for (const b of body) { if (b.k >= 0) { row = b.k; layer = 0; } else layer++; (layers[layer] = layers[layer] || { tail: "", at: {} }).at[row] = b.vals; if (b.tail) layers[layer].tail = b.tail; }
        layers.forEach(l => make(nr, nc, l.tail || last, (r, c) => (l.at[r] ? l.at[r][c] : null)));
      } else for (let s = 0; s + nr <= body.length; s += nr) make(nr, nc, last, (r, c) => body[s + r].vals[c]);
      last = ""; i = j - 1;
    }
    if (!plates.length) { // a list: some column holds well names, the columns after it hold readings
      for (let c = 0; c < 8 && !plates.length; c++) {
        const W = rows.map(r => /^([A-P])0?(\d{1,2})$/i.exec(r[c] || "")), hits = W.filter(Boolean); if (hits.length < 3) continue;
        const mr = Math.max(...hits.map(m => letter(m[1]))) + 1, mc = Math.max(...hits.map(m => +m[2])), size = Object.values(SIZES).find(([r, k]) => mr <= r && mc <= k); if (!size) continue;
        const first = W.findIndex(Boolean), head = first ? rows[first - 1] : [], width = Math.max(...rows.map(r => r.length));
        for (let v = c + 1; v < width; v++) {
          const at = {}; let good = 0, bad = 0;
          W.forEach((m, i) => { if (!m) return; const x = readCell(rows[i][v]); if (x === undefined) bad++; else { if (x !== null) good++; at[letter(m[1]) + "," + (+m[2] - 1)] = x; } });
          if (good >= 3 && !bad) make(size[0], size[1], head[v] || "", (r, k) => at[r + "," + k]);
        }
      }
    }
    if (!plates.length) throw new Error("No plate found. Paste the block with column numbers across the top and rows A, B, C, or a list with a well column.");
    const over = plates.reduce((a, p) => a + p.over, 0); if (over) warn.push(`${over} well${over === 1 ? " is" : "s are"} above the reader's range and left empty.`);
    return { plates, warn };
  }

  root.BenchAssays = { qpcr, qpcrEfficiency, growth, doubling, michaelis, ENZYMES, cuts, digest, survey, compatible, plateReader };
})(typeof window !== "undefined" ? window : globalThis);


/* ===== engine: docs/js/calc.js ===== */
/* BenchSide calculation engine (BenchCalc): exact rational arithmetic, complex numbers, matrices, vectors, a real
 * precedence parser, calculus, equation solving, statistics and number formats. No DOM access; shared by the
 * Calculator screen, the assistant's calculate tool and the tests. window.BenchCalc (or globalThis.BenchCalc). */
(function (root) {
  "use strict";

  /* ================= errors ================= */
  class CalcError extends Error {
    constructor(kind, msg, pos) { super(msg); this.name = "CalcError"; this.kind = kind; this.pos = pos; }
    get label() { return ({ syntax: "Syntax ERROR", math: "Math ERROR", dim: "Dimension ERROR", arg: "Argument ERROR", var: "Variable ERROR", range: "Range ERROR" })[this.kind] || "ERROR"; }
  }
  const MATH = (m, p) => new CalcError("math", m, p);
  const SYN = (m, p) => new CalcError("syntax", m, p);
  const DIM = (m, p) => new CalcError("dim", m, p);
  const ARG = (m, p) => new CalcError("arg", m, p);
  const VAR = (m, p) => new CalcError("var", m, p);

  /* ================= exact rationals (BigInt) ================= */
  const LIMBITS = 16384n;
  const BIG = 1n << LIMBITS;
  const absB = a => (a < 0n ? -a : a);
  function gcdB(a, b) { a = absB(a); b = absB(b); while (b) { const t = a % b; a = b; b = t; } return a; }
  function bitLen(a) { a = absB(a); return a === 0n ? 0 : a.toString(2).length; }
  class Q { constructor(n, d) { this.n = n; this.d = d; } }
  function qToNum(q) {
    const { n, d } = q;
    if (d === 1n) return Number(n);
    const ln = bitLen(n), ld = bitLen(d);
    if (ln < 1000 && ld < 1000) return Number(n) / Number(d);
    const sh = BigInt(Math.max(ln, ld) - 900);
    const dd = d >> sh; if (dd === 0n) return n < 0n ? -Infinity : Infinity;
    return Number(n >> sh) / Number(dd);
  }
  function mkQ(n, d = 1n) {
    if (d === 0n) throw MATH("Division by zero");
    if (d < 0n) { n = -n; d = -d; }
    if (d !== 1n && n !== 0n) { const g = gcdB(n, d); if (g > 1n) { n /= g; d /= g; } } else if (n === 0n) d = 1n;
    if (n > BIG || n < -BIG || d > BIG) return qToNum(new Q(n, d));
    return new Q(n, d);
  }
  const isQ = x => x instanceof Q;
  const qInt = n => new Q(BigInt(n), 1n);
  const ZERO = qInt(0), ONE = qInt(1);
  const isInt = x => (x instanceof Q ? x.d === 1n : Number.isInteger(x));
  const toNum = x => (x instanceof Q ? qToNum(x) : x);
  const sgn = x => (x instanceof Q ? (x.n > 0n ? 1 : x.n < 0n ? -1 : 0) : Math.sign(x));
  const isZero = x => (x instanceof Q ? x.n === 0n : x === 0);

  /* decimal text -> exact rational (falls back to a float when the exponent is silly) */
  function parseDecimal(txt) {
    const m = /^(\d*)(?:\.(\d*))?(?:[eEᴇ]([+-]?\d+))?$/.exec(txt);
    if (!m) throw SYN("Bad number");
    const ip = m[1] || "", fp = m[2] || "", ex = m[3] ? parseInt(m[3], 10) : 0;
    if (!ip && !fp) throw SYN("Bad number");
    if (Math.abs(ex) > 400) return Number(txt.replace("ᴇ", "e"));
    let n = BigInt((ip + fp) || "0"); let e = ex - fp.length;
    if (e >= 0) return mkQ(n * 10n ** BigInt(e));
    return mkQ(n, 10n ** BigInt(-e));
  }
  function bigRoot(n, k) { // floor of the k-th root of a non-negative BigInt
    if (n < 2n) return n;
    const kb = BigInt(k);
    let x = 1n << BigInt(Math.ceil(bitLen(n) / k));
    for (;;) { const y = ((kb - 1n) * x + n / x ** (kb - 1n)) / kb; if (y >= x) return x; x = y; }
  }
  function exactRoot(q, k) { // exact k-th root of a rational, or null
    if (k < 1 || !Number.isInteger(k)) return null;
    let neg = q.n < 0n;
    if (neg && k % 2 === 0) return null;
    const an = absB(q.n);
    const rn = bigRoot(an, k); if (rn ** BigInt(k) !== an) return null;
    const rd = bigRoot(q.d, k); if (rd ** BigInt(k) !== q.d) return null;
    return new Q(neg ? -rn : rn, rd);
  }

  /* ---- arithmetic on reals (Q or number) ---- */
  const bad = v => { if (typeof v === "number" && !isFinite(v)) throw MATH(Number.isNaN(v) ? "Result is not a number" : "Result is too large"); return v; };
  function radd(a, b) { if (a instanceof Q) { if (b instanceof Q) return mkQ(a.n * b.d + b.n * a.d, a.d * b.d); return bad(qToNum(a) + b); } if (b instanceof Q) return bad(a + qToNum(b)); return bad(a + b); }
  function rsub(a, b) { if (a instanceof Q) { if (b instanceof Q) return mkQ(a.n * b.d - b.n * a.d, a.d * b.d); return bad(qToNum(a) - b); } if (b instanceof Q) return bad(a - qToNum(b)); return bad(a - b); }
  function rmul(a, b) { if (a instanceof Q) { if (b instanceof Q) return mkQ(a.n * b.n, a.d * b.d); return bad(qToNum(a) * b); } if (b instanceof Q) return bad(a * qToNum(b)); return bad(a * b); }
  function rdiv(a, b) {
    if (isZero(b)) throw MATH("Division by zero");
    if (a instanceof Q) { if (b instanceof Q) return mkQ(a.n * b.d, a.d * b.n); return bad(qToNum(a) / b); }
    if (b instanceof Q) return bad(a / qToNum(b)); return bad(a / b);
  }
  const rneg = a => (a instanceof Q ? new Q(-a.n, a.d) : -a);
  const rabs = a => (a instanceof Q ? new Q(absB(a.n), a.d) : Math.abs(a));
  function rcmp(a, b) { if (a instanceof Q && b instanceof Q) { const l = a.n * b.d, r = b.n * a.d; return l < r ? -1 : l > r ? 1 : 0; } const x = toNum(a), y = toNum(b); return x < y ? -1 : x > y ? 1 : 0; }
  function floorQ(q) { let f = q.n / q.d; if (q.n < 0n && f * q.d !== q.n) f -= 1n; return f; }
  /* a float that is an integer to within rounding noise becomes an exact integer again */
  function snap(v) {
    if (typeof v !== "number" || !isFinite(v)) return v;
    if (Math.abs(v) < 1e15) { const r = Math.round(v); if (r === v) return mkQ(BigInt(r)); if (r === 0) return v; if (Math.abs(v - r) <= 6 * 2.220446049250313e-16 * Math.max(1, Math.abs(v))) return mkQ(BigInt(r)); }
    return v;
  }
  function rpowInt(a, e) { // a Q, e BigInt-able integer
    const E = BigInt(e);
    if (E === 0n) return ONE;
    if (a.n === 0n) { if (E < 0n) throw MATH("Division by zero"); return ZERO; }
    const ae = absB(E);
    if (BigInt(bitLen(a.n) + bitLen(a.d)) * ae > LIMBITS * 2n) return Math.pow(qToNum(a), Number(E));
    const n = a.n ** ae, d = a.d ** ae;
    return E > 0n ? mkQ(n, d) : mkQ(d, n);
  }
  function rpow(a, b) { // real ^ real. Returns real, or null when the answer would be complex
    if (b instanceof Q && b.d === 1n && a instanceof Q) return rpowInt(a, b.n);
    if (a instanceof Q && b instanceof Q) {
      if (a.n === 0n) { if (b.n < 0n) throw MATH("Division by zero"); return ZERO; }
      if (b.d < 1000000n) {
        const k = Number(b.d), r = exactRoot(a.n < 0n && k % 2 === 1 ? a : (a.n < 0n ? new Q(-a.n, a.d) : a), k);
        if (r && !(a.n < 0n && k % 2 === 0)) return rpowInt(r, b.n);
      }
    }
    const x = toNum(a), y = toNum(b);
    if (x === 0) { if (y < 0) throw MATH("Division by zero"); return y === 0 ? ONE : ZERO; }
    if (x < 0) {
      if (Number.isInteger(y)) return bad(Math.pow(x, y));
      if (b instanceof Q && b.d % 2n === 1n) { const r = Math.pow(-x, y); return bad(b.n % 2n === 0n ? r : -r); }
      return null;
    }
    return bad(Math.pow(x, y));
  }
  function rsqrt(a) { // null for negative
    if (a instanceof Q) { if (a.n < 0n) return null; const r = exactRoot(a, 2); if (r) return r; }
    const x = toNum(a); if (x < 0) return null; return Math.sqrt(x);
  }

  /* ================= complex numbers (float parts) ================= */
  class Cx { constructor(re, im) { this.re = re; this.im = im; } }
  const isCx = x => x instanceof Cx;
  const cx = (re, im) => new Cx(re, im);
  function cleanC(z) {
    let { re, im } = z; const m = Math.max(Math.abs(re), Math.abs(im));
    if (m === 0) return 0;
    if (Math.abs(im) <= 1e-14 * m) return re; // callers drop the imaginary part
    if (Math.abs(re) <= 1e-14 * m) re = 0;
    return new Cx(re, im);
  }
  const normC = z => { const c = cleanC(z); return c instanceof Cx ? c : snap(c); };
  const toC = x => (x instanceof Cx ? x : new Cx(toNum(x), 0));
  const cadd = (a, b) => new Cx(a.re + b.re, a.im + b.im);
  const csub = (a, b) => new Cx(a.re - b.re, a.im - b.im);
  const cmul = (a, b) => new Cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  function cdiv(a, b) {
    const d = b.re * b.re + b.im * b.im; if (d === 0) throw MATH("Division by zero");
    return new Cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  }
  const cabs = a => Math.hypot(a.re, a.im);
  const carg = a => Math.atan2(a.im, a.re);
  const cexp = a => { const e = Math.exp(a.re); return new Cx(e * Math.cos(a.im), e * Math.sin(a.im)); };
  const clog = a => { if (a.re === 0 && a.im === 0) throw MATH("ln(0) is undefined"); return new Cx(Math.log(cabs(a)), carg(a)); };
  function csqrt(a) { const r = cabs(a); const re = Math.sqrt((r + a.re) / 2); let im = Math.sqrt(Math.max(0, (r - a.re) / 2)); if (a.im < 0) im = -im; return new Cx(re, im); }
  function cpow(a, b) {
    if (a.re === 0 && a.im === 0) { if (b.re > 0) return new Cx(0, 0); if (b.re === 0 && b.im === 0) return new Cx(1, 0); throw MATH("Division by zero"); }
    return cexp(cmul(b, clog(a)));
  }
  const csin = a => new Cx(Math.sin(a.re) * Math.cosh(a.im), Math.cos(a.re) * Math.sinh(a.im));
  const ccos = a => new Cx(Math.cos(a.re) * Math.cosh(a.im), -Math.sin(a.re) * Math.sinh(a.im));
  const csinh = a => new Cx(Math.sinh(a.re) * Math.cos(a.im), Math.cosh(a.re) * Math.sin(a.im));
  const ccosh = a => new Cx(Math.cosh(a.re) * Math.cos(a.im), Math.sinh(a.re) * Math.sin(a.im));
  const ctan = a => cdiv(csin(a), ccos(a));
  const ctanh = a => cdiv(csinh(a), ccosh(a));
  const CI = new Cx(0, 1);
  const casin = a => { const w = clog(cadd(cmul(CI, a), csqrt(csub(new Cx(1, 0), cmul(a, a))))); return new Cx(w.im, -w.re); };
  const cacos = a => { const s = casin(a); return new Cx(Math.PI / 2 - s.re, -s.im); };
  const catan = a => { const w = clog(cdiv(cadd(new Cx(1, 0), cmul(CI, a)), csub(new Cx(1, 0), cmul(CI, a)))); return new Cx(w.im / 2, -w.re / 2); };
  const casinh = a => clog(cadd(a, csqrt(cadd(cmul(a, a), new Cx(1, 0)))));
  const cacosh = a => clog(cadd(a, cmul(csqrt(cadd(a, new Cx(1, 0))), csqrt(csub(a, new Cx(1, 0))))));
  const catanh = a => { const w = clog(cdiv(cadd(new Cx(1, 0), a), csub(new Cx(1, 0), a))); return new Cx(w.re / 2, w.im / 2); };

  /* ================= special functions ================= */
  const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function gammaFn(x) {
    if (Number.isInteger(x)) { if (x <= 0) throw MATH("Γ is undefined at zero and negative integers"); if (x < 171) { let r = 1; for (let k = 2; k < x; k++) r *= k; return r; } return Infinity; }
    if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gammaFn(1 - x));
    x -= 1; let a = LG[0]; const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += LG[i] / (x + i);
    return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
  }
  function lgamma(x) {
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    x -= 1; let a = LG[0]; const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += LG[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  function gammaCF(a, x) { // upper regularised incomplete gamma by continued fraction (x >= a + 1)
    const gln = lgamma(a); let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
    for (let i = 1; i < 1000; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-16) break; }
    return Math.exp(-x + a * Math.log(x) - gln) * h;
  }
  function gammaSer(a, x) { // lower regularised incomplete gamma by series (x < a + 1)
    const gln = lgamma(a); let ap = a, sum = 1 / a, del = sum;
    for (let n = 0; n < 2000; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-16) break; }
    return sum * Math.exp(-x + a * Math.log(x) - gln);
  }
  function gammaP(a, x) { if (x <= 0) return 0; if (!isFinite(x)) return 1; return x < a + 1 ? gammaSer(a, x) : 1 - gammaCF(a, x); }
  function gammaQ(a, x) { if (x <= 0) return 1; if (!isFinite(x)) return 0; return x < a + 1 ? 1 - gammaSer(a, x) : gammaCF(a, x); }
  function betaI(x, a, b) { // regularised incomplete beta
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    const cf = (x, a, b) => {
      let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d;
      for (let m = 1; m <= 1000; m++) {
        const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
        d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
        d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del;
        if (Math.abs(del - 1) < 1e-16) break;
      }
      return h;
    };
    return x < (a + 1) / (a + b + 2) ? bt * cf(x, a, b) / a : 1 - bt * cf(1 - x, b, a) / b;
  }
  function erfc(x) { if (x === 0) return 1; if (!isFinite(x)) return x > 0 ? 0 : 2; return x > 0 ? gammaQ(0.5, x * x) : 2 - gammaQ(0.5, x * x); }
  const erf = x => (x === 0 ? 0 : x > 0 ? gammaP(0.5, x * x) : -gammaP(0.5, x * x));
  const normCdf = z => 0.5 * erfc(-z / Math.SQRT2);
  const normPdf = z => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  function normInv(p) {
    if (!(p > 0 && p < 1)) { if (p === 0) return -Infinity; if (p === 1) return Infinity; throw MATH("Probability must be between 0 and 1"); }
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    let x;
    if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else if (p > 1 - 0.02425) { const q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else { const q = p - 0.5, r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
    for (let i = 0; i < 3; i++) { const e = normCdf(x) - p, u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2); x -= u / (1 + x * u / 2); }
    return x;
  }
  const tCdf = (t, df) => { const x = df / (df + t * t); const p = 0.5 * betaI(x, df / 2, 0.5); return t > 0 ? 1 - p : p; };
  const chi2Cdf = (x, df) => gammaP(df / 2, x / 2);
  const fCdf = (x, d1, d2) => (x <= 0 ? 0 : betaI(d1 * x / (d1 * x + d2), d1 / 2, d2 / 2));
  function bisectInv(cdf, p, lo, hi) { // monotone increasing cdf
    if (!(p > 0 && p < 1)) throw MATH("Probability must be between 0 and 1");
    let a = lo, b = hi; while (cdf(b) < p && b < 1e300) b *= 2; while (cdf(a) > p && a > -1e300) a = a < 0 ? a * 2 : a - 1;
    for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (cdf(m) < p) a = m; else b = m; if (Math.abs(b - a) <= 1e-15 * Math.max(1, Math.abs(m))) break; }
    return (a + b) / 2;
  }
  function logChoose(n, k) { return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1); }
  const binomPdf = (n, p, k) => (k < 0 || k > n ? 0 : p === 0 ? (k === 0 ? 1 : 0) : p === 1 ? (k === n ? 1 : 0) : Math.exp(logChoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p)));
  const binomCdf = (n, p, k) => (k < 0 ? 0 : k >= n ? 1 : betaI(1 - p, n - k, k + 1));
  const poisPdf = (mu, k) => (k < 0 ? 0 : Math.exp(-mu + k * Math.log(mu) - lgamma(k + 1)));
  const poisCdf = (mu, k) => (k < 0 ? 0 : gammaQ(k + 1, mu));

  /* ================= integer number theory (BigInt) ================= */
  function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; e >>= 1n; b = b * b % m; } return r; }
  function isPrimeB(n) {
    if (n < 2n) return false;
    for (const p of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]) { if (n === p) return true; if (n % p === 0n) return false; }
    let d = n - 1n, s = 0; while (d % 2n === 0n) { d /= 2n; s++; }
    for (const a of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]) {
      let x = modPow(a, d, n); if (x === 1n || x === n - 1n) continue;
      let comp = true; for (let i = 1; i < s; i++) { x = x * x % n; if (x === n - 1n) { comp = false; break; } }
      if (comp) return false;
    }
    return true;
  }
  function factorB(n) { // sorted list of prime factors
    const out = []; if (n < 2n) return out;
    for (const p of [2n, 3n, 5n]) while (n % p === 0n) { out.push(p); n /= p; }
    for (let p = 7n; p < 100000n && p * p <= n; p += 2n) while (n % p === 0n) { out.push(p); n /= p; }
    const rec = m => {
      if (m === 1n) return; if (isPrimeB(m)) { out.push(m); return; }
      let c = 1n; for (;;) { let x = 2n, y = 2n, d = 1n; const f = v => (v * v + c) % m; let it = 0; while (d === 1n && it++ < 2000000) { x = f(x); y = f(f(y)); d = gcdB(absB(x - y), m); } if (d !== 1n && d !== m) { rec(d); rec(m / d); return; } c++; if (c > 50n) throw MATH("Number is too large to factor"); }
    };
    rec(n); return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  }
  function factorialB(n) { let r = 1n; for (let k = 2n; k <= n; k++) r *= k; return r; }

  /* ================= number formatting ================= */
  const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
  const sup = n => String(n).replace(/[0-9-]/g, c => SUP[c]);
  const MINUS = "−";
  const neg = s => (s[0] === "-" ? MINUS + s.slice(1) : s);
  function expParts(v, sig) { // [mantissa digits string (no dot), exponent] for |v| rounded to `sig` significant digits
    const s = Math.abs(v).toExponential(sig - 1); const [m, e] = s.split("e"); return [m.replace(".", ""), parseInt(e, 10)];
  }
  function plainFromParts(digits, exp) { // digits like "12345", value = 1.2345 × 10^exp
    let s;
    if (exp >= digits.length - 1) s = digits + "0".repeat(exp - digits.length + 1);
    else if (exp >= 0) s = digits.slice(0, exp + 1) + "." + digits.slice(exp + 1);
    else s = "0." + "0".repeat(-exp - 1) + digits;
    if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s;
  }
  function trimDigits(d) { return d.replace(/0+$/, "") || "0"; }
  function decFmt(v, f) { // a JS number to display text (no exact forms)
    f = f || {};
    if (v === 0) return f.mode === "fix" ? (0).toFixed(f.digits || 0) : "0";
    const sign = v < 0 ? "-" : "";
    const mode = f.mode || "auto", nd = f.digits;
    if (mode === "fix") {
      const n = Math.min(9, Math.max(0, nd | 0)); const [dg, ex] = expParts(v, 12);
      if (ex >= 15) return neg(sign + plainFromParts(dg, ex));
      const r = Math.abs(Number(plainFromParts(dg, ex))).toFixed(n); return neg((Number(r) === 0 ? "" : sign) + r);
    }
    if (mode === "sci") {
      const n = Math.min(10, Math.max(1, nd || 10)); const [dg, ex] = expParts(v, n); const m = dg.length > 1 ? dg[0] + "." + dg.slice(1) : dg;
      return neg(sign + m + "×10" + sup(ex));
    }
    if (mode === "eng") {
      const [dg, ex0] = expParts(v, nd > 0 ? Math.min(12, nd) : 12); const ex = Math.floor(ex0 / 3) * 3, sh = ex0 - ex; const d = trimDigits(dg);
      const padded = d.padEnd(sh + 1, "0"); const ip = padded.slice(0, sh + 1), fp = padded.slice(sh + 1);
      return neg(sign + ip + (fp ? "." + fp : "") + "×10" + sup(ex));
    }
    const [dg, ex] = expParts(v, 12), d = trimDigits(dg);
    const lowT = mode === "norm1" ? -2 : mode === "norm2" ? -9 : -6, hiT = mode === "auto" ? 12 : 10;
    if (ex >= hiT || ex < lowT) { const m = d.length > 1 ? d[0] + "." + d.slice(1) : d; return neg(sign + m + "×10" + sup(ex)); }
    return neg(sign + plainFromParts(d, ex));
  }
  function bigDecFmt(n, f) { // an integer BigInt too big for a double, as scientific text
    const s = absB(n).toString(), ex = s.length - 1;
    const d = BigInt(s.slice(0, 13)) ; let m = s.slice(0, 12); if (s.length > 12 && s[12] >= "5") m = (BigInt(m) + 1n).toString();
    if (m.length > 12) m = m.slice(0, 12);
    m = trimDigits(m); return (n < 0n ? MINUS : "") + (m.length > 1 ? m[0] + "." + m.slice(1) : m) + "×10" + sup(ex);
  }

  /* continued-fraction rational approximation: smallest p/q within a relative tolerance */
  function ratApprox(v, maxDen, tol) {
    const a = Math.abs(v); let h1 = 1, h0 = 0, k1 = 0, k0 = 1, x = a;
    for (let i = 0; i < 40; i++) {
      const ai = Math.floor(x); const h2 = ai * h1 + h0, k2 = ai * k1 + k0;
      if (k2 > maxDen) return null;
      h0 = h1; h1 = h2; k0 = k1; k1 = k2;
      if (Math.abs(a - h1 / k1) <= tol * a) return [v < 0 ? -h1 : h1, k1];
      const fr = x - ai; if (fr < 1e-15) return null; x = 1 / fr;
    }
    return null;
  }
  function squareFree(n) { // n = s^2 * m with m square-free
    let s = 1, m = n; for (let p = 2; p * p <= m; p++) { while (m % (p * p) === 0) { m /= p * p; s *= p; } } return [s, m];
  }
  const fracTxt = (p, q) => (q === 1 ? String(Math.abs(p)) : Math.abs(p) + "/" + q);
  function identify(v) { // an exact-looking form for a float, or null
    if (!isFinite(v) || v === 0) return null;
    const s = v < 0 ? MINUS : "", a = Math.abs(v);
    const tol = 2e-13;
    let r = ratApprox(v, 1000, tol);
    if (r) return r[1] === 1 ? null : { text: s + fracTxt(r[0], r[1]), kind: "frac" };
    r = ratApprox(v / Math.PI, 360, tol);
    if (r) { const [p, q] = r; const co = Math.abs(p) === 1 ? "" : String(Math.abs(p)); return { text: s + (q === 1 ? co + "π" : co + "π/" + q), kind: "pi" }; }
    r = ratApprox(v * v, 2000, 1e-12);
    if (r && r[0] < 3e6) {
      const [p, q] = r; const [sf, m] = squareFree(p * q); if (m > 1 || sf !== 1) {
        if (m === 1) return null;
        const g = gcdB(BigInt(sf), BigInt(q)); const sf2 = sf / Number(g), q2 = q / Number(g);
        if (m > 5000 || sf2 > 999 || q2 > 999) return null; const co = sf2 === 1 ? "" : String(sf2); return { text: s + (q2 === 1 ? co + "√" + m : co + "√" + m + "/" + q2), kind: "surd" };
      }
    }
    if (a > 1e-3 && a < 1e3) {
      const SF = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23, 26, 29, 30], par = (t, q) => (q === 1 ? t : "(" + t + ")/" + q), co = (k, m) => (k === 1 ? "" : k) + "√" + m;
      for (const q of [1, 2, 3, 4, 5, 6, 8, 10, 12]) for (const m of SF) for (let b = 1; b <= 6; b++) for (const sg of [1, -1]) {
        const B0 = sg * b * Math.sqrt(m), p = v * q - B0, r0 = Math.round(p);
        if (r0 !== 0 && Math.abs(r0) < 100 && Math.abs(p - r0) < 4e-15 * Math.max(4, Math.abs(p), Math.abs(B0))) return { text: par((r0 < 0 ? MINUS : "") + Math.abs(r0) + (sg < 0 ? MINUS : "+") + co(b, m), q), kind: "surd" };
        if (Math.abs(p) > 1e-9 && Math.abs(p) < 40) { const w = p * p, w0 = Math.round(w); if (Math.abs(w - w0) < 8e-15 * Math.max(4, w, m * b * b)) { const [c, d] = squareFree(w0); if (d > 1 && d !== m && c <= 6 && d <= 30 && d < m) return { text: par((p < 0 ? (sg < 0 ? MINUS + co(c, d) + MINUS + co(b, m) : co(b, m) + MINUS + co(c, d)) : co(c, d) + (sg < 0 ? MINUS : "+") + co(b, m)), q), kind: "surd" }; } }
      }
    }
    return null;
  }

  const CORE = {
    CalcError, MATH, SYN, DIM, ARG, VAR, Q, mkQ, qInt, ZERO, ONE, isQ, isInt, toNum, qToNum, sgn, isZero, parseDecimal, exactRoot, bigRoot, gcdB, absB, bitLen,
    radd, rsub, rmul, rdiv, rneg, rabs, rcmp, rpow, rpowInt, rsqrt, floorQ, snap, bad,
    Cx, isCx, cx, cleanC, normC, toC, cadd, csub, cmul, cdiv, cabs, carg, cexp, clog, csqrt, cpow, csin, ccos, ctan, csinh, ccosh, ctanh, casin, cacos, catan, casinh, cacosh, catanh,
    gammaFn, lgamma, gammaP, gammaQ, betaI, erf, erfc, normCdf, normPdf, normInv, tCdf, chi2Cdf, fCdf, bisectInv, binomPdf, binomCdf, poisPdf, poisCdf,
    isPrimeB, factorB, factorialB, modPow, sup, MINUS, decFmt, bigDecFmt, identify, ratApprox, squareFree, fracTxt, trimDigits, plainFromParts
  };
  root.BenchCalc = { core: CORE, CalcError };
})(typeof window !== "undefined" ? window : globalThis);
/* ---- tokenizer and parser (loaded after the numeric core) ---- */
(function (root) {
  "use strict";
  const B = root.BenchCalc, C = B.core, { SYN, parseDecimal } = C;

  const FUNCS = ("coth sech csch acoth asech acsch sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh sec csc cot asec acsc acot " +
    "sqrt cbrt root exp ln log log2 lg abs sign floor ceil round trunc int integ frac gamma fact " +
    "min max sum mean median stdev stdevp var varp prod count gcd lcm mod quot nPr nCr isprime factor nextprime " +
    "Pol Rec conj arg Re Im polar RanInt rand randn " +
    "det trn transpose identity ref rref rank trace eigval norm dot cross angle unit inv " +
    "erf erfc normpdf normcdf normrange invnorm binompdf binomcdf binominv poissonpdf poissoncdf tcdf tinv chi2cdf chi2inv fcdf finv " +
    "diff diff2 nsum nprod lim solve solveall roots hypot atan2 degrees radians round f g").split(" ");
  const CONSTS = "pi e i inf NA kB Rgas Fcon hP hbar cL mu0 eps0 qe me mp mn amu g0 Gn sigSB atm".split(" ");
  const STATS = "xbar ybar sigx sigy sx sy sumx sumx2 sumy sumy2 sumxy statn minx maxx miny maxy q1 med q3 regA regB regC regR regR2".split(" ");
  const WORDS = { nPr: "kw", nCr: "kw", mod: "kw", divR: "kw", and: "kw", or: "kw", xor: "kw", xnor: "kw", not: "fn", neg: "fn", shl: "kw", shr: "kw" };
  const SPECIAL = new Set(["diff", "diff2", "nsum", "nprod", "int", "integ", "lim", "solve", "solveall"]);
  // multi-char reserved words, longest first
  const RES = {};
  FUNCS.forEach(n => (RES[n] = "fn")); CONSTS.forEach(n => (RES[n] = "const")); STATS.forEach(n => (RES[n] = "stat"));
  Object.assign(RES, WORDS);
  RES.int = "fn"; RES.integ = "fn"; RES.Ans = "ans"; RES.PreAns = "ans"; RES["Ran#"] = "fn";
  ["A", "B", "C", "D", "E", "F"].forEach(l => { RES["Mat" + l] = "mat"; RES["Vct" + l] = "vec"; });
  RES.MatAns = "mat"; RES.VctAns = "vec";
  // unicode / alias spellings -> canonical names
  const ALIAS = { "x̄": "xbar", "ȳ": "ybar", "σx": "sigx", "σy": "sigy", "Σx²": "sumx2", "Σy²": "sumy2", "Σxy": "sumxy", "Σx": "sumx", "Σy": "sumy", "d²/dx²": "diff2", "d/dx": "diff", "Σ": "nsum", "Π": "nprod", "∫": "integ", "∞": "inf", "π": "pi",
    "log₂": "log2", "log₁₀": "log", "√": "sqrt", "∛": "cbrt", "sin⁻¹": "asin", "cos⁻¹": "acos", "tan⁻¹": "atan", "sinh⁻¹": "asinh", "cosh⁻¹": "acosh", "tanh⁻¹": "atanh", "Ran#": "rand" };
  const NAMES = Object.keys(RES).concat(Object.keys(ALIAS)).sort((a, b) => b.length - a.length);
  const LOWER = {}; Object.keys(RES).forEach(n => { if (n.length > 2 && (RES[n] === "fn" || n === "Ans" || n === "PreAns")) LOWER[n.toLowerCase()] = n; });
  LOWER.pi = "pi"; LOWER.ans = "Ans"; LOWER.preans = "PreAns"; LOWER.ncr = "nCr"; LOWER.npr = "nPr"; LOWER.pol = "Pol"; LOWER.rec = "Rec";

  function tokenize(src, base) {
    base = base || 10;
    const s = String(src), out = []; let i = 0;
    const isDigit = c => c >= "0" && c <= "9";
    const hexOk = c => /[0-9A-Fa-f]/.test(c);
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      const pos = i;
      if (base !== 10) { // BASE-N: only digits of the base
        const kwm = /^(xnor|xor|and|not|neg|shl|shr|or)(?![A-Za-z])/i.exec(s.slice(i));
        if (kwm) { out.push(mkId(kwm[1].toLowerCase(), pos, i + kwm[1].length)); i += kwm[1].length; continue; }
        if (hexOk(ch) && (base === 16 || isDigit(ch))) {
          let j = i; const ok = base === 16 ? hexOk : isDigit; while (j < s.length && ok(s[j])) j++;
          const txt = s.slice(i, j);
          for (const d of txt) if (parseInt(d, 16) >= base) throw SYN("Digit " + d + " is not valid in base " + base, pos);
          const v = BigInt((base === 16 ? "0x" : base === 8 ? "0o" : "0b") + txt);
          out.push({ t: "num", v: C.mkQ(v), pos, end: j }); i = j; continue;
        }
      }
      if (isDigit(ch) || (ch === "." && isDigit(s[i + 1] || ""))) {
        let m = /^\d*\.?\d*/.exec(s.slice(i))[0]; let j = i + m.length;
        const ex = /^[eEᴇ][+-]?\d+/.exec(s.slice(j));
        if (ex && !(ex[0][0] === "e" && /^[eE][+-]?\d+[a-zA-Z]/.test(s.slice(j)) && false)) { m += ex[0].replace(/^[eEᴇ]/, "e").replace("−", "-"); j += ex[0].length; }
        if (m === ".") throw SYN("Stray “.”", pos);
        if (s[j] === "." ) throw SYN("A number cannot have two decimal points", j);
        const raw = m;
        out.push({ t: "num", v: parseDecimal(raw), f: Number(raw), pos, end: j }); i = j; continue;
      }
      if (/[A-Za-z_σΣΠ∫∛√πȳ]/.test(ch) || (ch === "d" ) || ch === "x") {
        let hit = null;
        if (/[A-Za-z]/.test(ch)) {
          const run = /^[A-Za-z]+/.exec(s.slice(i))[0];
          if (run.length >= 3 && s[i + run.length] === "(") {
            const lw = run.toLowerCase(); const known = NAMES.some(n => n.length > 1 && lw.includes(n.toLowerCase())) || Object.keys(LOWER).some(k => lw.includes(k));
            if (!known) throw SYN("Unknown function “" + run + "”", pos);
          }
        }
        for (const n of NAMES) { if (s.startsWith(n, i)) { hit = n; break; } }
        if (hit && (hit === "Σ" || hit === "Π" || hit === "∫")) { if (s[i + 1] !== "(") { hit = hit === "Σ" ? null : null; } }
        if (!hit) { const m = /^[A-Za-z]+/.exec(s.slice(i)); if (m) { const lw = m[0].toLowerCase(); for (const k of Object.keys(LOWER)) if (lw.startsWith(k)) { hit = LOWER[k]; i = i; var len = k.length; break; } if (hit) { out.push(mkId(hit, pos, i + len)); i += len; continue; } } }
        if (hit) {
          const name = ALIAS[hit] || hit; const end = i + hit.length;
          if (hit === "√" || hit === "∛") out.push({ t: "op", v: hit, pos, end });
          else out.push(mkId(name, pos, end));
          i = end; continue;
        }
        if (/[A-Za-z]/.test(ch)) {
          out.push({ t: "id", v: ch, kind: "var", pos, end: i + 1 }); i++; continue;
        }
      }
      if (s.startsWith("->", i)) { out.push({ t: "op", v: "→", pos, end: i + 2 }); i += 2; continue; }
      if (s.startsWith("⁻¹", i)) { out.push({ t: "op", v: "inv", pos, end: i + 2 }); i += 2; continue; }
      let op = null;
      switch (ch) {
        case "+": case "＋": op = "+"; break;
        case "-": case "−": case "–": op = "-"; break;
        case "*": case "×": op = "*"; break;
        case "/": case "÷": op = "/"; break;
        case "·": case "•": op = "·"; break;
        case "^": op = "^"; break;
        case "(": case "{": op = "("; break;
        case ")": case "}": op = ")"; break;
        case "[": op = "["; break; case "]": op = "]"; break;
        case ",": op = ","; break; case ";": op = ";"; break; case ":": op = ":"; break;
        case "=": op = "="; break; case "!": op = "!"; break; case "%": op = "%"; break;
        case "²": op = "sq"; break; case "³": op = "cube"; break;
        case "°": op = "°"; break; case "′": case "'": op = "′"; break; case "″": case '"': op = "″"; break;
        case "∠": op = "∠"; break; case "→": op = "→"; break; case "√": case "∛": op = ch; break;
        case "<": op = "<"; break; case ">": op = ">"; break;
        case "≤": op = "<="; break; case "≥": op = ">="; break;
        case "π": out.push({ t: "id", v: "pi", kind: "const", pos, end: i + 1 }); i++; continue;
        case "∞": out.push({ t: "id", v: "inf", kind: "const", pos, end: i + 1 }); i++; continue;
      }
      if (ch === "<" && s[i + 1] === "=") { out.push({ t: "op", v: "<=", pos, end: i + 2 }); i += 2; continue; }
      if (ch === ">" && s[i + 1] === "=") { out.push({ t: "op", v: ">=", pos, end: i + 2 }); i += 2; continue; }
      if (op) { out.push({ t: "op", v: op, pos, end: i + 1 }); i++; continue; }
      throw SYN("Unexpected “" + ch + "”", pos);
    }
    return out;
  }
  function mkId(name, pos, end) {
    const kind = RES[name];
    if (kind === "kw") return { t: "kw", v: name, pos, end };
    return { t: "id", v: name, kind: kind || "var", pos, end };
  }

  /* ---- parser ---- */
  const FN1_NOPAREN = new Set("sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh coth sech csch acoth asech acsch sec csc cot asec acsc acot sqrt cbrt exp ln log log2 lg abs not neg sign floor ceil trunc gamma conj arg Re Im det trn transpose unit norm erf erfc".split(" "));

  function parse(src, opts) {
    opts = opts || {};
    const toks = tokenize(src, opts.base);
    let p = 0;
    const peek = (k = 0) => toks[p + k];
    const isOp = (tk, v) => tk && tk.t === "op" && tk.v === v;
    const isKw = (tk, v) => tk && tk.t === "kw" && tk.v === v;
    const endPos = String(src).length;
    const here = () => (toks[p] ? toks[p].pos : endPos);
    const startsOperand = tk => tk && (tk.t === "num" || tk.t === "id" || isOp(tk, "(") || isOp(tk, "[") || isOp(tk, "√") || isOp(tk, "∛"));

    function statement() {
      const items = [store()];
      while (isOp(peek(), ":")) { p++; if (!peek()) break; items.push(store()); }
      return items.length === 1 ? items[0] : { t: "seq", items, pos: 0 };
    }
    function store() {
      let e = equation();
      while (isOp(peek(), "→")) {
        const tk = peek(); p++; const t = peek();
        if (!t || t.t !== "id" || !(t.kind === "var" || t.kind === "mat" || t.kind === "vec" || t.kind === "ans")) throw SYN("Choose a variable to store into (A–F, M, X, Y …)", t ? t.pos : endPos);
        p++; e = { t: "store", a: e, name: t.v, pos: tk.pos };
      }
      return e;
    }
    function equation() {
      const l = logicOr();
      if (isOp(peek(), "=")) { const pos = peek().pos; p++; const r = logicOr(); return { t: "eq", a: l, b: r, pos }; }
      for (const o of ["<=", ">=", "<", ">"]) if (isOp(peek(), o)) { const pos = peek().pos; p++; const r = logicOr(); return { t: "cmp", op: o, a: l, b: r, pos }; }
      return l;
    }
    function logicOr() {
      let l = logicAnd();
      for (;;) { const t = peek(); if (isKw(t, "or") || isKw(t, "xor") || isKw(t, "xnor")) { p++; l = { t: "bin", op: t.v, a: l, b: logicAnd(), pos: t.pos }; } else return l; }
    }
    function logicAnd() {
      let l = shift();
      for (;;) { const t = peek(); if (isKw(t, "and")) { p++; l = { t: "bin", op: "and", a: l, b: shift(), pos: t.pos }; } else return l; }
    }
    function shift() {
      let l = add();
      for (;;) { const t = peek(); if (isKw(t, "shl") || isKw(t, "shr")) { p++; l = { t: "bin", op: t.v, a: l, b: add(), pos: t.pos }; } else return l; }
    }
    function add() {
      let l = mul();
      for (;;) { const t = peek(); if (isOp(t, "+") || isOp(t, "-")) { p++; l = { t: "bin", op: t.v, a: l, b: mul(), pos: t.pos }; } else return l; }
    }
    function mul() {
      let l = comb();
      for (;;) {
        const t = peek();
        if (isOp(t, "*") || isOp(t, "/") || isOp(t, "·") || isKw(t, "mod") || isKw(t, "divR")) { p++; l = { t: "bin", op: t.v, a: l, b: comb(), pos: t.pos }; } else return l;
      }
    }
    function comb() {
      let l = implicit();
      for (;;) {
        const t = peek();
        if (isKw(t, "nPr") || isKw(t, "nCr")) { p++; l = { t: "call", name: t.v, args: [l, implicit()], pos: t.pos }; }
        else if (isOp(t, "∠")) { p++; l = { t: "polar", a: l, b: implicit(), pos: t.pos }; }
        else return l;
      }
    }
    function implicit() {
      let l = unary();
      while (startsOperand(peek())) { const pos = peek().pos; l = { t: "bin", op: "*", a: l, b: unaryNoSign(), pos, implicit: true }; }
      return l;
    }
    function unary() {
      const t = peek();
      if (isOp(t, "-")) { p++; return { t: "un", op: "neg", a: unary(), pos: t.pos }; }
      if (isOp(t, "+")) { p++; return unary(); }
      return power();
    }
    const unaryNoSign = () => power();
    function power() {
      const base = postfix();
      if (isOp(peek(), "^")) { const pos = peek().pos; p++; const ex = unary(); return { t: "bin", op: "^", a: base, b: ex, pos }; }
      return base;
    }
    function postfix() {
      let v = primary();
      for (;;) {
        const t = peek();
        if (isOp(t, "!")) { p++; v = { t: "post", op: "fact", a: v, pos: t.pos }; }
        else if (isOp(t, "%")) { p++; v = { t: "post", op: "pct", a: v, pos: t.pos }; }
        else if (isOp(t, "sq")) { p++; v = { t: "bin", op: "^", a: v, b: numNode(2, t.pos), pos: t.pos }; }
        else if (isOp(t, "cube")) { p++; v = { t: "bin", op: "^", a: v, b: numNode(3, t.pos), pos: t.pos }; }
        else if (isOp(t, "inv")) { p++; v = { t: "post", op: "inv", a: v, pos: t.pos }; }
        else if (isOp(t, "°")) {
          p++; v = { t: "post", op: "deg", a: v, pos: t.pos };
          // 1°30′45″
          if (peek() && peek().t === "num" && isOp(peek(1), "′")) { const n = peek(); p += 2; v = { t: "bin", op: "+", a: v, b: { t: "post", op: "min", a: { t: "num", v: n.v, f: n.f, pos: n.pos }, pos: n.pos }, pos: n.pos }; }
          if (peek() && peek().t === "num" && isOp(peek(1), "″")) { const n = peek(); p += 2; v = { t: "bin", op: "+", a: v, b: { t: "post", op: "sec", a: { t: "num", v: n.v, f: n.f, pos: n.pos }, pos: n.pos }, pos: n.pos }; }
        }
        else if (isOp(t, "′")) { p++; v = { t: "post", op: "min", a: v, pos: t.pos }; }
        else if (isOp(t, "″")) { p++; v = { t: "post", op: "sec", a: v, pos: t.pos }; }
        else return v;
      }
    }
    function numNode(n, pos) { return { t: "num", v: C.qInt(n), f: n, pos }; }
    function closeParen() { if (!peek()) return; if (!isOp(peek(), ")")) throw SYN("Expected “)”", here()); p++; }
    function primary() {
      const t = peek();
      if (!t) throw SYN("The expression ends too early", endPos);
      if (t.t === "num") { p++; return { t: "num", v: t.v, f: t.f !== undefined ? t.f : C.toNum(t.v), pos: t.pos }; }
      if (isOp(t, "(")) { p++; const e = statement(); closeParen(); return { t: "paren", a: e, pos: t.pos }; }
      if (isOp(t, "[")) return bracket();
      if (isOp(t, "√") || isOp(t, "∛")) {
        p++; const name = t.v === "√" ? "sqrt" : "cbrt";
        if (isOp(peek(), "(")) { p++; const a = statement(); closeParen(); return { t: "call", name, args: [a], pos: t.pos }; }
        if (!peek()) throw SYN("Enter a value after √", endPos);
        return { t: "call", name, args: [power()], pos: t.pos };
      }
      if (t.t === "id") {
        p++;
        if (t.kind === "fn") {
          if (isOp(peek(), "(")) {
            p++; const args = [];
            if (isOp(peek(), ")")) { p++; } else {
              args.push(statement()); while (isOp(peek(), ",") ) { p++; args.push(statement()); } closeParen();
            }
            return { t: "call", name: t.v, args, pos: t.pos };
          }
          if (t.v === "rand" ) return { t: "call", name: "rand", args: [], pos: t.pos };
          if (FN1_NOPAREN.has(t.v) && peek() && (startsOperand(peek()) || isOp(peek(), "-"))) { return { t: "call", name: t.v, args: [unary()], pos: t.pos }; }
          if (t.v === "f" || t.v === "g") return { t: "var", name: t.v, pos: t.pos };
          throw SYN("“" + t.v + "” needs parentheses, e.g. " + t.v + "(…)", t.pos);
        }
        if (t.kind === "const") return { t: "const", name: t.v, pos: t.pos };
        if (t.kind === "stat") return { t: "stat", name: t.v, pos: t.pos };
        if (t.kind === "ans") return { t: "ans", name: t.v, pos: t.pos };
        if (t.kind === "mat") return { t: "matvar", name: t.v, pos: t.pos };
        if (t.kind === "vec") return { t: "vecvar", name: t.v, pos: t.pos };
        return { t: "var", name: t.v, pos: t.pos };
      }
      if (t.t === "kw" || t.t === "op") throw SYN("Unexpected “" + t.v + "”", t.pos);
      throw SYN("Unexpected token", t.pos);
    }
    function bracket() {
      const open = peek(); p++;
      const rows = [[]];
      if (isOp(peek(), "]")) { p++; return { t: "list", rows: [[]], pos: open.pos }; }
      for (;;) {
        rows[rows.length - 1].push(statement());
        const t = peek();
        if (isOp(t, ",")) { p++; continue; }
        if (isOp(t, ";")) { p++; rows.push([]); continue; }
        if (isOp(t, "]")) { p++; break; }
        if (!t) break; // auto-close at the end
        throw SYN("Expected “,” or “]”", t.pos);
      }
      return { t: "list", rows, pos: open.pos };
    }
    if (!toks.length) throw SYN("Empty expression", 0);
    const ast = statement();
    if (p < toks.length) { const t = toks[p]; throw SYN(isOp(t, ")") ? "Extra “)”" : "Unexpected “" + t.v + "”", t.pos); }
    return ast;
  }

  /* variables used by an expression that are not bound inside it */
  function freeVars(node, bound, out) {
    bound = bound || new Set(); out = out || new Set();
    const walk = (n, b) => {
      if (!n || typeof n !== "object") return;
      switch (n.t) {
        case "var": if (!b.has(n.name)) out.add(n.name); return;
        case "bin": case "eq": case "cmp": case "polar": walk(n.a, b); walk(n.b, b); return;
        case "un": case "post": case "paren": case "store": walk(n.a, b); return;
        case "seq": n.items.forEach(x => walk(x, b)); return;
        case "list": n.rows.forEach(r => r.forEach(x => walk(x, b))); return;
        case "call": {
          if (SPECIAL.has(n.name) && !(n.name === "int" && n.args.length < 3)) {
            // the variable-binding argument shapes: diff(f,[x,]a) int(f,[x,]a,b) nsum(f,k,a,b) nprod lim(f,x,a) solve(f,x[,g])
            const a = n.args; const varIdx = (n.name === "nsum" || n.name === "nprod" || n.name === "lim" || n.name === "solve" || n.name === "solveall") ? 1 : (((n.name === "int" || n.name === "integ") && a.length === 4) || ((n.name === "diff" || n.name === "diff2") && a.length === 3) ? 1 : -1);
            const vn = varIdx >= 0 && a[varIdx] && a[varIdx].t === "var" ? a[varIdx].name : "x";
            const nb = new Set(b); nb.add(vn);
            a.forEach((x, k) => { if (k === varIdx) return; walk(x, k === 0 ? nb : b); });
            return;
          }
          n.args.forEach(x => walk(x, b)); return;
        }
        default: return;
      }
    };
    walk(node, bound); return out;
  }
  function hasEq(n) { return n && (n.t === "eq" || (n.t === "paren" && hasEq(n.a)) || (n.t === "seq" && n.items.some(hasEq))); }

  B.parse = parse; B.tokenize = tokenize; B.freeVars = freeVars; B.hasEq = hasEq; B.SPECIAL = SPECIAL;
  B.reserved = { FUNCS, CONSTS, STATS };
})(typeof window !== "undefined" ? window : globalThis);
/* ---- numeric algorithms: calculus, root finding, polynomials, matrices (loaded after the parser) ---- */
(function (root) {
  "use strict";
  const B = root.BenchCalc, C = B.core;
  const { MATH, DIM, ARG, Q, mkQ, qInt, ZERO, ONE, isQ, toNum, radd, rsub, rmul, rdiv, rneg, rabs, rsqrt, isZero, snap, Cx, cx } = C;

  /* ---------- value containers ---------- */
  class Mat { constructor(a) { this.a = a; this.r = a.length; this.c = a.length ? a[0].length : 0; } }
  class Vec { constructor(a) { this.a = a; } }
  class Lst { constructor(a) { this.a = a; } }
  class Str { constructor(s) { this.s = s; } }

  /* ---------- Gauss–Legendre (nodes computed once) ---------- */
  const GL = {};
  function glNodes(n) {
    if (GL[n]) return GL[n];
    const x = [], w = [];
    for (let i = 0; i < n; i++) {
      let z = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), pp = 1;
      for (let it = 0; it < 100; it++) {
        let p1 = 1, p2 = 0; for (let j = 0; j < n; j++) { const p3 = p2; p2 = p1; p1 = ((2 * j + 1) * z * p2 - j * p3) / (j + 1); }
        pp = n * (z * p1 - p2) / (z * z - 1); const z1 = z; z = z1 - p1 / pp; if (Math.abs(z - z1) < 1e-16) break;
      }
      x.push(z); w.push(2 / ((1 - z * z) * pp * pp));
    }
    return (GL[n] = { x, w });
  }
  function glRule(f, a, b, n) {
    const { x, w } = glNodes(n), m = (a + b) / 2, h = (b - a) / 2; let s = 0;
    for (let i = 0; i < n; i++) s += w[i] * f(m + h * x[i]);
    return s * h;
  }
  /* adaptive integral of f over a finite [a, b]; returns { v, err } */
  function integrateFinite(f, a, b, tol) {
    tol = tol || 1e-11;
    let evals = 0; const F = x => { evals++; if (evals > 400000) throw MATH("The integral did not converge"); const v = f(x); if (!isFinite(v)) throw MATH("The function is undefined on the interval"); return v; };
    const seg = (lo, hi) => { const g = glRule(F, lo, hi, 15), k = glRule(F, lo, hi, 31); return { lo, hi, v: k, e: Math.abs(k - g) }; };
    let items = []; const N0 = 4; for (let i = 0; i < N0; i++) items.push(seg(a + (b - a) * i / N0, a + (b - a) * (i + 1) / N0));
    for (let it = 0; it < 600; it++) {
      const total = items.reduce((s, q) => s + q.v, 0), err = items.reduce((s, q) => s + q.e, 0);
      if (err <= tol * Math.max(1, Math.abs(total)) * 0.1 || err < 1e-15) return { v: total, err };
      let k = 0; for (let i = 1; i < items.length; i++) if (items[i].e > items[k].e) k = i;
      const q = items[k]; if (q.hi - q.lo < 1e-14 * Math.max(1, Math.abs(a) + Math.abs(b))) break;
      const m = (q.lo + q.hi) / 2; items.splice(k, 1, seg(q.lo, m), seg(m, q.hi));
    }
    const total = items.reduce((s, q) => s + q.v, 0); return { v: total, err: items.reduce((s, q) => s + q.e, 0) };
  }
  /* tanh-sinh (double-exponential) quadrature: excellent at endpoint singularities */
  function tanhSinh(f, a, b) {
    const half = (b - a) / 2; let prev = NaN, best = NaN, gap = Infinity;
    const term = (t) => {
      const u = Math.PI / 2 * Math.sinh(t), ch = Math.cosh(u); const w = Math.PI / 2 * Math.cosh(t) / (ch * ch) * half;
      if (w < 1e-300) return 0;
      const d = (b - a) / (1 + Math.exp(2 * Math.abs(u))); const x = t > 0 ? b - d : a + d;
      if (!(x > a && x < b)) return 0;
      const v = f(x); if (!isFinite(v)) return 0; return w * v;
    };
    let sum = term(0), h = 1;
    for (let level = 0; level <= 9; level++) {
      const step = h; let add = 0;
      for (let k = 1; ; k++) { const t = k * step; if (level > 0 && k % 2 === 0) continue; if (t > 3.6) break; add += term(t) + term(-t); }
      sum = level === 0 ? sum + add : sum + add; // sum of terms for this level's grid
      const val = sum * step; if (level >= 3 && Math.abs(val - prev) <= 1e-13 * Math.max(1e-300, Math.abs(val)) ) return { v: val, ok: true };
      if (level >= 3 && Math.abs(val - prev) <= 1e-14 * Math.max(1, Math.abs(val))) return { v: val, ok: true };
      gap = Math.abs(val - prev); prev = val; best = val; h /= 2;
    }
    return { v: best, ok: gap <= 1e-9 * Math.max(1, Math.abs(best)) };
  }
  function integrateFiniteBest(f, a, b) {
    let ts = null; try { ts = tanhSinh(f, a, b); } catch (e) { ts = null; }
    let gl = null; try { gl = integrateFinite(f, a, b); } catch (e) { if (!ts) throw e; }
    if (ts && ts.ok && isFinite(ts.v)) { if (!gl || Math.abs(ts.v - gl.v) <= 1e-7 * Math.max(1, Math.abs(ts.v))) return { v: ts.v, err: 0 }; }
    if (gl) return gl; throw MATH("The integral did not converge");
  }
  /* a narrow peak can hide between quadrature nodes: compare with a dense scan and integrate panel by panel when it disagrees */
  function panels(f, a, b, v) {
    const n = 1500, h = (b - a) / n; let t = 0, abs = 0, pk = 0, w = 0; const ys = [];
    for (let i = 0; i <= n; i++) { let y; try { y = f(a + h * i); } catch (e) { y = NaN; } if (!isFinite(y)) y = 0; ys.push(Math.abs(y)); const c = i === 0 || i === n ? 0.5 : 1; t += c * y; abs += c * Math.abs(y); pk = Math.max(pk, Math.abs(y)); }
    t *= h; abs *= h; ys.forEach(y => { if (y > pk / 2) w++; });
    if (w < 3 || Math.abs(t - v) <= 0.05 * abs) return v;
    let s = 0; for (let i = 0; i < 60; i++) s += integrateFiniteBest(f, a + (b - a) * i / 60, a + (b - a) * (i + 1) / 60).v; return s;
  }
  function toInf(f, a) {
    const map = (s, k) => integrateFiniteBest(t => { const u = 1 - t; return k * f(s + k * t / u) / (u * u); }, 0, 1);
    let A = null, B2 = null; try { const p = map(a, 1), h = integrateFiniteBest(f, a, a + 7.3), q = map(a + 7.3, 3.1); A = p.v; B2 = h.v + q.v; if (p.err > 1e-6 * Math.max(1, Math.abs(A))) A = null; } catch (e) { A = null; }
    if (A !== null && isFinite(A) && Math.abs(A - B2) <= 1e-9 * Math.max(1e-3, Math.abs(A))) { try { const near = panels(f, a, a + 500, integrateFiniteBest(f, a, a + 500).v), all = near + map(a + 500, 50).v; if (Math.abs(all - A) > 1e-6 * Math.max(1e-9, Math.abs(all)) && Math.abs(all) > Math.abs(A)) return all; } catch (e) { /* keep A */ } return A; }
    const S = []; let x = a, px = a, py = NaN, sum = 0, step = 0.05; // zeros of f split the range into lobes
    for (let i = 0; i < 60000 && S.length < 40; i++) {
      const nx = px + step, y = f(nx); if (!isFinite(y)) break;
      if (isFinite(py) && py !== 0 && Math.sign(y) !== Math.sign(py) && y !== 0) { const z = brent(f, px, nx, py, y); sum += integrateFiniteBest(f, x, z).v; S.push(sum); if (S.length === 3) step = Math.min(1e3, Math.max(1e-3, (z - x) / 25)); x = z; }
      if (y !== 0) py = y; px = nx; if (!S.length && i > 0 && i % 400 === 0) step *= 1.5;
    }
    if (S.length >= 12) {
      const last = Math.abs(S[S.length - 1] - S[S.length - 2]), first = Math.abs(S[1] - S[0]);
      const wynn = s => { let e0 = s.map(() => 0), e1 = s.slice(), best = s[s.length - 1]; for (let k = 1; e1.length > 1; k++) { const e2 = []; for (let i = 0; i + 1 < e1.length; i++) { const d = e1[i + 1] - e1[i]; if (Math.abs(d) < 1e-15) return k % 2 ? e1[i + 1] : best; e2.push(e0[i + 1] + 1 / d); } e0 = e1; e1 = e2; if (k % 2 === 0) best = e1[e1.length - 1]; } return best; };
      const w1 = wynn(S.slice(0, -4)), w2 = wynn(S); if (last < 0.9 * first && Math.abs(w1 - w2) <= 1e-8 * Math.max(1, Math.abs(w2))) return w2;
    }
    throw MATH("The integral does not converge, or converges too slowly");
  }
  /* a pole inside the interval, such as 1/x from -1 to 1, has no finite area even when both sides seem to cancel */
  function poleCheck(f, a, b) {
    const n = 400, w = b - a, g = x => { let y; try { y = f(x); } catch (e) { y = NaN; } return typeof y === "number" && isFinite(y) ? y : NaN; }, xs = [], ys = [], cand = [];
    for (let i = 0; i <= n; i++) { xs.push(a + w * i / n); ys.push(g(xs[i])); }
    for (let i = 1; i < n; i++) {
      if (isNaN(ys[i])) { cand.push(xs[i]); continue; }
      if (ys[i] * ys[i + 1] < 0) { let l = xs[i], r = xs[i + 1], yl = ys[i], big = Math.max(Math.abs(ys[i]), Math.abs(ys[i + 1])); for (let k = 0; k < 60; k++) { const m = (l + r) / 2, y = g(m); if (isNaN(y)) { l = r = m; break; } if (y * yl > 0) { l = m; yl = y; } else r = m; } const m = (l + r) / 2, e = g(l); if (isNaN(e) || Math.abs(e) > 100 * big) cand.push(m); }
    }
    const pk = []; for (let i = 1; i < n; i++) { const y = Math.abs(ys[i]); if (y >= Math.abs(ys[i - 1] || 0) && y >= Math.abs(ys[i + 1] || 0) && y > 0) pk.push(i); }
    pk.sort((p, q) => Math.abs(ys[q]) - Math.abs(ys[p])).slice(0, 8).forEach(i => { let l = xs[i - 1], r = xs[i + 1]; for (let k = 0; k < 90; k++) { const p = l + (r - l) / 3, q = r - (r - l) / 3, u = Math.abs(g(p)), v = Math.abs(g(q)); if (isNaN(u)) { l = r = p; break; } if (isNaN(v)) { l = r = q; break; } if (u < v) l = p; else r = q; } cand.push((l + r) / 2); });
    const cuts = [], tidy = c => (Math.abs(c) < 1e-13 * w ? 0 : Math.abs(c - Number(c.toPrecision(11))) < 1e-13 * Math.max(w, Math.abs(c)) ? Number(c.toPrecision(11)) : c);
    for (const raw of cand) for (const c of [tidy(raw)]) for (const s of [1, -1]) {
      const [p, q, r] = [1e-5, 1e-8, 1e-10].map(h => Math.abs(g(c + s * h * w)) * h); if (q > 0.4 * p && r > 0.4 * q && p > 0) throw MATH("The integral does not converge: the function is infinite near x = " + Number(c.toPrecision(6)).toString().replace("-", "−"));
      if (q > 1.3e-3 * p && r > 1.15e-2 * q && c > a && c < b && !cuts.some(k => Math.abs(k - c) < 1e-9 * w)) cuts.push(c);
    }
    return cuts.sort((p, q) => p - q);
  }
  /* 1/√|x| and similar: finite area around a spike. Integrate outwards from the spike, where the substitution is exact. */
  function cutAt(f, a, b, cuts) { const P = [a, ...cuts, b]; let s = 0; for (let i = 0; i + 1 < P.length; i++) { const l = P[i], r = P[i + 1], m = (r - l) / 2; s += integrateFiniteBest(u => f(l + u), 0, m).v + integrateFiniteBest(u => f(r - u), 0, m).v; } return s; }
  function integrate(f, a, b) {
    if (a === b) return 0;
    if (a > b) return -integrate(f, b, a);
    const ia = a === -Infinity, ib = b === Infinity;
    let r;
    if (!ia && !ib) { const cuts = poleCheck(f, a, b); if (cuts.length) return cutAt(f, a, b, cuts); r = integrateFiniteBest(f, a, b); const p = panels(f, a, b, r.v); if (p !== r.v) r = { v: p, err: 0 }; }
    else if (!ia) { // [a, inf): x = a + t/(1-t)
      poleCheck(f, a, a + 20); r = { v: toInf(f, a), err: 0 };
    } else if (!ib) { // (-inf, b]
      poleCheck(f, b - 20, b); r = { v: toInf(x => f(-x), -b), err: 0 };
    } else return integrate(f, -Infinity, 0) + integrate(f, 0, Infinity);
    if (r.err > 1e-6 * Math.max(1, Math.abs(r.v))) throw MATH("The integral does not converge");
    return r.v;
  }

  /* ---------- derivative (Ridders' extrapolation) ---------- */
  function derivative(f, x0, h0) {
    const CON = 1.4, CON2 = CON * CON, NTAB = 12, SAFE = 2;
    const attempt = h => {
      const a = Array.from({ length: NTAB }, () => new Array(NTAB).fill(0));
      let hh = h, ans = NaN, err = Infinity;
      a[0][0] = (f(x0 + hh) - f(x0 - hh)) / (2 * hh); if (!isFinite(a[0][0])) return NaN;
      for (let i = 1; i < NTAB; i++) {
        hh /= CON; a[0][i] = (f(x0 + hh) - f(x0 - hh)) / (2 * hh); let fac = CON2;
        for (let j = 1; j <= i; j++) {
          a[j][i] = (a[j - 1][i] * fac - a[j - 1][i - 1]) / (fac - 1); fac *= CON2;
          const errt = Math.max(Math.abs(a[j][i] - a[j - 1][i]), Math.abs(a[j][i] - a[j - 1][i - 1]));
          if (errt <= err) { err = errt; ans = a[j][i]; }
        }
        if (Math.abs(a[i][i] - a[i - 1][i - 1]) >= SAFE * err) break;
      }
      return ans;
    };
    let h = h0 || 0.05 * Math.max(1, Math.abs(x0));
    for (let k = 0; k < 6; k++) { let v; try { v = attempt(h); } catch (e) { v = NaN; } if (isFinite(v)) return v; h /= 10; }
    throw MATH("The function is not differentiable here");
  }
  function derivative2(f, x0) { return derivative(x => derivative(f, x, 0.02 * Math.max(1, Math.abs(x))), x0, 0.05 * Math.max(1, Math.abs(x0))); }

  /* ---------- limits ---------- */
  /* Richardson extrapolation of g(h) as h -> 0 with h halving; returns {v, err} */
  function richardson(g, h0, levels) {
    const T = []; for (let i = 0; i < levels; i++) { T.push([g(h0 / Math.pow(2, i))]); }
    if (T.some(r => !isFinite(r[0]))) return null;
    for (let j = 1; j < levels; j++) for (let i = j; i < levels; i++) { const k = Math.pow(2, j); T[i][j] = (k * T[i][j - 1] - T[i - 1][j - 1]) / (k - 1); }
    let bv = T[levels - 1][levels - 1], be = Infinity;
    for (let i = 2; i < levels; i++) { const e = Math.abs(T[i][i] - T[i - 1][i - 1]); if (e < be) { be = e; bv = T[i][i]; } }
    return { v: bv, err: be };
  }
  function limit(f, a) { const v = limit0(f, a); return Math.abs(v) < 2e-8 ? 0 : v; }
  function limit0(f, a) {
    const tryAt = x => { try { const v = f(x); return isFinite(v) ? v : NaN; } catch (e) { return NaN; } };
    if (a === Infinity || a === -Infinity) {
      const vals = []; for (let k = 2; k <= 10; k++) vals.push(tryAt(a > 0 ? Math.pow(10, k) : -Math.pow(10, k)));
      const fin = vals.filter(isFinite); if (fin.length < 4) throw MATH("The limit does not exist");
      const L = fin[fin.length - 1], P = fin[fin.length - 2];
      if (Math.abs(L) > 1e8 && Math.abs(L) > 1.5 * Math.abs(P)) return L > 0 ? Infinity : -Infinity;
      // Richardson in 1/x: g(h) = f(±1/h)
      const sgn0 = a > 0 ? 1 : -1; const rr = richardson(h => tryAt(sgn0 / h), 0.05, 7);
      let bd = Infinity, bv = NaN; for (let k = 1; k < fin.length; k++) { const d = Math.abs(fin[k] - fin[k - 1]); if (d < bd) { bd = d; bv = fin[k]; } }
      if (bd > 1e-6 * Math.max(1, Math.abs(bv))) throw MATH("The limit does not exist");
      if (rr && isFinite(rr.v) && Math.abs(rr.v - bv) <= 1e-5 * Math.max(1, Math.abs(bv))) return rr.v;
      return bv;
    }
    const sc = a === 0 ? 1 : Math.max(1, Math.abs(a));
    const hs = [3, 4, 5, 6, 7, 8].map(k => Math.pow(10, -k) * sc);
    const L = hs.map(h => tryAt(a - h)), R = hs.map(h => tryAt(a + h));
    const best = arr => { let bd = Infinity, bv = NaN; for (let k = 1; k < arr.length; k++) { if (!isFinite(arr[k]) || !isFinite(arr[k - 1])) continue; const d = Math.abs(arr[k] - arr[k - 1]); if (d < bd) { bd = d; bv = arr[k]; } } return { v: bv, d: bd }; };
    const diverge = arr => { const x = arr.filter(isFinite); if (x.length < 3) return 0; const last = x[x.length - 1], prev = x[x.length - 2]; return Math.abs(last) > 1e7 && Math.abs(last) > 2 * Math.abs(prev) ? Math.sign(last) * Infinity : 0; };
    const refine = (side, rough) => { // Richardson on one side, accepted only if it agrees with the rough value
      const r = richardson(h => tryAt(a + side * h), 0.04 * sc, 7);
      return r && isFinite(r.v) && Math.abs(r.v - rough) <= 1e-4 * Math.max(1, Math.abs(rough)) ? r.v : rough;
    };
    const lOk = L.filter(isFinite).length >= 4, rOk = R.filter(isFinite).length >= 4;
    const tol = v => 1e-5 * Math.max(1, Math.abs(v));
    if (lOk && rOk) {
      const dl = diverge(L), dr = diverge(R);
      if (dl || dr) { if (dl && dl === dr) return dl; throw MATH("The left and right limits differ"); }
      const bl = best(L), br = best(R);
      if (Math.abs(bl.v - br.v) <= tol(bl.v) && bl.d <= tol(bl.v) && br.d <= tol(br.v)) { const lv = refine(-1, bl.v), rv = refine(1, br.v); return Math.abs(lv - rv) < 1e-9 * Math.max(1, Math.abs(lv)) ? (lv + rv) / 2 : (bl.v + br.v) / 2; }
      throw MATH("The left and right limits differ");
    }
    const useL = lOk && !rOk, useR = rOk && !lOk;
    if (useL || useR) {
      const arr = useL ? L : R; const d = diverge(arr); if (d) return d; const b = best(arr);
      if (b.d <= tol(b.v)) return refine(useL ? -1 : 1, b.v);
      const x0 = arr[arr.length - 3], x1 = arr[arr.length - 2], x2 = arr[arr.length - 1];
      const d1 = x1 - x0, d2 = x2 - x1;
      if (isFinite(d1) && isFinite(d2) && d1 !== 0 && d2 / d1 > 0.01 && d2 / d1 < 0.7) { const est = x2 - d2 * d2 / (d2 - d1); if (isFinite(est)) return est; }
    }
    const fa = tryAt(a); if (isFinite(fa) && !lOk && !rOk) return fa;
    throw MATH("The limit does not exist");
  }

  /* ---------- scalar root finding ---------- */
  function brent(f, a, b, fa, fb) {
    for (let i = 0; i < 300; i++) {
      const m = (a + b) / 2, fm = f(m); if (!isFinite(fm)) return NaN;
      if (fm === 0 || Math.abs(b - a) <= 4e-16 * Math.abs(m)) return m;
      if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else { b = m; fb = fm; }
    }
    return (a + b) / 2;
  }
  function newton(f, x, iters) {
    for (let i = 0; i < (iters || 80); i++) {
      const y = f(x); if (!isFinite(y)) return NaN; if (y === 0) return x;
      const h = 1e-7 * Math.max(1, Math.abs(x)), d = (f(x + h) - f(x - h)) / (2 * h);
      if (!isFinite(d) || d === 0) return NaN;
      let dx = y / d; if (Math.abs(dx) > 1e6 * Math.max(1, Math.abs(x))) return NaN;
      const xn = x - dx; if (Math.abs(xn - x) <= 1e-14 * Math.max(1, Math.abs(xn))) return xn; x = xn;
    }
    return NaN;
  }
  /* every real root of f(x)=0 found near `guess`, closest first */
  function findRoots(f0, guess, span) {
    const f = x => { try { const v = f0(x); return typeof v === "number" ? v : NaN; } catch (e) { return NaN; } };
    const roots = [];
    const polish = r => { // a root where the curve only touches zero: refine it as the turning point
      const d = 1e-3 * Math.max(1e-2, Math.abs(r)), p = f(r - d), q = f(r + d); if (!isFinite(p) || !isFinite(q) || p === 0 || q === 0 || Math.sign(p) !== Math.sign(q)) return r;
      try { const g = x => derivative(f, x, d), ga = g(r - d), gb = g(r + d); if (!(ga * gb < 0)) return r; const m = brent(g, r - d, r + d, ga, gb); return isFinite(m) && Math.abs(f(m)) <= Math.max(Math.abs(f(r)), 1e-15 * Math.abs(p) + 1e-14) ? m : r; } catch (e) { return r; }
    };
    const add = r0 => { if (!isFinite(r0)) return; let r = polish(r0); if (f(r) === 0) { const e = 1e-6 * Math.max(1, Math.abs(r)); if (Math.max(Math.abs(f(r - e)), Math.abs(f(r + e))) < 1e-200) return; } if (r !== 0 && Math.abs(r) < 1e-9) { const f0r = f(0); if (Math.abs(f0r) <= Math.abs(f(r))) r = 0; } const fr = f(r); const scale = Math.max(1e-300, ...[f(r + 1e-3), f(r - 1e-3)].map(v => Math.abs(v)).filter(isFinite)); if (Math.abs(fr) > 1e-7 * Math.max(1, scale) && Math.abs(fr) > 1e-9) return; if (!roots.some(q => Math.abs(q - r) <= 2e-7 * Math.max(Math.abs(q), Math.abs(r)))) roots.push(r); };
    const n0 = newton(f, guess); if (!Number.isNaN(n0)) add(n0);
    for (const R of span ? [span] : [10, 100, 1000, 10000]) {
      const N = 4000, lo = guess - R, hi = guess + R; let px = lo, py = f(lo);
      const ys = [py], xs = [lo];
      for (let i = 1; i <= N; i++) {
        const x = lo + (hi - lo) * i / N, y = f(x); xs.push(x); ys.push(y);
        if (isFinite(py) && isFinite(y)) {
          if (y === 0) { if (py !== 0 && !(Math.abs(py) < 1e-200)) add(x); }
          else if (Math.sign(y) !== Math.sign(py) && py !== 0) { // sign change: root, unless it is a pole
            const r = brent(f, px, x, py, y); if (isFinite(r) && Math.abs(f(r)) <= Math.max(1e-6, 1e-9 * Math.max(Math.abs(py), Math.abs(y)))) add(r);
          }
        }
        px = x; py = y;
      }
      for (let i = 1; i < N; i++) { // touching roots (even multiplicity): local minima of |f|
        const a = Math.abs(ys[i - 1]), b = Math.abs(ys[i]), c = Math.abs(ys[i + 1]);
        if (b !== 0 && isFinite(a) && isFinite(b) && isFinite(c) && b > 1e-200 && b <= a && b <= c && b < 1e-3 * Math.max(1, Math.max(a, c))) { const r = newton(f, xs[i], 200); if (!Number.isNaN(r)) add(r); }
      }
      if (roots.length && !span && Math.abs(roots[0] - guess) <= R) break;
    }
    if (!roots.length || roots.every(r => Math.abs(r - guess) > 1e4)) for (const s of [1, -1]) { // log-spaced scan for very small and very large roots
      let px = NaN, py = NaN;
      for (let e = -30; e <= 15; e += 0.05) { const x = guess + s * Math.pow(10, e), y = f(x); if (isFinite(py) && isFinite(y) && py !== 0 && y !== 0 && Math.sign(y) !== Math.sign(py)) { const r = brent(f, px, x, py, y); if (isFinite(r) && Math.abs(f(r)) <= Math.max(1e-300, 1e-6 * Math.max(Math.abs(py), Math.abs(y)))) add(r); } px = x; py = y; }
    }
    return roots.sort((p, q) => Math.abs(p - guess) - Math.abs(q - guess));
  }

  /* ---------- polynomials ---------- */
  function divisorsB(n) { n = C.absB(n); const out = []; for (let d = 1n; d * d <= n; d++) if (n % d === 0n) { out.push(d); if (d * d !== n) out.push(n / d); } return out; }
  function polyEval(co, x) { let r = 0; for (const c of co) r = r * x + c; return r; }
  function polyEvalC(co, z) { let r = new Cx(0, 0); for (const c of co) r = C.cadd(C.cmul(r, z), new Cx(c, 0)); return r; }
  function aberth(co) { // co: floats, highest degree first, nonzero leading term
    const n = co.length - 1; const lead = co[0]; const a = co.map(c => c / lead);
    const R = 1 + Math.max(...a.slice(1).map(Math.abs));
    let z = Array.from({ length: n }, (_, k) => new Cx(R * 0.5 * Math.cos(2 * Math.PI * k / n + 0.4), R * 0.5 * Math.sin(2 * Math.PI * k / n + 0.4)));
    const dco = a.slice(0, -1).map((c, i) => c * (n - i));
    for (let it = 0; it < 500; it++) {
      let mx = 0;
      for (let k = 0; k < n; k++) {
        const p = polyEvalC(a, z[k]), dp = polyEvalC(dco, z[k]); if (p.re === 0 && p.im === 0) continue;
        const ratio = C.cdiv(p, dp); let s = new Cx(0, 0);
        for (let j = 0; j < n; j++) if (j !== k) { const d = C.csub(z[k], z[j]); if (d.re !== 0 || d.im !== 0) s = C.cadd(s, C.cdiv(new Cx(1, 0), d)); }
        const den = C.csub(new Cx(1, 0), C.cmul(ratio, s)); const w = C.cdiv(ratio, den); z[k] = C.csub(z[k], w); mx = Math.max(mx, C.cabs(w));
      }
      if (mx < 1e-15 * R) break;
    }
    return z;
  }
  /* roots of a polynomial given by coefficients (highest degree first). Rational roots come back exact. */
  function polyDivQ(a, b) { const r = a.slice(), q = []; while (r.length >= b.length) { const k = rdiv(r[0], b[0]); q.push(k); for (let i = 0; i < b.length; i++) r[i] = rsub(r[i], rmul(k, b[i])); r.shift(); } while (r.length && isZero(r[0])) r.shift(); return [q, r]; }
  function polyGcdQ(a, b) { while (b.length) { const [, r] = polyDivQ(a, b); a = b; b = r.length ? r.map(v => rdiv(v, r[0])) : r; } return a; }
  function polyRoots(coefs) {
    let p = coefs.slice(); while (p.length && isZero(p[0])) p.shift();
    if (p.length > 3 && p.every(isQ)) {
      const n = p.length - 1, d = p.slice(0, -1).map((c, i) => rmul(c, qInt(n - i))), g = polyGcdQ(p, d);
      if (g.length > 1 && g.every(isQ)) return polyRoots1(polyDivQ(p, g)[0]).concat(polyRoots(g)).sort(rootOrder);
    }
    return polyRoots1(p);
  }
  const rootOrder = (p, q) => { const k = r => (r instanceof Cx ? [1, r.re, r.im] : [0, toNum(r), 0]), a = k(p), b = k(q); return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; };
  function polyRoots1(coefs) {
    let co = coefs.slice(); while (co.length && isZero(co[0])) co.shift();
    if (co.length < 2) throw ARG("Enter a polynomial of degree 1 or more");
    const out = [];
    while (co.length > 1 && isZero(co[co.length - 1])) { co.pop(); out.push(ZERO); }
    if (co.length > 1 && co.every(isQ)) {
      for (let guard = 0; co.length > 3 && guard < 30; guard++) {
        let den = 1n; co.forEach(q => { den = den / C.gcdB(den, q.d) * q.d; });
        const ints = co.map(q => q.n * (den / q.d)); const a0 = ints[ints.length - 1], an = ints[0];
        if (C.absB(a0) > 10n ** 9n || C.absB(an) > 10n ** 9n) break;
        let found = null;
        search: for (const p of divisorsB(a0)) for (const q of divisorsB(an)) { if (C.gcdB(p, q) !== 1n) continue; for (const s of [1n, -1n]) { const r = mkQ(s * p, q); let v = ZERO; for (const c of co) v = radd(rmul(v, r), c); if (isZero(v)) { found = r; break search; } } }
        if (!found) break;
        out.push(found); const nc = [co[0]]; for (let k = 1; k < co.length - 1; k++) nc.push(radd(co[k], rmul(nc[k - 1], found))); co = nc;
      }
    }
    const rest = co.length - 1;
    if (rest >= 1) {
      if (rest === 1) out.push(rdiv(rneg(co[1]), co[0]));
      else if (rest === 2) { const [a, b, c] = co; const D = rsub(rmul(b, b), rmul(rmul(qInt(4), a), c)); let Dn = toNum(D); if (!isQ(D) && Math.abs(Dn) <= 1e-14 * Math.abs(toNum(b)) * Math.abs(toNum(b))) Dn = 0;
        const two = rmul(qInt(2), a);
        if (Dn >= 0) { const sr = Dn === 0 ? ZERO : rsqrt(D); if (isZero(b) || isQ(sr)) out.push(rdiv(rsub(rneg(b), sr), two), rdiv(radd(rneg(b), sr), two)); else { const t = rdiv(toNum(b) > 0 ? rsub(rneg(b), sr) : radd(rneg(b), sr), qInt(2)); out.push(rdiv(t, a), rdiv(c, t)); } }
        else { const re = toNum(rdiv(rneg(b), two)), im = Math.sqrt(-Dn) / Math.abs(toNum(two)); out.push(new Cx(re, -im), new Cx(re, im)); } }
      else {
        const fl = co.map(toNum); let z = aberth(fl);
        const dfl = fl.slice(0, -1).map((c, i) => c * (rest - i));
        z = z.map(r => { for (let k = 0; k < 6; k++) { const p = polyEvalC(fl, r), d = polyEvalC(dfl, r); if (d.re === 0 && d.im === 0) break; const s = C.cdiv(p, d); r = C.csub(r, s); if (C.cabs(s) < 1e-16 * Math.max(1, C.cabs(r))) break; } return r; });
        z.forEach(r => { const m = Math.max(1, C.cabs(r)); if (Math.abs(r.im) < 1e-9 * m) { let v = r.re; for (let k = 0; k < 4; k++) { const d = polyEval(dfl, v); if (d) v -= polyEval(fl, v) / d; } const ra = co.every(isQ) && v !== 0 ? C.ratApprox(v, 1e6, 1e-13) : null; if (ra && Number.isSafeInteger(ra[0])) { const R = mkQ(BigInt(ra[0]), BigInt(ra[1])); let z0 = ZERO; for (const k of co) z0 = radd(rmul(z0, R), k); if (isZero(z0)) v = R; } out.push(snap(v)); } else out.push(new Cx(Math.abs(r.re) < 1e-12 * m ? 0 : r.re, r.im)); });
      }
    }
    const key = r => (r instanceof Cx ? [1, r.re, r.im] : [0, toNum(r), 0]);
    return out.sort((p, q) => { const a = key(p), b = key(q); return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; });
  }

  /* ---------- real matrices (entries Q or float) ---------- */
  const matOf = rows => new Mat(rows);
  const cloneRows = A => A.a.map(r => r.slice());
  function scaleOf(A) { let s = 0; for (const r of A.a) for (const v of r) s = Math.max(s, Math.abs(toNum(v))); return s || 1; }
  const zeroish = (v, scale) => (isQ(v) ? v.n === 0n : Math.abs(v) <= 1e-12 * scale);
  function mAdd(A, Bm, sub) { if (A.r !== Bm.r || A.c !== Bm.c) throw DIM("Matrices must have the same size"); return matOf(A.a.map((r, i) => r.map((v, j) => (sub ? rsub(v, Bm.a[i][j]) : radd(v, Bm.a[i][j]))))); }
  function mMul(A, Bm) {
    if (A.c !== Bm.r) throw DIM("Columns of the first matrix must equal rows of the second");
    const out = [];
    for (let i = 0; i < A.r; i++) { const row = []; for (let j = 0; j < Bm.c; j++) { let s = ZERO; for (let k = 0; k < A.c; k++) s = radd(s, rmul(A.a[i][k], Bm.a[k][j])); row.push(s); } out.push(row); }
    return matOf(out);
  }
  const mScale = (A, k, div) => matOf(A.a.map(r => r.map(v => (div ? rdiv(v, k) : rmul(v, k)))));
  const mTrn = A => matOf(Array.from({ length: A.c }, (_, j) => A.a.map(r => r[j])));
  const mIdent = n => matOf(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? ONE : ZERO))));
  function mDet(A) {
    if (A.r !== A.c) throw DIM("Only square matrices have a determinant");
    const n = A.r; const M = cloneRows(A); const sc = scaleOf(A); let det = ONE;
    for (let c = 0; c < n; c++) {
      let p = -1, best = -1; for (let r = c; r < n; r++) { const m = Math.abs(toNum(M[r][c])); if (!zeroish(M[r][c], sc) && m > best) { best = m; p = r; } }
      if (p < 0) return ZERO;
      if (p !== c) { [M[p], M[c]] = [M[c], M[p]]; det = rneg(det); }
      det = rmul(det, M[c][c]);
      for (let r = c + 1; r < n; r++) { const f = rdiv(M[r][c], M[c][c]); for (let k = c; k < n; k++) M[r][k] = rsub(M[r][k], rmul(f, M[c][k])); }
    }
    return snap(det);
  }
  function mRref(A, full) {
    const M = cloneRows(A); const sc = scaleOf(A); let row = 0; const pivots = [];
    for (let c = 0; c < A.c && row < A.r; c++) {
      let p = -1, best = -1; for (let r = row; r < A.r; r++) { const m = Math.abs(toNum(M[r][c])); if (!zeroish(M[r][c], sc) && m > best) { best = m; p = r; } }
      if (p < 0) continue;
      [M[p], M[row]] = [M[row], M[p]]; const pv = M[row][c]; M[row] = M[row].map(v => rdiv(v, pv)); M[row][c] = ONE;
      for (let r = full ? 0 : row + 1; r < A.r; r++) if (r !== row) { const f = M[r][c]; if (zeroish(f, sc)) { M[r][c] = ZERO; continue; } M[r] = M[r].map((v, k) => rsub(v, rmul(f, M[row][k]))); M[r][c] = ZERO; }
      pivots.push(c); row++;
    }
    return { m: matOf(M.map(r => r.map(v => (isQ(v) ? v : (Math.abs(v) <= 1e-13 * sc ? ZERO : snap(v)))))), rank: pivots.length, pivots };
  }
  function mInv(A) {
    if (A.r !== A.c) throw DIM("Only square matrices can be inverted");
    const n = A.r; const aug = matOf(A.a.map((r, i) => r.concat(Array.from({ length: n }, (_, j) => (i === j ? ONE : ZERO)))));
    const { m, pivots } = mRref(aug, true);
    if (pivots.length < n || pivots[n - 1] >= n) throw MATH("The matrix is singular (no inverse)");
    return matOf(m.a.map(r => r.slice(n)));
  }
  function mPow(A, e) {
    if (A.r !== A.c) throw DIM("Only square matrices can be raised to a power");
    if (!C.isInt(e)) throw MATH("A matrix power must be a whole number");
    let n = Number(isQ(e) ? e.n : e); let base = A; if (n < 0) { base = mInv(A); n = -n; }
    let result = mIdent(A.r); while (n > 0) { if (n & 1) result = mMul(result, base); base = mMul(base, base); n = Math.floor(n / 2); }
    return result;
  }
  const mTrace = A => { if (A.r !== A.c) throw DIM("Only square matrices have a trace"); let s = ZERO; for (let i = 0; i < A.r; i++) s = radd(s, A.a[i][i]); return s; };
  function mEig(A) { // characteristic polynomial by Faddeev–LeVerrier, then its roots
    if (A.r !== A.c) throw DIM("Only square matrices have eigenvalues"); const n = A.r;
    let M = mIdent(n); const c = [ONE]; let AM;
    for (let k = 1; k <= n; k++) { AM = mMul(A, M); const ck = rdiv(mTrace(AM), qInt(-k)); c.push(ck); M = mAdd(AM, mScale(mIdent(n), ck), false); }
    return polyRoots(c);
  }
  /* ---------- vectors ---------- */
  function vDot(a, b) { if (a.a.length !== b.a.length) throw DIM("Vectors must have the same size"); let s = ZERO; a.a.forEach((v, i) => { s = radd(s, rmul(v, b.a[i])); }); return s; }
  function vCross(a, b) {
    const A = a.a.length === 2 ? a.a.concat([ZERO]) : a.a, Bv = b.a.length === 2 ? b.a.concat([ZERO]) : b.a;
    if (A.length !== 3 || Bv.length !== 3) throw DIM("A cross product needs 2- or 3-component vectors");
    return new Vec([rsub(rmul(A[1], Bv[2]), rmul(A[2], Bv[1])), rsub(rmul(A[2], Bv[0]), rmul(A[0], Bv[2])), rsub(rmul(A[0], Bv[1]), rmul(A[1], Bv[0]))]);
  }
  const vNorm = a => { const s = vDot(a, a); const r = rsqrt(s); return r === null ? 0 : r; };

  B.num = { Mat, Vec, Lst, Str, integrate, derivative, derivative2, limit, findRoots, polyRoots, newton, brent, mAdd, mMul, mScale, mTrn, mIdent, mDet, mRref, mInv, mPow, mTrace, mEig, vDot, vCross, vNorm, polyEval, aberth, zeroish };
})(typeof window !== "undefined" ? window : globalThis);
/* ---- evaluator, function library, formatting and the Calc class (loaded after the numeric toolkit) ---- */
(function (root) {
  "use strict";
  const B = root.BenchCalc, C = B.core, N = B.num;
  const { MATH, SYN, DIM, ARG, VAR, Q, mkQ, qInt, ZERO, ONE, isQ, isInt, toNum, sgn, isZero, radd, rsub, rmul, rdiv, rneg, rabs, rpow, rsqrt, rcmp, snap, Cx, isCx, cx, toC, normC } = C;
  const { Mat, Vec, Lst, Str } = N;
  const isScalar = v => v instanceof Q || typeof v === "number" || v instanceof Cx;
  const isReal = v => v instanceof Q || typeof v === "number";
  const HALF = mkQ(1n, 2n), S3H = Math.sqrt(3) / 2;
  const SIN12 = [ZERO, HALF, S3H, ONE, S3H, HALF, ZERO, rneg(HALF), -S3H, qInt(-1), -S3H, rneg(HALF)];
  const PHYS = { NA: "6.02214076e23", kB: "1.380649e-23", hP: "6.62607015e-34", qe: "1.602176634e-19", cL: "299792458", mu0: "1.25663706127e-06", eps0: "8.8541878188e-12", me: "9.1093837139e-31", mp: "1.67262192595e-27", mn: "1.67492750056e-27", amu: "1.66053906892e-27", g0: "9.80665", Gn: "6.67430e-11", sigSB: "5.6703744191844314e-08", atm: "101325" };
  const physQ = {}; Object.keys(PHYS).forEach(k => { physQ[k] = C.parseDecimal(PHYS[k]); });
  physQ.Rgas = rmul(physQ.NA, physQ.kB); physQ.Fcon = rmul(physQ.NA, physQ.qe); physQ.hbar = toNum(physQ.hP) / (2 * Math.PI);
  const CONST_INFO = { NA: ["Avogadro constant", "mol⁻¹"], kB: ["Boltzmann constant", "J/K"], Rgas: ["Gas constant", "J/(mol·K)"], Fcon: ["Faraday constant", "C/mol"], hP: ["Planck constant", "J·s"], hbar: ["Reduced Planck constant", "J·s"], cL: ["Speed of light", "m/s"], qe: ["Elementary charge", "C"], me: ["Electron mass", "kg"], mp: ["Proton mass", "kg"], mn: ["Neutron mass", "kg"], amu: ["Atomic mass unit", "kg"], g0: ["Standard gravity", "m/s²"], Gn: ["Gravitational constant", "m³/(kg·s²)"], mu0: ["Vacuum permeability", "N/A²"], eps0: ["Vacuum permittivity", "F/m"], sigSB: ["Stefan–Boltzmann constant", "W/(m²·K⁴)"], atm: ["Standard atmosphere", "Pa"] };

  /* ================= scalar arithmetic with complex support ================= */
  function needComplex(c) { if (!c.complex) throw MATH("The result is complex. Switch to CMPLX mode to see it."); }
  const sAdd = (a, b) => (isCx(a) || isCx(b) ? normC(C.cadd(toC(a), toC(b))) : radd(a, b));
  const sSub = (a, b) => (isCx(a) || isCx(b) ? normC(C.csub(toC(a), toC(b))) : rsub(a, b));
  const sMul = (a, b) => (isCx(a) || isCx(b) ? normC(C.cmul(toC(a), toC(b))) : rmul(a, b));
  const sDiv = (a, b) => (isCx(a) || isCx(b) ? normC(C.cdiv(toC(a), toC(b))) : rdiv(a, b));
  const sNeg = a => (isCx(a) ? new Cx(-a.re, -a.im) : rneg(a));
  function sPow(a, b, c) {
    if (isCx(a) || isCx(b)) {
      if (isQ(b) && b.d === 1n && absNum(b) <= 64 && isCx(a)) { let n = Number(b.n), base = toC(a), r = new Cx(1, 0); let neg = n < 0; n = Math.abs(n); while (n > 0) { if (n & 1) r = C.cmul(r, base); base = C.cmul(base, base); n = Math.floor(n / 2); } return normC(neg ? C.cdiv(new Cx(1, 0), r) : r); }
      return normC(C.cpow(toC(a), toC(b)));
    }
    if (c.complex && isReal(a) && sgn(a) < 0 && !isInt(b)) return normC(C.cpow(toC(a), toC(b)));
    const r = rpow(a, b); if (r !== null) return r;
    needComplex(c); return normC(C.cpow(toC(a), toC(b)));
  }
  const absNum = q => Math.abs(Number(q.n));
  function bigOf(v, what) { if (!isReal(v) || !isInt(v)) throw ARG((what || "This operation") + " needs whole numbers"); return isQ(v) ? v.n : BigInt(v); }
  function modScalar(a, b) {
    if (isCx(a) || isCx(b)) throw MATH("mod needs real numbers");
    if (isZero(b)) throw MATH("Division by zero");
    if (isQ(a) && isQ(b)) { const f = C.floorQ(rdiv(a, b)); return rsub(a, rmul(b, mkQ(f))); }
    const x = toNum(a), y = toNum(b); return snap(x - y * Math.floor(x / y));
  }

  /* ================= matrices / vectors dispatch ================= */
  function mustBeReal(m) { const chk = v => { if (isCx(v)) throw MATH("Matrix entries must be real"); }; (m.a || []).forEach(r => (Array.isArray(r) ? r.forEach(chk) : chk(r))); }
  function binop(op, a, b, env) {
    const c = env.c;
    if (isScalar(a) && isScalar(b)) {
      switch (op) {
        case "+": case "-": {
          const r = op === "+" ? sAdd(a, b) : sSub(a, b);
          if (!env.flt && typeof r === "number" && isReal(a) && isReal(b) && Math.abs(r) <= 3e-15 * Math.max(Math.abs(toNum(a)), Math.abs(toNum(b)))) return ZERO;
          return r;
        }
        case "divR": { const m = bigOf(a, "÷R"), d = bigOf(b, "÷R"); if (d === 0n) throw MATH("Division by zero"); const L = new Lst([mkQ(m / d), mkQ(m % d)]); L.labels = ["Q", "R"]; L.ans = L.a[0]; return L; }
        case "*": case "·": return sMul(a, b); case "/": return sDiv(a, b);
        case "^": return sPow(a, b, c); case "mod": return modScalar(a, b);
        case "and": case "or": case "xor": case "xnor": case "shl": case "shr": return bitop(op, a, b, c);
      }
    }
    const ma = a instanceof Mat, mb = b instanceof Mat, va = a instanceof Vec, vb = b instanceof Vec;
    if (!(ma || mb || va || vb)) throw ARG("These values cannot be combined");
    if (isCx(a) || isCx(b)) throw MATH("Matrices and vectors must be real");
    switch (op) {
      case "+": case "-":
        if (ma && mb) return N.mAdd(a, b, op === "-");
        if (va && vb) { if (a.a.length !== b.a.length) throw DIM("Vectors must have the same size"); return new Vec(a.a.map((v, i) => (op === "+" ? radd(v, b.a[i]) : rsub(v, b.a[i])))); }
        throw DIM("Cannot add or subtract these different kinds of values");
      case "*":
        if (ma && mb) return N.mMul(a, b);
        if (ma && isScalar(b)) return N.mScale(a, b); if (mb && isScalar(a)) return N.mScale(b, a);
        if (va && isScalar(b)) return new Vec(a.a.map(v => rmul(v, b))); if (vb && isScalar(a)) return new Vec(b.a.map(v => rmul(v, a)));
        if (ma && vb) { const r = N.mMul(a, new Mat(b.a.map(v => [v]))); return new Vec(r.a.map(row => row[0])); }
        if (va && mb) { const r = N.mMul(new Mat([a.a]), b); return new Vec(r.a[0]); }
        if (va && vb) return N.vCross(a, b);
        break;
      case "·":
        if (va && vb) return N.vDot(a, b);
        if ((va || ma) && isScalar(b)) return binop("*", a, b, env); if ((vb || mb) && isScalar(a)) return binop("*", a, b, env);
        break;
      case "/":
        if (ma && isScalar(b)) return N.mScale(a, b, true); if (va && isScalar(b)) return new Vec(a.a.map(v => rdiv(v, b)));
        break;
      case "^": if (ma && isReal(b)) return N.mPow(a, b); break;
    }
    throw DIM("Those sizes or types cannot be combined with “" + op + "”");
  }
  function bitop(op, a, b, c) {
    const x = bigOf(a, "Logic"), y = bigOf(b, "Logic"); let r;
    if (op === "and") r = x & y; else if (op === "or") r = x | y; else if (op === "xor") r = x ^ y; else if (op === "xnor") r = ~(x ^ y);
    else if (op === "shl") r = x << y; else r = x >> y;
    return mkQ(BigInt.asIntN(c.base !== 10 ? 32 : 64, r));
  }

  /* ================= trig with exact special angles ================= */
  function trigReal(kind, a, c) {
    const unit = c.angle === "deg" ? 360 : c.angle === "grad" ? 400 : 0; // units per turn, 0 = radians
    let k12 = null, k8 = null, sv, cv; // k12: twelfths of a turn, k8: eighths of a turn
    if (unit && isQ(a)) { // exact reduction of the angle as a fraction of a turn
      const t = mkQ(a.n, a.d * BigInt(unit)); const T = isQ(t) ? t : mkQ(0n), fq = mkQ(T.n - C.floorQ(T) * T.d, T.d);
      if ((12n % fq.d) === 0n) k12 = Number(fq.n * (12n / fq.d)); if ((8n % fq.d) === 0n) k8 = Number(fq.n * (8n / fq.d));
      const m = Number(C.floorQ(mkQ(fq.n * 8n + fq.d, 2n * fq.d))), r = toNum(rsub(fq, mkQ(BigInt(m), 4n))) * 2 * Math.PI; quad(m, r);
    } else {
      const x = toNum(a), near = step => { const k = Math.round(x / step); return Math.abs(x) < 1e6 && Math.abs(x - k * step) <= 1e-14 * Math.abs(x) ? k : null; };
      const tw = near((unit || 2 * Math.PI) / 12), ei = near((unit || 2 * Math.PI) / 8);
      if (tw !== null) k12 = ((tw % 12) + 12) % 12; if (ei !== null) k8 = ((ei % 8) + 8) % 8;
      if (unit) { const w = x % unit, m = Math.round(w / (unit / 4)); quad(((m % 4) + 4) % 4, (w - m * (unit / 4)) * (2 * Math.PI / unit)); } else { sv = Math.sin(x); cv = Math.cos(x); }
    }
    function quad(m, r) { const S = Math.sin(r), K = Math.cos(r); m %= 4; sv = m === 0 ? S : m === 1 ? K : m === 2 ? -S : -K; cv = m === 0 ? K : m === 1 ? -S : m === 2 ? -K : S; }
    const sinV = () => (k12 !== null ? SIN12[k12] : sv);
    const cosV = () => (k12 !== null ? SIN12[(k12 + 3) % 12] : cv);
    const tanV = () => {
      if (k12 !== null && (k12 === 3 || k12 === 9)) throw MATH("tan is undefined at this angle");
      if (k8 !== null && (k8 % 2 === 1)) return k8 === 1 || k8 === 5 ? ONE : qInt(-1);
      if (k12 === 0 || k12 === 6) return ZERO;
      return unit ? sv / cv : Math.tan(toNum(a));
    };
    switch (kind) {
      case "sin": return sinV(); case "cos": return cosV(); case "tan": return tanV();
      case "csc": { const s = sinV(); if (isZero(s)) throw MATH("csc is undefined at this angle"); return rdiv(ONE, s); }
      case "sec": { const s = cosV(); if (isZero(s)) throw MATH("sec is undefined at this angle"); return rdiv(ONE, s); }
      case "cot": { if (k12 === 0 || k12 === 6) throw MATH("cot is undefined at this angle"); const t2 = (k12 === 3 || k12 === 9) ? ZERO : tanV(); if (isZero(t2)) return ZERO; return rdiv(ONE, t2); }
    }
  }
  const fromRad = (r, c) => (c.angle === "deg" ? r * 180 / Math.PI : c.angle === "grad" ? r * 200 / Math.PI : r);
  const toRadF = (x, c) => (c.angle === "deg" ? x * Math.PI / 180 : c.angle === "grad" ? x * Math.PI / 200 : x);
  function degToCurrent(x, c) { // value written in degrees -> current angle unit
    if (c.angle === "deg") return x; if (c.angle === "grad") return sMul(x, mkQ(10n, 9n)); return sMul(sMul(x, mkQ(1n, 180n)), Math.PI);
  }

  /* ================= environment & AST evaluation ================= */
  function ev(n, env) {
    switch (n.t) {
      case "num": return env.flt ? n.f : n.v;
      case "paren": return ev(n.a, env);
      case "var": {
        const nm = n.name; if (Object.prototype.hasOwnProperty.call(env.loc, nm)) return env.loc[nm];
        if (Object.prototype.hasOwnProperty.call(env.c.vars, nm)) return env.c.vars[nm];
        const e = VAR(nm + " has no value yet. Store one with →" + nm + ".", n.pos); e.missing = [nm]; throw e;
      }
      case "const": return constVal(n.name, env, n);
      case "ans": return n.name === "Ans" ? env.c.ans : env.c.preAns;
      case "stat": { const s = env.c.stat && env.c.stat.vars; if (!s || !(n.name in s)) throw VAR("Run STAT with data first (no value for " + n.name + ").", n.pos); return snap(s[n.name]); }
      case "matvar": { const m = env.c.mats[n.name.slice(3)]; if (!m) throw VAR(n.name + " is empty. Enter it in the matrix editor.", n.pos); return m; }
      case "vecvar": { const m = env.c.vecs[n.name.slice(3)]; if (!m) throw VAR(n.name + " is empty. Enter it in the vector editor.", n.pos); return m; }
      case "un": { const a = ev(n.a, env); if (a instanceof Mat) return N.mScale(a, qInt(-1)); if (a instanceof Vec) return new Vec(a.a.map(rneg)); return sNeg(a); }
      case "bin":
        if (env.c.pctAdd && (n.op === "+" || n.op === "-") && isPct(n.b) && !isPct(n.a)) return at(n, () => { const a = ev(n.a, env), p = ev(n.b, env); return binop(n.op, a, binop("*", a, p, env), env); }); // 200 + 10% = 220
        return at(n, () => binop(n.op, ev(n.a, env), ev(n.b, env), env));
      case "post": return at(n, () => postop(n, ev(n.a, env), env));
      case "polar": { const r = ev(n.a, env), th = ev(n.b, env); if (!env.c.complex) throw SYN("Polar form r∠θ needs CMPLX mode", n.pos); const [x, y] = trigPair(th, env.c, r); return normC(new Cx(toNum(x), toNum(y))); }
      case "call": return at(n, () => callFn(n, env));
      case "list": return buildList(n, env);
      case "store": { const v = ev(n.a, env); return storeVar(n, v, env); }
      case "seq": { let v; for (const it of n.items) v = ev(it, env); return v; }
      case "eq": throw SYN("An equation can only be solved, not calculated. Press = on an equation, or use solve(…)", n.pos);
      case "cmp": { const a = toNum(ev(n.a, env)), b = toNum(ev(n.b, env)); return (n.op === "<" ? a < b : n.op === ">" ? a > b : n.op === "<=" ? a <= b : a >= b) ? ONE : ZERO; }
    }
    throw SYN("Cannot evaluate this", n.pos);
  }
  const isPct = n => (n.t === "post" && n.op === "pct") || (n.t === "bin" && (n.op === "+" || n.op === "-") && isPct(n.a) && isPct(n.b));
  function at(n, f) { try { return f(); } catch (e) { if (e instanceof B.CalcError && e.pos === undefined) e.pos = n.pos; throw e; } }
  function constVal(name, env, n) {
    switch (name) {
      case "pi": return Math.PI; case "e": return Math.E;
      case "i": if (!env.c.complex) throw SYN("i is the imaginary unit — switch to CMPLX mode", n.pos); return new Cx(0, 1);
      case "inf": return Infinity;
    }
    return env.flt ? toNum(physQ[name]) : physQ[name];
  }
  function postop(n, a, env) {
    const c = env.c;
    switch (n.op) {
      case "pct": if (!isScalar(a)) throw ARG("% needs a number"); return sDiv(a, qInt(100));
      case "fact": return factorial(a);
      case "deg": return degToCurrent(a, c);
      case "min": return degToCurrent(sDiv(a, qInt(60)), c);
      case "sec": return degToCurrent(sDiv(a, qInt(3600)), c);
      case "inv": if (a instanceof Mat) return N.mInv(a); if (isScalar(a)) return sDiv(ONE, a); throw ARG("Cannot invert this");
    }
  }
  function factorial(a) {
    if (!isReal(a)) throw ARG("Factorial needs a real number");
    if (isInt(a)) {
      const n = Number(isQ(a) ? a.n : a); if (n < 0) throw MATH("Factorial of a negative integer is undefined"); if (n > 3000) throw MATH("Factorial is too large");
      return mkQ(C.factorialB(BigInt(n)));
    }
    const x = toNum(a); if (x < -0.5 && Number.isInteger(x)) throw MATH("Undefined"); return C.bad(C.gammaFn(x + 1));
  }
  function buildList(n, env) {
    const rows = n.rows.map(r => r.map(x => ev(x, env)));
    const asReal = v => { if (!isReal(v)) throw ARG("Lists, vectors and matrices hold real numbers"); return v; };
    if (rows.length === 1) {
      const r = rows[0]; if (!r.length) throw SYN("Empty brackets", n.pos);
      if (r.every(v => v instanceof Vec)) { const w = r[0].a.length; if (r.some(v => v.a.length !== w)) throw DIM("Matrix rows must have the same length"); return new Mat(r.map(v => v.a)); }
      return new Vec(r.map(asReal));
    }
    const w = rows[0].length; if (rows.some(r => r.length !== w)) throw DIM("Matrix rows must have the same length");
    return new Mat(rows.map(r => r.map(asReal)));
  }
  function storeVar(n, v, env) {
    const c = env.c, name = n.name;
    if (name.startsWith("Mat")) { if (!(v instanceof Mat)) throw ARG("Only a matrix can be stored in " + name, n.pos); c.mats[name.slice(3)] = v; return v; }
    if (name.startsWith("Vct")) { if (!(v instanceof Vec)) throw ARG("Only a vector can be stored in " + name, n.pos); c.vecs[name.slice(3)] = v; return v; }
    if (name === "Ans" || name === "PreAns") throw SYN("Ans cannot be stored into", n.pos);
    if (!isScalar(v)) throw ARG("Only a number can be stored in " + name, n.pos);
    c.vars[name] = v; return v;
  }

  /* ================= function library ================= */
  const want = (a, lo, hi, name) => { if (a.length < lo || a.length > (hi === undefined ? lo : hi)) throw ARG(name + " needs " + (hi === undefined || hi === lo ? lo : lo + "–" + hi) + " value" + (lo === 1 && (hi === undefined || hi === 1) ? "" : "s")); };
  const real = (v, name) => { if (!isReal(v)) throw (isCx(v) ? MATH(name + " needs a real number") : ARG(name + " needs a number")); return v; };
  const flat = args => { const out = []; for (const a of args) { if (a instanceof Vec || a instanceof Lst) out.push(...a.a); else if (a instanceof Mat) a.a.forEach(r => out.push(...r)); else out.push(a); } out.forEach(v => { if (!isReal(v)) throw ARG("Statistics need real numbers"); }); return out; };
  const sumQ = xs => xs.reduce((s, v) => radd(s, v), ZERO);
  function variance(xs, sample) { const n = xs.length; if (n < (sample ? 2 : 1)) throw MATH("Not enough values"); const m = rdiv(sumQ(xs), qInt(n)); const ss = xs.reduce((s, v) => radd(s, rmul(rsub(v, m), rsub(v, m))), ZERO); return rdiv(ss, qInt(sample ? n - 1 : n)); }
  const sqrtR = v => { const r = rsqrt(v); return r === null ? 0 : r; };
  function median(xs) { const s = xs.slice().sort(rcmp), n = s.length; if (!n) throw MATH("No values"); return n % 2 ? s[(n - 1) / 2] : rdiv(radd(s[n / 2 - 1], s[n / 2]), qInt(2)); }
  const fin = (v, c) => (typeof v === "number" ? snap(C.bad(v)) : v);
  function map1(name, fr, fc, dom) {
    return (a, c) => {
      want(a, 1, 1, name); const x = a[0];
      if (isCx(x)) { if (!fc) throw MATH(name + " needs a real number"); return normC(fc(x, c)); }
      real(x, name); const xn = toNum(x);
      if (dom && !dom(xn)) { if (fc && c.complex) return normC(fc(toC(x), c)); throw MATH(name + " is undefined for " + C.decFmt(xn) + (fc ? ". Try CMPLX mode." : "")); }
      return fin(fr(xn, x, c), c);
    };
  }
  const trigFn = kind => (a, c) => { want(a, 1, 1, kind); const x = a[0]; if (isCx(x)) { const z = x; const f = { sin: C.csin, cos: C.ccos, tan: C.ctan }[kind]; if (!f) throw MATH(kind + " does not support complex input"); return normC(f(z)); } real(x, kind); return trigReal(kind, x, c); };
  const itrig = (name, fr, fc, dom) => (a, c) => { want(a, 1, 1, name); const x = a[0]; if (isCx(x)) return normC(fc(x)); real(x, name); const xn = toNum(x); if (dom && !dom(xn)) { if (c.complex) return normC(fc(toC(x))); throw MATH(name + " is undefined for " + C.decFmt(xn) + ". Try CMPLX mode."); } return fin(fromRad(fr(xn), c), c); };
  const hyp = (name, fr, fc, dom) => map1(name, fr, fc, dom);

  function roundHalfAway(x, nd) {
    if (isQ(x)) { const sc = 10n ** BigInt(Math.max(0, nd)); if (nd >= 0) { const n = x.n * sc, d = x.d; const sign = n < 0n ? -1n : 1n; const r = (C.absB(n) * 2n + d) / (2n * d); return mkQ(sign * r, sc); } const sc2 = 10n ** BigInt(-nd); const sign = x.n < 0n ? -1n : 1n; const r = (C.absB(x.n) * 2n + x.d * sc2) / (2n * x.d * sc2); return mkQ(sign * r * sc2); }
    const k = Math.pow(10, nd); return snap(Math.sign(x) * Math.round(Math.abs(x) * k) / k);
  }
  const FN = {
    sin: trigFn("sin"), cos: trigFn("cos"), tan: trigFn("tan"), sec: trigFn("sec"), csc: trigFn("csc"), cot: trigFn("cot"),
    asin: itrig("asin", Math.asin, C.casin, x => Math.abs(x) <= 1), acos: itrig("acos", Math.acos, C.cacos, x => Math.abs(x) <= 1), atan: itrig("atan", Math.atan, C.catan),
    asec: (a, c) => FN.acos([rdiv(ONE, real(a[0], "asec"))], c), acsc: (a, c) => FN.asin([rdiv(ONE, real(a[0], "acsc"))], c), acot: (a, c) => (isZero(real(a[0], "acot")) ? fin(fromRad(Math.PI / 2, c), c) : FN.atan([rdiv(ONE, a[0])], c)),
    sinh: hyp("sinh", Math.sinh, C.csinh), cosh: hyp("cosh", Math.cosh, C.ccosh), tanh: hyp("tanh", Math.tanh, C.ctanh),
    asinh: hyp("asinh", Math.asinh, C.casinh), acosh: hyp("acosh", Math.acosh, C.cacosh, x => x >= 1), atanh: hyp("atanh", Math.atanh, C.catanh, x => Math.abs(x) < 1),
    coth: a => { want(a, 1, 1, "coth"); const x = toNum(real(a[0], "coth")); if (x === 0) throw MATH("coth is undefined at 0"); return fin(1 / Math.tanh(x)); },
    sech: a => { want(a, 1, 1, "sech"); return fin(1 / Math.cosh(toNum(real(a[0], "sech")))); },
    csch: a => { want(a, 1, 1, "csch"); const x = toNum(real(a[0], "csch")); if (x === 0) throw MATH("csch is undefined at 0"); return fin(1 / Math.sinh(x)); },
    acoth: a => { want(a, 1, 1, "acoth"); const x = toNum(real(a[0], "acoth")); if (Math.abs(x) <= 1) throw MATH("acoth needs |x| > 1"); return fin(Math.atanh(1 / x)); },
    asech: a => { want(a, 1, 1, "asech"); const x = toNum(real(a[0], "asech")); if (!(x > 0 && x <= 1)) throw MATH("asech needs 0 < x ≤ 1"); return fin(Math.acosh(1 / x)); },
    acsch: a => { want(a, 1, 1, "acsch"); const x = toNum(real(a[0], "acsch")); if (x === 0) throw MATH("acsch is undefined at 0"); return fin(Math.asinh(1 / x)); },
    exp: map1("exp", (x, q) => (x === 0 ? 1 : Math.exp(x)), C.cexp),
    ln: map1("ln", x => Math.log(x), C.clog, x => x > 0),
    log: (a, c) => { want(a, 1, 2, "log"); if (a.length === 1) return map1("log", x => Math.log10(x), z => { const l = C.clog(z); return new Cx(l.re / Math.LN10, l.im / Math.LN10); }, x => x > 0)(a, c); const x = real(a[0], "log"), b = real(a[1], "log"); if (toNum(x) <= 0 || toNum(b) <= 0 || toNum(b) === 1) throw MATH("log(x, base) needs x > 0, base > 0 and base ≠ 1"); return fin(Math.log(toNum(x)) / Math.log(toNum(b)), c); },
    log2: map1("log2", x => Math.log2(x), z => { const l = C.clog(z); return new Cx(l.re / Math.LN2, l.im / Math.LN2); }, x => x > 0),
    lg: (a, c) => FN.log(a, c),
    sqrt: (a, c) => { want(a, 1, 1, "√"); const x = a[0]; if (isCx(x)) return normC(C.csqrt(x)); real(x, "√"); const r = rsqrt(x); if (r !== null) return r; if (!c.complex) throw MATH("√ of a negative number is complex. Switch to CMPLX mode."); return normC(C.csqrt(toC(x))); },
    cbrt: (a, c) => { want(a, 1, 1, "∛"); const x = real(a[0], "∛"); if (isQ(x)) { const r = C.exactRoot(x, 3); if (r) return r; } return fin(Math.cbrt(toNum(x)), c); },
    root: (a, c) => { want(a, 2, 2, "root"); const n = real(a[0], "root"), x = real(a[1], "root"); if (isZero(n)) throw MATH("The root index cannot be 0"); const nn = toNum(n); if (Number.isInteger(nn) && isQ(x) && nn > 0) { const r = C.exactRoot(x, nn); if (r) return r; } if (toNum(x) < 0 && !(Number.isInteger(nn) && nn % 2 !== 0)) { if (c.complex) return normC(C.cpow(toC(x), toC(rdiv(ONE, n)))); throw MATH("Even root of a negative number is complex. Switch to CMPLX mode."); } return sPow(x, rdiv(ONE, n), c); },
    abs: (a, c) => { want(a, 1, 1, "abs"); const x = a[0]; if (isCx(x)) return snap(C.cabs(x)); if (x instanceof Vec) return N.vNorm(x); if (x instanceof Mat) return new Mat(x.a.map(r => r.map(rabs))); return rabs(real(x, "abs")); },
    sign: (a) => { want(a, 1, 1, "sign"); return qInt(sgn(real(a[0], "sign"))); },
    floor: (a) => { want(a, 1, 1, "floor"); const x = real(a[0], "floor"); return isQ(x) ? mkQ(C.floorQ(x)) : snap(Math.floor(x)); },
    ceil: (a) => { want(a, 1, 1, "ceil"); const x = real(a[0], "ceil"); return isQ(x) ? mkQ(-C.floorQ(new Q(-x.n, x.d))) : snap(Math.ceil(x)); },
    trunc: (a) => { want(a, 1, 1, "trunc"); const x = real(a[0], "trunc"); return isQ(x) ? mkQ(x.n / x.d) : snap(Math.trunc(x)); },
    int: (a, c) => FN.trunc(a, c),
    frac: (a, c) => { want(a, 1, 1, "frac"); const x = real(a[0], "frac"); return rsub(x, FN.trunc([x], c)); },
    round: (a) => { want(a, 1, 2, "round"); const nd = a.length > 1 ? Number(toNum(real(a[1], "round"))) : 0; if (!Number.isInteger(nd) || Math.abs(nd) > 300) throw ARG("round: the digits must be a whole number"); return roundHalfAway(real(a[0], "round"), nd); },
    gamma: (a) => { want(a, 1, 1, "gamma"); const x = real(a[0], "gamma"); if (isQ(x) && x.d === 1n && x.n > 0n && x.n < 2000n) return mkQ(C.factorialB(x.n - 1n)); return C.bad(C.gammaFn(toNum(x))); },
    fact: (a) => { want(a, 1, 1, "fact"); return factorial(real(a[0], "fact")); },
    hypot: (a, c) => { want(a, 2, 2, "hypot"); return sqrtR(radd(rmul(real(a[0], "hypot"), a[0]), rmul(real(a[1], "hypot"), a[1]))); },
    atan2: (a, c) => { want(a, 2, 2, "atan2"); return fin(fromRad(Math.atan2(toNum(real(a[0], "atan2")), toNum(real(a[1], "atan2"))), c), c); },
    degrees: (a) => { want(a, 1, 1, "degrees"); return fin(toNum(real(a[0], "degrees")) * 180 / Math.PI); },
    radians: (a) => { want(a, 1, 1, "radians"); return fin(toNum(real(a[0], "radians")) * Math.PI / 180); },
    min: (a) => { const x = flat(a); if (!x.length) throw ARG("min needs values"); return x.reduce((m, v) => (rcmp(v, m) < 0 ? v : m)); },
    max: (a) => { const x = flat(a); if (!x.length) throw ARG("max needs values"); return x.reduce((m, v) => (rcmp(v, m) > 0 ? v : m)); },
    sum: (a) => sumQ(flat(a)), count: (a) => qInt(flat(a).length),
    prod: (a) => flat(a).reduce((s, v) => rmul(s, v), ONE),
    mean: (a) => { const x = flat(a); if (!x.length) throw ARG("mean needs values"); return rdiv(sumQ(x), qInt(x.length)); },
    median: (a) => median(flat(a)),
    var: (a) => variance(flat(a), true), varp: (a) => variance(flat(a), false),
    stdev: (a) => sqrtR(variance(flat(a), true)), stdevp: (a) => sqrtR(variance(flat(a), false)),
    gcd: (a) => { const x = flat(a); if (x.length < 2) throw ARG("gcd needs two or more values"); let g = 0n; x.forEach(v => { g = C.gcdB(g, bigOf(v, "gcd")); }); return mkQ(g); },
    lcm: (a) => { const x = flat(a); if (x.length < 2) throw ARG("lcm needs two or more values"); let l = 1n; x.forEach(v => { const b = C.absB(bigOf(v, "lcm")); if (b === 0n) { l = 0n; return; } l = l === 0n ? 0n : l / C.gcdB(l, b) * b; }); return mkQ(l); },
    mod: (a) => { want(a, 2, 2, "mod"); return modScalar(a[0], a[1]); },
    quot: (a) => { want(a, 2, 2, "quot"); if (isZero(real(a[1], "quot"))) throw MATH("Division by zero"); return mkQ(C.floorQ(rdiv(real(a[0], "quot"), a[1]))); },
    nPr: (a) => { want(a, 2, 2, "nPr"); const n = bigOf(a[0], "nPr"), r = bigOf(a[1], "nPr"); if (n < 0n || r < 0n || r > n) throw MATH("nPr needs 0 ≤ r ≤ n"); if (r > 5000n) throw MATH("r is too large"); let p = 1n; for (let k = 0n; k < r; k++) p *= n - k; return mkQ(p); },
    nCr: (a) => { want(a, 2, 2, "nCr"); const n = bigOf(a[0], "nCr"); let r = bigOf(a[1], "nCr"); if (n < 0n || r < 0n || r > n) throw MATH("nCr needs 0 ≤ r ≤ n"); if (r > n - r) r = n - r; if (r > 5000n) throw MATH("r is too large"); let p = 1n; for (let k = 1n; k <= r; k++) p = p * (n - r + k) / k; return mkQ(p); },
    isprime: (a) => { want(a, 1, 1, "isprime"); return C.isPrimeB(bigOf(a[0], "isprime")) ? ONE : ZERO; },
    nextprime: (a) => { let n = bigOf(a[0], "nextprime") + 1n; if (n < 2n) n = 2n; while (!C.isPrimeB(n)) n++; return mkQ(n); },
    factor: (a) => { want(a, 1, 1, "factor"); const n = bigOf(a[0], "factor"); if (n < 2n) throw MATH("factor needs a whole number ≥ 2"); const f = C.factorB(n); const m = new Map(); f.forEach(p => m.set(p, (m.get(p) || 0) + 1)); return new Str([...m].map(([p, e]) => (e > 1 ? p + C.sup(e) : String(p))).join(" × ")); },
    Pol: (a, c) => { want(a, 2, 2, "Pol"); const x = toNum(real(a[0], "Pol")), y = toNum(real(a[1], "Pol")); const r = Math.hypot(x, y), t = fromRad(Math.atan2(y, x), c); c.vars.x = c.vars.X = snap(r); c.vars.y = c.vars.Y = snap(t); const L = new Lst([snap(r), snap(t)]); L.labels = ["r", "θ"]; L.ans = L.a[0]; return L; },
    Rec: (a, c) => { want(a, 2, 2, "Rec"); const r = toNum(real(a[0], "Rec")), t = toRadF(toNum(real(a[1], "Rec")), c); const x = r * Math.cos(t), y = r * Math.sin(t); const q = trigPair(a[1], c, r); c.vars.x = c.vars.X = q[0]; c.vars.y = c.vars.Y = q[1]; const L = new Lst(q); L.labels = ["x", "y"]; L.ans = q[0]; return L; },
    conj: (a) => { want(a, 1, 1, "conj"); const z = a[0]; return isCx(z) ? new Cx(z.re, -z.im) : z; },
    arg: (a, c) => { want(a, 1, 1, "arg"); const z = toC(a[0]); return fin(fromRad(C.carg(z), c), c); },
    Re: (a) => { want(a, 1, 1, "Re"); return isCx(a[0]) ? snap(a[0].re) : a[0]; },
    Im: (a) => { want(a, 1, 1, "Im"); return isCx(a[0]) ? snap(a[0].im) : ZERO; },
    polar: (a, c) => { want(a, 1, 1, "polar"); const z = toC(a[0]); return new Lst([snap(C.cabs(z)), fin(fromRad(C.carg(z), c), c)]); },
    rand: (a, c) => qApprox(c.rng()), randn: (a, c) => { const u = 1 - c.rng(), v = c.rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },
    RanInt: (a, c) => { want(a, 2, 2, "RanInt"); const lo = Number(bigOf(a[0], "RanInt")), hi = Number(bigOf(a[1], "RanInt")); if (hi < lo) throw ARG("RanInt: the second value must not be smaller"); return qInt(lo + Math.floor(c.rng() * (hi - lo + 1))); },
    det: (a) => { want(a, 1, 1, "det"); return N.mDet(needMat(a[0], "det")); },
    trn: (a) => { want(a, 1, 1, "trn"); return N.mTrn(needMat(a[0], "trn")); }, transpose: (a) => FN.trn(a),
    identity: (a) => { want(a, 1, 1, "identity"); const n = Number(bigOf(a[0], "identity")); if (n < 1 || n > 12) throw ARG("identity: size 1 to 12"); return N.mIdent(n); },
    ref: (a) => N.mRref(needMat(a[0], "ref"), false).m, rref: (a) => N.mRref(needMat(a[0], "rref"), true).m,
    rank: (a) => qInt(N.mRref(needMat(a[0], "rank"), false).rank), trace: (a) => N.mTrace(needMat(a[0], "trace")),
    eigval: (a) => new Lst(N.mEig(needMat(a[0], "eigval"))),
    inv: (a) => { want(a, 1, 1, "inv"); if (a[0] instanceof Mat) return N.mInv(a[0]); if (isScalar(a[0])) return sDiv(ONE, a[0]); throw ARG("inv needs a number or a matrix"); },
    norm: (a) => { want(a, 1, 1, "norm"); const x = a[0]; if (x instanceof Vec) return N.vNorm(x); if (x instanceof Mat) { let s = ZERO; x.a.forEach(r => r.forEach(v => { s = radd(s, rmul(v, v)); })); return sqrtR(s); } return FN.abs(a); },
    dot: (a) => { want(a, 2, 2, "dot"); return N.vDot(needVec(a[0], "dot"), needVec(a[1], "dot")); },
    cross: (a) => { want(a, 2, 2, "cross"); return N.vCross(needVec(a[0], "cross"), needVec(a[1], "cross")); },
    angle: (a, c) => { want(a, 2, 2, "angle"); const u = needVec(a[0], "angle"), v = needVec(a[1], "angle"); const d = toNum(N.vDot(u, v)), m = toNum(N.vNorm(u)) * toNum(N.vNorm(v)); if (m === 0) throw MATH("A zero vector has no angle"); return fin(fromRad(Math.acos(Math.max(-1, Math.min(1, d / m))), c), c); },
    unit: (a) => { want(a, 1, 1, "unit"); const v = needVec(a[0], "unit"), m = N.vNorm(v); if (isZero(m)) throw MATH("A zero vector has no direction"); return new Vec(v.a.map(x => rdiv(x, m))); },
    roots: (a) => { const co = a.length === 1 && (a[0] instanceof Vec || a[0] instanceof Lst) ? a[0].a : a; co.forEach(v => real(v, "roots")); return new Lst(N.polyRoots(co)); },
    erf: map1("erf", x => C.erf(x)), erfc: map1("erfc", x => C.erfc(x)),
    normpdf: (a) => { want(a, 1, 3, "normpdf"); const mu = a[1] === undefined ? 0 : toNum(a[1]), s = a[2] === undefined ? 1 : toNum(a[2]); if (s <= 0) throw MATH("σ must be positive"); return fin(C.normPdf((toNum(a[0]) - mu) / s) / s); },
    normcdf: (a) => { want(a, 1, 3, "normcdf"); const mu = a[1] === undefined ? 0 : toNum(a[1]), s = a[2] === undefined ? 1 : toNum(a[2]); if (s <= 0) throw MATH("σ must be positive"); return fin(C.normCdf((toNum(a[0]) - mu) / s)); },
    normrange: (a) => { want(a, 2, 4, "normrange"); const mu = a[2] === undefined ? 0 : toNum(a[2]), s = a[3] === undefined ? 1 : toNum(a[3]); if (s <= 0) throw MATH("σ must be positive"); return fin(C.normCdf((toNum(a[1]) - mu) / s) - C.normCdf((toNum(a[0]) - mu) / s)); },
    invnorm: (a) => { want(a, 1, 3, "invnorm"); const mu = a[1] === undefined ? 0 : toNum(a[1]), s = a[2] === undefined ? 1 : toNum(a[2]); if (s <= 0) throw MATH("σ must be positive"); return fin(mu + s * C.normInv(toNum(a[0]))); },
    binompdf: (a) => { want(a, 3, 3, "binompdf"); const n = Number(bigOf(a[0], "binompdf")), p = toNum(a[1]), k = Number(bigOf(a[2], "binompdf")); if (n < 0 || p < 0 || p > 1) throw MATH("n ≥ 0 and 0 ≤ p ≤ 1 required"); return fin(C.binomPdf(n, p, k)); },
    binomcdf: (a) => { want(a, 3, 3, "binomcdf"); const n = Number(bigOf(a[0], "binomcdf")), p = toNum(a[1]), k = Number(bigOf(a[2], "binomcdf")); if (n < 0 || p < 0 || p > 1) throw MATH("n ≥ 0 and 0 ≤ p ≤ 1 required"); return fin(C.binomCdf(n, p, k)); },
    binominv: (a) => { want(a, 3, 3, "binominv"); const pr = toNum(a[0]), n = Number(bigOf(a[1], "binominv")), p = toNum(a[2]); if (!(pr > 0 && pr < 1)) throw MATH("Probability must be between 0 and 1"); let k = 0; while (k < n && C.binomCdf(n, p, k) < pr - 1e-12) k++; return qInt(k); },
    poissonpdf: (a) => { want(a, 2, 2, "poissonpdf"); const mu = toNum(a[0]); if (mu <= 0) throw MATH("The mean must be positive"); return fin(C.poisPdf(mu, Number(bigOf(a[1], "poissonpdf")))); },
    poissoncdf: (a) => { want(a, 2, 2, "poissoncdf"); const mu = toNum(a[0]); if (mu <= 0) throw MATH("The mean must be positive"); return fin(C.poisCdf(mu, Number(bigOf(a[1], "poissoncdf")))); },
    tcdf: (a) => { want(a, 2, 2, "tcdf"); const df = toNum(a[1]); if (df <= 0) throw MATH("Degrees of freedom must be positive"); return fin(C.tCdf(toNum(a[0]), df)); },
    tinv: (a) => { want(a, 2, 2, "tinv"); const df = toNum(a[1]); if (df <= 0) throw MATH("Degrees of freedom must be positive"); const p = toNum(a[0]); return fin(C.bisectInv(t => C.tCdf(t, df), p, -10, 10)); },
    chi2cdf: (a) => { want(a, 2, 2, "chi2cdf"); const df = toNum(a[1]); if (df <= 0) throw MATH("Degrees of freedom must be positive"); return fin(toNum(a[0]) <= 0 ? 0 : C.chi2Cdf(toNum(a[0]), df)); },
    chi2inv: (a) => { want(a, 2, 2, "chi2inv"); const df = toNum(a[1]); if (df <= 0) throw MATH("Degrees of freedom must be positive"); return fin(C.bisectInv(x => (x <= 0 ? 0 : C.chi2Cdf(x, df)), toNum(a[0]), 0, 10)); },
    fcdf: (a) => { want(a, 3, 3, "fcdf"); return fin(C.fCdf(toNum(a[0]), toNum(a[1]), toNum(a[2]))); },
    finv: (a) => { want(a, 3, 3, "finv"); const d1 = toNum(a[1]), d2 = toNum(a[2]); return fin(C.bisectInv(x => (x <= 0 ? 0 : C.fCdf(x, d1, d2)), toNum(a[0]), 0, 10)); },
    not: (a, c) => { want(a, 1, 1, "not"); return mkQ(BigInt.asIntN(c.base !== 10 ? 32 : 64, ~bigOf(a[0], "not"))); },
    neg: (a, c) => { want(a, 1, 1, "neg"); return mkQ(BigInt.asIntN(c.base !== 10 ? 32 : 64, -bigOf(a[0], "neg"))); }
  };
  const needMat = (v, n) => { if (!(v instanceof Mat)) throw ARG(n + " needs a matrix"); return v; };
  const needVec = (v, n) => { if (!(v instanceof Vec)) throw ARG(n + " needs a vector"); return v; };
  const qApprox = x => mkQ(BigInt(Math.floor(x * 1e12)), 10n ** 12n);
  function trigPair(ang, c, r) { // r·cos / r·sin of an angle in the current unit, exact for special angles
    const cs = trigReal("cos", ang, c), sn = trigReal("sin", ang, c); const R = isReal(r) ? r : r;
    return [snapOr(rmul(R, cs)), snapOr(rmul(R, sn))];
  }
  const snapOr = v => (typeof v === "number" ? snap(v) : v);

  /* ---- special forms that bind a variable ---- */
  function bindFn(node, env, expr, vname) { // returns x => float
    const e2 = { c: env.c, loc: Object.assign(Object.create(null), env.loc), flt: true, depth: env.depth + 1 };
    const target = expr.t === "eq" ? { t: "bin", op: "-", a: expr.a, b: expr.b } : expr;
    return x => { e2.loc[vname] = x; const v = ev(target, e2); if (isCx(v)) throw MATH("The function must be real"); if (!isReal(v)) throw ARG("The function must give a number"); return toNum(v); };
  }

  /* ---- equations: exact polynomial path, numeric fallback ---- */
  function qEq(a, b) { return isQ(a) && isQ(b) && a.n === b.n && a.d === b.d; }
  function polyCoefs(node, v, env) { // coefficients (high→low) when node is a polynomial in v with rational coefficients, else null
    const e2 = { c: env.c, loc: Object.assign(Object.create(null), env.loc), flt: false, depth: env.depth + 1 };
    const target = node.t === "eq" ? { t: "bin", op: "-", a: node.a, b: node.b } : node;
    const F = x => { e2.loc[v] = x; const r = ev(target, e2); if (!isQ(r)) throw new Error("np"); return r; };
    try {
      const D = 10, ys = []; for (let k = 0; k <= D; k++) ys.push(F(mkQ(BigInt(k))));
      // forward differences
      const dif = []; let row = ys.slice(); for (let k = 0; k <= D; k++) { dif.push(row[0]); row = row.slice(1).map((y, i) => rsub(y, row[i])); }
      // Newton → monomial: p = Σ dif[k]/k! · x(x-1)…(x-k+1)
      let poly = [ZERO]; let basis = [ONE]; let fact = 1n; // coefficient arrays low→high
      for (let k = 0; k <= D; k++) {
        if (k > 0) fact *= BigInt(k);
        const term = basis.map(c => rmul(c, rdiv(dif[k], mkQ(fact))));
        poly = addPoly(poly, term);
        basis = mulPoly(basis, [qInt(-k), ONE]);
      }
      const chk = [mkQ(11n), mkQ(12n), mkQ(-1n), mkQ(-7n), mkQ(37n, 7n), mkQ(-5n, 3n)];
      for (const x of chk) { if (!qEq(F(x), evalPolyQ(poly, x))) return null; }
      while (poly.length > 1 && isZero(poly[poly.length - 1])) poly.pop();
      return poly.slice().reverse();
    } catch (err) { if (err instanceof B.CalcError || err.message === "np") return null; throw err; }
  }
  function addPoly(a, b) { const n = Math.max(a.length, b.length), o = []; for (let i = 0; i < n; i++) o.push(radd(a[i] || ZERO, b[i] || ZERO)); return o; }
  function mulPoly(a, b) { const o = new Array(a.length + b.length - 1).fill(ZERO); a.forEach((x, i) => b.forEach((y, j) => { o[i + j] = radd(o[i + j], rmul(x, y)); })); return o; }
  function evalPolyQ(p, x) { let s = ZERO; for (let i = p.length - 1; i >= 0; i--) s = radd(rmul(s, x), p[i]); return s; }
  function eqRoots(c, node, v, guess, env) {
    const co = polyCoefs(node, v, env);
    if (co && co.length >= 2) {
      let rs = N.polyRoots(co);
      if (!c.complex) rs = rs.filter(r => !isCx(r));
      if (!rs.length) throw MATH("No real solution. Switch to CMPLX mode to see complex roots.");
      const dist = r => Math.abs((isCx(r) ? Math.hypot(r.re - guess, r.im) : toNum(r) - guess));
      return { roots: rs.slice().sort((a, b) => dist(a) - dist(b) || 0), exact: true, degree: co.length - 1, coefs: co };
    }
    if (co && co.length === 1) throw MATH(isZero(co[0]) ? "Every value satisfies this equation" : "This equation has no solution");
    const f = bindFn(node, env, node, v); const roots = N.findRoots(f, guess);
    if (!roots.length) throw MATH("No solution found near " + C.decFmt(guess) + ". Try another guess.");
    return { roots: roots.map(snap), exact: false };
  }
  const varName = (nd, dflt) => (nd && nd.t === "var" ? nd.name : dflt);
  const numArg = (v, name) => { if (isCx(v) || !isReal(v)) throw ARG(name + " needs a real number"); return toNum(v); };
  function special(n, env) {
    const a = n.args, name = n.name;
    if (env.depth > 6) throw MATH("Calculations are nested too deeply");
    if (name === "int" || name === "integ") {
      if (a.length !== 3 && a.length !== 4) throw ARG("∫ needs (function, lower, upper) or (function, variable, lower, upper)");
      const v = a.length === 4 ? varName(a[1], "x") : "x"; const k = a.length === 4 ? 2 : 1;
      const f = bindFn(n, env, a[0], v); const lo = numArg(ev(a[k], env), "∫ lower limit"), hi = numArg(ev(a[k + 1], env), "∫ upper limit");
      let r = N.integrate(f, lo, hi);
      if (r !== 0 && Math.abs(r) < 1e-12) { const A = Math.max(lo, -50), Z = Math.min(hi, 50); let m = 0; for (let i = 1; i < 40; i++) { try { m = Math.max(m, Math.abs(f(A + (Z - A) * i / 40))); } catch (e) { /* undefined here */ } } if (Math.abs(r) < 2e-15 * m * Math.abs(Z - A)) r = 0; }
      return snap(C.bad(r));
    }
    if (name === "diff" || name === "diff2") {
      if (a.length !== 2 && a.length !== 3) throw ARG("d/dx needs (function, point) or (function, variable, point)");
      const v = a.length === 3 ? varName(a[1], "x") : "x"; const f = bindFn(n, env, a[0], v); const x0 = numArg(ev(a[a.length - 1], env), "d/dx point");
      let r = name === "diff" ? N.derivative(f, x0) : N.derivative2(f, x0);
      if (r !== 0 && Math.abs(r) < 1e-7) { let m = 0; for (const h of [-0.05, 0.05, 0.03]) { try { m = Math.max(m, Math.abs(f(x0 + h * Math.max(1, Math.abs(x0))))); } catch (e) { /* undefined here */ } } if (Math.abs(r) < (name === "diff" ? 1e-12 : 1e-9) * m) r = 0; }
      return snap(C.bad(r));
    }
    if (name === "nsum" || name === "nprod") {
      want(a, 4, 4, name === "nsum" ? "Σ" : "Π"); const v = varName(a[1], "k"); const lo = ev(a[2], env), hi = ev(a[3], env);
      const l = bigOf(lo, "Σ range"), h = bigOf(hi, "Σ range"); if (h - l > 1000000n) throw MATH("Too many terms (limit 1,000,000)");
      const e2 = { c: env.c, loc: Object.assign(Object.create(null), env.loc), flt: env.flt, depth: env.depth + 1 };
      let acc = name === "nsum" ? ZERO : ONE;
      const CAP = 1n << 400n;
      for (let k = l; k <= h; k++) {
        e2.loc[v] = env.flt ? Number(k) : mkQ(k); const t = ev(a[0], e2); if (!isScalar(t)) throw ARG("Σ and Π need numbers");
        acc = name === "nsum" ? sAdd(acc, t) : sMul(acc, t);
        if (isQ(acc) && (acc.d > CAP || acc.n > CAP || acc.n < -CAP)) { acc = name === "nprod" && acc.d === 1n && C.absB(acc.n) < (1n << 4000n) ? acc : toNum(acc); }
      }
      return acc;
    }
    if (name === "lim") {
      want(a, 3, 3, "lim"); const v = varName(a[1], "x"); const f = bindFn(n, env, a[0], v); const x0 = ev(a[2], env);
      const lv = N.limit(f, numArg(x0, "lim"));
      if (lv === Infinity || lv === -Infinity) return new Str(lv > 0 ? "∞" : C.MINUS + "∞");
      const ra = C.ratApprox(lv, 1000, 1e-9); if (ra && lv !== 0) return rdiv(qInt(ra[0]), qInt(ra[1]));
      return snap(lv);
    }
    if (name === "solve" || name === "solveall") {
      if (a.length < 1 || a.length > 3) throw ARG("solve(equation, variable, guess)");
      const v = a.length >= 2 ? varName(a[1], "x") : (firstFree(a[0], env) || "x"); const g = a.length === 3 ? numArg(ev(a[2], env), "solve guess") : 0;
      const res = eqRoots(env.c, a[0], v, g, env);
      if (name === "solve") { env.c.vars[v] = isCx(res.roots[0]) ? res.roots[0] : snap(toNum(res.roots[0])); return res.roots[0]; }
      return new Lst(res.roots);
    }
    throw SYN("Unknown function " + name, n.pos);
  }
  function firstFree(node, env) { const fv = [...B.freeVars(node)]; const unset = fv.filter(x => !(x in env.c.vars)); return unset[0] || fv[0] || null; }
  function callFn(n, env) {
    const c = env.c, name = n.name;
    if (B.SPECIAL.has(name) && !(name === "int" && n.args.length < 3)) return special(n, env);
    if (name === "f" || name === "g") {
      const src = c.fns[name]; if (!src) throw VAR("Function " + name + "(x) is empty. Define it in TABLE or with the f(x) key.", n.pos);
      if (n.args.length !== 1) throw ARG(name + "(x) takes one value");
      if (env.depth > 6) throw MATH("Calculations are nested too deeply");
      const x = ev(n.args[0], env); const e2 = { c, loc: Object.assign(Object.create(null), env.loc), flt: env.flt, depth: env.depth + 1 }; e2.loc.x = x;
      return ev(c.parseCached(src), e2);
    }
    const f = FN[name]; if (!f) throw SYN("Unknown function “" + name + "”", n.pos);
    return f(n.args.map(x => ev(x, env)), c);
  }

  /* ================= formatting ================= */
  const DEFAULT_FMT = { mode: "auto", digits: 6, out: "auto", mixed: false, cplx: "rect" };
  function stripTwoFive(d) { let k2 = 0, k5 = 0; while (d % 2n === 0n) { d /= 2n; k2++; } while (d % 5n === 0n) { d /= 5n; k5++; } return d === 1n ? Math.max(k2, k5) : -1; }
  function fmtQ(q, f) {
    const sign = q.n < 0n ? C.MINUS : "";
    if (q.d === 1n) {
      const ds = C.absB(q.n).toString();
      if (f.mode !== "auto" && f.mode !== "norm1" && f.mode !== "norm2") return { p: C.decFmt(toNum(q), f), s: "" };
      if (ds.length <= 15) return { p: sign + ds, s: "" };
      if (isFinite(toNum(q))) return { p: C.decFmt(toNum(q), f), s: ds.length <= 60 ? sign + ds : "" };
      return { p: C.bigDecFmt(q.n), s: "" };
    }
    const dec = C.decFmt(toNum(q), f);
    if (f.out === "dec" || (f.mode !== "auto" && f.mode !== "norm1" && f.mode !== "norm2")) return { p: dec, s: "" };
    const k = stripTwoFive(q.d);
    if (k >= 0) { const digs = (C.absB(q.n) * 10n ** BigInt(k) / q.d).toString().length; if (digs <= 12) return { p: dec, s: fracText(q, f), frac: fracParts(q, f) }; }
    const len = C.absB(q.n).toString().length + q.d.toString().length;
    if (len > 16) return { p: dec, s: "" };
    return { p: fracText(q, f), s: dec, frac: fracParts(q, f) };
  }
  function fracParts(q, f) { const n = C.absB(q.n), whole = f.mixed && n > q.d ? n / q.d : 0n; return { neg: q.n < 0n, whole: whole ? whole.toString() : "", num: (n - whole * q.d).toString(), den: q.d.toString() }; }
  function fracText(q, f) { const p = fracParts(q, f); return (p.neg ? C.MINUS : "") + (p.whole ? p.whole + " " : "") + p.num + "/" + p.den; }
  function fmtFloat(v, f) {
    if (v === 0) return { p: C.decFmt(0, f), s: "" };
    const dec = C.decFmt(v, f);
    if (f.out === "dec" || (f.mode !== "auto" && f.mode !== "norm1" && f.mode !== "norm2")) return { p: dec, s: "" };
    const id = C.identify(v);
    if (id && id.kind === "frac") { const m = /\/(\d+)$/.exec(id.text); if (m && stripTwoFive(BigInt(m[1])) >= 0) return { p: dec, s: "" }; }
    if (id) return { p: id.text, s: dec, kind: id.kind };
    return { p: dec, s: "" };
  }
  function fmtReal(x, f) { return isQ(x) ? fmtQ(x, f) : fmtFloat(x, f); }
  function fmtComplex(z, f, c) {
    const g = Object.assign({}, f, { out: f.out });
    if (f.cplx === "polar") {
      const r = fmtReal(snap(C.cabs(z)), g).p, th = fmtReal(snap(fromRad(C.carg(z), c)), g).p; return { p: r + "∠" + th, s: "" };
    }
    const part = x => fmtReal(snap(x), g).p;
    const re = z.re === 0 ? "" : part(z.re); const ia = Math.abs(z.im); let im = part(ia); if (im === "1") im = "";
    const sign = z.im < 0 ? C.MINUS : "+"; const imS = (im.includes("/") ? "(" + im + ")" : im) + "i";
    return { p: re ? re + sign + imS : (z.im < 0 ? C.MINUS : "") + imS, s: "" };
  }
  function format(v, f, c) {
    f = Object.assign({}, DEFAULT_FMT, f || {}); c = c || { angle: "deg" };
    if (isReal(v)) { const r = fmtReal(v, f); return { kind: "real", primary: r.p, secondary: r.s, frac: r.frac, copy: toExpr(v) }; }
    if (isCx(v)) { const r = fmtComplex(v, f, c); return { kind: "cx", primary: r.p, secondary: r.s, copy: toExpr(v) }; }
    if (v instanceof Mat) return { kind: "mat", rows: v.a.map(r => r.map(x => fmtReal(x, f).p)), primary: "[" + v.a.map(r => r.map(x => fmtReal(x, f).p).join("  ")).join("; ") + "]", copy: toExpr(v) };
    if (v instanceof Vec) return { kind: "vec", cells: v.a.map(x => fmtReal(x, f).p), primary: "[" + v.a.map(x => fmtReal(x, f).p).join(", ") + "]", copy: toExpr(v) };
    if (v instanceof Lst) return { kind: "lst", labels: v.labels, cells: v.a.map(x => (isCx(x) ? fmtComplex(x, f, c).p : fmtReal(x, f).p)), primary: v.a.map(x => (isCx(x) ? fmtComplex(x, f, c).p : fmtReal(x, f).p)).join(",  "), copy: toExpr(v) };
    if (v instanceof Str) return { kind: "str", primary: v.s, copy: v.s };
    return { kind: "str", primary: String(v), copy: String(v) };
  }
  function toExpr(v) {
    if (isQ(v)) return v.d === 1n ? (v.n < 0n ? "(" + v.n + ")" : String(v.n)) : "(" + v.n + "/" + v.d + ")";
    if (typeof v === "number") { const s = String(v); return v < 0 ? "(" + s + ")" : s; }
    if (isCx(v)) return "(" + String(v.re) + (v.im < 0 ? "-" : "+") + String(Math.abs(v.im)) + "i)";
    if (v instanceof Mat) return "[" + v.a.map(r => r.map(x => toExpr(x)).join(",")).join(";") + "]";
    if (v instanceof Vec) return "[" + v.a.map(x => toExpr(x)).join(",") + "]";
    if (v instanceof Lst) return "[" + v.a.map(x => toExpr(x)).join(",") + "]";
    if (v instanceof Str) return v.s;
    return String(v);
  }
  /* degrees → D°M′S″ text */
  function toDMS(x) {
    const neg = x < 0; x = Math.abs(x); let d = Math.floor(x + 1e-12); let m = Math.floor((x - d) * 60 + 1e-9); let s = ((x - d) * 60 - m) * 60; s = Math.round(s * 1e6) / 1e6; if (s >= 60) { s -= 60; m++; } if (m >= 60) { m -= 60; d++; }
    return (neg ? C.MINUS : "") + d + "°" + m + "′" + C.decFmt(s) + "″";
  }

  /* ================= the Calc object ================= */
  class Calc {
    constructor(o) {
      o = o || {}; this.angle = o.angle || "deg"; this.complex = !!o.complex; this.base = o.base || 10; this.rng = o.rng || Math.random;
      this.vars = { M: ZERO }; this.mats = {}; this.vecs = {}; this.ans = ZERO; this.preAns = ZERO; this.fns = { f: "", g: "" }; this.stat = null;
      this.fmt = Object.assign({}, DEFAULT_FMT, o.fmt || {}); this._cache = new Map();
    }
    parseCached(src) { let a = this._cache.get(src); if (!a) { a = B.parse(src, { base: this.base }); if (this._cache.size > 300) this._cache.clear(); this._cache.set(src, a); } return a; }
    env() { return { c: this, loc: Object.create(null), flt: false, depth: 0 }; }
    /* evaluate to a raw value (throws CalcError). Does not touch Ans. */
    evaluate(src) { return this._evalAst(this.parseCached(String(src))); }
    _evalAst(ast) {
      const env = this.env();
      const missing = [...B.freeVars(ast)].filter(n => !(n in this.vars));
      if (missing.length && !B.hasEq(ast)) { const e = VAR(missing.join(", ") + (missing.length > 1 ? " have" : " has") + " no value yet", ast.pos); e.missing = missing; throw e; }
      return ev(ast, env);
    }
    /* run one entry like pressing =: updates Ans, handles equations, returns a record */
    run(src, opts) {
      opts = opts || {}; let text = String(src).trim(); if (!text) return { ok: false, empty: true };
      if (opts.autoAns !== false && /^[+*/^×÷·]/.test(text)) text = "Ans" + text;
      try {
        const ast = this.parseCached(text);
        let v;
        if (B.hasEq(ast)) v = this._solveEq(ast, opts.solveFor, opts.guess);
        else v = this._evalAst(ast);
        if (isReal(v) && typeof v === "number") v = C.bad(v);
        this.preAns = this.ans; this.ans = v.ans !== undefined ? v.ans : v; if (v instanceof Mat) this.mats.Ans = v; if (v instanceof Vec) this.vecs.Ans = v;
        const d = format(v, opts.fmt || this.fmt, this);
        const rec = { ok: true, value: v, display: d, expr: text, solved: B.hasEq(ast) }; if (rec.solved && this._lastSolved) rec.variable = this._lastSolved.variable; return rec;
      } catch (e) {
        if (!(e instanceof B.CalcError)) { if (e instanceof RangeError) e = MATH("The calculation is too large"); else throw e; }
        return { ok: false, error: e, label: e.label, message: e.message, pos: e.pos, missing: e.missing, expr: text };
      }
    }
    _solveEq(ast, solveFor, guess) {
      const node = ast.t === "paren" ? ast.a : ast;
      if (node.t !== "eq") throw SYN("Put the equation on its own, e.g. x^2−4=0");
      const fv = [...B.freeVars(node)]; const unset = fv.filter(x => !(x in this.vars));
      let v = solveFor || null;
      if (!v) {
        if (unset.length > 1) { const e = VAR("More than one unknown (" + unset.join(", ") + "). Give values to all but one.", node.pos); e.missing = unset; e.solveFor = true; throw e; }
        v = unset[0] || (fv.includes("x") ? "x" : fv[0]);
      } else if (!fv.includes(v)) throw VAR(v + " does not appear in this equation", node.pos);
      if (!v) throw SYN("There is no unknown in this equation");
      const rest = fv.filter(x => x !== v && !(x in this.vars));
      if (rest.length) { const e = VAR(rest.join(", ") + (rest.length > 1 ? " have" : " has") + " no value yet", node.pos); e.missing = rest; throw e; }
      const res = eqRoots(this, node, v, guess || 0, this.env());
      let roots = res.roots; if (res.exact) { roots = roots.slice().sort((a, b) => (isCx(a) || isCx(b) ? (isCx(a) - isCx(b)) || (isCx(a) ? a.re - b.re : toNum(a) - toNum(b)) : toNum(a) - toNum(b))); const out = []; roots.forEach(r => { const dup = out.some(o => (isCx(o) || isCx(r) ? Math.hypot(toC(o).re - toC(r).re, toC(o).im - toC(r).im) : Math.abs(toNum(o) - toNum(r))) <= 1e-9 * Math.max(1, Math.abs(isCx(r) ? C.cabs(r) : toNum(r)))); if (!dup) out.push(r); }); roots = out; }
      this._lastSolved = { variable: v, roots, exact: res.exact };
      if (roots.length === 1) return roots[0]; const L = new Lst(roots); L.ans = roots[0]; return L;
    }
    format(v, f) { return format(v, f || this.fmt, this); }
    setVar(name, v) { this.vars[name] = v; }
    exportState() {
      const o = { angle: this.angle, complex: this.complex, fmt: this.fmt, vars: {}, mats: {}, vecs: {}, fns: this.fns, ans: toExpr(this.ans) };
      Object.keys(this.vars).forEach(k => { o.vars[k] = toExpr(this.vars[k]); }); Object.keys(this.mats).forEach(k => { o.mats[k] = toExpr(this.mats[k]); }); Object.keys(this.vecs).forEach(k => { o.vecs[k] = toExpr(this.vecs[k]); });
      return o;
    }
    importState(o) {
      if (!o || typeof o !== "object") return;
      const old = { angle: this.angle, complex: this.complex }; this.angle = o.angle || "deg"; this.complex = true;
      const load = s => { try { return this.evaluate(s); } catch (e) { return null; } };
      if (o.fmt) this.fmt = Object.assign({}, DEFAULT_FMT, o.fmt);
      Object.keys(o.vars || {}).forEach(k => { const v = load(o.vars[k]); if (v !== null && isScalar(v)) this.vars[k] = v; });
      Object.keys(o.mats || {}).forEach(k => { const v = load(o.mats[k]); if (v instanceof Mat) this.mats[k] = v; });
      Object.keys(o.vecs || {}).forEach(k => { const v = load(o.vecs[k]); if (v instanceof Vec) this.vecs[k] = v; });
      if (o.fns) this.fns = Object.assign({ f: "", g: "" }, o.fns); if (o.ans) { const v = load(o.ans); if (v !== null) this.ans = v; }
      this.complex = !!o.complex; if (!("M" in this.vars)) this.vars.M = ZERO;
    }
    /* evaluate f(x) for a table / plot; returns a float or NaN */
    fnValue(src, x) { try { const e = this.env(); e.loc.x = x; const v = ev(this.parseCached(src), e); return isCx(v) ? NaN : isReal(v) ? toNum(v) : NaN; } catch (err) { return NaN; } }
  }

  B.Calc = Calc; B.create = o => new Calc(o);
  B.format = format; B.toExpr = toExpr; B.toDMS = toDMS; B.FN = FN; B.constInfo = CONST_INFO; B.physQ = physQ; B.DEFAULT_FMT = DEFAULT_FMT; B.ev = ev;
  B.values = { isScalar, isReal, Mat, Vec, Lst, Str };
})(typeof window !== "undefined" ? window : globalThis);
/* ---- modes: STAT, TABLE, BASE-N, EQN, INEQ (loaded after the evaluator) ---- */
(function (root) {
  "use strict";
  const B = root.BenchCalc, C = B.core, N = B.num, Calc = B.Calc;
  const { MATH, SYN, ARG, Q, mkQ, qInt, ZERO, ONE, isQ, isCx, toNum, isZero, radd, rsub, rmul, rdiv, rneg, rcmp, snap, Cx } = C;
  const { Mat, Vec, Lst, Str } = N;
  const isReal = v => v instanceof Q || typeof v === "number";
  const R = v => { if (!isReal(v)) throw ARG("Statistics need real numbers"); return v; };
  const sum = xs => xs.reduce((s, v) => radd(s, v), ZERO);
  const mul = (a, b) => rmul(a, b);
  const num = v => toNum(v);
  const keep = v => (typeof v === "number" ? snap(C.bad(v)) : v);

  /* ================= STAT ================= */
  function expand(xs, fr) { // frequency expansion
    if (!fr) return xs.slice(); const o = []; xs.forEach((x, i) => { const n = Number(fr[i] === undefined ? 1 : toNum(fr[i])); if (!Number.isInteger(n) || n < 0) throw ARG("Frequencies must be whole numbers ≥ 0"); if (o.length + n > 20000) throw MATH("Too many data points"); for (let k = 0; k < n; k++) o.push(x); }); return o;
  }
  function medianOf(s) { const n = s.length; return n % 2 ? s[(n - 1) / 2] : rdiv(radd(s[n / 2 - 1], s[n / 2]), qInt(2)); }
  function quartiles(sorted) {
    const n = sorted.length; if (n < 2) return { q1: sorted[0], q3: sorted[0] };
    const h = Math.floor(n / 2); const lo = sorted.slice(0, h), hi = sorted.slice(n - h);
    return { q1: medianOf(lo), q3: medianOf(hi) };
  }
  function oneVar(xsRaw, fr) {
    const xs = expand(xsRaw.map(R), fr); const n = xs.length; if (!n) throw ARG("Enter at least one value");
    const sx = sum(xs), sx2 = sum(xs.map(v => mul(v, v))), mean = rdiv(sx, qInt(n));
    const ss = rsub(sx2, rdiv(mul(sx, sx), qInt(n)));   // Σ(x−x̄)²
    const sorted = xs.slice().sort(rcmp); const { q1, q3 } = quartiles(sorted);
    const vars = { statn: qInt(n), sumx: sx, sumx2: sx2, xbar: mean, minx: sorted[0], maxx: sorted[n - 1], q1, med: medianOf(sorted), q3 };
    const sq = v => { const r = C.rsqrt(v); return r === null ? Math.sqrt(num(v)) : r; };
    vars.sigx = sq(rdiv(ss, qInt(n))); if (n > 1) vars.sx = sq(rdiv(ss, qInt(n - 1)));
    return vars;
  }
  const REG_TYPES = { lin: "a+bx", quad: "a+bx+cx²", log: "a+b·ln x", exp: "a·e^(bx)", ab: "a·b^x", power: "a·x^b", inv: "a+b/x" };
  function linFit(X, Y) {
    const n = X.length; const sx = sum(X), sy = sum(Y), sxy = sum(X.map((x, i) => mul(x, Y[i]))), sx2 = sum(X.map(x => mul(x, x))), sy2 = sum(Y.map(y => mul(y, y)));
    const sxx = rsub(mul(qInt(n), sx2), mul(sx, sx)), sxyc = rsub(mul(qInt(n), sxy), mul(sx, sy)), syy = rsub(mul(qInt(n), sy2), mul(sy, sy));
    if (isZero(sxx)) throw MATH("All x values are equal; cannot fit a line");
    const b = rdiv(sxyc, sxx), a = rdiv(rsub(sy, mul(b, sx)), qInt(n));
    let r = null; if (!isZero(syy)) { const den = C.rsqrt(mul(sxx, syy)); r = den === null ? num(sxyc) / Math.sqrt(num(sxx) * num(syy)) : rdiv(sxyc, den); } else r = ONE;
    return { a, b, r };
  }
  const toQnum = v => (isQ(v) ? v : v);
  function twoVar(xsRaw, ysRaw, fr, reg) {
    if (xsRaw.length !== ysRaw.length) throw ARG("x and y lists must have the same length");
    let X = expand(xsRaw.map(R), fr), Y = expand(ysRaw.map(R), fr); const n = X.length; if (n < 2) throw ARG("At least two data points are needed");
    const vars = Object.assign(oneVar(xsRaw, fr), {}); const v2 = oneVar(ysRaw, fr);
    const ren = { statn: "statn", sumx: "sumy", sumx2: "sumy2", xbar: "ybar", minx: "miny", maxx: "maxy", sigx: "sigy", sx: "sy" }; Object.keys(ren).forEach(k => { if (k !== "statn" && v2[k] !== undefined) vars[ren[k]] = v2[k]; });
    vars.sumxy = sum(X.map((x, i) => mul(x, Y[i])));
    const out = { vars, type: reg || "lin", reg: null };
    out.reg = fitReg(X, Y, reg || "lin", vars);
    if (out.reg) { vars.regA = out.reg.a; vars.regB = out.reg.b; if (out.reg.c !== undefined) vars.regC = out.reg.c; if (out.reg.r !== undefined && out.reg.r !== null) { vars.regR = out.reg.r; vars.regR2 = isQ(out.reg.r) ? mul(out.reg.r, out.reg.r) : out.reg.r * out.reg.r; } else if (out.reg.r2 !== undefined) vars.regR2 = out.reg.r2; }
    return out;
  }
  function fitReg(X, Y, type, vars) {
    const f = v => num(v);
    switch (type) {
      case "lin": { const L = linFit(X, Y); return { type, a: L.a, b: L.b, r: L.r }; }
      case "quad": {
        const n = X.length; if (new Set(X.map(x => String(isQ(x) ? x.n + "/" + x.d : x))).size < 3) throw MATH("Quadratic regression needs at least 3 different x values");
        const p = k => sum(X.map(x => { let t = ONE; for (let i = 0; i < k; i++) t = mul(t, x); return t; }));
        const s1 = p(1), s2 = p(2), s3 = p(3), s4 = p(4); const t0 = sum(Y), t1 = sum(X.map((x, i) => mul(x, Y[i]))), t2 = sum(X.map((x, i) => mul(mul(x, x), Y[i])));
        const M = new Mat([[qInt(n), s1, s2, t0], [s1, s2, s3, t1], [s2, s3, s4, t2]]); const rr = N.mRref(M, true);
        if (rr.rank < 3) throw MATH("The data are degenerate for a quadratic fit");
        const a = rr.m.a[0][3], b = rr.m.a[1][3], c = rr.m.a[2][3];
        const my = num(sum(Y)) / n; let sst = 0, sse = 0; X.forEach((x, i) => { const yh = num(a) + num(b) * num(x) + num(c) * num(x) * num(x); sse += (num(Y[i]) - yh) ** 2; sst += (num(Y[i]) - my) ** 2; });
        return { type, a, b, c, r2: sst === 0 ? 1 : 1 - sse / sst };
      }
      case "log": { if (X.some(x => num(x) <= 0)) throw MATH("ln regression needs x > 0"); const L = linFit(X.map(x => Math.log(num(x))), Y.map(f)); return { type, a: keep(num(L.a)), b: keep(num(L.b)), r: num(L.r) }; }
      case "exp": { if (Y.some(y => num(y) <= 0)) throw MATH("Exponential regression needs y > 0"); const L = linFit(X.map(f), Y.map(y => Math.log(num(y)))); return { type, a: keep(Math.exp(num(L.a))), b: keep(num(L.b)), r: num(L.r) }; }
      case "ab": { if (Y.some(y => num(y) <= 0)) throw MATH("a·b^x regression needs y > 0"); const L = linFit(X.map(f), Y.map(y => Math.log(num(y)))); return { type, a: keep(Math.exp(num(L.a))), b: keep(Math.exp(num(L.b))), r: num(L.r) }; }
      case "power": { if (X.some(x => num(x) <= 0) || Y.some(y => num(y) <= 0)) throw MATH("Power regression needs x > 0 and y > 0"); const L = linFit(X.map(x => Math.log(num(x))), Y.map(y => Math.log(num(y)))); return { type, a: keep(Math.exp(num(L.a))), b: keep(num(L.b)), r: num(L.r) }; }
      case "inv": { if (X.some(x => isZero(x))) throw MATH("1/x regression needs x ≠ 0"); const L = linFit(X.map(x => 1 / num(x)), Y.map(f)); return { type, a: keep(num(L.a)), b: keep(num(L.b)), r: num(L.r) }; }
    }
    throw ARG("Unknown regression type");
  }
  function predictY(reg, x) {
    const a = num(reg.a), b = num(reg.b), c = reg.c === undefined ? 0 : num(reg.c), xv = num(x);
    switch (reg.type) {
      case "lin": return isQ(reg.a) && isQ(reg.b) && isQ(x) ? radd(reg.a, mul(reg.b, x)) : a + b * xv;
      case "quad": return isQ(reg.a) && isQ(reg.b) && isQ(reg.c) && isQ(x) ? radd(radd(reg.a, mul(reg.b, x)), mul(reg.c, mul(x, x))) : a + b * xv + c * xv * xv;
      case "log": if (xv <= 0) throw MATH("ln needs x > 0"); return a + b * Math.log(xv);
      case "exp": return a * Math.exp(b * xv);
      case "ab": return a * Math.pow(b, xv);
      case "power": if (xv <= 0) throw MATH("x must be > 0"); return a * Math.pow(xv, b);
      case "inv": if (xv === 0) throw MATH("x cannot be 0"); return a + b / xv;
    }
  }
  function predictX(reg, y) {
    const a = num(reg.a), b = num(reg.b), c = reg.c === undefined ? 0 : num(reg.c), yv = num(y);
    switch (reg.type) {
      case "lin": if (b === 0) throw MATH("The slope is 0"); return isQ(reg.a) && isQ(reg.b) && isQ(y) ? rdiv(rsub(y, reg.a), reg.b) : (yv - a) / b;
      case "quad": { const D = b * b - 4 * c * (a - yv); if (c === 0) throw MATH("Degenerate quadratic"); if (D < 0) throw MATH("No real x gives this y"); const s = Math.sqrt(D); return [snap((-b - s) / (2 * c)), snap((-b + s) / (2 * c))]; }
      case "log": if (b === 0) throw MATH("b = 0"); return Math.exp((yv - a) / b);
      case "exp": { const r = yv / a; if (r <= 0 || b === 0) throw MATH("No x gives this y"); return Math.log(r) / b; }
      case "ab": { const r = yv / a; if (r <= 0 || b <= 0 || b === 1) throw MATH("No x gives this y"); return Math.log(r) / Math.log(b); }
      case "power": { const r = yv / a; if (r <= 0 || b === 0) throw MATH("No x gives this y"); return Math.pow(r, 1 / b); }
      case "inv": if (yv === a) throw MATH("No x gives this y"); return b / (yv - a);
    }
  }
  Calc.prototype.setStat = function (xs, ys, freq, type) {
    const hasY = ys && ys.length; const parse = a => a.map(v => (typeof v === "string" ? this.evaluate(v) : v));
    const X = parse(xs), Y = hasY ? parse(ys) : null, F = freq && freq.length ? parse(freq) : null;
    this.stat = hasY ? twoVar(X, Y, F, type || "lin") : { vars: oneVar(X, F), type: null, reg: null };
    this.stat.two = !!hasY; return this.stat;
  };
  Calc.prototype.statPredict = function (kind, v) {
    if (!this.stat || !this.stat.reg) throw MATH("Run a two-variable STAT calculation first");
    const val = typeof v === "string" ? this.evaluate(v) : v;
    return kind === "y" ? keep(predictY(this.stat.reg, val)) : (r => (Array.isArray(r) ? new Lst(r) : keep(r)))(predictX(this.stat.reg, val));
  };
  B.stat = { oneVar, twoVar, REG_TYPES, quartiles };

  /* ================= TABLE ================= */
  Calc.prototype.table = function (fSrc, gSrc, start, end, step, maxRows) {
    const ev = s => (typeof s === "string" ? this.evaluate(s) : s);
    const a = ev(start), b = ev(end), s = ev(step); if (![a, b, s].every(isReal)) throw ARG("Start, End and Step must be numbers");
    if (num(s) === 0) throw MATH("Step cannot be 0"); if ((num(b) - num(a)) * num(s) < 0) throw MATH("Step has the wrong sign for this Start and End");
    const cap = maxRows || 200; const rows = []; let k = 0;
    const cell = (src, x) => { if (!src) return null; try { const e = this.env(); e.loc.x = x; const v = B.ev(this.parseCached(src), e); if (B.values.isScalar(v)) return v; return null; } catch (err) { if (err instanceof B.CalcError) return { err: err.label }; throw err; } };
    while (true) {
      const x = isQ(a) && isQ(s) ? radd(a, mul(qInt(k), s)) : num(a) + k * num(s);
      if (num(s) > 0 ? num(x) > num(b) + 1e-12 * Math.abs(num(b)) : num(x) < num(b) - 1e-12 * Math.abs(num(b))) break;
      rows.push({ x, f: cell(fSrc, x), g: cell(gSrc, x) }); k++; if (rows.length > cap) throw MATH("Too many rows (limit " + cap + "). Increase Step or narrow the range.");
    }
    return rows;
  };

  /* ================= BASE-N ================= */
  const MIN32 = -(1n << 31n), MAX32 = (1n << 31n) - 1n;
  function baseFormat(v, base) {
    if (!isReal(v)) throw MATH("BASE shows whole numbers only");
    let n; if (isQ(v)) n = v.n / v.d; else n = BigInt(Math.trunc(v));
    if (n < MIN32 || n > MAX32) throw MATH("Out of range for 32-bit BASE (−2147483648 … 2147483647)");
    if (base === 10) return n.toString().replace("-", C.MINUS);
    const u = BigInt.asUintN(32, n); let s = u.toString(base).toUpperCase();
    if (base === 2) s = s.padStart(n < 0n ? 32 : 1, "0").replace(/(?=(\d{4})+$)/g, " ").trim();
    if (base === 8 && n < 0n) s = s.padStart(11, "0");
    if (base === 16 && n < 0n) s = s.padStart(8, "F");
    return s;
  }
  B.base = { format: baseFormat, MIN32, MAX32, all: v => ({ dec: baseFormat(v, 10), hex: baseFormat(v, 16), bin: baseFormat(v, 2), oct: baseFormat(v, 8) }) };
  const origRun = Calc.prototype.run;
  Calc.prototype.run = function (src, opts) {
    if (this.base === 10) return origRun.call(this, src, opts);
    const r = origRun.call(this, src, Object.assign({}, opts, { autoAns: opts && opts.autoAns }));
    if (!r.ok) return r;
    try {
      let v = r.value; if (!isReal(v)) throw MATH("BASE works with whole numbers only");
      if (isQ(v) && v.d !== 1n) v = mkQ(v.n / v.d); else if (typeof v === "number") v = mkQ(BigInt(Math.trunc(v)));
      if (v.n < MIN32 || v.n > MAX32) throw MATH("Out of range for 32-bit BASE");
      this.ans = v; r.value = v; r.base = B.base.all(v); r.display = { kind: "base", primary: baseFormat(v, this.base), copy: baseFormat(v, this.base), all: r.base };
      return r;
    } catch (e) { if (e instanceof B.CalcError) return { ok: false, error: e, label: e.label, message: e.message, expr: r.expr }; throw e; }
  };

  /* ================= EQN ================= */
  /* simultaneous linear equations. rows: [[a1..an, c], ...] (n unknowns, n equations) */
  Calc.prototype.solveSimul = function (rows) {
    const n = rows.length; if (n < 2 || n > 6) throw ARG("2 to 6 unknowns are supported");
    const M = rows.map(r => { if (r.length !== n + 1) throw ARG("Each equation needs " + (n + 1) + " numbers"); return r.map(v => { const x = typeof v === "string" ? this.evaluate(v) : v; return R(x); }); });
    const rr = N.mRref(new Mat(M), true);
    const coefRank = N.mRref(new Mat(M.map(r => r.slice(0, n))), false).rank;
    if (rr.rank > coefRank) throw MATH("The equations contradict each other (no solution)");
    if (coefRank < n) throw MATH("The equations do not determine a unique solution");
    return new Lst(rr.m.a.slice(0, n).map(r => r[n]));
  };
  /* polynomial a·xⁿ + … + c = 0, coefficients high→low */
  Calc.prototype.solvePoly = function (coefs) {
    const co = coefs.map(v => R(typeof v === "string" ? this.evaluate(v) : v)); let i = 0; while (i < co.length && isZero(co[i])) i++;
    const c2 = co.slice(i); if (c2.length < 2) throw ARG("Leading coefficient cannot be 0 (and the degree must be at least 1)"); if (c2.length > 11) throw ARG("Degree up to 10 is supported");
    let roots = N.polyRoots(c2); if (!this.complex) { const re = roots.filter(r => !isCx(r)); if (!re.length) throw MATH("No real roots. Switch to CMPLX mode to see complex roots."); roots = re; }
    const out = []; roots.forEach(r => { const dup = out.some(o => (isCx(o) || isCx(r) ? Math.hypot(C.toC(o).re - C.toC(r).re, C.toC(o).im - C.toC(r).im) : Math.abs(num(o) - num(r))) <= 1e-9 * Math.max(1, Math.abs(isCx(r) ? C.cabs(r) : num(r)))); if (!dup) out.push(r); });
    const res = { roots: new Lst(out), degree: c2.length - 1 };
    if (c2.length === 3) { const a = c2[0], b = c2[1], c = c2[2]; const vx = rdiv(rneg(b), mul(qInt(2), a)); res.vertex = { x: vx, y: radd(radd(mul(a, mul(vx, vx)), mul(b, vx)), c) }; res.discriminant = rsub(mul(b, b), mul(qInt(4), mul(a, c))); }
    return res;
  };
  /* polynomial inequality p(x) ⋚ 0 → interval list and readable text */
  Calc.prototype.solveIneq = function (coefs, op) {
    const co = coefs.map(v => R(typeof v === "string" ? this.evaluate(v) : v)); let i = 0; while (i < co.length && isZero(co[i])) i++; const c2 = co.slice(i);
    if (c2.length < 2) throw ARG("The leading coefficient cannot be 0"); if (c2.length > 11) throw ARG("Degree up to 10 is supported");
    const rts = N.polyRoots(c2).filter(r => !isCx(r)).map(num).sort((a, b) => a - b); const rs = []; rts.forEach(r => { if (!rs.length || Math.abs(r - rs[rs.length - 1]) > 1e-9 * Math.max(1, Math.abs(r))) rs.push(r); });
    const f = x => { let s = 0; for (const c of c2) s = s * x + num(c); return s; };
    const strict = op === "<" || op === ">", want = op === "<" || op === "<=" ? -1 : 1;
    const pts = [-Infinity, ...rs, Infinity]; const ivs = [];
    for (let k = 0; k < pts.length - 1; k++) { const lo = pts[k], hi = pts[k + 1]; const mid = lo === -Infinity ? (hi === Infinity ? 0 : hi - 1) : hi === Infinity ? lo + 1 : (lo + hi) / 2; const sg = Math.sign(f(mid)); if (sg === want) ivs.push([lo, hi]); }
    const isRoot = r => rs.some(q => q === r);
    // merge touching intervals when roots are included (non-strict)
    const merged = []; ivs.forEach(iv => { const last = merged[merged.length - 1]; if (!strict && last && last[1] === iv[0]) last[1] = iv[1]; else merged.push(iv.slice()); });
    if (!strict) { rs.forEach(r => { if (!merged.some(iv => iv[0] <= r && r <= iv[1])) merged.push([r, r]); }); merged.sort((a, b) => a[0] - b[0]); }
    const fmt = x => B.format(snap(x), this.fmt, this).primary;
    const parts = merged.map(([lo, hi]) => { const le = strict ? "<" : "≤"; if (lo === hi) return "x = " + fmt(lo); if (lo === -Infinity && hi === Infinity) return "all real x"; if (lo === -Infinity) return "x " + le + " " + fmt(hi); if (hi === Infinity) return "x " + (strict ? ">" : "≥") + " " + fmt(lo); return fmt(lo) + " " + le + " x " + le + " " + fmt(hi); });
    return { intervals: merged, text: parts.length ? parts.join("  or  ") : "No real solution", all: merged.length === 1 && merged[0][0] === -Infinity && merged[0][1] === Infinity, none: !merged.length };
  };


  /* run without touching Ans / PreAns / stored matrices — for live previews */
  Calc.prototype.peek = function (src, opts) {
    const a = this.ans, p = this.preAns, ma = this.mats.Ans, va = this.vecs.Ans;
    try { return this.run(src, opts); } finally { this.ans = a; this.preAns = p; if (ma) this.mats.Ans = ma; else delete this.mats.Ans; if (va) this.vecs.Ans = va; else delete this.vecs.Ans; }
  };

  /* ================= misc state helpers ================= */
  const negate = v => (isCx(v) ? new Cx(-v.re, -v.im) : rneg(v));
  const addS = (a, b) => { if (!B.values.isScalar(b)) throw ARG("Only a number can go into memory"); return (isCx(a) || isCx(b)) ? C.normC(C.cadd(C.toC(a), C.toC(b))) : radd(a, b); };
  Calc.prototype.memOp = function (op, v) {
    const val = v === undefined ? this.ans : v;
    if (op === "plus") this.vars.M = addS(this.vars.M, val);
    else if (op === "minus") this.vars.M = addS(this.vars.M, negate(val));
    else if (op === "clear") this.vars.M = ZERO;
    return this.vars.M;
  };
  Calc.prototype.clearVars = function () { Object.keys(this.vars).forEach(k => delete this.vars[k]); this.vars.M = ZERO; };
})(typeof window !== "undefined" ? window : globalThis);

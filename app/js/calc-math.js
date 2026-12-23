
/* ===== equation editor: docs/js/calc-math.js =====
 * A small two-dimensional maths editor for the scientific mode: fractions, roots, powers, integrals and so on are real
 * boxes the cursor can walk through. It only edits and draws; `serialise` turns the picture into text for BenchCalc. */
(function (root) {
  "use strict";
  const SLOTS = { frac: 2, mixed: 3, sqrt: 1, cbrt: 1, root: 2, pow: 1, abs: 1, logb: 2, int: 3, diff: 2, diff2: 2, sum: 3, prod: 3, lim: 2 };
  // where the up and down keys go from each slot
  const V = { frac: [[, 1], [0]], mixed: [[1, 2], [, 2], [1]], root: [[, 1], [0]], logb: [[1], [, 0]], int: [[2, 1], [0], [, 0]], sum: [[2, 1], [0], [, 0]], prod: [[2, 1], [0], [, 0]], diff: [[, 1], [0]], diff2: [[, 1], [0]], lim: [[, 1], [0]] };
  const LABEL = {
    "asin(": "sin⁻¹(", "acos(": "cos⁻¹(", "atan(": "tan⁻¹(", "asinh(": "sinh⁻¹(", "acosh(": "cosh⁻¹(", "atanh(": "tanh⁻¹(", "asec(": "sec⁻¹(", "acsc(": "csc⁻¹(", "acot(": "cot⁻¹(", "acoth(": "coth⁻¹(", "asech(": "sech⁻¹(", "acsch(": "csch⁻¹(", "log2(": "log₂(",
    "gamma(": "Γ(", "chi2cdf(": "χ²cdf(", "chi2inv(": "χ²inv(", "rand()": "Ran#", nCr: "C", nPr: "P", divR: "÷R", mod: "mod", "ᴇ": "×10", inf: "∞",
    NA: "Nᴀ", kB: "kʙ", Rgas: "R", Fcon: "F", hP: "h", hbar: "ħ", cL: "c", qe: "qₑ", me: "mₑ", mp: "mₚ", mn: "mₙ", amu: "u", g0: "g₀", Gn: "G", mu0: "μ₀", eps0: "ε₀", sigSB: "σ", atm: "atm",
    xbar: "mean x", ybar: "mean y", sigx: "σx", sigy: "σy", sx: "sx", sy: "sy", sumx: "Σx", sumx2: "Σx²", sumy: "Σy", sumy2: "Σy²", sumxy: "Σxy", statn: "n", med: "Med", q1: "Q₁", q3: "Q₃", regA: "a", regB: "b", regC: "c", regR: "r", regR2: "R²", minx: "minX", maxx: "maxX", miny: "minY", maxy: "maxY"
  };
  const CONSTS = new Set("NA kB Rgas Fcon hP hbar cL qe me mp mn amu g0 Gn mu0 eps0 sigSB atm".split(" "));
  const OPS = new Set(["+", "−", "×", "÷", "=", "→", ":", ",", ";", "<", ">", "≤", "≥", "·", "∠", "nCr", "nPr", "mod", "divR", "and", "or", "xor", "xnor", "shl", "shr"]);
  const POST = new Set(["!", "%", "°", "′", "″"]);
  const ENG = { "−": "-", "×": "*", "÷": "/", "π": "pi", "∞": "inf" };
  function kind(q) {
    if (q.t) return "tpl"; const s = q.s;
    if (/^[0-9.]$/.test(s)) return "num"; if (s === ")" || s === "]") return "close"; if (s === "[" || s.endsWith("(")) return "open";
    if (s === "ᴇ") return "exp"; if (POST.has(s)) return "post"; if (OPS.has(s)) return "op"; return "atom";
  }

  /* ---------- model: Row { n: nodes, p: parent node, k: slot number }, leaf { s, l }, template { t, a: rows, r: row } ---------- */
  const leaf = (s, l) => (l === undefined ? { s } : { s, l });
  function mkRow(nodes, p, k) { const r = { n: [], p: p || null, k: k || 0 }; put(r, 0, nodes || []); return r; }
  function put(row, i, nodes) { row.n.splice(i, 0, ...nodes); nodes.forEach(q => { if (q.t) q.r = row; }); }
  function tpl(t, slots) { const q = { t, a: [], r: null }; for (let k = 0; k < SLOTS[t]; k++) q.a.push(mkRow((slots && slots[k]) || [], q, k)); return q; }
  const toJ = row => row.n.map(q => (q.t ? { t: q.t, a: q.a.map(toJ) } : q.l === undefined ? q.s : [q.s, q.l]));
  const fromJ = j => (j || []).map(q => (typeof q === "string" ? leaf(q) : Array.isArray(q) ? leaf(q[0], q[1]) : tpl(q.t, q.a.map(fromJ))));

  /* start of the operand that ends just before index i; `wide` swallows a whole implicit product such as 2πx */
  function operandStart(n, i, wide) {
    let j = i;
    const one = () => {
      let k = j; while (k > 0 && (n[k - 1].t === "pow" || kind(n[k - 1]) === "post")) k--;
      if (k === 0) return false; const kd = kind(n[k - 1]);
      if (kd === "num") {
        k--; for (;;) {
          if (k > 0 && kind(n[k - 1]) === "num") k--;
          else if (k > 1 && kind(n[k - 1]) === "exp" && kind(n[k - 2]) === "num") k--;
          else if (k > 2 && /^[−+]$/.test(n[k - 1].s || "") && kind(n[k - 2]) === "exp") k -= 2;
          else break;
        }
      } else if (kd === "close") { let d = 0; for (k--; k >= 0; k--) { const q = kind(n[k]); if (q === "close") d++; else if (q === "open" && --d === 0) break; } if (k < 0) return false; }
      else if (kd === "tpl" || kd === "atom") k--; else return false;
      j = k; return true;
    };
    if (one() && wide) while (j > 0 && one()) { /* keep going */ }
    return j;
  }

  /* ---------- picture -> engine text, with a map back to the cursor ---------- */
  function tokens(row, o) {
    const n = row.n, parts = [], open = [];
    if (!n.length) throw { empty: true, row };
    n.forEach((q, i) => {
      const ts = [], put = s => ts.push({ s, row, i }), slot = k => { ts.push(...tokens(q.a[k], o)); }, call = (name, ...ks) => { put(" " + name + "("); ks.forEach((k, m) => { if (m) put(","); if (typeof k === "string") put(k); else slot(k); }); put(")"); };
      const wrap = () => { const st = operandStart(n, i); if (st < i) { parts[st].unshift({ s: "(" }); return true; } return false; };
      const again = i > 0 && n[i - 1].t === "pow"; // (2³)² and (2³)! read left to right, as drawn
      if (q.t) switch (q.t) {
        case "frac": put("(("); slot(0); put(")/("); slot(1); put("))"); break;
        case "mixed": put("(("); slot(0); put(")+("); slot(1); put(")/("); slot(2); put("))"); break;
        case "pow": { const w = again && wrap(); if (w) put(")"); put("^("); slot(0); put(")"); break; }
        case "sqrt": call("sqrt", 0); break; case "cbrt": call("cbrt", 0); break; case "abs": call("abs", 0); break;
        case "root": call("root", 0, 1); break; case "logb": call("log", 1, 0); break;
        case "int": call("integ", 0, "x", 1, 2); break; case "sum": call("nsum", 0, "x", 1, 2); break; case "prod": call("nprod", 0, "x", 1, 2); break;
        case "diff": call("diff", 0, "x", 1); break; case "diff2": call("diff2", 0, "x", 1); break; case "lim": call("lim", 0, "x", 1); break;
      } else {
        const s = q.s, kd = kind(q);
        if (kd === "open") { open.push(s); put(s.length > 1 ? " " + s : s); }
        else if (kd === "close") { if (!open.length) throw { syntax: "There is an extra “)”", row, i }; open.pop(); put(s); }
        else if (kd === "exp") {
          const a = n[i - 1], b = n[i + 1], c = n[i + 2]; const lit = a && kind(a) === "num" && b && (kind(b) === "num" || (/^[−+]$/.test(b.s || "") && c && kind(c) === "num"));
          put(lit ? "ᴇ" : i ? "*10^" : "10^");
        }
        else if (kd === "post") { if (again && wrap()) put(")"); put(s); }
        else if (o && o.base === 16 && /^[A-F]$/.test(s)) put(s);
        else { const e = ENG[s] || s; put(/[A-Za-z]/.test(e) ? " " + e + " " : e); }
      }
      parts.push(ts);
    });
    const out = [].concat(...parts); if (row.p || open.length) while (open.length) out.push({ s: open.pop() === "[" ? "]" : ")", row, i: n.length });
    return out;
  }
  function serialise(row, o) {
    const ts = tokens(row, o); let text = ""; const map = [];
    ts.forEach(t => { if (t.row) map.push({ p: text.length, row: t.row, i: t.i }); text += t.s; });
    return { text, at: p => { let hit = map[0]; map.forEach(m => { if (m.p <= p) hit = m; }); return hit; } };
  }

  /* ---------- typed or pasted text -> picture ---------- */
  const T1 = { sqrt: "sqrt", cbrt: "cbrt", abs: "abs" };
  function fromText(text, BC) {
    const src = String(text).trim(); let toks;
    try { toks = BC.tokenize(src); } catch (e) { return [...src].filter(c => c.trim()).map(c => leaf({ "-": "−", "*": "×", "/": "÷" }[c] || c)); }
    const isO = (t, v) => t && t.t === "op" && t.v === v;
    const close = i => { let d = 0; for (let k = i; k < toks.length; k++) { if (isO(toks[k], "(")) d++; else if (isO(toks[k], ")") && --d === 0) return k; } return toks.length; };
    const args = (a, b) => { const out = []; let d = 0, s = a; for (let k = a; k < b; k++) { const t = toks[k]; if (isO(t, "(") || isO(t, "[")) d++; else if (isO(t, ")") || isO(t, "]")) d--; else if (isO(t, ",") && d === 0) { out.push([s, k]); s = k + 1; } } out.push([s, b]); return out; };
    const OP = { "-": "−", "*": "×", "/": "÷", "<=": "≤", ">=": "≥" };
    function conv(a, b) {
      const out = [];
      for (let i = a; i < b; i++) {
        const t = toks[i];
        if (t.t === "num") { for (const c of src.slice(t.pos, t.end)) out.push(leaf(/[eEᴇ]/.test(c) ? "ᴇ" : c === "-" ? "−" : c)); continue; }
        if (t.t === "kw") { out.push(leaf(t.v)); continue; }
        if (t.t === "op") {
          if (t.v === "sq" || t.v === "cube") out.push(tpl("pow", [[leaf(t.v === "sq" ? "2" : "3")]]));
          else if (t.v === "inv") out.push(tpl("pow", [[leaf("−"), leaf("1")]]));
          else if (t.v === "√" || t.v === "∛") { let e = i + 1; if (isO(toks[e], "(")) { const c = close(e); out.push(tpl(t.v === "√" ? "sqrt" : "cbrt", [conv(e + 1, c)])); i = c; } else { out.push(tpl(t.v === "√" ? "sqrt" : "cbrt", [conv(e, Math.min(b, e + 1))])); i = e; } }
          else if (t.v === "^") {
            let e = i + 1; const end = k => { if (isO(toks[k], "-") || isO(toks[k], "+")) k++; if (isO(toks[k], "(")) return close(k); return toks[k] && toks[k].t === "id" && isO(toks[k + 1], "(") ? close(k + 1) : k; };
            let z = end(e); if (isO(toks[z + 1], "^")) { while (isO(toks[z + 1], "^")) z = end(z + 2); out.push(tpl("pow", [conv(e, Math.min(b, z + 1))])); i = z; } // 2^3^2 is 2^(3^2)
            else if (isO(toks[e], "(")) { const c = close(e); out.push(tpl("pow", [conv(e + 1, Math.min(c, b))])); i = c; }
            else { const s = e; if (isO(toks[e], "-") || isO(toks[e], "+")) e++; if (toks[e] && toks[e].t === "id" && isO(toks[e + 1], "(")) e = close(e + 1); out.push(tpl("pow", [conv(s, Math.min(b, e + 1))])); i = e; }
          } else out.push(leaf(OP[t.v] || t.v));
          continue;
        }
        if (t.kind === "fn" && isO(toks[i + 1], "(")) {
          const c = close(i + 1), ar = args(i + 2, Math.min(c, b)), S = k => conv(ar[k][0], ar[k][1]), isX = k => ar[k] && ar[k][1] - ar[k][0] === 1 && toks[ar[k][0]].v === "x"; let q = null;
          if (T1[t.v] && ar.length === 1) q = tpl(T1[t.v], [S(0)]);
          else if (t.v === "root" && ar.length === 2) q = tpl("root", [S(0), S(1)]); else if (t.v === "log" && ar.length === 2) q = tpl("logb", [S(1), S(0)]);
          else if ((t.v === "integ" || t.v === "int") && ar.length === 4 && isX(1)) q = tpl("int", [S(0), S(2), S(3)]);
          else if ((t.v === "nsum" || t.v === "nprod") && ar.length === 4 && isX(1)) q = tpl(t.v === "nsum" ? "sum" : "prod", [S(0), S(2), S(3)]);
          else if ((t.v === "diff" || t.v === "diff2" || t.v === "lim") && ar.length === 3 && isX(1)) q = tpl(t.v, [S(0), S(2)]);
          else if (t.v === "rand") q = leaf("rand()");
          if (q) { out.push(q); i = c; continue; }
          out.push(leaf(t.v + "(")); i++; continue;
        }
        out.push(leaf(t.v === "pi" ? "π" : t.v === "inf" ? "∞" : t.v === "rand" ? "rand()" : t.v));
      }
      return out;
    }
    return conv(0, toks.length);
  }
  /* a result string such as −3√2/5, 5π/6 or (1+√5)/2 -> picture */
  const UNSUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "−" };
  function fromResult(t) {
    const out = []; let m;
    while (t) {
      if ((m = /^\(([^()]*)\)\/(\d+)/.exec(t))) out.push(tpl("frac", [fromResult(m[1]), fromResult(m[2])]));
      else if ((m = /^(\d+) (\d+)\/(\d+)/.exec(t))) out.push(tpl("mixed", [1, 2, 3].map(k => fromResult(m[k]))));
      else if ((m = /^((?:\d*(?:√\d+|π)|\d+))\/(\d+)/.exec(t))) out.push(tpl("frac", [fromResult(m[1]), fromResult(m[2])]));
      else if ((m = /^√(\d+)/.exec(t))) out.push(tpl("sqrt", [fromResult(m[1])]));
      else if ((m = /^[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/.exec(t))) out.push(tpl("pow", [[...m[0]].map(c => leaf(UNSUP[c]))]));
      else { m = [t[0]]; if (t[0] !== " ") out.push(leaf(t[0])); }
      t = t.slice(m[0].length);
    }
    return out;
  }

  /* ---------- drawing ---------- */
  const E = (cls, html) => { const e = document.createElement("span"); e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const AX = 0.28, UP = 0.85, DN = 0.15; // maths axis, height and depth of ordinary text, in em
  const PAR = { "(": "M9 1 Q1 14 1 25 T9 49", ")": "M1 1 Q9 14 9 25 T1 49", "[": "M9 1 H2 V49 H9", "]": "M1 1 H8 V49 H1" };
  const svg = (d, w, cls) => `<svg class="${cls || ""}" viewBox="0 0 ${w} 50" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/></svg>`;
  function fence(el, ch, a, d, f) {
    el._a = a; el._d = d;
    if (a <= 0.95 * f && d <= 0.34 * f) { el.textContent = ch; el.style.cssText = ""; el.className = "m-par"; return; }
    const H = a + d + 0.08 * f; el.className = "m-par big"; el.innerHTML = svg(PAR[ch], 10); el.style.cssText = `height:${H}px;width:${0.34 * f}px;vertical-align:${-(d + 0.04 * f)}px`;
  }
  function rowEl(row, f, caret, slot) {
    const el = E(slot ? "m-row m-slot" : "m-row"); el.style.fontSize = f + "px"; el._row = row; el._f = f; el._it = [];
    let up = 0; // digits after ×10 are drawn as its power
    row.n.forEach((q, i) => { if (caret && caret.row === row && caret.i === i) el.appendChild(E("m-caret")); const c = nodeEl(q, f, caret); c._q = q; const kd = kind(q); if (kd === "exp") up = 1; else if (up && (kd === "num" || (up === 1 && /^[−+]$/.test(q.s || "")))) { c.className = "m-leaf m-e"; up = 2; } else up = 0; if (/^[−+]$/.test(q.s || "") && !up && (!i || /^(op|open)$/.test(kind(row.n[i - 1])))) c.classList.add("m-un"); el._it.push(c); el.appendChild(c); });
    if (caret && caret.row === row && caret.i >= row.n.length) el.appendChild(E("m-caret"));
    if (!row.n.length && slot) el.appendChild(E("m-ph"));
    return el;
  }
  function nodeEl(q, f, caret) {
    if (!q.t) {
      const kd = kind(q), s = q.s, lab = q.l !== undefined ? q.l : LABEL[s] || s; const e = E("m-leaf m-" + kd);
      if (kd === "open" && s.length > 1) { e.innerHTML = `<span class="m-fn">${esc(lab.slice(0, -1))}</span>`; e._par = e.appendChild(E("m-par", "(")); e._ch = "("; }
      else if (kd === "open" || kd === "close") { e._par = e.appendChild(E("m-par", s)); e._ch = s; }
      else { e.textContent = lab; if (/^[xy]$/.test(s)) e.classList.add("m-var"); if (CONSTS.has(s)) e.classList.add("m-const"); if (q.l !== undefined) e.classList.add("m-val"); if (/^[a-z]/i.test(s) && kd === "op") e.classList.add("m-word"); }
      return e;
    }
    const S = (k, sc) => rowEl(q.a[k], Math.max(10, f * sc), caret, true), e = E("m-tpl m-" + q.t); let L;
    const inner = f >= 20 ? 0.92 : 0.86;
    const stack = (top, bot) => { const b = E("m-box"), c = b.appendChild(E("m-col")); c.append(top, E("m-bar"), bot); return b; };
    const fracLay = (b, top, bot) => { const Hn = top.offsetHeight, Hd = bot.offsetHeight, g = 0.07 * f, d = Hd + g - AX * f, a = Hn + g + AX * f; b.style.verticalAlign = -d + "px"; return { a, d }; };
    const parens = sl => { const p = E("m-par", "("), r = E("m-par", ")"); return { add: () => e.append(p, sl, r), lay: () => { fence(p, "(", sl._a, sl._d, f); fence(r, ")", sl._a, sl._d, f); } }; };
    switch (q.t) {
      case "frac": { const a = S(0, inner), b = S(1, inner), bx = e.appendChild(stack(a, b)); L = () => { lay(a); lay(b); return fracLay(bx, a, b); }; break; }
      case "mixed": { const w = S(0, 1), a = S(1, 0.8), b = S(2, 0.8); e.appendChild(w); const bx = e.appendChild(stack(a, b)); L = () => { lay(w); lay(a); lay(b); return fracLay(bx, a, b); }; break; }
      case "pow": { const a = e.appendChild(S(0, 0.68)); L = base => { lay(a); const fe = a._f, v = Math.max(0.4 * f, base.a - 0.42 * f) + Math.max(0, a._d - DN * fe); a.style.verticalAlign = v + "px"; return { a: v + a._a, d: DN * f }; }; break; }
      case "sqrt": case "cbrt": case "root": {
        const x = S(q.t === "root" ? 1 : 0, 1); let ix = null; if (q.t === "cbrt") { ix = E("m-ix", "3"); ix.style.fontSize = 0.56 * f + "px"; } if (q.t === "root") ix = S(0, 0.6); if (ix) { ix.classList.add("m-ix"); e.appendChild(ix); }
        const r = e.appendChild(E("m-rad", svg("M.5 30 L3 27 L6 48.5 L10 .8", 10, "m-tick"))), y = r.appendChild(E("m-radin")); y.appendChild(x);
        L = () => { if (q.t === "root") lay(ix); lay(x); const a = x._a + 0.2 * f, d = x._d + 0.04 * f; let ia = 0; if (ix) { const v = Math.max(0.34 * f, a - 0.62 * f); ix.style.verticalAlign = v + "px"; ia = v + (ix._a || 0.5 * f); } return { a: Math.max(a, ia), d }; }; break;
      }
      case "abs": { const x = S(0, 1), r = e.appendChild(E("m-bars")); r.appendChild(x); L = () => { lay(x); return { a: x._a, d: x._d }; }; break; }
      case "logb": {
        const b = S(0, 0.62), x = S(1, 1), p = parens(x); e.append(E("m-fn", "log"), b); p.add();
        L = () => { lay(b); lay(x); const v = -(0.16 * f + Math.max(0, b._a - UP * b._f)); b.style.verticalAlign = v + "px"; p.lay(); return { a: x._a, d: Math.max(x._d, b._d - v) }; }; break;
      }
      case "int": {
        const x = S(0, 1), a = S(1, 0.62), b = S(2, 0.62), g = e.appendChild(E("m-box m-intg", svg("M9.4 3.6 Q8 .8 6.6 4 Q5.6 8 5 25 T3.4 46 Q2 49.2 .6 46.4", 10, "m-isym"))), c = g.appendChild(E("m-lims")); c.append(b, a); e.append(x, E("m-fn m-dx", '<i class="m-var">dx</i>'));
        L = () => { lay(x); lay(a); lay(b); const H = Math.max(2.1 * f, a.offsetHeight + b.offsetHeight + 0.4 * f, x._a + x._d + 0.7 * f), mid = Math.max(AX * f, (x._a - x._d) / 2), d = H / 2 - mid; g.style.height = H + "px"; g.style.verticalAlign = -d + "px"; return { a: H - d, d }; }; break;
      }
      case "sum": case "prod": {
        const x = S(0, 1), a = S(1, 0.62), b = S(2, 0.62), g = e.appendChild(E("m-box")), c = g.appendChild(E("m-col")), lo = E("m-lo", '<i class="m-var">x</i>='), sy = E("m-big", q.t === "sum" ? "Σ" : "Π"), p = parens(x); lo.style.fontSize = 0.62 * f + "px"; lo.appendChild(a); c.append(b, sy, lo); p.add();
        L = () => { lay(x); lay(a); lay(b); const h = sy.offsetHeight, d = lo.offsetHeight + h / 2 - AX * f; g.style.verticalAlign = -d + "px"; p.lay(); return { a: Math.max(x._a, b.offsetHeight + h / 2 + AX * f), d: Math.max(d, x._d) }; }; break;
      }
      case "diff": case "diff2": {
        const x = S(0, 1), a = S(1, 0.66), two = q.t === "diff2", t = E("m-row", two ? "d<sup>2</sup>" : "d"), b = E("m-row", '<i class="m-var">' + (two ? "dx</i><sup>2</sup>" : "dx</i>")), bx = e.appendChild(stack(t, b)), p = parens(x), sb = E("m-lo", '<i class="m-var">x</i>='); t.style.fontSize = b.style.fontSize = 0.8 * f + "px"; p.add(); e.append(E("m-at"), sb); sb.style.fontSize = 0.66 * f + "px"; sb.appendChild(a);
        L = () => { lay(x); lay(a); const m = fracLay(bx, t, b); p.lay(); const at = e.querySelector(":scope > .m-at"), A = Math.max(m.a, x._a), D = Math.max(m.d, x._d, 0.45 * f); at.style.cssText = `height:${A + D}px;vertical-align:${-D}px`; const v = -(D - a._d - 0.02 * f); sb.style.verticalAlign = v + "px"; return { a: A, d: D }; }; break;
      }
      case "lim": {
        const x = S(0, 1), a = S(1, 0.62), g = e.appendChild(E("m-box")), c = g.appendChild(E("m-col")), t = E("m-fn m-limt", "lim"), lo = E("m-lo", '<i class="m-var">x</i>→'), p = parens(x); lo.style.fontSize = 0.62 * f + "px"; lo.appendChild(a); c.append(t, lo); p.add();
        L = () => { lay(x); lay(a); const d = lo.offsetHeight + 0.2 * f; g.style.verticalAlign = -d + "px"; p.lay(); return { a: Math.max(UP * f, x._a), d: Math.max(d, x._d) }; }; break;
      }
    }
    e._lay = L; return e;
  }
  /* second pass, once the elements are in the page: raise, lower and stretch every part from its measured size */
  function lay(el) {
    const f = el._f, it = el._it, open = []; let A = UP * f, D = DN * f;
    const span = (a, b) => { let x = UP * f, y = DN * f; for (let k = a; k < b; k++) { x = Math.max(x, it[k]._a); y = Math.max(y, it[k]._d); } return { a: x, d: y }; };
    it.forEach((c, i) => {
      c._a = UP * f; c._d = DN * f;
      if (c._lay) { const m = c._lay(c._q.t === "pow" ? span(operandStart(el._row.n, i), i) : null); c._a = m.a; c._d = m.d; }
      else if (c._par) {
        const kd = kind(c._q);
        if (kd === "open") open.push(i); else { const o = open.pop(), m = span(o === undefined ? 0 : o + 1, i); if (o !== undefined) fence(it[o]._par, it[o]._ch, m.a, m.d, f); fence(c._par, c._ch, m.a, m.d, f); c._a = m.a; c._d = m.d; if (o !== undefined) { it[o]._a = m.a; it[o]._d = m.d; } }
      }
    });
    while (open.length) { const o = open.pop(), m = span(o + 1, it.length); fence(it[o]._par, it[o]._ch, m.a, m.d, f); it[o]._a = m.a; it[o]._d = m.d; }
    it.forEach(c => { A = Math.max(A, c._a); D = Math.max(D, c._d); }); el._a = A; el._d = D;
  }
  /* draw nodes into host at the largest of `sizes` that fits its width */
  function draw(host, row, sizes, caret, maxW, maxH) {
    let el; const w = maxW || host.clientWidth;
    for (const f of sizes) { host.textContent = ""; el = rowEl(row, f, caret, false); host.appendChild(el); lay(el); if ((el.offsetWidth <= w || !w) && (!maxH || el.offsetHeight <= maxH)) break; }
    return el;
  }

  /* ---------- editor ---------- */
  class Editor {
    constructor() { this.clear(); }
    clear() { this.root = mkRow([]); this.row = this.root; this.i = 0; }
    get empty() { return !this.root.n.length; }
    set(nodes) { this.root = mkRow(nodes); this.row = this.root; this.i = this.root.n.length; }
    json() { return toJ(this.root); }
    load(j) { this.set(fromJ(j)); }
    home() { this.row = this.root; this.i = 0; } end() { this.row = this.root; this.i = this.root.n.length; }
    add(nodes) { put(this.row, this.i, nodes); this.i += nodes.length; }
    type(s, l) { this.add([leaf(s, l)]); }
    prev() { return this.i ? this.row.n[this.i - 1] : null; }
    template(t, fill) { // fractions take what stands before the cursor as numerator
      const q = tpl(t, fill); let go = 0;
      if (t === "frac" && !fill) { const st = operandStart(this.row.n, this.i, true); if (st < this.i) { put(q.a[0], 0, this.row.n.splice(st, this.i - st)); this.i = st; go = 1; } }
      put(this.row, this.i, [q]);
      const k = q.a.findIndex((r, n) => n >= go && !r.n.length); if (k < 0) this.i++; else { this.row = q.a[k]; this.i = 0; }
    }
    out(after) { const q = this.row.p, r = q.r; this.row = r; this.i = r.n.indexOf(q) + (after ? 1 : 0); }
    right() {
      if (this.i < this.row.n.length) { const q = this.row.n[this.i]; if (q.t) { this.row = q.a[0]; this.i = 0; } else this.i++; return true; }
      const p = this.row.p; if (!p) return false; if (this.row.k + 1 < p.a.length) { this.row = p.a[this.row.k + 1]; this.i = 0; } else this.out(true); return true;
    }
    left() {
      if (this.i > 0) { const q = this.row.n[this.i - 1]; if (q.t) { this.row = q.a[q.a.length - 1]; this.i = this.row.n.length; } else this.i--; return true; }
      const p = this.row.p; if (!p) return false; if (this.row.k > 0) { this.row = p.a[this.row.k - 1]; this.i = this.row.n.length; } else this.out(false); return true;
    }
    vert(dir, xOf) { // dir 0 = up, 1 = down; false when there is nowhere to go
      const near = (q, k) => { const x = xOf && xOf(); this.row = q.a[k]; this.i = this.row.n.length; if (x !== undefined && x !== null) this.want = x; return true; };
      for (const q of [this.row.n[this.i - 1], this.row.n[this.i]]) if (q && q.t) { const k = { frac: [0, 1], mixed: [1, 2], pow: [0], int: [2, 1], sum: [2, 1], prod: [2, 1], root: [0] }[q.t]; if (k && k[dir] !== undefined) return near(q, k[dir]); }
      for (let r = this.row; r.p; r = r.p.r) { const m = V[r.p.t], to = m && m[r.k] && m[r.k][dir]; if (to !== undefined) return near(r.p, to); if (r.p.t === "pow" && dir === 1) { this.row = r; this.out(true); return true; } }
      return false;
    }
    back() {
      if (this.i > 0) {
        const q = this.row.n[this.i - 1]; if (!q.t || q.a.every(r => !r.n.length) || (q.t === "pow" && q.a[0].n.length === 1 && !q.a[0].n[0].t) || (q.t === "pow" && toJ(q.a[0]).join("") === "−1")) { this.row.n.splice(--this.i, 1); return; }
        this.row = q.a[q.a.length - 1]; this.i = this.row.n.length; return;
      }
      const p = this.row.p; if (!p) return;
      if (this.row.k > 0 && p.t !== "frac" && this.row.n.length + p.a[this.row.k - 1].n.length) { this.row = p.a[this.row.k - 1]; this.i = this.row.n.length; return; }
      const before = p.a.slice(0, this.row.k).reduce((s, r) => s + r.n.length, 0), all = [].concat(...p.a.map(r => r.n)); // take the box apart, keep what was typed
      const r = p.r, at = r.n.indexOf(p); r.n.splice(at, 1); put(r, at, all); this.row = r; this.i = at + before;
    }
    /* put the cursor where a tap landed */
    hit(target, x, y) {
      let el = target && target.closest && target.closest(".m-row"), box = target && target.closest && target.closest(".m-tpl");
      if (box && el && el.contains(box) && y !== undefined) { // on the bar or beside a slot: take the nearest slot
        const b = box.getBoundingClientRect(); if (x > b.left + 3 && x < b.right - 3) { let best = 1e9; box.querySelectorAll(".m-row").forEach(r => { if (!r._row || r._row.p !== box._q) return; const q = r.getBoundingClientRect(), d = Math.hypot(Math.max(q.left - x, 0, x - q.right), Math.max(q.top - y, 0, y - q.bottom)); if (d < best) { best = d; el = r; } }); }
      }
      if (!el || !el._row) return false;
      this.row = el._row; this.i = Editor.index(el, x); return true;
    }
    static index(el, x) { let i = 0; for (const c of el._it) { const b = c.getBoundingClientRect(); if (x < b.left + b.width / 2) break; i++; } return i; }
  }
  root.BenchMath = { Editor, draw, lay, leaf, tpl, mkRow, kind, operandStart, serialise, fromText, fromResult, fromJ, toJ, LABEL };
})(typeof window !== "undefined" ? window : globalThis);


/* ===== screen: docs/js/calc-ui.js (v2; host hooks: layer, guide, modalOpen) =====
 * BenchSide calculator screen. A plain pastel calculator until the flask toggle is pressed, then a full scientific one.
 * Drives BenchCalc (engine) and BenchMath (equation editor). Mounted with the same call as before:
 * BenchCalcUI.mount(host, { $, esc, pref, setPref, openSheet, closeSheet, sheetHead, toast, haptic }) */
(function (root) {
  "use strict";
  const STORE = "calc3", ANG = { deg: "Deg", rad: "Rad", grad: "Grad" }, ANGLES = ["deg", "rad", "grad"];
  const NUMFMT = [["auto", "Auto"], ["norm1", "Norm 1"], ["norm2", "Norm 2"], ["fix", "Fix"], ["sci", "Sci"], ["eng", "Eng"]];
  const REGS = [["lin", "a + bx"], ["quad", "a + bx + cx²"], ["log", "a + b·ln x"], ["exp", "a·e^(bx)"], ["ab", "a·b^x"], ["power", "a·x^b"], ["inv", "a + b/x"]];
  const MODES = [
    ["comp", "Calculate", "Everyday and scientific", "×÷"], ["cmplx", "Complex", "i, r∠θ, conjugate", "i"], ["base", "Base-N", "Bin, oct, dec, hex", "0x"],
    ["eqn", "Equation", "Systems, polynomials", "x="], ["stat", "Statistics", "Mean, SD, regression", '<u class="ov">x</u>'], ["table", "Table", "Values of f(x), g(x)", "f(x)"],
    ["@matrix", "Matrix", "MatA to MatF", "[ ]"], ["@vector", "Vector", "VctA to VctF", "→"], ["@conv", "Convert", "Units and molarity", "⇄"]
  ];
  const MODE_SHORT = { comp: "Calculate", cmplx: "Complex", base: "Base-N", eqn: "Equation", stat: "Statistics", table: "Table" };
  const SUBD = "₀₁₂₃₄₅₆₇₈₉", sub = n => String(n).split("").map(d => SUBD[+d]).join("");
  const VARS = ["A", "B", "C", "D", "E", "F", "x", "y", "M"];
  const ic = (d, w = 1.7, f = "none") => `<svg viewBox="0 0 24 24" fill="${f}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 6.8V12h4"/>'),
    gear: ic('<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.8l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.8v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>', 1.5),
    calc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M6.5 2h11A2.5 2.5 0 0 1 20 4.500v15a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 19.500v-15A2.500 2.500 0 0 1 6.500 2zm.7 3v4h9.600V5zm0 6.300v2.200h2.200v-2.200zm3.700 0v2.200h2.200v-2.200zm3.700 0v2.200h2.200v-2.200zM7.200 15v2.200h2.200V15zm3.700 0v2.200h2.200V15zm3.700 0v4.300h2.200V15zm-7.400 3.400v.9h2.200v-.9zm3.700 0v.9h2.200v-.9z"/></svg>',
    flask: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 2.500h7M10 2.500v6.300L4.600 18.300A2.100 2.100 0 0 0 6.400 21.500h11.200a2.100 2.100 0 0 0 1.800-3.200L14 8.800V2.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.900 13.500h8.200l3 5.200a1.700 1.700 0 0 1-1.500 2.500H6.400a1.700 1.700 0 0 1-1.500-2.500z" fill="currentColor"/></svg>',
    bksp: ic('<path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z"/><path d="m11.500 9.500 5 5m0-5-5 5"/>', 1.6), trash: ic('<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6m5 5v6m4-6v6"/>'),
    x: ic('<path d="M6 6l12 12M18 6L6 18"/>', 2), chev: ic('<path d="m6 9 6 6 6-6"/>', 2), icon: ic('<rect x="3.500" y="2.500" width="17" height="19" rx="4"/><rect x="7" y="6" width="10" height="3.600" rx="1.500"/><path d="M8 13.500h.01M12 13.500h.01M16 13.500h.01M8 17.500h.01M12 17.500h.01M16 17.500h.01"/>', 1.8), back: ic('<path d="m15 5-7 7 7 7"/>', 2)
  };
  const FR = (a, b) => `<span class="kfr"><i>${a}</i><i>${b}</i></span>`, UPS = (a, b) => `${a}<sup>${b}</sup>`, RT = (n = "") => `<span class="krt">${n ? `<sup>${n}</sup>` : ""}√<u>x</u></span>`;

  /* ---------- keys: [label, action, class, [shift label, action], [alpha label, action]] ----------
     actions: i: insert symbols · t: insert a template · f: template with content · x: text snippet, ¦ marks the cursor · @ built-in */
  const FNKEYS = [
    ["CALC", "@calc", "", ["SOLVE", "@solve"], ["=", "i:="]], ["∫dx", "t:int", "", ["d/dx", "t:diff"], ["d²/dx²", "t:diff2"]], null, null, [UPS("x", "−1"), "f:pow:−1", "", ["x!", "i:!"], ["lim", "t:lim"]], ['log<span class="kbx"></span>', "t:logb", "", ["Σ", "t:sum"], ["Π", "t:prod"]],
    [FR("x", "y"), "t:frac", "", ["a b/c", "t:mixed"], ["÷R", "i:divR"]], [RT(), "t:sqrt", "", [UPS("", "3") + "√x", "t:cbrt"], ["mod", "i:mod"]], [UPS("x", "2"), "f:pow:2", "", [UPS("x", "3"), "f:pow:3"], ["|x|", "t:abs"]], [UPS("x", "y"), "t:pow", "", [UPS("", "n") + "√x", "t:root"], ["", ""]], ["log", "i:log(", "", [UPS("10", "x"), "i:1|i:0|t:pow"], ["log₂", "i:log2("]], ["ln", "i:ln(", "", [UPS("e", "x"), "i:e|t:pow"], ["e", "i:e"]],
    ["(−)", "i:−", "", ["∠", "i:∠"], ["A", "i:A"]], ["° ′ ″", "@dms", "", ["FACT", "@fact"], ["B", "i:B"]], ["hyp", "@cat:hyp", "", ["sec…", "@cat:trig"], ["C", "i:C"]], ["sin", "i:sin(", "", ["sin⁻¹", "i:asin("], ["D", "i:D"]], ["cos", "i:cos(", "", ["cos⁻¹", "i:acos("], ["E", "i:E"]], ["tan", "i:tan(", "", ["tan⁻¹", "i:atan("], ["F", "i:F"]],
    ["RCL", "@rcl", "", ["STO", "@sto"], ["→", "i:→"]], ["ENG", "@eng", "", ["←", "@engr"], ["i", "@i"]], ["(", "i:(", "", ["%", "i:%"], ["f(x)", "i:f("]], [")", "i:)", "", [",", "i:,"], ["x", "i:x"]], ["S⇔D", "@sd", "", ["a b/c ⇔", "@mixed"], ["y", "i:y"]], ["M+", "@mplus", "", ["M−", "@mminus"], ["M", "i:M"]]
  ];
  const NUMKEYS = [
    ["7", "i:7", "num", ["CONST", "@cat:const"], ["", ""]], ["8", "i:8", "num", ["CONV", "@conv"], ["", ""]], ["9", "i:9", "num", ["f(x)=", "@fdef"], ["∞", "i:∞"]], [I.bksp, "@back", "del"], ["AC", "@clear", "del", ["CLR", "@clrall"]],
    ["4", "i:4", "num", ["MATRIX", "@matrix"], ["", ""]], ["5", "i:5", "num", ["VECTOR", "@vector"], ["", ""]], ["6", "i:6", "num", ["DISTR", "@cat:dist"], ["", ""]], ["×", "i:×", "op", ["nPr", "i:nPr"], ["GCD", "x:gcd(¦,)"]], ["÷", "i:÷", "op", ["nCr", "i:nCr"], ["LCM", "x:lcm(¦,)"]],
    ["1", "i:1", "num", ["STAT", "@mode:stat"], ["", ""]], ["2", "i:2", "num", ["CMPLX", "@mode:cmplx"], ["", ""]], ["3", "i:3", "num", ["EQN", "@mode:eqn"], ["", ""]], ["+", "i:+", "op", ["Pol", "x:Pol(¦,)"], ["Ceil", "i:ceil("]], ["−", "i:−", "op", ["Rec", "x:Rec(¦,)"], ["Floor", "i:floor("]],
    ["0", "i:0", "num", ["COPY", "@copy"], ["PASTE", "@paste"]], [".", "i:.", "num", ["Ran#", "i:rand()"], ["RanInt", "x:RanInt(¦,)"]], [UPS("×10", "x"), "i:ᴇ", "num", ["π", "i:π"], ["e", "i:e"]], ["Ans", "i:Ans", "num", ["Rnd", "@rnd"], ["PreAns", "i:PreAns"]], ["=", "@eval", "eq", ["History", "@hist"]]
  ];
  const SIMPLE = [[I.bksp, "@back", "fn"], ["AC", "@clear", "fn"], ["%", "i:%", "fn"], ["÷", "i:÷", "op"], ["7", "i:7"], ["8", "i:8"], ["9", "i:9"], ["×", "i:×", "op"], ["4", "i:4"], ["5", "i:5"], ["6", "i:6"], ["−", "i:−", "op"], ["1", "i:1"], ["2", "i:2"], ["3", "i:3"], ["+", "i:+", "op"], ["+/−", "@neg", "fn"], ["0", "i:0"], [".", "i:."], ["=", "@eval", "op"]];
  const BASEKEYS = ["A B C D @back", "E F ( ) @clear", "7 8 9 and or", "4 5 6 xor xnor", "1 2 3 not( neg(", "0 + − × ÷", "shl shr mod Ans @eval"].join(" ").split(" ");

  /* ---------- the function list ---------- */
  const CAT = [
    ["hyp", "Hyperbolic", [["sinh(x)", "Hyperbolic sine", "i:sinh("], ["cosh(x)", "Hyperbolic cosine", "i:cosh("], ["tanh(x)", "Hyperbolic tangent", "i:tanh("], ["coth(x)", "Hyperbolic cotangent", "i:coth("], ["sech(x)", "Hyperbolic secant", "i:sech("], ["csch(x)", "Hyperbolic cosecant", "i:csch("], ["sinh⁻¹(x)", "Inverse hyperbolic sine", "i:asinh("], ["cosh⁻¹(x)", "Inverse hyperbolic cosine", "i:acosh("], ["tanh⁻¹(x)", "Inverse hyperbolic tangent", "i:atanh("], ["coth⁻¹(x)", "Inverse hyperbolic cotangent", "i:acoth("], ["sech⁻¹(x)", "Inverse hyperbolic secant", "i:asech("], ["csch⁻¹(x)", "Inverse hyperbolic cosecant", "i:acsch("]]],
    ["trig", "Trigonometric", [["cot(x)", "Cotangent", "i:cot("], ["sec(x)", "Secant", "i:sec("], ["csc(x)", "Cosecant", "i:csc("], ["cot⁻¹(x)", "Inverse cotangent", "i:acot("], ["sec⁻¹(x)", "Inverse secant", "i:asec("], ["csc⁻¹(x)", "Inverse cosecant", "i:acsc("], ["Pol(x, y)", "To polar: gives r and θ", "x:Pol(¦,)"], ["Rec(r, θ)", "To rectangular: gives x and y", "x:Rec(¦,)"], ["atan2(y, x)", "Angle of the point (x, y)", "x:atan2(¦,)"], ["degrees(x)", "Radians to degrees", "i:degrees("], ["radians(x)", "Degrees to radians", "i:radians("]]],
    ["calc", "Calculus", [["∫ f(x) dx", "Definite integral; limits may be ∞", "t:int"], ["d/dx", "Derivative at a point", "t:diff"], ["d²/dx²", "Second derivative at a point", "t:diff2"], ["Σ f(x)", "Sum over whole numbers", "t:sum"], ["Π f(x)", "Product over whole numbers", "t:prod"], ["lim f(x)", "Limit; the point may be ∞", "t:lim"], ["f(x)", "Your own function f", "i:f("], ["g(x)", "Your own function g", "i:g("], ["Define f and g", "Write them once, use them anywhere", "@fdef"]]],
    ["alg", "Algebra", [["solve(eq, x, guess)", "Nearest solution, stored in x", "x:solve(¦,x,0)"], ["solveall(eq, x, guess)", "Every solution found", "x:solveall(¦,x,0)"], ["roots(a, b, c…)", "Polynomial roots, highest power first", "x:roots(¦)"], ["logₐ(x)", "Logarithm to any base", "t:logb"], ["exp(x)", "e to the power x", "i:exp("], ["hypot(a, b)", "√(a² + b²)", "x:hypot(¦,)"], ["Γ(x)", "Gamma function", "i:gamma("]]],
    ["num", "Number", [["factor(n)", "Prime factors", "i:factor("], ["isprime(n)", "1 if n is prime, 0 if not", "i:isprime("], ["nextprime(n)", "Next prime after n", "i:nextprime("], ["gcd(a, b)", "Greatest common divisor", "x:gcd(¦,)"], ["lcm(a, b)", "Least common multiple", "x:lcm(¦,)"], ["a mod b", "Remainder", "i:mod"], ["a ÷R b", "Quotient and remainder", "i:divR"], ["round(x, d)", "Round to d decimal places", "x:round(¦,2)"], ["floor(x)", "Round down", "i:floor("], ["ceil(x)", "Round up", "i:ceil("], ["trunc(x)", "Whole-number part", "i:trunc("], ["frac(x)", "Fractional part", "i:frac("], ["sign(x)", "−1, 0 or 1", "i:sign("], ["min(a, b…)", "Smallest value", "x:min(¦,)"], ["max(a, b…)", "Largest value", "x:max(¦,)"], ["sum(a, b…)", "Add a list", "x:sum(¦,)"], ["mean(a, b…)", "Average of a list", "x:mean(¦,)"], ["median(a, b…)", "Middle of a list", "x:median(¦,)"], ["stdev(a, b…)", "Sample standard deviation", "x:stdev(¦,)"], ["stdevp(a, b…)", "Population standard deviation", "x:stdevp(¦,)"], ["Ran#", "Random number from 0 to 1", "i:rand()"], ["RanInt(a, b)", "Random whole number", "x:RanInt(¦,)"]]],
    ["dist", "Distributions", [["normpdf(x, μ, σ)", "Normal density", "x:normpdf(¦,0,1)"], ["normcdf(x, μ, σ)", "Normal area left of x", "x:normcdf(¦,0,1)"], ["normrange(a, b, μ, σ)", "Normal area between a and b", "x:normrange(¦,,0,1)"], ["invnorm(p, μ, σ)", "x for a given left area", "x:invnorm(¦,0,1)"], ["binompdf(n, p, k)", "Binomial, exactly k", "x:binompdf(¦,,)"], ["binomcdf(n, p, k)", "Binomial, k or fewer", "x:binomcdf(¦,,)"], ["poissonpdf(mean, k)", "Poisson, exactly k", "x:poissonpdf(¦,)"], ["poissoncdf(mean, k)", "Poisson, k or fewer", "x:poissoncdf(¦,)"], ["tcdf(t, df)", "Student t, area left of t", "x:tcdf(¦,)"], ["tinv(p, df)", "Student t critical value", "x:tinv(¦,)"], ["χ²cdf(x, df)", "Chi-squared area", "x:chi2cdf(¦,)"], ["χ²inv(p, df)", "Chi-squared critical value", "x:chi2inv(¦,)"], ["fcdf(x, d1, d2)", "F distribution area", "x:fcdf(¦,,)"], ["finv(p, d1, d2)", "F critical value", "x:finv(¦,,)"], ["erf(x)", "Error function", "i:erf("], ["erfc(x)", "Complementary error function", "i:erfc("]]],
    ["mat", "Matrix · Vector", [["det(M)", "Determinant", "i:det("], ["trn(M)", "Transpose", "i:trn("], ["inv(M)", "Inverse", "i:inv("], ["rref(M)", "Reduced row echelon form", "i:rref("], ["rank(M)", "Rank", "i:rank("], ["trace(M)", "Trace", "i:trace("], ["eigval(M)", "Eigenvalues", "i:eigval("], ["identity(n)", "Identity matrix", "i:identity("], ["dot(u, v)", "Dot product", "x:dot(¦,)"], ["cross(u, v)", "Cross product", "x:cross(¦,)"], ["norm(v)", "Length", "i:norm("], ["unit(v)", "Unit vector", "i:unit("], ["angle(u, v)", "Angle between two vectors", "x:angle(¦,)"], ["MatA … MatF", "See and edit matrices", "@matrix"], ["VctA … VctF", "See and edit vectors", "@vector"]]],
    ["cx", "Complex", [["i", "Imaginary unit", "@i"], ["r∠θ", "Polar form", "i:∠"], ["conj(z)", "Conjugate", "i:conj("], ["arg(z)", "Angle", "i:arg("], ["|z|", "Size", "t:abs"], ["Re(z)", "Real part", "i:Re("], ["Im(z)", "Imaginary part", "i:Im("], ["polar(z)", "Gives r and θ", "i:polar("]]],
    ["const", "Constants", null]
  ];
  const UNITS = {
    Volume: [["L", 1], ["mL", "1e-3"], ["µL", "1e-6"], ["nL", "1e-9"], ["m³", 1000], ["cm³", "1e-3"], ["US gal", "3.785411784"], ["US fl oz", "0.0295735295625"], ["US cup", "0.2365882365"]],
    Mass: [["g", 1], ["kg", 1000], ["mg", "1e-3"], ["µg", "1e-6"], ["ng", "1e-9"], ["pg", "1e-12"], ["t", "1e6"], ["lb", "453.59237"], ["oz", "28.349523125"], ["Da", "1.66053906660e-24"]],
    Length: [["m", 1], ["cm", "1e-2"], ["mm", "1e-3"], ["µm", "1e-6"], ["nm", "1e-9"], ["Å", "1e-10"], ["km", 1000], ["in", "0.0254"], ["ft", "0.3048"], ["yd", "0.9144"], ["mi", "1609.344"]],
    Molarity: [["M", 1], ["mM", "1e-3"], ["µM", "1e-6"], ["nM", "1e-9"], ["pM", "1e-12"]], Temperature: [["°C"], ["°F"], ["K"]],
    Pressure: [["Pa", 1], ["kPa", 1000], ["bar", 100000], ["mbar", 100], ["atm", 101325], ["mmHg", "133.322387415"], ["psi", "6894.757293168"]],
    Energy: [["J", 1], ["kJ", 1000], ["cal", "4.184"], ["kcal", 4184], ["eV", "1.602176634e-19"], ["Wh", 3600], ["kWh", 3600000]], Time: [["s", 1], ["ms", "1e-3"], ["min", 60], ["h", 3600], ["day", 86400], ["week", 604800]], Angle: [["°", 1], ["rad"], ["grad", "0.9"], ["turn", 360]]
  };

  const defaults = () => ({ sci: false, dp: null, cur: [], mode: "comp", angle: "deg", fmt: { mode: "auto", digits: 6, out: "auto", mixed: false, cplx: "rect" }, hist: [], base: 10, stat: { two: false, freq: false, reg: "lin", rows: [] }, table: { f: "x^2", g: "", a: "0", b: "5", s: "1" }, eqn: { kind: "simul", n: 2, deg: 2, op: "<", vals: {} }, calc: null });
  function migrate(o) { // keep what the earlier calculator saved
    const d = defaults(); if (!o || typeof o !== "object") return d;
    if (ANG[o.angle]) d.angle = o.angle; d.fmt = Object.assign(d.fmt, o.fmt || {}); if (o.calc) d.calc = o.calc; if (o.table) d.table = Object.assign(d.table, o.table);
    if (o.stat) d.stat = Object.assign(d.stat, o.stat); d.hist = (o.hist || []).slice(0, 100).map(h => ({ e: String(h.e), r: String(h.r), x: String(h.x || "") })); return d;
  }

  function mount(host, H) {
    const { esc, pref, setPref, openSheet, closeSheet, sheetHead, toast, haptic } = H, BC = root.BenchCalc, BM = root.BenchMath;
    if (!BC || !BC.create || !BM) { host.innerHTML = '<p style="padding:20px">The calculator engine did not load. Reload the app.</p>'; return; }
    const D0 = defaults(); let S = Object.assign(defaults(), pref(STORE, null) || migrate(pref("calc2", null)));
    S.fmt = Object.assign(D0.fmt, S.fmt); S.stat = Object.assign(D0.stat, S.stat); S.eqn = Object.assign(D0.eqn, S.eqn); S.table = Object.assign(D0.table, S.table); S.eqn.vals = S.eqn.vals || {};
    const modalOpen = () => !!(document.querySelector(".sheetbg, .bc-ov") || (H.layer && H.layer().querySelector(".sheetbg, .bc-ov")));
    const calc = BC.create({ angle: S.angle }); calc.pctAdd = true;
    try { if (S.calc) calc.importState(S.calc); } catch (e) { /* a damaged saved state is ignored */ }
    const C = BC.core, ed = new BM.Editor(); try { ed.load(S.cur); } catch (e) { ed.clear(); }
    let fresh = false, last = null, shift = null, histIdx = -1, draft = null, saveT = 0, prevT = 0, alt = false, over = null, engE = null;
    const mode = () => (S.sci ? S.mode : "comp"), isForm = () => ["eqn", "stat", "table"].includes(mode());
    const q = s => host.querySelector(s), qa = (s, r) => Array.from((r || host).querySelectorAll(s));
    const applyMode = () => { calc.angle = S.angle; calc.fmt = Object.assign({}, BC.DEFAULT_FMT, S.fmt); calc.complex = mode() === "cmplx"; calc.base = mode() === "base" ? S.base : 10; };
    const save = () => { clearTimeout(saveT); applyMode(); S.calc = calc.exportState(); S.cur = ed.json(); S.hist = S.hist.slice(0, 200); setPref(STORE, S); if (dock && dock.clientWidth) histSheet(dock); };
    const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 400); };
    const lab = (m, on) => `<span class="${on || ""}">${m}</span>`;
    const drawMath = r => qa("[data-m]", r || host).forEach(e => { BM.draw(e, BM.mkRow(BM.fromResult(e.dataset.m)), [+e.dataset.z || 18], null, 1e5); e.removeAttribute("data-m"); });
    const M = (t, z) => `<span class="mx" data-m="${esc(t)}" data-z="${z || 18}"></span>`;
    const F = v => calc.format(v).primary, num = s => String(s).trim().replace(/−/g, "-");

    /* ================= page ================= */
    function render() {
      applyMode(); const m = mode(), form = isForm();
      host.innerHTML = `<div class="bc ${S.sci ? "sci" : "simple"} m-${m}">
        <div class="bar"><button type="button" class="sq" data-a="@hist" aria-label="History">${I.clock}</button>
          ${S.sci ? `<button type="button" class="modechip" data-a="@modes" aria-haspopup="dialog" aria-label="Mode: ${MODE_SHORT[m]}">${MODE_SHORT[m]}${I.chev}</button>` : ""}<span class="sp"></span>
          <button type="button" class="gear" data-a="@gear" aria-label="Number format">${I.gear}</button>
          <button type="button" class="sq tog" data-a="@toggle" aria-pressed="${S.sci}" aria-label="Scientific calculator">${S.sci ? I.flask : I.calc}</button></div>
        ${form ? `<div class="form">${m === "eqn" ? eqnHTML() : m === "stat" ? statHTML() : tableHTML()}</div>${padHTML(m === "table")}`
          : `<div class="screen" aria-label="Display">${S.sci ? `<div class="stat"></div>` : ""}<div class="ex" tabindex="0" role="textbox" aria-label="Expression"></div><div class="rs" aria-live="polite"></div></div>${S.sci ? (m === "base" ? baseKeysHTML() : sciKeysHTML()) : simpleKeysHTML()}`}
      </div>`;
      if (form) { bindPad(q(".bc")); ({ eqn: bindEqn, stat: bindStat, table: bindTable })[m](); return; }
      show(); paintShift();
    }
    const simpleKeysHTML = () => `<div class="keys4">${SIMPLE.map(([l, a, c]) => `<button type="button" class="k ${c || "num"}" data-a="${esc(a)}"${aria(a)}>${l}</button>`).join("")}</div>`;
    const NAMES = { "@back": "Delete", "@clear": "AC, clear all", "@neg": "Change sign", "@eval": "Equals", "i:÷": "Divide", "i:×": "Multiply", "i:−": "Minus", "i:+": "Plus", "t:frac": "Fraction", "t:sqrt": "Square root", "f:pow:2": "Squared", "t:pow": "Power", "f:pow:−1": "Reciprocal", "@dms": "Degrees, minutes, seconds", "i:ᴇ": "Times ten to the power", "t:logb": "Logarithm to a base", "t:int": "Integral", "@sd": "Swap exact and decimal" };
    const aria = a => (NAMES[a] ? ` aria-label="${NAMES[a]}"` : "");
    function keyHTML(k) {
      const [l, a, c, s, al] = k;
      return `<div class="kc"><div class="lg"><span class="ls">${s ? s[0] : ""}</span><span class="la">${al ? al[0] : ""}</span></div><button type="button" class="k ${c || "f"}" data-a="${esc(a)}"${s && s[1] ? ` data-s="${esc(s[1])}"` : ""}${al && al[1] ? ` data-l="${esc(al[1])}"` : ""}${aria(a)}><span class="k0">${l}</span>${s && s[1] ? `<span class="k1">${s[0]}</span>` : ""}${al && al[1] ? `<span class="k2">${al[0]}</span>` : ""}</button></div>`;
    }
    function sciKeysHTML() {
      const arrow = (d, n, p) => `<button type="button" class="dp ${d}" data-dir="${d}" aria-label="Cursor ${n}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}" fill="currentColor"/></svg></button>`;
      return `<div class="keys"><div class="g6">
        <button type="button" class="k sh" data-a="@shift" aria-pressed="false">SHIFT</button><button type="button" class="k al" data-a="@alpha" aria-pressed="false">ALPHA</button>
        <div class="dpad" role="group" aria-label="Cursor keys">${arrow("up", "up", "M12 7l6 9H6z")}${arrow("left", "left", "M7 12l9-6v12z")}${arrow("right", "right", "M17 12l-9 6V6z")}${arrow("down", "down", "M12 17l-6-9h12z")}<i></i></div>
        <button type="button" class="k f mode" data-a="@modes">MODE</button><button type="button" class="k f" data-a="@cat:hyp" aria-label="All functions"><span><i class="fx">f</i> list</span></button>
        ${FNKEYS.filter(Boolean).map(keyHTML).join("")}</div><div class="g5">${NUMKEYS.map(keyHTML).join("")}</div></div>`;
    }
    function baseKeysHTML() {
      const L = { "@back": I.bksp, "@clear": "AC", "@eval": "=", "not(": "not", "neg(": "neg" };
      return `<div class="seg" role="group" aria-label="Number base">${[[10, "DEC"], [16, "HEX"], [2, "BIN"], [8, "OCT"]].map(([b, l]) => `<button type="button" data-base="${b}" aria-pressed="${S.base === b}">${l}</button>`).join("")}</div>
        <div class="keysb">${BASEKEYS.map(k => { const dg = /^[0-9A-F]$/.test(k), off = dg && parseInt(k, 16) >= S.base; return `<button type="button" class="k ${dg ? "num" : k === "@back" || k === "@clear" ? "del" : /^[+−×÷]$/.test(k) || k === "@eval" ? "op" : "f"}" data-a="${k[0] === "@" ? k : "i:" + esc(k)}" ${off ? "disabled" : ""}${aria(k)}>${L[k] || k}</button>`; }).join("")}</div>`;
    }
    function paintShift() {
      const b = q(".bc"); if (!b) return; b.classList.toggle("on-s", shift === "s"); b.classList.toggle("on-a", shift === "a");
      const s = q(".sh"), a = q(".al"); if (s) s.setAttribute("aria-pressed", shift === "s"); if (a) a.setAttribute("aria-pressed", shift === "a");
      qa(".kc .k").forEach(k => { k.classList.toggle("dim", (shift === "s" && !k.dataset.s) || (shift === "a" && !k.dataset.l)); });
    }

    /* ================= display ================= */
    function show(keep) {
      const ex = q(".ex"); if (!ex) return;
      if (ed.empty && !S.sci) ex.innerHTML = '<span class="zero">0</span>';
      else {
        const el = BM.draw(ex, ed.root, S.sci ? [27, 24, 21, 18, 16] : [44, 38, 32, 27, 23], { row: ed.row, i: ed.i }, ex.clientWidth - 14, S.sci ? ex.clientHeight : 0);
        if (ed.want !== undefined) { const re = qa(".m-row", ex).find(e => e._row === ed.row), x = ed.want; delete ed.want; if (re) { ed.i = BM.Editor.index(re, x); return show(keep); } }
        const c = ex.querySelector(".m-caret");
        if (c) { const a = c.getBoundingClientRect(), b = ex.getBoundingClientRect(); if (a.right > b.right - 8) ex.scrollLeft += a.right - b.right + 24; else if (a.left < b.left + 4) ex.scrollLeft -= b.left - a.left + 24; if (a.bottom > b.bottom) ex.scrollTop += a.bottom - b.bottom + 6; else if (a.top < b.top) ex.scrollTop -= b.top - a.top + 6; }
        ex.classList.toggle("over", el.offsetWidth > ex.clientWidth);
      }
      q(".bc").classList.toggle("done", fresh); status(); if (!keep) preview();
    }
    function status() {
      const s = q(".stat"); if (!s) return; const f = S.fmt, nm = NUMFMT.find(n => n[0] === f.mode)[1] + (/fix|sci/.test(f.mode) || (f.mode === "eng" && f.digits) ? " " + f.digits : "");
      s.innerHTML = `${mode() === "base" ? "" : `<button type="button" data-a="@angle" aria-label="Angle unit ${ANG[S.angle]}, tap to change">${ANG[S.angle]}</button>`}<button type="button" data-a="@gear" aria-label="Number format">${nm}</button>${calc.vars.M && !C.isZero(calc.vars.M) ? "<b>M</b>" : ""}${shift ? `<b class="t${shift}">${shift === "s" ? "SHIFT" : "ALPHA"}</b>` : ""}`;
    }
    const text = () => BM.serialise(ed.root, { base: calc.base });
    const hasHeavy = r => r.n.some(n => (n.t ? /int|diff|sum|prod|lim/.test(n.t) || n.a.some(hasHeavy) : /^(=|→|:|rand\(\)|RanInt\(|solve\(|solveall\(|Pol\(|Rec\()$/.test(n.s)));
    function preview() {
      clearTimeout(prevT); if (fresh) return; const rs = q(".rs"); if (!rs) return;
      if (ed.empty) { last = null; rs.className = "rs"; rs.innerHTML = S.sci ? "" : '<span class="eq">= 0</span>'; return; }
      if (hasHeavy(ed.root)) { rs.className = "rs hint"; rs.textContent = ed.root.n.some(n => n.s === "=") ? "Press = to solve" : "Press = to calculate"; return; }
      prevT = setTimeout(() => { let rec; try { const tx = text().text; rec = calc.peek(tx); if (!rec.ok && !S.sci && /[-+*/(]$/.test(tx)) rec = calc.peek(tx.replace(/[-+*/(]+$/, "")); } catch (e) { rec = null; } if (rec && rec.ok) result(rec, true); else if (q(".rs")) { q(".rs").className = "rs"; q(".rs").innerHTML = ""; } }, 30);
    }
    /* the simple calculator always answers in decimals, with the number of places chosen in the gear menu */
    function simpleText(v) {
      if (!BC.values.isReal(v)) return { t: F(v), cut: false }; const full = calc.format(v, { mode: "auto", out: "dec" }).primary; if (S.dp === null) return { t: full, cut: false };
      const r = BC.FN.round([v, C.qInt(S.dp)]); if ((C.isZero(r) && !C.isZero(v)) || Math.abs(C.toNum(v)) >= 1e12) return { t: calc.format(v, { mode: "sci", digits: Math.max(1, S.dp + 1) }).primary, cut: true };
      const t = calc.format(r, { mode: "auto", out: "dec" }).primary; return { t, cut: t !== full };
    }
    function result(rec, live) {
      const rs = q(".rs"); if (!rs) return; last = rec; const d = rec.display; if (live) { alt = false; over = null; engE = null; }
      rs.className = "rs" + (live ? " live" : " final"); let h = "";
      if (!S.sci) { const s = BC.values.isScalar(rec.value) ? simpleText(rec.value) : { t: d.primary }; h = `<span class="eq">${s.cut ? "≈" : "="} ${M(s.t, s.t.length > 15 ? 22 : 30)}</span>`; }
      else if (d.kind === "mat") h = `<table class="mat">${d.rows.map(r => `<tr>${r.map(c => `<td>${M(c, 19)}</td>`).join("")}</tr>`).join("")}</table>`;
      else if (d.kind === "vec") h = `<table class="mat"><tr>${d.cells.map(c => `<td>${M(c, 20)}</td>`).join("")}</tr></table>`;
      else if (d.kind === "lst") { const v = rec.variable || ""; h = `<div class="cells">${d.cells.slice(0, 10).map((c, i) => `<span><em>${d.labels ? d.labels[i] : v ? esc(v) + sub(i + 1) : ""}${d.labels || v ? " = " : ""}</em>${M(c, 22)}</span>`).join("")}${d.cells.length > 10 ? `<small>and ${d.cells.length - 10} more</small>` : ""}</div>`; }
      else if (d.kind === "base") h = `<table class="bt">${[["DEC", d.all.dec, 10], ["HEX", d.all.hex, 16], ["BIN", d.all.bin, 2], ["OCT", d.all.oct, 8]].map(([l, v, b]) => `<tr class="${b === S.base ? "on" : ""}"><th>${l}</th><td>${v}</td></tr>`).join("")}</table>`;
      else {
        const a = over || (alt && d.secondary ? d.secondary : d.primary), b = over ? d.primary : alt ? d.primary : d.secondary, v = rec.solved && rec.variable ? `<em>${esc(rec.variable)} = </em>` : "";
        const fr = /\//.test(a), side = fr || /\//.test(b || ""), z = a.length > 26 ? 17 : a.length > 19 ? 21 : a.length > 14 ? 26 : 31, r1 = `<div class="r1">${v}${M(a, fr ? Math.min(24, z) : z)}</div>`, r2 = b && b !== a ? `<div class="r2">${M(b, 15)}</div>` : "";
        h = side && r2 ? `<div class="rr">${r2}${r1}</div>` : r1 + r2;
      }
      rs.innerHTML = h; drawMath(rs); rs.scrollTop = 0; if (S.sci) show(true); // refit the expression to the room that is left
    }
    function fail(title, msg, at) {
      if (at && at.row) { ed.row = at.row; ed.i = Math.min(at.i, at.row.n.length); }
      show(true); const rs = q(".rs"); rs.className = "rs err"; rs.innerHTML = `<b>${esc(title)}</b><span>${esc(msg)}</span>`; haptic("tick");
    }

    /* ================= editing ================= */
    function valueNodes(v) { // the last answer, exactly, as something that can be edited where possible
      if (!BC.values.isScalar(v)) return []; const t = calc.format(v, { mode: "auto", out: "dec" }).primary, src = BC.toExpr(v);
      if (/^−?[\d.]+$/.test(t) && C.isQ(v)) { const n = C.parseDecimal(t.replace("−", "")); if (C.isQ(n) && n.d === v.d && n.n === C.absB(v.n)) { const d = [...t].map(c => BM.leaf(c)); return t[0] === "−" ? [BM.leaf("("), ...d, BM.leaf(")")] : d; } }
      return [BM.leaf("(" + src + ")", t[0] === "−" ? "(" + t + ")" : t)];
    }
    function begin(carry) { // first key after an answer: operators carry on from it, anything else starts afresh
      histIdx = -1; if (!fresh) return; fresh = false; ed.clear(); if (carry) ed.add(S.sci ? [BM.leaf("Ans")] : valueNodes(calc.ans));
    }
    function act(a) {
      if (!a) return; const c = a.slice(0, 2), v = a.slice(2);
      if (a[0] === "@") return command(a);
      if (a.includes("|")) { a.split("|").forEach((s, i) => { if (i === 0) begin(false); act(s); }); return; }
      if (c === "i:") {
        const k = BM.kind({ s: v }), lead = /^([+×÷!%]|nCr|nPr|mod|divR)$/.test(v); if (lead && ed.empty && !fresh) { if (!S.sci) return; ed.type("Ans"); } begin(k === "op" || k === "post");
        const p = ed.prev();
        if (!S.sci && k === "op" && p && !p.t && /^[+−×÷]$/.test(p.s) && v !== "−") { while (ed.prev() && /^[+−×÷]$/.test(ed.prev().s || "")) ed.back(); if (ed.empty) return show(); } // swap the operator
        if (v === "." && numberHasDot()) return;
        ed.type(v);
      } else if (c === "t:") { begin(v === "pow" || v === "frac"); ed.template(v); }
      else if (c === "f:") { const [t, body] = v.split(":"); begin(true); ed.template(t, [[...body].map(s => BM.leaf(s))]); }
      else if (c === "x:") { begin(false); const [l, r] = v.split("¦"), depth = (l.match(/\(/g) || []).length; const nodes = s => { const m = /^([A-Za-z0-9]+\()(.*)$/.exec(s); return m ? [BM.leaf(m[1]), ...nodes(m[2])] : [...s].map(ch => BM.leaf(ch === "-" ? "−" : ch)); }; ed.add(nodes(l)); if (depth) { const i = ed.i; ed.add(nodes(r)); ed.i = i; } }
      show(); saveSoon();
    }
    function numberHasDot() { for (let i = ed.i; i > 0; i--) { const n = ed.row.n[i - 1]; if (n.t || !/^[0-9.]$/.test(n.s)) return false; if (n.s === ".") return true; } return false; }
    const caretX = () => { const c = q(".ex .m-caret"); return c ? c.getBoundingClientRect().left : undefined; };
    function move(dir) {
      haptic("tick");
      if (dir === "left" || dir === "right") { if (fresh) { fresh = false; if (dir === "right") ed.home(); else ed.end(); } else if (!ed[dir]()) { if (dir === "right") ed.home(); else ed.end(); } show(); return; }
      if (!fresh && ed.vert(dir === "up" ? 0 : 1, caretX)) { show(); return; }
      replay(dir === "up" ? 1 : -1);
    }
    function loadHist(h) {
      const m = h.m || (h.b && h.b !== 10 ? "base" : "comp"); // go back to the mode the calculation was made in
      if (m === "base" ? mode() !== "base" || S.base !== h.b : mode() === "base" || (m === "cmplx" && mode() !== "cmplx")) { if (m === "base") S.base = h.b || 10; if (m !== "comp") S.sci = true; S.mode = m; render(); }
      fresh = false; if (h.j) ed.load(h.j); else ed.set(BM.fromText(h.e, BC)); }
    function replay(step) {
      if (!S.hist.length) return; if (histIdx < 0) { if (step < 0) return; draft = fresh ? null : ed.json(); if (fresh && S.hist.length > 1) histIdx = 0; }
      histIdx = Math.min(S.hist.length - 1, histIdx + step); if (histIdx < 0) { ed.load(draft || []); } else loadHist(S.hist[histIdx]); show(); saveSoon();
    }
    function negate() { // +/− flips the number at the cursor
      if (fresh) { const v = valueNodes(calc.ans); fresh = false; ed.clear(); ed.add([BM.leaf("−"), ...v]); if (v[0] && v[0].s === "(" && v[1] && v[1].s === "−") { ed.clear(); ed.add(v.slice(2, -1)); } show(); return; }
      const n = ed.row.n, st = BM.operandStart(n, ed.i), un = k => k > 0 && n[k - 1].s === "−" && (k === 1 || /^(op|open)$/.test(BM.kind(n[k - 2])));
      if (un(st)) { n.splice(st - 1, 1); ed.i--; } else { const keep = ed.i; ed.i = st; ed.type("−"); ed.i = keep + 1; } show(); saveSoon();
    }

    /* ================= calculate ================= */
    function doEval(o) {
      if (ed.empty) return; if (fresh && !o) { o = {}; } o = o || {}; clearTimeout(prevT); let tx;
      try { tx = text(); } catch (e) { if (e.empty) return fail("Not finished", "Fill in the empty box.", { row: e.row, i: 0 }); if (e.syntax) return fail("Syntax ERROR", e.syntax, e); throw e; }
      applyMode(); let src = tx.text; if (o.zero && !/=/.test(src)) src += "=0";
      const before = calc.ans, rec = calc.run(src, Object.assign({ autoAns: false }, o));
      if (!rec.ok) {
        if (rec.missing && rec.missing.length && !o.noask) { fresh = false; return valuesSheet(rec.missing, !!(rec.error && rec.error.solveFor), true); }
        fresh = false; let msg = rec.message; if (/CMPLX mode/.test(msg)) msg = msg.replace(/Switch to CMPLX mode[^.]*\.?|Try CMPLX mode\.?/, "Use Complex mode (SHIFT 2)."); return fail(rec.label, msg, rec.pos !== undefined && rec.pos !== null ? tx.at(rec.pos) : null);
      }
      if (rec.solved && o.store && BC.values.isScalar(calc.ans)) calc.vars[rec.variable] = calc.ans;
      const d = rec.display, r = S.sci ? (d.kind === "lst" ? d.cells.map((c, i) => (d.labels ? d.labels[i] + "=" : rec.variable ? rec.variable + sub(i + 1) + "=" : "") + c).join(",  ") : (rec.solved ? rec.variable + " = " : "") + d.primary) : (BC.values.isScalar(rec.value) ? simpleText(rec.value).t : d.primary);
      const j = ed.json(), top = S.hist[0]; if (!(top && JSON.stringify(top.j) === JSON.stringify(j) && top.r === r)) S.hist.unshift({ j, e: src, r, x: BC.values.isScalar(calc.ans) ? BC.toExpr(calc.ans) : "", b: calc.base, m: mode() });
      void before; fresh = true; histIdx = -1; alt = false; over = null; engE = null; ed.end(); show(true); result(rec, false); save(); haptic("tick");
    }
    const ready = () => { if (!fresh) doEval(); return fresh && last && last.ok; };
    const swapView = () => { if (last && last.ok) result(last, false); };
    function eng(step) {
      if (!ready() || !BC.values.isReal(last.value)) return; const v = last.value, x = Math.abs(C.toNum(v)); if (x === 0 || !isFinite(x)) return;
      engE = engE === null ? 3 * Math.floor(Math.log10(x) / 3 + 1e-12) + (step > 0 ? 3 : 0) : engE + step; const p = C.rdiv(v, C.rpowInt(C.qInt(10), engE)), m = calc.format(p, { mode: "auto", out: "dec" }).primary;
      if (/×/.test(m) || m.length > 20) { engE -= step; return; } over = m + "×10" + C.sup(engE); swapView();
    }
    function dms() {
      if (fresh) { if (last && last.ok && BC.values.isReal(last.value)) { over = over && /°/.test(over) ? null : BC.toDMS(C.toNum(last.value)); swapView(); } return; }
      let m = "°"; for (let i = ed.i; i > 0; i--) { const s = ed.row.n[i - 1].s || "?"; if (/^[0-9.]$/.test(s)) continue; m = s === "°" ? "′" : s === "′" ? "″" : "°"; break; } act("i:" + m);
    }
    function command(a) {
      const [c, arg] = a.split(":");
      switch (c) {
        case "@eval": return doEval();
        case "@back": if (fresh) { fresh = false; ed.end(); } histIdx = -1; ed.back(); show(); return saveSoon();
        case "@clear": fresh = false; histIdx = -1; ed.clear(); last = null; show(); return saveSoon();
        case "@neg": return negate();
        case "@toggle": if (S.sci && (mode() === "base" || !ed.root.n.every(n => !n.t && (n.l !== undefined || /^[0-9.+−×÷%()]$/.test(n.s))))) ed.clear(); /* only plain sums carry over */ S.sci = !S.sci; shift = null; fresh = false; render(); save(); { const b = q(".bc"); b.classList.add("swap"); setTimeout(() => b.classList.remove("swap"), 260); } return;
        case "@shift": shift = shift === "s" ? null : "s"; paintShift(); return status(); case "@alpha": shift = shift === "a" ? null : "a"; paintShift(); return status();
        case "@angle": S.angle = ANGLES[(ANGLES.indexOf(S.angle) + 1) % 3]; applyMode(); if (fresh) fresh = false; show(); return save();
        case "@gear": return S.sci ? fmtSheet() : decimals();
        case "@modes": return modeSheet(); case "@mode": return setMode(arg); case "@hist": return histSheet(); case "@cat": return catSheet(arg);
        case "@calc": return calcSheet(); case "@solve": return solveSheet(); case "@dms": return dms(); case "@eng": return eng(-3); case "@engr": return eng(3);
        case "@sd": if (ready() && last.display.secondary) { alt = !alt; over = null; swapView(); } else if (over) { over = null; swapView(); } return;
        case "@mixed": S.fmt.mixed = !S.fmt.mixed; applyMode(); if (ready()) { last.display = calc.format(last.value); over = null; swapView(); } return save();
        case "@fact": if (!ready() || !BC.values.isReal(last.value)) return; { const v = last.value; if (!C.isInt(v) || C.toNum(v) < 2) return toast("Prime factors need a whole number of 2 or more."); try { over = BC.FN.factor([v], calc).s; swapView(); } catch (e) { toast(e.message); } } return;
        case "@rnd": if (ready() && BC.values.isReal(last.value)) { const t = calc.format(last.value, S.fmt.mode === "auto" ? { mode: "auto", out: "dec" } : { out: "dec" }).primary.replace(/−/g, "-").replace(/×10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/, (m, s) => "e" + [...s].map(ch => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(ch)).map(n => (n < 0 ? "-" : n)).join("")); calc.ans = calc.evaluate(t); last = Object.assign({}, last, { value: calc.ans, display: calc.format(calc.ans) }); swapView(); toast("Ans is now the rounded value."); } return;
        case "@i": if (mode() !== "cmplx") { S.mode = "cmplx"; S.sci = true; render(); toast("Complex mode is on."); } return act("i:i");
        case "@rcl": return varSheet(false); case "@sto": return varSheet(true); case "@fdef": return fdefSheet(); case "@matrix": return storeSheet(true); case "@vector": return storeSheet(false); case "@conv": return convSheet();
        case "@mplus": case "@mminus": if (!ready()) return; try { calc.memOp(c === "@mplus" ? "plus" : "minus"); status(); toast("M = " + F(calc.vars.M)); save(); } catch (e) { toast(e.message); } return;
        case "@clrall": { const v = Object.assign({}, calc.vars), an = calc.ans; calc.clearVars(); calc.ans = C.ZERO; calc.preAns = C.ZERO; command("@clear"); save(); return toast("Memory and Ans cleared.", "Undo", () => { Object.assign(calc.vars, v); calc.ans = an; show(); save(); }); }
        case "@copy": return copy(); case "@paste": return navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText().then(paste, () => toast("Paste was blocked by the browser.")) : toast("Paste is not available here.");
      }
    }
    function resultText() { if (!last || !last.ok) return ""; if (!S.sci && BC.values.isScalar(last.value)) return simpleText(last.value).t; const d = last.display; return over || (alt && d.secondary) || d.primary; }
    function copy() { const t = resultText(); if (!t) return toast("Nothing to copy yet."); const done = () => toast("Copied " + t); if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, () => toast("Copy was blocked by the browser.")); }
    function paste(t) { if (!t || !t.trim() || isForm()) return; begin(false); ed.add(BM.fromText(t.trim().replace(/,(?=\d{3}(\D|$))/g, "").slice(0, 400), BC)); show(); saveSoon(); }

    /* ================= overlays ================= */
    function overlay(html, cls) { // small popover or centred card
      const o = document.createElement("div"); o.className = "bc-ov " + (cls || ""); o.innerHTML = html; (H.layer ? H.layer() : document.body).appendChild(o);
      let back = null; const close = () => { if (back) { const b = back; back = null; b(); } o.remove(); document.removeEventListener("keydown", key, true); }, key = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } }; document.addEventListener("keydown", key, true);
      o.addEventListener("click", e => { if (e.target === o || e.target.closest("[data-x]")) close(); }); o.close = close; if (window.BSBack) back = BSBack.open(close); return o;
    }
    function decimals() {
      const g = window.BSFit ? BSFit.rect(q(".tog")) : q(".tog").getBoundingClientRect(), o = overlay(`<div class="pop dec" role="dialog" aria-label="Decimal places" style="top:${g.bottom + 8}px;right:${Math.max(8, (window.BSFit ? BSFit.w() : innerWidth) - g.right - 8)}px"><b>Decimal places</b><div><button type="button" data-d="-1" aria-label="Fewer">−</button><strong></strong><button type="button" data-d="1" aria-label="More">+</button></div></div>`);
      const p = () => { o.querySelector("strong").textContent = S.dp === null ? "Auto" : S.dp; }; p();
      o.addEventListener("click", e => { const b = e.target.closest("[data-d]"); if (!b) return; const n = (S.dp === null ? -1 : S.dp) + Number(b.dataset.d); S.dp = n < 0 ? null : Math.min(10, n); p(); if (last && last.ok) result(last, !fresh); save(); haptic("tick"); });
    }
    function guide() { if (H.guide) H.guide(); } // the guide itself is the app's standard tool-guide sheet
    const sheet = (title, subt, body, label) => { const sh = openSheet(sheetHead(title, subt) + body, { label: label || title }); sh.classList.add("bcs"); drawMath(sh); return sh; };
    function modeSheet() {
      const sh = sheet("Mode", "", `<div class="tiles">${MODES.map(([k, l, d, g], i) => `<button type="button" class="tile c${i}" data-mode="${k}" aria-current="${mode() === k}"><i>${g}</i><b>${l}</b><small>${d}</small></button>`).join("")}</div>`);
      sh.onclick = e => { const b = e.target.closest("[data-mode]"); if (!b) return; closeSheet(); const k = b.dataset.mode; if (k[0] === "@") command(k); else setMode(k); };
    }
    function setMode(m) { const was = mode(); S.mode = m; S.sci = true; if ((was === "base") !== (m === "base")) { ed.clear(); last = null; } fresh = false; shift = null; render(); save(); }
    let dock = null; // on a tablet the history stays open beside the keys
    function histSheet(into) {
      const html = `<div class="hh"><h2>${I.clock}History</h2>${S.hist.length ? `<button type="button" class="tr" data-clr aria-label="Clear history">${I.trash}</button>` : ""}</div><div class="hl">${S.hist.map((h, i) => `<div class="hc"><button type="button" class="he" data-e="${i}" aria-label="Edit this calculation"></button><button type="button" class="hr" data-r="${i}" aria-label="Use ${esc(h.r)}"></button></div>`).join("") || '<p class="none">Your calculations appear here.</p>'}</div>`;
      const sh = into && into.clientWidth ? into : openSheet(html, { label: "History" }); if (sh === into) into.innerHTML = html; sh.classList.add("bcs");
      sh.querySelectorAll(".he").forEach(b => { const h = S.hist[+b.dataset.e]; const s = b.appendChild(document.createElement("span")); BM.draw(s, BM.mkRow(h.j ? BM.fromJ(h.j) : BM.fromText(h.e, BC)), [17, 15, 13], null, sh.clientWidth - 70); });
      sh.querySelectorAll(".hr").forEach(b => { const h = S.hist[+b.dataset.r]; b.innerHTML = `<span>${/=/.test(h.r) ? "" : "= "}</span>`; if (/=|[[,]/.test(h.r)) b.append(h.r); else { const s = b.appendChild(document.createElement("span")); BM.draw(s, BM.mkRow(BM.fromResult(h.r)), [21, 18, 15], null, sh.clientWidth - 90); } });
      sh.onclick = e => {
        const a = e.target.closest("[data-e]"), b = e.target.closest("[data-r]");
        if (e.target.closest("[data-clr]")) { const old = S.hist; S.hist = []; closeSheet(); save(); toast("History cleared.", "Undo", () => { S.hist = old; save(); }); return; }
        if (!a && !b) return; closeSheet(); const h = S.hist[+(a ? a.dataset.e : b.dataset.r)]; if (isForm()) setMode("comp");
        if (a || !h.x) loadHist(h); else { begin(false); let v = null; try { const base = calc.base; calc.base = 10; const cx = calc.complex; calc.complex = true; v = calc.evaluate(h.x); calc.base = base; calc.complex = cx; } catch (x) { applyMode(); } if (v !== null) { if (mode() === "base") { if (C.isQ(v) && C.isInt(v)) ed.add([...BC.base.format(v, S.base).replace(/ /g, "")].map(ch => BM.leaf(ch))); } else if (S.sci && !/^\(?-?[\d.]+\)?$/.test(h.x)) ed.type(h.x, /^−/.test(h.r) ? "(" + h.r + ")" : h.r.replace(/^.*= /, "")); else ed.add(valueNodes(v)); } } show(); saveSoon();
      };
    }
    function fmtSheet() {
      const draw = () => { const f = S.fmt, d = /fix|sci|eng/.test(f.mode); const seg = (n, items, cur) => `<div class="seg ${items.length > 3 ? "two" : ""}">${items.map(([k, l]) => `<button type="button" data-${n}="${k}" aria-pressed="${String(cur) === String(k)}">${l}</button>`).join("")}</div>`;
        return sheetHead("Number format") + `<div class="col"><label>Angle unit</label>${seg("an", ANGLES.map(a => [a, ANG[a]]), S.angle)}<label>Display</label>${seg("nf", NUMFMT, f.mode)}${d ? `<div class="stp"><span>${f.mode === "fix" ? "Decimal places" : f.mode === "sci" ? "Significant digits" : "Significant digits (0 = auto)"}</span><button type="button" data-dg="-1" aria-label="Fewer">−</button><b>${f.digits}</b><button type="button" data-dg="1" aria-label="More">+</button></div>` : ""}
          <p class="note">${{ auto: "Up to 12 digits. Very large or small numbers use ×10ⁿ.", norm1: "Uses ×10ⁿ below 0.01 and from 10 digits.", norm2: "Uses ×10ⁿ below 10⁻⁹ and from 10 digits.", fix: "Always this many decimal places.", sci: "Always a×10ⁿ.", eng: "a×10ⁿ, with n a multiple of 3." }[f.mode]}</p><label>Answers</label>${seg("out", [["auto", "Exact when possible"], ["dec", "Decimal"]], f.out)}<label>Fractions</label>${seg("mx", [["false", "7/3"], ["true", "2 1/3"]], !!f.mixed)}<label>Complex answers</label>${seg("cx", [["rect", "a + bi"], ["polar", "r∠θ"]], f.cplx)}</div>`; };
      const sh = openSheet(draw(), { label: "Number format" }); sh.classList.add("bcs");
      sh.onclick = e => { const b = e.target.closest("button"), f = S.fmt; if (!b) return; const d = b.dataset; if (d.nf) { f.mode = d.nf; if (f.mode === "fix") f.digits = Math.min(9, f.digits); if (f.mode === "sci") f.digits = Math.max(1, f.digits); } else if (d.dg) f.digits = Math.max(f.mode === "sci" ? 1 : 0, Math.min(f.mode === "fix" ? 9 : 10, (f.digits | 0) + +d.dg)); else if (d.out) f.out = d.out; else if (d.mx) f.mixed = d.mx === "true"; else if (d.cx) f.cplx = d.cx; else if (d.an) S.angle = d.an; else return;
        applyMode(); sh.innerHTML = '<div class="grab" aria-hidden="true"></div>' + draw(); if (last && last.ok && fresh && last.display.kind !== "base" && !d.an) { last.display = calc.format(last.value); swapView(); } else if (d.an) { fresh = false; show(); } status(); save(); haptic("tick"); };
    }
    function catSheet(tab) {
      let cur = CAT.find(c => c[0] === tab) || CAT[0], find = ""; const rows = c => c[2] || Object.keys(BC.constInfo).map(k => [BM.LABEL[k] || k, BC.constInfo[k][0] + ", " + BC.format(BC.physQ[k], { out: "dec" }).primary + " " + BC.constInfo[k][1], "i:" + k]);
      const sh = openSheet(sheetHead("Functions", "Tap one to put it in your calculation.") + `<input type="search" class="find" placeholder="Search functions" aria-label="Search functions"><div class="tabs" role="tablist">${CAT.map(c => `<button type="button" role="tab" data-t="${c[0]}">${c[1]}</button>`).join("")}</div><div class="cat"></div>`, { label: "Functions" }); sh.classList.add("bcs", "tall");
      const paint = () => { let l = rows(cur); if (find) l = [].concat(...CAT.map(rows)).filter(r => (r[0] + " " + r[1]).toLowerCase().includes(find)); sh.querySelectorAll("[data-t]").forEach(b => b.setAttribute("aria-selected", String(!find && b.dataset.t === cur[0]))); sh.querySelector(".cat").innerHTML = l.map((r, i) => `<button type="button" data-f="${esc(r[2])}"><i>${i + 1}</i><span><b>${esc(r[0])}</b><small>${esc(r[1])}</small></span></button>`).join("") || '<p class="none">No function matches.</p>'; };
      paint(); const on = sh.querySelector('[aria-selected="true"]'); if (on) on.scrollIntoView({ block: "nearest", inline: "center" }); sh.querySelector(".find").oninput = e => { find = e.target.value.trim().toLowerCase(); paint(); };
      sh.onclick = e => { const t = e.target.closest("[data-t]"), f = e.target.closest("[data-f]"); if (t) { find = ""; sh.querySelector(".find").value = ""; cur = CAT.find(c => c[0] === t.dataset.t); paint(); sh.querySelector(".cat").scrollTop = 0; } else if (f) { closeSheet(); act(f.dataset.f); } };
    }

    /* ---------- number pad for forms: typing goes to the last focused cell ---------- */
    const cell = (at, v, ph, aria2) => `<input class="cell" type="text" inputmode="none" autocomplete="off" spellcheck="false" ${at} value="${esc(v === undefined || v === null ? "" : v)}" placeholder="${ph || "0"}" aria-label="${esc(aria2 || "")}">`;
    const padHTML = fx => `<div class="pad"><div class="chips">${(fx ? ["x", "^", "(", ")", "√(", "sin(", "cos(", "tan(", "ln(", "log(", "e", "π"] : ["(", ")", "^", "√(", "π", "e", "ᴇ", "A", "B", "C", "x", "y"]).map(k => `<button type="button" data-p="${k}">${k === "ᴇ" ? "×10ˣ" : k.replace("(", k.length > 1 ? "" : "(")}</button>`).join("")}</div><div class="p5">${["7", "8", "9", "@b", "@c", "4", "5", "6", "×", "÷", "1", "2", "3", "+", "−", "0", ".", "@l", "@r", "@n"].map(k => `<button type="button" class="k ${/^[\d.]$/.test(k) ? "num" : /@[bc]/.test(k) ? "del" : /@[lr]/.test(k) ? "f" : "op"}" data-p="${k}" ${{ "@b": 'aria-label="Delete"', "@l": 'aria-label="Previous box"', "@r": 'aria-label="Next box"' }[k] || ""}>${{ "@b": I.bksp, "@c": "AC", "@l": "◀", "@r": "▶", "@n": "OK" }[k] || k}</button>`).join("")}</div></div>`;
    function bindPad(rootEl, go) {
      let cur = document.activeElement && document.activeElement.matches(".cell") ? document.activeElement : null; const cells = () => qa(".cell", rootEl).filter(c => c.offsetParent); const step = d => { const l = cells(), i = l.indexOf(cur) + d; if (l[i]) { cur = l[i]; l[i].focus(); l[i].select(); return true; } return false; };
      const submit = () => { const b = go || rootEl.querySelector("[data-go]"); if (b) (typeof b === "function" ? b() : b.click()); };
      rootEl.addEventListener("focusin", e => { if (e.target.matches(".cell")) cur = e.target; });
      rootEl.addEventListener("keydown", e => { if (e.target.matches(".cell") && e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (!step(1)) submit(); } });
      const pad = rootEl.querySelector(".pad"); if (!pad) return; pad.addEventListener("pointerdown", e => { if (e.target.closest("button")) e.preventDefault(); });
      pad.addEventListener("click", e => {
        const b = e.target.closest("[data-p]"); if (!b) return; haptic("tap"); const k = b.dataset.p; if (!cur || !cur.isConnected) cur = cells()[0]; if (!cur) return; if (k === "@n") { if (!step(1)) submit(); return; } if (k === "@l" || k === "@r") return step(k === "@r" ? 1 : -1);
        cur.focus({ preventScroll: true }); let a = cur.selectionStart, z = cur.selectionEnd; const v = cur.value; if (k === "@c") { cur.value = ""; a = 0; } else if (k === "@b") { if (a === z && a > 0) a--; cur.value = v.slice(0, a) + v.slice(z); } else { cur.value = v.slice(0, a) + k + v.slice(z); a += k.length; }
        cur.setSelectionRange(a, a); cur.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
    const evalCell = (raw, name) => { const s = num(raw); if (!s) throw new Error(name + " is empty."); let v; try { v = calc.evaluate(s); } catch (e) { throw new Error(name + ": " + e.message); } if (!BC.values.isScalar(v)) throw new Error(name + " must be a number."); return v; };
    const plain = v => (v === undefined ? "" : BC.toExpr(v).replace(/^\((-?[\d.e+-]+)\)$/, "$1").replace(/^\((.*)\)$/, "$1").replace(/-/g, "−"));
    const varL = n => (/^[xy]$/.test(n) ? `<i class="m-var">${n}</i>` : esc(n));

    function valuesSheet(names, pick, then) { // letters that need a value
      let target = pick ? (names.includes("x") ? "x" : names[0]) : null;
      const sh = sheet(pick ? "Solve for which letter?" : "Values", pick ? "Pick the unknown and fill in the others." : "Type a value for each letter.", `${pick ? `<div class="seg">${names.map(n => `<button type="button" data-u="${n}" aria-pressed="${n === target}">${varL(n)}</button>`).join("")}</div>` : ""}<div class="vals">${names.map(n => `<div class="vr" data-n="${n}"><b>${varL(n)} =</b>${cell(`data-v="${n}"`, plain(calc.vars[n]), "", "Value of " + n)}</div>`).join("")}</div><p class="bad"></p><button type="button" class="go" data-go>${pick ? "Solve" : "Calculate"}</button>${padHTML()}`);
      const sync = () => sh.querySelectorAll(".vr").forEach(r => { r.hidden = r.dataset.n === target; }); sync(); bindPad(sh); const f = Array.from(sh.querySelectorAll(".cell")).find(c => c.offsetParent); if (f) { f.focus(); f.select(); }
      sh.addEventListener("click", e => { const u = e.target.closest("[data-u]"); if (u) { target = u.dataset.u; sh.querySelectorAll("[data-u]").forEach(b => b.setAttribute("aria-pressed", String(b === u))); sync(); return; } if (!e.target.closest("[data-go]")) return;
        try { const out = {}; names.forEach(n => { if (n !== target) out[n] = evalCell(sh.querySelector(`[data-v="${n}"]`).value, n); }); Object.assign(calc.vars, out); } catch (x) { sh.querySelector(".bad").textContent = x.message; return; }
        closeSheet(); doEval(pick ? { solveFor: target, noask: true } : { noask: true }); });
      void then;
    }
    function exprVars() { let tx; try { tx = text().text; } catch (e) { if (e.empty) fail("Not finished", "Fill in the empty box.", { row: e.row, i: 0 }); else fail("Syntax ERROR", e.syntax || "", e); return null; } try { return { tx, v: [...BC.freeVars(BC.parse(tx))] }; } catch (e) { doEval({ noask: true }); return null; } }
    function calcSheet() {
      if (ed.empty) return toast("Type a formula with letters first, such as A×x²."); const r = exprVars(); if (!r) return; if (!r.v.length) return doEval(); if (/=/.test(r.tx)) return solveSheet();
      valuesSheet(r.v, false);
    }
    function solveSheet() {
      if (ed.empty) return toast("Type an equation first, such as x² = 5x − 6."); const r = exprVars(); if (!r) return; if (!r.v.length) return toast("There is no letter to solve for.");
      let target = r.v.includes("x") ? "x" : r.v[0];
      const sh = sheet("Solve", /=/.test(r.tx) ? "Finds the solutions closest to your guess first." : "Finds where the expression equals 0.", `${r.v.length > 1 ? `<div class="seg">${r.v.map(n => `<button type="button" data-u="${n}" aria-pressed="${n === target}">${varL(n)}</button>`).join("")}</div>` : ""}<div class="vals">${r.v.map(n => `<div class="vr" data-n="${n}"><b>${varL(n)} =</b>${cell(`data-v="${n}"`, plain(calc.vars[n]), "", "Value of " + n)}</div>`).join("")}<div class="vr"><b>Guess</b>${cell('data-guess="1"', "", "0", "Starting guess")}</div></div><p class="bad"></p><button type="button" class="go" data-go>Solve</button>${padHTML()}`);
      const sync = () => sh.querySelectorAll(".vr[data-n]").forEach(x => { x.hidden = x.dataset.n === target; }); sync(); bindPad(sh); const f = Array.from(sh.querySelectorAll(".cell")).find(c => c.offsetParent); if (f) { f.focus(); f.select(); }
      sh.addEventListener("click", e => { const u = e.target.closest("[data-u]"); if (u) { target = u.dataset.u; sh.querySelectorAll("[data-u]").forEach(b => b.setAttribute("aria-pressed", String(b === u))); sync(); return; } if (!e.target.closest("[data-go]")) return; let g = 0;
        try { const out = {}; r.v.forEach(n => { if (n !== target) out[n] = evalCell(sh.querySelector(`[data-v="${n}"]`).value, n); }); const gs = sh.querySelector("[data-guess]").value; if (gs.trim()) g = C.toNum(evalCell(gs, "Guess")); Object.assign(calc.vars, out); } catch (x) { sh.querySelector(".bad").textContent = x.message; return; }
        closeSheet(); doEval({ solveFor: target, guess: g, zero: true, noask: true, store: true }); });
    }
    function varSheet(sto) {
      if (sto && !ready()) return; const v = calc.ans;
      const sh = sheet(sto ? "Store" : "Recall", sto ? "Save the answer under a letter." : "Tap a letter to use it.", `<div class="vgrid">${VARS.map(n => `<button type="button" data-n="${n}"><b>${varL(n)}</b><small>${esc(calc.vars[n] !== undefined ? F(calc.vars[n]) : "empty")}</small></button>`).join("")}</div>${sto ? "" : `<button type="button" class="ghost" data-clr>Clear all letters</button>`}`);
      sh.onclick = e => { const b = e.target.closest("[data-n]"); if (e.target.closest("[data-clr]")) { const old = Object.assign({}, calc.vars); calc.clearVars(); closeSheet(); show(true); save(); return toast("Letters cleared.", "Undo", () => { Object.assign(calc.vars, old); show(true); save(); }); } if (!b) return; closeSheet(); if (sto) { calc.vars[b.dataset.n] = v; status(); save(); toast(b.dataset.n + " = " + F(v)); } else act("i:" + b.dataset.n); };
    }
    function fdefSheet() {
      const sh = sheet("Your functions", "Write them with x, then use f(2) or g(3) in any calculation.", `<div class="vals"><div class="vr"><b><i>f</i>(x) =</b>${cell('data-f="f"', calc.fns.f, "e.g. x^2+3x", "f of x")}</div><div class="vr"><b><i>g</i>(x) =</b>${cell('data-f="g"', calc.fns.g, "optional", "g of x")}</div></div><p class="bad"></p><button type="button" class="go" data-go>Save</button>${padHTML(true)}`); bindPad(sh); sh.querySelector(".cell").focus();
      sh.addEventListener("click", e => { if (!e.target.closest("[data-go]")) return; const o = {}; for (const c of sh.querySelectorAll("[data-f]")) { const s = c.value.trim(); if (s) try { BC.parse(s); } catch (x) { sh.querySelector(".bad").textContent = c.dataset.f + "(x): " + x.message; return; } o[c.dataset.f] = s; } calc.fns = o; closeSheet(); save(); toast("Saved. Use f( with ALPHA, opening bracket."); });
    }

    /* ================= matrices and vectors ================= */
    function storeSheet(isM) {
      if (isForm() || mode() === "base") setMode("comp"); const st = isM ? calc.mats : calc.vecs, P = isM ? "Mat" : "Vct";
      const sh = sheet(isM ? "Matrices" : "Vectors", "Create one, then tap its name to use it. × is the " + (isM ? "matrix" : "cross") + " product.", `<div class="mlist">${["A", "B", "C", "D", "E", "F"].map(n => { const v = st[n]; return `<div><button type="button" class="nm" data-use="${n}" ${v ? "" : "disabled"}>${P}${n}</button><small>${v ? (isM ? v.r + " × " + v.c : v.a.length + " values") : "empty"}</small><button type="button" class="ghost" data-ed="${n}">${v ? "Edit" : "Create"}</button></div>`; }).join("")}</div>`);
      sh.onclick = e => { const u = e.target.closest("[data-use]"), d = e.target.closest("[data-ed]"); if (u) { closeSheet(); act("i:" + P + u.dataset.use); } else if (d) editStore(d.dataset.ed, isM); };
    }
    function editStore(name, isM) {
      const st = isM ? calc.mats : calc.vecs, cur = st[name], P = (isM ? "Mat" : "Vct") + name; let r = isM ? (cur ? cur.r : 2) : 1, c = cur ? (isM ? cur.c : cur.a.length) : isM ? 2 : 3; const val = {};
      if (cur) (isM ? cur.a : [cur.a]).forEach((row, i) => row.forEach((v, j) => { val[i + "," + j] = plain(v); }));
      const sh = sheet(P, "", '<div class="mbody"></div><p class="bad"></p><button type="button" class="go" data-go>Save</button>' + padHTML()); bindPad(sh);
      const paint = () => { const stp = (k, l, v) => `<span class="ms">${l}<button type="button" data-z="${k}-" aria-label="Fewer ${l}">−</button><b>${v}</b><button type="button" data-z="${k}+" aria-label="More ${l}">+</button></span>`; sh.querySelector(".mbody").innerHTML = `<div class="msz">${isM ? stp("r", "Rows", r) : ""}${stp("c", isM ? "Columns" : "Size", c)}</div><div class="mgrid" style="grid-template-columns:repeat(${c},minmax(44px,1fr))">${Array.from({ length: r * c }, (_, k) => { const i = Math.floor(k / c), j = k % c; return cell(`data-c="${i},${j}"`, val[i + "," + j], "0", "Row " + (i + 1) + ", column " + (j + 1)); }).join("")}</div>`; const f = sh.querySelector(".cell"); f.focus(); f.select(); }; paint();
      sh.addEventListener("input", e => { if (e.target.dataset.c) val[e.target.dataset.c] = e.target.value; });
      sh.addEventListener("click", e => { const z = e.target.closest("[data-z]"); if (z) { const [k, d] = z.dataset.z, n = d === "+" ? 1 : -1; if (k === "r") r = Math.max(1, Math.min(6, r + n)); else c = Math.max(isM ? 1 : 2, Math.min(6, c + n)); return paint(); } if (!e.target.closest("[data-go]")) return;
        try { const rows = Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => { const v = evalCell(val[i + "," + j] || "0", "Row " + (i + 1) + ", column " + (j + 1)); if (!BC.values.isReal(v)) throw new Error("Values must be real numbers."); return v; })); st[name] = isM ? new BC.values.Mat(rows) : new BC.values.Vec(rows[0]); } catch (x) { sh.querySelector(".bad").textContent = x.message; return; } save(); storeSheet(isM); });
    }

    /* ================= unit conversion ================= */
    function convSheet() {
      let cat = "Volume", a = 1, b = 2; const toNumStr = () => { if (last && last.ok && BC.values.isReal(calc.ans) && !C.isZero(calc.ans)) return plain(calc.ans); return "1"; }; let v = toNumStr(), res = null;
      const sh = sheet("Convert", "", `<div class="tabs">${Object.keys(UNITS).map(k => `<button type="button" data-t="${k}">${k}</button>`).join("")}</div><div class="cv"><div>${cell('data-in="1"', v, "0", "Value")}<select data-u="a" aria-label="From unit"></select></div><button type="button" class="ghost" data-sw aria-label="Swap units">⇅</button><div><output></output><select data-u="b" aria-label="To unit"></select></div></div><button type="button" class="go" data-go>Use answer</button>${padHTML()}`); bindPad(sh); const sel = k => sh.querySelector(`[data-u="${k}"]`);
      const K = s => C.parseDecimal(String(s)), toBase = (x, u) => (cat === "Temperature" ? (u === "°C" ? C.radd(x, K("273.15")) : u === "°F" ? C.rmul(C.radd(x, K("459.67")), C.mkQ(5n, 9n)) : x) : u === "rad" ? C.rmul(x, 180 / Math.PI) : C.rmul(x, K(UNITS[cat].find(t => t[0] === u)[1]))), fromBase = (x, u) => (cat === "Temperature" ? (u === "°C" ? C.rsub(x, K("273.15")) : u === "°F" ? C.rsub(C.rmul(x, C.mkQ(9n, 5n)), K("459.67")) : x) : u === "rad" ? C.rmul(x, Math.PI / 180) : C.rdiv(x, K(UNITS[cat].find(t => t[0] === u)[1])));
      const calcIt = () => { const o = sh.querySelector("output"); try { const x = evalCell(v || "0", "Value"); if (!BC.values.isReal(x)) throw new Error("Enter a real number."); res = C.snap(fromBase(toBase(x, UNITS[cat][a][0]), UNITS[cat][b][0])); o.textContent = calc.format(res, { mode: "auto", out: "dec" }).primary; o.className = ""; } catch (e) { res = null; o.textContent = "—"; o.className = "no"; } };
      const paint = () => { sh.querySelectorAll("[data-t]").forEach(t => t.setAttribute("aria-selected", String(t.dataset.t === cat))); ["a", "b"].forEach(k => { sel(k).innerHTML = UNITS[cat].map((u, i) => `<option value="${i}" ${i === (k === "a" ? a : b) ? "selected" : ""}>${u[0]}</option>`).join(""); }); calcIt(); }; paint(); { const f = sh.querySelector(".cell"); f.focus(); f.select(); }
      sh.addEventListener("input", e => { if (e.target.dataset.in) { v = e.target.value; calcIt(); } }); sh.addEventListener("change", e => { if (e.target.dataset.u) { if (e.target.dataset.u === "a") a = +e.target.value; else b = +e.target.value; calcIt(); } });
      sh.addEventListener("click", e => { const t = e.target.closest("[data-t]"); if (t) { cat = t.dataset.t; a = 0; b = 1; paint(); } else if (e.target.closest("[data-sw]")) { [a, b] = [b, a]; paint(); } else if (e.target.closest("[data-go]") && res !== null) { closeSheet(); if (isForm() || mode() === "base") setMode("comp"); begin(false); ed.add(valueNodes(res)); show(); saveSoon(); } });
    }

    /* ================= EQUATION ================= */
    const UN = ["x", "y", "z", "t", "u", "v"], stepper = (l, at, v) => `<div class="stp"><span>${l}</span><button type="button" ${at}="-1" aria-label="Fewer">−</button><b>${v}</b><button type="button" ${at}="1" aria-label="More">+</button></div>`;
    function eqnHTML() {
      const E = S.eqn, c = (k, a) => cell(`data-eq="${k}"`, E.vals[k], "0", a); let f;
      if (E.kind === "simul") f = stepper("Unknowns", "data-en", E.n) + `<div class="sys n${E.n}" style="grid-template-columns:repeat(${E.n},minmax(0,1fr)) auto minmax(0,1fr)">${UN.slice(0, E.n).map(u => `<em>${u}</em>`).join("")}<em></em><em>=</em>${Array.from({ length: E.n }, (_, i) => Array.from({ length: E.n }, (_, j) => c("s" + i + "_" + j, "Equation " + (i + 1) + ", number before " + UN[j])).join("") + "<b>=</b>" + c("s" + i + "_c", "Equation " + (i + 1) + ", right side")).join("")}</div>`;
      else { const n = E.deg; f = stepper("Highest power", "data-ed", n) + (E.kind === "ineq" ? `<div class="seg">${[["<", "<"], [">", ">"], ["<=", "≤"], [">=", "≥"]].map(([k, l]) => `<button type="button" data-eo="${k}" aria-pressed="${E.op === k}">${l}&thinsp;0</button>`).join("")}</div>` : "") + `<div class="poly">${Array.from({ length: n + 1 }, (_, i) => { const p = n - i; return `<div>${c("p" + p, "Number before x to the power " + p)}<span>${p ? `<i class="m-var">x</i>${p > 1 ? `<sup>${p}</sup>` : ""} +` : E.kind === "ineq" ? { "<": "<", ">": ">", "<=": "≤", ">=": "≥" }[E.op] + " 0" : "= 0"}</span></div>`; }).join("")}</div>`; }
      return `<div class="seg">${[["simul", "System"], ["poly", "Polynomial"], ["ineq", "Inequality"]].map(([k, l]) => `<button type="button" data-ek="${k}" aria-pressed="${E.kind === k}">${l}</button>`).join("")}</div>${f}<button type="button" class="go" data-go>Solve</button><div class="out"></div>`;
    }
    function bindEqn() {
      const E = S.eqn, out = q(".out"), re = () => { render(); save(); }, val = k => num(E.vals[k] || "") || "0", row = (l, v) => { const d = calc.format(v); return `<div><em>${l} =</em>${M(d.primary, 20)}${d.secondary ? `<small>${/\//.test(d.secondary) ? "= " : "≈ "}${esc(d.secondary)}</small>` : ""}</div>`; };
      q(".form").onclick = e => {
        const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
        if (d.ek) { E.kind = d.ek; return re(); } if (d.en) { E.n = Math.max(2, Math.min(6, E.n + +d.en)); return re(); } if (d.ed) { E.deg = Math.max(2, Math.min(6, E.deg + +d.ed)); return re(); } if (d.eo) { E.op = d.eo; return re(); }
        if (d.go === undefined) return;
        try {
          if (E.kind === "simul") { const L = calc.solveSimul(Array.from({ length: E.n }, (_, i) => UN.slice(0, E.n).map((_, j) => val("s" + i + "_" + j)).concat(val("s" + i + "_c")))); out.innerHTML = `<div class="ans">${L.a.map((v, i) => row(`<i class="m-var">${UN[i]}</i>`, v)).join("")}</div>`; }
          else { const co = Array.from({ length: E.deg + 1 }, (_, i) => val("p" + (E.deg - i)));
            if (E.kind === "ineq") { const r = calc.solveIneq(co, E.op); out.innerHTML = `<div class="ans"><div class="iq">${esc(r.text)}</div></div>`; }
            else { calc.complex = true; let r; try { r = calc.solvePoly(co); } finally { calc.complex = false; } const L = r.roots.a; out.innerHTML = `<div class="ans">${L.map((v, i) => row(`<i class="m-var">x</i>${L.length > 1 ? sub(i + 1) : ""}`, v)).join("")}${r.vertex ? `<div class="ex2"><em>Vertex</em><span>(${esc(F(r.vertex.x))}, ${esc(F(r.vertex.y))})</span></div><div class="ex2"><em>Discriminant</em><span>${esc(F(r.discriminant))}</span></div>` : ""}</div>`; } }
          drawMath(out);
        } catch (x) { out.innerHTML = `<div class="ans bad"><b>${esc(x.label || "Check the numbers")}</b> ${esc(x.message)}</div>`; } out.scrollIntoView({ block: "nearest", behavior: "smooth" });
      };
      q(".form").oninput = e => { if (e.target.dataset.eq) { E.vals[e.target.dataset.eq] = e.target.value; saveSoon(); } };
    }

    /* ================= STATISTICS ================= */
    const blank = () => ["", "", ""];
    function statHTML() {
      const st = S.stat; while (st.rows.length < 6) st.rows.push(blank()); const cols = [["x", 0]].concat(st.two ? [["y", 1]] : [], st.freq ? [["Freq", 2]] : []);
      return `<div class="seg"><button type="button" data-two="0" aria-pressed="${!st.two}">1 variable</button><button type="button" data-two="1" aria-pressed="${st.two}">x and y</button><button type="button" data-fq aria-pressed="${st.freq}">Frequency</button></div>${st.two ? `<div class="tabs">${REGS.map(([k, l]) => `<button type="button" data-rg="${k}" aria-selected="${st.reg === k}">${esc(l)}</button>`).join("")}</div>` : ""}
        <div class="stt" style="grid-template-columns:28px repeat(${cols.length},1fr)"><em></em>${cols.map(c => `<em>${c[0]}</em>`).join("")}${st.rows.map((r, i) => `<b>${i + 1}</b>` + cols.map(([l, k]) => cell(`data-sr="${i}" data-sc="${k}"`, r[k], k === 2 ? "1" : " ", l + " " + (i + 1))).join("")).join("")}</div>
        <div class="rowb"><button type="button" class="ghost" data-add>Add row</button><button type="button" class="ghost" data-pst>Paste list</button><button type="button" class="ghost" data-clr>Clear</button></div><button type="button" class="go" data-go>Calculate</button><div class="out"></div>`;
    }
    function bindStat() {
      const st = S.stat, out = q(".out"), re = () => { render(); save(); };
      q(".form").oninput = e => { const d = e.target.dataset; if (d.sr) { st.rows[+d.sr][+d.sc] = e.target.value; saveSoon(); } };
      const fill = t => { const rows = st.two ? t.split(/\r?\n/).map(l => l.trim().split(/[\s,;]+/).filter(Boolean)).filter(l => l.length).map(p => [p[0], p[1] || "", p[2] || ""]) : t.split(/[\s,;]+/).filter(Boolean).map(v => [v, "", ""]); if (!rows.length) return toast("No numbers found."); st.rows = rows.slice(0, 500); re(); };
      q(".form").addEventListener("paste", e => { const t = (e.clipboardData || { getData: () => "" }).getData("text"); if (/[\s,;]/.test(t.trim())) { e.preventDefault(); fill(t); } });
      q(".form").onclick = e => {
        const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
        if (d.two !== undefined) { st.two = d.two === "1"; return re(); } if (d.fq !== undefined) { st.freq = !st.freq; return re(); } if (d.rg) { st.reg = d.rg; const g = q(".form").scrollTop; re(); q(".form").scrollTop = g; return; }
        if (d.add !== undefined) { st.rows.push(blank()); re(); const l = qa("[data-sr]"); return l[l.length - (st.two ? 2 : 1)].focus(); } if (d.clr !== undefined) { const old = st.rows; st.rows = []; calc.stat = null; re(); return toast("Data cleared.", "Undo", () => { st.rows = old; if (mode() === "stat") re(); }); }
        if (d.pst !== undefined) { const sh = sheet("Paste a list", st.two ? "One x and y pair per line." : "Numbers separated by spaces, commas or lines.", '<textarea rows="7" aria-label="Values"></textarea><button type="button" class="go" data-go>Use these values</button>'); sh.querySelector("textarea").focus(); sh.onclick = x => { if (x.target.closest("[data-go]")) { const t = sh.querySelector("textarea").value; closeSheet(); fill(t); } }; return; }
        if (d.go === undefined) return; const xs = [], ys = [], fs = [];
        try { st.rows.forEach((r, i) => { const has = [r[0], st.two && r[1]].some(v => v && String(v).trim()); if (!has) return; if (!String(r[0]).trim()) throw new Error("Row " + (i + 1) + " needs an x value."); if (st.two && !String(r[1]).trim()) throw new Error("Row " + (i + 1) + " needs a y value."); xs.push(num(r[0])); if (st.two) ys.push(num(r[1])); if (st.freq) fs.push(num(r[2]) || "1"); }); if (!xs.length) throw new Error("Type at least one value."); calc.setStat(xs, st.two ? ys : null, st.freq ? fs : null, st.reg); save(); paint(); }
        catch (x) { out.innerHTML = `<div class="ans bad">${esc(x.message)}</div>`; } out.scrollIntoView({ block: "start", behavior: "smooth" });
      };
      const paint = () => {
        const v = calc.stat.vars, two = calc.stat.two, rg = calc.stat.reg, g = l => l.filter(([, k]) => v[k] !== undefined).map(([l2, k]) => `<div><em>${l2}</em>${M(calc.format(v[k], { mode: S.fmt.mode, digits: S.fmt.digits, out: "dec" }).primary, 17)}</div>`).join("");
        out.innerHTML = `<div class="ans sg">${rg ? g([["a", "regA"], ["b", "regB"], ["c", "regC"], ["r", "regR"], ["R²", "regR2"]]) : ""}${g([["Mean of x", "xbar"], ["Sample SD, sx", "sx"], ["Population SD, σx", "sigx"], ["n", "statn"], ["Σx", "sumx"], ["Σx²", "sumx2"], ["Min", "minx"], ["Q₁", "q1"], ["Median", "med"], ["Q₃", "q3"], ["Max", "maxx"]])}${two ? g([["Mean of y", "ybar"], ["Sample SD, sy", "sy"], ["Population SD, σy", "sigy"], ["Σy", "sumy"], ["Σy²", "sumy2"], ["Σxy", "sumxy"]]) : ""}</div>${rg ? `<div class="ans prd"><p>Predict with y = ${esc(REGS.find(r => r[0] === calc.stat.type)[1])}</p><div>${cell('data-px="y"', "", "x", "x value")}<span>gives y =</span><output></output></div><div>${cell('data-px="x"', "", "y", "y value")}<span>gives x =</span><output></output></div></div>` : ""}`; drawMath(out);
        qa("[data-px]", out).forEach(c => { c.oninput = ev => { ev.stopPropagation(); const o = c.parentNode.querySelector("output"), t = num(c.value); try { o.textContent = t ? calc.format(calc.statPredict(c.dataset.px, t), { out: "dec" }).primary : ""; } catch (x) { o.textContent = x.message; } }; });
      };
      if (calc.stat && !!calc.stat.two === st.two && (!st.two || calc.stat.type === st.reg)) paint(); else calc.stat = null;
    }

    /* ================= TABLE ================= */
    function tableHTML() {
      const t = S.table; return `<div class="vals">${[["f", t.f, "e.g. x^2−3x"], ["g", t.g, "optional"]].map(([k, v, p]) => `<div class="vr"><b><i>${k}</i>(<i class="m-var">x</i>) =</b>${cell(`data-tb="${k}"`, v, p, k + " of x")}</div><div class="pv" data-pv="${k}"></div>`).join("")}</div><div class="tri">${[["a", "Start"], ["b", "End"], ["s", "Step"]].map(([k, l]) => `<label>${l}${cell(`data-tb="${k}"`, t[k], "0", l)}</label>`).join("")}</div><button type="button" class="go" data-go>Make table</button><div class="out"></div>`;
    }
    function bindTable() {
      const t = S.table, out = q(".out"), pv = () => ["f", "g"].forEach(k => { const e = q(`[data-pv="${k}"]`); e.textContent = ""; if (!t[k].trim()) return; try { BC.parse(t[k]); BM.draw(e, BM.mkRow(BM.fromText(t[k], BC)), [19, 16], null, e.clientWidth); } catch (x) { e.textContent = ""; } }); pv();
      q(".form").oninput = e => { const k = e.target.dataset.tb; if (k) { t[k] = e.target.value; pv(); saveSoon(); } };
      q(".form").onclick = e => { if (!e.target.closest("[data-go]")) return;
        try { if (!t.f.trim()) throw new Error("Type f(x) first."); const rows = calc.table(num(t.f), num(t.g) || null, num(t.a) || "0", num(t.b) || "0", num(t.s) || "1", 200), g = !!t.g.trim(); calc.fns = { f: t.f.trim(), g: t.g.trim() }; save(); const f = v => (v === null ? "" : v.err ? `<span class="na">${esc(v.err)}</span>` : M(F(v), 17));
          out.innerHTML = `<div class="tbl"><table><tr><th><i class="m-var">x</i></th><th><i>f</i>(x)</th>${g ? "<th><i>g</i>(x)</th>" : ""}</tr>${rows.map(r => `<tr><td>${f(r.x)}</td><td>${f(r.f)}</td>${g ? `<td>${f(r.g)}</td>` : ""}</tr>`).join("")}</table></div>`; drawMath(out); } catch (x) { out.innerHTML = `<div class="ans bad">${x.label ? `<b>${esc(x.label)}</b> ` : ""}${esc(x.message)}</div>`; } out.scrollIntoView({ block: "start", behavior: "smooth" }); };
    }

    /* ================= events ================= */
    host.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b || b.disabled) { const s = e.target.closest(".rs.final,.rs.live"); if (s && last && last.ok) copy(); return; }
      if (b.dataset.base) { const v = last && last.ok && BC.values.isReal(last.value) ? last.value : null; S.base = +b.dataset.base; fresh = false; ed.clear(); applyMode(); if (v) { const t = BC.base.format(v, S.base).replace(/ /g, ""); ed.add([...t].map(c => BM.leaf(c))); } render(); save(); return; }
      const d = b.dataset; if (!d.a) return; let a = d.a; haptic("tap"); if (shift && a !== "@shift" && a !== "@alpha") { const s = shift === "s" ? d.s : d.l, inKey = b.closest(".kc"); if (inKey) { if (!s) { shift = null; paintShift(); status(); return; } a = s; } shift = null; paintShift(); status(); }
      act(a);
    });
    let holdT = 0; const stopHold = () => { clearTimeout(holdT); holdT = 0; };
    host.addEventListener("pointerdown", e => {
      const d = e.target.closest("[data-dir]"); if (d) { e.preventDefault(); stopHold(); const go = () => { move(d.dataset.dir); holdT = setTimeout(go, 85); }; move(d.dataset.dir); holdT = setTimeout(go, 420); return; }
      const ex = e.target.closest(".ex"); if (ex) { if (fresh) fresh = false; if (!ed.hit(e.target, e.clientX, e.clientY)) { const r = ex.querySelector(".m-row"); if (r && r._row) { ed.row = r._row; ed.i = BM.Editor.index(r, e.clientX); } } const sx = ex.scrollLeft; show(); ex.scrollLeft = sx; }
    });
    ["pointerup", "pointercancel", "pointerleave", "blur"].forEach(t => (t === "blur" ? root : document).addEventListener(t, stopHold));
    host.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-dir]")) { e.preventDefault(); e.stopPropagation(); move(e.target.dataset.dir); } });
    const FOLD = Object.assign(Object.create(null), { pi: "π", Ans: "Ans", ans: "Ans", nCr: "nCr", nPr: "nPr", mod: "mod", inf: "∞" });
    const typedWord = () => { let w = ""; for (let i = ed.i; i > 0; i--) { const n = ed.row.n[i - 1]; if (n.t || !/^[A-Za-z]$/.test(n.s)) break; w = n.s + w; } return w; };
    document.addEventListener("keydown", e => {
      if (!host.isConnected || isForm() || modalOpen() || e.altKey) return; const t = e.target; if (t && t.matches && t.matches("input,textarea,select")) return; const k = e.key;
      if (e.ctrlKey || e.metaKey) { if (k === "c" && !String(getSelection())) copy(); return; }
      const map = { "*": "i:×", "/": "i:÷", "-": "i:−", Backspace: "@back", Delete: "@clear", Escape: "@clear", "=": S.sci ? "i:=" : "@eval", ",": S.sci ? "i:," : "i:." };
      if (k === "Enter") { if (t && t.closest && t.closest("button") && t.matches(":focus-visible") && !t.closest(".k")) return; e.preventDefault(); return doEval(); }
      if (/^Arrow/.test(k)) { e.preventDefault(); return move(k.slice(5).toLowerCase()); } if (k === "Home" || k === "End") { fresh = false; ed[k.toLowerCase()](); return show(); }
      let a = map[k]; if (!a && /^[0-9.+%]$/.test(k)) a = "i:" + k; if (!a && S.sci && mode() === "base" && /^[a-f]$/i.test(k) && parseInt(k, 16) < S.base) a = "i:" + k.toUpperCase();
      if (!a && S.sci && mode() !== "base") {
        if (k === "^") a = "t:pow"; else if (k === "(") { const w = typedWord().toLowerCase(); let nm = null; for (let i = 0; i < w.length && !nm; i++) { const s = w.slice(i); if (BC.reserved.FUNCS.includes(s) && !(s.length === 1 && w.length > 1)) nm = s; } if (nm) { for (let i = 0; i < nm.length; i++) ed.back(); if (/^(sqrt|cbrt|abs)$/.test(nm)) return e.preventDefault(), act("t:" + nm); a = "i:" + nm + "("; } else a = "i:("; }
        else if (/^[)!:°<>]$/.test(k)) a = "i:" + k; else if (/^[A-Za-z]$/.test(k)) { e.preventDefault(); act("i:" + k); const w = typedWord(); for (const n of Object.keys(FOLD)) if (w.endsWith(n)) { for (let i = 0; i < n.length; i++) ed.back(); ed.type(FOLD[n]); show(); break; } return; }
      } else if (!a && !S.sci && /^[()]$/.test(k)) a = "i:" + k;
      if (a) { e.preventDefault(); act(a); }
    });
    document.addEventListener("paste", e => { if (!host.isConnected || isForm() || modalOpen() || (e.target.matches && e.target.matches("input,textarea"))) return; const t = (e.clipboardData || { getData: () => "" }).getData("text"); if (t) { e.preventDefault(); paste(t); } });
    root.addEventListener("resize", () => { if (host.isConnected && !isForm()) { show(true); } });
    root.addEventListener("pagehide", save);
    render(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!isForm()) show(true); });
    return { calc, state: S, editor: ed, guide, act, refresh: render, dock(el) { dock = el; if (el.clientWidth) histSheet(el); } };
  }
  root.BenchCalcUI = { mount, MODES, CAT, ICON: I };
})(typeof window !== "undefined" ? window : globalThis);

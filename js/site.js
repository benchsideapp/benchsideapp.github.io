(() => {
"use strict";
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const APP = "https://benchsideapp.github.io/app/";
const el = (t, a = {}, h = "") => { const e = document.createElement(t); for (const k in a) k === "class" ? e.className = a[k] : e.setAttribute(k, a[k]); e.innerHTML = h; return e; };
$$("[data-icon]").forEach(e => { e.innerHTML = BSIcons.svg(e.dataset.icon, 26); });
const nav = $(".nav"); const onS = () => nav.classList.toggle("on", scrollY > 8); addEventListener("scroll", onS, { passive: true }); onS();
const menu = $(".menu"); menu.addEventListener("click", e => { if (e.target.closest("a")) menu.open = false; }); document.addEventListener("click", e => { if (!menu.contains(e.target)) menu.open = false; });

/* ---- the newest version: download/latest.json sits beside the file; if it cannot be read, the buttons keep the file named in index.html ---- */
(async () => {
  try {
    const q = await fetch("download/latest.json", { cache: "no-cache" }); if (!q.ok) return; const r = await q.json(); if (!/^[\w.-]+\.apk$/.test(r.file || "")) return;
    const mb = Math.max(1, Math.round(r.size / 1e6)), v = `Version ${r.version}, ${mb} MB`;
    $$("[data-apk]").forEach(b => { b.href = "download/" + r.file; }); $$("[data-ver]").forEach(b => { b.textContent = v; });
    $("[data-verlong]").textContent = `${v}, released ${new Date(r.published).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`; if (r.notes) $("[data-new]").textContent = r.notes;
  } catch (e) { /* the buttons already point at a file */ }
})();
// an APK is no use on an iPhone, so the browser version leads there
if (/iPhone|iPad|iPod/.test(navigator.userAgent)) { const c = $(".cta"), [d, w] = c.children; c.prepend(w); w.classList.remove("plain"); d.classList.add("plain"); w.textContent = "Open on this device"; }

/* ---- hero pool: a row of springs for the surface, and things that float on it ---- */
(() => {
  const pool = $("#pool"), box = $("#floats"), phone = $("#heroPhone .screen"), text = $("#poolText"), front = $(".front path"), back = $(".back path");
  const N = 72, y = new Float32Array(N), v = new Float32Array(N);
  const F = [["plates", "plate", 7, "Plate maps", "Colour, volume and notes for every well."], ["gel", "gel", 6, "Gel / Blot", "Label a gel photo and read band sizes."], ["proto", "run", 2, "Protocols", "One step at a time, a timer per sample."], ["culture", "culture", 11, "Cell culture", "Passages, seeding and when to split."],
    ["timer", "timer", 3, "Timers", "Several at once, and they ring when locked."], ["mix", "mix", 5, "Master mix", "Scales with your reactions, with extra for loss."], ["qpcr", "qpcr", 4, "qPCR", "Fold changes from your Ct values."]];
  let W = 0, H = 0, xs = [], t = 0, raf = 0, seen = false, still = false, first = true, last = 0;
  const items = F.map(([art, shot, hue, name, line], i) => {
    const b = el("button", { type: "button", class: "float", "aria-pressed": "false", "aria-label": name + ". Show it on the phone", style: `--c:var(--g${hue})` }, `<span>${BSIcons.svg(art, 0, 1.6)}</span>`);
    box.append(b); const o = { b, shot, hue, name, line, y: -250 - i * 60, v: 0, a: 0, wet: false, ph: i * 1.7 };
    b.onclick = () => pick(o); return o;
  });
  const place = () => {
    const r = pool.getBoundingClientRect(); W = r.width; H = r.height; const p = $("#heroPhone").getBoundingClientRect(), s = items[0].b.offsetWidth, narrow = W <= 680;
    if (narrow) { items.forEach((o, i) => { o.b.hidden = i >= 5; }); xs = items.map((o, i) => (i + .5) * W / 5); }
    else { const L = Math.max(20, (W - 1220) / 2) + s * .42, R = p.left - s * .62, right = W - p.right > s * .95; const m = Math.min(right ? 6 : 7, Math.floor((R - L) / (s * .94)) + 1); items.forEach((o, i) => { o.b.hidden = i >= m && !(right && i === 6); }); xs = items.map((o, i) => i < m ? L + i * (R - L) / (m - 1) : p.right + (W - p.right) / 2); }
    $$(".w", pool).forEach(e => e.setAttribute("viewBox", `0 -60 ${W} ${H + 60}`));
  };
  const surf = x => { const f = Math.max(0, Math.min(N - 1.001, x / W * (N - 1))), i = f | 0; return y[i] + (y[i + 1] - y[i]) * (f - i) + idle(x, 0); };
  const idle = (x, k) => Math.sin(x * .0072 + t * (k ? -.7 : .9) + k * 2) * (k ? 9 : 6) + Math.sin(x * .0031 - t * .55 + k) * (k ? 8 : 7);
  const kick = (x, f, w = 2) => { const c = x / W * (N - 1); for (let i = 0; i < N; i++) { const d = (i - c) / w; if (Math.abs(d) < 3) v[i] += f * Math.exp(-d * d); } };
  const path = k => { let s = `M0 ${H + 2}`; for (let i = 0; i < N; i++) { const x = i * W / (N - 1); s += `L${x.toFixed(1)} ${((k ? y[i] * .35 - 16 : y[i]) + idle(x, k)).toFixed(1)}`; } return s + `L${W} ${H + 2}Z`; };
  const drops = (x, n) => { if (calm.matches) return; for (let i = 0; i < n; i++) { const d = el("i", { class: "drop" }), dx = (Math.random() - .5) * 170, up = 50 + Math.random() * 90, z = .5 + Math.random() * .9; pool.append(d); const y0 = surf(x);
    d.animate([{ transform: `translate(${x}px,${y0}px) scale(${z})`, easing: "cubic-bezier(.2,.6,.4,1)" }, { transform: `translate(${x + dx * .55}px,${y0 - up}px) scale(${z})`, easing: "cubic-bezier(.6,0,.9,.5)" }, { transform: `translate(${x + dx}px,${y0 + 26}px) scale(${z * .6})` }], { duration: 620 + up * 3 }).onfinish = () => d.remove(); } };
  const draw = () => { front.setAttribute("d", path(0)); back.setAttribute("d", path(1)); const s = items[0].b.offsetWidth; items.forEach((o, i) => { if (!o.b.hidden) o.b.style.transform = `translate(${(xs[i] - s / 2).toFixed(1)}px,${(o.y - s * .66).toFixed(1)}px) rotate(${o.a.toFixed(2)}deg)`; if (!o.b.hidden) o.b.style.opacity = o.wet ? 1 : Math.max(0, Math.min(1, (o.y + 200) / 90)).toFixed(2); }); };
  const step = dt => {
    t += dt;
    for (let q = 0; q < 2; q++) { for (let i = 0; i < N; i++) { const l = y[i ? i - 1 : 0], r = y[i < N - 1 ? i + 1 : N - 1]; v[i] += (l + r - 2 * y[i]) * .16 - y[i] * .012; v[i] *= .972; } for (let i = 0; i < N; i++) y[i] = Math.max(-54, Math.min(70, y[i] + v[i])); }
    items.forEach((o, i) => { if (o.b.hidden) return; const s = surf(xs[i]), below = o.y - s;
      if (!o.wet && below > 0) { o.wet = true; kick(xs[i], 9); drops(xs[i], 6); }
      if (o.wet) { o.v += -below * 46 * dt; o.v *= Math.pow(.06, dt); } else o.v += 1500 * dt;
      o.y += o.v * dt; const g = Math.atan2(surf(xs[i] + 40) - surf(xs[i] - 40), 80) * 57.3 + Math.sin(t * .8 + o.ph) * 2.4; o.a += (g - o.a) * Math.min(1, dt * 5); });
  };
  const loop = n => { raf = 0; const dt = Math.min(.033, (n - last) / 1000 || .016); last = n; step(dt); draw(); run(); };
  const run = () => { if (!raf && seen && !still && !calm.matches && !document.hidden) raf = requestAnimationFrame(loop); };
  const rest = () => { items.forEach((o, i) => { o.wet = true; o.y = surf(xs[i]); o.v = 0; o.a = Math.atan2(surf(xs[i] + 40) - surf(xs[i] - 40), 80) * 57.3; }); draw(); };
  const pick = o => {
    const i = items.indexOf(o), on = o.b.getAttribute("aria-pressed") === "true";
    items.forEach(q => q.b.setAttribute("aria-pressed", String(q === o && !on)));
    let im = $(`[data-s="${on ? "home" : o.shot}"]`, phone);
    if (!im) { im = el("img", { "data-s": o.shot, src: `img/${o.shot}.webp`, alt: `BenchSide: ${o.name}`, width: 560, height: 1212 }); phone.append(im); im.offsetWidth; }
    const show = () => { $$("img", phone).forEach(e => e.classList.toggle("on", e === im)); }; im.complete ? show() : im.onload = show;
    pool.style.setProperty("--liq", on ? "var(--glow)" : `var(--g${o.hue})`); pool.style.setProperty("--lm", on ? "100%" : "56%");
    text.innerHTML = on ? "<b>Home</b><span>Tap anything floating to see it on the phone.</span>" : `<b>${o.name}</b><span>${o.line}</span>`;
    if (!calm.matches && !still) { o.v += 330; kick(xs[i], 11, 2.4); drops(xs[i], 9); }
  };
  let px = null; $(".hero").addEventListener("pointermove", e => { if (e.pointerType !== "mouse") return; const r = pool.getBoundingClientRect(), yy = e.clientY - r.top; if (px != null && yy > -20 && yy < 110) kick(e.clientX, Math.min(2.2, Math.abs(e.clientX - px) * .05), 1.8); px = e.clientX; });
  $("#still").onclick = e => { still = !still; const b = e.currentTarget; b.setAttribute("aria-pressed", String(still)); b.setAttribute("aria-label", still ? "Move the liquid again" : "Pause the moving liquid"); b.firstElementChild.innerHTML = still ? '<path d="M8 5.500v13L18.500 12z"/>' : '<path d="M9 6v12M15 6v12"/>'; run(); };
  new IntersectionObserver(e => { seen = e[0].isIntersecting; last = performance.now(); run(); }).observe(pool);
  document.addEventListener("visibilitychange", run); calm.addEventListener("change", () => { rest(); run(); });
  new ResizeObserver(() => { place(); if (calm.matches || still || !first) { items.forEach((o, i) => { if (o.wet) o.y = surf(xs[i]); }); } first = false; if (calm.matches) rest(); else draw(); run(); }).observe(pool);
  addEventListener("load", () => F.forEach(f => { new Image().src = `img/${f[1]}.webp`; }));
  // someone who arrives further down the page must not come back to an empty pool
  place(); if (calm.matches || scrollY > 300) rest();
})();

/* ---- plate map ---- */
(() => {
  const G = [["Control", "#A9D6F2"], ["Drug, 1 µM", "#F6D57A"], ["Drug, 10 µM", "#F19C86"], ["Blank", "#CDBCE8"], ["Eraser", ""]];
  let cur = 1, at = 0; const w = new Array(96).fill(-1), P = $("#plate"), gs = $("#plGroups");
  G.forEach(([n, c], i) => { const b = el("button", { type: "button", role: "radio", "aria-checked": String(i === cur) }, `<i style="background:${c || "transparent"}"></i>${n}`); b.onclick = () => { cur = i; $$("button", gs).forEach((q, k) => q.setAttribute("aria-checked", String(k === i))); }; gs.append(b); });
  P.append(el("span")); for (let c = 1; c <= 12; c++) P.append(el("span", {}, c));
  const cells = []; for (let r = 0; r < 8; r++) { P.append(el("span", {}, "ABCDEFGH"[r])); for (let c = 0; c < 12; c++) { const i = el("i"); i.dataset.k = r * 12 + c; cells.push(i); P.append(i); } }
  const out = () => { const n = w.filter(x => x >= 0).length, by = G.map((g, i) => w.filter(x => x === i).length); $("#plOut").textContent = n ? `${n} wells, ${(n * .1).toFixed(1)} mL at 100 µL each` : "Empty plate"; P.setAttribute("aria-description", G.slice(0, 4).map((g, i) => `${g[0]}: ${by[i]}`).join(", ")); };
  const set = (k, g, hit) => { const q = g === 4 ? -1 : g; if (w[k] === q) return; w[k] = q; cells[k].style.background = q < 0 ? "" : G[q][1]; if (hit) { cells[k].classList.add("hit"); setTimeout(() => cells[k].classList.remove("hit"), 130); } out(); };
  for (let k = 0; k < 96; k++) { const r = k / 12 | 0, c = k % 12; if (r > 0 && r < 7) { if (c < 2) set(k, 0); else if (c < 5) set(k, 1); else if (c === 11) set(k, 3); } }
  let down = false; const hit = e => { const q = document.elementFromPoint(e.clientX, e.clientY); if (q && q.dataset && q.dataset.k && P.contains(q)) { at = +q.dataset.k; set(at, cur, true); } };
  P.addEventListener("pointerdown", e => { down = true; if (e.pointerType === "mouse") e.preventDefault(); hit(e); }); addEventListener("pointermove", e => { if (down) hit(e); }); addEventListener("pointerup", () => { down = false; }); addEventListener("pointercancel", () => { down = false; });
  const mark = () => cells.forEach((c, i) => c.classList.toggle("cur", i === at)); mark();
  P.addEventListener("keydown", e => { const m = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 12, ArrowUp: -12 }[e.key]; if (m) { e.preventDefault(); if (at + m >= 0 && at + m < 96) at += m; mark(); } else if (e.key === " " || e.key === "Enter") { e.preventDefault(); set(at, cur, true); } });
  $("#plClear").onclick = () => { for (let k = 0; k < 96; k++) set(k, 4); }; out();
})();

const nice = (x, d = 3) => { const s = Number(x.toPrecision(d)); return s >= 1000 ? s.toLocaleString("en-US") : String(s); };
const vol = ul => ul >= 1000 ? nice(ul / 1000, 4) + " mL" : ul < .1 ? nice(ul * 1000) + " nL" : nice(ul) + " µL";
const conc = um => um >= 1000 ? nice(um / 1000) + " mM" : nice(um) + " µM";

/* ---- dilution ---- */
(() => {
  const S = [1e3, 5e3, 1e4, 5e4, 1e5], V = [100, 200, 500, 1000, 2000, 5000, 1e4, 25e3, 5e4], svg = $("#tubes");
  const tube = (x, id) => `<clipPath id="tb${id}"><path d="M${x} 22h44v66l-14 42q-8 9-16 0l-14-42z"/></clipPath><path d="M${x} 22h44v66l-14 42q-8 9-16 0l-14-42z" fill="#fff"/><g clip-path="url(#tb${id})"><rect id="lq${id}" x="${x}" y="22" width="44" height="116" fill="#2F7FB0" style="transition:transform .45s cubic-bezier(.3,1.4,.5,1),fill-opacity .3s"/></g><path d="M${x} 22h44v66l-14 42q-8 9-16 0l-14-42z" fill="none" stroke="#16201C" stroke-width="2.600" stroke-linejoin="round"/><path d="M${x + 7} 30v52" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/><rect x="${x - 5}" y="12" width="54" height="12" rx="5" fill="#CFE3EF" stroke="#16201C" stroke-width="2.600"/>`;
  svg.innerHTML = tube(44, "a") + `<path d="M110 74c16-13 32-13 46-1m1-12l1 13-13 1" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` + tube(172, "b");
  const go = () => {
    const c1 = S[+$("#dC1").value], v2 = V[+$("#dV2").value], c2 = Number(Math.pow(10, +$("#dC2").value / 12 - 1).toPrecision(2)) , v1 = c2 * v2 / c1;
    $("#dC1v").textContent = conc(c1); $("#dC2v").textContent = conc(c2); $("#dV2v").textContent = vol(v2);
    const ok = c2 <= c1; $("#dStock").textContent = ok ? vol(v1) : "–"; $("#dSolv").textContent = ok ? vol(v2 - v1) : "–";
    $("#dNote").textContent = !ok ? "The stock is weaker than what you want." : v1 < 1 ? "Less than 1 µL is hard to pipette. Make a weaker stock first." : "";
    const f = Math.min(1, Math.log10(1 + c2 / c1 * 999) / 3); $("#lqa").style.transform = `translateY(${30 + f * 46}px)`; $("#lqb").style.transform = `translateY(${66 - (Math.log10(v2) - 2) * 20}px)`; $("#lqb").setAttribute("fill-opacity", (.12 + f * .8).toFixed(2));
  };
  ["dC1", "dC2", "dV2"].forEach(i => { $("#" + i).oninput = go; }); go();
})();

/* ---- gel: size at the line, read from the ladder bands on either side ---- */
(() => {
  const L = [10000, 8000, 6000, 5000, 4000, 3000, 2000, 1500, 1000, 500], lanes = [[3100, 1240], [4340], [5600, 780], [2420, 1900]];
  const pos = bp => 52 + 214 * Math.pow((4.08 - Math.log10(bp)) / 1.39, .92), sizes = lanes.flat();
  const lab = [10000, 6000, 4000, 3000, 2000, 1500, 1000, 500], svg = $("#gel");
  const band = (x, b, o, c, w = 40) => `<rect data-b="${b}" x="${x}" y="${(pos(b) - 3).toFixed(1)}" width="${w}" height="6" rx="3" fill="${c}" opacity="${o}"/>`;
  svg.innerHTML = `<rect width="360" height="292" fill="#141C33"/><rect x="58" y="16" width="290" height="264" rx="8" fill="#1D2A4F"/>` + [0, 1, 2, 3, 4].map(i => `<rect x="${70 + i * 56}" y="24" width="40" height="9" rx="2" fill="#0D1428"/><text x="${90 + i * 56}" y="12" fill="#C9D4F2" font-size="12" font-weight="600" text-anchor="middle">${i ? i : "M"}</text>`).join("")
    + L.map(b => band(70, b, b === 3000 ? 1 : .72, "#FFD98A")).join("") + lab.map(b => `<text x="50" y="${pos(b) + 4}" fill="#C9D4F2" font-size="12" font-weight="600" text-anchor="end">${b / 1000} kb</text>`).join("")
    + lanes.map((l, i) => l.map(b => band(126 + i * 56, b, .92, "#7DF0C0")).join("")).join("") + `<g id="gl"><path d="M56 0H352" stroke="#FFB13D" stroke-width="2.500" stroke-dasharray="7 5"/><circle cx="344" r="9" fill="#FFB13D" stroke="#16201C" stroke-width="2"/></g>`;
  const r = $("#gelR"), top = pos(L[0]), bot = pos(L[9]); let yy = 0;
  const read = () => {
    $("#gl").setAttribute("transform", `translate(0 ${yy.toFixed(1)})`); let i = 0; while (i < 8 && pos(L[i + 1]) < yy) i++;
    const f = (yy - pos(L[i])) / (pos(L[i + 1]) - pos(L[i])), bp = Math.pow(10, Math.log10(L[i]) + f * (Math.log10(L[i + 1]) - Math.log10(L[i])));
    $("#gelOut").textContent = bp >= 1000 ? `${nice(bp / 1000)} kb` : `${nice(bp, 2)} bp`; let on = 0;
    $$("[data-b]", svg).forEach(e => { const h = +e.getAttribute("x") > 100 && Math.abs(pos(+e.dataset.b) - yy) < 4; e.setAttribute("fill", h ? "#fff" : +e.getAttribute("x") > 100 ? "#7DF0C0" : "#FFD98A"); if (h) on = (+e.getAttribute("x") - 126) / 56 + 1; });
    $("#gelHint").textContent = on ? `Band in lane ${on}` : "";
  };
  const put = v => { yy = Math.max(top, Math.min(bot, v)); r.value = Math.round((yy - top) / (bot - top) * 1000); r.setAttribute("aria-valuetext", $("#gelOut").textContent); read(); };
  r.addEventListener("input", () => { if (!drag) put(top + r.value / 1000 * (bot - top)); });
  let drag = false; const at = e => { const q = svg.getBoundingClientRect(); let v = (e.clientY - q.top) / q.height * 292; const s = sizes.find(b => Math.abs(pos(b) - v) < 3.5); put(s ? pos(s) : v); };
  r.addEventListener("pointerdown", e => { drag = true; e.preventDefault(); r.focus({ preventScroll: true }); r.setPointerCapture(e.pointerId); at(e); }); r.addEventListener("pointermove", e => { if (drag) at(e); }); ["pointerup", "pointercancel"].forEach(k => r.addEventListener(k, () => { drag = false; }));
  put(pos(3100));
})();

/* ---- cell count ---- */
(() => {
  const svg = $("#cells"), pts = [[46, 52], [112, 38], [176, 66], [246, 44], [70, 118], [140, 128], [214, 110], [262, 152], [40, 186], [104, 196], [168, 176], [222, 206], [66, 252], [132, 262], [196, 250], [256, 258]], dead = new Set([3, 9, 14]);
  svg.innerHTML = `<rect width="300" height="300" fill="#F4F8F5"/><path d="${[75, 150, 225].map(p => `M${p} 0V300M0 ${p}H300`).join("")}" stroke="#B9CBC1" stroke-width="1.500"/>` + pts.map(([x, y], i) => `<g class="cell" tabindex="0" role="button" aria-pressed="false" aria-label="${dead.has(i) ? "Dead" : "Live"} cell" data-d="${+dead.has(i)}"><circle cx="${x}" cy="${y}" r="23" fill="transparent"/><circle cx="${x}" cy="${y}" r="11.500" fill="${dead.has(i) ? "#3E63B8" : "#FFF6D8"}" stroke="#16201C" stroke-width="2.200"/><circle cx="${x - 3.500}" cy="${y - 3.500}" r="3" fill="#fff" opacity=".8"/><circle class="ring" cx="${x}" cy="${y}" r="17" fill="none" stroke="${dead.has(i) ? "#C24A84" : "#25764A"}" stroke-width="3.500"/></g>`).join("");
  const cs = $$(".cell", svg), out = () => { const on = cs.filter(c => c.getAttribute("aria-pressed") === "true"), d = on.filter(c => c.dataset.d === "1").length, l = on.length - d; $("#cLive").textContent = l; $("#cDead").textContent = d; $("#cVia").textContent = on.length ? `${nice(l / on.length * 100)}%` : "–"; $("#cConc").textContent = (l * 2 * 1e4).toLocaleString("en-US"); };
  cs.forEach(c => { const f = () => { c.setAttribute("aria-pressed", String(c.getAttribute("aria-pressed") !== "true")); out(); }; c.onclick = f; c.onkeydown = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); f(); } }; });
  $("#cReset").onclick = () => { cs.forEach(c => c.setAttribute("aria-pressed", "false")); out(); }; [0, 1, 4, 3].forEach(i => cs[i].setAttribute("aria-pressed", "true")); out();
})();

/* ---- rotor ---- */
(() => {
  const R = [["24 × 1.5/2 mL tubes", 8.4, 24], ["12 × 1.5/2 mL tubes", 6, 12], ["30 × 1.5/2 mL tubes", 9.5, 30], ["6 × 50 mL tubes, fixed angle", 12.3, 6]], sel = $("#rSel"), svg = $("#rotor");
  R.forEach((r, i) => sel.append(el("option", { value: i }, `${r[0]}, ${r[1]} cm`)));
  let a = 0, w = 0, on = false, raf = 0, last = 0;
  const go = () => { const [, r] = R[+sel.value], n = +$("#rR").value, g = 1.118e-5 * r * n * n; $("#rV").textContent = `${n.toLocaleString("en-US")} rpm`; $("#rG").textContent = Math.round(g).toLocaleString("en-US"); };
  const make = () => { const n = R[+sel.value][2], big = n === 6, q = big ? 21 : n === 12 ? 11 : n === 24 ? 8.2 : 6.6, rr = big ? 62 : 73;
    svg.innerHTML = `<circle r="96" fill="#C9D3E2" stroke="var(--ink)" stroke-width="3"/><g id="rg"><circle r="88" fill="#8FA0BC" stroke="#16201C" stroke-width="2.500"/><circle r="${big ? 34 : 54}" fill="#B9C6DA" stroke="#16201C" stroke-width="2"/>` + Array.from({ length: n }, (_, i) => { const t = i / n * 6.2832, c = i % (n / 6) === 0 ? ["#F19C86", "#F6D57A", "#A9D6F2", "#BFE3C9", "#CDBCE8", "#F3B6D1"][i / (n / 6)] : "#fff"; return `<circle cx="${(Math.cos(t) * rr).toFixed(1)}" cy="${(Math.sin(t) * rr).toFixed(1)}" r="${q}" fill="${c}" stroke="#16201C" stroke-width="2"/>`; }).join("") + `<circle r="15" fill="#fff" stroke="#16201C" stroke-width="2.500"/><path d="M-7 0H7M0-7V7" stroke="#16201C" stroke-width="2.500" stroke-linecap="round"/></g>`; };
  const loop = n => { raf = 0; const dt = Math.min(.05, (n - last) / 1000 || .016); last = n; const goal = on ? 160 + $("#rR").value / 15000 * 900 : 0; w += (goal - w) * Math.min(1, dt * (on ? 1.4 : 1.8)); a = (a + w * dt) % 360; $("#rg").setAttribute("transform", `rotate(${a.toFixed(1)})`); if (on || w > 2) raf = requestAnimationFrame(loop); };
  const stop = () => { on = false; $("#rSpin").textContent = "Spin it"; };
  $("#rSpin").onclick = () => { if (on) return stop(); if (calm.matches) return; on = true; $("#rSpin").textContent = "Stop"; last = performance.now(); if (!raf) raf = requestAnimationFrame(loop); };
  if (calm.matches) $("#rSpin").hidden = true;
  new IntersectionObserver(e => { if (!e[0].isIntersecting && on) stop(); }).observe(svg);
  sel.onchange = () => { make(); go(); }; $("#rR").oninput = go; make(); go();
})();

/* ---- timers ---- */
(() => {
  const T = [["Heat shock", "42 °C", 42, 2], ["Quick spin", "Bring it down", 15, 1], ["Back on ice", "Do not shake", 120, 7]], box = $("#timers"), PL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>', PA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/></svg>';
  const it = T.map(([n, s, d, h]) => { const e = el("div", { class: "tm", style: `--c:var(--g${h})` }, `<div class="tb"><i></i></div><span>${n}<small>${s}</small></span><b role="timer"></b><button type="button"></button>`); box.append(e); const o = { e, n, d, left: d, end: 0 }; $("button", e).onclick = () => { o.left <= 0 ? (o.left = d, o.end = 0) : o.end ? (o.left = Math.max(0, (o.end - Date.now()) / 1000), o.end = 0) : o.end = Date.now() + o.left * 1000; tick(); }; return o; });
  let id = 0; const tick = () => { let run = false; it.forEach(o => { if (o.end) { o.left = Math.max(0, (o.end - Date.now()) / 1000); if (o.left <= 0) { o.end = 0; } else run = true; } const s = Math.ceil(o.left), dn = o.left <= 0; $("b", o.e).textContent = dn ? "Done" : `${s / 60 | 0}:${String(s % 60).padStart(2, "0")}`; $("i", o.e).style.transform = `scaleY(${o.left / o.d})`; o.e.classList.toggle("done", dn); const b = $("button", o.e), m = dn ? "Reset" : o.end ? "Pause" : "Start"; if (b.dataset.m !== m) { b.dataset.m = m; b.innerHTML = m === "Pause" ? PA : m === "Start" ? PL : '<svg viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:2.400;stroke-linecap:round;stroke-linejoin:round" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.200-5.100M5 5v4h4"/></svg>'; b.setAttribute("aria-label", `${m} ${o.n}`); } }); clearTimeout(id); if (run) id = setTimeout(tick, 100); };
  $("#tAll").onclick = () => { it.forEach(o => { if (!o.end) { if (o.left <= 0) o.left = o.d; o.end = Date.now() + o.left * 1000; } }); tick(); }; $("#tReset").onclick = () => { it.forEach(o => { o.end = 0; o.left = o.d; }); tick(); }; tick();
})();

/* ---- the AI key guide ---- */
(() => {
  const a = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  const P = {
    gemini: { name: "Google Gemini", get: [`Open ${a("https://aistudio.google.com/apikey", "Google AI Studio's key page")} and sign in with your Google account. You need to be 18 or older.`, "Accept the terms. Google may make a first key for you. If you do not see one, tap <b>Create API key</b>.", "Open the key and tap the copy button next to it."],
      know: "<b>Good to know:</b> it is free up to a daily limit. In most countries, Google may use what you send on the free plan to improve its products, and people may read it. Keep unpublished results out of it." },
    groq: { name: "Groq", get: [`Open ${a("https://console.groq.com/keys", "Groq's key page")} and sign up with your email or Google account. It does not ask for a card.`, "Tap <b>Create API Key</b> and give it a name, such as BenchSide.", "Copy the key straight away. Groq shows it only once."],
      know: "<b>Good to know:</b> it is free up to a limit. Groq says it does not normally keep what you send, but may log it for up to 30 days to fix faults or look into misuse. It cannot read photos of protocols." },
    claude: { name: "Anthropic (Claude)", get: [`Open ${a("https://platform.claude.com/settings/keys", "the Claude Console")} and make an account. It is separate from the Claude chat app.`, `Add a little credit on the ${a("https://platform.claude.com/settings/billing", "Billing page")}. You pay before you use it, so it cannot cost more than you put in unless you turn on automatic top-ups.`, "Go back to the keys page, create a key and copy it straight away. It is shown only once."],
      know: "<b>Good to know:</b> each question uses a small part of your credit. This one can also read a whole PDF as it is, with its figures and tables." } };
  const btns = $$(".provs button"), draw = k => {
    const p = P[k]; btns.forEach(b => { const on = b.dataset.p === k; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
    const put = ["In BenchSide, tap <b>Settings</b> at the bottom right and scroll down to <b>AI assistant</b>.", `Under <b>Provider</b>, choose <b>${p.name}</b>. Then press and hold the <b>API key</b> box and tap <b>Paste</b>.`, "Leave <b>Model</b> and <b>API base URL</b> empty. BenchSide fills them in by itself.", "Tap <b>Save</b>, then <b>Test connection</b>. When it says “Connected”, go to <b>Home</b> and tap the star at the top right to ask your first question."];
    $("#aiGet").innerHTML = p.get.map(x => `<li><div>${x}</div></li>`).join(""); $("#aiPut").innerHTML = put.map(x => `<li><div>${x}</div></li>`).join(""); $("#aiPut").style.counterReset = `n ${p.get.length}`; $("#aiKnow").innerHTML = p.know;
  };
  btns.forEach((b, i) => { b.onclick = () => draw(b.dataset.p); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = btns[(i + d + btns.length) % btns.length]; draw(n.dataset.p); n.focus(); } }; });
  draw("gemini");
})();

/* ---- the colour of the liquid ---- */
(() => {
  const T = {"amber": ["#F2BE62", "#965A0B", "Agar"], "phenol": ["#F6A48E", "#A83E28", "Phenol red"], "ponceau": ["#F2A2C0", "#9E3063", "Ponceau"], "violet": ["#C6ABEC", "#6A3FA6", "Crystal violet"], "coomassie": ["#92BEF0", "#1F5FA8", "Coomassie"], "copper": ["#7ED0CB", "#0F6E6B", "Copper sulfate"], "gfp": ["#9DD68C", "#35702A", "GFP"], "graphite": ["#C0C8CA", "#46545A", "Graphite"]};
  const box = $("#lookScreen"), sw = $$(".swatches button"), md = $$(".modes button"); let t = "amber", m = "";
  const paint = () => { sw.forEach(b => { const on = b.dataset.t === t; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }); md.forEach(b => { const on = b.dataset.m === m; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
    const src = `img/c_${t}${m}.webp`; let im = $(`img[src="${src}"]`, box); if (!im) { im = el("img", { src, width: 560, height: 1212 }); box.append(im); im.offsetWidth; } im.alt = `The BenchSide home screen in ${T[t][2]}${m ? ", dark" : ""}`;
    const go = () => { if (src !== `img/c_${t}${m}.webp`) return; $$("img", box).forEach(x => { x.classList.toggle("on", x === im); x.setAttribute("aria-hidden", String(x !== im)); }); }; im.complete ? go() : im.onload = go;
    const R = document.documentElement.style; if (t === "amber") ["--tint-glow", "--tint-acc"].forEach(k => R.removeProperty(k)); else { R.setProperty("--tint-glow", T[t][0]); R.setProperty("--tint-acc", T[t][1]); } document.documentElement.toggleAttribute("data-tint", t !== "amber"); };
  const keys = (l, f) => l.forEach((b, i) => { b.onclick = () => f(b); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = l[(i + d + l.length) % l.length]; f(n); n.focus(); } }; });
  keys(sw, b => { t = b.dataset.t; paint(); }); keys(md, b => { m = b.dataset.m; paint(); });
  if (matchMedia("(prefers-color-scheme: dark)").matches) { m = "_d"; paint(); }
})();

/* ---- all tools ---- */
(() => {
  const shelf = $("#shelf"), all = [], D = $("#sheet"), secs = [...SITE_TOOLS.filter(s => s.extra), ...SITE_TOOLS.filter(s => !s.extra)]; let k = 0, view = [];
  const chips = el("div", { class: "chips", role: "group", "aria-label": "Show" }), grid = el("div", { class: "tiles" }); shelf.append(chips, grid);
  secs.forEach(s => s.list.forEach(t => { const n = all.push(t) - 1, b = el("button", { type: "button", class: "tile", style: `--c:var(--g${t.hue})`, "aria-haspopup": "dialog" }, `${BSIcons.svg(t.id, 38)}<div><b>${t.t}</b><span>${t.s}</span></div>`); t.b = b; t.sec = s.sec; b.onclick = () => { show(n); D.showModal(); D.scrollTop = 0; }; grid.append(b); }));
  const pick = q => { $$("button", chips).forEach(c => c.setAttribute("aria-pressed", String(c.dataset.q === q))); all.forEach(t => { t.b.hidden = !!q && t.sec !== q; }); view = all.map((t, i) => i).filter(i => !all[i].b.hidden); };
  ["", ...secs.map(s => s.sec)].forEach(q => { const c = el("button", { type: "button", "data-q": q }, q || "All"); c.onclick = () => pick(q); chips.append(c); }); pick("");
  const go = d => show(view[(view.indexOf(k) + d + view.length) % view.length]);
  const show = n => { k = n; const t = all[k]; D.style.setProperty("--c", `var(--g${t.hue})`); $("#shT").textContent = t.t; $("#shP").textContent = t.p; $("#shArt").innerHTML = BSIcons.svg(t.id, 44); $("#shL").innerHTML = t.l.map(x => `<li>${x}</li>`).join(""); $("#shScreen").innerHTML = t.shot ? `<img src="img/${t.shot}.webp" width="560" height="1212" alt="${t.t} in the app">` : `<div class="noshot">${BSArt.svg(t.id, 190)}</div>`; const g = $("#shGo"), ai = t.id === "ask"; g.href = ai ? "#ai" : `${APP}#${t.go}`; g.textContent = ai ? "Show me how to set it up" : `Open ${t.t} in the browser`; g.onclick = ai ? () => D.close() : null; };
  $("#shPrev").onclick = () => go(-1); $("#shNext").onclick = () => go(1); $("#shX").onclick = () => D.close();
  D.addEventListener("click", e => { if (e.target === D) D.close(); }); D.addEventListener("keydown", e => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); });
})();
})();

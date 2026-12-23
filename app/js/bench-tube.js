/* BenchSide moving tube: <bench-tube color="#9ACD79"></bench-tube>
   One colour drives the cap, its ribs, the liquid, the liquid surface and the droplets.

   Attributes (each also works as a JS property, and all are optional)
     color   any CSS colour. Default is the green from the reference recording.
     level   0 to 1, how full the tube is. Left out, it sits where the recording has it.
     glass   "match" also tints the clear plastic with the colour. Left out, it stays pale blue.
   Size it with CSS height; the width follows.

   BenchTube.palette(color) returns the shades, so other parts of a screen can match the tube.

   Colours are plain hex or rgb() and the drawing lives in its own shadow root, so a board re-render or the
   app's dark mode cannot disturb it. Still under reduced motion; paused while off screen. */
(function () {
  "use strict";
  if (!window.customElements || customElements.get("bench-tube")) return;

  /* ---------- colour ---------- */
  const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  const gam = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function toLab(rgb) {
    const r = lin(rgb[0]), g = lin(rgb[1]), b = lin(rgb[2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  function toRgb(lab) {
    const l = Math.pow(lab[0] + 0.3963377774 * lab[1] + 0.2158037573 * lab[2], 3);
    const m = Math.pow(lab[0] - 0.1055613458 * lab[1] - 0.0638541728 * lab[2], 3);
    const s = Math.pow(lab[0] - 0.0894841775 * lab[1] - 1.291485548 * lab[2], 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  }
  function css(L, a, b) {
    L = clamp(L, 0, 1);
    let rgb;
    for (let k = 1; k > 0; k -= 0.04) { // ease chroma down until the shade fits the screen's range
      rgb = toRgb([L, a * k, b * k]);
      if (rgb.every(v => v > -0.0005 && v < 1.0005)) break;
    }
    return "rgb(" + rgb.map(v => Math.round(clamp(gam(clamp(v, 0, 1)), 0, 255))).join(",") + ")";
  }
  let ctx;
  function parse(c) {
    c = String(c == null ? "" : c).trim();
    if (!c || !CSS.supports("color", c) || /^(currentcolor|inherit|initial|unset|revert|revert-layer|transparent)$/i.test(c) || /var\(/i.test(c)) return null;
    if (!ctx) { const k = document.createElement("canvas"); k.width = k.height = 1; ctx = k.getContext("2d", { willReadFrequently: true }); }
    ctx.globalCompositeOperation = "copy"; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return d[3] ? [d[0], d[1], d[2]] : null;
  }
  // The first set of colours. Every other colour keeps the same relationships to its cap.
  const BASE = [154, 205, 121], REF = { cap: BASE, rib: [105, 163, 84], liquid: [212, 232, 214], surface: [225, 235, 225], glass: [222, 230, 241], wall: [145, 154, 170], shine: [238, 242, 246] };
  const LAB = {}; for (const k in REF) LAB[k] = toLab(REF[k]);
  const dot = (p, q) => p[1] * q[1] + p[2] * q[2];
  const share = (k, from) => { // how much of the cap's hue a shade carries, and what is left over (the glass seen through it)
    const d = [0, LAB[k][1] - from[1], LAB[k][2] - from[2]], t = dot(d, LAB.cap) / dot(LAB.cap, LAB.cap);
    return { t, a: LAB[k][1] - t * LAB.cap[1], b: LAB[k][2] - t * LAB.cap[2], fade: (1 - LAB[k][0]) / (1 - LAB.cap[0]) };
  };
  const S = { liquid: share("liquid", LAB.glass), surface: share("surface", LAB.glass), rib: share("rib", [0, 0, 0]) };
  const chroma = q => Math.hypot(q[1], q[2]);
  function palette(color, tintGlass) {
    const rgb = parse(color) || BASE, c = toLab(rgb), out = { cap: "rgb(" + rgb.join(",") + ")" };
    for (const k of ["liquid", "surface"]) {
      // a darker cap means a denser liquid: lightness falls and tint rises
      const s = S[k], L = clamp(1 - (1 - c[0]) * s.fade, k === "liquid" ? 0.76 : 0.82, 0.965), t = s.t * Math.max(1, Math.sqrt((1 - L) / (1 - LAB[k][0])));
      out[k] = css(L, c[1] * t + s.a, c[2] * t + s.b);
    }
    const near = Math.min(1, chroma(c) / chroma(LAB.cap));
    out.rib = css(c[0] < 0.36 ? c[0] + 0.17 : c[0] * LAB.rib[0] / LAB.cap[0], c[1] * S.rib.t + S.rib.a * near, c[2] * S.rib.t + S.rib.b * near);
    for (const [k, t] of [["glass", 0.16], ["wall", 0.4], ["shine", 0.06]]) out[k] = tintGlass ? css(LAB[k][0], LAB[k][1] * 0.4 + c[1] * t, LAB[k][2] * 0.4 + c[2] * t) : "rgb(" + REF[k].join(",") + ")";
    return out;
  }

  /* ---------- drawing, in the recording's own pixels ---------- */
  const TOP = "M230,183.9L216,138.6C212.8,123.7 221.1,117.5 238.3,106.5C263.8,92.2 306,78.1 343.1,77.1C357.4,77.4 368.1,80.9 371,90.8L385.9,143.4";
  const LIP = "C387.5,147.7 385,153.7 378.5,157.6L300,180L250,197.2C241.3,197.2 234.2,195.4 232.1,189.5Z";
  const RIM = "C382.6,135.7 371.6,132.9 350.4,134.8C328.5,136.5 292,146 263.1,159.4C245,167.7 236.5,175.8 230,183.9";
  const BODY = "M244,191.1C242,185.8 245.6,179.8 249.2,177.2C262.7,165.7 285.7,157.3 303.7,152C320.3,147 340.1,142.8 355.4,142.8C369.2,142.5 376.5,145.2 376.6,152.3L494.7,541.6C497.8,549.8 499.4,556.1 497.4,564.6L480.4,645.7C478.3,653.8 473.2,656.6 470.2,659L454.8,664.7C448.5,665.1 445.3,665.8 437.6,662L372,602.2C366.6,597.3 363.6,592.6 360.5,584.4Z";
  const RIBS = "M224.1,131.4L234.7,167.1M232.9,122.3L244.8,158.8M244.2,114L256.4,153.2M256.6,108.5L268.1,147.6M268.6,103.2L280.6,143.2M281.7,98.2L293.7,138.5M295.1,94.1L307.1,134M308.6,90.5L320.4,130.9M323.1,87.8L334.9,127.9M337.3,86.3L349.2,126.6M350.9,87L362.8,127M364.3,92.1L375.2,128.7";
  const TICKS = "M303.3,218.4Q339,205.9 368.7,200.9M327.8,307.6Q365.2,294.9 395.2,289.6M355.5,396.3Q390.9,384.9 421.4,377.9M381.8,486.3Q418.5,473.9 448.5,467.6M414.6,570.6Q441.7,561 472.8,553.4";
  const SHINE = "M264.9,160L373.4,562.7C379.2,572.2 378.9,580.5 385,587C393,596.5 412.7,613 427.1,622C428.3,622.3 429.2,621.8 429.4,620.1C424.2,609.6 403.1,591 395.2,582.2C389.6,577 390,570.1 385.7,563L274,160Z";
  // the liquid's outline below the surface, left wall down, round the tip and up to the right wall
  const FLOOR = "L367.2,563.6C371.1,578.6 374.2,587 383,595.2L441.2,648C445.5,651.9 447.9,652.6 453.5,650.6L461.9,648.2C466.3,646.1 467.9,643.9 469,636.4L483.3,569.8C485,558.7 485.1,556.8 483,544.9L";

  /* The surface swings between two poses: [left y, right y, 2 upper curve points, 2 lower curve points,
     corner rounding left and right, where the lower curve meets each wall]. */
  const FLAT = [269.2, 276.9, 316, 284.4, 356.5, 288.4, 295.7, 309.8, 383.1, 314.9, 10.2, 6.7, 4.3, 3.6];
  const TILT = [313.1, 247.3, 320.1, 301.5, 364, 297.1, 304.9, 308.9, 387.7, 300.9, 0, 0, 4.7, 1.6];
  const PERIOD = 2.3, FLAT_AT = 1.53;
  // droplets: [start s, from x, from y, to x, to y], each lives a quarter of the loop
  const DROPS = [[0.56, 298.1, 306.5, 294.3, 269], [0.93, 317, 287.3, 306.4, 252], [1.35, 339.8, 281.7, 330.5, 253], [1.725, 382, 275, 369, 251.4], [1.93, 391.3, 263.9, 382.1, 240.5]];
  const LIFE = PERIOD / 4, DROP_R = 6.3;

  const wallL = y => 293.9 + (y - 317.5) * 0.29785, wallR = y => 413.5 + (y - 317.5) * 0.30563;
  const ease = x => { // cubic-bezier(.5,0,.5,1)
    let a = 0, b = 1, m = x;
    for (let i = 0; i < 18; i++) { m = (a + b) / 2; if (3 * (1 - m) * (1 - m) * m * 0.5 + 3 * (1 - m) * m * m * 0.5 + m * m * m < x) a = m; else b = m; }
    return m * m * (3 - 2 * m);
  };
  const n1 = v => Math.round(v * 100) / 100;
  const pt = p => n1(p[0]) + "," + n1(p[1]);
  const toward = (p, q, d) => { const x = q[0] - p[0], y = q[1] - p[1], h = Math.hypot(x, y) || 1; return [p[0] + x / h * d, p[1] + y / h * d]; };

  let uid = 0;
  const live = new Set();
  let raf = 0, t0 = null;
  const still = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  function tick(now) {
    raf = 0;
    if (t0 === null) t0 = now;
    if (!live.size || still.matches) return;
    live.forEach(el => el._draw((now - t0) / 1000));
    raf = requestAnimationFrame(tick);
  }
  const wake = () => { if (still.matches) live.forEach(el => { el._drop = el._goal; el._draw(null); }); else if (!raf && live.size) raf = requestAnimationFrame(tick); };
  if (still.addEventListener) still.addEventListener("change", wake);

  class BenchTubeElement extends HTMLElement {
    static get observedAttributes() { return ["color", "level", "glass"]; }
    constructor() {
      super();
      const id = "bt" + (++uid), INK = "rgb(39,41,42)";
      const root = this.attachShadow({ mode: "open" });
      root.innerHTML = `<style>:host{display:inline-block;height:260px;aspect-ratio:304/609;vertical-align:middle}:host([hidden]){display:none}svg{display:block;width:100%;height:100%}
.cap{fill:var(--cap)}.rib{fill:var(--rib)}.ribs{stroke:var(--rib)}.glass{fill:var(--glass)}.liquid{fill:var(--liquid)}.surface{fill:var(--surface)}.shine{fill:var(--shine)}.wall{stroke:var(--wall)}
.cap,.rib,.glass,.liquid,.surface{transition:fill .25s}.ribs,.wall{transition:stroke .25s}@media (prefers-reduced-motion:reduce){*{transition:none!important}}</style>
<svg viewBox="204.5 67.5 304 609" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
<clipPath id="${id}"><path/></clipPath>
<path class="rib" d="${TOP + LIP}"/><path class="cap" d="${TOP + RIM}Z"/><path class="ribs" stroke-width="3.25" d="${RIBS}"/>
<path stroke="${INK}" stroke-width="3.1" d="M385.9,143.4${RIM}"/><path stroke="${INK}" stroke-width="3.8" d="${TOP + LIP}"/>
<path class="glass" d="${BODY}"/><g class="liquid"></g>
<path class="surface"/><path class="liquid"/><g clip-path="url(#${id})"><path class="shine" d="${SHINE}"/></g>
<path class="wall" stroke-width="3.2"/><path class="wall" stroke-width="3.2"/>
<path stroke="${INK}" stroke-width="3.8" d="${BODY}"/><path stroke="${INK}" stroke-width="3.6" d="${TICKS}"/></svg>`;
      const svg = this._svg = root.querySelector("svg");
      this._clip = svg.querySelector("clipPath path");
      this._surface = svg.querySelector("path.surface");
      this._liquid = svg.querySelector("path.liquid");
      [this._lower, this._upper] = svg.querySelectorAll("path.wall");
      const g = svg.querySelector("g.liquid");
      this._drops = DROPS.map(() => { const c = document.createElementNS("http://www.w3.org/2000/svg", "circle"); c.setAttribute("opacity", 0); g.appendChild(c); return c; });
      try { const i = this.attachInternals(); i.role = "img"; i.ariaLabel = "Conical tube"; } catch (e) { /* older browser: set role and aria-label on the tag */ }
      this._drop = this._goal = 0;
      this._paint(); this._draw(null);
    }
    get color() { return this.getAttribute("color") || "rgb(" + BASE.join(",") + ")"; }
    set color(v) { v == null ? this.removeAttribute("color") : this.setAttribute("color", v); }
    get level() { const v = parseFloat(this.getAttribute("level")); return isFinite(v) ? clamp(v, 0, 1) : null; }
    set level(v) { v == null ? this.removeAttribute("level") : this.setAttribute("level", v); }
    get glass() { return this.getAttribute("glass") || ""; }
    set glass(v) { v ? this.setAttribute("glass", v) : this.removeAttribute("glass"); }

    connectedCallback() {
      this._drop = this._goal;
      const on = () => { live.add(this); wake(); };
      if (window.IntersectionObserver) { this._io = new IntersectionObserver(e => { e[e.length - 1].isIntersecting ? on() : live.delete(this); }, { rootMargin: "60px" }); this._io.observe(this); }
      else on();
    }
    disconnectedCallback() { if (this._io) this._io.disconnect(); live.delete(this); }
    attributeChangedCallback(name) {
      if (name === "level") { const l = this.level; this._goal = l === null ? 0 : 215 - 275 * l; wake(); if (!this.isConnected) this._drop = this._goal; if (!live.has(this)) this._draw(null); }
      else this._paint();
    }
    _paint() { const p = palette(this.getAttribute("color"), this.glass === "match"); for (const k in p) this._svg.style.setProperty("--" + k, p[k]); }

    // t: seconds into the recording's loop, or null for the resting pose
    _draw(t) {
      this._drop += (this._goal - this._drop) * (Math.abs(this._goal - this._drop) < 0.05 ? 1 : 0.12);
      const D = this._drop;
      let p = 0;
      if (t !== null) { const z = (((t - FLAT_AT) / PERIOD) % 1 + 1) % 1; p = ease(z < 0.5 ? z * 2 : 2 - z * 2); }
      const q = FLAT.map((v, i) => v + (TILT[i] - v) * p);
      const at = (x, y) => { const f = (x - wallL(y)) / (wallR(y) - wallL(y)), Y = y + D; return [wallL(Y) + f * (wallR(Y) - wallL(Y)), Y]; };
      const L = at(wallL(q[0]), q[0]), R = at(wallR(q[1]), q[1]);
      const a = at(q[2], q[3]), b = at(q[4], q[5]), c = at(q[6], q[7]), d = at(q[8], q[9]);
      const lw = at(wallL(q[0] + q[10]), q[0] + q[10]), rw = at(wallR(q[1] + q[11]), q[1] + q[11]);
      const l0 = at(wallL(q[0] + q[12]), q[0] + q[12]), r0 = at(wallR(q[1] + q[13]), q[1] + q[13]);
      const lu = toward(L, a, q[10]), ru = toward(R, b, q[11]);
      const top = "M" + pt(lw) + "Q" + pt(L) + " " + pt(lu) + "C" + pt(a) + " " + pt(b) + " " + pt(ru) + "Q" + pt(R) + " " + pt(rw);
      const low = "M" + pt(r0) + "C" + pt(d) + " " + pt(c) + " " + pt(l0);
      const body = low + FLOOR + pt(r0) + "Z";
      this._surface.setAttribute("d", top + "L" + pt(r0) + "C" + pt(d) + " " + pt(c) + " " + pt(l0) + "Z");
      this._liquid.setAttribute("d", body);
      this._clip.setAttribute("d", body);
      this._lower.setAttribute("d", low);
      this._upper.setAttribute("d", top.replace("M" + pt(lw), "M" + pt(l0) + FLOOR + pt(rw) + "M" + pt(l0) + "L" + pt(lw)));
      this._drops.forEach((el, i) => {
        const s = DROPS[i], u = t === null ? 1 : ((((t - s[0]) % PERIOD) + PERIOD) % PERIOD) / LIFE;
        if (u >= 1) { el.setAttribute("opacity", 0); return; }
        const m = at(s[1] + (s[3] - s[1]) * u, s[2] + (s[4] - s[2]) * u);
        el.setAttribute("cx", n1(m[0])); el.setAttribute("cy", n1(m[1]));
        el.setAttribute("r", n1(DROP_R * (1 - u))); el.setAttribute("opacity", n1(Math.min(1, u / 0.46)));
      });
    }
  }
  window.BenchTube = { palette, DEFAULT: "#9ACD79" };
  customElements.define("bench-tube", BenchTubeElement);
})();

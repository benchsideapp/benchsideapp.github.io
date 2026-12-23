/* BenchSide liquid visuals (2.8): tube, bottle, serial rack, timer tube, culture flask.
 * Each mount*() builds an SVG once and returns an updater, so levels move with CSS
 * transitions instead of being redrawn. Idle sway, waves and splashes are CSS animations
 * (see the "liquids" block in index.html) and stop under prefers-reduced-motion.
 */
(function () {
  "use strict";
  let uid = 0;
  const NS = "http://www.w3.org/2000/svg";
  const reduced = () => window.BSMotion ? window.BSMotion.reduced() : false;
  const replay = (el, cls) => { if (!el || reduced()) return; el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); };
  const MAXL = 14;
  const layerRects = (w, x) => Array.from({ length: MAXL }, () => `<rect class="lq-layer" x="${x}" width="${w}" y="0" height="0" style="opacity:0"/>`).join("");

  /* 0.5 mL PCR tube with an open lid. opts: { capV } (µL at the top tick). update({ layers:[{v,color}], target }) */
  function mountTube(host, opts = {}) {
    const id = "lqt" + ++uid, BOT = 232, TOP = 60;
    host.innerHTML = `<svg class="lq" viewBox="0 0 132 250" role="img" aria-label="Tube">
      <defs><clipPath id="${id}"><path d="M36 44 H96 V150 L72 226 Q66 238 60 226 L36 150 Z"/></clipPath></defs>
      <path d="M30 34 Q18 30 14 18" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
      <g transform="rotate(-24 16 16)"><rect x="-6" y="4" width="44" height="14" rx="6" class="lq-cap" stroke="var(--ink)" stroke-width="2"/></g>
      <path d="M30 30 H102 V40 H30 Z" class="lq-rim" stroke="var(--ink)" stroke-width="2"/>
      <g clip-path="url(#${id})">
        <rect x="30" y="40" width="72" height="200" class="lq-glass"/>
        <g class="lq-idle" style="transform-origin:66px 210px"><g class="lq-splash" style="transform-origin:66px 210px">
          ${layerRects(172, -20)}
          <g class="lq-surf"><path class="lq-wave" d="M0 0 q10 -5 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 V10 H0 Z"/></g>
        </g></g>
        <rect x="40" y="44" width="7" height="160" rx="3" fill="#fff" opacity=".5"/>
      </g>
      <path d="M36 40 V150 L60 226 Q66 238 72 226 L96 150 V40" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>
      <g class="lq-ticks"></g>
      <line class="lq-target" x1="34" x2="98" stroke="var(--g2)" stroke-width="1.5" stroke-dasharray="4 3"/>
      <g class="lq-pour" style="opacity:0"><path class="lq-tip" d="M59 -40 H73 L68 140 H64 Z" fill="#fff" fill-opacity=".85" stroke="var(--muted)" stroke-width="1.5"/><circle class="lq-drop" cx="66" cy="144" r="4.5"/></g>
    </svg>`;
    const svg = host.firstElementChild, rects = svg.querySelectorAll(".lq-layer"), surf = svg.querySelector(".lq-surf"), wave = svg.querySelector(".lq-wave");
    let capV = opts.capV || 500, lastTop = BOT;
    const yOf = v => BOT - Math.min(v, capV * 1.05) * (BOT - TOP) / capV;
    const drawTicks = () => {
      const step = capV / 5;
      svg.querySelector(".lq-ticks").innerHTML = [1, 2, 3, 4, 5].map(k => { const y = yOf(k * step); return `<line x1="88" x2="96" y1="${y}" y2="${y}" stroke="var(--muted)" stroke-width="1.5"/><text x="100" y="${y + 3.5}" font-size="10" font-family="IBM Plex Mono, monospace" fill="var(--muted)">${+(k * step).toPrecision(3)}</text>`; }).join("");
    };
    drawTicks();
    return {
      svg,
      update({ layers = [], target = 0, cap } = {}) {
        if (cap && cap !== capV) { capV = cap; drawTicks(); }
        let acc = 0;
        rects.forEach((r, i) => {
          const L = layers[i];
          if (!L) { r.style.opacity = "0"; r.setAttribute("y", yOf(acc)); r.setAttribute("height", 0); return; }
          const y0 = yOf(acc + L.v), y1 = yOf(acc); acc += L.v;
          r.style.opacity = "1"; r.setAttribute("fill", L.color); r.setAttribute("y", y0.toFixed(1)); r.setAttribute("height", Math.max(0, y1 - y0).toFixed(1));
        });
        lastTop = yOf(acc);
        surf.style.transform = `translateY(${lastTop.toFixed(1)}px)`;
        wave.setAttribute("fill", layers.length ? layers[layers.length - 1].color : "transparent");
        const t = svg.querySelector(".lq-target"); t.setAttribute("y1", yOf(target)); t.setAttribute("y2", yOf(target)); t.style.opacity = target > 0 ? "1" : "0";
        svg.setAttribute("aria-label", `Tube holding ${+acc.toPrecision(3)} of ${+target.toPrecision(3)} µL`);
      },
      pour(color) {
        if (reduced()) return;
        const g = svg.querySelector(".lq-pour"), tipEnd = Math.max(70, lastTop - 26);
        g.querySelector(".lq-tip").setAttribute("d", `M59 -40 H73 L68 ${tipEnd} H64 Z`);
        const d = g.querySelector(".lq-drop"); d.setAttribute("cy", tipEnd + 4); d.setAttribute("fill", color); d.style.setProperty("--fall", Math.max(0, lastTop - tipEnd - 6) + "px");
        g.style.opacity = "1"; replay(g, "lq-pouring");
        replay(svg.querySelector(".lq-splash"), "lq-splashing");
        setTimeout(() => { if (g.isConnected) g.style.opacity = "0"; }, 1350);
      }
    };
  }

  /* Media bottle. update({ layers:[{v,color}], capV, mixed, blend }) ; pour(color) ; swirl() */
  function mountBottle(host, opts = {}) {
    const id = "lqb" + ++uid, BOT = 250, SPAN = 140;
    host.innerHTML = `<svg class="lq" viewBox="0 0 170 262" role="img" aria-label="Bottle">
      <defs><clipPath id="${id}"><path d="M66 60 H104 V78 Q104 92 124 104 Q144 116 144 140 V236 Q144 250 130 250 H40 Q26 250 26 236 V140 Q26 116 46 104 Q66 92 66 78 Z"/></clipPath></defs>
      <rect class="lq-stream" x="81" y="30" width="8" height="10" rx="4" style="opacity:0"/>
      <g clip-path="url(#${id})">
        <rect x="20" y="50" width="130" height="210" class="lq-glass"/>
        <g class="lq-idle" style="transform-origin:85px 225px"><g class="lq-splash" style="transform-origin:85px 225px">
          ${layerRects(190, -10)}
          <g class="lq-surf"><path class="lq-wave" d="M-10 0 q7.5 -4 15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 t15 0 V12 H-10 Z"/></g>
        </g></g>
        <rect x="36" y="112" width="9" height="124" rx="4.5" fill="#fff" opacity=".45"/>
      </g>
      <path d="M66 60 V78 Q66 92 46 104 Q26 116 26 140 V236 Q26 250 40 250 H130 Q144 250 144 236 V140 Q144 116 124 104 Q104 92 104 78 V60" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>
      <rect class="lq-bcap" x="58" y="26" width="54" height="34" rx="6" stroke="var(--ink)" stroke-width="2.5"/>
      <path d="M66 34 V52 M74 34 V52 M82 34 V52 M90 34 V52 M98 34 V52 M106 34 V52" stroke="var(--ink)" stroke-opacity=".25" stroke-width="2"/>
      <g class="lq-ticks"></g>
    </svg>`;
    const svg = host.firstElementChild, rects = svg.querySelectorAll(".lq-layer"), surf = svg.querySelector(".lq-surf"), wave = svg.querySelector(".lq-wave");
    let capV = 0, lastTop = BOT;
    const setCap = v => {
      capV = v; const yOf = x => BOT - Math.min(x, capV * 1.02) * SPAN / capV, step = capV / 5;
      svg.querySelector(".lq-ticks").innerHTML = [1, 2, 3, 4, 5].map(k => { const y = yOf(k * step); return `<line x1="130" x2="144" y1="${y}" y2="${y}" stroke="var(--muted)" stroke-width="1.5"/><text x="148" y="${y + 3.5}" font-size="10" font-family="IBM Plex Mono, monospace" fill="var(--muted)">${+(k * step).toPrecision(3)}</text>`; }).join("");
    };
    const yOf = x => BOT - Math.min(x, capV * 1.02) * SPAN / capV;
    return {
      svg,
      update({ layers = [], total = 0, unit = "mL", mixed = false, blend = "#F1A08F", capColor } = {}) {
        const want = niceCap(total);
        if (want !== capV) setCap(want);
        let acc = 0;
        rects.forEach((r, i) => {
          const L = layers[i];
          if (!L) { r.style.opacity = "0"; r.setAttribute("height", 0); return; }
          const y0 = yOf(acc + L.v), y1 = yOf(acc); acc += L.v;
          r.style.opacity = "1"; r.setAttribute("fill", mixed ? blend : L.color); r.setAttribute("y", y0.toFixed(1)); r.setAttribute("height", Math.max(0, y1 - y0).toFixed(1));
        });
        lastTop = yOf(acc);
        surf.style.transform = `translateY(${lastTop.toFixed(1)}px)`;
        wave.setAttribute("fill", layers.length ? (mixed ? blend : layers[layers.length - 1].color) : "transparent");
        if (capColor) svg.querySelector(".lq-bcap").setAttribute("fill", capColor);
        svg.setAttribute("aria-label", `Bottle holding ${+acc.toPrecision(3)} of ${+total.toPrecision(3)} ${unit}`);
      },
      pour(color) {
        if (reduced()) return;
        const s = svg.querySelector(".lq-stream"); s.setAttribute("fill", color); s.setAttribute("height", Math.max(10, lastTop - 30));
        replay(s, "lq-streaming"); replay(svg.querySelector(".lq-splash"), "lq-splashing");
      },
      swirl() { replay(svg.querySelector(".lq-splash"), "lq-swirling"); }
    };
  }

  // smallest of 1, 2.5, 5 × 10^k that holds the total with a little headroom
  function niceCap(total) {
    if (!(total > 0)) return 500;
    const need = total * 1.05, k = Math.floor(Math.log10(need));
    for (const m of [1, 2.5, 5, 10]) if (m * Math.pow(10, k) >= need) return m * Math.pow(10, k);
    return 10 * Math.pow(10, k);
  }

  /* Serial dilution rack: n tubes, colour fading by step, droplets hopping along. Returns svg markup. */
  function rackSVG(n, labels, sub) {
    n = Math.max(1, Math.min(12, n));
    const gap = 346 / n, tubes = [], drops = [];
    for (let i = 0; i < n; i++) {
      const x = 6 + gap * i + gap / 2 - 22, a = Math.max(0.06, 0.9 - i * (0.84 / Math.max(1, n - 1)));
      const cid = "rk" + ++uid;
      tubes.push(`<g transform="translate(${x.toFixed(1)} 0)"><clipPath id="${cid}"><path d="M10 26 H34 V86 Q34 100 22 100 Q10 100 10 86 Z"/></clipPath>
        <g clip-path="url(#${cid})"><rect x="6" y="26" width="32" height="80" class="lq-glass"/><rect x="6" y="52" width="32" height="54" fill="var(--g4)" fill-opacity="${a.toFixed(2)}"/>
        <path class="lq-wave rk" d="M2 52 q3 -2.5 6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 V56 H2 Z" fill="var(--g4)" fill-opacity="${a.toFixed(2)}"/></g>
        <path d="M10 22 V86 Q10 100 22 100 Q34 100 34 86 V22" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>
        <rect x="7" y="16" width="30" height="8" rx="3" fill="color-mix(in srgb,var(--g4) 55%,var(--surface))" stroke="var(--ink)" stroke-width="1.5"/>
        <text x="22" y="134" text-anchor="middle" font-size="${n > 8 ? 9 : 11}" font-weight="600" font-family="IBM Plex Mono, monospace" fill="var(--ink)">${labels[i] || ""}</text>
        <text x="22" y="147" text-anchor="middle" font-size="${n > 8 ? 8 : 10}" font-family="IBM Plex Mono, monospace" fill="var(--muted)">${sub[i] || ""}</text></g>`);
      if (i < n - 1) drops.push(`<circle class="rk-drop" cx="${(6 + gap * i + gap / 2 + 2).toFixed(1)}" cy="22" r="4" fill="var(--g4)" style="animation-delay:${(i * 0.4).toFixed(1)}s;--hop:${gap.toFixed(1)}px"/>`);
    }
    return `<svg class="lq rack" viewBox="0 0 358 152" role="img" aria-label="${n} tube dilution series"><rect x="6" y="104" width="346" height="14" rx="5" fill="color-mix(in srgb,var(--g4) 22%,var(--surface))" stroke="var(--ink)" stroke-width="1.5"/>${tubes.join("")}${drops.join("")}</svg>`;
  }

  /* Small timer tube for timer cards. frac: 0..1 left. The liquid rect carries data-tube for the 1 s ticker. */
  function timerTubeSVG(tid, frac, running) {
    const cid = "tt" + ++uid, y = tubeY(frac);
    return `<svg class="lq ttube" width="40" height="104" viewBox="0 0 40 104" aria-hidden="true">
      <clipPath id="${cid}"><path d="M8 14 H32 V76 L23 98 Q20 103 17 98 L8 76 Z"/></clipPath>
      <rect x="5" y="4" width="30" height="11" rx="3" fill="var(--c)" stroke="var(--ink)" stroke-width="2"/>
      <g clip-path="url(#${cid})"><rect x="0" y="10" width="40" height="100" class="lq-glass"/>
        <rect class="tt-liq" data-tube="${tid}" x="0" width="40" y="${y}" height="${106 - y}" fill="var(--c)" fill-opacity=".72"/>
        <g class="tt-surf" data-tubesurf="${tid}" style="transform:translateY(${y}px)"><path class="${running ? "lq-wave tt" : ""}" d="M-16 0 q4 -3 8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 V4 H-16 Z" fill="var(--c)"/></g>
        <rect x="11" y="18" width="4" height="58" rx="2" fill="#fff" opacity=".5"/></g>
      <path d="M8 14 V76 L17 98 Q20 103 23 98 L32 76 V14" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  const tubeY = frac => +(100 - Math.max(0, Math.min(1, frac)) * 82).toFixed(1);
  function setTimerTube(tid, frac) {
    const y = tubeY(frac);
    document.querySelectorAll(`[data-tube="${tid}"]`).forEach(r => { r.setAttribute("y", y); r.setAttribute("height", 106 - y); });
    document.querySelectorAll(`[data-tubesurf="${tid}"]`).forEach(g => (g.style.transform = `translateY(${y}px)`));
  }

  /* T25 flask seen from above; cells settle on the floor as confluence rises. update(pct) */
  const SITES = (() => { const out = []; let seed = 7; const r = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let row = 0; row < 8; row++) for (let col = 0; col < 15; col++) out.push({ x: 26 + col * 14.6 + (r() - .5) * 7, y: 32 + row * 14.6 + (r() - .5) * 7, rx: 6 + r() * 2.2, ry: 4.4 + r() * 2, o: r() });
    return out.sort((a, b) => a.o - b.o); })();
  function mountFlask(host) {
    const id = "fl" + ++uid;
    host.innerHTML = `<svg class="lq" viewBox="0 0 334 170" role="img" aria-label="Flask">
      <defs><clipPath id="${id}"><rect x="14" y="22" width="232" height="126" rx="16"/></clipPath>
      <linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <path d="M246 62 L282 52 V118 L246 108 Z" class="lq-glass" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="282" y="48" width="38" height="74" rx="8" fill="var(--g6)" stroke="var(--ink)" stroke-width="2.5"/>
      <g clip-path="url(#${id})"><rect x="0" y="0" width="260" height="170" class="lq-glass"/>
        <g class="fl-slosh"><rect x="-10" y="30" width="280" height="140" fill="#F3A0B4" fill-opacity=".5"/></g>
        <g class="fl-cells"></g><rect class="fl-sheen" x="0" y="22" width="90" height="126" fill="url(#${id}s)"/></g>
      <rect x="14" y="22" width="232" height="126" rx="16" fill="none" stroke="var(--ink)" stroke-width="2.5"/>
      <text x="28" y="164" font-size="11" font-family="IBM Plex Mono, monospace" fill="var(--muted)">T25 flask</text></svg>`;
    const svg = host.firstElementChild, g = svg.querySelector(".fl-cells");
    let shown = 0;
    return {
      update(pct) {
        const n = Math.round(SITES.length * Math.max(0, Math.min(100, pct)) / 100);
        const start = shown;
        while (shown < n) { const c = SITES[shown], e = document.createElementNS(NS, "ellipse");
          e.setAttribute("cx", c.x.toFixed(1)); e.setAttribute("cy", c.y.toFixed(1)); e.setAttribute("rx", c.rx.toFixed(1)); e.setAttribute("ry", c.ry.toFixed(1));
          e.setAttribute("class", "fl-cell"); e.style.animationDelay = Math.min(300, (shown - start) * 6) + "ms"; g.appendChild(e); shown++; }
        while (shown > n) { g.lastChild.remove(); shown--; }
        svg.setAttribute("aria-label", `Flask about ${Math.round(pct)}% confluent`);
      }
    };
  }

  window.BSVis = { mountTube, mountBottle, rackSVG, timerTubeSVG, setTimerTube, mountFlask };
})();

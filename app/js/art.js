/* BenchSide's shaded drawings, one per tool, in the manner of the cell culture flask: thin dark outline, light from the top left, glass, shine and a soft shadow.
   Used on the Tools tiles and on every empty screen. Boards write an empty <svg data-art="plates">; js/boards.js fills it in. 120 x 100 grid. */
(() => {
  "use strict";
  const K = "#24323F", n = x => +x.toFixed(2);
  let P = "", D = "";
  const lin = (id, stops, d = "v") => { const [x1, y1, x2, y2] = d === "v" ? [0, 0, 0, 1] : d === "h" ? [0, 0, 1, 0] : [0, 0, 1, 1]; D += `<linearGradient id="${P}${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map((s, i) => `<stop offset="${s[1] != null && Array.isArray(s) ? s[1] : n(i / (stops.length - 1))}" stop-color="${Array.isArray(s) ? s[0] : s}"${Array.isArray(s) && s[2] != null ? ` stop-opacity="${s[2]}"` : ""}/>`).join("")}</linearGradient>`; return `url(#${P}${id})`; };
  const rad = (id, stops, cx = .35, cy = .3, r = .75) => { D += `<radialGradient id="${P}${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map((s, i) => `<stop offset="${n(i / (stops.length - 1))}" stop-color="${s}"/>`).join("")}</radialGradient>`; return `url(#${P}${id})`; };
  const p = (d, f = "none", s = K, w = 1.6, x = "") => `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${x}/>`;
  const c = (x, y, r, f, s = "none", w = 1.4, e = "") => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}" ${e}/>`;
  const el = (x, y, rx, ry, f, s = "none", w = 1.6, e = "") => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${rx}" ry="${ry}" fill="${f}" stroke="${s}" stroke-width="${w}" ${e}/>`;
  const r = (x, y, w, h, q, f, s = K, sw = 1.6, e = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${q}" fill="${f}" stroke="${s}" stroke-width="${sw}" ${e}/>`;
  const t = (x, y, txt, size, f = K, e = "") => `<text x="${x}" y="${y}" font-family="Figtree,system-ui,sans-serif" font-weight="700" font-size="${size}" fill="${f}" text-anchor="middle" ${e}>${txt}</text>`;
  const ground = (x = 60, w = 42, y = 93) => el(x, y, w, 4.2, "#16201C", "none", 0, 'opacity=".13"');
  const shine = (d, w = 3, o = .7) => p(d, "none", "#FFFFFF", w, `opacity="${o}"`);
  const g = (tr, body) => `<g transform="${tr}">${body}</g>`;
  const ball = (id, x, y, q, a, b, d) => c(x, y, q, rad(id, [a, b, d]), K, 1.4) + el(x - q * .32, y - q * .4, n(q * .3), n(q * .2), "#FFFFFF", "none", 0, `opacity=".75" transform="rotate(-30 ${n(x - q * .32)} ${n(y - q * .4)})"`);
  const loupe = (x, y, q, inside) => { D += `<clipPath id="${P}lp"><circle cx="${x}" cy="${y}" r="${q}"/></clipPath>`; return p(`M${n(x + q * .74)} ${n(y + q * .74)}l12 11`, "none", K, 8) + p(`M${n(x + q * .74 + 2)} ${n(y + q * .74 + 2)}l10 9`, "none", "#5B6F8F", 5) + c(x, y, q, "#FFFFFF") + `<g clip-path="url(#${P}lp)">${inside}</g>` + c(x, y, q, "none", K, 4.6) + c(x, y, q, "none", "#C9D6E2", 2) + shine(`M${n(x - q * .68)} ${n(y - q * .1)}a${n(q * .7)} ${n(q * .7)} 0 0 1 ${n(q * .5)} ${n(-q * .55)}`, 2.6, .85); };
  // an upright glass tube, open at the top; level is where the liquid starts
  const tube = (id, x, y, w, h, level, a, b) => { const q = w / 2, body = `M${x} ${y}v${n(h - q)}a${q} ${q} 0 0 0 ${w} 0V${y}z`; D += `<clipPath id="${P}${id}c"><path d="${body}"/></clipPath>`;
    return p(body, lin(id + "g", [["#F4FAFD", 0], ["#FFFFFF", .4], ["#D5E3EC", 1]], "h"), "none", 0) + `<g clip-path="url(#${P}${id}c)">${r(x, level, w, 100, 0, lin(id + "l", [a, b], "h"), "none", 0)}${el(x + q, level, q, 1.8, a, "none", 0, 'opacity=".95"')}${el(x + q, level, q, 1.8, "#FFFFFF", "none", 0, 'opacity=".35"')}</g>` + p(body) + shine(`M${n(x + w * .27)} ${y + 6}v${n(h - q - 12)}`, 1.8, .85) + r(x - 1.6, y - 3, w + 3.2, 4.2, 2, "#EAF2F7", K, 1.5); };
  const paper = (id, x, y, w, h, q = 5) => r(x + 2, y + 2.6, w, h, q, "#16201C", "none", 0, 'opacity=".12"') + r(x, y, w, h, q, lin(id, ["#FFFFFF", "#EEF2F3"]), K, 1.7);
  const pen = (tr, a, b) => g(tr, p("M-3.500 0h7v34l-3.500 7-3.500-7z", lin("pen", [a, "#FFFFFF", a, b], "h")) + p("M-3.500 34h7l-3.500 7z", "#F1D9B4") + p("M-1.100 38.800h2.200l-1.100 2.200z", K, K, .8) + r(-3.5, -6, 7, 6.500, 2, "#E9A9A0") + p("M-3.500 3h7", "none", K, 1.2));

  const A = {
    plates() {
      const mx = "matrix(1 0 -.34 .62 31 21)", cols = [["#F0A3C2", "#D45B8E"], ["#F0A3C2", "#D45B8E"], ["#F8D27E", "#DE9A1E"], ["#A7DDB6", "#3E9B5C"], ["#9CCDEB", "#2F7FB0"], ["#EEF3F6", "#CFDCE4"]], h = 66, w = 84;
      const X = (x, y) => n(x - .34 * y + 31), Y = y => n(.62 * y + 21);
      let o = ground(60, 50, 82) + p(`M${X(3, h)} ${Y(h)}L${X(w - 3, h)} ${Y(h)}L${X(w, h - 5)} ${Y(h - 5)}L${X(w, 5)} ${Y(5)}V${Y(5) + 11}L${X(w, h - 5)} ${Y(h - 5) + 13}L${X(w - 3, h)} ${Y(h) + 13}H${X(3, h)}q-3.500 0-3.500-3.500V${Y(h) - 4}z`, lin("sk", ["#DDE8EF", "#A9BDCB"])) + p(`M${X(0, h) - 1} ${Y(h) + 7.500}H${X(w, h) + 1}`, "none", K, 1, 'opacity=".35"');
      let q = r(0, 0, w, h, 7, lin("top", ["#FFFFFF", "#E3EDF3"], "d"), K, 1.7, 'vector-effect="non-scaling-stroke"') + r(3.500, 3.500, w - 7, h - 7, 5, "none", "#A9BDCB", 1, 'vector-effect="non-scaling-stroke"');
      for (let i = 0; i < 6; i++) { const k = rad("w" + i, [cols[i][0], cols[i][1]], .35, .3, .9); for (let j = 0; j < 4; j++) { const x = 12 + i * 12, y = 12 + j * 14; q += c(x, y, 5.300, "#8FA5B5", K, 1.1, 'vector-effect="non-scaling-stroke"') + c(x + .4, y + .9, 4.300, k) + el(x - 1.300, y - .9, 1.600, 1, "#FFFFFF", "none", 0, 'opacity=".8"'); } }
      return o + g(mx, q);
    },
    cells() {
      const mx = "matrix(1 0 -.34 .56 26 26)";
      let q = r(0, 0, 90, 46, 4, lin("gl", ["#F6FCFE", "#CFE3EE"], "d"), K, 1.700, 'vector-effect="non-scaling-stroke"') + r(27, 0, 4, 46, 0, "#B9D2DF", "none") + r(59, 0, 4, 46, 0, "#B9D2DF", "none") + r(21, 5, 48, 36, 3, "#FFFFFF", "#7E9BAC", 1, 'opacity=".55" vector-effect="non-scaling-stroke"') + r(36, 10, 18, 26, 1, "#DDF1E3", "#3E9B5C", 1.200, 'vector-effect="non-scaling-stroke"') + p("M42 10v26M48 10v26M36 18.700h18M36 27.300h18", "none", "#3E9B5C", .9, 'vector-effect="non-scaling-stroke"');
      let grid = r(48, 20, 60, 70, 0, "#F0FAF3", "none"); [56, 67, 78, 89, 100].forEach(x => { grid += p(`M${x} 20v70`, "none", "#6DB885", 1); }); [30, 41, 52, 63, 74, 85].forEach(y => { grid += p(`M48 ${y}h60`, "none", "#6DB885", 1); });
      const cell = (i, x, y, dead) => ball("c" + i, x, y, 4.600, dead ? "#A9C6F2" : "#FFFFFF", dead ? "#4A78C9" : "#FBE3A6", dead ? "#2A4F96" : "#DFA93A");
      grid += cell(0, 69, 47) + cell(1, 82, 42) + cell(2, 75, 60, 1) + cell(3, 90, 56) + cell(4, 84, 70) + cell(5, 65, 62);
      return ground(58, 48, 91) + p("M10.500 51.800L101 51.800L116 26.500V31.500L101 57.500H10.500z", "#A8C2D0") + g(mx, q) + loupe(78, 55, 22.500, grid);
    },
    blood() {
      const rbc = (x, y, q = 6) => el(x, y, q, n(q * .92), rad("rb", ["#F9A9A4", "#E4605C", "#C23A3C"], .5, .5, .6), "#9E2C33", 1) + el(x, y, n(q * .42), n(q * .36), "#FBC4BE", "none", 0, 'opacity=".9"');
      let s = r(46, 26, 66, 66, 0, "#FFF3F1", "none") + rbc(64, 48) + rbc(74, 72) + rbc(94, 46) + rbc(60, 63, 5.500) + rbc(98, 62) + rbc(88, 76) + rbc(77, 38, 5);
      s += c(80, 57, 10, rad("wb", ["#F6E9FB", "#DCC0EA", "#C6A0DB"]), "#7B4A97", 1.200) + p("M75 55c-1.500-4 3.500-6 5-3 1.500-3.500 7-1.500 5.500 2.500 3 1.500 1 6.500-2.500 5.500-1 3.500-6 3-6-.5-3 .5-4.500-3-2-4.500z", "#7A3FA0", "#5A2A7C", 1);
      return ground(56, 44, 94) + g("rotate(-9 30 50)", tube("v", 21, 16, 19, 74, 44, "#D8474A", "#8E1F2B") + r(17.500, 6, 26, 15, 4, lin("cap", ["#C9A5E6", "#9A63C6", "#6E3F98"], "h")) + p("M23 9.500v8M27.500 9.500v8M32 9.500v8M36.500 9.500v8", "none", "#5A2A7C", 1, 'opacity=".55"') + r(23, 27, 15, 12, 1.500, "#FFFFFF", K, 1) + p("M25.500 31h10M25.500 34.500h6", "none", "#8FA5B5", 1.200)) + loupe(80, 56, 23.500, s);
    },
    colonies() {
      const col = (i, x, y, q) => el(x + .6, y + 1, q, n(q * .72), "#8A5A14", "none", 0, 'opacity=".3"') + el(x, y, q, n(q * .72), rad("k" + i, ["#FFFDF2", "#F6E7B8", "#D9B866"]), "#A57B24", .9) + el(x - q * .3, y - q * .28, n(q * .28), n(q * .16), "#FFFFFF", "none", 0);
      return ground(60, 50, 88) + el(74, 34, 40, 22, "#EAF4F9", K, 1.500, 'opacity=".85"') + p("M34 34v5c0 12 18 22 40 22s40-10 40-22v-5", "#CFE2EC", K, 1.500, 'opacity=".55"') + el(74, 34, 35, 18.500, "none", "#9DB8C6", 1) + shine("M44 26c6-6 16-9 26-9.500", 2.400, .9)
        + p("M8 55v13c0 11.500 21 21 47 21s47-9.500 47-21V55z", lin("sd", [["#E6C27A", 0], ["#FBEBC2", .3], ["#D9A544", 1]], "h")) + p("M8 57v11c0 11.500 21 21 47 21s47-9.500 47-21V57", "none") + el(55, 55, 47, 25, "#EEF6FA", K, 1.700) + el(55, 56, 43, 22, rad("ag", ["#FCEFC6", "#F2CF82", "#DDA945"], .4, .3, .8), "#A57B24", 1)
        + col(0, 36, 50, 5) + col(1, 52, 44, 3.400) + col(2, 66, 52, 6) + col(3, 47, 61, 4) + col(4, 78, 60, 3.600) + col(5, 61, 67, 4.600) + col(6, 30, 62, 2.800) + col(7, 82, 48, 2.800) + col(8, 41, 70, 2.600) + shine("M15 51c4-9 16-15 29-17", 2.200, .9);
    },
    gel() {
      const band = (x, y, w, q, h = 3) => r(x - 1.5, y - 1.5, w + 3, h + 3, 3, q, "none", 0, 'opacity=".28"') + r(x, y, w, h, 1.5, q, "none", 0) + r(x + 1, y + .5, w - 2, .9, .5, "#FFFFFF", "none", 0, 'opacity=".65"');
      let q = r(24, 9, 76, 80, 6, "#10183A", "none", 0, 'opacity=".22" transform="translate(3 4)"') + r(22, 8, 76, 80, 6, lin("sl", ["#3B4C9B", "#25306F", "#1A2250"], "d"), K, 1.8) + r(25.500, 11.500, 69, 73, 4, "none", "#7E8FDB", 1, 'opacity=".55"');
      [31, 47, 63, 79].forEach(x => { q += r(x, 15, 12, 4, 1, "#0D1433", "#8C9BE0", .8); });
      [27, 34, 40, 48, 57, 67, 77].forEach((y, i) => { q += band(32, y, 10, "#FFD166", i === 3 ? 4 : 2.6); });
      q += band(48, 42, 10, "#FF8FB8") + band(64, 42, 10, "#FF8FB8") + band(64, 62, 10, "#FF8FB8") + band(80, 52, 10, "#8FF0C6") + band(80, 71, 10, "#8FF0C6", 2.500) + shine("M28 14.500l14-1", 1.500, .35);
      return ground(60, 42, 94) + g("rotate(-5 60 50)", q);
    },
    measure() {
      let ph = r(20, 8, 76, 66, 4, "#16201C", "none", 0, 'opacity=".14" transform="translate(2.500 3)"') + r(18, 7, 76, 66, 4, "#FFFFFF", K, 1.7) + r(23, 12, 66, 56, 2, lin("sk", ["#CDEBF3", "#EAF6EC"]), "#8FA5B5", 1);
      ph += p("M37 62c-6-20 6-40 38-43 3 28-14 46-38 43z", lin("lf", ["#8AD07F", "#4FA85A", "#2D7A43"], "d"), "#1F5A33", 1.500) + p("M31 67c8-14 20-28 38-42M47 50l-2-14M56 41l-1-12M46 51l16-2M55 42l13-1", "none", "#DDF3D6", 1.300) + shine("M43 45c3-10 12-18 23-21", 2.200, .4);
      let ru = r(0, 0, 98, 19, 3, "#16201C", "none", 0, 'opacity=".18" transform="translate(1.500 3)"') + r(0, 0, 98, 19, 3, lin("ru", ["#FFE59A", "#F3BE3D", "#D99A17"]), K, 1.7) + shine("M4 3h90", 1.200, .7);
      for (let i = 0; i < 17; i++) ru += p(`M${n(5.500 + i * 5.400)} 0v${i % 4 ? 5 : 9}`, "none", K, i % 4 ? 1 : 1.500);
      return ground(60, 48, 95) + g("rotate(-4 60 40)", ph) + g("translate(9 72) rotate(-6)", ru);
    },
    curve() {
      let q = paper("cp", 13, 9, 94, 76, 7) + r(17, 13, 86, 7, 3, "#DCE6F6", "none", 0);
      [38, 51, 64].forEach(y => { q += p(`M27 ${y}h72`, "none", "#D9E1E8", 1); }); [45, 63, 81].forEach(x => { q += p(`M${x} 26v50`, "none", "#D9E1E8", 1); });
      q += p("M27 25v51h73", "none", K, 2.200) + p("M31 71c24-2 22-40 64-43v7c-34 4-32 40-64 41z", "#8FB0E8", "none", 0, 'opacity=".35"') + p("M31 73c25-1 24-40 64-42", "none", "#2F55A4", 3.200) + p("M27 47h31.500v29", "none", "#D98A12", 1.900, 'stroke-dasharray="3.500 3.500"');
      [[33, 72.500], [45, 66], [70, 38.500], [83, 33.500], [94, 31]].forEach(([x, y], i) => { q += p(`M${x} ${y - 6}v12M${x - 2} ${y - 6}h4M${x - 2} ${y + 6}h4`, "none", "#1D3B7A", 1.100) + ball("p" + i, x, y, 3.700, "#A9C6F7", "#4A78C9", "#1D3B7A"); });
      return ground(60, 44, 93) + q + ball("u", 58.500, 48.500, 5, "#FFE3AE", "#F0A52E", "#B8690B");
    },
    mix() {
      const body = "M27 33h30v24l-9.500 27.500a6 6 0 0 1-11 0L27 57z"; D += `<clipPath id="${P}b"><path d="${body}"/></clipPath>`;
      let q = p(body, lin("g", [["#F2F9FC", 0], ["#FFFFFF", .4], ["#CFE0EA", 1]], "h"), "none", 0) + `<g clip-path="url(#${P}b)">${r(20, 68, 50, 30, 0, lin("l1", ["#F4A26E", "#C1532C"], "h"), "none", 0)}${r(20, 57, 50, 11.500, 0, lin("l2", ["#FBD68A", "#DE9A1E"], "h"), "none", 0)}${r(20, 48, 50, 9.500, 0, lin("l3", ["#A9DCEE", "#3E9FC4"], "h"), "none", 0)}${el(42, 48, 17, 2.200, "#D8F1F9", "none", 0)}</g>` + p(body) + p("M50 60h5M51.500 53h5M47 67h5", "none", K, 1.200, 'opacity=".55"') + shine("M31.500 38v19l5 16", 2.600, .85);
      q += r(23, 27, 38, 7.500, 3, lin("rm", ["#FFFFFF", "#C9DAE4"])) + p("M24 30c-6 0-8-3-8-8", "none", K, 4.500) + p("M24 30c-6 0-8-3-8-8", "none", "#DCE8EF", 1.800) + g("rotate(16 16 22)", r(12, -4, 8, 29, 3, lin("ld", ["#FFFFFF", "#C9DAE4"], "h")) + r(20, 0, 5.500, 20, 2, "#E6F0F5"));
      const tip = p("M-7 0h14l-1.500 14-3.500 21h-4l-3.500-21z", lin("tp", ["#FFF1C2", "#FFFFFF", "#EBC766"], "h")) + p("M-3.400 21h6.800l-1.900 13h-3z", "#3E9FC4", "none", 0, 'opacity=".85"') + r(-9, -10, 18, 11, 2.500, lin("pp", ["#7A8DA3", "#C6D2DE", "#56687D"], "h"));
      return ground(54, 32, 93) + g("translate(11 7) scale(.93) rotate(4 42 60)", q) + g("translate(95 17) rotate(18)", tip) + p("M85.500 62c2.600 3.200 5 5.800 5 9a5 5 0 0 1-10 0c0-3.200 2.400-5.800 5-9z", rad("dr", ["#C6ECF8", "#5DB7D6", "#2A87AB"]), K, 1.400) + el(83.700, 70, 1.200, 1.900, "#FFFFFF", "none", 0, 'opacity=".85"');
    },
    buffer() {
      const body = "M50 24v8c0 4-17 7-17 19v32a6 6 0 0 0 6 6h42a6 6 0 0 0 6-6V51c0-12-17-15-17-19v-8z"; D += `<clipPath id="${P}b"><path d="${body}"/></clipPath>`;
      return ground(60, 36, 94) + p(body, lin("g", [["#EDF6FA", 0], ["#FFFFFF", .35], ["#CADCE7", 1]], "h"), "none", 0) + `<g clip-path="url(#${P}b)">${r(25, 53, 70, 45, 0, lin("lq", [["#7FCBE0", 0], ["#A5DEEC", .3], ["#3E97B5", 1]], "h"), "none", 0)}${el(60, 53, 27, 3.400, "#CDEFF7", "none", 0)}${c(45, 84, 1.500, "#FFFFFF", "none", 0, 'opacity=".7"')}${c(76, 74, 1.200, "#FFFFFF", "none", 0, 'opacity=".7"')}</g>` + p(body)
        + r(41, 58, 32, 22, 2.500, "#FFFFFF", K, 1.300) + r(41, 58, 32, 6, 2.500, "#8C5BB5", K, 1.300) + p("M45.500 69h22M45.500 73.500h15", "none", "#8FA5B5", 1.700) + p("M79 60h5M80.500 67h3.500M79 74h5M80.500 81h3.500", "none", "#FFFFFF", 1.500) + shine("M38.500 54v27", 3, .8) + r(46, 20, 28, 5.500, 2, "#3A5FA8") + r(44, 5, 32, 16, 4, lin("cp", ["#8FB4EE", "#3F6FC4", "#24478C"], "h")) + p("M50 8.500v9M55 8.500v9M60 8.500v9M65 8.500v9M70 8.500v9", "none", "#1D3B7A", 1.100, 'opacity=".6"');
    },
    dilution() {
      const T = (i, x, a, b) => tube("t" + i, x, 14, 17, 74, 38, a, b);
      return ground(60, 48, 95) + T(0, 17, "#3F8FD0", "#1B4F85") + T(1, 40, "#7DB9E6", "#3C82B8") + T(2, 63, "#B4D8F1", "#7FB2D8") + T(3, 86, "#DDEEF9", "#B7D5EA") + r(9, 50, 102, 13, 4, "#16201C", "none", 0, 'opacity=".15" transform="translate(0 3)"') + r(9, 50, 102, 13, 4, lin("rk", ["#FFFFFF", "#D9E3E9", "#B2C3CE"]), K, 1.700) + [25.500, 48.500, 71.500].map(x => p(`M${x + 8.500} 56.500h5.500m-2.300-2.300l2.300 2.300-2.300 2.300`, "none", "#2F7FB0", 1.900)).join("");
    },
    molarity() {
      return ground(60, 48, 93) + p("M18 90l6-28a5 5 0 0 1 5-4h62a5 5 0 0 1 5 4l6 28z", lin("bs", ["#FFFFFF", "#D6E1E7", "#A9BBC6"])) + r(12, 86, 96, 6.500, 3, "#8FA5B5") + r(33, 66, 40, 15, 3, lin("lc", ["#D8F3D0", "#A9DDA4"]), K, 1.500) + t(53, 78, "0.584", 12.500, "#1F4A2B") + c(82, 73.500, 4, rad("b1", ["#BFE9C8", "#3E9B5C", "#236B3B"]), K, 1.200) + c(92, 73.500, 3.400, rad("b2", ["#FFE0A8", "#E9A52E", "#A86A0B"]), K, 1.200)
        + r(55, 50, 10, 9, 1, "#8FA5B5", K, 1.500) + el(60, 50, 33, 6.500, lin("pn", ["#F4F8FA", "#B9C9D3"]), K, 1.700) + el(60, 48.800, 27, 4.300, "#DCE6EC", "#9DB0BD", 1) + p("M36 34h48l-7 13.500a4 4 0 0 1-3.500 2h-27a4 4 0 0 1-3.500-2z", lin("bt", ["#FFFFFF", "#DDE8EE"], "h"), K, 1.500) + p("M42 34.500c6-3 8-13 18-15 10 2 12 12 18 15z", rad("pw", ["#FFFFFF", "#EEF7F0", "#BFDCC8"], .4, .2, .9), "#6C8F78", 1.300) + [[54, 28], [62, 25], [67, 31], [58, 32], [49, 32]].map(([x, y]) => c(x, y, .9, "#8DB69B")).join("");
    },
    convert() {
      const bk = "M66 47v36a6 6 0 0 0 6 6h28a6 6 0 0 0 6-6V47z", cy = "M22 28h18v55H22z";
      return ground(60, 50, 94) + p("M14 91l6-8h22l6 8z", lin("ft", ["#FFFFFF", "#B9C9D3"])) + p(cy, lin("cg", [["#EFF7FB", 0], ["#FFFFFF", .4], ["#CBDCE6", 1]], "h"), "none", 0) + r(22, 50, 18, 33, 0, lin("cl", ["#FFD27A", "#E0901A"], "h"), "none", 0) + el(31, 50, 9, 1.900, "#FFE8B5", "none", 0) + p(cy) + p("M32.500 36h7M35 43h4.500M32.500 57h7M35 64h4.500M32.500 71h7", "none", K, 1.300) + shine("M25.500 33v46", 2, .85) + p("M18.500 28h25l-2-4h-21z", "#EAF2F7")
        + p(bk, lin("bg", [["#EFF7FB", 0], ["#FFFFFF", .4], ["#CBDCE6", 1]], "h"), "none", 0) + p("M66 63h40v20a6 6 0 0 1-6 6H72a6 6 0 0 1-6-6z", lin("bl", ["#FFD27A", "#E0901A"], "h"), "none", 0) + el(86, 63, 20, 2.800, "#FFE8B5", "none", 0) + p(bk) + p("M62 47h46", "none", K, 3) + p("M62 47h46", "none", "#EAF2F7", 1) + p("M94 56h11M98 69h7M94 76h11", "none", K, 1.300) + shine("M70.500 52v30", 2.300, .85)
        + p("M36 17c6-11 40-14 49 8", "none", K, 6.500) + p("M36 17c6-11 40-14 49 8", "none", "#6F8FC4", 3.600) + p("M77 25.500l16.500-3.500L87.500 38z", "#6F8FC4", K, 1.600);
    },
    aa() {
      const st = (x1, y1, x2, y2) => p(`M${x1} ${y1}L${x2} ${y2}`, "none", K, 7.500) + p(`M${x1} ${y1}L${x2} ${y2}`, "none", "#B9C6D0", 4.600), db = p("M82 52L103 37M85.500 57L106 42", "none", K, 5.400) + p("M82 52L103 37M85.500 57L106 42", "none", "#B9C6D0", 2.800);
const H = (i, x, y) => ball("h" + i, x, y, 5, "#FFFFFF", "#EEF2F5", "#B4C2CC"), C3 = ["#A7B4BE", "#62727F", "#36434D"];
      return ground(60, 44, 95) + st(24, 60, 52, 48) + st(52, 48, 82, 56) + st(52, 48, 48, 23) + db + st(82, 56, 86, 79) + st(86, 79, 101, 86) + st(24, 60, 11, 48) + st(24, 60, 18, 78) + st(48, 23, 32, 19) + st(48, 23, 44, 8) + st(48, 23, 64, 14) + st(52, 48, 56, 68)
        + H(1, 10, 47) + H(2, 17, 79) + H(3, 31, 19) + H(4, 43, 7) + H(5, 65, 13) + H(6, 57, 69) + H(7, 103, 87) + ball("m", 48, 24, 9.500, ...C3) + ball("n", 25, 60, 10, "#B4D3FA", "#4C84D8", "#23509A") + ball("c1", 52, 48, 10, ...C3) + ball("c2", 83, 56, 10, ...C3) + ball("o1", 105, 39, 10, "#FFB9B0", "#E2564C", "#A12A26") + ball("o2", 87, 80, 10, "#FFB9B0", "#E2564C", "#A12A26");
    },
    codon() {
      const Q = [["#F7A8B8", "#E2627F"], ["#FBD27E", "#EDA832"], ["#A5DDB1", "#54B06C"], ["#A9CDF3", "#5590D6"]], arc = (a, b, q1, q2) => { const f = (x, q) => [n(60 + q * Math.cos(x)), n(48 + q * Math.sin(x))], [ax, ay] = f(a, q2), [bx, by] = f(b, q2), [cx, cy] = f(b, q1), [dx, dy] = f(a, q1); return `M${ax} ${ay}A${q2} ${q2} 0 0 1 ${bx} ${by}L${cx} ${cy}A${q1} ${q1} 0 0 0 ${dx} ${dy}z`; };
      let q = c(62, 51, 41, "#16201C", "none", 0, 'opacity=".14"') + c(60, 48, 41, "#FFFFFF", K, 2);
      for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * Math.PI / 8; q += p(arc(a, a + Math.PI / 8, 26, 39), Q[i >> 2][i % 2], "#FFFFFF", 1.100); }
      for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + i * Math.PI / 2; q += p(arc(a, a + Math.PI / 2, 11, 25), Q[i][1], "#FFFFFF", 1.400) + t(n(60 + 18 * Math.cos(a + Math.PI / 4)), n(52 + 18 * Math.sin(a + Math.PI / 4)), "GACU"[i], 12, "#FFFFFF"); }
      D += `<radialGradient id="${P}sh" cx=".35" cy=".28" r=".8"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".45"/><stop offset=".55" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#16201C" stop-opacity=".18"/></radialGradient>`;
      return ground(60, 36, 95) + q + c(60, 48, 41, `url(#${P}sh)`, K, 2) + c(60, 48, 10, rad("hb", ["#FFFFFF", "#E9EEF2", "#B4C2CC"]), K, 1.500) + p("M60 41.500v13M56.500 48h7", "none", "#8C5BB5", 2, 'opacity="0"');
    },
    ladder() {
      const bands = [[18, 3], [25, 2.600], [32, 2.600], [41, 5.200], [51, 2.800], [62, 2.600], [76, 3]];
      let q = r(26, 7, 34, 82, 6, "#16201C", "none", 0, 'opacity=".14" transform="translate(2.500 3)"') + r(26, 7, 34, 82, 6, lin("sl", [["#D9ECF8", 0], ["#F7FCFF", .35], ["#B5D3E7", 1]], "h"), K, 1.800) + r(33, 11, 20, 3.500, 1.200, "#7FA3BA", K, .9);
      bands.forEach(([y, h]) => { q += r(30.500, y - 1.200, 25, h + 2.400, 2.500, "#5BA3D6", "none", 0, 'opacity=".4"') + r(32, y, 22, h, 1.500, lin("bd", ["#2F7FB0", "#174E78", "#2F7FB0"], "h"), "none", 0); });
      [["10 kb", 21.500], ["3 kb", 46.500], ["1 kb", 65.500], ["500", 80.500]].forEach(([l, y]) => { q += p(`M64 ${y - 2.500}h7`, "none", "currentColor", 1.800) + `<text x="75" y="${y + 1.700}" font-family="Figtree,system-ui,sans-serif" font-weight="700" font-size="11.500" fill="currentColor">${l}</text>`; });
      return ground(50, 32, 95) + q + shine("M30.500 14v68", 2, .85);
    },
    ptable() {
      const tile = (id, x, y, w, sym, no, a, b, d, rot) => g(`rotate(${rot} ${x + w / 2} ${y + w / 2})`, r(x + 2, y + 4, w, w, 7, d, K, 1.600) + r(x, y, w, w, 7, lin(id, [a, b], "d"), K, 1.700) + t(x + w / 2, y + w * .7, sym, n(w * .5)) + `<text x="${n(x + w * .12)}" y="${n(y + w * .27)}" font-family="Figtree,system-ui,sans-serif" font-weight="700" font-size="${n(w * .19)}" fill="${K}">${no}</text>` + shine(`M${x + 6} ${y + 3.200}h${n(w - 13)}`, 1.700, .75));
      return ground(60, 46, 94) + tile("a", 8, 14, 38, "H", 1, "#FFE9B8", "#F4BE4B", "#B8831A", -8) + tile("b", 76, 12, 36, "O", 8, "#FFD0CA", "#EE8A7F", "#A9463C", 8) + tile("c", 33, 28, 54, "Na", 11, "#D4F2FA", "#63BFDA", "#227A95", 0);
    },
    seqt() {
      const f = (k, i) => { const u = i / 48, x = 6 + u * 112, ph = u * Math.PI * 3.100 + .3; return [x, 50 + (k ? -1 : 1) * 23 * Math.sin(ph), Math.cos(ph) * (k ? -1 : 1)]; };
      const back = [], front = []; let rungs = ""; const cl = [["#F39AB9", "#7FC4E8"], ["#F9CC6E", "#8FD3A0"]];
      for (let i = 2; i <= 46; i += 4) { const a = f(0, i), b = f(1, i), m = (a[1] + b[1]) / 2, q = cl[(i / 4 | 0) % 2]; if (Math.abs(a[1] - b[1]) < 9) continue; rungs += p(`M${n(a[0])} ${n(a[1])}V${n(b[1])}`, "none", K, 5.600) + p(`M${n(a[0])} ${n(a[1])}V${n(m)}`, "none", q[0], 3.400, 'stroke-linecap="butt"') + p(`M${n(a[0])} ${n(m)}V${n(b[1])}`, "none", q[1], 3.400); }
      [0, 1].forEach(k => { let run = [], s = null; for (let i = 0; i <= 48; i++) { const q = f(k, i), z = q[2] > 0; if (s !== null && z !== s) { run.push(q); (s ? front : back).push([k, run]); run = [q]; } else run.push(q); s = z; } (s ? front : back).push([k, run]); });
      const strand = ([k, run], dim) => { const d = "M" + run.map(q => n(q[0]) + " " + n(q[1])).join("L"), col = k ? ["#C24A84", "#F0A3C2"] : ["#8C5BB5", "#CDB0E4"]; return p(d, "none", K, 10) + p(d, "none", dim ? (k ? "#9A3868" : "#6C4490") : col[0], 7.200) + (dim ? "" : p(d, "none", col[1], 2.200, 'transform="translate(-.8 -1.800)" opacity=".9"')); };
      return ground(60, 46, 94) + g("translate(60 47) scale(.86) rotate(-14) translate(-60 -50)", back.map(x => strand(x, 1)).join("") + rungs + front.map(x => strand(x)).join(""));
    },
    timer() {
      let q = r(54, 3, 12, 10, 2.500, lin("bt", ["#8FA5B5", "#E4ECF1", "#71889A"], "h"), K, 1.600) + g("rotate(42 60 53)", r(56, 7, 8, 8, 2, "#C1532C", K, 1.500)) + c(62, 57, 37, "#16201C", "none", 0, 'opacity=".14"') + c(60, 53, 37, lin("cs", ["#FFFFFF", "#C3D0D9", "#8296A5"], "d"), K, 1.900) + c(60, 53, 30, rad("fc", ["#FFFFFF", "#FBFCFC", "#E4EBEE"], .4, .35, .8), K, 1.500);
      q += p("M60 53V26.500a26.500 26.500 0 0 1 22.950 39.750z", lin("wd", ["#F6B195", "#DD6F47"]), "none", 0, 'opacity=".75"');
      for (let i = 0; i < 12; i++) q += g(`rotate(${i * 30} 60 53)`, p(`M60 26v${i % 3 ? 3 : 6}`, "none", K, i % 3 ? 1.300 : 2.200));
      return ground(60, 34, 95) + q + p("M60 53V31", "none", K, 3) + p("M60 53l15 8.700", "none", "#A33A18", 3) + c(60, 53, 3.800, rad("hb", ["#FFFFFF", "#8FA5B5", "#435566"]), K, 1.300) + shine("M35 45a26 26 0 0 1 12-15", 3, .9);
    },
    counter() {
      return ground(58, 36, 95) + c(93, 46, 11, "none", K, 6) + c(93, 46, 11, "none", "#C3D0D9", 3) + r(43, 3, 20, 20, 5, lin("bt", ["#7D93A5", "#E9F0F4", "#6A8092"], "h"), K, 1.700) + c(55, 58, 36, "#16201C", "none", 0, 'opacity=".14"') + c(53, 54, 36, lin("cs", ["#FFFFFF", "#CBD7DF", "#8397A6"], "d"), K, 1.900) + c(53, 54, 29.500, lin("in", ["#C8DC7A", "#8FAE2C", "#64801A"], "d"), K, 1.400)
        + r(27, 42, 52, 23, 4, "#FFFFFF", K, 1.700) + [0, 1, 2, 3].map(i => r(29.500 + i * 12, 44.500, 11, 18, 2, lin("dg", ["#D5DDE2", "#FFFFFF", "#D5DDE2"]), "#8FA5B5", .9) + t(35 + i * 12, 58.700, "0042"[i], 14.500)).join("") + shine("M26 42a30 30 0 0 1 16-16", 3, .8);
    },
    eq() {
      return ground(60, 48, 94) + r(11, 12, 100, 74, 5, "#16201C", "none", 0, 'opacity=".14" transform="translate(1 4)"') + r(10, 10, 100, 74, 5, lin("wd", ["#E7B878", "#C98A42", "#96602A"], "d"), K, 1.800) + r(16, 16, 88, 62, 2.500, lin("bd", ["#3F7A62", "#2A5A48", "#1E4336"], "d"), K, 1.400) + `<text x="45" y="56" font-family="Georgia,serif" font-style="italic" font-weight="700" font-size="27" fill="#FDF6E3" text-anchor="middle">ƒ(x)</text>` + p("M74 63V32M74 63h23M76 61c9-1 8-22 19-25", "none", "#FDF6E3", 2.400) + p("M27 66h34", "none", "#F9CC6E", 2.400) + p("M24 24l16-3M20 32l9-2", "none", "#FFFFFF", 5, 'opacity=".08"') + r(68, 80, 16, 5, 2, "#FFFFFF", K, 1.200) + r(88, 80, 10, 5, 2, "#F6B1C6", K, 1.200);
    },
    notes() {
      let q = r(24, 9, 62, 80, 5, "#16201C", "none", 0, 'opacity=".14" transform="translate(3 3.500)"') + r(24, 9, 62, 80, 5, lin("cv", ["#B58A56", "#8A6233"], "h"), K, 1.800) + r(31, 11.500, 53, 75, 3, "#E9E2D3", K, 1.200) + r(30, 10.500, 52.500, 74, 3, lin("pg", ["#FFFFFF", "#F6F2E8"]), K, 1.500);
      [19, 31, 43, 55, 67, 78].forEach(y => { q += c(34.500, y, 1.900, "#8A7352", K, .9) + p(`M34.500 ${y}c-9-2.500-15-1-14 1.500`, "none", K, 3) + p(`M34.500 ${y}c-9-2.500-15-1-14 1.500`, "none", "#D7E0E6", 1.300); });
      q += p("M42 21h28", "none", "#8A7352", 3.200) + r(42, 30, 8, 8, 2, "#BFE3CB", K, 1.300) + p("M43.800 34l1.800 1.900 3.200-3.700", "none", "#1F5A33", 1.700) + p("M54 34h20", "none", "#9AA8A2", 2.200) + r(42, 43, 8, 8, 2, "#BFE3CB", K, 1.300) + p("M43.800 47l1.800 1.900 3.200-3.700", "none", "#1F5A33", 1.700) + p("M54 47h15", "none", "#9AA8A2", 2.200) + r(42, 56, 8, 8, 2, "#FFFFFF", K, 1.300) + p("M54 60h18M42 72h24M42 78h14", "none", "#9AA8A2", 2.200);
      return ground(58, 40, 95) + q + pen("translate(102 32) rotate(33)", "#7FB3E0", "#2F6FA8");
    },
    calendar() {
      let q = r(15, 14, 90, 74, 7, "#16201C", "none", 0, 'opacity=".14" transform="translate(2 3.500)"') + r(15, 14, 90, 74, 7, lin("pg", ["#FFFFFF", "#EEF2F3"]), K, 1.800) + p("M15 34V21a7 7 0 0 1 7-7h76a7 7 0 0 1 7 7v13z", lin("hd", ["#6CC4BF", "#3A9C9A", "#25736F"]), K, 1.800) + p("M44 24.500h32", "none", "#FFFFFF", 3.600);
      [30, 90].forEach(x => { q += c(x, 21, 3.200, "#1E5C5A", K, 1) + p(`M${x} 21V8.500a3 3 0 0 0-6 0V13`, "none", K, 4.200) + p(`M${x} 21V8.500a3 3 0 0 0-6 0V13`, "none", "#DCE5EA", 2); });
      for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const on = j === 1 && i === 3, b = j === 2 && (i === 1 || i === 2); q += r(22.500 + i * 13, 39.500 + j * 11.600, 10.500, 8.800, 2, on ? lin("on", ["#FFC46B", "#E98A1C"]) : b ? "#BCE3E0" : "#E6EBED", on ? K : "none", 1.400); }
      return ground(60, 46, 95) + q + p("M64 55.500l2 2.200 3.800-4.300", "none", "#FFFFFF", 2.100);
    },
    sci() {
      let q = r(28, 6, 64, 84, 9, "#16201C", "none", 0, 'opacity=".16" transform="translate(2.500 3.500)"') + r(28, 6, 64, 84, 9, lin("bd", ["#5F87B0", "#375E88", "#213F61"], "d"), K, 1.900) + shine("M35 9.500h48", 1.600, .5) + r(35, 13, 50, 18, 3.500, lin("lc", ["#E3F3D4", "#B9DCA6"]), K, 1.500) + `<text x="81" y="26.500" font-family="Figtree,system-ui,sans-serif" font-weight="700" font-size="13" fill="#1F4A2B" text-anchor="end">42.195</text>`;
      const kc = [["#FFFFFF", "#CBD7DF"], ["#C4DDF2", "#7FB0D8"], ["#FFC98A", "#E98A1C"]];
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const k = j === 3 && i === 3 ? 2 : i === 3 || j === 0 ? 1 : 0; q += r(35 + i * 13, 37 + j * 12.500, 11, 9.500, 2.600, lin("k" + k, kc[k]), K, 1.200) + p(`M${37.500 + i * 13} ${39 + j * 12.500}h6`, "none", "#FFFFFF", 1, 'opacity=".8"'); }
      return ground(60, 36, 95) + q;
    },
    qpcr() {
      let q = paper("sh", 10, 8, 76, 62, 6) + p("M20 16v44h58", "none", K, 2) + p("M20 50h58", "none", "#C1532C", 1.300, 'stroke-dasharray="3 3"');
      [["#8C5BB5", 0], ["#3E9B5C", 11], ["#2F7FB0", 21]].forEach(([k, d]) => { q += p(`M20 59h${8 + d}c13 0 9-36 ${20 - d * .3} -${39 - d * .35}h${28 - d * .7}`, "none", k, 2.700); });
      const tb = (i, x, a, b) => tube("t" + i, x, 60, 11, 30, 73, a, b) + r(x - 2, 54, 15, 7, 2.500, lin("c" + i, ["#FFFFFF", "#C9D6DF"]), K, 1.400);
      return ground(66, 44, 95) + q + tb(0, 62, "#C9A5E6", "#8C5BB5") + tb(1, 79, "#A5DDB5", "#3E9B5C") + tb(2, 96, "#A9CDF0", "#2F7FB0");
    },
    growth() {
      const T = (i, x, lv, a, b, n) => { let o = tube("g" + i, x, 18, 20, 70, lv, a, b); for (let j = 0; j < n; j++) o += r(x + 4 + (j * 7) % 10, lv + 7 + (j * 9.500) % (78 - lv - 4), 6, 3, 1.500, "#FFF6D8", "#8A6A1C", .9, `transform="rotate(${(j * 47) % 80 - 40} ${x + 7 + (j * 7) % 10} ${lv + 8 + (j * 9.500) % (78 - lv - 4)})"`); return o + r(x - 2, 11, 24, 9, 3, lin("k" + i, ["#9CD7AE", "#3E9B5C", "#26784B"], "h"), K, 1.500); };
      return ground(60, 46, 94) + T(0, 16, 42, "#FBF6E2", "#F1E6BD", 1) + T(1, 50, 38, "#F8E9B5", "#E8CB74", 4) + T(2, 84, 34, "#F2D88A", "#D6A93E", 8) + p("M22 6c22-5 48-5 72-1", "none", K, 0);
    },
    kinetics() {
      return ground(56, 42, 94) + p("M79 25A35 35 0 1 0 79 77L52 51z", "#16201C", "none", 0, 'opacity=".14" transform="translate(2.500 3.500)"') + p("M79 25A35 35 0 1 0 79 77L52 51z", rad("en", ["#FBD9C9", "#E98A62", "#B4481F"]), K, 1.900) + shine("M28 40a27 27 0 0 1 16-13", 4, .7) + c(45, 32, 3.400, K)
        + ball("s1", 88, 51, 9, "#D6ECFB", "#5FA8D9", "#1F5F86") + ball("s2", 106, 29, 6.500, "#D6ECFB", "#5FA8D9", "#1F5F86") + ball("s3", 108, 70, 6.500, "#D6ECFB", "#5FA8D9", "#1F5F86") + p("M74 51h2", "none", K, 2.200);
    },
    digest() {
      const a = (q, d) => { const t = d * Math.PI / 180; return `${n(50 + q * Math.cos(t))} ${n(52 + q * Math.sin(t))}`; }, ring = (w, k) => p(`M${a(33, -16)}A33 33 0 1 1 ${a(33, -62)}`, "none", k, w), s = p(`M${a(33, 60)}A33 33 0 0 1 ${a(33, 130)}`, "none", "#F2BE62", 8);
      const blade = (tr, k) => g(tr, p("M0 0l5-31c4 4 4 12 1 31z", lin("bl", ["#FFFFFF", "#B9C7D1"], "h"), K, 1.400) + c(3, 11, 8, "none", K, 7.500) + c(3, 11, 8, "none", k, 4.500));
      return ground(58, 44, 95) + `<g opacity=".13" transform="translate(2.500 3.500)">${ring(12, "#16201C")}</g>` + ring(12, K) + ring(8, "#4A78C9") + s + g("translate(93 40) rotate(-118)", blade("rotate(17)", "#D45B8E") + blade("translate(1 0) rotate(-19)", "#D45B8E") + c(2.500, 1, 2, "#FFFFFF", K, 1.200));
    },
    reader() {
      let q = r(12, 46, 96, 42, 9, "#16201C", "none", 0, 'opacity=".14" transform="translate(2.500 3.500)"') + r(12, 46, 96, 42, 9, lin("bd", ["#FFFFFF", "#DDE8EC", "#B9CBD3"]), K, 1.900) + r(20, 53, 64, 28, 4, "#EAF6F5", K, 1.500);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) q += c(26.500 + i * 10.200, 58.500 + j * 8.500, 3.400, ["#E0F1F0", "#A6DDD3", "#5FBDB9", "#2A9C97", "#1C7C78", "#0F5E5B"][Math.max(0, Math.min(5, i + (j % 2)))], K, 1.100);
      return ground(60, 48, 95) + p("M44 40l-8 14h34l-8-14z", lin("bm", [["#FFE08A", 0, .95], ["#FFE08A", 1, .25]]), "none", 0) + r(40, 22, 26, 19, 5, lin("hd", ["#5BB5B2", "#236E6C"]), K, 1.800) + p("M53 22v-9h34v33", "none", K, 4.500) + p("M53 22v-9h34v33", "none", "#9DB8C6", 2) + q + c(96, 60, 3.600, "#4FB06C", K, 1.300) + p("M92 72h9", "none", K, 2.200);
    },
    stock() {
      const bot = (i, x, y, w, h, a, b, cap, lab) => r(x, y, w, h, 5, lin("b" + i, [a, "#FFFFFF", a, b], "h"), K, 1.700) + r(x + w * .22, y - 11, w * .56, 12, 2.500, lin("c" + i, cap, "h"), K, 1.600) + r(x + 2.500, y + h * .3, w - 5, h * .42, 2, "#FFFFFF", K, 1.100) + p(`M${x + 6} ${n(y + h * .43)}h${n(w - 12)}M${x + 6} ${n(y + h * .57)}h${n(w - 17)}`, "none", lab, 2);
      return ground(60, 50, 96) + bot(0, 14, 34, 25, 47, "#F6DB97", "#C99A1E", ["#F5F8FA", "#93A6B4"], "#C1532C") + bot(1, 45, 24, 29, 57, "#C4E2F5", "#6FA9CF", ["#4A90D9", "#1F5F9E"], "#2F7FB0") + bot(2, 80, 45, 24, 36, "#F4C1D3", "#C24A84", ["#8C5BB5", "#5E3A80"], "#8A2F5B") + r(5, 80, 110, 9, 3, lin("sh", ["#D9A066", "#A8672C"]), K, 1.900);
    },
    freezer() {
      let q = p("M20 40L36 18h66L92 40z", lin("in", ["#C9DCE8", "#F3F9FC"]), K, 1.700); const k = [["#F9C2D5", "#D45B8E", "#9C2E62"], ["#BFDDF6", "#4C8FD0", "#285F9A"], ["#C8EBC9", "#4FB06C", "#26784B"], ["#FBDFA0", "#E5A02C", "#A86C0C"]];
      [[36, 0], [28, 1]].forEach(([y, w]) => { for (let i = 0; i < 5; i++) { const h = k[(i + w * 2) % 4], X = 34 - w * -5 + i * 13; if (w || i !== 3) q = (w ? "" : q) && q + r(X - 4.500, y - 7, 9, 12, 2.500, lin("t" + w + i, h, "h"), K, 1.300) + el(X, y - 7, 4.500, 1.900, h[0], K, 1.100); } });
      const flake = (x, y, z) => { let o = ""; for (let i = 0; i < 3; i++) o += `<g transform="rotate(${i * 60} ${x} ${y})">${p(`M${x} ${y - z}v${2 * z}M${n(x - z * .3)} ${n(y - z * .85)}l${n(z * .3)} ${n(z * .3)} ${n(z * .3)} ${n(-z * .3)}M${n(x - z * .3)} ${n(y + z * .85)}l${n(z * .3)} ${n(-z * .3)} ${n(z * .3)} ${n(z * .3)}`, "none", "#2F7FB0", 2.200)}</g>`; return o; };
      return ground(58, 46, 95) + q + p("M92 40l10-22v46L92 88z", lin("sd", ["#B7CFDD", "#7E9DB0"]), K, 1.800) + r(16, 40, 76, 48, 4, lin("fr", ["#FFFFFF", "#DCEAF3"]), K, 1.900) + flake(54, 64, 16);
    },
    data() {
      let q = paper("sh", 8, 10, 74, 62, 5) + p("M8 24V15a5 5 0 0 1 5-5h64a5 5 0 0 1 5 5v9z", lin("hd", ["#9DB7E8", "#5C80C9"]), K, 1.700) + p("M8 24h74M8 36h74M8 48h74M8 60h74M30 10v62M56 10v62", "none", "#8FA5B5", 1.100) + r(8, 10, 74, 62, 5, "none", K, 1.700) + p("M13 30h11M35 30h14M13 42h9M35 42h16M13 54h11M35 54h11M13 66h8M35 66h13", "none", "#A9B6C0", 2.400);
      q += paper("ch", 46, 34, 66, 55, 6) + p("M54 41v40h51", "none", K, 2);
      [[60, 62, ["#A9C6F7", "#4A78C9", "#2F55A4"]], [73, 50, ["#A5E0C0", "#46A872", "#26784B"]], [86, 56, ["#FFD690", "#E9A52E", "#B8760E"]]].forEach(([x, y, k], i) => { q += p(`M${x} ${y}l3-3h9l-3 3z`, k[0], K, 1.100) + p(`M${x + 9} ${y}l3-3v${81 - y}l-3 2.800z`, k[2], K, 1.100) + r(x, y, 9, 81 - y, 0, lin("b" + i, [k[0], k[1]], "h"), K, 1.300); });
      return ground(62, 48, 95) + q;
    },
    scan() {
      let q = g("rotate(-5 48 48)", paper("dc", 20, 8, 54, 70, 5) + p("M28 20h26", "none", "#C1532C", 3.400) + p("M28 30h38M28 38h34M28 46h38M28 54h30M28 62h36", "none", "#B4C0C9", 2.500));
      q += r(8, 44, 80, 12, 0, lin("bm", [["#FF9C6E", 0, 0], ["#FF7A45", 1, .55]]), "none", 0) + p("M6 56h84", "none", "#E0531F", 2.600) + p("M10 18v-9h9M87 18v-9h-9M10 76v9h9M87 76v9h-9", "none", K, 3);
      [["#BFE3CB", 34], ["#BFDCF2", 52], ["#F6D79A", 70]].forEach(([k, y], i) => { q += r(74, y, 40, 14, 5, "#16201C", "none", 0, 'opacity=".12" transform="translate(1.500 2.500)"') + r(74, y, 40, 14, 5, k, K, 1.600) + c(82, y + 7, 4.200, "#FFFFFF", K, 1.200) + t(82, y + 10, i + 1, 8) + p(`M90 ${y + 7}h${[16, 11, 14][i]}`, "none", K, 2.200, 'opacity=".6"'); });
      return ground(62, 46, 95) + q;
    },
    ask() {
      const sp = (x, y, q, f) => p(`M${x} ${n(y - q)}c${n(q * .14)} ${n(q * .62)} ${n(q * .38)} ${n(q * .86)} ${q} ${q}c${n(-q * .62)} ${n(q * .14)} ${n(-q * .86)} ${n(q * .38)} ${n(-q)} ${q}c${n(-q * .14)} ${n(-q * .62)} ${n(-q * .38)} ${n(-q * .86)} ${n(-q)} ${n(-q)}c${n(q * .62)} ${n(-q * .14)} ${n(q * .86)} ${n(-q * .38)} ${q} ${n(-q)}z`, f, K, 1.600);
      return ground(56, 42, 94) + p("M22 14h64a11 11 0 0 1 11 11v32a11 11 0 0 1-11 11H50L33 84V68H22A11 11 0 0 1 11 57V25a11 11 0 0 1 11-11z", "#16201C", "none", 0, 'opacity=".13" transform="translate(2.500 3.500)"') + p("M22 14h64a11 11 0 0 1 11 11v32a11 11 0 0 1-11 11H50L33 84V68H22A11 11 0 0 1 11 57V25a11 11 0 0 1 11-11z", lin("bb", ["#FFFFFF", "#F0E7F8", "#D9C6EA"]), K, 1.900) + p("M25 32h36M25 43h46M25 54h24", "none", "#A98BC4", 3.600) + sp(91, 62, 22, rad("s1", ["#EBCBFF", "#A66BD6", "#6B3A9C"])) + sp(101, 26, 10, rad("s2", ["#FFE9B8", "#F4B63C", "#C07F0E"])) + shine("M86 52c1.500 4 3 5.500 6 7", 2, .8);
    },
    settings() {
      let d = ""; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, f = (q, b) => `${n(60 + q * Math.cos(a + b))} ${n(49 + q * Math.sin(a + b))}`; d += (i ? "L" : "M") + f(31, -.27) + "L" + f(41, -.19) + "L" + f(41, .19) + "L" + f(31, .27) + `A31 31 0 0 1 ${n(60 + 31 * Math.cos(a + Math.PI / 4 - .27))} ${n(49 + 31 * Math.sin(a + Math.PI / 4 - .27))}`; }
      return ground(60, 36, 95) + p(d + "z", "#16201C", "none", 0, 'opacity=".15" transform="translate(2.500 3.500)"') + p(d + "z", lin("mt", ["#F4F7F9", "#B7C4CE", "#7B8D9B"], "d"), K, 2.400) + c(60, 49, 21, lin("in", ["#8A9CAA", "#D9E2E8", "#FFFFFF"], "d"), K, 1.600) + c(60, 49, 12, "#F2F2F0", K, 1.800) + shine("M35 38a27 27 0 0 1 15-14", 3, .85);
    },
    proto() {
      let q = r(26, 11, 66, 79, 7, "#16201C", "none", 0, 'opacity=".15" transform="translate(2.500 3.500)"') + r(26, 11, 66, 79, 7, lin("bd", ["#D9A066", "#B4773A", "#87531F"], "d"), K, 1.900) + r(31.500, 18, 55, 67, 3, lin("pg", ["#FFFFFF", "#F2F5F6"]), K, 1.400);
      [["#4FB06C", 33, 26], ["#4C8FD0", 47, 20], ["#EDA832", 61, 24]].forEach(([k, y, w], i) => { q += c(42, y + 3, 5, k, K, 1.300) + (i < 2 ? p(`M39.600 ${y + 3.200}l1.800 1.900 3.300-3.900`, "none", "#FFFFFF", 1.800) : t(42, y + 6, 3, 8, "#FFFFFF")) + p(`M52 ${y + 1}h${w}`, "none", K, 2.700) + p(`M52 ${y + 6}h${w - 8}`, "none", "#B4C0C9", 2.200); });
      q += p("M37 77h30", "none", "#B4C0C9", 2.200) + r(46, 14, 26, 11, 3.500, lin("cl", ["#F4F7F9", "#A9B9C4", "#75899A"]), K, 1.700) + c(59, 13, 5.500, lin("c2", ["#F4F7F9", "#A9B9C4"]), K, 1.700) + c(59, 13, 1.900, K);
      return ground(60, 40, 95) + q;
    },
    steps() {
      const card = (y, w, k, i) => r(20, y, 80, 22, 7, "#16201C", "none", 0, 'opacity=".13" transform="translate(2 3)"') + r(20, y, 80, 22, 7, lin("s" + i, ["#FFFFFF", k]), K, 1.700) + c(33, y + 11, 7, ["#C2415A", "#4C8FD0"][i], K, 1.400) + t(33, y + 14.800, i + 1, 10.500, "#FFFFFF") + p(`M46 ${y + 8}h${w}`, "none", K, 2.900) + p(`M46 ${y + 14.500}h${w - 11}`, "none", "#9DABB5", 2.300);
      return ground(60, 44, 95) + card(9, 36, "#FBDDE3", 0) + card(37, 28, "#D8E9F8", 1) + r(20, 65, 80, 22, 7, "#FFFFFF", K, 1.700, 'stroke-dasharray="4.500 4" fill-opacity=".6"') + c(60, 76, 8, rad("pl", ["#F3B45C", "#C87A14", "#965A0B"]), K, 1.500) + p("M60 71.800v8.400M55.800 76h8.400", "none", "#FFFFFF", 2.400) + p("M33 31v6", "none", K, 2.200);
    },
    bin() {
      return ground(60, 34, 95) + p("M32 30h56l-5.500 55a6 6 0 0 1-6 5.400h-33a6 6 0 0 1-6-5.400z", lin("bd", [["#9FB0BD", 0], ["#EEF3F6", .3], ["#C2CFD8", .6], ["#75899A", 1]], "h"), K, 1.900) + p("M45 41l3 38M60 41v38M75 41l-3 38", "none", K, 4.200, 'opacity=".32"') + p("M46.500 41l3 38M61.500 41v38M76.500 41l-3 38", "none", "#FFFFFF", 1.300, 'opacity=".7"') + p("M50 21v-6a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v6", "none", K, 6.200) + p("M50 21v-6a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v6", "none", "#B9C7D1", 3) + r(25, 20, 70, 11, 5, lin("ld", ["#F7FAFB", "#B4C3CE", "#8094A3"]), K, 1.900) + shine("M31 23.500h40", 1.800, .9);
    }
  };
  A.culture = () => ground(60, 46, 90) + `<g transform="translate(-17 5) scale(.165)">${window.BSArtFlask || ""}</g>`; // the flask everybody likes, unchanged
  A.medium = A.buffer; A.serial = A.dilution;
  const cache = {};
  const inner = id => { if (!A[id]) return ""; if (!cache[id]) { P = "art-" + id + "-"; D = ""; const body = A[id](); cache[id] = `<defs>${D}</defs>${body}`; } return cache[id]; };
  window.BSArt = {
    has: id => !!A[id], ids: Object.keys(A), inner,
    svg: (id, w = 180) => A[id] ? `<svg class="art" viewBox="0 0 120 100" width="${w}" height="${Math.round(w / 1.2)}" aria-hidden="true">${inner(id)}</svg>` : "",
    // boards leave <svg data-art="plates"></svg> empty; this fills it once
    fill: root => root.querySelectorAll("svg[data-art]").forEach(e => { const id = e.getAttribute("data-art"); if (e._art !== id) { e._art = id; e.innerHTML = inner(id); } })
  };
})();

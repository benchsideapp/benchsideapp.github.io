/* BenchSide look, shared with the website and the posters: white cards, one 2px ink outline, amber for whatever is
 * chosen, no tinted bars. Tool screens (js/boards.js) pass their finished markup through here before it is shown, so
 * colours, outlines and sizes change and nothing about how a tool works does. Exposes window.BSSkin. */
(function () {
  "use strict";
  const INK = "#16201C", ACC = "#965A0B", AMB = "#F2BE62", PALE = "#F8D9A2", BG = "#F2F2F0";
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, p) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => Math.round(v * p + y[i] * (1 - p)).toString(16).padStart(2, "0")).join("").toUpperCase(); };
  const lum = h => { const c = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const grey = h => { const c = rgb(h); return Math.max(...c) - Math.min(...c) < 14; };
  const red = h => { const [r, g, b] = rgb(h); return r > 150 && g < 80 && b < 90; };
  const HEX = "#[0-9A-Fa-f]{6}";

  /* The bar at the top: no tint, no line, a bigger title, the tool's icon on its tile. */
  const TITLE_ICON = new RegExp(`<svg width="28" height="28"([^>]*?)stroke="(${HEX})"([^>]*?)style="flex:0 0 auto"`, "g");
  function header(tag) {
    return tag.replace(/^<header[^>]*>/, h => h.replace(new RegExp(`background:${HEX}`), "background:" + BG).replace(new RegExp(`border-bottom:2px solid ${HEX}`), "border-bottom:2px solid " + BG).replace("border-radius:0 0 24px 24px", "border-radius:0"))
      .replace(TITLE_ICON, (_, a, hue, b) => `<svg width="28" height="28"${a}stroke="${mix(hue, INK, 0.82)}"${b}style="flex:0 0 auto;box-sizing:content-box;padding:3px;margin-left:-4px;border:2px solid ${INK};border-radius:10px;background:${mix(hue, "#FFFFFF", 0.2)};transform:rotate(-4deg)"`)
      .replace(/font-weight:700;font-size:(19|20)px/g, "font-weight:700;letter-spacing:-.04em;font-size:20.5px").replace(/font-weight:700;font-size:18px/g, "font-weight:700;letter-spacing:-.02em;font-size:18.5px");
  }
  /* Something you can choose, when it is chosen: amber, whatever colour the tool used. A swatch, a well or a base keeps its own. */
  const solid = h => "rgb(" + rgb(h).join(",") + ")"; // written as rgb() so the dark mapping leaves it alone
  const now = dark => (window.BSTheme ? BSTheme.now(dark) : { map: {}, chosen: AMB, pool: AMB, pale: PALE, acc: ACC });
  const chosen = dark => (dark ? solid(now(true).chosen) : AMB);
  function pick(tag, dark) {
    if (!/border:2px solid|border:0/.test(tag)) return tag;
    return tag.replace(new RegExp(`(?<![-\\w])background:(${HEX})`), (m, h) => (h.toUpperCase() === "#FFFFFF" || lum(h) < 0.45 ? m : "background:" + chosen(dark)));
  }
  const RX = {
    head: /<header[\s\S]*?<\/header>/g,
    pick: /<(?:button|label|div)\b[^>]*aria-(?:pressed|selected|checked)="true"[^>]*>/g,
    line: new RegExp(`border:(1\\.5|2)px (solid|dashed) (${HEX})`, "g"),
    pill: new RegExp(`(<span[^>]*style="position:absolute;[^"]*?)background:(${HEX})([^"]*border:2px solid ${INK}[^"]*transition:left[^"]*")`, "g"),
    pill2: new RegExp(`(<span[^>]*style="position:absolute;[^"]*transition:left[^"]*?)background:(${HEX})([^"]*border:2px solid ${INK}[^"]*")`, "g"),
    track: /(<div[^>]*role="(?:tablist|radiogroup)"[^>]*style="[^"]*?)background:#(?:E4E6E5|E2E6E4|E7E9E8|E1E6E3|E3E8E5)/gi,
    edge: new RegExp(`(px (?:solid|dashed) |0 0 0 2px )${INK}`, "g"),
    amber: new RegExp(["#965A0B", AMB, PALE, "#F5E6CC", "#F4E9D2", "#6E4208", "#8A4E0E", "#6B3F06", "#8A5A00", "#C98A2E", "#E7C89A", "#FBF3E3", "#FBF6EC", "#FFF4E0"].join("|"), "gi"),
    button: /<button\b[^>]*>/g,
    rec: new RegExp(`(<span[^>]*style="[^"]*?)background:${HEX}([^"]*?)color:${HEX}([^"]*">Recommended<)`, "g")
  };
  /* Answers, on amber: [screen, colour now, colour then]. */
  const MAP = {
    Main: [["#E6F2E9", PALE], ["#E3F1E7", PALE], ["#E5F1E9", PALE], ["#25603B", INK], ["#2C7547", INK]],
    MediumBuffer: [["#E6F2E9", PALE], ["#E5F1E9", PALE], ["#E3F1E7", PALE], ["#25603B", INK], ["#2C7547", INK]],
    Dilution: [["#E6F2E9", PALE], ["#E3F1E7", PALE], ["#E5F1E9", PALE], ["#25603B", INK], ["#2C7547", INK]],
    Unit: [["#E7EBF1", PALE], ["#34445F", INK]]
  };
  /* Gloves: nothing you press is under 48px (42 for the small ones packed in a row). Corner buttons that sit on top of a
   * square or a card keep their size, because the square itself is pressed too. */
  const size = v => (v >= 36 && v < 48 ? 48 : v >= 26 && v < 36 ? 42 : v);
  function grow(tag) {
    if (/position:absolute/.test(tag)) return tag;
    const tick = /aria-(?:pressed|checked)=/.test(tag), bare = /border:0/.test(tag); // a tick box keeps its size; an arrow inside a field only gets taller
    return tag.replace(/(["; ])((?:min-)?height:|(?:min-)?width:|flex:0 0 )(\d+)px/g, (m, a, k, v) => ((/width|flex/.test(k) && (+v > 47 || bare)) || (tick && +v < 32) ? m : a + k + size(+v) + "px"));
  }
  const WHITE = /[";]color:#FFFFFF/;
  function press(tag, name) {
    tag = grow(tag); const h = (/[";]background:(#[0-9A-Fa-f]{6})/.exec(tag) || [])[1]; if (!h) return tag; const u = h.toUpperCase();
    if (u === "#E2EEF6" && name === "Ladders" && /17px;font-weight:700/.test(tag)) return tag.replace("background:" + h, "background:" + ACC).replace(/([";])color:#16201C/, "$1color:#FFFFFF");
    if ((WHITE.test(tag) || (!/[";]color:|aria-pressed|aria-checked/.test(tag) && lum(u) < 0.2)) && u !== INK && u !== ACC && !grey(u) && (!red(u) || u === "#C2415A") && lum(u) < 0.4) return tag.replace("background:" + h, "background:" + ACC);
    if (name === "Unit" && u === PALE) return tag.replace("background:" + h, "background:#FFFFFF");
    return tag;
  }
  const lines = s => s.replace(RX.line, (m, w, kind, h) => { const u = h.toUpperCase(); return u === "#FFFFFF" || red(u) ? m : `border:2px ${kind} ${INK}`; });
  const knob = (dark, a, h, b, m) => (/border-radius:50%|width:(?:1\d|2\d)px/.test(a + b) ? m : a + "background:" + chosen(dark) + b);
  function html(s, name, dark) {
    s = s.replace(RX.head, header);
    if (dark) s = s.replace(/<div[^>]*class="bs-(level|dock)"[\s\S]*?<\/svg>/g, (m, k) => (k === "level" ? m.split(AMB).join(chosen(true)).split(PALE).join(solid(mix(now(true).chosen, "#2A2C2E", 0.55))) : m.split(AMB).join(solid(now(true).pool)).split(PALE).join(solid(now(true).pale))));
    for (const [a, b] of MAP[name] || []) s = s.split(a).join(b);
    s = s.replace(RX.pick, t => pick(t, dark)).replace(RX.pill, (m, a, h, b) => knob(dark, a, h, b, m)).replace(RX.pill2, (m, a, h, b) => knob(dark, a, h, b, m));
    if (name === "Ptable") s = s.replace(/border:2px solid #16201C;background:#E4E6E5/g, "border:2px solid #16201C;background:" + chosen(dark));
    s = s.replace(RX.track, `$1box-shadow:0 0 0 2px ${INK};background:#FFFFFF`).replace(RX.rec, `$1background:${PALE}$2color:${INK}$3`);
    s = lines(s).replace(RX.button, t => press(t, name));
    const c = now(dark);
    if (dark) { // quieter outlines, and buttons in the liquid's own colour with dark text
      s = s.replace(/background:#C8323C([^"]*?)color:#FFFFFF/g, "background:rgb(150,54,58)$1color:rgb(255,255,255)"); // reset and delete stay red, not pink
      s = s.replace(RX.edge, "$1rgb(149,156,153)").replace(/background:#965A0B/g, "background:" + solid(c.acc)).replace(new RegExp("background:" + AMB, "g"), "background:" + solid(c.pool)).replace(new RegExp(`(stroke|color|border-color)([:=]"?)${ACC}`, "g"), (_, a, b) => a + b + solid(c.acc));
    }
    return tint(s, c);
  }
  /* The ambers a screen was drawn with, in the colour picked in Settings. */
  const tint = (s, c) => (window.BSTheme && BSTheme.id() !== "amber" ? s.replace(RX.amber, h => c.map[h.toUpperCase()] || h) : s);
  const css = (s, dark) => { s = lines(s); return tint(dark ? s.replace(RX.edge, "$1rgb(149,156,153)") : s, now(false)); };
  window.BSSkin = { html, css, mix, INK, ACC, AMB, PALE, BG };
})();

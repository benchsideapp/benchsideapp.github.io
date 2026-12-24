/* BenchSide on tablets and wide windows: how each tool uses the extra room. (Phones, under 700 px, never touch this file's rules.)
 *
 * A board is a header, one scrolling <main> with blocks one under the other, and its overlays (menus, sheets, messages).
 *   700 px and up   the blocks of an open item are dealt into two columns, by the plans below;
 *   1000 px and up  a tool with saved items also keeps its list on the left while an item is open.
 * A plan has one entry per direct child of that <main> in the board's template, in order. An entry is a letter, or a list of
 * letters when the child is an sc-if with several blocks in it:
 *   f  full width          a / b  left / right column
 *   g  cards in a grid     m      blocks in newspaper columns
 *   c  full width, and the rows inside it run in columns
 *   s  full width, but no wider than is comfortable to read
 * scripts/check_wide.mjs (npm test) stops the build when a board changes and its plan no longer fits. */
(function () {
  "use strict";
  const PLANS = {
    Main: [["a", "a", "a", "b", "a"]],
    Dilution: [["a", "a", "b"]],
    CellCount: [null, ["a", "a", "a", "a", "a", "b", "b", "b"]],
    BloodCount: [null, ["a", "a", "a", "a", "a", "b"]],
    MasterMix: [null, ["a", "a", "a", "b", "b", "b", "a", "a"]],
    MediumBuffer: [null, ["a", "a", "a", "a", "b", "b", "b"]],
    Protocols: [null, ["a", "a", "a", "a", "a", "b", "b", "b", "a"], ["s", "s"], ["f", "f", "a", "a", "a", "a", "a", "b", "b", "b"], ["s", "s", "s", "s"]],
    Timer: [["f", ["a", "b", "b"], ["a", "b"], ["a", "b", "b"]]],
    CellCulture: [null, ["f", ["a", "b", "a"], ["a", "b"], "m", ["a", "a", "a", "b"], "f"]],
    PlateMaps: [null, ["f", "a", "b", "b", "a", ["f", "f"]]],
    Counter: [null, ["f", "f", "f", "f", "f"]],
    Equation: [null, ["f", "f", "a", "b", "b"]],
    Notes: [null, ["s", "s"]],
    Unit: [["f", ["a", "b"], ["a", "b"]]],
    Amino: [["f", "f", "m"]],
    Ptable: [["f", "f", "f", ["f", "c"], ["a", "a", "a", "b"]]],
    Sequence: [["f", "f", "s", ["a", "b", "b", "a", "a", "b"], ["a", "a", "b", "b"], ["a", "a", "b", "b"]]],
    Codon: [["a", "a", "a", "a", ["b", "a"], ["f", "f"], "a", "a"]],
    Ladders: [[["f", "f", "f", "f", "g", "f"], ["a", "a", "b", "b", "a"]]],
    Curve: [null, ["f", "a", "a", "a", "a", "a", "b", "b", "a", "b", "b"]]
  };
  // tools with saved items: the state that means "the list is showing"
  const LISTS = ["CellCount", "BloodCount", "MasterMix", "MediumBuffer", "Protocols", "CellCulture", "PlateMaps", "Counter", "Equation", "Notes", "Ladders", "Curve"];
  // left column narrower than the right one, where the left holds a picture or a short setup
  const RATIO = { Protocols: "minmax(0,.72fr) minmax(0,1fr)", Codon: "minmax(0,.8fr) minmax(0,1fr)", Curve: "minmax(0,1.15fr) minmax(0,1fr)" };
  const TWO = 700, SPLIT = 1000;
  const rail = typeof matchMedia === "function" ? matchMedia("(min-width:900px),(min-width:640px) and (max-height:520px)") : { matches: false, addEventListener() {} };
  const short = typeof matchMedia === "function" ? matchMedia("(max-height:520px)") : { matches: false, addEventListener() {} };

  /* once per board: write each block's letter on it */
  function label(content, name) {
    const root = Array.from(content.children).find(e => e.localName === "div"); if (!root) return;
    const mains = Array.from(content.querySelectorAll("main")), plan = PLANS[name] || [];
    const put = (e, l) => { if (e.localName === "sc-if" || e.localName === "sc-for") Array.from(e.children).forEach(c => put(c, l)); else e.setAttribute("data-w", l); };
    mains.forEach((m, i) => {
      const p = plan[i]; if (!p) return; m.setAttribute("data-plan", "1");
      Array.from(m.children).forEach((c, j) => { const l = p[j]; if (Array.isArray(l)) Array.from(c.children).forEach((d, k) => put(d, l[k] || "f")); else put(c, l || "f"); });
    });
    // bars that belong to an open item (Run protocol, the note toolbar) are not overlays: they stay with the item
    Array.from(root.children).forEach(c => {
      const v = c.getAttribute("value") || "";
      if (/isCount|navShow/.test(v)) (function walk(e) { Array.from(e.children).forEach(x => { if (/^sc-/.test(x.localName)) walk(x); else if (x.localName !== "main" && !x.querySelector("main")) x.setAttribute("data-w", "bar"); }); })(c);
    });
  }

  /* after each drawing: deal the blocks into columns */
  function deal(main, name) {
    const kids = Array.from(main.children); if (!kids.some(k => /^[abgm]$/.test(k.getAttribute("data-w") || ""))) return;
    let cols = null, group = null; const box = (cls, before) => { const d = document.createElement("div"); d.className = cls; main.insertBefore(d, before); return d; };
    kids.forEach(k => {
      const w = k.getAttribute("data-w");
      if (w === "a" || w === "b") {
        group = null;
        if (!cols) { cols = box("bs-cols", k); if (RATIO[name]) cols.style.gridTemplateColumns = RATIO[name]; cols.append(document.createElement("div"), document.createElement("div")); cols.children[0].className = cols.children[1].className = "bs-col"; }
        cols.children[w === "a" ? 0 : 1].appendChild(k);
      } else if (w === "g" || w === "m") { if (!group || group.dataset.k !== w) { group = box(w === "g" ? "bs-grid" : "bs-mason", k); group.dataset.k = w; } group.appendChild(k); }
      else group = null;
    });
    if (cols) { const c = cols.children; if (!c[0].children.length || !c[1].children.length) cols.classList.add("bs-lone"); }
  }

  const CSS = `
.bs-wide header{border-radius:0 0 24px 24px}
.bs-wide main{padding-left:20px!important;padding-right:20px!important}
.bs-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start;flex:0 0 auto}
.bs-cols.bs-lone{grid-template-columns:minmax(0,760px)!important;justify-content:center}.bs-lone>.bs-col:empty{display:none}
.bs-col{display:flex;flex-direction:column;gap:12px;min-width:0}
.bs-col.bs-stay{position:sticky;top:0}
.bs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;flex:0 0 auto}
.bs-mason{columns:3 320px;column-gap:14px;flex:0 0 auto}.bs-mason>*{break-inside:avoid;margin-bottom:14px}
.bs-wide main [data-w=c]{columns:3 300px;column-gap:0}.bs-wide main [data-w=c]>*{break-inside:avoid}
.bs-wide main [data-w=s]{width:100%;max-width:820px;margin-left:auto;margin-right:auto;box-sizing:border-box}
.bs-wide.bs-b-Nav .toolgrid{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:26px clamp(10px,calc(var(--vw,1vw)*1.2),22px)!important}
.bs-wide.bs-b-Nav .toolgrid button>svg{box-sizing:border-box!important;width:100%!important;max-width:132px;height:auto!important;aspect-ratio:1;padding:20%!important;border-radius:26px!important}
.bs-wide.bs-b-Nav .toolgrid button>span:first-of-type{font-size:clamp(15px,calc(var(--vw,1vw)*1.15),18px)!important;max-width:100%!important}
.bs-wide.bs-b-Nav .toolgrid button>span:nth-of-type(2){font-size:14px!important;line-height:22px!important;margin-left:18px!important}
.bs-wide.bs-b-Nav h2{font-size:25px!important}
@media (min-width:1000px){.bs-wide.bs-b-Nav .toolgrid{grid-template-columns:repeat(8,minmax(0,1fr))!important}.bs-wide.bs-b-Nav .toolgrid button>svg{max-width:156px}}
.bs-wide.bs-b-Ptable #ptscroll>div{grid-template-columns:repeat(18,minmax(46px,1fr))!important;width:auto!important;min-width:max-content}
.bs-wide [role=dialog]:not([style*="inset:0"]){left:0!important;right:0!important;margin-left:auto!important;margin-right:auto!important;max-width:620px}
.bs-side{position:absolute;left:0;top:0;bottom:0;display:flex;flex-direction:column;border-right:2px solid rgba(90,104,98,.28);box-sizing:border-box;z-index:2}
.bs-side main{animation:none!important;padding-left:14px!important;padding-right:14px!important}
.bs-side header{border-radius:0 0 24px 0;padding-left:10px!important;padding-right:10px!important}
.bs-split>header{border-radius:0 0 24px 24px}
.bs-rail main{padding-bottom:36px!important}
.bs-rail.bs-hasbar main{padding-bottom:110px!important}.bs-rail .bs-side main{padding-bottom:36px!important}
.bs-rail>[data-w=bar]{bottom:0!important}
.bs-short header{height:56px!important}.bs-short header button{height:40px!important}
.bs-wide>main:not([data-plan])>[style*="grid-template-columns:repeat(2"],.bs-wide>main:not([data-plan])>[style*="grid-template-columns:1fr 1fr"]{grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr))!important;gap:14px!important}
@media (min-width:600px){.bs-b-Nav:not(.bs-wide) .toolgrid{grid-template-columns:repeat(8,minmax(0,1fr))!important}}
@media (min-width:1000px){.bs-wide:not(.bs-split)>main:not([data-plan])>[style*="grid-template-columns:repeat(2"]>*,.bs-wide:not(.bs-split)>main:not([data-plan])>[style*="grid-template-columns:1fr;"]>*{zoom:1.15}}
.bs-wide>main:not([data-plan])>[style*="grid-template-columns:1fr;"]{grid-template-columns:repeat(auto-fill,minmax(340px,1fr))!important}`;

  window.BSWide = { PLANS, LISTS, TWO, SPLIT, label, deal, CSS, rail: () => rail.matches, short: () => short.matches, onRail(f) { [rail, short].forEach(m => m.addEventListener && m.addEventListener("change", f)); } };
})();

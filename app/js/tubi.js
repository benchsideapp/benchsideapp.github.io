/* Tubi, the tube with a face. How full he is always means something: the to-dos done on Home, how far a protocol has got.
 * He is decoration: hidden from screen readers, never in the way of a tap, and Settings > Tubi switches him off everywhere.
 * BSTubi.svg(look)          the drawing
 * BSTubi.home(done, all)    behind the Today note
 * BSTubi.board(page, …)     on the tool screens; js/boards.js calls it on every drawing, before the page is shown */
(function () {
  "use strict";
  const INK = "#16201C", BODY = "M30 42H90V96L68 138Q60 147 52 138L30 96z", html = document.documentElement;
  const on = () => { try { return JSON.parse(localStorage.getItem("benchside.tubi")) !== false; } catch (e) { return true; } };
  const line = (d, w, c) => `<path d="${d}" fill="none" style="stroke:${c || INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot = (x, y, r, c, more) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"${more || ""}/>`;
  const eyes = (r, y) => `<g class="eyes">${dot(48, y, r, INK)}${dot(72, y, r, INK)}${dot(50.2, y - 2.2, r * 0.35, "#FFFFFF")}${dot(74.2, y - 2.2, r * 0.35, "#FFFFFF")}</g>`;
  const FACE = {
    happy: () => eyes(6, 80) + line("M52 92q8 9 16 0", 4),
    ring: () => eyes(7, 79) + dot(60, 97, 6.5, INK),
    sleep: () => line("M42 81q6 6 12 0M66 81q6 6 12 0M55 95q5 4 10 0", 4),
    cheer: () => line("M42 82q6-8 12 0M66 82q6-8 12 0", 4.5) + `<path d="M50 91h20q-2 13-10 13t-10-13z" fill="${INK}"/>`,
    look: () => `<g class="eyes">${dot(48, 80, 6.5, "#FFFFFF", ` stroke="${INK}" stroke-width="3"`)}${dot(72, 80, 6.5, "#FFFFFF", ` stroke="${INK}" stroke-width="3"`)}${dot(50.5, 82, 3.6, INK)}${dot(74.5, 82, 3.6, INK)}</g>` + line("M55 95q5 3 10 0", 4)
  };
  const ARMS = { wave: "M30 86Q14 92 14 108M90 84Q108 80 112 60", pencil: "M30 86Q12 88 10 104M90 88Q106 92 112 80", up: "M30 80L8 56M90 80L112 56", down: "M30 86Q16 92 15 106M90 86Q104 92 105 106" };
  /** look: { w: width, mood, arms, fill: 0 to 1, col, sw: line weight } */
  function svg(o) {
    const f = Math.max(0.06, Math.min(1, o.fill == null ? 0.5 : o.fill)), top = 134 - 84 * f, sw = o.sw || 6, col = o.col || "var(--amb)", arms = ARMS[o.arms] || "", vw = arms ? 150 : 86, vx = arms ? -10 : 17;
    const pen = o.arms === "pencil" ? `<g transform="translate(112 80) rotate(28)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"><rect x="-5" y="-38" width="10" height="46" rx="1" style="fill:${col}"/><path d="M-5 8L0 20L5 8z" fill="#FFFFFF"/><rect x="-5" y="-46" width="10" height="9" rx="2" fill="#E98A7C"/></g>` : "";
    return `<svg width="${o.w}" height="${Math.round(o.w * 136 / vw)}" viewBox="${vx} 14 ${vw} 136" aria-hidden="true" style="display:block;flex:none;overflow:visible"><clipPath id="bsTubi"><path d="${BODY}"/></clipPath>${arms ? line(arms, sw, "var(--limb,#16201C)") : ""}<path d="${BODY}" fill="#FFFFFF"/><g clip-path="url(#bsTubi)"><path d="M20 ${top.toFixed(1)}q15-7 30 0t30 0 30 0V150H20z" style="fill:${col}" fill-opacity=".78"/></g>${line(BODY, sw)}<rect x="23" y="24" width="74" height="18" rx="7" style="fill:${col}" stroke="${INK}" stroke-width="${sw}"/>${dot(39, 91, 4.5, "#E2603E", ' fill-opacity=".5"')}${dot(81, 91, 4.5, "#E2603E", ' fill-opacity=".5"')}${(FACE[o.mood] || FACE.happy)()}${pen}</svg>`;
  }
  const node = (css, inner) => { const d = document.createElement("div"); d.className = "tubi"; d.setAttribute("aria-hidden", "true"); d.style.cssText = "pointer-events:none;" + css; d.innerHTML = inner; return d; };

  /* Home: he looks over the top of the Today note. Asleep late at night, delighted when everything is ticked. */
  function home(done, all) {
    if (!on()) return ""; const h = new Date().getHours(), mood = all && done === all ? "cheer" : h >= 23 || h < 5 ? "sleep" : "happy";
    return `<div class="tubi tbhome" aria-hidden="true"><div>${svg({ w: 108, mood, arms: mood === "cheer" ? "up" : mood === "sleep" ? "down" : "wave", fill: all ? 0.12 + 0.88 * done / all : 0.42, sw: 5.5 })}</div></div>`;
  }

  /* The last lines of the greeting end before him. How tall the greeting is depends on that, so it is measured, at most three times. */
  function room() {
    const box = document.querySelector(".hib"), hole = box && box.querySelector(".hole"); if (!hole) return; hole.style.setProperty("--h", "0px");
    for (let i = 0, was = 0; i < 3; i++) { const h = box.offsetHeight; if (h === was) return; was = h; hole.style.setProperty("--h", h + "px"); }
  }
  ["resize", "bs-fit"].forEach(k => addEventListener(k, () => requestAnimationFrame(room))); if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", room);

  /* Tool screens. page: what is about to be shown, still off screen. v: the values it was drawn with. W: its width. */
  const BOARD = {
    // the empty place at the end of a row of tools
    Nav(page, v, W) {
      if (v.hasQ) return; const cols = W >= 1000 ? 8 : W >= 700 ? 4 : W >= 600 ? 8 : Math.max(1, Math.floor((W - 28) / 82));
      const g = Array.from(page.querySelectorAll(".toolgrid")).find(x => x.children.length % cols);
      if (g) g.appendChild(node("display:grid;place-items:center;height:70px", svg({ w: W >= 700 ? 84 : 66, mood: "look", arms: "down", fill: 0.5 })));
    },
    Protocols(page, v, W) {
      if (v.isRun) { // he stands on the step you are at, as full as the run is done
        const bar = v.fewSteps && page.querySelector(".bs-level~main [aria-hidden=true][style*='justify-content:space-between']"), i = v.stepNo - 1, at = bar && bar.children[i]; if (!at) return;
        at.style.position = "relative"; at.appendChild(node("position:absolute;left:50%;bottom:9px;width:30px;margin-left:-15px;z-index:1", svg({ w: 30, fill: i / Math.max(1, v.stepTotal - 1), sw: 8 })));
        const words = bar.previousElementSibling; if (words) { words.style.justifyContent = i < v.stepTotal / 2 ? "flex-end" : "flex-start"; words.style.gap = "10px"; } // the words go to the side he isn't on
        return;
      }
      if (!v.hasItems || W >= 700 || v.selecting || v.reordering) return; // a list with an odd card at the end
      const c = page.querySelector("main [role=button][aria-label]"), g = c && c.parentNode; if (!g || !/repeat\(2/.test(g.getAttribute("style") || "") || g.children.length % 2 === 0) return;
      g.appendChild(node("display:grid;place-items:center", svg({ w: 112, arms: "pencil", fill: 0.36 })));
    },
    // the tubes on the timer cards are his family: awake while they run, asleep while they wait, startled when they are done
    Timer(page) {
      page.querySelectorAll("svg[aria-label$='of the time left']").forEach(s => {
        const t = s.parentNode ? s.parentNode.textContent : "", mood = /Finished/.test(t) ? "ring" : /Running/.test(t) ? "run" : "rest", w = c => ` fill="none" stroke="${INK}" stroke-width="${c}" stroke-linecap="round"`;
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.innerHTML = (mood === "rest" ? `<path d="M12.5 40.5q2.5 2.5 5 0M22.5 40.5q2.5 2.5 5 0"${w(1.8)}/>` : dot(15, 40, 2.5, INK) + dot(25, 40, 2.5, INK) + dot(15.9, 39.1, 0.9, "#FFFFFF") + dot(25.9, 39.1, 0.9, "#FFFFFF")) +
          (mood === "ring" ? dot(20, 47.5, 2.6, INK) : `<path d="M16.5 45.5q3.5 4 7 0"${w(1.8)}/>`) + dot(11.8, 45, 2, "#E2603E", ' fill-opacity=".45"') + dot(28.2, 45, 2, "#E2603E", ' fill-opacity=".45"');
        const glass = s.querySelector("rect"); if (glass) glass.setAttribute("fill", "#FFFFFF"); // white in dark mode too, or his face is lost
        s.appendChild(g);
      });
    },
    Dilution(page, v, W) {
      const m = page.querySelector("main"); if (!v.hint || !m || W >= 700) return;
      m.appendChild(node("flex:0 0 auto;display:flex;align-items:center;justify-content:center;gap:22px;padding-top:26px", svg({ w: 132, mood: "look", arms: "down", fill: 0.1, col: "#8DB9DA", sw: 5 }) +
        `<div style="position:relative;background:var(--surface);border:2px solid var(--out);border-radius:18px;padding:11px 15px;font-size:16px;font-weight:600;line-height:1.35;color:var(--ink);max-width:150px;box-sizing:border-box"><svg width="18" height="22" viewBox="0 0 18 22" style="position:absolute;left:-17px;top:16px"><path d="M18 2L2 15L18 19" style="fill:var(--surface);stroke:var(--out)" stroke-width="2" stroke-linejoin="round"/><path d="M16.5 1H18V20H16.5z" style="fill:var(--surface)"/></svg>Fill in the numbers and I fill up.</div>`));
    }
  };
  function board(page, name, v, W) { if (BOARD[name] && v && on()) { try { BOARD[name](page, v, W); } catch (e) { console.warn("Tubi", e); } } }

  /* He waits below the note until the opening has run past him, then pops up. He blinks now and then while someone is looking. */
  const calm = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  function wait() { if (!calm) html.classList.add("tb-wait"); }
  function pop() { if (!html.classList.contains("tb-wait")) return; html.classList.remove("tb-wait"); html.classList.add("tb-pop"); setTimeout(() => html.classList.remove("tb-pop"), 900); }
  if (!calm) setInterval(() => { if (document.hidden) return; const e = document.querySelector(".tbhome .eyes"); if (e) { e.classList.add("shut"); setTimeout(() => e.classList.remove("shut"), 140); } }, 5200);
  const show = () => { html.classList.toggle("no-tubi", !on()); if (on()) html.style.removeProperty("--tubi"); else html.style.setProperty("--tubi", "none"); };
  show();
  window.BSTubi = { on, svg, home, room, board, wait, pop, set(v) { try { localStorage.setItem("benchside.tubi", JSON.stringify(!!v)); } catch (e) { /* storage is off */ } show(); } };
})();

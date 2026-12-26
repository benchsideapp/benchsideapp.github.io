/* BenchSide opening: the flask fills, the tick is drawn, and the amber runs down, uncovers the app and comes to rest as the bar at the bottom
 * (on a tablet it runs to the side, into the bar there). On a first launch it comes to rest as the liquid of the login page, in the same two places. The wave there is what it lands as.
 * On every fresh launch, never when the app comes back from the background. A tap skips it; with reduced motion it is a still picture for a moment.
 * Loaded first in <body>, so nothing flashes before it. The app draws itself underneath meanwhile: this never holds it up.
 * BSSplash.flask(cls) is the same drawing for the login page. */
(function () {
  "use strict";
  const pref = k => { try { return JSON.parse(localStorage.getItem("benchside." + k)); } catch (e) { return null; } };
  const calm = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  let uid = 0;
  // the app's logo (assets/logo-source.png) redrawn as strokes, so each part can move
  function flask(cls) {
    const c = "bsfl" + (++uid), wave = "M-520 0C-476-22-434-22-390 0S-304 22-260 0-174-22-130 0-44 22 0 0 86-22 130 0 216 22 260 0 346-22 390 0 476 22 520 0V220H-520Z";
    return `<svg class="bsfl ${cls || ""}" viewBox="0 0 512 512" aria-hidden="true"><defs><clipPath id="${c}"><path d="M179 100V172Q179 186 171 198L80 352C66 377 80 404 104 404H330C356 404 372 388 372 366L258 198Q250 186 250 172V100Z"/></clipPath></defs>
      <g clip-path="url(#${c})"><g class="lv"><g class="wv b"><path d="${wave}"/></g><g class="wv f"><path d="${wave}"/></g></g>
        <g class="bb"><circle cx="150" cy="392" r="9"/><circle cx="205" cy="396" r="6"/><circle cx="176" cy="398" r="5"/><circle cx="232" cy="394" r="8"/></g></g>
      <g class="gl"><path d="M162 98V170Q162 184 154 196L46 352C20 392 48 438 90 438H335C372 438 394 408 389 366"/><path d="M267 98V170Q267 184 275 196L333 277"/><rect x="108" y="55" width="213" height="53" rx="26.500"/></g>
      <path class="hl" pathLength="100" d="M245 356L284 396L393 288"/><path class="tk" pathLength="100" d="M245 356L284 396L393 288"/>
      <g class="ln"><rect x="338" y="147" width="156" height="34" rx="17"/><rect x="371" y="210" width="123" height="34" rx="17"/></g></svg>`;
  }
  const css = document.createElement("style");
  css.textContent = `
.bsfl{display:block;overflow:visible;--am:var(--glow,#A9660F)}
.bsfl .gl path{fill:none;stroke:#FFFDF9;stroke-width:36}.bsfl .gl rect{fill:#FFFDF9}.bsfl .hl,.bsfl .tk{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:100 200}.bsfl .hl{stroke:var(--am);stroke-width:78}.bsfl .tk{stroke:#FFFDF9;stroke-width:38}
.bsfl .ln rect{fill:#FFFDF9;opacity:.76}.bsfl .lv{transform:translateY(292px)}.bsfl .wv path{fill:var(--fill,#F8D795)}.bsfl .wv.b{opacity:.5}
.bsfl .bb circle{fill:var(--am);opacity:0}
.bsfl .wv{animation:bsW 3.6s linear infinite}.bsfl .wv.b{animation-duration:5.2s;animation-direction:reverse}
.bsfl .bb circle{animation:bsB 2.6s ease-in infinite}.bsfl .bb :nth-child(2){animation-delay:.7s}.bsfl .bb :nth-child(3){animation-delay:1.3s}.bsfl .bb :nth-child(4){animation-delay:1.9s}
@keyframes bsW{to{transform:translateX(260px)}}@keyframes bsB{0%{transform:none;opacity:0}15%{opacity:.4}80%{opacity:.35}100%{transform:translateY(-92px);opacity:0}}
#splash{position:fixed;inset:0;z-index:100;overflow:hidden;color:#FFFDF9;font-family:Figtree,system-ui,sans-serif;text-align:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
#splash .coats,#splash .coat{position:absolute;inset:0;will-change:transform}#splash .coat.dk{background:var(--glow,#A9660F)}#splash .coat.lt{background:var(--amb,#F2BE62);opacity:0;will-change:opacity}
#splash .dk .wave .f{fill:var(--glow,#A9660F)}#splash .dk .wave .b{fill:color-mix(in srgb,var(--glow,#A9660F) 78%,#FFFFFF)}
#splash .con{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;box-sizing:border-box}
#splash .bsfl{width:min(calc(var(--vw,1vw)*46),calc(var(--vh,1vh)*34),230px);height:auto}
#splash b{font-size:clamp(34px,calc(var(--vw,1vw)*9),46px);line-height:1.1;font-weight:700;letter-spacing:-.01em}#splash span{font-size:clamp(16px,calc(var(--vw,1vw)*4.4),20px);line-height:1.35;opacity:.9;max-width:20em}
#splash.go .bsfl{animation:bsPop .6s cubic-bezier(.2,1.3,.4,1) backwards}
#splash.go .lv{animation:bsFill 1.05s .25s cubic-bezier(.3,.1,.2,1) backwards}
#splash.go .hl{animation:bsDraw .38s 1.12s cubic-bezier(.4,0,.2,1) backwards}#splash.go .tk{animation:bsDraw .38s 1.15s cubic-bezier(.4,0,.2,1) backwards}
#splash.go .ln rect{animation:bsLine .42s 1.3s cubic-bezier(.2,.9,.3,1) backwards}#splash.go .ln :nth-child(2){animation-delay:1.4s}
#splash.go b{animation:bsUp .5s .95s cubic-bezier(.2,.9,.3,1) backwards}#splash.go span{animation:bsUp .5s 1.15s cubic-bezier(.2,.9,.3,1) backwards}
#splash.leaving{pointer-events:none}#splash.calm.leaving{opacity:0;transition:opacity .2s}
@keyframes bsPop{from{opacity:0;transform:scale(.72)}}@keyframes bsFill{from{transform:translateY(440px)}}@keyframes bsDraw{from{stroke-dashoffset:101}}@keyframes bsLine{from{opacity:0;transform:translateX(60px)}}@keyframes bsUp{from{opacity:0;transform:translateY(18px)}}
@media (prefers-reduced-motion:reduce){.bsfl *,#splash *{animation:none!important}}`;
  document.head.appendChild(css);

  /* The bar's wave, the same drawing as in index.html (tools/checks/pour_tap.py compares them). */
  const WAVE = `<div class="wave" aria-hidden="true"><svg viewBox="0 0 2400 24" preserveAspectRatio="none"><path class="b" d="M0 10.56C60 -1.14 130 -1.14 200 9.78S330 20.7 400 10.56C460 -1.14 530 -1.14 600 9.78S730 20.7 800 10.56C860 -1.14 930 -1.14 1000 9.78S1130 20.7 1200 10.56C1260 -1.14 1330 -1.14 1400 9.78S1530 20.7 1600 10.56C1660 -1.14 1730 -1.14 1800 9.78S1930 20.7 2000 10.56C2060 -1.14 2130 -1.14 2200 9.78S2330 20.7 2400 10.56V22.6H0Z"/></svg><svg viewBox="0 0 2400 24" preserveAspectRatio="none"><path class="f" d="M0 16.02C60 21.48 130 20.7 200 14.46S330 8.22 400 16.02C460 21.48 530 20.7 600 14.46S730 8.22 800 16.02C860 21.48 930 20.7 1000 14.46S1130 8.22 1200 16.02C1260 21.48 1330 20.7 1400 14.46S1530 8.22 1600 16.02C1660 21.48 1730 20.7 1800 14.46S1930 8.22 2000 16.02C2060 21.48 2130 20.7 2200 14.46S2330 8.22 2400 16.02V24H0Z"/></svg></div><div class="wave side" aria-hidden="true"><svg viewBox="0 0 24 2400" preserveAspectRatio="none"><path class="b" d="M13.44 0C25.14 60 25.14 130 14.22 200S3.3 330 13.44 400C25.14 460 25.14 530 14.22 600S3.3 730 13.44 800C25.14 860 25.14 930 14.22 1000S3.3 1130 13.44 1200C25.14 1260 25.14 1330 14.22 1400S3.3 1530 13.44 1600C25.14 1660 25.14 1730 14.22 1800S3.3 1930 13.44 2000C25.14 2060 25.14 2130 14.22 2200S3.3 2330 13.44 2400H1.4V0Z"/></svg><svg viewBox="0 0 24 2400" preserveAspectRatio="none"><path class="f" d="M7.98 0C2.52 60 3.3 130 9.54 200S15.78 330 7.98 400C2.52 460 3.3 530 9.54 600S15.78 730 7.98 800C2.52 860 3.3 930 9.54 1000S15.78 1130 7.98 1200C2.52 1260 3.3 1330 9.54 1400S15.78 1530 7.98 1600C2.52 1660 3.3 1730 9.54 1800S15.78 1930 7.98 2000C2.52 2060 3.3 2130 9.54 2200S15.78 2330 7.98 2400H0V0Z"/></svg></div>`;
  const $ = s => document.querySelector(s), clamp = v => Math.max(0, Math.min(1, v)), ease = u => u * u * u * (u * (u * 6 - 15) + 10);
  const frames = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  let el = null, timer = 0;
  function end(e) {
    if (!el) return; const sp = el, quick = !!(e && e.type === "click"); el = null; clearTimeout(timer); removeEventListener("hashchange", end); sp.classList.add("leaving");
    const bars = () => { if (window.BSTheme && BSTheme.bars) BSTheme.bars(null); };
    if (calm || !sp.animate) { bars(); setTimeout(() => sp.remove(), calm ? 220 : 0); if (window.BSTubi) BSTubi.pop(); } else pour(sp, quick ? 720 : 1000, bars);
    window.dispatchEvent(new Event("bs-splash-end"));
  }
  /* Where the liquid is going: down to the top of the bar, left to the side of it, or out of the picture. */
  function pour(sp, ms, bars) {
    const wel = window.BSWelcome && BSWelcome.liquid(), tabs = $("nav.tabs"), nav = wel ? wel.node : tabs && getComputedStyle(tabs).display !== "none" ? tabs : null, at = nav ? BSFit.rect(nav) : null, all = BSFit.rect(sp), side = wel ? wel.side : !!at && at.height > at.width;
    const far = side ? at.right - all.right : at ? at.top - all.top : all.height + 60, move = side ? "X" : "Y", coats = sp.querySelector(".coats"), con = sp.querySelector(".con"), waves = sp.querySelectorAll(".wave");
    // the same moment of the same wave, so that nothing jumps when the bar takes over
    if (at) { sp.style.setProperty("--tab", nav.style.getPropertyValue("--tab") || 0); const own = nav.querySelectorAll(".wave svg"), n = own.length; sp.querySelectorAll(".wave svg").forEach((x, i) => { const a = x.getAnimations()[0], b = own[i % n].getAnimations()[0]; if (a && b && b.startTime != null) a.startTime = b.startTime; }); }
    const run = frames(40, u => ({ transform: `translate${move}(${(far * ease(Math.pow(u, 1.08))).toFixed(2)}px)` })), t = { duration: ms, easing: "linear", fill: "both" };
    coats.animate(run, t); con.animate(run.map((k, i) => Object.assign({ opacity: 1 - clamp((i / 40 - 0.12) / 0.5) }, k)), t);
    sp.querySelector(".lt").animate(frames(20, u => ({ opacity: clamp((u - 0.1) / 0.75) })), t);
    const swell = (k, dur) => w => w.animate(frames(20, u => ({ transform: `scale${side ? "X" : "Y"}(${(1 + k(u)).toFixed(3)})` })), { duration: dur, easing: "linear" });
    waves.forEach(swell(u => 1.9 * Math.sin(Math.PI * u), ms));
    setTimeout(bars, ms * 0.24); if (window.BSTubi) setTimeout(BSTubi.pop, ms * 0.6);
    setTimeout(() => {
      sp.remove(); if (!at) return; // the bar takes over: it bobs once, and its buttons float up
      if (!side) nav.animate(frames(40, u => ({ translate: `0 ${(9 * Math.exp(-5.4 * u) * Math.sin(12.35 * u)).toFixed(2)}px` })), { duration: 1300, easing: "linear" });
      nav.querySelectorAll(".wave").forEach(swell(u => 7.1 * u * Math.exp(-5.5 * u) * (1 - u), 1300));
      nav.querySelectorAll(wel ? ".wh>*,.wbox>*" : ".in>a").forEach((a, i) => a.animate([{ opacity: 0, translate: "0 30px" }, { opacity: 1, translate: "0 -4px", offset: 0.68 }, { opacity: 1, translate: "0 0" }], { duration: 400, delay: i * 50, easing: "cubic-bezier(.25,.8,.35,1)", fill: "backwards" }));
    }, ms);
  }
  /* The bar keeps moving while the app is being used. After a minute without a touch it slows down and rests, and so does the battery; a touch sets it going again. */
  let rest = 0; const still = on => document.documentElement.classList.toggle("still", on);
  const awake = () => { if (rest === 0 || document.documentElement.classList.contains("still")) still(false); clearTimeout(rest); rest = setTimeout(() => still(true), 60000); };
  if (!calm) { ["pointerdown", "scroll", "keydown"].forEach(k => addEventListener(k, awake, { passive: true, capture: true })); document.addEventListener("visibilitychange", () => { if (document.hidden) still(true); else awake(); }); awake(); }
  function show() {
    if (el) return; const h = new Date().getHours(), g = pref("gProfile") || {}, name = String(pref("userName") || g.name || "").trim().split(/\s+/)[0].slice(0, 30);
    el = document.createElement("div"); el.id = "splash"; el.className = calm ? "calm" : "go"; el.setAttribute("role", "img"); el.setAttribute("aria-label", "BenchSide");
    el.innerHTML = `<div class="coats"><div class="coat dk">${WAVE}</div><div class="coat lt">${WAVE}</div></div><div class="con">${flask()}<b>BenchSide</b><span></span></div>`; if (window.BSTubi) BSTubi.wait();
    el.querySelector(".con>span").textContent = pref("welcomed") ? ((window.BSQuips && BSQuips.hello(new Date())) || (h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening")) + (name ? ", " + name : "") : "Your lab bench, in your pocket";
    el.addEventListener("click", end); addEventListener("hashchange", end); // a tapped notification goes straight to its screen
    if (window.BSTheme && BSTheme.bars) BSTheme.bars("dark");
    document.body.appendChild(el); timer = setTimeout(end, calm ? 900 : 2350);
  }
  const at = (location.hash || "#home").slice(1);
  // The page loads once per launch. While the app sits in the background it stays loaded, so coming back never runs this file; once the phone has cleared it from memory,
  // the next launch loads it again and the opening plays. On the website: once per tab, and not on the way back from Google's sign-in page.
  const app = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()), nav = performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
  const fresh = () => {
    if (nav && nav.type !== "navigate") return false; // a reload or a step back is not a launch
    if (app) return true;
    if (/[?&](code|error)=/.test(location.search)) return false;
    try { if (sessionStorage.getItem("bsOpened")) return false; sessionStorage.setItem("bsOpened", "1"); } catch (e) { /* storage is off */ }
    return true;
  };
  if ((at === "home" || at === "") && fresh()) show();
  window.BSSplash = { show, end, flask, WAVE, get open() { return !!el; } };
})();

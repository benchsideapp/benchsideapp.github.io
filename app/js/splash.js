/* BenchSide opening: the flask fills, the tick is drawn, and the amber drains upwards to show the app.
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
#splash{position:fixed;inset:0;z-index:100;background:var(--glow,#A9660F);color:#FFFDF9;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font-family:Figtree,system-ui,sans-serif;text-align:center;cursor:pointer;-webkit-tap-highlight-color:transparent;padding:24px;box-sizing:border-box}
#splash .edge{position:absolute;left:0;right:0;top:calc(100% - 1px);height:64px;width:100%;fill:var(--glow,#A9660F)}
#splash .bsfl{width:min(46vw,34vh,230px);height:auto}
#splash b{font-size:clamp(34px,9vw,46px);line-height:1.1;font-weight:700;letter-spacing:-.01em}#splash span{font-size:clamp(16px,4.4vw,20px);line-height:1.35;opacity:.9;max-width:20em}
#splash.go .bsfl{animation:bsPop .6s cubic-bezier(.2,1.3,.4,1) backwards}
#splash.go .lv{animation:bsFill 1.05s .25s cubic-bezier(.3,.1,.2,1) backwards}
#splash.go .hl{animation:bsDraw .38s 1.12s cubic-bezier(.4,0,.2,1) backwards}#splash.go .tk{animation:bsDraw .38s 1.15s cubic-bezier(.4,0,.2,1) backwards}
#splash.go .ln rect{animation:bsLine .42s 1.3s cubic-bezier(.2,.9,.3,1) backwards}#splash.go .ln :nth-child(2){animation-delay:1.4s}
#splash.go b{animation:bsUp .5s .95s cubic-bezier(.2,.9,.3,1) backwards}#splash.go span{animation:bsUp .5s 1.15s cubic-bezier(.2,.9,.3,1) backwards}
#splash.out{transform:translateY(calc(-100% - 64px));transition:transform .62s cubic-bezier(.65,0,.25,1);pointer-events:none}
#splash.calm.out{transform:none;opacity:0;transition:opacity .2s}
@keyframes bsPop{from{opacity:0;transform:scale(.72)}}@keyframes bsFill{from{transform:translateY(440px)}}@keyframes bsDraw{from{stroke-dashoffset:101}}@keyframes bsLine{from{opacity:0;transform:translateX(60px)}}@keyframes bsUp{from{opacity:0;transform:translateY(18px)}}
@media (prefers-reduced-motion:reduce){.bsfl *,#splash *{animation:none!important}}`;
  document.head.appendChild(css);

  let el = null, timer = 0;
  function end() {
    if (!el) return; const e = el; el = null; clearTimeout(timer); removeEventListener("hashchange", end); e.classList.add("out"); setTimeout(() => e.remove(), calm ? 220 : 660);
    window.dispatchEvent(new Event("bs-splash-end"));
  }
  function show() {
    if (el) return; const h = new Date().getHours(), g = pref("gProfile") || {}, name = String(pref("userName") || g.name || "").trim().split(/\s+/)[0].slice(0, 30);
    el = document.createElement("div"); el.id = "splash"; el.className = calm ? "calm" : "go"; el.setAttribute("role", "img"); el.setAttribute("aria-label", "BenchSide");
    el.innerHTML = flask() + "<b>BenchSide</b><span></span>" + '<svg class="edge" viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 0H400V14C350 40 310 40 260 22S150-6 90 18 20 34 0 22Z"/></svg>';
    el.querySelector("span").textContent = pref("welcomed") ? (h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening") + (name ? ", " + name : "") : "Your lab bench, in your pocket";
    el.addEventListener("click", end); addEventListener("hashchange", end); // a tapped notification goes straight to its screen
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
  window.BSSplash = { show, end, flask, get open() { return !!el; } };
})();

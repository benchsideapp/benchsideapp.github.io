/* BenchSide 2.8.1: runs the approved mockup boards as app screens, so a screen looks exactly like its board.
   Each board is its markup + styles + logic (generated into js/boards-gen.js by scripts/port_boards.py).
   A board renders into its own shadow root, so the app's older styles cannot change it and its styles stay inside. */
(function () {
  "use strict";
  const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ESC[c]);
  const EVENTS = { onclick: "click", onchange: "change", oninput: "change", onpaste: "paste" };

  class DCLogic {
    constructor(p) { this.props = p || {}; this.state = {}; this.W = 390; }
    setState(u) {
      const n = typeof u === "function" ? u(this.state) : u;
      this.state = Object.assign({}, this.state, n);
      if (this.__host) this.__host.schedule();
    }
  }
  window.DCLogic = DCLogic;

  /* Dark theme: the boards are drawn in light. In dark mode every colour on a board is mapped the way the app's
     own dark theme is built: page and cards go grey, pastel tints become deep tints of the same hue, ink and
     lines flip, and accents are lifted so they read on grey. Illustrations (liquids, caps) keep their colours. */
  const isDark = () => document.documentElement.getAttribute("data-theme") === "dark";
  const darkCache = {};
  function darkHex(hex) {
    const k = hex.toUpperCase(); if (darkCache[k]) return darkCache[k];
    let h6 = k.slice(1); if (h6.length === 3) h6 = h6.split("").map(c => c + c).join("");
    const r = parseInt(h6.slice(0, 2), 16) / 255, g = parseInt(h6.slice(2, 4), 16) / 255, b = parseInt(h6.slice(4, 6), 16) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, sat = 0; const l = (mx + mn) / 2;
    if (mx !== mn) { const d = mx - mn; sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    let L = l, S = sat;
    if (sat < 0.12 || (sat < 0.24 && l < 0.5)) { L = l >= 0.97 ? 0.2294 : l >= 0.93 ? 0.1725 : l > 0.5 ? 0.2 + (1 - l) * 0.75 : 0.95 - l * 0.5; h = 0.583; S = 0.045; } // white cards, the page, lines, text: greys, never black
    else if (l >= 0.79) { L = 0.22 + (1 - l) * 0.46; S = Math.min(0.42, sat * 0.42); }
    else if (l <= 0.22) { L = 0.93; S = sat * 0.25; }
    else if (l < 0.6) { L = Math.min(0.8, Math.max(0.7, l + 0.32)); S = sat * 0.85; }
    const q = L < 0.5 ? L * (1 + S) : L + S - L * S, p2 = 2 * L - q;
    const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p2 + (q - p2) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p2 + (q - p2) * (2 / 3 - t) * 6 : p2; };
    const to = v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0");
    return (darkCache[k] = "#" + (S === 0 ? to(L) + to(L) + to(L) : to(f(h + 1 / 3)) + to(f(h)) + to(f(h - 1 / 3))).toUpperCase());
  }
  // see-through white panels on a tinted card become see-through black ones; the white shine drawn on glass (fill, stroke) stays
  const toDark = str => str.replace(/(background(?:-color)?:\s*)rgba\(255,\s*255,\s*255,/g, "$1rgba(42,44,46,").replace(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z])/g, darkHex);

  const defs = {};
  const compiled = {};
  function compile(name) {
    if (!compiled[name]) { const t = document.createElement("template"); t.innerHTML = defs[name].html; if (window.BSWide) BSWide.label(t.content, name); compiled[name] = t.content; }
    return compiled[name];
  }
  function lookup(scope, path) {
    path = path.trim();
    if (path === "true") return true;
    if (path === "false") return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    const parts = path.split(".");
    let v;
    for (let i = scope.length - 1; i >= 0; i--) { if (scope[i] && parts[0] in scope[i]) { v = scope[i][parts[0]]; break; } }
    for (let k = 1; k < parts.length && v != null; k++) v = v[parts[k]];
    return v;
  }
  const RX = /\{\{([^}]+)\}\}/g;
  const whole = s => { const m = /^\s*\{\{([^}]+)\}\}\s*$/.exec(s); return m ? m[1] : null; };
  const fill = (s, scope) => s.replace(RX, (_, p) => { const v = lookup(scope, p); return v == null ? "" : String(v); });

  function renderNodes(nodes, scope, ctx) {
    let out = "";
    for (const n of nodes) out += renderNode(n, scope, ctx);
    return out;
  }
  function renderNode(n, scope, ctx) {
    if (n.nodeType === 3) return esc(fill(n.nodeValue, scope));
    if (n.nodeType !== 1) return "";
    const tag = n.localName;
    if (tag === "sc-for") {
      const list = lookup(scope, whole(n.getAttribute("list")) || "") || [];
      const as = n.getAttribute("as") || "item";
      let out = "";
      list.forEach((item, i) => { out += renderNodes(n.childNodes, scope.concat([{ [as]: item, $index: i }]), ctx); });
      return out;
    }
    if (tag === "sc-if") {
      const v = lookup(scope, whole(n.getAttribute("value")) || "");
      return v ? renderNodes(n.childNodes, scope, ctx) : "";
    }
    let attrs = "";
    for (const a of Array.from(n.attributes)) {
      const name = a.name;
      if (name.startsWith("hint-")) continue;
      const ev = EVENTS[name.toLowerCase()];
      if (ev) {
        const fn = lookup(scope, whole(a.value) || "");
        if (typeof fn === "function") { ctx.handlers.push(fn); attrs += ` data-dc-${ev}="${ctx.handlers.length - 1}"`; }
        continue;
      }
      attrs += ` ${name}="${esc(fill(a.value, scope))}"`;
    }
    if (VOID.has(tag)) return `<${tag}${attrs}>`;
    return `<${tag}${attrs}>${renderNodes(n.childNodes, scope, ctx)}</${tag}>`;
  }

  function syncAttrs(a, b) {
    for (const at of Array.from(a.attributes)) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of Array.from(b.attributes)) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
    if (a.localName === "textarea" && a.getRootNode().activeElement !== a) { if (a.value !== b.textContent) a.value = b.textContent; }
    if ((a.localName === "input" || a.localName === "select") && a.getRootNode().activeElement !== a) {
      const v = b.getAttribute("value");
      if (v != null && a.value !== v) a.value = v;
      if (a.type === "checkbox") a.checked = b.hasAttribute("checked");
    }
  }
  function morph(live, next) {
    const L = Array.from(live.childNodes), N = Array.from(next.childNodes);
    for (let i = 0; i < N.length; i++) {
      const a = L[i], b = N[i];
      if (!a) { live.appendChild(b); continue; }
      if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { live.replaceChild(b, a); continue; }
      if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; continue; }
      syncAttrs(a, b);
      if (a.nodeType === 1 && a.hasAttribute("data-art")) continue; // js/art.js fills these
      morph(a, b);
    }
    for (let i = N.length; i < L.length; i++) L[i].remove();
  }

  class Host {
    constructor(el, name, props) {
      this.el = el; this.name = name;
      this.root = el.shadowRoot || el.attachShadow({ mode: "open" });
      const def = defs[name];
      this.root.innerHTML = `<style></style><div class="dc-root"></div>`;
      this.style = this.root.querySelector("style"); this.css0 = def.css; this.theme();
      this.box = this.root.querySelector(".dc-root");
      const C = def.make(DCLogic);
      this.c = new C(props || {});
      this.c.__host = this;
      this.persist = (props && props.persist) || null; this.key = props && props.storeKey; this.onRender = (props && props.onRender) || null;
      if (this.persist && this.key) { try { const saved = JSON.parse(localStorage.getItem(this.key) || "null"); if (saved) this.persist.forEach(k => { if (k in saved) this.c.state[k] = saved[k]; }); } catch (e) { /* keep the board's defaults */ } }
      this.handlers = [];
      this.pending = false;
      const fire = (type, e) => {
        let t = e.target;
        while (t && t !== this.box) {
          if (t.dataset && t.dataset["dc" + type[0].toUpperCase() + type.slice(1)] != null) {
            const fn = this.handlers[+t.dataset["dc" + type[0].toUpperCase() + type.slice(1)]];
            if (fn) { try { fn(e); } catch (err) { console.error(err); if (window.BSSafe) BSSafe.note(this.name + " tap", err); } this.flush(); }
            return;
          }
          t = t.parentNode;
        }
      };
      // which half of a tablet screen was tapped, and where: menus and sheets belong to that half
      this.box.addEventListener("click", e => {
        const p = e.target.closest ? e.target.closest(".bs-side,main,header") : null; if (!p) return;
        this.fromSide = !!e.target.closest(".bs-side"); const b = e.target.closest("button,[role=button]"); if (b) this.tapAt = BSFit.rect(b);
      }, true);
      if (window.ResizeObserver) { let w0 = el.clientWidth; this.ro = new ResizeObserver(() => { const w = el.clientWidth; if (w && w !== w0) { w0 = w; this.schedule(); } }); this.ro.observe(el); }
      /* Gloves: a tap that just misses a small button (within 12 px, and not on anything else that reacts) counts as a tap on it. */
      const LIVE = "button,a,input,select,textarea,label,[role=button],[data-dc-click]";
      this.box.addEventListener("click", e => {
        if (!e.isTrusted || !e.target.closest || e.target.closest(LIVE)) return;
        for (const d of [6, 12]) for (const [x, y] of [[0, -d], [0, d], [-d, 0], [d, 0], [-d, -d], [d, -d], [-d, d], [d, d]]) {
          const hit = this.root.elementFromPoint(e.clientX + x, e.clientY + y), b = hit && hit.closest && hit.closest("button"); if (!b || b.disabled) continue;
          const q = b.getBoundingClientRect(); if (Math.min(q.width, q.height) < 44) { e.stopPropagation(); b.click(); return; }
        }
      }, true);
      this.box.addEventListener("click", e => { // the chosen number of a time wheel: type it instead of scrolling
        const b = e.target.closest ? e.target.closest(".wopt[aria-selected=true]") : null, w = b && b.closest("[data-wheel]"); if (!w || !window.BSWheel || !this.typeWheel(w.getAttribute("data-wheel"))) return;
        e.stopImmediatePropagation(); BSWheel.open(this.typeWheel(w.getAttribute("data-wheel")));
      });
      this.box.addEventListener("click", e => fire("click", e));
      this.box.addEventListener("click", e => { const s = e.target.closest ? e.target.closest("[data-swbtn]") : null; if (s && window.BSApp && BSApp.swap) BSApp.swap(s); });
      this.box.addEventListener("input", e => fire("change", e));
      this.box.addEventListener("paste", e => fire("paste", e));
      /* "Swipe to exit": the knob has to be dragged across. A tap at the far end does nothing, and letting go early springs it back. */
      const exitBar = e => (e.target.localName === "input" && e.target.type === "range" && /^(Swipe|Slide) to exit/.test(e.target.getAttribute("aria-label") || "") ? e.target : null);
      const put = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true, composed: true })); };
      let hold = null;
      ["mousedown", "touchstart"].forEach(k => this.box.addEventListener(k, e => { if (exitBar(e)) e.preventDefault(); }, { passive: false }));
      this.box.addEventListener("pointerdown", e => { const el = exitBar(e); if (!el) return; const q = el.getBoundingClientRect(); hold = null; if (e.clientX - q.left > 96) return;
        hold = { id: e.pointerId, x: e.clientX, w: Math.max(60, q.width - 60), v: 0, name: el.getAttribute("aria-label") }; try { el.setPointerCapture(e.pointerId); } catch (x) { /* the pointer is already gone */ } });
      const bar = () => Array.from(this.box.querySelectorAll("input[type=range]")).find(x => hold && x.getAttribute("aria-label") === hold.name);
      this.box.addEventListener("pointermove", e => { if (!hold || e.pointerId !== hold.id) return; const el = bar(); if (!el) { hold = null; return; } const v = Math.round(Math.max(0, Math.min(1, (e.clientX - hold.x) / hold.w)) * 100); if (v !== hold.v) { hold.v = v; put(el, v); } });
      const release = e => { if (!hold || e.pointerId !== hold.id) return; const el = bar(), from = hold.v, t0 = performance.now(); hold = null; if (!el || from < 1) return;
        const step = now => { if (hold || this.dead || !el.isConnected) return; const k = Math.min(1, (now - t0) / 240); put(el, Math.round(from * Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
      this.box.addEventListener("pointerup", release); this.box.addEventListener("pointercancel", release);
      this.box.addEventListener("change", e => { if (e.target.localName === "select") fire("change", e); });
      this.render();
      if (this.c.componentDidMount) { try { this.c.componentDidMount(); } catch (e) { console.error(e); if (window.BSSafe) BSSafe.note(this.name, e); } }
    }
    /* What js/kit.js (BSWheel) needs to type into one wheel. Lengths of time carry over: 90 minutes becomes 1 h 30. A 12-hour wheel takes 14 as 2 PM. */
    typeWheel(key) {
      const defs = () => this.c.wheelDefs || {}, d = defs()[key]; if (!d || !d.vals || typeof d.vals[0] !== "number") return null;
      const el = k => this.box.querySelector(`[data-wheel="${k}"]`), grid = el(key) && el(key).parentNode.parentNode.parentNode; if (!grid) return null;
      const keys = Array.from(grid.querySelectorAll("[data-wheel]")).map(x => x.getAttribute("data-wheel")), nums = keys.filter(k => defs()[k] && typeof defs()[k].vals[0] === "number"), by = re => keys.find(k => defs()[k] && re.test(defs()[k].label));
      const last = d.vals[d.vals.length - 1], i = nums.indexOf(key), ap = by(/^AM/), H = by(/^Hours$/), M = by(/^Minutes$/), S = by(/^Seconds$/);
      return {
        at: () => { const w = el(key); return w ? w.previousElementSibling : null; }, into: this.root, label: d.label, get: () => { const n = defs()[key]; return n ? n.val : 0; },
        type: t => { const v = +t; if (d.vals.includes(v)) return v; if (H && (key === M || key === S)) return v; if (ap && key !== by(/^Minute$/) && v >= 0 && v < 24) return v; if (t.length === 2 && this.c.say) this.c.say(d.label + (/s$/.test(d.label) ? " go" : " goes") + " up to " + last); return null; },
        set: v => {
          if (ap && key !== by(/^Minute$/) && this.c.typedHour) { this.c.typedHour(v); this.flush(); return; }
          if (d.vals.includes(v)) { defs()[key].put(v); this.flush(); return; }
          if (ap) { defs()[key].put(v % 12 || 12); this.flush(); defs()[ap].put(v >= 12 ? "PM" : "AM"); this.flush(); return; }
          const now = k => (k === key ? v : defs()[k] ? defs()[k].val : 0), all = Math.min(86399, now(H) * 3600 + now(M) * 60 + now(S));
          [[H, Math.floor(all / 3600)], [M, Math.floor(all % 3600 / 60)], [S, all % 60]].forEach(([k, x]) => { if (defs()[k] && defs()[k].val !== x) { defs()[k].put(x); this.flush(); } });
        },
        step: n => { const c = defs()[key], k = c.vals.indexOf(c.val) + n; if (k >= 0 && k < c.vals.length) { c.put(c.vals[k]); this.flush(); } },
        next: i < nums.length - 1 ? () => this.typeWheel(nums[i + 1]) : null
      };
    }
    theme() { this.dark = isDark(); this.css = window.BSSkin ? BSSkin.css(this.css0, this.dark) : this.css0; this.style.textContent = BASE_CSS + (this.dark ? ":host{color-scheme:dark}" + toDark(this.css) : this.css); }
    schedule() { if (this.pending || this.dead) return; this.pending = true; requestAnimationFrame(() => { if (this.pending) this.render(); }); }
    flush() { if (this.pending) this.render(); }
    /* A board that cannot draw first goes back to its own list (an item or a sheet it was showing may be the cause). If that
       fails too, it shows a card with a way out. Saved items are never touched. */
    render() {
      this.pending = false;
      if (this.dead) return;
      if (this.oops) { this.oops.remove(); this.oops = null; }
      try { this.draw(); this.fails = 0; }
      catch (e) {
        console.error(e); if (window.BSSafe) BSSafe.note(this.name, e); this.fails = (this.fails || 0) + 1;
        const fresh = () => Object.assign({}, new (defs[this.name].make(DCLogic))(this.c.props).state);
        if (this.fails === 1) { try { const st = this.c.state, f = fresh(); ["folders", "trash", "view", "sort", "timers", "alarms"].forEach(k => { if (k in f && st[k] != null) f[k] = st[k]; }); this.c.state = f; this.draw(); this.fails = 0; return; } catch (e2) { /* the card */ } }
        if (!window.BSSafe) throw e;
        this.oops = BSSafe.card(this.el.parentNode || document.body, {
          text: "Try again, or start this screen fresh. Starting fresh keeps your saved items.",
          retry: () => { this.oops = null; this.fails = 1; this.render(); },
          reset: () => { this.oops = null; try { localStorage.removeItem(this.key); } catch (e3) { /* off */ } this.fails = 1; this.c.state = fresh(); this.render(); },
          home: () => { location.hash = "home"; }
        });
      }
    }
    draw() {
      const W = this.el.clientWidth || 390, wide = !!window.BSWide && W >= BSWide.TWO, plan = wide && (BSWide.PLANS[this.name] || [])[0];
      this.c.W = plan && plan[0] ? Math.floor((W - 56) / 2) + 32 : W; // boards that measure themselves get the width of their column
      const ctx = { handlers: [] };
      const paint = () => {
        const vals = this.c.renderVals();
        if (!vals.appBack) vals.appBack = () => window.BSApp && BSApp.back();
        if (!vals.appMenu) vals.appMenu = () => window.BSApp && BSApp.menu();
        if (!this.painting) this.vals = vals;
        let html = renderNodes(compile(this.name).childNodes, [vals], ctx);
        if (window.BSSkin) html = BSSkin.html(html, this.name, this.dark);
        if (this.dark) html = toDark(html);
        if (window.BSIcons) html = BSIcons.expand(html);
        const t = document.createElement("template"); t.innerHTML = html; return t.content;
      };
      const page = paint(); // paint() keeps the screen's own handlers in this.vals for the back gesture
      if (window.BSTubi) BSTubi.board(page, this.name, this.vals, this.el.clientWidth || 390);
      if (wide) this.widen(page, paint, W);
      this.handlers = ctx.handlers;
      morph(this.box, page);
      if (window.BSApp && BSApp.tide && (this.name === "Protocols" || this.name === "Nav")) { // main pages: full bar on the list, low once a protocol is open
        BSApp.tide(this.name === "Protocols" && !!this.box.querySelector("[aria-label^='Back']"));
        if (!this.tideOn) { this.tideOn = true; this.box.addEventListener("scroll", e => { const m = e.target; if (m.scrollHeight > m.clientHeight + 40 && m.clientHeight > innerHeight * 0.4) BSApp.scrolled(m.scrollTop); }, { capture: true, passive: true }); }
      }
      document.body.classList.toggle("poured", !!this.box.querySelector(".bs-dock")); // the page brings its own liquid: the bar's wave would cut through it
      if (window.BSArt) BSArt.fill(this.box);
      if (wide) this.settle();
      /* tool boards get a quick-change button beside the menu button (the app header does this on every other tool page) */
      if (window.BSApp && BSApp.swap && BSApp.swappable && BSApp.swappable() && !this.box.querySelector("[data-swbtn]")) {
        const last = q => { const l = this.box.querySelectorAll(q); return l[l.length - 1]; }, more = last('button[aria-label="More options"]'), bk = last('button[aria-label^="Back"]'); // on a tablet: in the open item's header
        if (more && bk && more.parentNode === bk.parentNode) {
          const b = more.cloneNode(false); b.removeAttribute("data-dc-click"); b.setAttribute("data-swbtn", "1"); b.setAttribute("aria-label", "Switch tool"); b.setAttribute("title", "Switch tool");
          b.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h13M17 12l4 4-4 4M21 16H8"/></svg>';
          [b, more, bk].forEach(x => { x.style.width = "44px"; x.style.height = "44px"; });
          more.parentNode.style.gap = "6px"; more.parentNode.style.paddingLeft = "10px"; more.parentNode.style.paddingRight = "10px";
          more.parentNode.insertBefore(b, more);
        }
      }
      const af = this.box.querySelector("[data-af=start],[data-af=end]");
      if (af && this.root.activeElement !== af) { try { af.focus(); const n = af.value ? af.value.length : 0, p = af.getAttribute("data-af") === "start" ? 0 : n; af.setSelectionRange(p, p); } catch (e) { /* not focusable */ } }
      if (this.persist && this.key) {
        const pick = {}; this.persist.forEach(k => { pick[k] = this.c.state[k]; });
        const js = JSON.stringify(pick);
        if (js !== this.saved) { this.saved = js; try { localStorage.setItem(this.key, js); } catch (e) { /* storage full or off */ } }
      }
      if (this.onRender) { try { this.onRender(this.c.state); } catch (e) { console.warn("board hook", e); } }
      this.layers();
      if (window.BenchFlask) { try { window.BenchFlask.paint(this.root); } catch (e) { console.warn("flask", e); } } // moving media in the cell culture flask
    }
    /* The back gesture (BSBack in js/kit.js). What is open on this screen, outermost first: an item or folder, then Focus mode, then sheets,
       menus and keypads (each has a cover behind it called "Close …"), then a question. Going back closes the last one with its own button. */
    openNow() {
      const st = this.c.state, out = [], back = () => { if (this.vals && this.vals.goBack) this.vals.goBack({ target: this.box }); };
      if (st.screen === "list") this.direct = false; // direct: a link opened this item, so back returns to where the link was
      if (st.screen && st.screen !== "list" && !this.direct && this.vals && this.vals.goBack) out.push(back);
      if (st.folder && (!st.screen || st.screen === "list")) out.push(back);
      if (st.selecting || st.reordering) out.push(back);
      // Focus mode and Pipetting mode: the bar you drag to leave them guards against stray taps, and a back gesture is not one
      const bar = this.box.querySelector("[role=dialog] input[type=range][aria-label*=' to exit']"), leave = bar && this.vals && (this.vals.swipeSet || this.vals.exitSlide); if (leave) out.push(() => leave({ target: { value: 100 } }));
      this.box.querySelectorAll("button[aria-label^='Close'][style*='inset:0'],button[aria-label^='Close'][style*='inset: 0']").forEach(b => out.push(() => b.click()));
      if (this.name === "Main" && st.focus) out.push(() => this.vals.closeKeypad());
      const ask = this.box.querySelector("[role=alertdialog]"), no = ask && ask.querySelector("button"); if (no) out.push(() => no.click());
      return out;
    }
    layers() {
      if (!window.BSBack || this.dead) return;
      const L = this.lay || (this.lay = []), n = this.openNow().length;
      while (L.length > n) L.pop()();
      while (L.length < n) { const done = BSBack.open(() => { L.splice(L.indexOf(done), 1); const now = this.openNow(), f = now[now.length - 1]; if (f) f(); this.schedule(); }, { stay: true, esc: true }); L.push(done); }
    }
    /* Tablets (js/boards-wide.js): two columns, and the tool's list beside the open item. */
    widen(page, paint, W) {
      const root = page.firstElementChild; if (!root) return;
      const split = W >= BSWide.SPLIT && BSWide.LISTS.includes(this.name) && this.c.state.screen && this.c.state.screen !== "list";
      if (split) {
        const real = this.c.state, own = "screen" in real, over = this.fromSide ? {} : { sheet: null, menuFor: null, kebab: false, dlg: null, toast: null };
        this.c.state = Object.assign({}, real, over, { screen: "list" }, "view" in real && own ? { view: "list" } : {});
        let list = null; this.painting = true; try { list = paint().firstElementChild; } finally { this.painting = false; this.c.state = real; }
        const side = document.createElement("div"), flow = e => e.localName === "header" || e.localName === "main", kids = Array.from(list.children);
        side.className = "bs-side"; kids.filter(flow).forEach(e => side.appendChild(e));
        const w = W >= 1240 ? 360 : 330; side.style.width = w + "px"; side.style.background = root.style.background || "";
        if (this.fromSide) { Array.from(root.children).forEach(e => { if (!flow(e) && e.getAttribute("data-w") !== "bar") e.remove(); }); kids.filter(e => !flow(e)).forEach(e => root.appendChild(e)); }
        root.style.paddingLeft = w + "px"; Array.from(root.children).forEach(e => { if (e.getAttribute("data-w") === "bar") e.style.left = w + "px"; });
        root.insertBefore(side, root.firstChild); root.classList.add("bs-split");
        const cur = (this.c.state.items || []).find(i => i.id === this.c.state.cur), nm = cur && cur.name;
        if (nm) Array.from(side.querySelectorAll("main [role=button][aria-label]")).some(e => { if (!e.getAttribute("aria-label").startsWith(nm)) return false; e.setAttribute("aria-current", "true"); return true; });
      } else this.fromSide = false;
      root.classList.add("bs-wide", "bs-b-" + this.name); if (BSWide.rail()) root.classList.add("bs-rail"); if (BSWide.short()) root.classList.add("bs-short");
      if (root.querySelector("[data-w=bar]")) root.classList.add("bs-hasbar");
      Array.from(root.children).filter(e => e.localName === "main").forEach(m => { if (m.getAttribute("data-plan")) BSWide.deal(m, this.name); });
    }
    // the shorter column stays in view while the longer one scrolls; a menu opens beside the button that asked for it
    settle() {
      this.box.querySelectorAll(".bs-cols").forEach(g => {
        const m = g.closest("main"), [a, b] = Array.from(g.children); if (!m || !b) return; const room = m.clientHeight - parseFloat(getComputedStyle(m).paddingBottom || 0) - 8;
        [[a, b], [b, a]].forEach(([x, y]) => x.classList.toggle("bs-stay", x.offsetHeight < y.offsetHeight - 24 && x.offsetHeight <= room));
      });
      const pt = this.box.querySelector("#ptscroll"); if (pt && pt.scrollWidth <= pt.clientWidth + 2 && pt.previousElementSibling) pt.previousElementSibling.textContent = "Tap an element for details.";
      const menu = this.box.querySelector(".bs-wide>[role=menu]"), at = this.tapAt;
      if (menu && at) {
        const R = BSFit.rect(this.box), w = menu.offsetWidth, hgt = menu.offsetHeight;
        menu.style.right = "auto"; menu.style.left = Math.max(12, Math.min(R.width - w - 12, at.right - R.left - w)) + "px";
        menu.style.top = Math.max(12, Math.min(R.height - hgt - 12, at.bottom - R.top + 8)) + "px";
      }
    }
    destroy() { this.dead = true; (this.lay || []).splice(0).forEach(done => done()); if (this.ro) this.ro.disconnect(); if (this.oops) this.oops.remove(); if (this.c.componentWillUnmount) { try { this.c.componentWillUnmount(); } catch (e) { console.warn(e); } } }
  }

  const BASE_CSS = (window.BSSwitch ? BSSwitch.CSS : "") + "input[type=range][aria-label*=' to exit']{touch-action:none}:host{all:initial;display:block;position:absolute;inset:0;font-family:'Figtree',system-ui,sans-serif;-webkit-font-smoothing:antialiased}" +
    ".dc-root{position:absolute;inset:0}.dc-root>*{width:100% !important;height:100% !important}button{font-family:inherit}" +
    // the page is notebook paper, and so is the bar on top of it (--paper is in index.html); headings take the font picked for them
    ".dc-root>div,.dc-root>div>header,.bs-side,.bs-side>header,[aria-label='Focus mode']:not(button),[aria-label='Pipetting mode']:not(button){background:var(--paper) var(--bg)!important}.dc-root>div>header,.bs-side>header{border-bottom-color:transparent!important}.bs-split{background-origin:content-box!important}" +
    "h1,h2,h3{font-family:var(--f-head,inherit)!important}" +
    "*:focus-visible{outline:3px solid var(--accent,#965A0B);outline-offset:2px}" +
    "button[aria-label^='Remove one from']{width:38px!important;height:38px!important}" +
    // very narrow phones: the value matters more than its arrows (tap the value to type it)
    "@media (max-width:349px){button[aria-label^='Decrease '],button[aria-label^='Increase '],button[aria-label^='Lower '],button[aria-label^='Raise ']{display:none!important}}" + (window.BSWide ? BSWide.CSS : "") + ".dc-root>:not(.bs-rail) [style*='bottom:84px'],.dc-root>:not(.bs-rail) [style*='bottom:100px']{bottom:calc(var(--pool,84px) + 18px)!important}.dc-root>:not(.bs-rail) .bs-dock{bottom:calc(var(--pool,84px) - 2px)!important;transition:bottom 360ms cubic-bezier(.3,1.15,.45,1)}.bs-rail .bs-dock{bottom:0!important}.bs-side [aria-current=true]{box-shadow:0 0 0 3px #C98A2E;border-radius:20px}";

  let current = null;
  new MutationObserver(() => { if (current) { current.theme(); current.render(); } window.dispatchEvent(new Event("bs-theme")); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-tint"] });
  if (window.BSWide) BSWide.onRail(() => { if (current) current.schedule(); });
  window.BSBoards = {
    register(name, def) { defs[name] = def; },
    has(name) { return !!defs[name]; },
    make: name => defs[name].make(DCLogic), // a board's own functions, for the report
    mount(el, name, props) {
      this.unmount();
      el.querySelectorAll(".bs-board").forEach(n => n.remove());
      const box = document.createElement("div");
      box.className = "bs-board";
      el.insertBefore(box, el.firstChild);
      current = new Host(box, name, props);
      return current.c;
    },
    unmount() { if (current) { current.destroy(); current = null; } },
    current() { return current ? current.c : null; },
    refresh() { if (current) current.schedule(); },
    color(hex) { return isDark() ? darkHex(hex) : hex; }
  };
})();

/* BenchSide motion helpers (2.8).
 * Small, dependency-free pieces shared by every screen:
 *   BSMotion.reduced()           true when the phone asks for less motion
 *   BSMotion.page(dir)           slide the main view in: "push" (from the right), "pop" (from the left), "fade"
 *   BSMotion.seg(root)           stretchy selection pill for every .seg group under root
 *   BSMotion.popMenu(anchor, items, opts)  menu that grows out of the tapped button, over a light scrim
 *   BSMotion.replay(el, cls)     restart a CSS animation class on an element
 *   BSMotion.burst(host)         confetti burst from the centre of host (no-op under reduced motion)
 * Everything degrades to "no animation" when prefers-reduced-motion is set.
 */
(function () {
  "use strict";
  const mq = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const reduced = () => !!mq.matches;

  function replay(el, cls) {
    if (!el || reduced()) return;
    el.classList.remove(cls);
    void el.offsetWidth; // restart the animation
    el.classList.add(cls);
  }

  /* The screen that just arrived moves in; its blocks follow one after the other. The class goes away afterwards, so a later
     redraw of the same screen (a tick, a timer) never plays it again. */
  let pageT = 0;
  function page(dir) {
    if (reduced()) return;
    const cls = dir === "push" ? "pg-push" : dir === "pop" ? "pg-pop" : "pg-fade", all = ["pg-push", "pg-pop", "pg-fade", "pg-in"];
    const board = document.body.classList.contains("board"), el = board ? document.querySelector("#bsScreen > .bs-board, #bsScreen > .bs-lab") : document.getElementById("main");
    if (!el) return;
    document.querySelectorAll(".pg-push,.pg-pop,.pg-fade").forEach(x => x.classList.remove(...all));
    void el.offsetWidth; el.classList.add(cls, "pg-in");
    clearTimeout(pageT); pageT = setTimeout(() => el.classList.remove(...all), 900);
  }

  /* Stretchy pill. A .seg holds buttons; the selected one has aria-pressed or aria-selected="true".
     Pages re-render with innerHTML, so the last position of each group (keyed by data-seg) is
     remembered and the new pill starts there, then moves. The edge in the direction of travel
     leads and the other follows ~80 ms later, which gives the stretch. */
  const lastPos = {};
  function placePill(group) {
    const btns = Array.from(group.querySelectorAll(":scope > button, :scope > a"));
    const on = btns.find(b => b.getAttribute("aria-pressed") === "true" || b.getAttribute("aria-selected") === "true" || b.getAttribute("aria-current") === "page");
    let pill = group.querySelector(":scope > .seg-pill");
    if (!pill) { pill = document.createElement("span"); pill.className = "seg-pill"; pill.setAttribute("aria-hidden", "true"); group.prepend(pill); }
    if (!on) { pill.style.opacity = "0"; return; }
    const key = group.dataset.seg || "";
    const tgt = group.dataset.segTarget ? on.querySelector(group.dataset.segTarget) || on : on;
    const gr = group.getBoundingClientRect(), tr = tgt.getBoundingClientRect();
    if (!tr.width || !gr.width) return;
    const to = { l: Math.round(tr.left - gr.left + group.scrollLeft - group.clientLeft), t: Math.round(tr.top - gr.top + group.scrollTop - group.clientTop), w: Math.round(tr.width), h: Math.round(tr.height) };
    const from = key && lastPos[key];
    const set = p => { pill.style.left = p.l + "px"; pill.style.top = p.t + "px"; pill.style.width = p.w + "px"; pill.style.height = p.h + "px"; };
    pill.style.opacity = "1";
    if (!from || reduced() || (from.l === to.l && from.t === to.t && from.w === to.w)) {
      pill.style.transition = "none"; set(to);
    } else {
      // animate left/right edges separately so the pill stretches toward the target
      // phase 1: the leading edge reaches out to the target (the pill stretches over both);
      // phase 2: the trailing edge catches up with a little spring
      pill.style.transition = "none"; set(from); void pill.offsetWidth;
      const stretch = { l: Math.min(from.l, to.l), t: Math.min(from.t, to.t), w: Math.max(from.l + from.w, to.l + to.w) - Math.min(from.l, to.l), h: Math.max(from.t + from.h, to.t + to.h) - Math.min(from.t, to.t) };
      pill.style.transition = "left 150ms ease-out,top 150ms ease-out,width 150ms ease-out,height 150ms ease-out";
      set(stretch);
      clearTimeout(pill._t);
      pill._t = setTimeout(() => { if (pill.isConnected) { pill.style.transition = "left 300ms cubic-bezier(.3,1.35,.5,1),top 300ms cubic-bezier(.3,1.35,.5,1),width 300ms cubic-bezier(.3,1.35,.5,1),height 300ms cubic-bezier(.3,1.35,.5,1)"; set(to); } }, 110);
    }
    if (key) lastPos[key] = to;
  }
  function seg(root) {
    (root || document).querySelectorAll(".seg, [data-seg]").forEach(g => {
      placePill(g);
      if (!g.dataset.segBound) {
        g.dataset.segBound = "1";
        g.addEventListener("click", e => {
          const b = e.target.closest("button, a"); if (!b || b.parentElement !== g) return;
          if (b.hasAttribute("aria-pressed")) { g.querySelectorAll(":scope > [aria-pressed]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); }
          requestAnimationFrame(() => placePill(g));
        });
      }
    });
  }
  window.addEventListener("resize", () => document.querySelectorAll(".seg, [data-seg]").forEach(placePill));

  /* popMenu(anchor, items, opts)
     items: [{ label, icon?, checked?, danger?, onPick }] or, with opts.grid, tiles with { label, icon, tint }.
     The menu is positioned next to the anchor (below if it fits, else above), grows from the
     anchor's side, and closes on a scrim tap, Escape or a pick. Returns a close() function. */
  let closeOpen = null;
  function popMenu(anchor, items, opts = {}) {
    if (closeOpen) closeOpen();
    const scrim = document.createElement("div");
    scrim.className = "pm-scrim";
    const menu = document.createElement("div");
    menu.className = "pm" + (opts.grid ? " pm-grid" : "");
    menu.setAttribute("role", "menu");
    if (opts.label) menu.setAttribute("aria-label", opts.label);
    menu.innerHTML = (opts.title ? `<div class="pm-title">${opts.title}</div>` : "") + items.map((it, i) => opts.grid
      ? `<button type="button" role="menuitem" data-i="${i}" style="--d:${i * 22}ms"><span class="pm-ic" style="${it.tint ? "--c:" + it.tint : ""}">${it.icon || ""}</span><span>${it.label}</span></button>`
      : `<button type="button" role="${it.checked !== undefined ? "menuitemradio" : "menuitem"}" ${it.checked !== undefined ? `aria-checked="${!!it.checked}"` : ""} data-i="${i}" class="${it.danger ? "danger" : ""}">${it.icon ? `<span class="pm-ic">${it.icon}</span>` : ""}<span class="grow">${it.label}</span>${it.checked ? '<span class="pm-tick" aria-hidden="true">✓</span>' : ""}</button>`).join("");
    document.body.append(scrim, menu);
    const r = anchor.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, mw = menu.offsetWidth, mh = menu.offsetHeight;
    const below = r.bottom + 8 + mh < vh - 90 || r.top - 8 - mh < 60;
    let left = opts.grid ? Math.max(12, Math.min(vw - mw - 12, (vw - mw) / 2)) : (r.left + mw > vw - 12 ? r.right - mw : r.left);
    left = Math.max(12, Math.min(vw - mw - 12, left));
    const top = below ? r.bottom + 8 : r.top - 8 - mh;
    menu.style.left = left + "px"; menu.style.top = Math.max(12, top) + "px";
    menu.style.transformOrigin = `${r.left + r.width / 2 - left}px ${below ? "0" : "100%"}`;
    const close = () => { scrim.remove(); menu.remove(); document.removeEventListener("keydown", onKey); if (closeOpen === close) closeOpen = null; try { anchor.focus({ preventScroll: true }); } catch (e) {} };
    const onKey = e => { if (e.key === "Escape") close(); };
    scrim.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    menu.addEventListener("click", e => {
      const b = e.target.closest("button[data-i]"); if (!b) return;
      const it = items[+b.dataset.i]; close(); if (it && it.onPick) it.onPick();
    });
    const first = menu.querySelector("button"); if (first) first.focus({ preventScroll: true });
    closeOpen = close;
    return close;
  }

  /* popPanel(anchor, html, onClick): free-form popover (same look and motion as popMenu).
     onClick(event, close) handles clicks inside; return the panel element. */
  function popPanel(anchor, html, onClick, opts = {}) {
    if (closeOpen) closeOpen();
    const scrim = document.createElement("div"); scrim.className = "pm-scrim";
    const panel = document.createElement("div"); panel.className = "pm pm-panel"; panel.setAttribute("role", "dialog");
    if (opts.label) panel.setAttribute("aria-label", opts.label);
    panel.innerHTML = html;
    document.body.append(scrim, panel);
    const r = anchor.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, mw = panel.offsetWidth, mh = panel.offsetHeight;
    const below = r.bottom + 8 + mh < vh - 90 || r.top - 8 - mh < 60;
    const left = Math.max(12, Math.min(vw - mw - 12, r.right - mw));
    panel.style.left = left + "px"; panel.style.top = Math.max(12, below ? r.bottom + 8 : r.top - 8 - mh) + "px";
    panel.style.transformOrigin = `${r.left + r.width / 2 - left}px ${below ? "0" : "100%"}`;
    const close = () => { scrim.remove(); panel.remove(); document.removeEventListener("keydown", onKey); if (closeOpen === close) closeOpen = null; };
    const onKey = e => { if (e.key === "Escape") close(); };
    scrim.addEventListener("click", close); document.addEventListener("keydown", onKey);
    panel.addEventListener("click", e => onClick && onClick(e, close));
    closeOpen = close;
    return panel;
  }

  const BURST = ["#965A0B", "#3E9B5C", "#2F7FB0", "#C1532C", "#8C5BB5", "#C99A1E", "#C24A84", "#3A9C9A"];
  function burst(host) {
    if (!host || reduced()) return;
    for (let i = 0; i < 26; i++) {
      const p = document.createElement("span"), a = (i / 26) * Math.PI * 2 + (i % 3) * 0.2, d = 110 + (i * 37) % 90;
      p.className = "burst";
      p.style.cssText = `--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d - 30).toFixed(0)}px;--rot:${(i * 97) % 540 - 270}deg;background:${BURST[i % BURST.length]};width:${i % 3 ? 7 : 12}px;height:${i % 3 ? 12 : 5}px;animation-delay:${120 + (i % 5) * 30}ms`;
      host.appendChild(p);
      setTimeout(() => p.remove(), 1700);
    }
  }

  window.BSMotion = { reduced, replay, page, seg, popMenu, popPanel, burst, closeMenu: () => closeOpen && closeOpen() };
})();

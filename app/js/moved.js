/* BenchSide moved to a new web address, and a browser keeps saved work per address. The old page offers to carry it over:
 * it opens the new one, which asks for the work with a message, and both sides check exactly who they are talking to.
 * Nothing is deleted at the old address. Exposes window.BSMoved. */
(function (root) {
  "use strict";
  const OLD = root.BENCHSIDE_OLD_ORIGIN || "https://ragestrm.github.io";
  const PREFS = ["userName", "avatar", "tint", "theme", "alert", "alertMoved", "timeFmt", "noticeStyle", "noticeHide", "haptics", "pin", "ai", "aiAt", "calcTab", "pSort"];
  let X = null;
  const isOld = () => location.origin === OLD && !root.BENCHSIDE_HOST;
  const css = `.mvd{position:fixed;inset:0;z-index:200;overflow:auto;background:var(--bg);color:var(--ink);display:flex}.mvd>div{margin:auto;max-width:460px;padding:32px 22px;display:flex;flex-direction:column;gap:14px}.mvd img{border-radius:18px}.mvd h1{margin:0;font-size:32px;line-height:1.1;letter-spacing:-.03em}.mvd p{margin:0;font-size:17px;line-height:1.5}.mvd .btn{min-height:54px;justify-content:center;font-size:17px;border:2px solid var(--out);border-radius:18px}.mvd [role=status]{font-weight:600}.mvd .addr{overflow-wrap:anywhere;font-weight:700}`;

  /* What the tools keep outside the saved items: running timers and alarms, the clocks of a protocol run, what each tool had open. */
  const BOARD = /^benchside\.board\.\w{2,24}$/;
  function boards() {
    const out = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (BOARD.test(k)) out[k] = JSON.parse(localStorage.getItem(k)); } } catch (e) { root.BSSafe.note("move", e); } return out;
  }
  const obj = v => !!v && typeof v === "object" && !Array.isArray(v), T = "benchside.board.Timer", P = "benchside.board.Protocols";
  /** Timers that run or are paused, and alarms that are on. */
  function timers() {
    const b = boards(), t = obj(b[T]) ? b[T] : {}, c = obj(b[P]) && obj(b[P].clocks) ? Object.values(b[P].clocks) : [], l = x => (Array.isArray(x) ? x.filter(obj) : []);
    return l(t.timers).filter(x => x.endAt > Date.now() || x.left > 0 && x.left < x.total).length + l(t.alarms).filter(x => x.on).length + c.filter(x => obj(x) && (x.run || x.acc > 0)).length;
  }
  /** Puts them in place at the new address. Timers join the ones already there; other tools are only filled in if they are untouched. */
  function takeBoards(b) {
    if (!obj(b)) return 0; let n = 0;
    Object.keys(b).forEach(k => {
      const v = b[k]; if (!BOARD.test(k) || !obj(v) || JSON.stringify(v).length > 2e6) return;
      const have = localStorage.getItem(k);
      if (k === T) {
        let cur = {}; try { cur = JSON.parse(have) || {}; } catch (e) { /* start clean */ } const id = x => obj(x) && /^[\w-]{1,60}$/.test(String(x.id)), num = x => (Number.isFinite(+x) ? Math.max(0, +x) : 0);
        const add = (name, tidy) => { const old = Array.isArray(cur[name]) ? cur[name] : [], ids = new Set(old.map(x => x.id)); const more = (Array.isArray(v[name]) ? v[name] : []).filter(x => id(x) && !ids.has(x.id)).slice(0, 200).map(tidy); n += more.length; cur[name] = old.concat(more); };
        add("timers", x => ({ id: x.id, name: String(x.name || "").slice(0, 80), col: num(x.col) % 8, total: num(x.total), left: num(x.left), endAt: num(x.endAt) }));
        add("alarms", x => ({ id: x.id, name: String(x.name || "").slice(0, 80), h: num(x.h) % 24, m: num(x.m) % 60, on: !!x.on, ringAt: num(x.ringAt), done: !!x.done }));
        localStorage.setItem(k, JSON.stringify(cur));
      } else if (!have) localStorage.setItem(k, JSON.stringify(v));
    });
    return n;
  }
  // A browser's storage can stay silent for good. Never wait for it longer than this.
  const within = (p, ms, other) => Promise.race([Promise.resolve(p).catch(() => other), new Promise(r => setTimeout(r, ms, other))]);

  async function pack() {
    const d = { app: "benchside", version: 3, exportedAt: new Date().toISOString(), items: Object.values(X.Store.items) }, prefs = {};
    try { const g = await within(root.BenchProjects.pack(), 15000, null); if (!g) throw new Error("the saved gels and photos did not answer"); Object.assign(d, g); } catch (e) { root.BSSafe.note("move", e); d.lost = true; }
    PREFS.forEach(k => { const v = X.pref(k, undefined); if (v !== undefined) prefs[k] = v; }); return { d, prefs, boards: boards() };
  }
  /** On the old address: a page of its own over the app. */
  async function leave(to) {
    const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
    const w = document.createElement("div"); w.className = "mvd"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-label", "BenchSide has moved");
    const addr = `<img src="icons/icon-192.png" width="72" height="72" alt=""><h1>BenchSide has moved</h1><p>The new address is <span class="addr">${X.esc(to.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</span></p>`;
    w.innerHTML = `<div>${addr}<p role="status">Checking what is saved in this browser…</p></div>`;
    [...document.body.children].forEach(e => { if (!/^(SCRIPT|STYLE)$/.test(e.tagName) && e.id !== "toastHost") e.inert = true; }); document.body.appendChild(w); document.body.style.overflow = "hidden";
    if (X.Store.ready) await within(X.Store.ready, 3000);
    const items = Object.values(X.Store.items).filter(i => !i.binnedAt && i.kind !== "boardmeta" && i.kind !== "calconfig").length, nt = timers(), look = root.BenchProjects.count().then(k => (k || root.BenchProjects.ready() ? k : null)).catch(() => null); // storage that failed to open counts as unknown, not as empty
    const pics = await within(look, 3000, null), many = (n, a) => `${n} ${a}${n === 1 ? "" : "s"}`;
    if (pics === 0 && !items && !nt) { location.replace(to); return; } // surely nothing here. When the count is unknown, nobody is sent away.
    const told = p => { const n = items + (p || 0), l = [n || p === null && !nt ? many(n, "saved item") : "", nt ? (nt === 1 ? "1 timer or alarm" : nt + " timers and alarms") : ""].filter(Boolean).join(" and "); return `You have ${l} in this browser. Bring your work along with one tap. A copy stays here.${p === null ? " We couldn't check your saved gels and photos, so there may be more." : ""}`; };
    w.innerHTML = `<div>${addr}<p class="cnt"></p>
      <button type="button" class="btn primary" data-m="move">Move my work and open it</button><button type="button" class="btn" data-m="file">Save a backup file instead</button><a class="btn" href="${X.esc(to)}">Open the new BenchSide without it</a><p role="status" class="small"></p><p class="small muted">If you use Google Drive sync, signing in at the new address also brings your work back.</p></div>`;
    w.querySelector(".cnt").textContent = told(pics); w.querySelector("button").focus();
    if (pics === null) look.then(p => { if (typeof p === "number") w.querySelector(".cnt").textContent = told(p); }); // it answered late
    const say = t => { w.querySelector("[role=status]").textContent = t; }, target = new URL(to).origin; let win = null, load = null, late = 0;
    root.addEventListener("message", async e => {
      if (e.origin !== target || !win || e.source !== win || !e.data || e.data.bs !== 1) return;
      if (e.data.t === "ready") { clearTimeout(late); say("Moving…"); const p = await (load = load || pack()); win.postMessage({ bs: 1, t: "work", d: p.d, prefs: p.prefs, boards: p.boards }, target); }
      else if (e.data.t === "done") { root.BSAlert.stopRing(); root.BSAlert.ring = () => {}; say(`Done. ${e.data.n} item${e.data.n === 1 ? " is" : "s are"} at the new address now${e.data.timers ? `, and ${e.data.timers} timer${e.data.timers === 1 ? "" : "s"} or alarm${e.data.timers === 1 ? "" : "s"}` : ""}. You can close this page.`); }
    });
    w.addEventListener("click", async e => {
      const b = e.target.closest("[data-m]"); if (!b) return;
      if (b.dataset.m === "file") { const p = await pack(); await X.saveFile(`benchside-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(p.d), "application/json"); say("Saved. At the new address, open Settings, Sync, backup & restore, and choose this file."); return; }
      say("Opening the new address…"); win = root.open(to + "#move"); if (!win) { say("Your browser blocked the new page. Allow pop-ups for this page, or save a backup file."); return; }
      clearTimeout(late); late = setTimeout(() => say("The new page has not answered. Try again, or save a backup file."), 20000);
    });
  }
  /** On the new address, opened by the old one with #move. */
  function arrive() {
    const from = root.opener; history.replaceState(history.state, "", location.pathname + "#home"); if (!from) return;
    let got = false; const ask = () => { if (!got) from.postMessage({ bs: 1, t: "ready" }, OLD); };
    root.addEventListener("message", async e => {
      if (e.origin !== OLD || e.source !== from || !e.data || e.data.bs !== 1 || e.data.t !== "work" || got) return; got = true; clearInterval(iv);
      const p = e.data.prefs || {}; PREFS.forEach(k => { if (k in p && X.pref(k, undefined) === undefined) X.setPref(k, p[k]); });
      const n = await X.restore(new Blob([JSON.stringify(e.data.d || {})])), nt = takeBoards(e.data.boards); X.setPref("welcomed", true); X.render(); if (nt && X.planTimers) X.planTimers(); from.postMessage({ bs: 1, t: "done", n: n || 0, timers: nt }, OLD); X.toast(`Your work is here: ${n || 0} item${n === 1 ? "" : "s"}.`);
    });
    const iv = setInterval(ask, 700); ask(); setTimeout(() => clearInterval(iv), 30000);
  }
  root.BSMoved = { timers, takeBoards, boot(ctx) { X = ctx; if (isOld()) { leave(ctx.to); return "old"; } if (location.hash === "#move") { arrive(); return "new"; } return ""; } };
})(window);

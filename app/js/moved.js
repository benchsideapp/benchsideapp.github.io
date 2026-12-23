/* BenchSide moved to a new web address, and a browser keeps saved work per address. The old page offers to carry it over:
 * it opens the new one, which asks for the work with a message, and both sides check exactly who they are talking to.
 * Nothing is deleted at the old address. Exposes window.BSMoved. */
(function (root) {
  "use strict";
  const OLD = root.BENCHSIDE_OLD_ORIGIN || "https://ragestrm.github.io";
  const PREFS = ["userName", "avatar", "tint", "theme", "alert", "haptics", "pin", "ai", "aiAt", "calcTab", "pSort"];
  let X = null;
  const isOld = () => location.origin === OLD && !root.BENCHSIDE_HOST;
  const css = `.mvd{position:fixed;inset:0;z-index:200;overflow:auto;background:var(--bg);color:var(--ink);display:flex}.mvd>div{margin:auto;max-width:460px;padding:32px 22px;display:flex;flex-direction:column;gap:14px}.mvd img{border-radius:18px}.mvd h1{margin:0;font-size:32px;line-height:1.1;letter-spacing:-.03em}.mvd p{margin:0;font-size:17px;line-height:1.5}.mvd .btn{min-height:54px;justify-content:center;font-size:17px;border:2px solid var(--out);border-radius:18px}.mvd [role=status]{font-weight:600}.mvd .addr{overflow-wrap:anywhere;font-weight:700}`;

  async function pack() {
    const d = { app: "benchside", version: 3, exportedAt: new Date().toISOString(), items: Object.values(X.Store.items) }, prefs = {};
    try { Object.assign(d, await root.BenchProjects.pack()); } catch (e) { root.BSSafe.note("move", e); d.lost = true; }
    PREFS.forEach(k => { const v = X.pref(k, undefined); if (v !== undefined) prefs[k] = v; }); return { d, prefs };
  }
  /** On the old address: a page of its own over the app. */
  async function leave(to) {
    if (X.Store.ready) await Promise.resolve(X.Store.ready).catch(() => {});
    const n = Object.values(X.Store.items).filter(i => !i.binnedAt && i.kind !== "boardmeta" && i.kind !== "calconfig").length + await root.BenchProjects.count().catch(() => 0);
    if (!n) { location.replace(to); return; }
    const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
    const w = document.createElement("div"); w.className = "mvd"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-label", "BenchSide has moved");
    w.innerHTML = `<div><img src="icons/icon-192.png" width="72" height="72" alt=""><h1>BenchSide has moved</h1><p>The new address is <span class="addr">${X.esc(to.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</span></p><p>You have ${n} saved item${n === 1 ? "" : "s"} in this browser. Bring ${n === 1 ? "it" : "them"} along with one tap. A copy stays here.</p>
      <button type="button" class="btn primary" data-m="move">Move my work and open it</button><button type="button" class="btn" data-m="file">Save a backup file instead</button><a class="btn" href="${X.esc(to)}">Open the new BenchSide without it</a><p role="status" class="small"></p><p class="small muted">If you use Google Drive sync, signing in at the new address also brings your work back.</p></div>`;
    [...document.body.children].forEach(e => { if (!/^(SCRIPT|STYLE)$/.test(e.tagName) && e.id !== "toastHost") e.inert = true; }); document.body.appendChild(w); document.body.style.overflow = "hidden"; w.querySelector("button").focus();
    const say = t => { w.querySelector("[role=status]").textContent = t; }, target = new URL(to).origin; let win = null, load = null, late = 0;
    root.addEventListener("message", async e => {
      if (e.origin !== target || !win || e.source !== win || !e.data || e.data.bs !== 1) return;
      if (e.data.t === "ready") { clearTimeout(late); say("Moving…"); const p = await (load = load || pack()); win.postMessage({ bs: 1, t: "work", d: p.d, prefs: p.prefs }, target); }
      else if (e.data.t === "done") say(`Done. ${e.data.n} item${e.data.n === 1 ? " is" : "s are"} at the new address now. You can close this page.`);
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
      const n = await X.restore(new Blob([JSON.stringify(e.data.d || {})])); X.setPref("welcomed", true); X.render(); from.postMessage({ bs: 1, t: "done", n: n || 0 }, OLD); X.toast(`Your work is here: ${n || 0} item${n === 1 ? "" : "s"}.`);
    });
    const iv = setInterval(ask, 700); ask(); setTimeout(() => clearInterval(iv), 30000);
  }
  root.BSMoved = { boot(ctx) { X = ctx; if (isOld()) { leave(ctx.to); return "old"; } if (location.hash === "#move") { arrive(); return "new"; } return ""; } };
})(window);

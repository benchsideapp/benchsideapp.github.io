/* Everything counting down, wherever it was started, and the controls for it on Home: pause, resume, one more minute, stop,
 * restart, remove (with undo). Four sources keep their time in their own way, so each has its own small set of moves here:
 *   tim  the Timer tool            benchside.board.Timer      timers[]  { total, left, endAt }
 *   pro  a protocol run            benchside.board.Protocols  clocks{}  { t0, acc, ms, run, wait, who }; acc < 0 = waiting its turn
 *   old  timers from old versions  saved items                { seconds, state, endAt, remaining }
 *   cul  cell culture splits       saved items                shown on the day they are due, and only opened from here
 * Uses the page's own readSaved, writeSaved, Store, notifyPlan … (docs/index.html). */
/* global readSaved, writeSaved, Store, notifyPlan, allTimers, timerLeft, startTimer, cancelTimerNotif, logRunEvent, boardRoute, HUE_HEX, stopRinging */
(function () {
  "use strict";
  const COL = ["#4FA86C", "#3F8BC0", "#8E6BC1", "#D9804A", "#5F7690", "#C95E87", "#2E9483", "#A86F57"]; // as in the Timer tool
  const DONE_FOR = 36e5; // a finished timer stays on Home for an hour, unless it is stopped or removed
  const K = b => "benchside.board." + b;
  // Changes a tool's saved state. If that tool is on screen it is changed there, or it would write its old state back.
  function board(b, fn) {
    const c = window.BSBoards && BSBoards.current(), here = c && boardRoute === (b === "Timer" ? "timer" : "protocols");
    const st = here ? JSON.parse(JSON.stringify(b === "Timer" ? { timers: c.state.timers, alarms: c.state.alarms } : { clocks: c.state.clocks, runLog: c.state.runLog, cur: c.state.cur })) : readSaved(K(b));
    fn(st);
    if (here) { c.setState(st); return; }
    writeSaved(K(b), st);
    if (b === "Protocols") st.items = [Store.get(st.cur)].filter(Boolean);
    notifyPlan(b, st);
  }
  window.TimerBoard = { change: fn => board("Timer", fn) };

  function list(now = Date.now()) {
    const out = [], tb = readSaved(K("Timer")), pr = readSaved(K("Protocols"));
    const add = o => out.push(Object.assign({ id: o.src + ":" + o.key }, o));
    (tb.timers || []).forEach(t => {
      const done = t.endAt && t.endAt <= now;
      if (done ? t.endAt > now - DONE_FOR : t.endAt || t.left > 0 && t.left < t.total) add({ src: "tim", key: t.id, name: t.name || "Timer", total: t.total, end: t.endAt || 0, left: t.endAt ? Math.max(0, t.endAt - now) : t.left, state: done ? "done" : t.endAt ? "run" : "pause", hue: COL[(t.col || 0) % COL.length], href: "#timer" });
    });
    if (pr.pmode === "run" || pr.pmode === undefined) Object.entries(pr.clocks || {}).forEach(([k, c]) => {
      if (!c || !(c.ms > 0)) return;
      const e = c.acc + (c.run ? now - c.t0 : 0), end = c.run ? c.t0 + c.ms - c.acc : 0, done = c.run && end <= now;
      if (done ? end < now - DONE_FOR : !c.run && (e === 0 || e >= c.ms)) return;
      add({ src: "pro", key: k, name: c.label || "Step timer", total: c.ms, end, left: Math.max(0, c.ms - e), state: done ? "done" : c.run ? "run" : "pause", waits: e < 0, hue: "#C1532C", href: "#protocols" });
    });
    allTimers().forEach(x => {
      const s = x.t.state, name = x.t.label || "Timer"; if (s !== "running" && s !== "paused") return;
      add({ src: "old", key: x.t.id, name, total: (x.t.total || x.t.seconds || 0) * 1000, end: s === "running" ? x.t.endAt : 0, left: Math.max(0, timerLeft(x.t, now)), state: s === "running" ? "run" : "pause", step: x.p.kind === "protocol", hue: HUE_HEX[x.t.color] || "#C1532C", href: x.p.kind === "timer" ? "#timer" : "#p-" + x.p.id });
    });
    const tonight = new Date(now); tonight.setHours(24, 0, 0, 0);
    Store.list("culture").forEach(c => (c.timers || []).forEach(t => { if (t.endAt > now && t.endAt < +tonight) add({ src: "cul", key: t.id, name: (c.name || "Cell line") + (t.name ? ", " + t.name : ""), total: t.total || t.ms || Math.max(1, t.endAt - (t.at || t.startAt || now)), end: t.endAt, left: t.endAt - now, state: "run", fixed: true, hue: "#C24A84", href: "#culture" }); }));
    return out.sort((a, b) => a.left - b.left);
  }
  const one = id => list().find(x => x.id === id);
  const oldOne = key => allTimers().find(x => x.t.id === key);
  const note = (st, c, what) => { st.runLog = (st.runLog || []).concat([{ type: "timer", label: c.label, what, at: Date.now() }]); };

  const pause = {
    tim: k => board("Timer", s => { const t = (s.timers || []).find(x => x.id === k); if (t && t.endAt) Object.assign(t, { left: Math.max(0, t.endAt - Date.now()), endAt: 0 }); }),
    pro: k => board("Protocols", s => { const c = (s.clocks || {})[k]; if (c && c.run) { const now = Date.now(); Object.assign(c, { acc: c.acc + now - c.t0, t0: 0, run: false }); note(s, c, "paused"); } }),
    old: k => { const x = oldOne(k); if (!x) return; Object.assign(x.t, { remaining: Math.max(0, x.t.endAt - Date.now()), endAt: null, state: "paused" }); cancelTimerNotif(x.t); if (x.s) logRunEvent(x.p, { type: "timer", label: x.t.label || "Step " + (x.si + 1), what: "paused" }); Store.put(x.p, true); }
  };
  const resume = {
    tim: k => board("Timer", s => { const t = (s.timers || []).find(x => x.id === k); if (t) t.endAt = Date.now() + (t.left > 0 ? t.left : t.total); }),
    pro: k => board("Protocols", s => { const c = (s.clocks || {})[k]; if (c && !c.run) { Object.assign(c, { t0: Date.now(), run: true }); note(s, c, "resumed"); } }),
    old: k => { const x = oldOne(k); if (x) startTimer(x.p, x.t); }
  };
  const restart = {
    tim: k => board("Timer", s => { const t = (s.timers || []).find(x => x.id === k); if (t) Object.assign(t, { left: t.total, endAt: Date.now() + t.total }); }),
    pro: k => board("Protocols", s => { const c = (s.clocks || {})[k]; if (c) { Object.assign(c, { acc: 0, t0: Date.now(), run: true, wait: false }); note(s, c, "started"); } }),
    old: k => { const x = oldOne(k); if (x) { x.t.state = "idle"; startTimer(x.p, x.t); } }
  };
  const minute = {
    tim: k => board("Timer", s => { const t = (s.timers || []).find(x => x.id === k); if (!t) return; if (t.endAt) t.endAt = Math.max(t.endAt, Date.now()) + 6e4; else t.left += 6e4; const l = t.endAt ? t.endAt - Date.now() : t.left; if (l > t.total) t.total = l; }),
    old: k => { const x = oldOne(k); if (!x) return; if (x.t.state === "running") x.t.endAt += 6e4; else x.t.remaining += 6e4; Store.put(x.p, true); if (x.t.state === "running") window.scheduleTimerNotif(x.p, x.t); }
  };
  // Each returns a function that puts everything back. A timer that was running has kept running meanwhile.
  const remove = {
    tim(k) { let was = null, at = 0; board("Timer", s => { at = (s.timers || []).findIndex(x => x.id === k); if (at >= 0) was = s.timers.splice(at, 1)[0]; }); return () => { if (was) board("Timer", s => { s.timers = s.timers || []; if (!s.timers.some(x => x.id === k)) s.timers.splice(Math.min(at, s.timers.length), 0, was); }); }; },
    pro(k) { let was = null; board("Protocols", s => { was = (s.clocks || {})[k]; if (was) { note(s, was, "reset"); s.clocks = Object.assign({}, s.clocks); delete s.clocks[k]; } }); return () => { if (was) board("Protocols", s => { s.clocks = Object.assign({}, s.clocks, { [k]: was }); note(s, was, "put back"); }); }; },
    old(k) {
      const x = oldOne(k); if (!x) return () => {}; const was = JSON.parse(JSON.stringify(x.t)); cancelTimerNotif(x.t);
      if (x.p.kind === "timer") { Store.remove(k); return () => { Store.put(was); if (was.state === "running" && was.endAt > Date.now()) window.scheduleTimerNotif(was, was); }; }
      Object.assign(x.t, { state: "idle", endAt: null, remaining: null }); Store.put(x.p, true);
      return () => { const y = oldOne(k); if (!y) return; Object.assign(y.t, was); Store.put(y.p, true); if (was.state === "running" && was.endAt > Date.now()) window.scheduleTimerNotif(y.p, y.t); };
    }
  };
  const run = (set, id) => { const [src, ...k] = id.split(":"); return set[src] ? set[src](k.join(":")) : undefined; };
  window.BSRunning = {
    list, one, pause: id => run(pause, id), resume: id => run(resume, id), minute: id => run(minute, id),
    restart: id => { stopRinging(); return run(restart, id); },
    remove: id => { const x = one(id); if (x && x.state === "done") stopRinging(); return run(remove, id) || (() => {}); },
    canMinute: x => !!minute[x.src] && x.state !== "done"
  };
})();

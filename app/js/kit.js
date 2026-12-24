/* Small shared parts that every screen uses: the time format, the alert sounds, the notification words and the back gesture.
 * Loaded before everything that draws. Works in Node too, so tests/js/kit.test.mjs can check it. */
(function (G) {
  "use strict";
  const read = (k, d) => { try { const v = JSON.parse(G.localStorage.getItem("benchside." + k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { G.localStorage.setItem("benchside." + k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } };
  const two = n => String(n).padStart(2, "0"), NB = "\u00a0";

  /* ---- time of day: Settings > Time format. "auto" follows the phone; the Android part reports its 24-hour switch. ---- */
  const BSTime = {
    mode() { const m = read("timeFmt", "auto"); return m === "12" || m === "24" ? m : "auto"; },
    phone24() {
      const p = read("phone24", null); if (typeof p === "boolean") return p;
      try { return !new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12; } catch (e) { return true; }
    },
    is24() { const m = this.mode(); return m === "24" || m === "auto" && this.phone24(); },
    hm(h, m, is24 = this.is24()) { return is24 ? two(h) + ":" + two(m) : (h % 12 || 12) + ":" + two(m) + NB + (h < 12 ? "AM" : "PM"); },
    clock(d) { const x = d instanceof Date ? d : new Date(d); return this.hm(x.getHours(), x.getMinutes()); },
    /** A full hour, for the narrow column of a day view: 09:00, or 9 AM. */
    hour(h) { const x = h % 24; return this.is24() ? two(x) + ":00" : (x % 12 || 12) + NB + (x < 12 ? "AM" : "PM"); },
    range(a, b) {
      const x = new Date(a), y = new Date(b), p = this.clock(x), q = this.clock(y);
      return (!this.is24() && x.getHours() < 12 === y.getHours() < 12 ? p.slice(0, -3) : p) + " – " + q;
    },
    /** Date and time, in the phone's language for the date. */
    when(d, o = { day: "numeric", month: "short" }) { const x = new Date(d); return x.toLocaleDateString([], o) + ", " + this.clock(x); }
  };

  /* ---- alert sounds. [frequency, start s, length s, wave, loudness]; loop = seconds from one round to the next.
     BenchAlarmService.java makes the same notes for the phone's alarm: tests/test_alarm.py keeps the two lists equal. ---- */
  const SOUNDS = {
    beeps: { name: "Beeps", sub: "Classic lab-timer beeps", loop: 1.4, notes: [[880, 0, 0.22, "square", 0.18], [880, 0.32, 0.22, "square", 0.18], [880, 0.64, 0.22, "square", 0.18]] },
    chime: { name: "Chime", sub: "Two soft notes", loop: 1.6, notes: [[784, 0, 0.45, "sine", 0.35], [1175, 0.22, 0.6, "sine", 0.3]] },
    pulse: { name: "Pulse", sub: "Fast, hard to miss", loop: 1.2, notes: [[988, 0, 0.09, "triangle", 0.32], [988, 0.14, 0.09, "triangle", 0.32], [988, 0.28, 0.09, "triangle", 0.32], [988, 0.42, 0.09, "triangle", 0.32]] },
    soft: { name: "Soft", sub: "One low, quiet note", loop: 2, notes: [[520, 0, 0.45, "sine", 0.3], [520, 0.6, 0.45, "sine", 0.3]] },
    // written for BenchSide, 2.13
    melody: { name: "Eluate", sub: "A little tune", loop: 4, notes: [[587, 0, 0.34, "triangle", 0.3], [740, 0.28, 0.34, "triangle", 0.3], [880, 0.56, 0.34, "triangle", 0.3], [1109, 0.84, 0.5, "triangle", 0.32], [988, 1.26, 0.34, "triangle", 0.3], [740, 1.54, 0.34, "triangle", 0.28], [880, 1.82, 0.6, "triangle", 0.32], [659, 2.4, 0.34, "triangle", 0.28], [740, 2.68, 0.34, "triangle", 0.3], [587, 2.96, 0.8, "triangle", 0.32]] },
    cheer: { name: "Good yield", sub: "Cheerful and quick", loop: 1.92, notes: [[784, 0, 0.14, "triangle", 0.3], [988, 0.16, 0.14, "triangle", 0.3], [1175, 0.32, 0.14, "triangle", 0.3], [988, 0.48, 0.14, "triangle", 0.28], [1319, 0.64, 0.3, "triangle", 0.34], [1175, 0.96, 0.14, "triangle", 0.3], [1568, 1.12, 0.44, "triangle", 0.34], [392, 0, 0.3, "sine", 0.2], [523, 0.64, 0.3, "sine", 0.2], [392, 1.12, 0.4, "sine", 0.2]] },
    rise: { name: "Gradient", sub: "Starts quiet, gets louder", loop: 6.4, notes: [[523, 0, 0.6, "sine", 0.03], [659, 0.8, 0.6, "sine", 0.05], [523, 1.6, 0.6, "sine", 0.09], [659, 2.4, 0.6, "sine", 0.14], [784, 3.2, 0.6, "sine", 0.2], [659, 4, 0.6, "sine", 0.27], [784, 4.8, 0.6, "sine", 0.34], [1047, 5.4, 0.8, "sine", 0.4]] },
    siren: { name: "Spill kit", sub: "Very loud, for noisy rooms", loop: 0.8, notes: [[1480, 0, 0.18, "square", 0.42], [1109, 0.2, 0.18, "square", 0.42], [1480, 0.4, 0.18, "square", 0.42], [1109, 0.6, 0.18, "square", 0.42]] }
  };
  const LENGTHS = [[15, "15 s"], [45, "45 s"], [120, "2 min"]];
  let ctx = null, loopT = 0, stopT = 0;
  const BSAlert = {
    SOUNDS, LENGTHS,
    /** The one sound setting. Older versions had two: this one, and the Timer tool's own list, which moves in here once. */
    prefs() {
      const p = Object.assign({ sound: "beeps", vibrate: true, seconds: 45, onSilent: true }, read("alert", {}) || {});
      const fine = (k, t) => p[k] === "off" || SOUNDS[p[k]] || (p[k] === "tone" && p[t] && p[t].uri); // "tone": one of the phone's own, picked on Android
      if (!fine("sound", "tone")) p.sound = "beeps"; if (p.alarmSound && !fine("alarmSound", "alarmTone")) p.alarmSound = ""; // empty: the same as timers
      if (!LENGTHS.some(x => x[0] === +p.seconds)) p.seconds = 45;
      delete p.repeat; return p;
    },
    moveOld() {
      if (read("alertMoved", false)) return; write("alertMoved", true);
      if (read("alert", null)) return;
      const old = (read("board.Timer", {}) || {}).sound, to = { chime: "chime", beep: "beeps", pulse: "pulse", none: "off" }[old];
      if (to) write("alert", { sound: to });
    },
    list() { return Object.entries(SOUNDS).map(([id, s]) => ({ id, name: s.name, sub: s.sub })).concat([{ id: "off", name: "Silent", sub: "Vibration and notification only" }]); },
    unlock() { try { ctx = ctx || new (G.AudioContext || G.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); } catch (e) { ctx = null; } return ctx; },
    /** The sound for a timer or an alarm. In a page a phone's tone cannot be played, so the beeps stand in. */
    soundFor(kind) { const p = this.prefs(), id = (kind === "alarm" && p.alarmSound) || p.sound; return id === "tone" ? "beeps" : id; },
    play(id) {
      const s = SOUNDS[id]; if (!s || !this.unlock()) return;
      try {
        s.notes.forEach(([f, at, len, type, vol]) => {
          const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + 0.02 + at;
          o.type = type; o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
          o.start(t); o.stop(t + len + 0.03);
        });
      } catch (e) { /* no sound here */ }
    },
    ringing() { return !!loopT; },
    /** Rings until stopRing() or the chosen length, whichever is first. A second call starts again; it never doubles up. */
    ring(kind) {
      this.stopRing(); const p = this.prefs(), id = this.soundFor(kind), s = SOUNDS[id];
      const go = () => { if (s) this.play(id); if (p.vibrate) try { G.navigator.vibrate && G.navigator.vibrate([300, 150, 300]); } catch (e) { /* none */ } };
      go(); loopT = setInterval(go, (s ? s.loop : 2) * 1000); stopT = setTimeout(() => this.stopRing(), p.seconds * 1000);
    },
    stopRing() { clearInterval(loopT); clearTimeout(stopT); loopT = 0; }
  };

  /* ---- what notifications say. The useful part is always the title; the line below may joke. Settings > Notification style.
     Never a joke that hides an instruction, hints at skipping a step, or laughs at a failed experiment. ---- */
  const LINES = {
    alarm: ["Past you set this. Past you had a plan.", "This is the thing you said you'd remember.", "Whatever you're doing, it was going to be interrupted anyway.", "You asked for this. Literally.", "Time's up. The bench is calling.", "Your alarm has entered the chat.", "No, five more minutes isn't a protocol step.", "A message from you, to you, by way of me.", "It's now o'clock.", "This alarm is peer reviewed.", "The future you planned for has arrived.", "Consider yourself induced.", "External stimulus applied. Awaiting response.", "Reminder delivered. Expression expected shortly."],
    alarmNoName: ["It's time. For what? You'd know if you'd named it.", "An unlabelled alarm. Bold move for a scientist."],
    timer: ["Right on time. Unlike the last delivery.", "Go on, before it over-incubates.", "Put the coffee down first.", "That's the easy part finished.", "Your sample would like a word.", "Done. Quick, look busy.", "Precisely as long as you asked for.", "Gloves on. It's time.", "Reaction complete. Scientist required.", "Zero left. Like the good pipettes.", "Your sample has reached equilibrium. Have you?", "Good things came. You incubated.", "And that, kids, is how kinetics works.", "The wait is over. The washing-up isn't.", "Significant figures: 0:00.", "Tube-ular timing.", "Incubation's over. Curtain up.", "t = final."],
    step: ["One step closer to a figure panel.", "Tick it off. You've earned the tick.", "Still following the protocol? Impressive.", "Reviewer 2 would approve. Probably.", "The Methods section is writing itself.", "Smooth. Like a freshly poured gel.", "Onwards. The next step has been waiting its turn.", "That step had good kinetics.", "Precision, thy name is you.", "Another step in the right orientation. 5′ to 3′."],
    last: ["That was the last one. Label your tubes.", "Last step done. The bench would like a wipe-down.", "Protocol complete. Write it down while you remember it."],
    cue: ["The last one has a head start.", "Go, go, go.", "Your turn, {name}.", "Keep the gap.", "Baton passed.", "Ready, steady, pipette.", "Stagger with style.", "Next in line, please."],
    split: ["It's getting crowded in there.", "They grow up so fast.", "Personal space has become an issue.", "Before they start piling up.", "Fresh medium, fresh start.", "Check them under the microscope first.", "Contact inhibition is setting in.", "Time for some to move out.", "They're nearly shoulder to shoulder.", "New flask, who dis?", "Rush hour at 37 degrees.", "The neighbours are complaining."],
    event: ["Enough time to find your notebook.", "Consider this your head start.", "Just enough time for one unwise experiment. Don't.", "Your calendar has spoken.", "Time to look like you remembered.", "Take a pen. Someone always needs a pen.", "Gloves off for this one, maybe."],
    booking: ["Enough time to find your notebook.", "Consider this your head start.", "The centrifuge booking waits for no one.", "The instrument is warming up to you.", "Bring your samples. And a USB stick.", "Your slot, your rules. Until the next person.", "Be early. Legends are early."]
  };
  const cut = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
  const dur = ms => { const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ":" + two(m) : m) + ":" + two(s % 60); };
  const BSNotice = {
    LINES, cut, dur,
    fun() { return read("noticeStyle", "fun") !== "plain"; },
    hide() { return read("noticeHide", false) === true; },
    /** The next line of a set, shuffled; none comes back until the whole set has been used. */
    next(set) {
      const all = LINES[set], bag = read("noticeBag", {}) || {}; let left = (bag[set] || []).filter(i => i < all.length);
      if (!left.length) { left = all.map((_, i) => i); for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; } if (all.length > 1 && left[0] === (bag._was || {})[set]) left.push(left.shift()); }
      const i = left.shift(); bag[set] = left; bag._was = Object.assign({}, bag._was, { [set]: i }); write("noticeBag", bag);
      return all[i];
    },
    /** The joke for something that goes off at a certain moment. On a birthday or a holiday the day usually has the word; otherwise the hour,
        the weekday or the season does now and then. The rest of the time the kind's own lines, which never run dry. */
    line(set, at) {
      const Q = G.BSQuips; if (!Q || !["alarm", "timer", "step", "split", "event", "booking"].includes(set)) return this.next(set);
      const q = Q.notice(new Date(at)), seen = read("noticeSeen", []) || [], fits = t => ["timer", "step"].includes(set) || !/timer|sample|incubat|this one/i.test(t);
      const day = q.day.filter(t => fits(t) && !seen.includes(t)), plain = ["event", "booking"].includes(set) ? [] : q.plain.filter(t => fits(t) && !seen.includes(t));
      const from = day.length && Math.random() < 0.6 ? day : plain.length && Math.random() < 0.3 ? plain : null; if (!from) return this.next(set);
      const t = from[Math.floor(Math.random() * from.length)]; write("noticeSeen", seen.concat(t).slice(-12)); return t;
    },
    /** Title and text for something counting down. The words are picked once per key and time, so redrawing a screen changes nothing. */
    words(n) {
      const fun = this.fun(), hide = this.hide(), said = read("noticeSaid", {}) || {}, name = cut(n.name, 40);
      const set = n.kind === "alarm" && !name && fun ? (Math.random() < 0.2 ? "alarmNoName" : "alarm") : n.kind === "step" && n.last ? "last" : n.kind;
      const id = n.key + "@" + n.at; let joke = "";
      if (fun) {
        joke = said[id];
        if (!joke) {
          joke = this.line(set, n.at); said[id] = joke;
          const old = Date.now() - 864e5; Object.keys(said).forEach(k => { if (+k.slice(k.lastIndexOf("@") + 1) < old) delete said[k]; });
          write("noticeSaid", said);
        }
        joke = joke.replace("{name}", hide ? "sample" : name || "sample");
      }
      const next = n.next && !hide ? "Next: " + cut(n.next, 70) : "", at = BSTime.clock(n.at);
      const title = {
        alarm: at + " · " + (name && !hide ? name : "Alarm"),
        timer: (name && !hide ? name : "Timer") + " is done" + (n.total ? " · " + dur(n.total) : ""),
        step: (name && !hide ? name : "Step timer") + " is done" + (n.step ? " · step " + n.step : ""),
        cue: "Start " + (name && !hide ? name : "the next sample") + " now",
        split: (name && !hide ? name : "A cell line") + " is due" + (n.what ? " · " + cut(n.what, 24) : " for a split"),
        event: (name && !hide ? name : "Something on your calendar") + (n.lead ? " · " + n.lead : ""),
        booking: (name && !hide ? name : "A booking") + (n.lead ? " · " + n.lead : "")
      }[n.kind];
      const where = n.where && !hide ? cut(n.where, 60) : "";
      const facts = [next, where].filter(Boolean);
      return { kind: n.kind, title, text: facts[0] || joke || "BenchSide", big: facts.concat(joke ? [joke] : []).join("\n") || "BenchSide" };
    }
  };

  /* ---- back: closes the last thing that opened, one step at a time.
     Each open layer has one entry in the browser's history, marked bsLayer = how many layers are open there. Comparing that number
     with the layers really open says what a move through the history meant, so a layer closed by its own ✕, a link inside a menu,
     or one menu opening another never leaves a dead step. ---- */
  const stack = [], at = () => { const s = G.history && G.history.state; return (s && s.bsLayer) || 0; };
  let going = 0, tidyT = 0, from = null, was = 0, wasOn = "", seen = ""; // was, wasOn: the step before this one
  const pushStep = () => { try { G.history.pushState(Object.assign({}, G.history.state, { bsLayer: stack.length }), ""); } catch (e) { /* a frame without history */ } };
  const tidy = ms => { clearTimeout(tidyT); tidyT = setTimeout(() => { const n = at() - stack.length; if (n <= 0) return; going = Date.now(); from = seen = G.location.hash; G.history.go(-n); }, ms); };
  const mark = () => { was = at(); wasOn = G.location.hash; };
  const BSBack = {
    depth: () => stack.length,
    /** Call when a layer opens. close() runs on back. Returns done(): call it when the layer was closed any other way.
        opt.stay: the layer belongs to a screen that looks after itself, so leaving the page does not call close(). */
    open(close, opt = {}) {
      const e = { close, stay: !!opt.stay, esc: !!opt.esc, on: G.location.hash };
      stack.push(e); if (at() < stack.length) pushStep(); mark();
      return () => { const i = stack.indexOf(e); if (i < 0) return; stack.splice(i, 1); tidy(300); }; // not at once: a link may be about to be followed
    },
    onPop() {
      const own = going && Date.now() - going < 1500, before = was, beforeOn = wasOn; going = 0; mark();
      if (own && seen !== from) { G.location.hash = seen; return; } // a page was opened in the same instant: go on to it
      if (stack.length && stack[stack.length - 1].on !== G.location.hash) return; // a link was followed: that sends popstate too, and leave() does the rest
      if (stack.length > at()) {
        if (own) { while (at() < stack.length) { const n = stack.length, before = at(); pushStep(); if (at() === before || at() >= n) break; } return; } // a layer opened while an old step was being removed
        const e = stack.pop(); try { e.close(); } catch (err) { /* the layer had already gone */ }
      } else if (!own && stack.length === at() && before > at() && beforeOn === G.location.hash) G.history.back(); // that press only passed a step that was already closed: do what was meant
      else if (stack.length < at()) tidy(450); // a step whose layer closed when a link was followed: pass over it, unless the screen opens it again
    },
    /** The page changed: whatever was open on the old one goes. */
    leave() { while (stack.length) { const e = stack.pop(); if (!e.stay) try { e.close(); } catch (err) { /* already gone */ } } }
  };
  if (G.addEventListener && G.history) {
    G.addEventListener("popstate", () => BSBack.onPop());
    G.addEventListener("hashchange", () => { seen = G.location.hash; BSBack.leave(); mark(); });
    G.addEventListener("keydown", e => { const t = stack[stack.length - 1]; if (e.key === "Escape" && t && t.esc && !e.defaultPrevented) G.history.back(); });
  }
  /* ---- the one toggle. <span class="bs-sw"> inside anything with aria-checked, or a checkbox with class sw2. The tick says "on"
     without relying on colour. Every place with a style box of its own (tools, calendar) gets this same text. ---- */
  const TICK = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='4.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5.5 12.8l4.2 4.2L18.5 8'/%3E%3C/svg%3E\")";
  const T = "display:inline-block;-webkit-appearance:none;appearance:none;position:relative;flex:0 0 56px;width:56px;min-width:56px;height:32px;min-height:32px;margin:0;padding:0;box-sizing:border-box;border-radius:16px;border:2px solid var(--out);background:var(--surface);transition:background-color .16s;cursor:pointer";
  const N = "content:'';position:absolute;top:3px;left:3px;width:22px;height:22px;box-sizing:border-box;border-radius:50%;border:2px solid var(--out);background:var(--surface);transition:left .18s cubic-bezier(.3,1.3,.5,1),background-color .16s";
  const on = "left:27px;border-color:#16201C;background:#fff " + TICK + " center/14px 14px no-repeat";
  const BSSwitch = { CSS: `.bs-sw,input[type=checkbox].sw2{${T}}.bs-sw::after,input[type=checkbox].sw2::after{${N}}[aria-checked=true]>.bs-sw,input[type=checkbox].sw2:checked{background:var(--amb)}[aria-checked=true]>.bs-sw::after,input[type=checkbox].sw2:checked::after{${on}}:disabled>.bs-sw,input[type=checkbox].sw2:disabled{opacity:.45;cursor:default}@media (prefers-reduced-motion:reduce){.bs-sw,.bs-sw::after,input.sw2,input.sw2::after{transition:none!important}}` };
  if (G.document && G.document.head) { const st = G.document.createElement("style"); st.textContent = BSSwitch.CSS; G.document.head.appendChild(st); }
  /* ---- typing into a time wheel. Tap the number in the middle and it turns into a box; the wheel stays as it is underneath.
     The box lies on top of the wheel, outside the screen's own markup, so a screen that redraws every second cannot take it away.
     o: { at: () => element it covers, into: where to put it, get(), label, type(text) -> a value or null, set(value), step(±1), next() or null, done() } ---- */
  const BSWheel = {
    now: null,
    close() { const w = this.now; if (!w) return; this.now = null; w.end(); },
    open(o) {
      this.close(); const el = G.document.createElement("input"), F = G.BSFit; let raf = 0, dead = false;
      el.type = "text"; el.inputMode = "numeric"; el.maxLength = 2; el.autocomplete = "off"; el.setAttribute("enterkeyhint", o.next ? "next" : "done"); el.setAttribute("aria-label", o.label + ", type a number");
      el.setAttribute("style", "position:fixed;z-index:90;box-sizing:border-box;margin:0;padding:0;text-align:center;border:2px solid var(--accent,#965A0B);border-radius:13px;background:var(--card,#FFFFFF);color:var(--ink,#16201C);font:700 26px/1 Figtree,system-ui,sans-serif;font-variant-numeric:tabular-nums;outline:none;caret-color:var(--accent,#965A0B)");
      el.placeholder = String(o.get()).padStart(2, "0");
      const place = () => { if (dead) return; const t = o.at(); if (!t || !t.isConnected) { me.off(); return; } const q = F ? F.rect(t) : t.getBoundingClientRect(); el.style.left = q.left + "px"; el.style.top = q.top + "px"; el.style.width = q.width + "px"; el.style.height = q.height + "px"; raf = requestAnimationFrame(place); };
      const me = { el, end() { if (dead) return; dead = true; cancelAnimationFrame(raf); el.remove(); if (o.done) o.done(); }, off: () => { if (this.now === me) this.close(); else me.end(); } };
      const on = () => { const n = o.next && o.next(); if (n) this.open(n); else { el.blur(); me.off(); } };
      el.addEventListener("input", () => {
        const t = el.value.replace(/\D/g, "").slice(0, 2); if (t !== el.value) el.value = t; if (!t) return;
        const v = o.type(t); el.style.borderColor = v === null ? "var(--dead,#AE3434)" : "var(--accent,#965A0B)"; el.setAttribute("aria-invalid", String(v === null)); if (v === null) return;
        o.set(v); if (t.length === 2) { if (o.next) setTimeout(() => { if (!dead) on(); }, 60); else el.select(); }
      });
      el.addEventListener("keydown", e => { if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey && o.next)) { e.preventDefault(); on(); } else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); o.step(e.key === "ArrowUp" ? 1 : -1); setTimeout(() => { el.value = String(o.get()).padStart(2, "0"); el.select(); }, 30); } else if (e.key === "Escape") { e.stopPropagation(); me.off(); } });
      el.addEventListener("blur", () => setTimeout(() => { if (this.now === me) this.close(); }, 0));
      ["click", "pointerdown"].forEach(k => el.addEventListener(k, e => e.stopPropagation()));
      o.into.appendChild(el); this.now = me; place(); el.focus({ preventScroll: true });
      setTimeout(() => { const t = o.at(); if (!dead && t && t.scrollIntoView) t.scrollIntoView({ block: "center", behavior: "smooth" }); }, 280); // the keyboard has come up by now
      return me;
    }
  };
  Object.assign(G, { BSWheel, BSSwitch, BSTime, BSAlert, BSNotice, BSBack });
  if (typeof module !== "undefined" && module.exports) module.exports = { BSTime, BSAlert, BSNotice, BSBack };
})(typeof window !== "undefined" ? window : globalThis);

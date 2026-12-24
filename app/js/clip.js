/* A photo from the clipboard: "Paste from clipboard" wherever a photo can be added, Ctrl+V on a computer, and one question when you
   have just copied an image: "Use the image you copied?" The app only asks whether there is an image. The image itself is read after a tap.
   Android: BenchClipPlugin. A browser: navigator.clipboard, which asks for permission itself. Text on the clipboard is never read. */
(function (G) {
  "use strict";
  const doc = G.document, P = () => (G.Capacitor && G.Capacitor.isNativePlatform && G.Capacitor.isNativePlatform() && G.Capacitor.Plugins ? G.Capacitor.Plugins.BenchClip : null);
  const KINDS = /^image\/(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i, MAX = 40 * 1048576;
  const pref = (k, v) => { try { if (v === undefined) return JSON.parse(G.localStorage.getItem("benchside." + k)); G.localStorage.setItem("benchside." + k, JSON.stringify(v)); } catch (e) { return null; } };
  const NONE = "There is no image on the clipboard. Copy one first, then come back.";
  let taker = null, card = null, place = "";
  const file = (blob, type) => { const t = (type || blob.type || "image/png").toLowerCase(); return new File([blob], "Pasted image." + (t.split("/")[1] || "png").replace("jpeg", "jpg"), { type: t }); };
  const BSClip = {
    /** Is there an image? { image, id }. null when this browser won't say without asking. Never reads the image. */
    async look() {
      const p = P(); if (p) { try { return await p.has(); } catch (e) { return { image: false }; } }
      try {
        if (!G.navigator.clipboard || !navigator.clipboard.read || (await navigator.permissions.query({ name: "clipboard-read" })).state !== "granted" || !doc.hasFocus()) return null;
        const l = await navigator.clipboard.read(); const t = l.flatMap(i => i.types); return { image: t.some(x => KINDS.test(x)), id: "web" };
      } catch (e) { return null; }
    },
    /** The image as a File. Rejects with a sentence that can be shown. */
    async read() {
      const p = P();
      if (p) {
        let r = null; try { r = await p.read(); } catch (e) { throw new Error(e && e.code === "big" ? "That image is too large to paste. Save it, then choose it from the library." : NONE); }
        if (!r || !r.data || !KINDS.test(r.mime || "")) throw new Error(NONE);
        const b = atob(r.data), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return file(new Blob([u], { type: r.mime }), r.mime);
      }
      if (!G.navigator.clipboard || !navigator.clipboard.read) throw new Error("This browser can't paste with a button. Press Ctrl+V, or choose the file.");
      let l; try { l = await navigator.clipboard.read(); } catch (e) { throw new Error("Your browser didn't allow it. Press Ctrl+V, or choose the file."); }
      for (const i of l) { const t = i.types.find(x => KINDS.test(x)); if (t) { const b = await i.getType(t); if (b.size > MAX) throw new Error("That image is too large to paste. Choose the file instead."); return file(b, t); } }
      throw new Error(NONE);
    },
    /** A screen that takes a photo: take(file) gets what is pasted, and a freshly copied image is offered. say(text) shows a problem. */
    on(take, say, opts = {}) {
      this.off(); taker = { take, say }; place = G.location.hash; const mine = taker;
      if (opts.ask !== false) this.look().then(r => { if (taker === mine && r && r.image && r.id !== "web" && pref("clipSeen") !== r.id) this.ask(r.id, mine); });
      return () => { if (taker === mine) this.off(); };
    },
    off() { taker = null; if (card) { card.remove(); card = null; } },
    paste() { const t = taker; return this.read().then(f => { this.used(); if (t) t.take(f); return f; }, e => { if (t && t.say) t.say(e.message); return null; }); },
    used() { if (card) { card.remove(); card = null; } this.look().then(r => { if (r && r.image && r.id !== "web") pref("clipSeen", r.id); }); },
    ask(id, t) {
      if (card) card.remove(); card = doc.createElement("div"); card.className = "clipask"; card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "Use the image you copied?");
      card.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H6v16h12V4h-3M9 3h6v4H9zM8.500 17l3-3.500 2 2 1.500-1.500 1.500 2"/></svg><b>Use the image you copied?</b><div><button type="button" class="btn" data-c="no">Not now</button><button type="button" class="btn primary" data-c="yes">Use it</button></div>';
      card.onclick = e => { const b = e.target.closest("[data-c]"); if (!b) return; pref("clipSeen", id); card.remove(); card = null; if (b.dataset.c === "yes" && taker === t) this.paste(); };
      doc.body.appendChild(card);
    }
  };
  if (doc) {
    doc.addEventListener("paste", e => {
      if (!taker || !e.clipboardData) return; const f = Array.from(e.clipboardData.files || []).find(x => KINDS.test(x.type)); if (!f) return;
      e.preventDefault(); const t = taker; if (card) { card.remove(); card = null; } t.take(f);
    });
    G.addEventListener("hashchange", () => { if (taker && G.location.hash !== place) BSClip.off(); });
  }
  G.BSClip = BSClip;
})(window);

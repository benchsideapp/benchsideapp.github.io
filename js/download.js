/* The update page. The app opens it with ?have=BUILD; latest.json beside the file says what is newest. If that can't be read, the
   button keeps the file named in the page (scripts/publish_site.py in the app's repository renews it). */
(async () => {
  "use strict";
  const $ = id => document.getElementById(id), have = Math.floor(+new URLSearchParams(location.search).get("have")) || 0;
  const android = /Android/i.test(navigator.userAgent);
  if (!android) {
    $("sub").textContent = "This file is for Android phones and tablets. On this device, use the browser version: it has the same tools.";
    const b = document.createElement("a"); b.className = "btn"; b.href = "../app/"; b.textContent = "Open the browser version"; $("get").classList.add("plain"); $("get").before(b);
  }
  try {
    const q = await fetch("latest.json", { cache: "no-cache" }); if (!q.ok) return; const r = await q.json(); if (!/^[\w.-]+\.apk$/.test(r.file || "")) return;
    const v = "BenchSide " + r.version; $("get").href = r.file; $("ver").textContent = v;
    const day = new Date(r.published); $("meta").textContent = [r.size ? (r.size / 1e6).toFixed(1) + " MB" : "", isNaN(day) ? "" : day.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })].filter(Boolean).join(", ");
    if (r.notes) { const n = String(r.notes).trim(); $("new").innerHTML = "<b>What's new:</b> "; $("new").append(n + (/[.!?]$/.test(n) ? "" : ".")); $("new").hidden = false; }
    if (!android) return;
    if (have && have >= r.build) { $("ttl").textContent = "You have the newest version"; $("sub").textContent = `${v} is on your phone. Nothing to do here.`; $("get").textContent = "Download it again"; $("get").classList.add("plain"); }
    else { $("ttl").textContent = v + " is ready"; $("sub").textContent = have ? `You have build ${have}. This is build ${r.build}.` : "For Android phones and tablets. Free, no ads."; $("get").textContent = have ? "Download the update" : "Download"; }
  } catch (e) { /* the button already points at a file */ }
})();

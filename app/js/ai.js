/* BenchSide AI: a small tool-using agent loop that talks to either the Anthropic Messages API
 * or any OpenAI-compatible Chat Completions API, straight from the browser with the user's own key.
 * No DOM access here; the app supplies the tools. Exposes window.BenchAI. */
(function (root) {
  "use strict";

  const PROVIDERS = {
    // model: used when the Model box is empty. keys: where to make a key. free: works without paying first.
    // backup: tried, in order, when the main model is busy or its free limit is used up. Only when the Model box is empty.
    // maxInput: the longest text (characters) that fits the free plan in one go.
    anthropic: { label: "Anthropic (Claude)", short: "Anthropic", baseUrl: "https://api.anthropic.com/v1", model: "claude-haiku-5-5", keys: "https://platform.claude.com/settings/keys", kind: "anthropic" },
    openai: { label: "OpenAI", short: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "", keys: "https://platform.openai.com/api-keys", kind: "openai" },
    openrouter: { label: "OpenRouter", short: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "", keys: "https://openrouter.ai/keys", kind: "openai" },
    groq: { label: "Groq", short: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", backup: ["openai/gpt-oss-20b"], maxInput: 14000, keys: "https://console.groq.com/keys", free: true, textOnly: true, kind: "openai" },
    gemini: { label: "Google Gemini", short: "Google", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-flash-latest", backup: ["gemini-flash-lite-latest", "gemini-3.5-flash-lite"], keys: "https://aistudio.google.com/apikey", free: true, kind: "openai" }, // "latest" follows Google's newest Flash model
    custom: { label: "Other OpenAI-compatible", baseUrl: "", model: "", kind: "openai" }
  };
  const MAX_ROUNDS = 8;

  // How long to wait, in ms. first: for the answer to begin. stall: between two pieces of it. wait: the longest pause before trying again.
  const LIMITS = { first: 45000, firstWithBackup: 20000, stall: 45000, wait: 20000, tries: 4 };

  class AIError extends Error {
    constructor(message, status, extra) { super(message); this.status = status; Object.assign(this, extra || {}); }
  }

  function friendlyHttpError(status, body, p) {
    if (Array.isArray(body)) body = body[0]; // Google wraps its errors in a list
    const raw = (body && (body.error && (body.error.message || body.error)) || body && body.message) || "", detail = typeof raw === "string" ? raw : "";
    const who = p && p.short || "The AI service";
    if (status === 401 || status === 403 || (status === 400 && /api.?key/i.test(detail))) return `The API key was rejected (${status}). Check it in Settings.`;
    if (status === 404) return `The model or endpoint wasn't found (404). Check the model name and base URL in Settings.${detail ? " " + detail : ""}`;
    if (status === 413 || /request too large|context.?length|too many tokens/i.test(detail)) return `That was too long for ${p && p.free ? who + "'s free plan" : who}. Ask about a smaller part, or unpin a protocol or table.`;
    if (status === 402 || /insufficient.?(quota|credit)|billing/i.test(detail)) return `${who} says there is no credit left on this key. Add credit there, or choose a free provider in Settings.`;
    if (status === 429) {
      if (/per.?day|daily|\bRPD\b|\bTPD\b/i.test(detail)) return `Today's free limit at ${who} is used up. It starts again tomorrow, or choose another provider in Settings.`;
      const w = waitFrom(null, body);
      return `Rate limit reached at ${who} (429). ${w ? `Try again in ${Math.ceil(w / 1000)} seconds.` : "Try again in a minute."}`;
    }
    if (status === 503 || status === 529) return `${who} is very busy right now (${status}). Try again in a few minutes, or choose another provider in Settings.`;
    if (status >= 500) return `The AI service had an error (${status}). Try again shortly.`;
    return `The AI service refused the request (${status}). ${detail}`.trim();
  }

  /** How long the service asks us to wait, in ms (0 = it did not say). */
  function waitFrom(res, body) {
    const h = res && res.headers && res.headers.get && res.headers.get("retry-after");
    if (h && Number(h) >= 0) return Number(h) * 1000;
    const t = JSON.stringify(body || "");
    let m = t.match(/"retryDelay":\s*"([\d.]+)s"/); if (m) return Number(m[1]) * 1000;
    m = t.match(/(?:try again|retry) in (?:(\d+)m)?([\d.]+)(ms|s)/i);
    return m ? (Number(m[1] || 0) * 60 + (m[3] === "ms" ? Number(m[2]) / 1000 : Number(m[2]))) * 1000 : 0;
  }
  const aborted = () => { const e = new Error("Stopped"); e.name = "AbortError"; return e; };
  const pause = (ms, signal) => new Promise((ok, no) => {
    if (signal && signal.aborted) return no(aborted());
    const stop = () => { clearTimeout(t); no(aborted()); };
    const t = setTimeout(() => { if (signal) signal.removeEventListener("abort", stop); ok(); }, ms);
    if (signal) signal.addEventListener("abort", stop, { once: true });
  });

  /** One request. Streams when the service does, and gives up when nothing comes for too long.
   *  onChunk(json) gets each streamed event; resolves to {stream:true} or {data}. */
  async function request(url, headers, body, { signal, first, stall, onChunk, p }) {
    const ctl = new AbortController(); let late = false, timer = 0;
    const arm = ms => { clearTimeout(timer); timer = setTimeout(() => { late = true; ctl.abort(); }, ms); };
    const stop = () => ctl.abort();
    if (signal) { if (signal.aborted) throw aborted(); signal.addEventListener("abort", stop, { once: true }); }
    const slow = () => new AIError(`${p.short || "The AI service"} took too long to answer. Try again, or choose another provider in Settings.`, 0, { retry: true });
    try {
      arm(first);
      let res;
      try { res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctl.signal }); }
      catch (e) {
        if (late) throw slow();
        if (signal && signal.aborted) throw aborted();
        if (typeof navigator !== "undefined" && navigator.onLine === false) throw new AIError("You're offline. The assistant needs the internet; every other tool works without it.");
        throw new AIError("Couldn't reach the AI service. Check your connection; some networks and providers block it.", 0, { retry: true });
      }
      const type = res.headers && res.headers.get && res.headers.get("content-type") || "";
      if (res.ok && /event-stream/.test(type) && res.body && res.body.getReader) {
        const reader = res.body.getReader(), dec = new TextDecoder(); let buf = "", got = false;
        const line = l => {
          if (!l.startsWith("data:")) return; const d = l.slice(5).trim(); if (!d || d === "[DONE]") return;
          let j; try { j = JSON.parse(d); } catch { return; }
          const err = j.error || Array.isArray(j) && j[0] && j[0].error;
          if (err) { const st = Number(err.code) || (/overloaded/i.test(err.type || "") ? 529 : 500); throw new AIError(friendlyHttpError(st, { error: err }, p), st, { retry: st >= 500 || st === 429 }); }
          got = true; onChunk(j);
        };
        try {
          for (;;) {
            const { done, value } = await reader.read(); if (done) break;
            arm(stall); buf += dec.decode(value, { stream: true });
            const ls = buf.split(/\r?\n/); buf = ls.pop(); ls.forEach(line);
          }
          if (buf) line(buf);
        } catch (e) {
          if (e instanceof AIError) throw e;
          if (late) throw slow();
          if (signal && signal.aborted) throw aborted();
          throw new AIError("The connection dropped in the middle of the answer. Try again.", 0, { retry: true });
        }
        if (!got) throw new AIError("The AI service returned an empty answer.", 0, { retry: true });
        return { stream: true };
      }
      let data = null;
      try { data = await res.json(); } catch { if (late) throw slow(); if (signal && signal.aborted) throw aborted(); }
      if (!res.ok) throw new AIError(friendlyHttpError(res.status, data, p), res.status, { retry: res.status === 429 || res.status >= 500, wait: waitFrom(res, data), body: data, daily: /per.?day|daily/i.test(JSON.stringify(data || "")) });
      return { data };
    } finally { clearTimeout(timer); if (signal) signal.removeEventListener("abort", stop); }
  }

  const effortOff = new Set(); // models that refused reasoning_effort
  /** Send one round: retries what is worth retrying and moves to the backup model when the main one is busy. */
  async function send(conf, p, build, fresh, signal, note) {
    const L = { ...LIMITS, ...(conf.limits || {}) };
    const queue = [conf.model, ...(conf.ownModel ? [] : (p.backup || []).filter(m => m !== conf.model))];
    let lastErr, busy;
    for (let n = 0; n < L.tries; n++) {
      const model = queue[0], acc = fresh();
      const { url, headers, body } = build(model, !effortOff.has(model));
      try {
        const out = await request(url, headers, body, { signal, p, first: queue.length > 1 ? L.firstWithBackup : L.first, stall: L.stall, onChunk: acc.add });
        conf.model = model; // stay with what works for the rest of this answer
        return out.stream ? acc.done() : acc.whole(out.data);
      } catch (e) {
        if (!(e instanceof AIError)) throw e;
        lastErr = e;
        if (acc.started()) note({ type: "reset" });
        if (e.status === 400 && /reasoning|thinking/i.test(JSON.stringify(e.body || "")) && !effortOff.has(model)) { effortOff.add(model); n--; continue; }
        const more = queue.length > 1;
        if (e.status === 404 && model !== conf.first && more) { queue.shift(); n--; continue; } // a backup that no longer exists
        if (e.status === 404 && busy) throw busy; // no backup left: say what was wrong in the first place
        if (!e.retry) throw e;
        busy = busy || e;
        if (n === L.tries - 1) break;
        if (more) { queue.shift(); note({ type: "status", text: `${p.short}'s main model is busy. Trying a lighter one.` }); continue; }
        if (e.status === 429 && (e.daily || e.wait > L.wait)) break;
        const ms = Math.min(L.wait, e.wait || 1200 * Math.pow(2.2, n));
        note({ type: "status", text: e.status === 429 ? `Free limit reached. Carrying on in ${Math.max(1, Math.ceil(ms / 1000))} s.` : "The service is busy. Trying again." });
        await pause(ms, signal);
      }
    }
    throw lastErr;
  }

  const parseArgs = s => { try { return JSON.parse(s || "{}"); } catch { return { __unparsed: s }; } };

  /* ---- Anthropic Messages API ---- */
  async function anthropicRound(conf, p, state, toolDefs, signal, note) {
    const build = model => ({
      url: `${conf.baseUrl.replace(/\/$/, "")}/messages`,
      headers: { "x-api-key": conf.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: { model, max_tokens: conf.maxTokens || 2048, system: state.system, messages: state.messages, stream: true,
        ...(toolDefs.length ? { tools: toolDefs.map(t => ({ name: t.name, description: t.description, input_schema: t.parameters })) } : {}) }
    });
    const fresh = () => {
      const blocks = []; let stopWhy = "", text = "";
      return {
        started: () => !!text,
        add(j) {
          if (j.type === "content_block_start") { blocks[j.index] = Object.assign({}, j.content_block); if (blocks[j.index].type === "tool_use") blocks[j.index].json = ""; }
          else if (j.type === "content_block_delta") {
            const b = blocks[j.index]; if (!b) return; const d = j.delta || {};
            if (d.type === "text_delta") { b.text = (b.text || "") + d.text; text += d.text; note({ type: "delta", text }); }
            else if (d.type === "input_json_delta") b.json += d.partial_json;
            else if (d.type === "thinking_delta") b.thinking = (b.thinking || "") + d.thinking;
            else if (d.type === "signature_delta") b.signature = (b.signature || "") + d.signature;
          } else if (j.type === "message_delta") stopWhy = j.delta && j.delta.stop_reason || stopWhy;
        },
        done: () => ({ stop_reason: stopWhy, content: blocks.filter(Boolean).map(b => { if (b.type !== "tool_use") return b; const { json, ...rest } = b; return { ...rest, input: json ? parseArgs(json) : b.input || {} }; }) }),
        whole: d => d || {}
      };
    };
    const data = await send(conf, p, build, fresh, signal, note);
    const content = (Array.isArray(data.content) ? data.content : []).filter(b => b.type !== "text" || b.text);
    state.messages.push({ role: "assistant", content });
    return {
      text: content.filter(b => b.type === "text").map(b => b.text).join("\n").trim(),
      calls: content.filter(b => b.type === "tool_use").map(b => ({ id: b.id, name: b.name, input: b.input || {} })),
      truncated: data.stop_reason === "max_tokens"
    };
  }
  function anthropicResults(state, results) {
    state.messages.push({ role: "user", content: results.map(r => ({ type: "tool_result", tool_use_id: r.id, content: r.content, ...(r.isError ? { is_error: true } : {}) })) });
  }

  /* ---- OpenAI-compatible Chat Completions API ---- */
  // These think before they answer. "low" is much quicker, and the app's own calculators do the maths.
  const THINKERS = /gemini|gpt-oss/i;
  async function openaiRound(conf, p, state, toolDefs, signal, note) {
    const build = (model, effort) => ({
      url: `${conf.baseUrl.replace(/\/$/, "")}/chat/completions`,
      headers: { authorization: `Bearer ${conf.apiKey}` },
      body: { model, messages: [{ role: "system", content: state.system }, ...state.messages], stream: true,
        ...(effort && THINKERS.test(model) ? { reasoning_effort: "low" } : {}),
        ...(toolDefs.length ? { tools: toolDefs.map(t => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })) } : {}) }
    });
    const fresh = () => {
      let text = "", why = ""; const calls = []; let at = {};
      return {
        started: () => !!text,
        add(j) {
          const c = j.choices && j.choices[0]; if (!c) return; const d = c.delta || c.message || {};
          if (typeof d.content === "string" && d.content) { text += d.content; note({ type: "delta", text }); }
          (d.tool_calls || []).forEach((tc, k) => {
            const i = tc.index === undefined ? k : tc.index; let cur = at[i];
            // Gemini can send several calls under the same index: a new id is a new call.
            if (!cur || tc.id && cur.id && tc.id !== cur.id) { cur = at[i] = { id: tc.id, type: "function", function: { name: "", arguments: "" } }; calls.push(cur); }
            if (tc.id) cur.id = tc.id;
            if (tc.extra_content) cur.extra_content = tc.extra_content; // Gemini's signature has to go back with the answer
            const f = tc.function || {}; if (f.name) cur.function.name = f.name; if (f.arguments) cur.function.arguments += f.arguments;
          });
          if (c.finish_reason) why = c.finish_reason;
        },
        done: () => ({ choices: [{ finish_reason: why, message: { content: text, ...(calls.length ? { tool_calls: calls } : {}) } }] }),
        whole: d => d
      };
    };
    const data = await send(conf, p, build, fresh, signal, note);
    const choice = data && data.choices && data.choices[0];
    if (!choice) throw new AIError("The AI service returned an empty answer.");
    const msg = choice.message || {};
    (msg.tool_calls || []).forEach((tc, i) => { if (!tc.id) tc.id = "call_" + state.messages.length + "_" + i; });
    state.messages.push({ role: "assistant", content: msg.content || "", ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}) });
    const calls = (msg.tool_calls || []).map(tc => ({ id: tc.id, name: tc.function && tc.function.name, input: parseArgs(tc.function && tc.function.arguments) }));
    return { text: (typeof msg.content === "string" ? msg.content : "").trim(), calls, truncated: choice.finish_reason === "length" };
  }
  function openaiResults(state, results) {
    results.forEach(r => state.messages.push({ role: "tool", tool_call_id: r.id, content: r.content }));
  }
  function configure(cfg) {
    const p = PROVIDERS[cfg.provider] || PROVIDERS.custom, model = cfg.model || p.model;
    return { p, conf: { ...cfg, baseUrl: cfg.baseUrl || p.baseUrl, model, first: model, ownModel: !!cfg.model && cfg.model !== p.model } };
  }

  /**
   * Run one user turn to completion.
   * cfg: {provider, apiKey, model, baseUrl}
   * history: [{role:"user"|"assistant", content:string}] (plain text, oldest first, ends with the new user message)
   * tools: [{name, description, parameters (JSON schema), run(input) => result (may be async)}]
   *   The list may grow while it runs (a tool can add more), so it is read again every round.
   * onEvent: ({type:"tool", name, input, result|error} | {type:"text", text}
   *   | {type:"delta", text}  the answer so far, while it streams   | {type:"reset"}  forget the last delta
   *   | {type:"status", text} why it is taking longer) => void
   */
  async function runAgent({ cfg, system, history, tools = [], onEvent = () => {}, signal }) {
    const { p, conf } = configure(cfg);
    if (!conf.apiKey) throw new AIError("Add an API key in Settings first.");
    if (!conf.model) throw new AIError("Set a model name in Settings first.");
    if (!conf.baseUrl) throw new AIError("Set the API base URL in Settings first.");
    const isAnthropic = p.kind === "anthropic";
    const state = { system, messages: history.map(m => ({ role: m.role, content: m.content })) };
    const texts = [];
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const useTools = round < MAX_ROUNDS - 1 ? tools : []; // last round must answer
      const r = isAnthropic ? await anthropicRound(conf, p, state, useTools, signal, onEvent) : await openaiRound(conf, p, state, useTools, signal, onEvent);
      if (r.text) { texts.push(r.text); onEvent({ type: "text", text: r.text }); }
      if (!r.calls.length) return { text: texts.join("\n\n"), truncated: r.truncated, model: conf.model };
      const results = [];
      for (const call of r.calls) {
        const tool = tools.find(t => t.name === call.name);
        let content, isError = false;
        try {
          if (!tool) throw new Error(`Unknown tool ${call.name}`);
          if (call.input && call.input.__unparsed !== undefined) throw new Error("Arguments were not valid JSON");
          const out = await tool.run(call.input || {});
          content = typeof out === "string" ? out : JSON.stringify(out);
          onEvent({ type: "tool", name: call.name, input: call.input, result: out });
        } catch (e) {
          isError = true; content = "Error: " + (e && e.message || e);
          onEvent({ type: "tool", name: call.name, input: call.input, error: e && e.message || String(e) });
        }
        results.push({ id: call.id, content: content.slice(0, 20000), isError });
      }
      (isAnthropic ? anthropicResults : openaiResults)(state, results);
    }
    return { text: texts.join("\n\n") || "I ran out of steps before finishing. Try a narrower question.", truncated: true };
  }

  /** One-shot request with images/documents for the protocol scanner (no tools). Returns the reply text. */
  async function complete({ cfg, prompt, images = [], pdfs = [], signal, onEvent = () => {} }) {
    const { p, conf } = configure(cfg);
    // reading a whole document takes longer than a chat answer
    conf.limits = { first: 90000, firstWithBackup: 45000, ...(cfg.limits || {}) };
    if (!conf.apiKey || !conf.model) throw new AIError("Add an API key and model in Settings first.");
    if (p.kind === "anthropic") {
      const content = [
        ...pdfs.map(b64 => ({ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } })),
        ...images.map(im => ({ type: "image", source: { type: "base64", media_type: im.mime, data: im.b64 } })),
        { type: "text", text: prompt }
      ];
      const state = { system: "You extract structured data from laboratory documents.", messages: [{ role: "user", content }] };
      return (await anthropicRound({ ...conf, maxTokens: 16000 }, p, state, [], signal, onEvent)).text;
    }
    if (pdfs.length) throw new AIError("This provider can't read PDFs directly; the app sends PDF text or page images instead.");
    const content = [{ type: "text", text: prompt }, ...images.map(im => ({ type: "image_url", image_url: { url: `data:${im.mime};base64,${im.b64}` } }))];
    const state = { system: "You extract structured data from laboratory documents.", messages: [{ role: "user", content }] };
    return (await openaiRound(conf, p, state, [], signal, onEvent)).text;
  }

  root.BenchAI = { PROVIDERS, LIMITS, runAgent, complete, AIError, waitFrom };
})(typeof window !== "undefined" ? window : globalThis);

/* BenchSide sync: keeps this device's items (protocols, tables, plate maps, runs) in step with the
 * user's account. Newest edit wins (by the item's updatedAt); deletions travel as tombstones.
 * The engine is backend-agnostic so it can be tested with a fake server; supabaseBackend() adapts it
 * to the `items` table in supabase/schema.sql. Exposes window.BenchSync. No DOM access. */
(function (root) {
  "use strict";

  const SYNCED_KINDS = ["protocol", "plate", "dataset", "run", "note", "counter", "equation", "cellcount", "bloodcount", "mix", "recipe", "culture", "curve", "ladder", "daylist", "calevent", "calconfig", "boardmeta", "assay", "reagent", "freezer"];

  /**
   * host: {
   *   items(): {id: item}            current local items
   *   apply(changes)                 [{id, item}] to upsert, [{id, deleted: true}] to remove; called with all remote winners
   *   storage: {get(key), set(key, value)}   small persistent state (cursor, dirty set, tombstones)
   * }
   * backend: { pull(cursor) -> {rows, cursor}, push(rows) -> void }
   */
  function createEngine(host, backend) {
    const S = {
      get dirty() { return new Set(host.storage.get("syncDirty") || []); },
      set dirty(v) { host.storage.set("syncDirty", [...v]); },
      get tombs() { return host.storage.get("syncTombs") || {}; },
      set tombs(v) { host.storage.set("syncTombs", v); },
      get cursor() { return host.storage.get("syncCursor") || null; },
      set cursor(v) { host.storage.set("syncCursor", v); }
    };
    let running = null, again = false;

    function markDirty(id) { const d = S.dirty; d.add(id); S.dirty = d; }
    function markDeleted(id, kind) { const t = S.tombs; t[id] = { at: Date.now(), kind }; S.tombs = t; markDirty(id); }
    /** Everything local becomes dirty (first sign-in on a device: merge local data into the account). */
    function markAllDirty() { const d = S.dirty; Object.values(host.items()).forEach(i => { if (i && SYNCED_KINDS.includes(i.kind)) d.add(i.id); }); S.dirty = d; }
    function reset() { S.dirty = new Set(); S.tombs = {}; S.cursor = null; }

    async function syncOnce(o) {
      // 1. Pull everything newer than our cursor and keep the remote version wherever it is newer.
      const before = host.items(), t0 = S.tombs;
      // Backends that fetch item bodies separately (Drive) only download what this device lacks.
      const wants = (id, at) => { const m = before[id], t = t0[id]; return !m && !t ? true : at > Math.max(m ? m.updatedAt || 0 : 0, t ? t.at : 0); };
      const { rows, cursor, lost } = await backend.pull(S.cursor, wants, o);
      const local = host.items(), tombs = S.tombs, dirty = S.dirty, changes = [];
      (lost || []).forEach(id => { if (local[id]) dirty.add(id); }); // its file was removed by hand: put it back
      for (const r of rows) {
        const mine = local[r.id], tomb = tombs[r.id];
        const myTime = Math.max(mine ? mine.updatedAt || 0 : 0, tomb ? tomb.at : 0);
        if (r.updated_at > myTime || (r.updated_at === myTime && !dirty.has(r.id))) {
          if (r.deleted) { if (mine) changes.push({ id: r.id, deleted: true }); }
          else if (r.data) changes.push({ id: r.id, item: Object.assign({}, r.data, { id: r.id, kind: r.kind, updatedAt: r.updated_at }) });
          dirty.delete(r.id); delete tombs[r.id];
        }
      }
      if (changes.length) host.apply(changes);
      S.tombs = tombs; S.dirty = dirty;
      if (cursor) S.cursor = cursor;

      // 2. Push our own changes. The server ignores any that are older than what it already has.
      const now = host.items(), out = [];
      for (const id of S.dirty) {
        const it = now[id], tomb = S.tombs[id];
        if (it && SYNCED_KINDS.includes(it.kind)) out.push({ id, kind: it.kind, data: stripLocal(it), updated_at: it.updatedAt || Date.now(), deleted: false });
        else if (tomb) out.push({ id, kind: tomb.kind || "protocol", data: null, updated_at: tomb.at, deleted: true });
      }
      if (out.length) {
        for (let i = 0; i < out.length; i += 200) await backend.push(out.slice(i, i + 200), o);
        const d = S.dirty, t = S.tombs;
        out.forEach(r => { d.delete(r.id); delete t[r.id]; });
        S.dirty = d; S.tombs = t;
      }
      return { pulled: changes.length, pushed: out.length };
    }

    /** Run a sync; overlapping calls are coalesced into one follow-up run. */
    async function sync(o = {}) {
      if (running) { again = true; return running; }
      running = (async () => {
        let total = { pulled: 0, pushed: 0 };
        do { again = false; const r = await syncOnce(o); total.pulled += r.pulled; total.pushed += r.pushed; } while (again && !(o.signal && o.signal.aborted));
        return total;
      })();
      try { return await running; } finally { running = null; }
    }

    return { sync, markDirty, markDeleted, markAllDirty, reset, pending: () => S.dirty.size };
  }

  // Local-only state that must not travel between devices.
  function stripLocal(item) {
    const c = JSON.parse(JSON.stringify(item));
    delete c.updatedAt;
    return c;
  }

  /** Adapter for the Supabase `items` table (see supabase/schema.sql). userId is the signed-in user's id. */
  function supabaseBackend(client, userId) {
    return {
      async pull(cursor) {
        const rows = [];
        let last = cursor, page = 0;
        for (;;) {
          let q = client.from("items").select("id,kind,data,updated_at,deleted,server_updated_at").order("server_updated_at", { ascending: true }).range(page * 500, page * 500 + 499);
          if (cursor) q = q.gt("server_updated_at", cursor);
          const { data, error } = await q;
          if (error) throw new Error(error.message || "Couldn't download your data");
          rows.push(...data);
          if (data.length) last = data[data.length - 1].server_updated_at;
          if (data.length < 500) break;
          page++;
        }
        return { rows, cursor: last };
      },
      async push(rows) {
        const { error } = await client.from("items").upsert(rows.map(r => Object.assign({ user_id: userId }, r)), { onConflict: "user_id,id", defaultToNull: false });
        if (error) throw new Error(error.message || "Couldn't upload your changes");
      }
    };
  }

  root.BenchSync = { createEngine, supabaseBackend, SYNCED_KINDS };
})(typeof window !== "undefined" ? window : globalThis);

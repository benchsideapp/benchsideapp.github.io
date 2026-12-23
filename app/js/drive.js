/* BenchSide Google Drive storage. Two homes:
 *   "mine"  a normal folder called BenchSide in the user's Drive (scope drive.file: the app sees only files it made)
 *             App data/        one JSON file per item, named after it
 *             Protocols, Notes (Google Docs) and Tables (Google Sheets): copies to read, print and share
 *             Gels, Photo measurements: the projects and their photos
 *             Backups/
 *   "app"   the hidden app-data folder (scope drive.appdata): the AI settings, because a folder can be shared
 *           and a key must not be; and everything from before 2.12, until it has been moved.
 * Files:
 *   item-<id>.json     appProperties {bs:"item", id, kind, updatedAt, deleted}
 *   backup-<time>.json appProperties {bs:"backup", auto, count, createdAt}
 * driveBackend() plugs into BenchSync.createEngine(). No DOM access. Exposes window.BenchDrive. */
(function (root) {
  "use strict";
  const API = "https://www.googleapis.com/drive/v3/files";
  const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
  const FIELDS = "id,name,createdTime,modifiedTime,trashed,appProperties";
  const FOLDER = "application/vnd.google-apps.folder";

  class DriveError extends Error {
    constructor(message, status) { super(message); this.status = status; this.auth = status === 401 || status === 403; }
  }

  /**
   * opts: {
   *   token(): Promise<string>     a valid OAuth access token for the home's scope
   *   home?: "app" (default) | "mine"
   *   storage: {get(k), set(k,v)}  small persistent state (item id -> Drive file id)
   *   fetch?                       fetch implementation (tests)
   * }
   */
  function createClient(opts) {
    const mine = opts.home === "mine", f = opts.fetch || ((...a) => root.fetch(...a));
    const wait = opts.wait || (ms => new Promise(ok => setTimeout(ok, ms)));
    async function call(url, init = {}, signal) {
      for (let n = 0; ; n++) {
        const tok = await opts.token();
        const res = await f(url, Object.assign({}, init, { signal, headers: Object.assign({ Authorization: "Bearer " + tok }, init.headers || {}) }));
        if (res.ok) return res;
        let msg = res.status + "", why = "";
        try { const j = await res.json(), e = j.error || {}; msg = e.message || (typeof e === "string" ? e : msg); why = JSON.stringify([e.errors, e.details, e.status]); } catch {}
        const busy = res.status === 429 || res.status >= 500 || (res.status === 403 && /rateLimit/i.test(why));
        if (busy && n < 3 && !(signal && signal.aborted)) { await wait(1000 * 2 ** n + Math.random() * 400); continue; }
        const scope = res.status === 403 && /insufficient.*scope|SCOPE_INSUFFICIENT|insufficientPermissions/i.test(msg + why), full = /storageQuotaExceeded/i.test(why);
        const e = new DriveError(res.status === 401 ? "Google Drive access expired. Reconnect to continue syncing." : scope ? "BenchSide has no permission for its Drive folder yet. Tap Allow." : full ? "Your Google Drive is full. Free some space, then sync again." : busy ? "Google Drive is busy. It will try again by itself." : res.status === 403 ? "Google Drive refused access: " + msg : "Google Drive error: " + msg, res.status);
        e.auth = res.status === 401 || scope; e.scope = scope; throw e;
      }
    }
    async function list(q, signal, withTrash) {
      const out = []; let page = "";
      do {
        const url = `${API}?spaces=${mine ? "drive" : "appDataFolder"}&pageSize=1000&fields=nextPageToken,files(${FIELDS})&q=${encodeURIComponent(q + (withTrash ? "" : " and trashed=false"))}${page ? "&pageToken=" + encodeURIComponent(page) : ""}`;
        const j = await (await call(url, {}, signal)).json();
        out.push(...(j.files || [])); page = j.nextPageToken || "";
      } while (page);
      return out;
    }
    function multipart(meta, body, type = "application/json; charset=UTF-8") {
      const b = "bs" + Math.random().toString(36).slice(2), head = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n`, end = `\r\n--${b}--`;
      return { headers: { "Content-Type": "multipart/related; boundary=" + b }, body: typeof body === "string" ? head + body + end : new Blob([head, body, end]) };
    }
    // Folders are found by a mark on them, so they can be renamed or moved in Drive.
    let folders = null, making = {};
    async function folder(path, signal) {
      if (!mine) return "appDataFolder";
      if (!folders) { const got = {}; (await list("appProperties has { key='bs' and value='folder' }", signal)).sort((x, y) => (x.createdTime < y.createdTime ? 1 : -1)).forEach(d => { got[d.appProperties.path] = d.id; }); folders = got; }
      if (folders[path]) return folders[path];
      if (!making[path]) making[path] = (async () => {
        const cut = path.lastIndexOf("/"), parent = path === "BenchSide" ? "root" : await folder(cut < 0 ? "BenchSide" : path.slice(0, cut), signal);
        const d = await (await call(`${API}?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: path.slice(cut + 1), mimeType: FOLDER, parents: [parent], appProperties: { bs: "folder", path } }) }, signal)).json();
        return (folders[path] = d.id);
      })().finally(() => { delete making[path]; });
      return making[path];
    }
    /** o: {folder, type (of the body), as (the Google type to turn it into)} */
    async function create(name, appProperties, body, signal, o = {}) {
      const m = multipart({ name, parents: [await folder(o.folder || "App data", signal)], mimeType: o.as || (o.type || "application/json").split(";")[0], appProperties }, body, o.type);
      return (await call(`${UPLOAD}?uploadType=multipart&fields=${FIELDS}`, { method: "POST", headers: m.headers, body: m.body }, signal)).json();
    }
    async function update(id, appProperties, body, signal, o = {}) {
      const m = multipart(Object.assign({ appProperties }, o.name ? { name: o.name } : {}, mine ? { trashed: false } : {}), body, o.type);
      return (await call(`${UPLOAD}/${encodeURIComponent(id)}?uploadType=multipart&fields=${FIELDS}`, { method: "PATCH", headers: m.headers, body: m.body }, signal)).json();
    }
    /** To Drive's own bin, with a note for the other devices that it was deleted in the app. */
    async function trash(id, appProperties, signal) {
      if (appProperties) { const m = multipart({ trashed: true, appProperties }, "{}"); return (await call(`${UPLOAD}/${encodeURIComponent(id)}?uploadType=multipart&fields=${FIELDS}`, { method: "PATCH", headers: m.headers, body: m.body }, signal)).json(); } // new content, so its date moves and the others notice
      return (await call(`${API}/${encodeURIComponent(id)}?fields=${FIELDS}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) }, signal)).json();
    }
    async function readBlob(id, signal) { return (await call(`${API}/${encodeURIComponent(id)}?alt=media`, {}, signal)).blob(); }
    async function read(id, signal) { return (await call(`${API}/${encodeURIComponent(id)}?alt=media`, {}, signal)).text(); }
    async function remove(id, signal) { await call(`${API}/${encodeURIComponent(id)}`, { method: "DELETE" }, signal); }
    /** Look the folders up again (once per sync): the user may have moved or binned them. */
    const refresh = () => { folders = null; };
    return { mine, list, folder, refresh, create, update, trash, read, readBlob, remove };
  }

  /** A file name people can read, from anything they typed. */
  const fileName = (t, end = "") => (String(t || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 90) || "Untitled") + end;

  async function pool(items, n, fn) {
    let i = 0;
    const workers = Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } });
    await Promise.all(workers);
  }

  /** Sync backend for BenchSync.createEngine. */
  function driveBackend(opts) {
    const c = createClient(opts);
    const ids = () => opts.storage.get("driveFileIds") || {};
    const saveIds = m => opts.storage.set("driveFileIds", m);
    const props = r => ({ bs: "item", id: r.id, kind: r.kind, updatedAt: String(r.updated_at), deleted: r.deleted ? "1" : "0" });
    return {
      async pull(cursor, wants, o = {}) {
        // 5 s overlap so a file written in the same instant as the last listing is not missed.
        const since = cursor ? new Date(Date.parse(cursor) - 5000).toISOString() : null;
        const files = await c.list(`appProperties has { key='bs' and value='item' }${since ? ` and modifiedTime > '${since}'` : ""}`, o.signal, c.mine);
        const map = ids(), best = {}, lost = [];
        let last = cursor;
        for (const fl of files) {
          const a = fl.appProperties || {}; if (!a.id) continue;
          if (!last || fl.modifiedTime > last) last = fl.modifiedTime;
          if (fl.trashed && a.deleted !== "1") { if (map[a.id] === fl.id) delete map[a.id]; lost.push(a.id); continue; } // binned in Drive by hand, not in the app
          const cur = best[a.id];
          const better = !cur || Number(a.updatedAt) > Number(cur.appProperties.updatedAt) || (Number(a.updatedAt) === Number(cur.appProperties.updatedAt) && fl.modifiedTime > cur.modifiedTime);
          if (better) { if (cur) c.remove(cur.id).catch(() => {}); best[a.id] = fl; }
          else c.remove(fl.id).catch(() => {}); // duplicate written by two devices at once
        }
        const rows = Object.values(best).map(fl => { const a = fl.appProperties; map[a.id] = fl.id; return { id: a.id, kind: a.kind, updated_at: Number(a.updatedAt) || 0, deleted: a.deleted === "1", data: null, fileId: fl.id }; });
        saveIds(map);
        const need = rows.filter(r => !r.deleted && (!wants || wants(r.id, r.updated_at)));
        let done = 0;
        await pool(need, 4, async r => {
          try { r.data = JSON.parse(await c.read(r.fileId, o.signal)); } catch (e) { if (e instanceof DriveError) throw e; r.data = null; }
          if (o.progress) o.progress("down", ++done, need.length);
        });
        return { rows, cursor: last, lost: lost.filter(id => !best[id]) };
      },
      async push(rows, o = {}) {
        const map = ids(); let done = 0;
        await pool(rows, 4, async r => {
          const body = r.deleted ? "{}" : JSON.stringify(r.data);
          let fid = map[r.id];
          const name = c.mine ? fileName((r.data || {}).title || (r.data || {}).name || r.kind, ".json") : `item-${r.id}.json`;
          if (!fid) { const found = await c.list(c.mine ? `appProperties has { key='bs' and value='item' } and appProperties has { key='id' and value='${r.id}' }` : `name = '${name}'`, o.signal); if (found[0]) fid = found[0].id; }
          if (c.mine && r.deleted) { // nothing to bury when it never reached Drive
            if (fid) await c.trash(fid, props(r), o.signal).catch(e => { if (e.status !== 404) throw e; });
            if (o.progress) o.progress("up", ++done, rows.length); return;
          }
          let res;
          try { res = fid ? await c.update(fid, props(r), body, o.signal, c.mine ? { name } : {}) : await c.create(name, props(r), body, o.signal); }
          catch (e) { if (e.status === 404 && fid) res = await c.create(name, props(r), body, o.signal); else throw e; }
          if (c.mine && res.trashed) res = await c.create(name, props(r), body, o.signal); // its folder is in Drive's bin
          map[r.id] = res.id;
          if (o.progress) o.progress("up", ++done, rows.length);
        });
        saveIds(map);
      },
      client: c
    };
  }

  /** Backups: whole-library snapshots. */
  function backups(opts) {
    const c = createClient(opts);
    return {
      async list(signal) {
        const files = await c.list("appProperties has { key='bs' and value='backup' }", signal);
        return files.map(fl => ({ fileId: fl.id, name: fl.name, auto: (fl.appProperties || {}).auto === "1", count: Number((fl.appProperties || {}).count) || 0, createdAt: Number((fl.appProperties || {}).createdAt) || Date.parse(fl.modifiedTime) }))
          .sort((a, b) => b.createdAt - a.createdAt);
      },
      async create(payload, { auto = false, signal } = {}) {
        const at = Date.now(), count = (payload.items || []).length;
        const name = c.mine ? `BenchSide backup ${new Date(at).toISOString().slice(0, 16).replace("T", " ").replace(":", ".")}${auto ? " (daily)" : ""}.json` : `backup-${new Date(at).toISOString().replace(/[:.]/g, "-")}${auto ? "-auto" : ""}.json`;
        const f = await c.create(name, { bs: "backup", auto: auto ? "1" : "0", count: String(count), createdAt: String(at) }, JSON.stringify(payload), signal, { folder: "Backups" });
        return { fileId: f.id, name, auto, count, createdAt: at };
      },
      async read(fileId, signal) { return JSON.parse(await c.read(fileId, signal)); },
      async remove(fileId, signal) { await c.remove(fileId, signal); },
      /** Keep the newest `keep` automatic backups; manual backups are never pruned. */
      async prune(keep = 14, signal) {
        const auto = (await this.list(signal)).filter(b => b.auto);
        for (const b of auto.slice(keep)) await c.remove(b.fileId, signal).catch(() => {});
        return Math.max(0, auto.length - keep);
      }
    };
  }

  /** One small settings document (AI provider, key, model, base URL) in the hidden app folder,
   *  never in the one that can be shared.
   *  settings.json appProperties {bs:"settings", updatedAt}. Newest updatedAt wins; extra copies
   *  written by two devices at once are cleaned up on read. */
  function settings(opts) {
    const c = createClient(opts);
    const NAME = "settings.json";
    async function newest(signal) {
      const files = await c.list("appProperties has { key='bs' and value='settings' }", signal);
      const at = f => Number((f.appProperties || {}).updatedAt) || 0;
      files.sort((a, b) => at(b) - at(a) || (b.modifiedTime > a.modifiedTime ? 1 : -1));
      for (const extra of files.slice(1)) c.remove(extra.id).catch(() => {});
      return files[0] ? { fileId: files[0].id, updatedAt: at(files[0]) } : null;
    }
    return {
      /** -> {fileId, updatedAt, data} or null when nothing has been saved yet. */
      async read(signal) {
        const f = await newest(signal); if (!f) return null;
        let data = {};
        try { data = JSON.parse(await c.read(f.fileId, signal)) || {}; } catch (e) { if (e instanceof DriveError) throw e; }
        return Object.assign(f, { data });
      },
      async write(data, updatedAt, fileId, signal) {
        const props = { bs: "settings", updatedAt: String(updatedAt) }, body = JSON.stringify(data);
        if (fileId) {
          try { const r = await c.update(fileId, props, body, signal); return { fileId: r.id, updatedAt }; }
          catch (e) { if (e.status !== 404) throw e; }
        }
        const r = await c.create(NAME, props, body, signal);
        return { fileId: r.id, updatedAt };
      }
    };
  }

  /** Copies to read: protocols and notes as Google Docs, tables as Google Sheets. One way, app to Drive.
   *  wanted: [{id, at, folder, name, type, as, body()}]. The mark on each copy says which version it shows. */
  function copies(opts) {
    const c = createClient(Object.assign({ home: "mine" }, opts));
    return {
      async sync(wanted, { signal, progress, max = 40 } = {}) {
        const have = {}, at = f => Number(f.appProperties.updatedAt) || 0;
        for (const f of await c.list("appProperties has { key='bs' and value='copy' }", signal)) {
          const id = f.appProperties.of, was = have[id];
          if (was) { const old = at(f) > at(was) ? was : f; have[id] = old === f ? was : f; await c.trash(old.id, null, signal).catch(() => {}); } else have[id] = f;
        }
        const want = new Set(wanted.map(w => w.id)), todo = wanted.filter(w => !have[w.id] || at(have[w.id]) < w.at).sort((x, y) => y.at - x.at).slice(0, max);
        let done = 0;
        await pool(todo, 3, async w => {
          const props = { bs: "copy", of: w.id, updatedAt: String(w.at) }, o = { folder: w.folder, name: fileName(w.name), type: w.type, as: w.as }, f = have[w.id], body = await w.body();
          try { if (f) await c.update(f.id, props, body, signal, o); else await c.create(o.name, props, body, signal, o); }
          catch (e) { if (e.status === 404 && f) await c.create(o.name, props, body, signal, o); else throw e; }
          if (progress) progress(++done, todo.length);
        });
        for (const id of Object.keys(have)) if (!want.has(id)) await c.trash(have[id].id, null, signal).catch(() => {});
        return todo.length;
      },
      client: c
    };
  }

  /** Projects with a photo (Gel / Blot, Photo Measure). The photo is its own file, so an edit does not send it again.
   *  opts: {app, folder, storage, token}
   *  host: { list() -> [{id, sig, edited, key, project, thumb, folder}], photo(key) -> Blob|null, put({project, thumb, folder}, key, blob|null) -> sig, del(id) } */
  function projects(opts, host) {
    const c = createClient(Object.assign({ home: "mine" }, opts)), KEY = "proj." + opts.app;
    const has = v => `appProperties has { key='bs' and value='${v}' }`, num = f => Number(f.appProperties.updatedAt) || 0;
    return {
      async sync({ signal, progress = () => {} } = {}) {
        const first = await host.list();
        const st = Object.assign({ cursor: null, files: {}, photos: {} }, opts.storage.get(KEY) || {}), save = () => opts.storage.set(KEY, st);
        // Everything gone at once is a phone that lost its storage, not someone tidying up: fetch it all again instead of deleting it in Drive.
        if (!first.length && Object.keys(st.files).length > 1) { st.cursor = null; st.files = {}; }
        const since = st.cursor ? ` and modifiedTime > '${new Date(Date.parse(st.cursor) - 5000).toISOString()}'` : "";
        const [docs, pics] = await Promise.all([c.list(has(opts.app) + since, signal, true), c.list(has(opts.app + "photo") + since, signal, true)]);
        let last = st.cursor; const best = {};
        for (const f of [...docs, ...pics]) if (!last || f.modifiedTime > last) last = f.modifiedTime;
        pics.forEach(f => { const k = f.appProperties.key; if (!f.trashed) st.photos[k] = f.id; else if (st.photos[k] === f.id) { delete st.photos[k]; Object.values(st.files).forEach(x => { if (x.key === k) x.sig = null; }); } });
        for (const f of docs) { const id = f.appProperties.id, was = best[id];
          if (f.trashed && f.appProperties.deleted !== "1") { if (st.files[id] && st.files[id].fid === f.id) delete st.files[id]; continue; } // binned in Drive by hand: put back below
           if (!was) best[id] = f; else { const old = num(f) > num(was) ? was : f; best[id] = old === f ? was : f; c.remove(old.id).catch(() => {}); } }
        let local = {}; first.forEach(p => { local[p.id] = p; });
        let down = 0, up = 0; const news = Object.values(best);
        for (const f of news) {
          const a = f.appProperties, id = a.id, known = st.files[id], mine = local[id], at = num(f);
          if (known && known.at >= at) { known.fid = f.id; continue; }
          if (mine && (!known || known.sig !== mine.sig) && mine.edited > at) { st.files[id] = { fid: f.id, at, sig: null, key: mine.key }; continue; } // ours is newer: it goes up below
          if (a.deleted === "1") { if (mine) { await host.del(id); delete local[id]; } delete st.files[id]; continue; }
          let d; try { d = JSON.parse(await c.read(f.id, signal)); } catch (e) { if (e instanceof DriveError && e.status !== 404) throw e; continue; }
          if (!d || !d.project) continue;
          const key = a.key || "", got = key ? await host.photo(key) : null;
          let blob = null; if (key && !got) { if (!st.photos[key]) continue; blob = await c.readBlob(st.photos[key], signal); }
          const sig = await host.put(d, key, blob); if (!sig) continue; st.files[id] = { fid: f.id, at, sig, key }; delete local[id]; down++; save(); progress("down", down, news.length);
        }
        const out = Object.values(local).filter(p => !(st.files[p.id] && st.files[p.id].sig === p.sig));
        for (const p of out) {
          const k = st.files[p.id], at = Math.max(p.edited || 0, k ? k.at + 1 : 0), name = p.project.name;
          if (p.key && !st.photos[p.key]) {
            const b = await host.photo(p.key);
            if (b) { const t = b.type || "image/jpeg"; st.photos[p.key] = (await c.create(fileName(name, "." + (t.split("/")[1] || "jpg").replace("jpeg", "jpg").replace(/\W.*/, "")), { bs: opts.app + "photo", key: p.key }, b, signal, { folder: opts.folder, type: t })).id; save(); }
          }
          const props = { bs: opts.app, id: p.id, key: p.key || "", updatedAt: String(at), deleted: "0" }, body = JSON.stringify({ app: "benchside-" + opts.app, v: 1, project: p.project, folder: p.folder || null, thumb: p.thumb || null }), o = { folder: opts.folder + "/App data", name: fileName(name, ".json") };
          let fid = k && k.fid, res;
          try { res = fid ? await c.update(fid, props, body, signal, o) : await c.create(o.name, props, body, signal, o); }
          catch (e) { if (e.status === 404 && fid) res = await c.create(o.name, props, body, signal, o); else throw e; }
          if (res.trashed) res = await c.create(o.name, props, body, signal, o);
          st.files[p.id] = { fid: res.id, at, sig: p.sig, key: p.key || "" }; up++; save(); progress("up", up, out.length);
        }
        const now = {}; (await host.list()).forEach(p => { now[p.id] = p; });
        for (const id of Object.keys(st.files)) if (!now[id]) { // deleted for good on this device
          const k = st.files[id];
          await c.trash(k.fid, { bs: opts.app, id, key: k.key || "", updatedAt: String(Math.max(Date.now(), k.at + 1)), deleted: "1" }, signal).catch(e => { if (e.status !== 404) throw e; });
          if (k.key && st.photos[k.key] && !Object.values(now).some(p => p.key === k.key)) { await c.trash(st.photos[k.key], null, signal).catch(() => {}); delete st.photos[k.key]; }
          delete st.files[id]; save();
        }
        st.cursor = last; save();
        return { down, up };
      },
      client: c
    };
  }

  /** The visible folder: {id, isNew}. Made if it is not there; a different id from last time means the old one was binned. */
  async function home(opts, signal) {
    const c = createClient(Object.assign({ home: "mine" }, opts)), was = await c.list("appProperties has { key='bs' and value='folder' } and appProperties has { key='path' and value='BenchSide' }", signal);
    return { id: await c.folder("BenchSide", signal), isNew: !was.length };
  }

  root.BenchDrive = { home, driveBackend, backups, settings, copies, projects, createClient, fileName, DriveError };
})(typeof window !== "undefined" ? window : globalThis);

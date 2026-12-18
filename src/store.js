// Persistence. Three back ends, chosen automatically:
//  - Supabase: when .env.local has VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.
//    A sign-in page, separate planners (workspaces) with their own members, and live updates.
//  - Claude artifact: inside an artifact that declares the `db` capability.
//  - Anywhere else: this browser's localStorage.
import { $, esc, LS } from './util.js';
import { C, S, hooks, norm } from './state.js';
import { toast } from './ui.js';
import { sb, watchAuth } from './auth.js';
import { WS } from './workspaces.js';

const COLLS = ['items', 'people', 'boards', 'filters', 'charts'];
const LOCAL_KEY = 'fl-data';

export function banner(t) { const b = $('#banner'); b.textContent = t; b.hidden = !t; }

function saveLocal() {
  if (S.mode !== 'local') return;
  const o = {};
  for (const k of COLLS) o[k] = [...C[k].values()];
  LS.set(LOCAL_KEY, o);
}
function loadLocal() {
  const d = LS.get(LOCAL_KEY, {});
  for (const k of COLLS) for (const o of d[k] || []) if (o && o.id) C[k].set(o.id, k === 'items' ? norm(o) : o);
}
const setDoc = (coll, id, data) => { const o = { ...data, id }; C[coll].set(id, coll === 'items' ? norm(o) : o); };

// One write in flight per document; the newest pending value wins.
export function persist(path, d) {
  if (S.mode === 'local') { saveLocal(); return; }
  if (S.mode !== 'db' && S.mode !== 'sb') return;
  S.latest[path] = d;
  if (S.busy[path]) { S.next[path] = d; return; }
  runWrite(path, d);
}
async function runWrite(path, d) {
  S.busy[path] = 1;
  try {
    if (S.mode === 'sb') {
      const i = path.indexOf('/'), coll = path.slice(0, i), id = path.slice(i + 1);
      const { error } = d === null
        ? await sb.from('records').delete().eq('workspace_id', WS.id).eq('coll', coll).eq('id', id)
        : await sb.from('records').upsert({ workspace_id: WS.id, coll, id, data: d });
      if (error) sbErr(error);
    } else {
      const r = S.db.doc(path);
      if (d === null) await r.delete(); else await r.set(d);
    }
  } catch (e) { S.mode === 'sb' ? sbErr(e) : dbErr(e); }
  S.busy[path] = 0;
  if (path in S.next) { const n = S.next[path]; delete S.next[path]; runWrite(path, n); }
  else delete S.latest[path];
}
function dbErr(e) {
  const c = e && e.code;
  if (c === 'invalid_argument' || c === 'not_granted') { S.ro = true; banner('You can view this tracker but not edit it. Ask the owner for edit access.'); }
  else if (c === 'quota_exceeded') toast('Storage is full: delete some items to add more.');
  else if (c === 'revoked') banner('The connection to saved data was lost. Reload to reconnect.');
  else toast('Couldn’t save that change. Check your connection.');
}
function sbErr(e) {
  if (e && (e.code === '42501' || e.status === 401 || e.status === 403)) { S.ro = true; banner('Your changes aren’t being saved: you can only view this planner. Ask one of its owners for edit access.'); }
  else toast('Couldn’t save that change. Check your connection.');
}
hooks.persist = persist;

export function canEdit() {
  if (!S.ready) { toast('Still loading your items…'); return false; }
  if (S.ro) { toast('This planner is view-only for you.'); return false; }
  return true;
}

function markReady() { if (!S.ready && S.loaded.items) { S.ready = true; clearTimeout(S.timer); if (!S.ro) banner(''); } }

/* ---------- Supabase ---------- */
async function sbLoad() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('records').select('coll,id,data').eq('workspace_id', WS.id).order('coll').order('id').range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  for (const k of COLLS) C[k].clear();
  for (const r of rows) if (C[r.coll]) setDoc(r.coll, r.id, r.data || {});
  // Re-apply this browser's own writes that haven't been confirmed yet.
  for (const p in S.latest) { const i = p.indexOf('/'), c = p.slice(0, i), id = p.slice(i + 1); if (!C[c]) continue; if (S.latest[p] === null) C[c].delete(id); else setDoc(c, id, S.latest[p]); }
}
function sbSubscribe() {
  const onChange = p => {
    const row = p.eventType === 'DELETE' ? p.old : p.new;
    if (!row || row.workspace_id !== WS.id || !C[row.coll]) return; // another planner
    if ((row.coll + '/' + row.id) in S.latest) return; // a newer local change is on its way
    if (p.eventType === 'DELETE') C[row.coll].delete(row.id); else setDoc(row.coll, row.id, row.data || {});
    hooks.sched();
  };
  // Supabase can't filter deletes by planner, so they arrive separately and are checked above.
  S.chan = sb.channel('records-' + WS.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'records', filter: 'workspace_id=eq.' + WS.id }, onChange)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'records', filter: 'workspace_id=eq.' + WS.id }, onChange)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'records' }, onChange)
    .subscribe(onLiveStatus);
}
// The live connection drops when the computer sleeps or the network changes, and Supabase reconnects
// by itself. Only say so if it stays down for a while, and catch up on missed changes once it's back.
const idleBanner = () => banner(S.ro ? 'You can view this planner but not change it. Ask one of its owners if you need to edit.' : '');
let liveLost = false, liveTimer = 0;
function onLiveStatus(status, err) {
  if (status === 'SUBSCRIBED') {
    clearTimeout(liveTimer);
    if (!liveLost) return;
    liveLost = false;
    idleBanner();
    sbLoad().then(() => hooks.sched()).catch(() => {});
  } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
    if (status !== 'CLOSED') console.warn('Live updates interrupted:', status, (err && err.message) || '');
    if (status === 'CLOSED' && !S.chan) return; // closed on purpose (sign-out)
    liveLost = true;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { if (liveLost) banner('Reconnecting live updates… Your changes are still being saved.'); }, 8000);
  }
}
// After the first sign-in, offer to move anything saved in this browser up to Supabase.
function offerLocalUpload() {
  const d = LS.get(LOCAL_KEY, {});
  const n = (d.items || []).length;
  if (S.ro || C.items.size || !n || LS.get('fl-uploaded', false)) return;
  const b = $('#banner');
  b.innerHTML = `${esc(`This browser has ${n} item${n === 1 ? '' : 's'} saved from before you connected Supabase.`)} <button class="btn sm" id="upLocal">Upload them to this planner</button> <button class="btn sm ghost" id="upSkip">Not now</button>`;
  b.hidden = false;
  $('#upSkip').onclick = () => { LS.set('fl-uploaded', true); banner(''); };
  $('#upLocal').onclick = async () => {
    $('#upLocal').disabled = true;
    const rows = [];
    for (const k of COLLS) for (const o of d[k] || []) if (o && o.id) { const { id, ...data } = o; rows.push({ workspace_id: WS.id, coll: k, id: String(id), data }); }
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await sb.from('records').upsert(rows.slice(i, i + 500));
      if (error) { banner('Upload failed: ' + error.message); return; }
    }
    LS.set('fl-uploaded', true);
    await sbLoad();
    banner('');
    toast(`Uploaded ${n} item${n === 1 ? '' : 's'}`);
    hooks.sched();
  };
}
function startSupabase() {
  S.mode = 'sb';
  clearTimeout(S.timer);
  watchAuth(async () => {
    S.ro = WS.role === 'viewer';
    try {
      sbSubscribe();
      await sbLoad();
      S.ready = true;
      idleBanner();
      hooks.sched();
      offerLocalUpload();
    } catch (e) {
      banner('Couldn’t load your items: ' + (e.message || 'check your connection') + '. Reload to try again.');
    }
  }, () => {
    if (S.chan) { const ch = S.chan; S.chan = null; sb.removeChannel(ch); }
    for (const k of COLLS) C[k].clear();
    S.ready = false;
    S.latest = {}; S.next = {}; S.busy = {};
    hooks.sched();
  });
}

/* ---------- start-up ---------- */
export async function initStore() {
  S.timer = setTimeout(() => { if (!S.ready) banner('Your saved items can’t be reached yet. Still trying…'); }, 10000);
  if (!window.claude && sb) { startSupabase(); return; }
  let db = null;
  try { if (window.claude && window.claude.use) db = await window.claude.use('db'); } catch (e) { db = null; }
  if (!db) {
    clearTimeout(S.timer);
    S.mode = 'local';
    loadLocal();
    S.ready = true;
    if (window.claude) banner('Saving in this browser only.');
    hooks.sched();
    return;
  }
  S.db = db;
  S.mode = 'db';
  for (const coll of COLLS) {
    db.collection(coll).onSnapshot(snap => {
      const m = C[coll];
      m.clear();
      for (const d of snap.docs) setDoc(coll, d.id, d.data());
      for (const p in S.latest) {
        const [c, id] = p.split('/');
        if (c !== coll) continue;
        const v = S.latest[p];
        if (v === null) m.delete(id); else setDoc(coll, id, v);
      }
      if (!snap.metadata.fromCache) S.loaded[coll] = true;
      markReady();
      hooks.sched();
    }, () => {
      S.loaded[coll] = true;
      markReady();
      if (coll === 'items') banner('Your saved items couldn’t be loaded. Reload to try again.');
    });
  }
}
// In-memory data, UI state and the item model.
import { uid, clone, LS, ds, T0, TYPES, STS, PRI } from './util.js';

// One Map per stored collection. Items are normalised on the way in.
export const C = { items: new Map(), people: new Map(), boards: new Map(), filters: new Map() };
export const I = C.items;

// Derived values that change on every render.
export const M = { today: ds(T0()), gf: () => true, kids: new Map(), undo: null, drawerDirty: false };

// Storage status (see store.js).
export const S = { mode: 'loading', db: null, ready: false, ro: false, latest: {}, busy: {}, next: {}, loaded: {}, own: false, timer: 0 };

// Late-bound callbacks so modules don't import each other in circles.
export const hooks = { sched() {}, persist() {}, toast() {} };

export const ui = {
  q: LS.get('fl-q', ''),
  hide: LS.get('fl-hide', false),
  col: new Set(LS.get('fl-col', [])), // collapsed tree rows, shared by every pane
  open: null, // item shown in the details drawer
  me: LS.get('fl-me', ''),
  panes: [],
  active: 0,
  ce: null, // column being edited
  be: null, // board being edited
  qa: null, // quick-add context
  lastFocus: null,
};

const DATE = /^\d{4}-\d\d-\d\d$/;
const arr = v => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
export function norm(o) {
  return {
    id: o.id,
    key: String(o.key || ''),
    title: String(o.title || 'Untitled'),
    type: TYPES.includes(o.type) ? o.type : 'task',
    parent: o.parent || null,
    status: STS.includes(o.status) ? o.status : 'todo',
    priority: PRI.includes(o.priority) ? o.priority : 'med',
    start: DATE.test(o.start) ? o.start : '',
    due: DATE.test(o.due) ? o.due : '',
    progress: Math.max(0, Math.min(100, Math.round(+o.progress || 0))),
    auto: !!o.auto,
    who: arr(o.who),
    tags: arr(o.tags),
    blockedBy: arr(o.blockedBy),
    notes: String(o.notes || ''),
    comments: Array.isArray(o.comments) ? o.comments.filter(c => c && typeof c === 'object') : [],
    order: +o.order || 0,
    created: +o.created || 0,
    updated: +o.updated || 0,
    doneAt: o.doneAt || '',
  };
}

export function index() {
  const m = new Map();
  for (const it of I.values()) {
    const p = it.parent && I.has(it.parent) && it.parent !== it.id ? it.parent : null;
    if (!m.has(p)) m.set(p, []);
    m.get(p).push(it);
  }
  for (const a of m.values()) a.sort((x, y) => x.order - y.order || x.created - y.created);
  M.kids = m;
}
export const kids = id => M.kids.get(id) || [];
export function desc(id, acc = [], n = 0) { if (n > 12) return acc; for (const k of kids(id)) { acc.push(k); desc(k.id, acc, n + 1); } return acc; }
export function ancestors(it) { const a = []; let p = I.get(it.parent), n = 0; while (p && n++ < 12) { a.push(p); p = I.get(p.parent); } return a; }
export const crumb = it => ancestors(it).reverse().map(a => a.title).join(' › ');
export function prog(it, n = 0) {
  const k = kids(it.id);
  if (it.auto && k.length && n < 12) return Math.round(k.reduce((a, c) => a + prog(c, n + 1), 0) / k.length);
  return it.status === 'done' ? 100 : it.progress;
}
export const isOver = it => !!it.due && it.due < M.today && it.status !== 'done';
export const isBlocked = it => it.blockedBy.some(id => { const b = I.get(id); return b && b.status !== 'done'; });
export const hasTag = (it, t) => it.tags.some(x => x.toLowerCase() === String(t).toLowerCase());
export function nextKey() { let m = 0; for (const it of I.values()) { const n = parseInt(it.key.replace(/\D/g, '')) || 0; if (n > m) m = n; } return m + 1; }
export function setStatus(o, s) { o.status = s; if (s === 'done') { o.progress = 100; o.doneAt = M.today; } else o.doneAt = ''; }

export function peopleNames() {
  const m = new Map();
  for (const p of C.people.values()) if (p.name) m.set(String(p.name).toLowerCase(), String(p.name));
  for (const it of I.values()) for (const w of it.who) if (!m.has(w.toLowerCase())) m.set(w.toLowerCase(), w);
  return [...m.values()].sort((a, b) => a.localeCompare(b));
}
// Tags from an item and everything above it, nearest first, without duplicates.
export function lineageTags(id) {
  const out = [];
  let p = I.get(id), n = 0;
  while (p && n++ < 12) { for (const t of p.tags) if (!out.some(x => x.toLowerCase() === t.toLowerCase())) out.push(t); p = I.get(p.parent); }
  return out;
}
export function mergeTags(list, add) { for (const t of add) if (!list.some(x => x.toLowerCase() === t.toLowerCase())) list.push(t); return list; }
export function allTags(list = [...I.values()]) { const m = new Map(); for (const it of list) for (const t of it.tags) m.set(t, (m.get(t) || 0) + 1); return m; }

// Every write goes through put/del: update memory now, persist, re-render.
export function put(coll, o) {
  o = clone(o);
  if (coll === 'items') { o.updated = Date.now(); o = norm(o); }
  C[coll].set(o.id, o);
  const { id, ...d } = o;
  hooks.persist(coll + '/' + id, d);
  S.own = true;
  hooks.sched();
}
export function del(coll, id) { C[coll].delete(id); hooks.persist(coll + '/' + id, null); S.own = true; hooks.sched(); }
export const save = o => put('items', o);

export function ensurePerson(n) {
  n = String(n || '').trim();
  if (!n || [...C.people.values()].some(p => String(p.name).toLowerCase() === n.toLowerCase())) return;
  put('people', { id: uid(), name: n });
}
export function newItem(f) {
  const it = norm({ ...f, id: uid(), key: 'FL-' + nextKey(), created: Date.now(), order: Date.now() });
  put('items', it);
  it.who.forEach(ensurePerson);
  // Tell people when the filter bar hides what they just made (after the caller's own message).
  if (!M.gf(it)) setTimeout(() => hooks.toast(`Added ${it.key}, but the filter bar is hiding it. Clear the filter to see it.`), 0);
  return it;
}

// One level of undo for moves, edits from views and deletes.
export function snap(ids) { M.undo = ids.map(id => (I.has(id) ? clone(I.get(id)) : { id, _gone: true })); }
export function undo() {
  if (!M.undo) return;
  for (const o of M.undo) { if (o._gone) del('items', o.id); else put('items', o); }
  M.undo = null;
  hooks.toast('Undone');
}
export const saveCol = () => LS.set('fl-col', [...ui.col]);
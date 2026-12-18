// Everything the user does: clicks, keyboard, drag and drop, dialogs.
import { $, esc, uid, clone, pad, pd, addD, diffD, fd, LS, TYPES, TN, CHILD, STS, SN, PRI, VIEWS, MAX_PANES } from './util.js';
import { C, I, M, S, ui, kids, desc, prog, crumb, hasTag, setStatus, peopleNames, allTags, ensurePerson, put, del, save, newItem, snap, undo, norm, nextKey, saveCol, lineageTags, mergeTags } from './state.js';
import { tokenize, compile, parseQuick, vis, filtering, setFilter, qtag, qwho } from './query.js';
import { describeRepeat } from './repeat.js';
import { av, prc, rowLi, modal, closeModal, toast, tip, hideTip, copy, download } from './ui.js';
import { canEdit } from './store.js';
import { openItem, closeDrawer, curItem, renderDrawer, parentOpts } from './drawer.js';
import { activePane, paneOf, setActive, setView, splitPane, closePane, savePanes, renderPane, renderPanes, renderLayout, routeHash, flushDirty, gToday } from './panes.js';
import { boards, getBoard } from './views/board.js';
import { itemsOnDay } from './views/calendar.js';
import { plannerSettingsHtml } from './workspaces.js';

/* ---------- filter bar ---------- */
function setQ(v) {
  ui.q = v;
  $('#q').value = v;
  LS.set('fl-q', v);
  setFilter();
  renderPanes(true);
  if ($('#ceQ')) ceCount();
}
function addQ(tok) {
  const cur = ui.q.trim(), norm_ = s => s.replace(/"/g, '').toLowerCase();
  if (tokenize(cur).some(t => (t.k === 'tag' || t.k === 'who') && !t.neg && norm_((t.k === 'tag' ? '#' : '@') + t.v) === norm_(tok))) return;
  setQ((cur + ' ' + tok).trim());
  toast('Filter: ' + ui.q);
}

/* ---------- quick add ---------- */
function quick(pre = {}) {
  if (!canEdit()) return;
  const pt = pre.parent && I.get(pre.parent);
  const type = pre.type || (pt ? CHILD[pt.type][0] : 'task');
  ui.qa = { due: pre.due || '' };
  modal(`<h2 id="qaH">New ${TN[type].toLowerCase()}</h2>
  <input id="qaIn" class="big" placeholder='Title  #tag  #"two words"  @person  due:24/12  !high' autocomplete="off" aria-label="Title and details">
  <div id="qaPrev" class="chips"></div>
  <label class="inl sm" id="qaInhL" hidden><input type="checkbox" id="qaInh" ${LS.get('fl-inh', true) ? 'checked' : ''}> <span id="qaInhT"></span></label>
  <div class="dgrid"><label>Type<select id="qaT">${TYPES.map(t => `<option value="${t}" ${t === type ? 'selected' : ''}>${TN[t]}</option>`).join('')}</select></label><label>Parent<select id="qaP">${parentOpts(type, pre.parent || '')}</select></label></div>
  <p class="mu sm">Dates: 24/12/2026, 24/12, today, tomorrow, +3d, +2w, eow. Priority: !urgent !high !low.</p>
  <div class="mfoot"><span class="sp"></span><button class="btn ghost" data-act="closeModal">Cancel</button><button class="btn ghost" data-act="qaOpen">Add and open</button><button class="btn pri" data-act="qaAdd">Add</button></div>`);
  qaInhUpdate();
}
function qaInhUpdate() {
  const par = $('#qaP') && $('#qaP').value, tags = par ? lineageTags(par) : [];
  $('#qaInhL').hidden = !tags.length;
  $('#qaInhT').textContent = 'Add the parent’s tags: ' + tags.map(t => '#' + t).join('  ');
}
function qaPreview() {
  const p = parseQuick($('#qaIn').value), due = p.due || ui.qa.due;
  $('#qaPrev').innerHTML = [...p.tags.map(t => `<span class="chipx">#${esc(t)}</span>`), ...p.who.map(w => `<span class="chipx">${av(w)}${esc(w)}</span>`), p.start ? `<span class="due">Start ${fd(p.start)}</span>` : '', due ? `<span class="due">Due ${fd(due)}</span>` : '', p.repeat ? `<span class="due">↻ ${esc(describeRepeat(p.repeat))}</span>` : '', prc(p.priority)].join('');
}
function qaSubmit(open) {
  const p = parseQuick($('#qaIn').value);
  if (!p.title) { $('#qaIn').focus(); return; }
  const type = $('#qaT').value, parent = $('#qaP').value || null;
  if (!p.due && ui.qa.due) p.due = ui.qa.due;
  if (p.start && p.due && p.due < p.start) p.due = p.start;
  if (parent && $('#qaInh').checked) mergeTags(p.tags, lineageTags(parent));
  const it = newItem({ ...p, type, parent });
  closeModal();
  if (parent && ui.col.has(parent)) { ui.col.delete(parent); saveCol(); }
  if (open) openItem(it.id); else toast(`Added ${TN[type].toLowerCase()} ${it.key}`);
}

/* ---------- boards and columns ---------- */
const saveBoard = b => put('boards', b);
function colEditor(boardId, colId) {
  if (!canEdit()) return;
  const b = getBoard(boardId);
  const c = colId ? b.cols.find(x => x.id === colId) : { id: uid(), name: '', q: '', drop: {}, limit: 0 };
  if (!c) return;
  const d = c.drop || {};
  ui.ce = { id: c.id, board: b.id };
  modal(`<h2>${colId ? 'Edit column' : 'New column'}</h2>
  <label class="fld">Name<input id="ceN" value="${esc(c.name)}" placeholder="e.g. Vicky to review"></label>
  <label class="fld">Show cards matching<input id="ceQ" value="${esc(c.q)}" placeholder='#EPACC #"Vicky needs to look at this" due<24/12/2026' autocomplete="off" spellcheck="false"></label>
  <p class="mu sm" id="ceCount"></p>
  <div class="ins"><span class="mu">Add:</span>
    <select id="ceT" aria-label="Tag"><option value="">Tag…</option>${[...allTags().keys()].sort().map(t => `<option value="${esc(t)}">#${esc(t)}</option>`).join('')}</select>
    <select id="ceP" aria-label="Person"><option value="">Person…</option>${peopleNames().map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select>
    <select id="ceS" aria-label="Status"><option value="">Status…</option>${STS.map(s => `<option value="${s}">${SN[s]}</option>`).join('')}<option value="is:overdue">Overdue</option><option value="is:open">Open</option></select>
    <label class="inl mu">Due before <input type="date" id="ceD"></label></div>
  <fieldset><legend>When a card is dropped here</legend><div class="row3">
    <label class="fld">Set status<select id="ceDs"><option value="">Leave as is</option>${STS.map(s => `<option value="${s}" ${d.status === s ? 'selected' : ''}>${SN[s]}</option>`).join('')}</select></label>
    <label class="fld">Add tag<input id="ceDt" list="tlist" value="${esc(d.tag || '')}" placeholder="EPACC"></label>
    <label class="fld">Assign to<input id="ceDw" list="plist" value="${esc(d.who || '')}" placeholder="Vicky"></label></div>
    <p class="mu sm">Dropped cards also get any tags and people this column’s filter asks for. A tag added here comes off when the card moves to another column on this board.</p></fieldset>
  <label class="fld">Card limit (0 for none)<input type="number" min="0" id="ceL" value="${+c.limit || 0}"></label>
  <div class="mfoot">${colId ? '<button class="btn ghost" data-act="colMove" data-dir="-1">Move left</button><button class="btn ghost" data-act="colMove" data-dir="1">Move right</button><button class="btn danger" data-act="colDel">Delete</button>' : ''}<span class="sp"></span><button class="btn ghost" data-act="closeModal">Cancel</button><button class="btn pri" data-act="colSave">Save</button></div>`, 'ce');
  ceCount();
}
function ceCount() { const q = $('#ceQ'); if (!q) return; const n = vis().filter(compile(q.value)).length; $('#ceCount').textContent = `${n} card${n === 1 ? '' : 's'} match now${filtering() ? ' (within the current filter)' : ''}.`; }
function ceIns(tok) { const q = $('#ceQ'); q.value = (q.value.trim() + ' ' + tok).trim(); ceCount(); }

// Make a card fit the column it was dropped in.
function applyDrop(it, tc, fc) {
  const d = tc.drop || {}, fd_ = (fc && fc.drop) || {};
  if (fd_.tag && (!d.tag || fd_.tag.toLowerCase() !== d.tag.toLowerCase())) it.tags = it.tags.filter(t => t.toLowerCase() !== fd_.tag.toLowerCase());
  if (d.status) setStatus(it, d.status);
  if (d.tag && !hasTag(it, d.tag)) it.tags.push(d.tag);
  if (d.who && !it.who.includes(d.who)) { it.who.push(d.who); ensurePerson(d.who); }
  for (const t of tokenize(tc.q || '')) {
    if (t.neg || !t.v || String(t.v).includes('|')) continue;
    if (t.k === 'tag' && !hasTag(it, t.v)) it.tags.push(t.v);
    if (t.k === 'who' && t.v !== 'none' && !it.who.some(w => w.toLowerCase() === t.v.toLowerCase())) { it.who.push(t.v); ensurePerson(t.v); }
    if ((t.k === 'status' || t.k === 's') && STS.includes(t.v) && !d.status) setStatus(it, t.v);
  }
}
function boardDrop(id, fromCol, fromBoard, toCol, toBoard) {
  const tb = getBoard(toBoard), tc = tb.cols.find(c => c.id === toCol);
  if (!tc || !I.has(id) || (fromCol === toCol && fromBoard === toBoard)) return;
  const fc = fromBoard === toBoard ? tb.cols.find(c => c.id === fromCol) : null;
  snap([id]);
  const it = clone(I.get(id));
  applyDrop(it, tc, fc);
  save(it);
  toast(compile(tc.q)(norm(it)) ? `Moved to ${tc.name}` : `Updated, but it still doesn’t match the filter for ${tc.name} (check its dates)`, true);
}
function calDrop(id, day) {
  const it0 = I.get(id);
  if (!it0) return;
  snap([id]);
  const it = clone(it0);
  if (it.start && it.due) { const dur = diffD(it.start, it.due); it.due = day; it.start = addD(day, -dur); }
  else if (it.due || !it.start) it.due = day;
  else it.start = day;
  save(it);
  toast(`${it.title}: ${it.start ? fd(it.start) + ' – ' : 'due '}${fd(it.due || it.start)}`, true);
}

/* ---------- drag and drop: cards and calendar chips ---------- */
let drag = null, gd = null, sp = null, justDragged = 0;
function startDrag() {
  const r = drag.el.getBoundingClientRect(), g = drag.el.cloneNode(true);
  g.classList.add('dghost'); g.removeAttribute('data-card'); g.style.width = r.width + 'px';
  drag.ox = drag.x - r.left; drag.oy = drag.y - r.top;
  document.body.appendChild(g);
  drag.g = g; drag.on = true;
  drag.el.classList.add('dragging');
  document.body.classList.add('dragmode');
  moveGhost(drag.x, drag.y);
}
function moveGhost(x, y) {
  drag.g.style.transform = `translate(${x - drag.ox}px,${y - drag.oy}px) rotate(1.5deg)`;
  const el = document.elementFromPoint(x, y), t = el && el.closest('[data-drop]');
  if (t !== drag.over) { drag.over && drag.over.classList.remove('hov'); t && t.classList.add('hov'); drag.over = t; }
  const kb = el && el.closest('.kb');
  if (kb) { const r = kb.getBoundingClientRect(); if (x > r.right - 70) kb.scrollLeft += 14; else if (x < r.left + 70) kb.scrollLeft -= 14; }
}
function endDrag(commit) {
  if (!drag) return;
  clearTimeout(drag.timer);
  const d = drag;
  drag = null;
  if (!d.on) return;
  justDragged = Date.now();
  d.g.remove();
  d.el.classList.remove('dragging');
  document.body.classList.remove('dragmode');
  d.over && d.over.classList.remove('hov');
  if (!commit || !d.over) return;
  const k = d.over.dataset.kind, v = d.over.dataset.drop;
  if (k === 'col') boardDrop(d.id, d.from, d.fb, v, d.over.dataset.board);
  else if (k === 'day') calDrop(d.id, v);
}

/* ---------- drag: Gantt bars ---------- */
function ganttDown(e, el) {
  const it = I.get(el.dataset.gbar), p = paneOf(el);
  if (!it || !p.G) return;
  e.preventDefault();
  const h = e.target.closest('[data-h]');
  gd = { el, it, G: p.G, mode: h ? h.dataset.h : 'move', x: e.clientX, s: it.start || it.due, d: it.due && it.start && it.due >= it.start ? it.due : it.start || it.due, ms: !!el.dataset.ms, moved: false };
  try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
}
function ganttMove(e) {
  const dx = e.clientX - gd.x, G = gd.G;
  if (Math.abs(dx) > 3) gd.moved = true;
  if (!gd.moved) return;
  const dd = Math.round(dx / G.px);
  let s = gd.s, d = gd.d;
  if (gd.mode === 'move' || gd.ms) { s = addD(gd.s, dd); d = addD(gd.d, dd); }
  else if (gd.mode === 'l') { s = addD(gd.s, dd); if (s > d) s = d; }
  else { d = addD(gd.d, dd); if (d < s) d = s; }
  gd.ns = s; gd.nd = d;
  if (gd.ms) gd.el.style.left = diffD(G.r0, d) * G.px + G.px / 2 + 'px';
  else { gd.el.style.left = diffD(G.r0, s) * G.px + 'px'; gd.el.style.width = (diffD(s, d) + 1) * G.px + 'px'; }
  tip(gd.ms ? 'Due ' + fd(d) : `${fd(s)} – ${fd(d)} · ${diffD(s, d) + 1} days`, e.clientX, e.clientY);
}
function ganttUp() {
  const g = gd;
  gd = null;
  hideTip();
  justDragged = Date.now();
  if (!g.moved) { openItem(g.it.id); return; }
  if (!g.ns || !canEdit()) { renderPanes(true); return; }
  snap([g.it.id]);
  const it = clone(g.it);
  if (g.ms) it.due = g.nd;
  else { it.start = g.ns; if (it.due || g.nd !== g.ns) it.due = g.nd; }
  save(it);
  toast(`${it.title}: ${it.start ? fd(it.start) + ' – ' : 'due '}${fd(it.due || it.start)}`, true);
}

/* ---------- drag: pane dividers ---------- */
function splitDown(e, el) {
  const i = +el.dataset.split, a = ui.panes[i], b = ui.panes[i + 1];
  const ea = $(`[data-pane="${a.id}"]`), eb = $(`[data-pane="${b.id}"]`);
  sp = { a, b, ea, eb, x: e.clientX, wa: ea.offsetWidth, wb: eb.offsetWidth, sum: a.w + b.w };
  e.preventDefault();
  try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  document.body.classList.add('resizing');
}
function splitMove(e) {
  const tot = sp.wa + sp.wb, na = Math.max(280, Math.min(tot - 280, sp.wa + e.clientX - sp.x));
  sp.a.w = (sp.sum * na) / tot; sp.b.w = sp.sum - sp.a.w;
  sp.ea.style.setProperty('--w', sp.a.w); sp.eb.style.setProperty('--w', sp.b.w);
}
function nudgeSplit(el, dir) {
  const i = +el.dataset.split, a = ui.panes[i], b = ui.panes[i + 1], step = (a.w + b.w) * 0.05;
  if (a.w + dir * step < 0.25 || b.w - dir * step < 0.25) return;
  a.w += dir * step; b.w -= dir * step;
  $(`[data-pane="${a.id}"]`).style.setProperty('--w', a.w);
  $(`[data-pane="${b.id}"]`).style.setProperty('--w', b.w);
  savePanes();
}

/* ---------- bulk edits, delete, duplicate, export ---------- */
function bulk(p, fn, msg) {
  if (!canEdit()) return;
  const ids = [...p.sel].filter(id => I.has(id));
  snap(ids);
  for (const id of ids) { const o = clone(I.get(id)); fn(o); save(o); }
  toast(msg || `Updated ${ids.length} item${ids.length === 1 ? '' : 's'}`, true);
}
function arm(el, fn) {
  if (el.classList.contains('armed')) { fn(); return; }
  const t = el.textContent;
  el.classList.add('armed');
  el.textContent = 'Click again to confirm';
  setTimeout(() => { if (el.isConnected) { el.classList.remove('armed'); el.textContent = t; } }, 3500);
}
function delIds(ids) { snap(ids); ids.forEach(id => del('items', id)); toast(`Deleted ${ids.length} item${ids.length === 1 ? '' : 's'}`, true); }
function toCSV(list) {
  const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [['ID', 'Title', 'Type', 'Parent', 'Status', 'Priority', 'People', 'Tags', 'Start', 'Due', 'Progress'].join(','), ...list.map(it => [it.key, it.title, TN[it.type], crumb(it), SN[it.status], it.priority, it.who.join('; '), it.tags.join('; '), it.start, it.due, prog(it)].map(q).join(','))].join('\n');
}
function dupTree(id) {
  const all = [I.get(id), ...desc(id)], map = new Map(all.map(x => [x.id, uid()]));
  let k = nextKey();
  const ts = Date.now();
  all.forEach((x, i) => {
    const o = clone(x);
    o.id = map.get(x.id); o.key = 'FL-' + k++;
    o.parent = x.id === id ? x.parent : map.get(x.parent);
    if (x.id === id) { o.title += ' (copy)'; o.order = ts; }
    o.created = ts + i; o.comments = []; o.repeatedTo = '';
    o.blockedBy = o.blockedBy.map(b => map.get(b) || b);
    put('items', o);
  });
  openItem(map.get(id));
  toast(`Duplicated ${all.length} item${all.length === 1 ? '' : 's'}`);
}
function importData(d) {
  if (!canEdit()) return;
  let n = 0;
  for (const k of ['items', 'people', 'boards', 'filters']) for (const o of Array.isArray(d[k]) ? d[k] : []) {
    if (o && typeof o === 'object' && o.id && /^[\w.~:@+-]{1,120}$/.test(String(o.id))) { put(k, o); if (k === 'items') n++; }
  }
  closeModal();
  toast(`Imported ${n} items`);
}

const HELP = `<h2>Filter syntax</h2><p class="mu">Works in the filter bar (every pane) and in board columns. Terms combine with AND.</p><div class="help">
<code>#EPACC</code><span>has the tag</span><code>#"Vicky needs to look at this"</code><span>a tag with spaces</span><code>#EPACC|#Admin</code><span>either tag</span><code>-#Admin</code><span>exclude (works with any term)</span>
<code>@Vicky</code><span>assigned to Vicky; <code>@none</code> for unassigned</span><code>due&lt;24/12/2026</code><span>also <code>&lt;=</code> <code>&gt;</code> <code>&gt;=</code> <code>due:today</code> <code>due:none</code></span>
<code>start&gt;=+7d</code><span>dates: 24/12/2026, 24/12, 2026-12-24, today, tomorrow, +3d, -1w, +1m, eow, eom</span>
<code>status:doing</code><span>todo, doing, review, done</span><code>is:overdue</code><span>also is:open, is:done, is:blocked, is:unscheduled, is:unassigned, is:repeating</span>
<code>type:task</code><span>project, subproject, task, subtask</span><code>p:high</code><span>urgent, high, med, low</span><code>progress&lt;50</code><span>progress threshold</span>
<code>in:"Cameroon"</code><span>inside a parent whose title contains this</span><code>visa</code><span>plain words search titles and notes</span></div>
<p class="mu sm">Keys: N new item · / filter · 1–6 view in the active pane · \\ split · Esc close · Ctrl/⌘ K new item.</p><div class="mfoot"><span class="sp"></span><button class="btn pri" data-act="closeModal">Done</button></div>`;

function settings() {
  const people = [...C.people.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  modal(`<h2>Settings and data</h2>
  ${plannerSettingsHtml()}
  <label class="fld">Your name, shown on comments<input id="stMe" value="${esc(ui.me)}" placeholder="e.g. Hugh"></label>
  <div class="dsec"><div class="dl">People you can assign</div><ul class="plist">${people.map(p => `<li>${av(String(p.name))}<span class="sp">${esc(p.name)}</span><button class="btn sm ghost" data-act="rmPerson" data-id="${esc(p.id)}">Remove</button></li>`).join('') || '<li class="mu">No one yet. People are added when you assign them.</li>'}</ul>
    <form id="stP" class="kadd2"><input id="stPin" placeholder="Add a person" aria-label="Add a person"><button class="btn sm">Add</button></form><p class="mu sm">Removing someone here keeps them on items they’re assigned to.</p></div>
  <div class="dsec"><div class="dl">Backup</div><div class="mfoot"><button class="btn sm ghost" data-act="exportJSON">Export JSON</button><button class="btn sm ghost" data-act="csvAll">Export CSV</button><label class="btn sm ghost">Import JSON file<input type="file" id="stFile" accept="application/json,.json" hidden></label></div>
    <textarea id="stImp" rows="3" placeholder="…or paste a JSON backup here" aria-label="Import JSON"></textarea><div class="mfoot"><button class="btn sm ghost" data-act="importJSON">Import pasted JSON</button><span class="mu sm">${I.size} items · ${S.mode === 'sb' ? 'saved to Supabase and shared with this planner’s members' : S.mode === 'db' ? 'saved and shared with everyone who can edit this artifact' : 'saved in this browser'}</span></div></div>
  <div class="mfoot"><span class="sp"></span><button class="btn pri" data-act="closeModal">Done</button></div>`);
}

/* ---------- named actions (data-act) ---------- */
const ACT = {
  view: el => setView(el.dataset.v),
  split: () => { if (!splitPane()) toast(`Up to ${MAX_PANES} panes side by side`); },
  closePane: (el, e, p) => closePane(p),
  newProject: () => quick({ type: 'project' }),
  newTask: () => quick({ type: 'task' }),
  expandAll: () => { ui.col.clear(); saveCol(); renderPanes(true); },
  collapseAll: () => { for (const it of I.values()) if (kids(it.id).length) ui.col.add(it.id); saveCol(); renderPanes(true); },
  sort: (el, e, p) => { const k = el.dataset.k; p.sort = [k, p.sort[0] === k ? -p.sort[1] : 1]; savePanes(); renderPane(p, true); },
  csv: () => copy(toCSV(vis()), 'CSV copied: paste into Excel or Sheets'),
  csvAll: () => download('annas-project-planner.csv', toCSV([...I.values()]), 'text/csv', 'CSV exported'),
  bulkDel: (el, e, p) => arm(el, () => {
    const ids = new Set();
    for (const id of p.sel) if (I.has(id)) { ids.add(id); desc(id).forEach(d => ids.add(d.id)); }
    p.sel.clear();
    if (canEdit()) delIds([...ids]);
  }),
  clearSel: (el, e, p) => { p.sel.clear(); renderPane(p, true); },
  board: (el, e, p) => { p.board = el.dataset.id; savePanes(); renderPane(p, true); },
  newBoard: (el, e, p) => {
    if (!canEdit()) return;
    const b = { id: uid(), name: 'New board', order: Date.now(), cols: [{ id: uid(), name: 'All open', q: 'is:open', drop: {}, limit: 0 }] };
    saveBoard(b); p.board = b.id; savePanes(); ACT.editBoard(el, e, p);
  },
  editBoard: (el, e, p) => {
    if (!canEdit()) return;
    const b = getBoard(p.board);
    ui.be = b.id;
    modal(`<h2>Board settings</h2><label class="fld">Board name<input id="bdN" value="${esc(b.name)}"></label><p class="mu sm">Each column has its own filter, so a card can appear in several columns. The filter bar at the top narrows every column at once.</p><div class="mfoot"><button class="btn danger" data-act="boardDel">Delete board</button><span class="sp"></span><button class="btn ghost" data-act="closeModal">Cancel</button><button class="btn pri" data-act="boardSave">Save</button></div>`);
  },
  boardSave: () => { const b = clone(getBoard(ui.be)); b.name = $('#bdN').value.trim() || 'Board'; saveBoard(b); closeModal(); },
  boardDel: el => arm(el, () => { const id = ui.be; if (C.boards.has(id)) del('boards', id); ui.panes.forEach(p => { if (p.board === id) p.board = 'default'; }); savePanes(); closeModal(); toast('Board deleted'); }),
  newCol: (el, e, p) => colEditor(p.board, null),
  editCol: (el, e, p) => colEditor(p.board, el.dataset.id),
  colSave: () => {
    if (!ui.ce) return;
    const b = clone(getBoard(ui.ce.board));
    const c = { id: ui.ce.id, name: $('#ceN').value.trim() || 'Untitled', q: $('#ceQ').value.trim(), drop: { status: $('#ceDs').value, tag: $('#ceDt').value.trim().replace(/^#+/, ''), who: $('#ceDw').value.trim().replace(/^@+/, '') }, limit: Math.max(0, +$('#ceL').value || 0) };
    const i = b.cols.findIndex(x => x.id === c.id);
    if (i < 0) b.cols.push(c); else b.cols[i] = c;
    if (c.drop.who) ensurePerson(c.drop.who);
    saveBoard(b);
    closeModal();
  },
  colMove: el => { const b = clone(getBoard(ui.ce.board)), i = b.cols.findIndex(x => x.id === ui.ce.id), j = i + +el.dataset.dir; if (i < 0 || j < 0 || j >= b.cols.length) return; [b.cols[i], b.cols[j]] = [b.cols[j], b.cols[i]]; saveBoard(b); closeModal(); },
  colDel: el => arm(el, () => { const b = clone(getBoard(ui.ce.board)); b.cols = b.cols.filter(x => x.id !== ui.ce.id); saveBoard(b); closeModal(); }),
  zoom: (el, e, p) => { p.zoom = el.dataset.z; p.gKeep = false; savePanes(); renderPane(p, true); },
  gToday: (el, e, p) => gToday(p),
  calPrev: (el, e, p) => { const d = pd(p.cal); d.setMonth(d.getMonth() - 1); p.cal = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; renderPane(p, true); },
  calNext: (el, e, p) => { const d = pd(p.cal); d.setMonth(d.getMonth() + 1); p.cal = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; renderPane(p, true); },
  calToday: (el, e, p) => { p.cal = null; renderPane(p, true); },
  calMode: (el, e, p) => { p.calMode = el.dataset.m; savePanes(); renderPane(p, true); },
  addOn: el => quick({ due: el.dataset.d }),
  more: (el, e, p) => { const d = el.dataset.d; modal(`<h2>${fd(d)}</h2><ul class="rows">${itemsOnDay(p, d).map(rowLi).join('')}</ul><div class="mfoot"><span class="sp"></span><button class="btn pri" data-act="closeModal">Done</button></div>`); },
  closeDrawer,
  rmWho: el => { const it = curItem(); if (!it || !canEdit()) return; const o = clone(it); o.who = o.who.filter(w => w !== el.dataset.v); save(o); renderDrawer(true); },
  addTag: el => { const it = curItem(); if (!it || !canEdit()) return; const o = clone(it); mergeTags(o.tags, [el.dataset.v]); save(o); renderDrawer(true); },
  addAllTags: () => { const it = curItem(); if (!it || !canEdit()) return; const o = clone(it); mergeTags(o.tags, lineageTags(it.parent)); save(o); renderDrawer(true); toast('Added the parent’s tags. Remove any you don’t need.'); },
  pushTags: () => {
    const it = curItem(); if (!it || !canEdit()) return;
    const targets = desc(it.id).filter(d => it.tags.some(t => !hasTag(d, t)));
    snap(targets.map(d => d.id));
    for (const d of targets) { const o = clone(d); mergeTags(o.tags, it.tags); save(o); }
    renderDrawer(true);
    toast(`Added ${it.tags.map(t => '#' + t).join(' ')} to ${targets.length} sub-item${targets.length === 1 ? '' : 's'}`, true);
  },
  rmTag: el => { const it = curItem(); if (!it || !canEdit()) return; const o = clone(it); o.tags = o.tags.filter(w => w !== el.dataset.v); save(o); renderDrawer(true); },
  rmBlk: el => { const it = curItem(); if (!it || !canEdit()) return; const o = clone(it); o.blockedBy = o.blockedBy.filter(w => w !== el.dataset.v); save(o); renderDrawer(true); },
  dup: () => { if (canEdit() && curItem()) dupTree(ui.open); },
  delItem: el => arm(el, () => { const it = curItem(); if (!it || !canEdit()) return; const ids = [it.id, ...desc(it.id).map(d => d.id)]; closeDrawer(); delIds(ids); }),
  closeModal,
  qaAdd: () => qaSubmit(false),
  qaOpen: () => qaSubmit(true),
  settings,
  help: () => modal(HELP),
  saveFilter: () => {
    if (!ui.q.trim()) { toast('Type a filter first, then save it.'); return; }
    if (!canEdit()) return;
    modal(`<h2>Save filter</h2><p><code>${esc(ui.q)}</code></p><label class="fld">Name<input id="sfN" placeholder="e.g. EPACC this week"></label><div class="mfoot"><span class="sp"></span><button class="btn ghost" data-act="closeModal">Cancel</button><button class="btn pri" data-act="sfSave">Save</button></div>`);
  },
  sfSave: () => { put('filters', { id: uid(), name: $('#sfN').value.trim() || ui.q, q: ui.q }); closeModal(); },
  useFilter: el => { const f = C.filters.get(el.dataset.id); if (f) setQ(String(f.q || '')); },
  rmFilter: el => { if (canEdit()) del('filters', el.dataset.id); },
  clearQ: () => setQ(''),
  hide: () => { ui.hide = !ui.hide; LS.set('fl-hide', ui.hide); $('#hideBtn').setAttribute('aria-pressed', ui.hide); setFilter(); renderPanes(true); },
  undo: () => { $('#toast').hidden = true; undo(); },
  rmPerson: el => { if (!canEdit()) return; del('people', el.dataset.id); setTimeout(settings, 0); },
  exportJSON: () => download('annas-project-planner-backup.json', JSON.stringify({ app: 'annas-project-planner', v: 1, items: [...I.values()], people: [...C.people.values()], boards: [...C.boards.values()], filters: [...C.filters.values()] }, null, 1), 'application/json', 'Backup exported'),
  importJSON: () => { let d; try { d = JSON.parse($('#stImp').value); } catch (e) { toast('That isn’t valid JSON.'); return; } importData(d); },
};

/* ---------- wiring ---------- */
export function initInteract() {
  document.addEventListener('pointerdown', e => {
    const pane = e.target.closest('[data-pane]');
    if (pane) setActive(ui.panes.findIndex(p => p.id === pane.dataset.pane));
    if (e.button > 0) return;
    const spl = e.target.closest('[data-split]');
    if (spl) { splitDown(e, spl); return; }
    const gb = e.target.closest('[data-gbar]');
    if (gb) { if (S.ready && !S.ro) ganttDown(e, gb); return; }
    const c = e.target.closest('[data-card]');
    if (!c || e.target.closest('button,input,select,textarea,[data-addq]') || !S.ready || S.ro) return;
    drag = { el: c, id: c.dataset.card, from: c.dataset.from, fb: c.dataset.fb, x: e.clientX, y: e.clientY, on: false, touch: e.pointerType !== 'mouse' };
    if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.on) startDrag(); }, 320); // touch: press and hold
  });
  document.addEventListener('pointermove', e => {
    if (sp) { splitMove(e); return; }
    if (gd) { ganttMove(e); return; }
    if (!drag) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      if (drag.touch) { clearTimeout(drag.timer); drag = null; return; }
      startDrag();
    }
    moveGhost(e.clientX, e.clientY);
  });
  document.addEventListener('pointerup', () => {
    if (sp) { sp = null; document.body.classList.remove('resizing'); savePanes(); return; }
    if (gd) { ganttUp(); return; }
    endDrag(true);
  });
  document.addEventListener('pointercancel', () => {
    if (sp) { sp = null; document.body.classList.remove('resizing'); return; }
    if (gd) { gd = null; hideTip(); renderPanes(true); return; }
    endDrag(false);
  });
  document.addEventListener('touchmove', e => { if ((drag && drag.on) || gd || sp) e.preventDefault(); }, { passive: false });
  document.addEventListener('focusin', e => { const pane = e.target.closest && e.target.closest('[data-pane]'); if (pane) setActive(ui.panes.findIndex(p => p.id === pane.dataset.pane)); });
  document.addEventListener('focusout', () => setTimeout(flushDirty, 0));

  document.addEventListener('click', e => {
    if (Date.now() - justDragged < 200 && e.target.closest('[data-card],[data-gbar],[data-sched]')) { e.preventDefault(); return; }
    const t = e.target, p = paneOf(t);
    let el;
    if ((el = t.closest('[data-act]'))) { const f = ACT[el.dataset.act]; if (f) { e.preventDefault(); f(el, e, p); } return; }
    if ((el = t.closest('[data-addq]'))) { addQ(el.dataset.addq); return; }
    if ((el = t.closest('[data-done]'))) {
      if (!canEdit()) return;
      const it = I.get(el.dataset.done);
      if (!it) return;
      snap([it.id]);
      const o = clone(it);
      setStatus(o, it.status === 'done' ? 'todo' : 'done');
      if (it.status === 'done') o.progress = 0;
      save(o);
      toast(o.status === 'done' ? 'Marked done' : 'Reopened', true);
      return;
    }
    if ((el = t.closest('[data-tog]'))) { const id = el.dataset.tog; ui.col.has(id) ? ui.col.delete(id) : ui.col.add(id); saveCol(); renderPanes(true); return; }
    if ((el = t.closest('[data-add]'))) { quick({ parent: el.dataset.add, type: el.dataset.t }); return; }
    if ((el = t.closest('[data-sched]')) && !t.closest('[data-gbar]')) {
      const it = I.get(el.dataset.sched);
      if (it && !it.start && !it.due && p.G && canEdit()) {
        const r = el.getBoundingClientRect(), d = addD(p.G.r0, Math.floor((e.clientX - r.left) / p.G.px));
        snap([it.id]);
        const o = clone(it);
        o.start = d; o.due = addD(d, p.zoom === 'day' ? 2 : p.zoom === 'week' ? 6 : 13);
        save(o);
        toast(`Scheduled ${fd(o.start)} – ${fd(o.due)}`, true);
      }
      return;
    }
    if ((el = t.closest('[data-open]'))) { if (t.closest('input,select,textarea,label')) return; openItem(el.dataset.open); }
  });

  document.addEventListener('change', e => {
    const t = e.target, p = paneOf(t);
    if (t.closest('#drawer')) return;
    if (t.dataset.sel) { t.checked ? p.sel.add(t.dataset.sel) : p.sel.delete(t.dataset.sel); renderPane(p, true); return; }
    if ('selall' in t.dataset) { if (t.checked) vis().forEach(i => p.sel.add(i.id)); else p.sel.clear(); renderPane(p, true); return; }
    const b = t.dataset.bulk, v = t.value.trim();
    if (b && v) {
      if (b === 'status') bulk(p, o => setStatus(o, v));
      else if (b === 'priority') bulk(p, o => (o.priority = v));
      else if (b === 'due') bulk(p, o => { o.due = v; if (o.start > o.due) o.start = o.due; });
      else if (b === 'who') { const n = v.replace(/^@+/, ''); ensurePerson(n); bulk(p, o => { if (!o.who.includes(n)) o.who.push(n); }, 'Assigned ' + n); }
      else if (b === 'tag') { const n = v.replace(/^#+/, ''); bulk(p, o => { if (!hasTag(o, n)) o.tags.push(n); }, 'Tagged #' + n); }
      return;
    }
    if (t.id === 'qaT') { $('#qaP').innerHTML = parentOpts(t.value, $('#qaP').value); $('#qaH').textContent = 'New ' + TN[t.value].toLowerCase(); qaInhUpdate(); return; }
    if (t.id === 'qaP') { qaInhUpdate(); return; }
    if (t.id === 'qaInh') { LS.set('fl-inh', t.checked); return; }
    if (t.id === 'ceT' && t.value) { ceIns(qtag(t.value)); t.value = ''; return; }
    if (t.id === 'ceP' && t.value) { ceIns(qwho(t.value)); t.value = ''; return; }
    if (t.id === 'ceS' && t.value) { ceIns(t.value.startsWith('is:') ? t.value : 'status:' + t.value); t.value = ''; return; }
    if (t.id === 'ceD' && t.value) { const d = pd(t.value); ceIns(`due<${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`); t.value = ''; return; }
    if (t.id === 'stMe') { ui.me = t.value.trim(); LS.set('fl-me', ui.me); return; }
    if (t.id === 'stFile' && t.files[0]) { t.files[0].text().then(txt => { try { importData(JSON.parse(txt)); } catch (err) { toast('That file isn’t a valid backup.'); } }); }
  });

  let qTimer = 0;
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'q') { clearTimeout(qTimer); qTimer = setTimeout(() => { ui.q = t.value; LS.set('fl-q', ui.q); setFilter(); renderPanes(true); }, 140); }
    else if (t.id === 'qaIn') qaPreview();
    else if (t.id === 'ceQ') ceCount();
  });

  document.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    if (f.classList.contains('kadd')) {
      const inp = f.querySelector('input'), v = inp.value.trim();
      if (!v || !canEdit()) return;
      const c = getBoard(f.dataset.board).cols.find(x => x.id === f.dataset.col);
      const p = parseQuick(v);
      if (!c || !p.title) return;
      const n = norm({ ...p, id: 'tmp', type: 'task' });
      applyDrop(n, c, null);
      delete n.id;
      const it = newItem(n);
      inp.value = '';
      toast(`Added ${it.key}`);
    } else if (f.id === 'stP') {
      const v = $('#stPin').value.trim();
      if (v && canEdit()) { ensurePerson(v); setTimeout(settings, 0); }
    }
  });

  document.addEventListener('keydown', e => {
    const t = e.target, typing = t.closest && t.closest('input,textarea,select,[contenteditable]');
    if (e.key === 'Escape') {
      if (!$('#modal').hidden) closeModal();
      else if (drag) endDrag(false);
      else if (!$('#drawer').hidden) closeDrawer();
      else if (t.id === 'q' && ui.q) setQ('');
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); quick(); return; }
    if (t.id === 'qaIn' && e.key === 'Enter') { e.preventDefault(); qaSubmit(e.metaKey || e.ctrlKey); return; }
    if (t.id === 'sfN' && e.key === 'Enter') { e.preventDefault(); ACT.sfSave(); return; }
    if (t.dataset && t.dataset.split && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); nudgeSplit(t, e.key === 'ArrowLeft' ? -1 : 1); return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || !$('#modal').hidden) return;
    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); quick(); }
    else if (e.key === '/') { e.preventDefault(); $('#q').focus(); }
    else if (e.key === '\\') { e.preventDefault(); ACT.split(); }
    else if (/^[1-6]$/.test(e.key)) setView(VIEWS[+e.key - 1]);
    else if ((e.key === 'Enter' || e.key === ' ') && t.dataset && t.dataset.open && !t.closest('button')) { e.preventDefault(); openItem(t.dataset.open); }
  });

  $('#modal').addEventListener('pointerdown', e => { if (e.target.id === 'modal') closeModal(); });
  addEventListener('hashchange', routeHash);
}
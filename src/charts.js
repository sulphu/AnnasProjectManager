// Charts on the Overview. Each chart is saved per planner (collection 'charts') and counts the items
// that match its own filter, inside whatever the filter bar is showing. Clicking a bar adds that
// slice to the filter bar, so every view narrows to it.
import { $, esc, uid, fd, addD, pd, pad, MON, SN, STS, PN, PRI, TN, TYPES } from './util.js';
import { C, M, put, del, ancestors } from './state.js';
import { compile, vis, qtag, qwho } from './query.js';
import { modal, closeModal, toast, tip, hideTip } from './ui.js';
import { canEdit } from './store.js';

const KINDS = {
  bars: 'Bars: count by…',
  stacked: 'Bars split by status',
  trend: 'Created and completed per week',
  open: 'Open items over time',
  goal: 'Progress to a target',
};
const BY = { status: 'Status', who: 'Person', tag: 'Tag', priority: 'Priority', type: 'Type', project: 'Project', month: 'Due month' };
const WEEKS = 12, MAX_BARS = 12;
const allCharts = () => [...C.charts.values()].sort((a, b) => (+a.order || 0) - (+b.order || 0));

/* ---------- counting ---------- */
function chartGroups(items, by) {
  const m = new Map(), add = (key, label, q, it) => { if (!m.has(key)) m.set(key, { key, label, q, items: [] }); m.get(key).items.push(it); };
  for (const it of items) {
    if (by === 'status') add(it.status, SN[it.status], `status:${it.status}`, it);
    else if (by === 'priority') add(it.priority, PN[it.priority], `p:${it.priority}`, it);
    else if (by === 'type') add(it.type, TN[it.type], `type:${it.type}`, it);
    else if (by === 'who') { if (!it.who.length) add('', 'No one', '@none', it); for (const w of it.who) add(w.toLowerCase(), w, qwho(w), it); }
    else if (by === 'tag') for (const t of it.tags) add(t.toLowerCase(), '#' + t, qtag(t), it);
    else if (by === 'project') { const root = ancestors(it).at(-1) || it; add(root.id, root.title, `in:"${root.title.replace(/"/g, '')}"`, it); }
    else if (by === 'month') {
      if (!it.due) { add('~', 'No due date', 'due:none', it); continue; }
      const y = +it.due.slice(0, 4), mo = +it.due.slice(5, 7), last = new Date(y, mo, 0).getDate();
      add(it.due.slice(0, 7), `${MON[mo - 1]} ${y}`, `due>=1/${mo}/${y} due<=${last}/${mo}/${y}`, it);
    }
  }
  let g = [...m.values()].map(x => ({ ...x, n: x.items.length }));
  const fixed = { status: STS, priority: PRI, type: TYPES }[by];
  if (fixed) g.sort((a, b) => fixed.indexOf(a.key) - fixed.indexOf(b.key));
  else if (by === 'month') g.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)); // "No due date" (~) sorts last
  else g.sort((a, b) => (a.key === '') - (b.key === '') || b.n - a.n || a.label.localeCompare(b.label)); // "No one" last
  if (g.length > MAX_BARS) {
    const rest = g.slice(MAX_BARS - 1);
    g = [...g.slice(0, MAX_BARS - 1), { key: 'other', label: `${rest.length} others`, q: '', items: rest.flatMap(x => x.items), n: rest.reduce((s, x) => s + x.n, 0) }];
  }
  return g;
}
function chartWeeks() {
  const t = pd(M.today), mon = addD(M.today, -((t.getDay() + 6) % 7));
  return Array.from({ length: WEEKS }, (_, i) => addD(mon, -7 * (WEEKS - 1 - i)));
}
const createdDay = it => (it.created ? (d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)(new Date(it.created)) : '');

/* ---------- drawing ---------- */
function barChart(c, items, stacked) {
  const g = chartGroups(items, c.by || 'status');
  if (!g.length) return '<p class="mu sm">Nothing to count yet.</p>';
  const tg = +c.target || 0, max = Math.max(1, tg, ...g.map(x => x.n)), pct = v => (v / max) * 100;
  const rows = g.map(x => {
    const fill = stacked
      ? STS.map(s => { const n = x.items.filter(i => i.status === s).length; return n ? `<i class="st-${s}" style="width:${pct(n)}%" data-tip="${esc(`${x.label} · ${SN[s]}: ${n}`)}"></i>` : ''; }).join('')
      : `<i style="width:${pct(x.n)}%"></i>`;
    return `<button class="chrow" type="button" ${x.q ? `data-addq="${esc(x.q)}"` : 'disabled'} data-tip="${esc(`${x.label}: ${x.n} item${x.n === 1 ? '' : 's'}${x.q ? ' · click to filter' : ''}`)}">
      <span class="chl">${esc(x.label)}</span><span class="cht">${fill}${tg ? `<span class="chtg" style="left:${pct(tg)}%"></span>` : ''}</span><span class="chv">${x.n}</span></button>`;
  }).join('');
  const legend = stacked ? `<div class="chleg">${STS.map(s => `<span><i class="st-${s}"></i>${SN[s]}</span>`).join('')}</div>` : '';
  return `<div class="chbars">${rows}</div>${legend}${tg ? `<p class="mu sm chnote">Dashed line: target of ${tg}</p>` : ''}`;
}

function lineChart(series, labels, tg) {
  const W = 560, H = 150, n = labels.length, max = Math.max(1, tg || 0, ...series.flatMap(s => s.vals));
  const x = i => (i / (n - 1)) * W, y = v => H - 4 - (v / max) * (H - 12);
  const paths = series.map(s => `<path class="chln ${s.cls}" d="${s.vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')}" vector-effect="non-scaling-stroke"/>`).join('');
  const hits = labels.map((l, i) => `<rect x="${Math.max(0, x(i) - W / n / 2)}" y="0" width="${W / n}" height="${H}" fill="transparent" data-tip="${esc(`Week of ${l}: ${series.map(s => `${s.name} ${s.vals[i]}`).join(', ')}`)}"/>`).join('');
  const target = tg ? `<line class="chtgl" x1="0" x2="${W}" y1="${y(tg)}" y2="${y(tg)}" vector-effect="non-scaling-stroke"/>` : '';
  const legend = series.length > 1 ? `<div class="chleg">${series.map(s => `<span><i class="${s.cls}"></i>${esc(s.name)} <b>${s.vals.at(-1)}</b> this week</span>`).join('')}</div>` : '';
  return `<div class="chline"><div class="chplot"><span class="chmax">${max}</span><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(series.map(s => `${s.name}: ${s.vals.join(', ')}`).join('; '))}"><line class="chbase" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" vector-effect="non-scaling-stroke"/>${target}${paths}${hits}</svg></div>
  <div class="chx"><span>${labels[0]}</span><span>${labels[n >> 1]}</span><span>${labels[n - 1]}</span></div>${legend}${tg ? `<p class="mu sm chnote">Dashed line: target of ${tg}</p>` : ''}</div>`;
}
function trendChart(c, items) {
  const w = chartWeeks(), end = d => addD(d, 6), lab = d => fd(d);
  const made = w.map(d => items.filter(i => { const cd = createdDay(i); return cd && cd >= d && cd <= end(d); }).length);
  const done = w.map(d => items.filter(i => i.doneAt && i.doneAt >= d && i.doneAt <= end(d)).length);
  return lineChart([{ name: 'Created', cls: 'c1', vals: made }, { name: 'Completed', cls: 'c2', vals: done }], w.map(lab), +c.target || 0);
}
function openOverTime(c, items) {
  const w = chartWeeks(), ends = w.map(d => (addD(d, 6) > M.today ? M.today : addD(d, 6)));
  const vals = ends.map(e => items.filter(i => { const cd = createdDay(i); return (!cd || cd <= e) && !(i.status === 'done' && (!i.doneAt || i.doneAt <= e)); }).length);
  return lineChart([{ name: 'Open', cls: 'c1', vals }], w.map(d => fd(d)), +c.target || 0);
}
function goalChart(c, items) {
  const n = items.length, tg = +c.target || 0, p = tg ? Math.round((n / tg) * 100) : 0;
  return `<div class="chgoal"><div class="chbig">${n}${tg ? `<span> of ${tg}</span>` : ''}</div>
  ${tg ? `<span class="pb chgp"><i style="width:${Math.min(100, p)}%"></i></span><span class="mu sm">${p}% of the target</span>` : '<span class="mu sm">Edit the chart to set a target.</span>'}</div>`;
}

function chartCard(c) {
  const items = vis().filter(compile(c.q || '')), k = c.kind || 'bars';
  const body = k === 'goal' ? goalChart(c, items) : k === 'trend' ? trendChart(c, items) : k === 'open' ? openOverTime(c, items) : barChart(c, items, k === 'stacked');
  return `<article class="chc ${c.wide ? 'wide' : ''}"><header><div><h3>${esc(c.title || autoTitle(c))}</h3><span class="mu sm">${items.length} item${items.length === 1 ? '' : 's'}${c.q ? ' · ' + esc(c.q) : ''}</span></div>
  <button class="btn sm ghost" type="button" data-chact="edit" data-id="${esc(c.id)}" aria-label="Edit chart ${esc(c.title || autoTitle(c))}">Edit</button></header>${body}</article>`;
}
function autoTitle(c) {
  const k = c.kind || 'bars';
  if (k === 'bars' || k === 'stacked') return `Items by ${BY[c.by || 'status'].toLowerCase()}`;
  return { trend: 'Created and completed', open: 'Open items over time', goal: 'Progress to target' }[k];
}

// Called by the Overview view.
export function chartsHtml() {
  const list = allCharts();
  return `<section class="charts">${list.length ? `<div class="chgrid">${list.map(chartCard).join('')}</div>`
    : '<div class="chempty"><p class="mu">Add charts here: counts by person, tag or status, trends over time, or progress towards a target.</p><button class="btn sm" type="button" data-chact="new">Add a chart</button></div>'}</section>`;
}
export const chartsButton = () => '<button class="btn sm" type="button" data-chact="new">Add chart</button>';

/* ---------- editing ---------- */
let chartEditing = null;
function chartEditor(c) {
  if (!canEdit()) return;
  chartEditing = c ? { ...c } : { id: uid(), kind: 'bars', by: 'status', q: '', title: '', target: '', wide: false, order: Date.now(), isNew: true };
  const e = chartEditing;
  modal(`<h2>${e.isNew ? 'New chart' : 'Edit chart'}</h2>
  <label class="fld">Title<input id="chT" value="${esc(e.title)}" placeholder="${esc(autoTitle(e))}" maxlength="80"></label>
  <label class="fld">Which items<input id="chQ" value="${esc(e.q)}" placeholder='All items, or a filter such as #project is:open' autocomplete="off" spellcheck="false"></label>
  <p class="mu sm" id="chCount"></p>
  <div class="dgrid"><label>Show as<select id="chK">${Object.entries(KINDS).map(([k, n]) => `<option value="${k}" ${k === e.kind ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label id="chByL">Count by<select id="chB">${Object.entries(BY).map(([k, n]) => `<option value="${k}" ${k === e.by ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label id="chGL">Target<input id="chG" type="number" min="0" value="${esc(String(e.target || ''))}" placeholder="Optional"></label>
    <label>Width<select id="chW"><option value="">Normal</option><option value="wide" ${e.wide ? 'selected' : ''}>Wide</option></select></label></div>
  <p class="mu sm">The filter bar at the top narrows every chart too. Click a bar to filter all views to it.</p>
  <div class="mfoot">${e.isNew ? '' : '<button class="btn ghost" type="button" data-chact="move" data-dir="-1">Move earlier</button><button class="btn ghost" type="button" data-chact="move" data-dir="1">Move later</button><button class="btn danger" type="button" data-chact="delete">Delete</button>'}<span class="sp"></span><button class="btn ghost" type="button" data-act="closeModal">Cancel</button><button class="btn pri" type="button" data-chact="save">Save</button></div>`, 'chm');
  syncEditor();
}
function syncEditor() {
  const k = $('#chK').value, q = $('#chQ').value;
  $('#chByL').hidden = !(k === 'bars' || k === 'stacked');
  $('#chGL').querySelector('input').placeholder = k === 'goal' ? 'e.g. 12' : 'Optional';
  let n = 0, bad = false;
  try { n = vis().filter(compile(q)).length; } catch (err) { bad = true; }
  $('#chCount').textContent = bad ? 'That filter can’t be read.' : `${n} item${n === 1 ? '' : 's'} match now.`;
}
function saveChart() {
  const e = chartEditing;
  if (!e || !canEdit()) return;
  const o = { id: e.id, title: $('#chT').value.trim(), q: $('#chQ').value.trim(), kind: $('#chK').value, by: $('#chB').value, target: Math.max(0, +$('#chG').value || 0), wide: $('#chW').value === 'wide', order: e.order };
  if (o.kind === 'goal' && !o.target) { toast('Progress to a target needs a target number.'); $('#chG').focus(); return; }
  put('charts', o);
  closeModal();
  toast(e.isNew ? 'Chart added' : 'Chart saved');
}
function moveChart(dir) {
  const list = allCharts(), i = list.findIndex(c => c.id === chartEditing.id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) { toast(dir < 0 ? 'It’s already first.' : 'It’s already last.'); return; }
  const a = list[i], b = list[j], ao = +a.order || i, bo = +b.order || j;
  put('charts', { ...a, order: bo === ao ? ao + dir : bo });
  put('charts', { ...b, order: ao });
  closeModal();
}
function armedChart(el) {
  if (el.classList.contains('armed')) return true;
  const t = el.textContent;
  el.classList.add('armed');
  el.textContent = 'Click again to delete';
  setTimeout(() => { if (el.isConnected) { el.classList.remove('armed'); el.textContent = t; } }, 3500);
  return false;
}

export function initCharts() {
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-chact]');
    if (!el) return;
    const a = el.dataset.chact;
    if (a === 'new') chartEditor(null);
    else if (a === 'edit') chartEditor(C.charts.get(el.dataset.id));
    else if (a === 'save') saveChart();
    else if (a === 'move') moveChart(+el.dataset.dir);
    else if (a === 'delete' && armedChart(el) && canEdit()) { del('charts', chartEditing.id); closeModal(); toast('Chart deleted'); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'chQ') syncEditor(); });
  document.addEventListener('change', e => { if (e.target.id === 'chK') syncEditor(); });
  // Hover details for bars, segments and weeks.
  document.addEventListener('mousemove', e => {
    const el = e.target.closest && e.target.closest('.charts [data-tip]');
    if (el) tip(el.dataset.tip, e.clientX, e.clientY); else if (e.target.closest && e.target.closest('.charts')) hideTip();
  });
  document.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('.charts') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.charts'))) hideTip(); });
}

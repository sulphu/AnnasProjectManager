// Charts on the Overview. Each chart is saved per planner (collection 'charts') and counts the items
// that match its own filter, inside whatever the filter bar is showing. Clicking a bar, slice or cell
// adds that slice to the filter bar, so every view narrows to it.
// Also: which Overview sections are folded away (remembered per browser in fl-ovcol).
import { $, esc, uid, fd, addD, pd, pad, LS, MON, SN, STS, PN, PRI, TN, TYPES } from './util.js';
import { C, M, put, del, ancestors, prog } from './state.js';
import { compile, vis, qtag, qwho } from './query.js';
import { modal, closeModal, toast, tip, hideTip } from './ui.js';
import { canEdit } from './store.js';

const KINDS = {
  bars: 'Bars: count by…',
  stacked: 'Bars split by status',
  donut: 'Donut: share by…',
  grid: 'Grid: one thing across another',
  progress: 'Average progress by…',
  ahead: 'Due per week ahead',
  trend: 'Created and completed per week',
  open: 'Open items over time',
  burndown: 'Burndown to a finish date',
  goal: 'One number, or progress to a target',
};
const BY = { status: 'Status', who: 'Person', tag: 'Tag', priority: 'Priority', type: 'Type', project: 'Project', month: 'Due month' };
const USES_BY = ['bars', 'stacked', 'donut', 'grid', 'progress'];
const TARGET = { bars: 'Target', progress: 'Target %', ahead: 'Capacity per week', trend: 'Target per week', open: 'Target', goal: 'Target' };
const WEEKS = 12, MAX_BARS = 12, MAX_SLICES = 8, MAX_COLS = 8, AHEAD = 8;
const allCharts = () => [...C.charts.values()].sort((a, b) => (+a.order || 0) - (+b.order || 0));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- folding ---------- */
const folded = () => new Set(LS.get('fl-ovcol', []));
export const ovOpen = key => !folded().has(key);
// A collapsible block. Its summary row toggles it; the fold is remembered per browser.
export const fold = (key, cls, summary, inner) => `<details class="${cls}" data-ovk="${esc(key)}" ${ovOpen(key) ? 'open' : ''}><summary>${summary}</summary>${inner}</details>`;

/* ---------- counting ---------- */
function chartGroups(items, by, max = MAX_BARS) {
  const m = new Map(), add = (key, label, q, it) => { if (!m.has(key)) m.set(key, { key, label, q, items: [] }); m.get(key).items.push(it); };
  for (const it of items) {
    if (by === 'status') add(it.status, SN[it.status], `status:${it.status}`, it);
    else if (by === 'priority') add(it.priority, PN[it.priority], `p:${it.priority}`, it);
    else if (by === 'type') add(it.type, TN[it.type], `type:${it.type}`, it);
    else if (by === 'who') { if (!it.who.length) add('', 'No one', '@none', it); for (const w of it.who) add(w.toLowerCase(), w, qwho(w), it); }
    else if (by === 'tag') for (const t of it.tags) add(t.toLowerCase(), '#' + t, qtag(t), it);
    else if (by === 'project') { const root = ancestors(it).at(-1) || it; if (root.type === 'project' || root.type === 'subproject') add(root.id, root.title, `in:"${root.title.replace(/"/g, '')}"`, it); else add('', 'No project', '', it); }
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
  if (g.length > max) {
    const rest = g.slice(max - 1);
    g = [...g.slice(0, max - 1), { key: 'other', label: `${rest.length} others`, q: '', items: rest.flatMap(x => x.items), n: rest.reduce((s, x) => s + x.n, 0) }];
  }
  return g;
}
const monday = d => addD(d, -((pd(d).getDay() + 6) % 7));
const chartWeeks = (n = WEEKS) => { const mon = monday(M.today); return Array.from({ length: n }, (_, i) => addD(mon, -7 * (n - 1 - i))); };
const createdDay = it => (it.created ? (d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)(new Date(it.created)) : '');
const dmy = d => `${+d.slice(8)}/${+d.slice(5, 7)}/${d.slice(0, 4)}`;
// Open items at the end of a day: created by then, and not yet done by then.
const openAt = (items, day) => items.filter(i => { const cd = createdDay(i); return (!cd || cd <= day) && !(i.status === 'done' && (!i.doneAt || i.doneAt <= day)); }).length;

/* ---------- drawing ---------- */
const note = tg => (tg ? `<p class="mu sm chnote">Dashed line: ${tg}</p>` : '');

function barChart(c, items, stacked) {
  const g = chartGroups(items, c.by || 'status');
  if (!g.length) return '<p class="mu sm">Nothing to count yet.</p>';
  const tg = +c.target || 0, max = Math.max(1, tg, ...g.map(x => x.n)), pct = v => (v / max) * 100;
  const rows = g.map(x => {
    const fill = stacked
      ? STS.map(s => { const n = x.items.filter(i => i.status === s).length; return n ? `<i class="st-${s}" style="width:${pct(n)}%" data-tip="${esc(`${x.label} · ${SN[s]}: ${n}`)}"></i>` : ''; }).join('')
      : `<i style="width:${pct(x.n)}%"></i>`;
    return `<button class="chrow" type="button" ${x.q ? `data-addq="${esc(x.q)}"` : 'disabled'} data-tip="${esc(`${x.label}: ${plural(x.n, 'item')}${x.q ? ' · click to filter' : ''}`)}">
      <span class="chl">${esc(x.label)}</span><span class="cht">${fill}${tg ? `<span class="chtg" style="left:${pct(tg)}%"></span>` : ''}</span><span class="chv">${x.n}</span></button>`;
  }).join('');
  const legend = stacked ? `<div class="chleg">${STS.map(s => `<span><i class="st-${s}"></i>${SN[s]}</span>`).join('')}</div>` : '';
  return `<div class="chbars">${rows}</div>${legend}${note(tg && `target of ${tg}`)}`;
}

function progressChart(c, items) {
  const g = chartGroups(items, c.by || 'project');
  if (!g.length) return '<p class="mu sm">Nothing to measure yet.</p>';
  const tg = Math.min(100, +c.target || 0);
  const rows = g.map(x => {
    const avg = Math.round(x.items.reduce((s, i) => s + prog(i), 0) / x.n);
    return `<button class="chrow" type="button" ${x.q ? `data-addq="${esc(x.q)}"` : 'disabled'} data-tip="${esc(`${x.label}: ${avg}% on average across ${plural(x.n, 'item')}`)}">
      <span class="chl">${esc(x.label)}</span><span class="cht"><i style="width:${avg}%"></i>${tg ? `<span class="chtg" style="left:${tg}%"></span>` : ''}</span><span class="chv">${avg}%</span></button>`;
  }).join('');
  return `<div class="chbars">${rows}</div>${note(tg && `target of ${tg}%`)}`;
}

// Slice colours: status keeps its own colours; anything else uses the categorical palette in order.
const sliceColour = (by, key, i) => (by === 'status' ? `var(--st-${key})` : `var(--k${(i % 8) + 1})`);
function donutChart(c, items) {
  const by = c.by || 'status', g = chartGroups(items, by, MAX_SLICES), total = g.reduce((s, x) => s + x.n, 0);
  if (!total) return '<p class="mu sm">Nothing to count yet.</p>';
  const R = 52, r = 34, cx = 60, cy = 60, gap = g.length > 1 ? 0.012 : 0;
  let a0 = -Math.PI / 2;
  const arc = (a, rad) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)].map(v => v.toFixed(2)).join(' ');
  const slices = g.map((x, i) => {
    const sweep = (x.n / total) * Math.PI * 2, a1 = a0 + sweep, s = a0 + gap, e = Math.max(s + 0.001, a1 - gap), big = e - s > Math.PI ? 1 : 0;
    const d = sweep >= Math.PI * 2 - 1e-6
      ? `M${cx} ${cy - R}A${R} ${R} 0 1 1 ${cx - 0.01} ${cy - R}L${cx - 0.01} ${cy - r}A${r} ${r} 0 1 0 ${cx} ${cy - r}Z`
      : `M${arc(s, R)}A${R} ${R} 0 ${big} 1 ${arc(e, R)}L${arc(e, r)}A${r} ${r} 0 ${big} 0 ${arc(s, r)}Z`;
    a0 = a1;
    return `<path d="${d}" fill="${sliceColour(by, x.key, i)}" ${x.q ? `data-addq="${esc(x.q)}" class="chslice"` : ''} data-tip="${esc(`${x.label}: ${x.n} (${Math.round((x.n / total) * 100)}%)`)}"/>`;
  }).join('');
  const legend = g.map((x, i) => `<button class="chrow chlegrow" type="button" ${x.q ? `data-addq="${esc(x.q)}"` : 'disabled'} data-tip="${esc(`${x.label}: ${x.n} (${Math.round((x.n / total) * 100)}%)`)}">
    <span class="chl"><i class="chsw" style="background:${sliceColour(by, x.key, i)}"></i>${esc(x.label)}</span><span class="chv">${x.n}</span><span class="chv">${Math.round((x.n / total) * 100)}%</span></button>`).join('');
  return `<div class="chdonut"><svg viewBox="0 0 120 120" role="img" aria-label="${esc(g.map(x => `${x.label} ${x.n}`).join(', '))}">${slices}<text x="60" y="58" text-anchor="middle" class="chdt">${total}</text><text x="60" y="73" text-anchor="middle" class="chds">${by === 'who' || by === 'tag' ? 'assignments' : 'items'}</text></svg><div class="chbars">${legend}</div></div>`;
}

function gridChart(c, items) {
  const rowsBy = c.by || 'who', colsBy = c.by2 && c.by2 !== rowsBy ? c.by2 : (rowsBy === 'status' ? 'priority' : 'status');
  const rows = chartGroups(items, rowsBy), cols = chartGroups(items, colsBy, MAX_COLS);
  if (!rows.length || !cols.length) return '<p class="mu sm">Nothing to count yet.</p>';
  const cell = (r, k) => r.items.filter(i => k.items.includes(i)).length;
  const counts = rows.map(r => cols.map(k => cell(r, k))), max = Math.max(1, ...counts.flat());
  return `<div class="scroll"><table class="chgridt"><thead><tr><th></th>${cols.map(k => `<th scope="col">${esc(k.label)}</th>`).join('')}</tr></thead><tbody>
  ${rows.map((r, ri) => `<tr><th scope="row">${esc(r.label)}</th>${cols.map((k, ki) => { const n = counts[ri][ki], q = r.q && k.q ? `${r.q} ${k.q}` : ''; return `<td>${n ? `<button type="button" class="chcell ${n / max > 0.55 ? 'hi' : ''}" style="--a:${Math.round((0.12 + 0.88 * (n / max)) * 100)}%" ${q ? `data-addq="${esc(q)}"` : 'disabled'} data-tip="${esc(`${r.label} · ${k.label}: ${n}`)}">${n}</button>` : '<span class="chzero">·</span>'}</td>`; }).join('')}</tr>`).join('')}
  </tbody></table></div><p class="mu sm chnote">Rows: ${BY[rowsBy].toLowerCase()} · columns: ${BY[colsBy].toLowerCase()}. Darker means more.</p>`;
}

function aheadChart(c, items) {
  const open = items.filter(i => i.status !== 'done'), mon = monday(M.today), tg = +c.target || 0;
  const weeks = Array.from({ length: AHEAD }, (_, i) => addD(mon, 7 * i));
  const cols = [{ label: 'Overdue', n: open.filter(i => i.due && i.due < M.today).length, q: 'is:overdue', od: true },
    ...weeks.map((w, i) => { const from = i ? w : M.today, to = addD(w, 6); return { label: i ? fd(w) : 'This week', n: open.filter(x => x.due && x.due >= from && x.due <= to).length, q: `is:open due>=${dmy(from)} due<=${dmy(to)}` }; })];
  const max = Math.max(1, tg, ...cols.map(x => x.n));
  return `<div class="chcols">${cols.map(x => `<button type="button" class="chcol ${x.od ? 'od' : ''}" data-addq="${esc(x.q)}" data-tip="${esc(`${x.label}: ${plural(x.n, 'open item')}${tg && !x.od && x.n > tg ? ` · ${x.n - tg} over capacity` : ''}`)}">
    <span class="chcv">${x.n || ''}</span><span class="chcb"><i style="height:${(x.n / max) * 100}%"></i>${tg ? `<span class="chcapi" style="bottom:${(tg / max) * 100}%"></span>` : ''}</span><span class="chcl">${esc(x.label)}</span></button>`).join('')}</div>${note(tg && `capacity of ${tg} a week`)}`;
}

// Lines over weeks. A null value leaves a gap (e.g. the future part of a burndown's actual line).
function lineChart(series, labels, tg, opts = {}) {
  const W = 560, H = 150, n = labels.length, max = Math.max(1, tg || 0, ...series.flatMap(s => s.vals.filter(v => v != null)));
  const x = i => (n > 1 ? (i / (n - 1)) * W : W / 2), y = v => H - 4 - (v / max) * (H - 12);
  const path = vals => { let d = '', pen = false; vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; }); return d; };
  const paths = series.map(s => `<path class="chln ${s.cls}" d="${path(s.vals)}" vector-effect="non-scaling-stroke"/>`).join('');
  const hits = labels.map((l, i) => `<rect x="${Math.max(0, x(i) - W / n / 2)}" y="0" width="${W / n}" height="${H}" fill="transparent" data-tip="${esc(`${opts.prefix ?? 'Week of '}${l}: ${series.filter(s => s.vals[i] != null).map(s => `${s.name} ${s.vals[i]}`).join(', ') || 'no data yet'}`)}"/>`).join('');
  const target = tg ? `<line class="chtgl" x1="0" x2="${W}" y1="${y(tg)}" y2="${y(tg)}" vector-effect="non-scaling-stroke"/>` : '';
  const now = opts.nowAt != null ? `<line class="chnow" x1="${x(opts.nowAt)}" x2="${x(opts.nowAt)}" y1="0" y2="${H}" vector-effect="non-scaling-stroke"/>` : '';
  const legend = series.length > 1 ? `<div class="chleg">${series.map(s => `<span><i class="${s.cls}"></i>${esc(s.name)}${s.last != null ? ` <b>${s.last}</b>` : ''}</span>`).join('')}</div>` : '';
  return `<div class="chline"><div class="chplot"><span class="chmax">${max}</span><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(series.map(s => `${s.name}: ${s.vals.map(v => v ?? '–').join(', ')}`).join('; '))}"><line class="chbase" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" vector-effect="non-scaling-stroke"/>${target}${now}${paths}${hits}</svg></div>
  <div class="chx"><span>${labels[0]}</span><span>${labels[n >> 1]}</span><span>${labels[n - 1]}</span></div>${legend}${opts.note || ''}</div>`;
}
function trendChart(c, items) {
  const w = chartWeeks(), end = d => addD(d, 6), tg = +c.target || 0;
  const made = w.map(d => items.filter(i => { const cd = createdDay(i); return cd && cd >= d && cd <= end(d); }).length);
  const done = w.map(d => items.filter(i => i.doneAt && i.doneAt >= d && i.doneAt <= end(d)).length);
  return lineChart([{ name: 'Created', cls: 'c1', vals: made, last: made.at(-1) }, { name: 'Completed', cls: 'c2', vals: done, last: done.at(-1) }], w.map(d => fd(d)), tg, { note: note(tg && `target of ${tg} a week`) });
}
function openOverTime(c, items) {
  const w = chartWeeks(), tg = +c.target || 0;
  const vals = w.map(d => openAt(items, addD(d, 6) > M.today ? M.today : addD(d, 6)));
  return lineChart([{ name: 'Open', cls: 'c1', vals }], w.map(d => fd(d)), tg, { note: note(tg && `target of ${tg}`) });
}
function burndownChart(c, items) {
  if (!c.end) return '<p class="mu sm">Edit the chart to set a finish date.</p>';
  const end = c.end, start0 = monday(addD(M.today, -7 * 7)); // up to 8 weeks of history
  const first = items.reduce((m, i) => { const cd = createdDay(i); return cd && cd < m ? cd : m; }, M.today);
  const start = monday(first > start0 ? first : start0), pts = [];
  for (let d = start; d <= monday(end > M.today ? end : M.today) && pts.length < 60; d = addD(d, 7)) pts.push(d);
  if (pts.at(-1) < end && end > M.today) pts.push(end);
  const day = d => (d > M.today ? null : d);
  const actual = pts.map(d => (day(d) ? openAt(items, d) : null)), nowAt = pts.findIndex(d => d > M.today);
  const nowIdx = nowAt === -1 ? pts.length - 1 : nowAt - 1;
  actual[nowIdx] = openAt(items, M.today);
  // Needed pace: from what's open today down to zero on the finish date.
  const left = actual[nowIdx], span = Math.max(1, pts.length - 1 - nowIdx);
  const ideal = pts.map((d, i) => (i < nowIdx ? null : Math.max(0, Math.round(left * (1 - (i - nowIdx) / span) * 10) / 10)));
  const days = Math.round((pd(end) - pd(M.today)) / 864e5);
  const msg = end < M.today ? `The finish date (${fd(end)}) has passed with ${plural(left, 'item')} still open.` : `${plural(left, 'item')} open, ${plural(days, 'day')} to go (finish ${fd(end)}).`;
  return lineChart([{ name: 'Still open', cls: 'c1', vals: actual, last: left }, { name: 'Needed pace', cls: 'c3', vals: ideal }], pts.map(d => fd(d)), 0, { nowAt: nowIdx, prefix: '', note: `<p class="mu sm chnote">${msg}</p>` });
}
function goalChart(c, items) {
  const n = items.length, tg = +c.target || 0, p = tg ? Math.round((n / tg) * 100) : 0;
  return `<div class="chgoal"><div class="chbig">${n}${tg ? `<span> of ${tg}</span>` : ''}</div>
  ${tg ? `<span class="pb chgp"><i style="width:${Math.min(100, p)}%"></i></span><span class="mu sm">${p}% of the target</span>` : `<span class="mu sm">${n === 1 ? 'item matches' : 'items match'}${c.q ? ' ' + esc(c.q) : ''}</span>`}</div>`;
}

function autoTitle(c) {
  const k = c.kind || 'bars', by = BY[c.by || 'status'].toLowerCase();
  return {
    bars: `Items by ${by}`, stacked: `Items by ${by}, by status`, donut: `Share by ${by}`, grid: `${BY[c.by || 'who']} × ${BY[c.by2 || 'status'].toLowerCase()}`,
    progress: `Average progress by ${BY[c.by || 'project'].toLowerCase()}`, ahead: 'Due per week', trend: 'Created and completed', open: 'Open items over time',
    burndown: 'Burndown', goal: c.target ? 'Progress to target' : 'Count',
  }[k];
}
function chartCard(c) {
  const items = vis().filter(compile(c.q || '')), k = c.kind || 'bars';
  const body = { goal: goalChart, trend: trendChart, open: openOverTime, burndown: burndownChart, ahead: aheadChart, donut: donutChart, grid: gridChart, progress: progressChart }[k]?.(c, items) ?? barChart(c, items, k === 'stacked');
  const title = c.title || autoTitle(c);
  return fold('chart:' + c.id, `chc ovsec ${c.wide ? 'wide' : ''}`,
    `<span class="chh"><h3>${esc(title)}</h3><span class="mu sm">${plural(items.length, 'item')}${c.q ? ' · ' + esc(c.q) : ''}</span></span><button class="btn sm ghost" type="button" data-chact="edit" data-id="${esc(c.id)}" aria-label="Edit chart ${esc(title)}">Edit</button>`,
    `<div class="chbody">${body}</div>`);
}

// Called by the Overview view.
export function chartsHtml() {
  const list = allCharts();
  return fold('charts', 'ovsec charts', `<h3>Charts</h3><span class="mu sm">${list.length || ''}</span>`,
    list.length ? `<div class="chgrid">${list.map(chartCard).join('')}</div>`
      : '<div class="chempty"><p class="mu">Add charts here: counts and shares, grids, progress, deadlines ahead, trends, burndowns, or progress towards a target.</p><button class="btn sm" type="button" data-chact="new">Add a chart</button></div>');
}
export const chartsButton = () => '<button class="btn sm" type="button" data-chact="new">Add chart</button>';

/* ---------- editing ---------- */
let chartEditing = null;
function chartEditor(c) {
  if (!canEdit()) return;
  chartEditing = c ? { ...c } : { id: uid(), kind: 'bars', by: 'status', by2: 'status', q: '', title: '', target: '', end: '', wide: false, order: Date.now(), isNew: true };
  const e = chartEditing, byOpts = cur => Object.entries(BY).map(([k, n]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${n}</option>`).join('');
  modal(`<h2>${e.isNew ? 'New chart' : 'Edit chart'}</h2>
  <label class="fld">Title<input id="chT" value="${esc(e.title || '')}" placeholder="${esc(autoTitle(e))}" maxlength="80"></label>
  <label class="fld">Which items<input id="chQ" value="${esc(e.q || '')}" placeholder='All items, or a filter such as #EPACC is:open' autocomplete="off" spellcheck="false"></label>
  <p class="mu sm" id="chCount"></p>
  <div class="dgrid"><label>Show as<select id="chK">${Object.entries(KINDS).map(([k, n]) => `<option value="${k}" ${k === e.kind ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label id="chByL"><span id="chByT">Count by</span><select id="chB">${byOpts(e.by || 'status')}</select></label>
    <label id="chBy2L">Across<select id="chB2">${byOpts(e.by2 || 'status')}</select></label>
    <label id="chGL"><span id="chGT">Target</span><input id="chG" type="number" min="0" value="${esc(String(e.target || ''))}" placeholder="Optional"></label>
    <label id="chEL">Finish by<input id="chE" type="date" value="${esc(e.end || '')}"></label>
    <label>Width<select id="chW"><option value="">Normal</option><option value="wide" ${e.wide ? 'selected' : ''}>Wide</option></select></label></div>
  <p class="mu sm" id="chHint"></p>
  <div class="mfoot">${e.isNew ? '' : '<button class="btn ghost" type="button" data-chact="move" data-dir="-1">Move earlier</button><button class="btn ghost" type="button" data-chact="move" data-dir="1">Move later</button><button class="btn danger" type="button" data-chact="delete">Delete</button>'}<span class="sp"></span><button class="btn ghost" type="button" data-act="closeModal">Cancel</button><button class="btn pri" type="button" data-chact="save">Save</button></div>`, 'chm');
  syncEditor();
}
const HINTS = {
  bars: 'One bar per group. Click a bar to filter every view to it.',
  stacked: 'Each bar split into To do, In progress, Review and Done.',
  donut: 'Each slice is a share of the whole; up to 8 slices, the rest grouped.',
  grid: 'Counts where two things meet, e.g. person × status. Click a cell to filter.',
  progress: 'The average progress of the items in each group.',
  ahead: 'Open items due in each of the next 8 weeks, with anything overdue first.',
  trend: 'How many items were created and completed in each of the last 12 weeks.',
  open: 'How many items were open at the end of each of the last 12 weeks.',
  burndown: 'Open items over time, and the pace needed from today to reach zero by the finish date.',
  goal: 'How many items match. Add a target to show progress towards it.',
};
function syncEditor() {
  const k = $('#chK').value, q = $('#chQ').value;
  $('#chByL').hidden = !USES_BY.includes(k);
  $('#chByT').textContent = k === 'grid' ? 'Rows' : 'Count by';
  $('#chBy2L').hidden = k !== 'grid';
  $('#chGL').hidden = !TARGET[k];
  $('#chGT').textContent = TARGET[k] || 'Target';
  $('#chEL').hidden = k !== 'burndown';
  $('#chHint').textContent = HINTS[k] + ' The filter bar at the top narrows every chart too.';
  let n = 0, bad = false;
  try { n = vis().filter(compile(q)).length; } catch (err) { bad = true; }
  $('#chCount').textContent = bad ? 'That filter can’t be read.' : `${plural(n, 'item')} match now.`;
}
function saveChart() {
  const e = chartEditing;
  if (!e || !canEdit()) return;
  const o = { id: e.id, title: $('#chT').value.trim(), q: $('#chQ').value.trim(), kind: $('#chK').value, by: $('#chB').value, by2: $('#chB2').value,
    target: Math.max(0, +$('#chG').value || 0), end: $('#chE').value, wide: $('#chW').value === 'wide', order: e.order };
  if (o.kind === 'burndown' && !o.end) { toast('A burndown needs a finish date.'); $('#chE').focus(); return; }
  if (o.kind === 'grid' && o.by === o.by2) { toast('Pick two different things for the rows and the columns.'); $('#chB2').focus(); return; }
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
    e.preventDefault(); // an Edit button inside a section's title row shouldn't also fold it
    const a = el.dataset.chact;
    if (a === 'new') chartEditor(null);
    else if (a === 'edit') chartEditor(C.charts.get(el.dataset.id));
    else if (a === 'save') saveChart();
    else if (a === 'move') moveChart(+el.dataset.dir);
    else if (a === 'delete' && armedChart(el) && canEdit()) { del('charts', chartEditing.id); closeModal(); toast('Chart deleted'); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'chQ') syncEditor(); });
  document.addEventListener('change', e => { if (e.target.id === 'chK') syncEditor(); });
  // Remember folded sections ('toggle' doesn't bubble, so listen while it travels down).
  document.addEventListener('toggle', e => {
    const k = e.target.dataset && e.target.dataset.ovk;
    if (!k) return;
    const f = folded();
    if (e.target.open) f.delete(k); else f.add(k);
    LS.set('fl-ovcol', [...f]);
  }, true);
  // Hover details for bars, slices, cells and weeks.
  document.addEventListener('mousemove', e => {
    const el = e.target.closest && e.target.closest('.charts [data-tip]');
    if (el) tip(el.dataset.tip, e.clientX, e.clientY); else if (e.target.closest && e.target.closest('.charts')) hideTip();
  });
  document.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('.charts') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.charts'))) hideTip(); });
}
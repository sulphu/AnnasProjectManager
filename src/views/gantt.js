import { esc, fd, ds, pd, addD, diffD, MON, MONL, IC } from '../util.js';
import { I, M, ui, kids, desc, prog, isOver } from '../state.js';
import { flat, filtering } from '../query.js';
import { ini, emptyAll, emptyFilter } from '../ui.js';

export const ZOOM = { day: 34, week: 14, month: 4 }; // pixels per day

function gbar(it, G) {
  const p = prog(it), who = it.who.length ? it.who.map(ini).join(', ') : '';
  if (it.start) {
    const e = it.due && it.due >= it.start ? it.due : it.start;
    const x = diffD(G.r0, it.start) * G.px, w = (diffD(it.start, e) + 1) * G.px;
    return `<div class="gb t-${it.type} ${isOver(it) ? 'od' : ''} ${it.status === 'done' ? 'dn' : ''}" data-gbar="${it.id}" style="left:${x}px;width:${w}px" title="${esc(it.title)}: ${fd(it.start)} – ${fd(e)} · ${p}%"><i style="width:${p}%"></i><span class="h hl" data-h="l"></span><span class="h hr" data-h="r"></span></div>${who ? `<span class="gx" style="left:${x + w + 8}px">${esc(who)}</span>` : ''}`;
  }
  if (it.due) {
    const x = diffD(G.r0, it.due) * G.px + G.px / 2;
    return `<div class="gm t-${it.type}" data-gbar="${it.id}" data-ms="1" style="left:${x}px" title="${esc(it.title)}: due ${fd(it.due)}"></div>${who ? `<span class="gx" style="left:${x + 14}px">${esc(who)}</span>` : ''}`;
  }
  const ch = desc(it.id).flatMap(k => [k.start, k.due]).filter(Boolean).sort();
  if (ch.length) { const x = diffD(G.r0, ch[0]) * G.px, w = (diffD(ch[0], ch[ch.length - 1]) + 1) * G.px; return `<span class="gsum" style="left:${x}px;width:${w}px" title="Range of sub-items"></span>`; }
  return '<span class="gh">Click to schedule</span>';
}

export function vGantt(p) {
  const rows = flat(), px = ZOOM[p.zoom] || 14, today = M.today;
  let mn = today, mx = today;
  for (const { it } of rows) for (const v of [it.start, it.due]) if (v) { if (v < mn) mn = v; if (v > mx) mx = v; }
  let r0 = addD(mn, -14);
  r0 = addD(r0, -((pd(r0).getDay() + 6) % 7)); // start on a Monday
  const r1 = addD(mx, p.zoom === 'month' ? 120 : 45), days = diffD(r0, r1) + 1, W = days * px;
  const G = (p.G = { r0, px, days });
  let mo = '', tk = '', ov = '';
  // One strip per month. Each label stays inside its own strip (sticking to the left edge while
  // its month is on screen), so labels can never pile up on top of each other.
  const end = addD(r1, 1);
  for (let d = pd(r0); ds(d) < end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const s = ds(d) < r0 ? r0 : ds(d), nx = ds(new Date(d.getFullYear(), d.getMonth() + 1, 1)), e = nx < end ? nx : end;
    const w = diffD(s, e) * px, m = pd(s), full = `${MONL[m.getMonth()]} ${m.getFullYear()}`;
    mo += `<span class="gmo" style="left:${diffD(r0, s) * px}px;width:${w}px" title="${full}"><b>${w >= 130 ? full : `${MON[m.getMonth()]} ${m.getFullYear()}`}</b></span>`;
  }
  for (let i = 0; i < days; i++) {
    const dd = pd(addD(r0, i)), wd = dd.getDay();
    if (p.zoom === 'day') tk += `<span class="gtk ${wd % 6 ? '' : 'we'}" style="left:${i * px + px / 2}px;transform:translateX(-50%)">${dd.getDate()}</span>`;
    else if (p.zoom === 'week' && wd === 1) tk += `<span class="gtk" style="left:${i * px + 3}px">${dd.getDate()}</span>`;
    if (p.zoom !== 'month' && wd === 6) ov += `<span class="gwe" style="left:${i * px}px;width:${2 * px}px"></span>`;
  }
  const tx = diffD(r0, today) * px + px / 2;
  ov += `<span class="gtd" style="left:${tx}px"></span>`;
  const body = rows.map(({ it, d, match }) => {
    const k = kids(it.id), c = ui.col.has(it.id) && !filtering();
    return `<div class="gr lv-${it.type} ${match ? '' : 'dim'} ${it.status === 'done' ? 'isdone' : ''}" style="--d:${d}"><div class="gl" data-open="${it.id}" tabindex="0">${k.length ? `<button class="chev ${c ? '' : 'o'}" data-tog="${it.id}" aria-label="${c ? 'Expand' : 'Collapse'}">${IC.chev}</button>` : '<span class="chev"></span>'}<span class="ttl">${esc(it.title)}</span></div><div class="gt" data-sched="${it.id}">${gbar(it, G)}</div></div>`;
  }).join('');
  return {
    title: 'Gantt',
    fill: true,
    tools: `<div class="seg" role="group" aria-label="Zoom">${['day', 'week', 'month'].map(z => `<button aria-pressed="${p.zoom === z}" data-act="zoom" data-z="${z}">${z[0].toUpperCase() + z.slice(1)}</button>`).join('')}</div><button class="btn sm ghost" data-act="gToday">Today</button><span class="sp"></span><span class="mu sm hint">Drag bars to move, edges to resize</span>`,
    body: !I.size ? emptyAll() : rows.length ? `<div class="gwrap"><div class="gin" style="--lw:240px;--W:${W}px"><div class="ghd"><div class="gc">Item</div><div class="gsc">${mo}${tk}<span class="gtdl ${p.zoom === 'month' ? 'lo' : ''}" style="left:${tx}px">Today</span></div></div><div class="gov">${ov}</div>${body}</div></div>` : emptyFilter(),
  };
}
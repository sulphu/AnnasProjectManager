import { esc, ds, pd, addD, MONL, IC } from '../util.js';
import { M, isOver, crumb } from '../state.js';
import { vis, byDue } from '../query.js';
import { repH } from '../ui.js';
import { upcoming, describeRepeat } from '../repeat.js';

export const cchip = (it, from) => `<div class="cc t-${it.type} ${isOver(it) ? 'od' : ''} ${it.status === 'done' ? 'isdone' : ''}" data-card="${it.id}" data-from="${from}" data-open="${it.id}" tabindex="0" title="${esc(it.title)}${it.parent ? ' · ' + esc(crumb(it)) : ''}"><span>${esc(it.title)}</span>${repH(it)}</div>`;
// A future repeat: shown faintly, opens the current one.
const gchip = it => `<div class="cc ghost t-${it.type}" data-open="${it.id}" tabindex="0" title="${esc(it.title)} · ${esc(describeRepeat(it.repeat))}"><span>${esc(it.title)}</span><span class="rep">↻</span></div>`;

// Items on a given day: by due date, or across start..due in "ranges" mode.
export function itemsOnDay(p, d) {
  return vis().filter(it => (p.calMode === 'span' && it.start && it.due ? it.start <= d && it.due >= d : (it.due || it.start) === d)).sort(byDue);
}

export function vCal(p) {
  const m0 = p.cal || (p.cal = M.today.slice(0, 8) + '01'), f = pd(m0), st = new Date(f);
  st.setDate(1 - ((f.getDay() + 6) % 7));
  const by = new Map(), push = (d, it) => { if (!by.has(d)) by.set(d, []); by.get(d).push(it); }, items = vis();
  for (const it of items) {
    if (p.calMode === 'span' && it.start && it.due && it.due > it.start) { let d = it.start, n = 0; while (d <= it.due && n++ < 400) { push(d, it); d = addD(d, 1); } }
    else { const d = it.due || it.start; if (d) push(d, it); }
  }
  const g0 = ds(st), gh = new Map();
  for (const it of items) for (const d of upcoming(it, g0, addD(g0, 41))) { if (!gh.has(d)) gh.set(d, []); gh.get(d).push(it); }
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(st); d.setDate(st.getDate() + i);
    if (i === 35 && d.getMonth() !== f.getMonth()) break;
    const s = ds(d), l = (by.get(s) || []).sort(byDue);
    cells += `<div class="cd ${d.getMonth() !== f.getMonth() ? 'out' : ''} ${s === M.today ? 'td' : ''}" data-drop="${s}" data-kind="day"><div class="cdh"><span class="dn">${d.getDate()}</span><span class="cnt">${l.length ? l.length : ''}</span><button class="ib xs plus" data-act="addOn" data-d="${s}" aria-label="Add item on ${d.getDate()} ${MONL[d.getMonth()]}">${IC.plus}</button></div>${l.slice(0, 4).map(it => cchip(it, 'cal')).join('')}${(gh.get(s) || []).slice(0, Math.max(0, 4 - l.length)).map(gchip).join('')}${l.length > 4 ? `<button class="more" data-act="more" data-d="${s}">+${l.length - 4} more</button>` : ''}</div>`;
  }
  const uns = items.filter(i => !i.start && !i.due && i.status !== 'done');
  return {
    title: `${MONL[f.getMonth()]} ${f.getFullYear()}`,
    tools: `<button class="ib" data-act="calPrev" aria-label="Previous month">${IC.left}</button><button class="btn sm ghost" data-act="calToday">Today</button><button class="ib" data-act="calNext" aria-label="Next month">${IC.right}</button><span class="sp"></span><div class="seg" role="group" aria-label="Show">${[['due', 'Due dates'], ['span', 'Ranges']].map(([k, n]) => `<button aria-pressed="${p.calMode === k}" data-act="calMode" data-m="${k}">${n}</button>`).join('')}</div>`,
    body: `<div class="calw"><div><div class="wk">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div>${d}</div>`).join('')}</div><div class="calg">${cells}</div></div>
    <aside class="uns"><h3>Unscheduled</h3><p class="mu sm">Drag onto a day to set a due date.</p>${uns.map(it => cchip(it, 'uns')).join('') || '<p class="mu sm">Everything open has a date.</p>'}</aside></div>`,
  };
}
// Repeating items: the rule, how it reads, and the dates of the next ones.
// A rule is { n, unit: 'd' | 'w' | 'm' | 'y', until: 'YYYY-MM-DD' or '', fromDone, day }.
// "day" keeps monthly and yearly repeats on the same day of the month (31 Jan -> 28 Feb -> 31 Mar).
import { pd, ds, addD, diffD, fd } from './util.js';

export const RUNITS = { d: ['day', 'days'], w: ['week', 'weeks'], m: ['month', 'months'], y: ['year', 'years'] };
export const PRESETS = { d1: 'Daily', w1: 'Weekly', w2: 'Every 2 weeks', m1: 'Monthly', y1: 'Yearly' };

export function normRepeat(r) {
  if (!r || typeof r !== 'object' || !RUNITS[r.unit]) return null;
  return {
    n: Math.max(1, Math.min(999, Math.round(+r.n) || 1)),
    unit: r.unit,
    until: /^\d{4}-\d\d-\d\d$/.test(r.until) ? r.until : '',
    fromDone: !!r.fromDone,
    day: Math.max(0, Math.min(31, Math.round(+r.day) || 0)),
  };
}
export const presetOf = r => (!r ? 'none' : PRESETS[r.unit + r.n] ? r.unit + r.n : 'custom');

export function describeRepeat(r) {
  if (!r) return '';
  let s = PRESETS[r.unit + r.n] || `Every ${r.n} ${RUNITS[r.unit][r.n === 1 ? 0 : 1]}`;
  if (r.fromDone) s += ' (from when it’s done)';
  if (r.until) s += ', until ' + fd(r.until);
  return s;
}

// The date k repeats after s.
export function stepDate(s, r, k = 1) {
  const n = r.n * k;
  if (r.unit === 'd') return addD(s, n);
  if (r.unit === 'w') return addD(s, 7 * n);
  const d = pd(s), day = r.day || d.getDate();
  const t = new Date(d.getFullYear(), d.getMonth() + (r.unit === 'y' ? 12 * n : n), 1);
  t.setDate(Math.min(day, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return ds(t);
}

// Where the next one goes when this one is ticked done, or null once the series has ended.
// A late item jumps to the first repeat on or after today rather than making a pile of overdue copies.
export function nextOf(it, today) {
  const r = it.repeat, anchor = it.due || it.start || '';
  if (!r) return null;
  const day = r.fromDone ? 0 : r.day || (anchor ? pd(anchor).getDate() : 0);
  let next;
  if (r.fromDone || !anchor) next = stepDate(today, { ...r, day: 0 });
  else {
    let k = 1;
    next = stepDate(anchor, { ...r, day }, k);
    while (next < today && k < 5000) next = stepDate(anchor, { ...r, day }, ++k);
  }
  if (r.until && next > r.until) return null;
  return { anchor: next, delta: anchor ? diffD(anchor, next) : 0, day, dated: !!anchor };
}

// Future repeats between two dates, for showing faintly on the calendar.
export function upcoming(it, from, to, max = 40) {
  const r = it.repeat, anchor = it.due || it.start;
  if (!r || !anchor || it.repeatedTo || it.status === 'done') return [];
  const rr = { ...r, day: r.day || pd(anchor).getDate() }, out = [];
  for (let k = 1; out.length < max && k < 3000; k++) {
    const d = stepDate(anchor, rr, k);
    if (d > to || (r.until && d > r.until)) break;
    if (d >= from) out.push(d);
  }
  return out;
}
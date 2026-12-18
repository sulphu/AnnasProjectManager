// The filter language used by the filter bar, board columns and quick add.
//   #tag  #"tag with spaces"  #a|#b  -#tag  @person  @group  @me  @none
//   due<24/12/2026  start>=+7d  due:none  status:doing  type:task  p:high
//   is:overdue|open|done|blocked|unscheduled|unassigned|repeating  progress<50  in:"Project"
import { pad, ds, T0, addD, SN, TN, PN, STS, PRI } from './util.js';
import { I, M, ui, prog, isOver, isBlocked, ancestors, kids, whoMatches, myName } from './state.js';

export function tokenize(s) {
  const out = [];
  const re = /(-?)(?:([#@])(?:"([^"]*)"|([^\s"]+))|([a-z]+)(<=|>=|:|<|>|=)(?:"([^"]*)"|(\S+))|"([^"]*)"|(\S+))/gi;
  let m;
  while ((m = re.exec(s))) {
    const neg = m[1] === '-';
    if (m[2]) out.push({ k: m[2] === '#' ? 'tag' : 'who', v: m[3] ?? m[4], neg });
    else if (m[5]) out.push({ k: m[5].toLowerCase(), op: m[6], v: m[7] ?? m[8], neg });
    else out.push({ k: 'text', v: m[9] ?? m[10], neg, raw: m[0] });
  }
  return out;
}

// Accepts 24/12/2026, 24/12, 2026-12-24, today, tomorrow, yesterday, +3d, -1w, +2m, eow, eom.
export function parseDate(v) {
  v = String(v || '').toLowerCase().trim();
  const t = T0(), ts = ds(t);
  if (v === 'today') return ts;
  if (v === 'tomorrow') return addD(ts, 1);
  if (v === 'yesterday') return addD(ts, -1);
  let m = v.match(/^([+-]\d+)([dwm]?)$/);
  if (m) {
    const n = +m[1], u = m[2] || 'd';
    if (u === 'm') { const d = new Date(t); d.setMonth(d.getMonth() + n); return ds(d); }
    return addD(ts, n * (u === 'w' ? 7 : 1));
  }
  if (v === 'eow') return addD(ts, (7 - t.getDay()) % 7);
  if (v === 'eom') return ds(new Date(t.getFullYear(), t.getMonth() + 1, 0));
  m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  m = v.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/);
  if (m) { let y = m[3] ? +m[3] : t.getFullYear(); if (y < 100) y += 2000; return y + '-' + pad(m[2]) + '-' + pad(m[1]); }
  return null;
}

// "before 24/12", "after today", "on eow", "by +7d" -> before:24/12 etc. Only when a real date follows.
export const friendlyDates = q => String(q || '').replace(/\b(before|after|on|by)\s+(\S+)/gi, (m, k, v) => (parseDate(v) ? k + ':' + v : m));
const DATE_WORD = { before: '<', after: '>', on: '=', by: '<=' };
const looksLikeDate = v => /^\d{1,2}\/\d{1,2}(\/\d{2,4})?$|^\d{4}-\d{1,2}-\d{1,2}$/.test(v);

const cmpOp = (a, op, b) => (op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : a === b);

// Turns a query string into a predicate. Terms are ANDed; "|" inside a term means OR.
export function compile(q) {
  const tests = [];
  for (const t of tokenize(friendlyDates(q))) {
    const vals = String(t.v || '').split('|').map(x => x.replace(/^[#@]/, '').trim().toLowerCase()).filter(Boolean);
    if (!vals.length && t.k !== 'text') continue;
    let f = null;
    switch (t.k) {
      case 'tag': f = it => it.tags.some(g => vals.includes(g.toLowerCase())); break;
      case 'who': { const want = new Set(vals.flatMap(whoMatches)), none = vals.includes('none'); f = it => (none && !it.who.length) || it.who.some(w => want.has(w.toLowerCase())); break; }
      case 'due': case 'start': {
        const k = t.k;
        if (vals[0] === 'none') { f = it => !it[k]; break; }
        const d = parseDate(t.v);
        if (!d) break;
        f = it => !!it[k] && cmpOp(it[k], t.op === ':' ? '=' : t.op, d);
        break;
      }
      case 'status': case 's': f = it => vals.some(v => it.status === v || SN[it.status].toLowerCase() === v || (v === 'open' && it.status !== 'done')); break;
      case 'type': f = it => vals.some(v => it.type === v || it.type.startsWith(v) || TN[it.type].toLowerCase() === v); break;
      case 'priority': case 'p': f = it => vals.some(v => it.priority === v || PN[it.priority].toLowerCase().startsWith(v)); break;
      case 'progress': { const n = +t.v; if (isNaN(n)) break; f = it => cmpOp(prog(it), t.op === ':' ? '=' : t.op, n); break; }
      case 'is': f = it => vals.every(v => (v === 'overdue' ? isOver(it) : v === 'open' ? it.status !== 'done' : v === 'done' ? it.status === 'done' : v === 'blocked' ? isBlocked(it) : v === 'unscheduled' ? !it.start && !it.due : v === 'unassigned' ? !it.who.length : v === 'repeating' || v === 'recurring' ? !!it.repeat && !it.repeatedTo : true)); break;
      case 'in': case 'under': f = it => [it, ...ancestors(it)].some(a => vals.some(v => a.title.toLowerCase().includes(v))); break;
      case 'before': case 'after': case 'on': case 'by': {
        const d = parseDate(t.v), op = DATE_WORD[t.k];
        if (d) f = it => !!it.due && cmpOp(it.due, op, d);
        break;
      }
      case 'text':
        if (looksLikeDate(t.v) && parseDate(t.v)) { const d = parseDate(t.v); f = it => it.due === d; break; } // a bare date means "due on"
        f = it => vals.some(v => (it.title + ' ' + it.notes + ' ' + it.key).toLowerCase().includes(v)); break;
      default: { const s = (t.k + t.op + t.v).toLowerCase(); f = it => (it.title + ' ' + it.notes).toLowerCase().includes(s); }
    }
    if (f) tests.push(t.neg ? it => !f(it) : f);
  }
  return it => tests.every(f => f(it));
}

// "every week", "every 2 months", "every other week", "every monday", "repeat:monthly", plus "until 31/3".
const RUNIT = { day: 'd', week: 'w', month: 'm', year: 'y' };
const RWORD = { daily: [1, 'd'], weekly: [1, 'w'], fortnightly: [2, 'w'], biweekly: [2, 'w'], monthly: [1, 'm'], quarterly: [3, 'm'], yearly: [1, 'y'], annually: [1, 'y'] };
const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export function parseRepeat(v) {
  let repeat = null, due = '';
  v = String(v || '').replace(/\bevery\s+(?:(other)\s+|(\d+)\s+)?(day|week|month|year)s?\b/i, (m, o, n, u) => { repeat = { n: o ? 2 : +n || 1, unit: RUNIT[u.toLowerCase()] }; return ' '; });
  if (!repeat) v = v.replace(/\bevery\s+(mon|tue|wed|thu|fri|sat|sun)[a-z]*/i, (m, d) => { const t = T0(); due = addD(ds(t), (WD.indexOf(d.toLowerCase()) - t.getDay() + 7) % 7); repeat = { n: 1, unit: 'w' }; return ' '; });
  if (!repeat) v = v.replace(/(^|\s)repeat:(\d*)([a-z]+)/i, (m, sp, n, w) => {
    w = w.toLowerCase();
    const u = RUNIT[w.replace(/s$/, '')] || (/^[dwmy]$/.test(w) ? w : '');
    repeat = RWORD[w] ? { n: RWORD[w][0], unit: RWORD[w][1] } : u ? { n: +n || 1, unit: u } : null;
    return repeat ? sp : m;
  });
  if (repeat) v = v.replace(/\buntil\s+(\S+)/i, (m, d) => { const x = parseDate(d); if (!x) return m; repeat.until = x; return ' '; });
  return { repeat, due, rest: v.replace(/\s+/g, ' ').trim() };
}

// "Book flights #EPACC @Vicky due:20/12 !high every week" -> fields for a new item.
export function parseQuick(v) {
  const o = { title: '', tags: [], who: [], due: '', start: '', priority: 'med', status: 'todo', repeat: null };
  const words = [], r = parseRepeat(v);
  for (const t of tokenize(friendlyDates(r.rest))) {
    const pri = t.k === 'text' && /^!/.test(t.v) && PRI.find(p => p.startsWith(t.v.slice(1).toLowerCase()));
    if (t.k === 'tag' && !t.neg) { if (t.v && !o.tags.includes(t.v)) o.tags.push(t.v); }
    else if (t.k === 'who' && !t.neg) { if (t.v) o.who.push(t.v.toLowerCase() === 'me' && myName() ? myName() : t.v); }
    else if ((t.k === 'due' || t.k === 'start') && parseDate(t.v)) o[t.k] = parseDate(t.v);
    else if ((t.k === 'by' || t.k === 'on' || t.k === 'before') && parseDate(t.v)) o.due = parseDate(t.v);
    else if (pri) o.priority = pri;
    else if (t.k === 'status' && STS.includes(String(t.v).toLowerCase())) o.status = t.v.toLowerCase();
    else words.push(t.k === 'text' ? t.raw || t.v : (t.neg ? '-' : '') + (t.k === 'tag' ? '#' : t.k === 'who' ? '@' : t.k + t.op) + t.v);
  }
  o.title = words.join(' ').trim();
  if (r.repeat) { o.repeat = r.repeat; if (r.due && !o.due) o.due = r.due; }
  return o;
}

export function setFilter() { M.gf = compile(ui.q + (ui.hide ? ' is:open' : '')); }
export const filtering = () => !!(ui.q.trim() || ui.hide);
export const vis = () => [...I.values()].filter(M.gf);
// Matching items plus their ancestors, so trees keep their shape when filtered.
export function treeSet() { const m = new Set(); for (const it of I.values()) if (M.gf(it)) { m.add(it.id); for (const a of ancestors(it)) m.add(a.id); } return m; }
export function flat() {
  const set = treeSet(), out = [], f = filtering();
  (function walk(p, d) { for (const it of kids(p)) { if (!set.has(it.id)) continue; out.push({ it, d, match: M.gf(it) }); if (f || !ui.col.has(it.id)) walk(it.id, d + 1); } })(null, 0);
  return out;
}
export function allFlat() { const out = []; (function walk(p, d) { for (const it of kids(p)) { out.push({ it, d }); walk(it.id, d + 1); } })(null, 0); return out; }
export const qtag = t => (/[\s"|]/.test(t) ? `#"${t.replace(/"/g, '')}"` : '#' + t);
export const qwho = n => (/[\s"|]/.test(n) ? `@"${n.replace(/"/g, '')}"` : '@' + n);
export const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || PRI.indexOf(a.priority) - PRI.indexOf(b.priority);

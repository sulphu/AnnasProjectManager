// Suggestions while typing: #tags, @people, dates and other filter terms.
// Works in the filter bar, board column filters, New item, the board's "+ Add task"
// lines and the details panel's "Add a sub-item" line.
import { $, esc, fd, STS, SN, TYPES, TN, PRI, PN } from './util.js';
import { peopleNames, allTags, myName, groupRec, membersOf } from './state.js';
import { parseDate, qtag, qwho } from './query.js';

const AC_IDS = ['q', 'ceQ', 'chQ', 'qaIn', 'dKidIn'];
const acTarget = el => !!el && el.tagName === 'INPUT' && (AC_IDS.includes(el.id) || !!el.closest('form.kadd'));
let acState = null; // { input, start, end, items, sel }

const AC_DATES = [['today', 'today'], ['tomorrow', 'tomorrow'], ['eow', 'end of this week'], ['+7d', 'in 7 days'], ['eom', 'end of this month'], ['+1m', 'in a month']];
const AC_OPS = { '<': 'before', '<=': 'on or before', '>': 'after', '>=': 'on or after', ':': 'on', '=': 'on' };
const AC_WORDS = { before: 'Due before', after: 'Due after', on: 'Due on', by: 'Due by' };
const AC_VALUES = {
  is: [['overdue', 'Overdue'], ['open', 'Not done'], ['done', 'Done'], ['blocked', 'Blocked'], ['unscheduled', 'No dates'], ['unassigned', 'No one assigned'], ['repeating', 'Repeating']],
  status: STS.map(s => [s, SN[s]]),
  type: TYPES.map(t => [t, TN[t]]),
  p: PRI.map(p => [p, PN[p]]),
};
AC_VALUES.s = AC_VALUES.status;
AC_VALUES.priority = AC_VALUES.p;

// Work out what to suggest from the text before the caret.
function acSuggest(before, forFilter) {
  let m = before.match(/(^|\s)(-?)([#@])(?:"([^"]*)|([^\s"]*))$/);
  if (m) {
    const neg = m[2], sym = m[3], typed = (m[4] ?? m[5] ?? '').toLowerCase(), start = before.length - (m[0].length - m[1].length);
    const pool = sym === '#'
      ? [...allTags().entries()].sort((a, b) => b[1] - a[1]).map(([t, c]) => ({ ins: neg + qtag(t), label: '#' + t, hint: `${c} item${c === 1 ? '' : 's'}` }))
      : [...(forFilter ? [{ ins: neg + '@none', label: '@none', hint: 'No one assigned' }] : []), { ins: neg + '@me', label: '@me', hint: myName() ? `You (${myName()})` : 'You' }, ...peopleNames().map(n => ({ ins: neg + qwho(n), label: '@' + n, hint: groupRec(n) ? `Group · ${membersOf(n).length} ${membersOf(n).length === 1 ? 'person' : 'people'}` : '' }))];
    const key = o => o.label.slice(1).toLowerCase();
    const items = pool.filter(o => key(o).includes(typed)).sort((a, b) => key(b).startsWith(typed) - key(a).startsWith(typed)).slice(0, 8);
    return { start, items };
  }
  m = before.match(/(^|\s)(-?)(due|start|before|after|on|by)(<=|>=|<|>|:|=)?([^\s]*)$/i);
  if (m && (m[4] || /^(due|start)$/i.test(m[3]) || m[5])) {
    const neg = m[2], key = m[3].toLowerCase(), op = m[4] || '', typed = m[5] || '', start = before.length - (m[0].length - m[1].length);
    const dateKey = key === 'due' || key === 'start';
    if (!forFilter && !op) return null; // in titles, only suggest once a date term is clearly started (due: / by:)
    const ops = dateKey ? (op ? [op] : forFilter ? ['<', ':', '>'] : [':']) : [':'];
    const typedDate = typed && parseDate(typed);
    const items = [];
    for (const o of ops) {
      const pre = neg + key + o;
      const what = dateKey ? (key === 'due' ? 'Due' : 'Starts') + (forFilter ? ' ' + AC_OPS[o] : '') : AC_WORDS[key];
      if (typedDate) items.push({ ins: pre + typed, label: pre + typed, hint: `${what} ${fd(typedDate)}` });
      for (const [v, w] of AC_DATES) if (!typed || v.startsWith(typed.toLowerCase()) || w.includes(typed.toLowerCase())) items.push({ ins: pre + v, label: pre + v, hint: `${what} ${fd(parseDate(v))} · ${w}` });
    }
    if (forFilter && dateKey && !typed) items.push({ ins: neg + key + ':none', label: key + ':none', hint: `No ${key === 'due' ? 'due' : 'start'} date` });
    return { start, items: items.slice(0, 9) };
  }
  m = forFilter && before.match(/(^|\s)(-?)(is|status|s|type|p|priority):([^\s]*)$/i);
  if (m) {
    const neg = m[2], key = m[3].toLowerCase(), typed = (m[4] || '').toLowerCase(), start = before.length - (m[0].length - m[1].length);
    const items = (AC_VALUES[key] || []).filter(([v, l]) => v.startsWith(typed) || l.toLowerCase().startsWith(typed)).map(([v, l]) => ({ ins: `${neg}${m[3]}:${v}`, label: `${m[3]}:${v}`, hint: l }));
    return { start, items };
  }
  return null;
}

function acBox() {
  let b = $('#ac');
  if (!b) { b = document.createElement('div'); b.id = 'ac'; b.setAttribute('role', 'listbox'); b.hidden = true; document.body.appendChild(b); }
  return b;
}
function acShow(input, res) {
  if (!res || !res.items.length) { acHide(); return; }
  acState = { input, start: res.start, end: input.selectionStart, items: res.items, sel: 0 };
  const box = acBox();
  box.innerHTML = res.items.map((o, i) => `<div role="option" id="aco${i}" class="aco" data-i="${i}" aria-selected="${i === 0}"><span>${esc(o.label)}</span>${o.hint ? `<span class="mu">${esc(o.hint)}</span>` : ''}</div>`).join('');
  const r = input.getBoundingClientRect();
  box.style.width = Math.max(280, Math.min(r.width, 440)) + 'px';
  box.style.left = Math.min(r.left, innerWidth - box.offsetWidth - 8) + 'px';
  box.style.top = r.bottom + 6 + 'px';
  box.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'ac');
  acMark();
}
function acHide() {
  if (acState) acState.input.setAttribute('aria-expanded', 'false');
  acState = null;
  const b = $('#ac');
  if (b) b.hidden = true;
}
function acMark() {
  const box = $('#ac');
  box.querySelectorAll('.aco').forEach((el, i) => el.setAttribute('aria-selected', i === acState.sel));
  acState.input.setAttribute('aria-activedescendant', 'aco' + acState.sel);
  box.querySelector(`[data-i="${acState.sel}"]`)?.scrollIntoView({ block: 'nearest' });
}
function acAccept(i) {
  const s = acState;
  if (!s) return;
  const o = s.items[i], v = s.input.value;
  const head = v.slice(0, s.start) + o.ins + ' ';
  s.input.value = head + v.slice(s.end).replace(/^\S*\s*/, '');
  s.input.setSelectionRange(head.length, head.length);
  acHide();
  s.input.dispatchEvent(new Event('input', { bubbles: true })); // let filters and previews update
}

export function initAutocomplete() {
  document.addEventListener('input', e => {
    const t = e.target;
    if (!acTarget(t)) return;
    acShow(t, acSuggest(t.value.slice(0, t.selectionStart), t.id === 'q' || t.id === 'ceQ' || t.id === 'chQ'));
  });
  // Capture phase, so Enter/Tab/Escape go to the list before anything else sees them.
  document.addEventListener('keydown', e => {
    if (!acState || e.target !== acState.input) return;
    const n = acState.items.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); acState.sel = (acState.sel + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; acMark(); }
    else if (e.key === 'Enter' || e.key === 'Tab') {
      const typed = acState.input.value.slice(acState.start, acState.end);
      if (e.key === 'Enter' && acState.items[acState.sel].ins === typed) { acHide(); return; } // already complete: let Enter submit
      e.preventDefault(); e.stopPropagation(); acAccept(acState.sel);
    }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); acHide(); }
  }, true);
  document.addEventListener('pointerdown', e => {
    const o = e.target.closest && e.target.closest('#ac .aco');
    if (o) { e.preventDefault(); e.stopPropagation(); acAccept(+o.dataset.i); }
    else if (!(e.target.closest && e.target.closest('#ac'))) acHide();
  }, true);
  document.addEventListener('focusout', e => { if (acState && e.target === acState.input) setTimeout(() => { if (acState && document.activeElement !== acState.input) acHide(); }, 0); });
  addEventListener('resize', acHide);
  document.addEventListener('scroll', e => { if (!(e.target.closest && e.target.closest('#ac'))) acHide(); }, true);
}

// Small HTML renderers plus modal, toast, tooltip, copy and download helpers.
import { $, esc, fd, SN, PN, TN, IC } from './util.js';
import { M, S, ui, hooks, isOver, isBlocked, crumb } from './state.js';
import { qtag } from './query.js';
import { describeRepeat } from './repeat.js';

export const hue = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export const ini = n => n.trim().split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
export const av = n => `<span class="av" style="--h:${hue(n)}" title="${esc(n)}">${esc(ini(n))}</span>`;
export const avs = list => (list.length ? `<span class="avs">${list.map(av).join('')}</span>` : '');
export const tagc = t => `<button class="tag" data-addq="${esc(qtag(t))}" title="Filter by #${esc(t)}">#${esc(t)}</button>`;
export const stc = s => `<span class="st st-${s}">${SN[s]}</span>`;
export const prc = p => (p === 'high' || p === 'urgent' ? `<span class="pr pr-${p}">${PN[p]}</span>` : '');
export const dueH = it => (it.due ? `<span class="due ${isOver(it) ? 'od' : ''}">${isOver(it) ? 'Overdue · ' : ''}${fd(it.due)}</span>` : '');
export const pbar = p => `<span class="pb"><i style="width:${p}%"></i></span>`;
export const tyb = t => `<span class="ty">${TN[t]}</span>`;
export const repH = it => (it.repeat && !it.repeatedTo ? `<span class="rep" title="${esc(describeRepeat(it.repeat))}" aria-label="Repeats: ${esc(describeRepeat(it.repeat))}">↻</span>` : '');
// Status badges shown beside a title: blocked, and the repeat mark.
export const blkH = it => (isBlocked(it) ? '<span class="pr pr-urgent">Blocked</span>' : '') + repH(it);
export const ckb = it => `<button class="ck ${it.status === 'done' ? 'on' : ''}" data-done="${it.id}" aria-label="Mark ${esc(it.title)} ${it.status === 'done' ? 'not done' : 'done'}">${IC.check}</button>`;
export const rowLi = it => `<li data-open="${it.id}" tabindex="0" class="${it.status === 'done' ? 'isdone' : ''}">${ckb(it)}<span class="rt"><span class="t1">${esc(it.title)}${repH(it)}</span>${it.parent ? `<span class="t2">${esc(crumb(it))}</span>` : ''}</span>${avs(it.who)}${dueH(it)}</li>`;
export const emptyFilter = () => `<div class="empty"><p>Nothing matches this filter.</p><button class="btn" data-act="clearQ">Clear filter</button></div>`;
export function emptyAll() {
  if (!S.ready) return '<div class="empty"><p>Loading your items…</p></div>';
  return '<div class="empty"><h3>Start with a project</h3><p>Projects hold sub-projects, tasks and sub-tasks. Each has its own dates, progress, people and #tags, and appears in every view.</p><button class="btn pri" data-act="newProject">New project</button></div>';
}

export function modal(html, cls = '') {
  const c = $('#mcard');
  c.className = 'mcard glass ' + cls;
  c.innerHTML = html;
  $('#modal').hidden = false;
  ui.lastFocus = document.activeElement;
  setTimeout(() => { const f = c.querySelector('input:not([type=checkbox]):not([type=file]),select,textarea'); (f || c.querySelector('button'))?.focus(); }, 0);
}
export function closeModal() {
  $('#modal').hidden = true;
  $('#mcard').innerHTML = '';
  ui.ce = null; ui.be = null;
  try { ui.lastFocus && ui.lastFocus.isConnected && ui.lastFocus.focus(); } catch (e) { /* ignore */ }
}

let toastTimer = 0;
export function toast(msg, canUndo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${canUndo && M.undo ? '<button class="btn sm" data-act="undo">Undo</button>' : ''}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), canUndo ? 6000 : 3200);
}
hooks.toast = toast;

export function tip(text, x, y) { const t = $('#tip'); t.textContent = text; t.hidden = false; t.style.left = Math.min(x + 14, innerWidth - t.offsetWidth - 8) + 'px'; t.style.top = y - 36 + 'px'; }
export const hideTip = () => ($('#tip').hidden = true);

export async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch (e) { modal(`<h2>Copy this text</h2><textarea rows="12" readonly>${esc(text)}</textarea><div class="mfoot"><span class="sp"></span><button class="btn pri" data-act="closeModal">Done</button></div>`); }
}
// Inside a Claude artifact downloads are blocked, so fall back to copying.
export function download(name, text, type, ok) {
  if (window.claude) { copy(text, ok + ' (copied to clipboard)'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(ok);
}
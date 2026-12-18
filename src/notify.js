// The notification bell (Supabase only). The database makes the notifications (see schema.sql):
// someone assigned you, commented on your item, or your item is due tomorrow or overdue.
// This file shows them, keeps the count live, and opens the item when you click one.
import { $, esc, fd, LS } from './util.js';
import { I, myName } from './state.js';
import { toast } from './ui.js';
import { sb } from './supabase.js';
import { WS } from './workspaces.js';

let list = [], chan = null, openItemFn = () => {};
const unread = () => list.filter(n => !n.read_at).length;
const BELL = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';

function ago(t) {
  const s = (Date.now() - Date.parse(t)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  if (s < 7 * 86400) return Math.round(s / 86400) + ' d ago';
  return fd(new Date(t).toISOString().slice(0, 10));
}
function words(n) {
  const t = `<b>${esc(n.title || 'an item')}</b>`, who = `<b>${esc(n.actor || 'Someone')}</b>`;
  if (n.kind === 'assigned') { const me = (myName() || '').toLowerCase(); return `${who} assigned ${esc(n.detail.split(', ').map(x => (x.toLowerCase() === me ? 'you' : x)).join(', '))} to ${t}`; }
  if (n.kind === 'comment') return `${who} commented on ${t}: “${esc(n.detail)}”`;
  if (n.kind === 'due') return `${t} is due tomorrow`;
  return `${t} is overdue (it was due ${n.detail ? fd(n.detail) : 'yesterday'})`;
}
const plain = n => words(n).replace(/<[^>]+>/g, '');
const plannerOf = n => (WS.list.find(w => w.id === n.workspace_id) || {}).name || 'another planner';

function renderBell() {
  const b = $('#bellBtn');
  if (!b) return;
  const n = unread();
  b.innerHTML = `${BELL}${n ? `<span class="nbadge">${n > 99 ? '99+' : n}</span>` : ''}`;
  b.setAttribute('aria-label', n ? `Notifications, ${n} unread` : 'Notifications');
  if ($('#nPanel')) renderPanel();
}
function renderPanel() {
  const p = $('#nPanel');
  const many = WS.list.length > 1;
  p.innerHTML = `<div class="nhead"><b>Notifications</b><span class="sp"></span>${unread() ? '<button class="btn sm ghost" data-nact="readAll">Mark all read</button>' : ''}</div>
  ${list.length ? `<ul class="nlist">${list.map(n => `<li><button class="nrow ${n.read_at ? '' : 'new'}" data-nact="open" data-id="${n.id}">
    <span class="ndot" aria-hidden="true"></span><span class="ntext">${words(n)}<span class="nmeta">${ago(n.created_at)}${many && n.workspace_id !== WS.id ? ' · ' + esc(plannerOf(n)) : ''}</span></span></button></li>`).join('')}</ul>`
    : '<p class="mu nempty">Nothing yet. You’ll hear here when someone assigns you, comments on your items, or something of yours is due.</p>'}`;
}
function openPanel() {
  closePanel();
  const b = $('#bellBtn'), r = b.getBoundingClientRect(), p = document.createElement('div');
  p.id = 'nPanel';
  p.className = 'npanel glass';
  p.setAttribute('role', 'dialog');
  p.setAttribute('aria-label', 'Notifications');
  p.style.top = r.bottom + 8 + 'px';
  p.style.right = Math.max(8, innerWidth - r.right) + 'px';
  document.body.appendChild(p);
  b.setAttribute('aria-expanded', 'true');
  renderPanel();
  p.querySelector('button')?.focus();
}
function closePanel() { $('#nPanel')?.remove(); $('#bellBtn')?.setAttribute('aria-expanded', 'false'); }

async function markRead(ids) {
  const now = new Date().toISOString();
  list.forEach(n => { if (ids.includes(n.id)) n.read_at = n.read_at || now; });
  renderBell();
  const { error } = await sb.from('notifications').update({ read_at: now }).in('id', ids);
  if (error) toast('Couldn’t mark that as read: ' + error.message);
}
function openFrom(n) {
  if (!n.read_at) markRead([n.id]);
  closePanel();
  if (n.workspace_id !== WS.id) { // switch planner, then open it once loaded
    LS.set('fl-ws', n.workspace_id);
    LS.set('fl-q', '');
    LS.set('fl-openItem', n.item_id);
    location.reload();
    return;
  }
  if (I.has(n.item_id)) openItemFn(n.item_id); else toast('That item has been deleted.');
}

// Once the planner's items have loaded, open the one a notification pointed at.
function openPending() {
  const id = LS.get('fl-openItem', '');
  if (!id) return;
  let tries = 0;
  const t = setInterval(() => {
    if (I.has(id) || ++tries > 40) { clearInterval(t); LS.set('fl-openItem', ''); if (I.has(id)) openItemFn(id); }
  }, 250);
}

// Called by auth.js once you are signed in with a planner open.
export async function startNotifications() {
  if (!sb || !WS.email || $('#bellBtn')) return;
  const b = document.createElement('button');
  b.id = 'bellBtn';
  b.className = 'ib bell';
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-expanded', 'false');
  $('.acts').prepend(b);
  renderBell();
  const { data, error } = await sb.from('notifications').select('*').eq('email', WS.email).order('created_at', { ascending: false }).limit(50);
  if (!error) { list = data; renderBell(); }
  chan = sb.channel('notes-' + WS.email)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'email=eq.' + WS.email }, p => {
      if (!p.new || list.some(n => n.id === p.new.id)) return;
      list = [p.new, ...list].slice(0, 50);
      renderBell();
      toast(plain(p.new));
    })
    .subscribe();
  openPending();
}
export function stopNotifications() {
  if (chan) { sb.removeChannel(chan); chan = null; }
  list = [];
  closePanel();
  $('#bellBtn')?.remove();
}

export function initNotifications(openItem) {
  openItemFn = openItem;
  document.addEventListener('click', e => {
    if (e.target.closest('#bellBtn')) { $('#nPanel') ? closePanel() : openPanel(); return; }
    const el = e.target.closest('[data-nact]');
    if (!el) { if (!e.target.closest('#nPanel')) closePanel(); return; }
    if (el.dataset.nact === 'readAll') markRead(list.filter(n => !n.read_at).map(n => n.id));
    else if (el.dataset.nact === 'open') { const n = list.find(x => String(x.id) === el.dataset.id); if (n) openFrom(n); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#nPanel')) { e.stopPropagation(); closePanel(); $('#bellBtn')?.focus(); }
  }, true);
  addEventListener('resize', closePanel);
  setInterval(() => { if ($('#nPanel')) renderPanel(); }, 60000); // keep "5 min ago" fresh
}

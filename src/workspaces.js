// Planners (workspaces). With Supabase, each planner has its own items, boards and members,
// and the name at the top of the page opens a menu to switch between them.
// Without Supabase there is one planner per browser, and only its name is kept.
import { $, esc, LS } from './util.js';
import { C, S, ui, peopleRecs, personByEmail, membersOf } from './state.js';
import { modal, toast, copy } from './ui.js';
import { sb } from './supabase.js';

export const DEFAULT_NAME = 'Project planner';
export const ROLES = { owner: 'Owner', editor: 'Editor', viewer: 'Viewer' };
export const WS = { list: [], id: null, role: null, canCreate: false, email: '' };

const multi = () => S.mode === 'sb' && !!WS.id;
const currentWs = () => WS.list.find(w => w.id === WS.id) || null;
export const isOwner = () => WS.role === 'owner';
export const plannerName = () => (multi() ? currentWs().name : LS.get('fl-name', DEFAULT_NAME)) || DEFAULT_NAME;
export const suggestName = email => {
  const n = (ui.me || String(email || '').split('@')[0] || '').trim();
  return n ? `${n.replace(/^./, c => c.toUpperCase())}’s project planner` : DEFAULT_NAME;
};

/* ---------- loading ---------- */
// Finds the planners this email belongs to and picks the last one used. Returns it, or null.
export async function loadWorkspaces(email) {
  WS.email = String(email || '').toLowerCase();
  ui.email = WS.email;
  const [m, t] = await Promise.all([
    sb.from('workspace_members').select('workspace_id, role, workspaces(name)').eq('email', WS.email),
    sb.from('team_members').select('email').limit(1),
  ]);
  if (m.error) throw m.error;
  WS.canCreate = !t.error && t.data.length > 0;
  WS.list = m.data.filter(r => r.workspaces)
    .map(r => ({ id: r.workspace_id, name: r.workspaces.name, role: r.role }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const pick = WS.list.find(w => w.id === LS.get('fl-ws', '')) || WS.list[0] || null;
  WS.id = pick ? pick.id : null;
  WS.role = pick ? pick.role : null;
  if (pick) { LS.set('fl-ws', pick.id); LS.set('fl-name', pick.name); }
  return pick;
}

// Switching reloads the page: the simplest way to start clean with another planner's data.
function openPlanner(id) {
  LS.set('fl-ws', id);
  LS.set('fl-q', ''); // a filter from one planner rarely makes sense in another
  location.reload();
}

export async function createWorkspace(name) {
  const { data, error } = await sb.rpc('create_workspace', { ws_name: String(name || '').trim() || DEFAULT_NAME });
  if (error) throw error;
  openPlanner(data);
}

/* ---------- the name at the top ---------- */
export function renderBrand() {
  const el = $('#appName');
  if (!el) return;
  const name = plannerName();
  document.title = name;
  el.innerHTML = multi()
    ? `<button id="wsBtn" class="wsbtn" aria-haspopup="menu" aria-expanded="false" title="Switch planner">${esc(name)}<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>`
    : esc(name);
}

function openMenu() {
  closeMenu();
  const b = $('#wsBtn');
  if (!b) return;
  const r = b.getBoundingClientRect(), m = document.createElement('div');
  m.id = 'wsMenu';
  m.className = 'wsmenu glass';
  m.setAttribute('role', 'menu');
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - 300)) + 'px';
  m.style.top = r.bottom + 6 + 'px';
  m.innerHTML = `<div class="wsh">Your planners</div>${WS.list.map(w => `<button role="menuitemradio" aria-checked="${w.id === WS.id}" data-wsact="open" data-id="${esc(w.id)}"><span class="wsn">${esc(w.name)}</span><span class="wsr">${ROLES[w.role]}</span></button>`).join('')}
  <hr>${WS.canCreate ? '<button role="menuitem" data-wsact="new">New planner…</button>' : ''}<button role="menuitem" data-wsact="members">Members and access…</button>`;
  document.body.appendChild(m);
  b.setAttribute('aria-expanded', 'true');
  (m.querySelector('[aria-checked="true"]') || m.querySelector('button'))?.focus();
}
function closeMenu() { $('#wsMenu')?.remove(); $('#wsBtn')?.setAttribute('aria-expanded', 'false'); }

/* ---------- name, in Settings ---------- */
export function plannerSettingsHtml() {
  const editable = !multi() || isOwner();
  return `<div class="dsec"><label class="dl" for="stName">Planner name</label>
  <input id="stName" value="${esc(plannerName())}" maxlength="80" placeholder="e.g. Hugh’s project planner" ${editable ? '' : 'disabled'}>
  <p class="mu sm">${multi() ? (editable ? 'Shown at the top for everyone in this planner.' : 'Only owners can rename this planner.') : 'Shown at the top of the page.'}</p>
  ${multi() ? '<button class="btn sm wsmb" type="button" data-wsact="members">Members and access…</button>' : ''}</div>`;
}

async function rename(name) {
  name = String(name || '').trim().slice(0, 80);
  if (!name || name === plannerName()) return;
  if (multi()) {
    if (!isOwner()) { toast('Only owners can rename this planner.'); return; }
    const { error } = await sb.from('workspaces').update({ name }).eq('id', WS.id);
    if (error) { toast('Couldn’t rename it: ' + error.message); return; }
    currentWs().name = name;
  }
  LS.set('fl-name', name);
  renderBrand();
  toast('Renamed to ' + name);
}

/* ---------- new planner ---------- */
function newPlanner() {
  closeMenu();
  modal(`<h2>New planner</h2><p class="mu">A separate set of projects, boards and members. You’ll be its owner, and you can switch between planners from the name at the top.</p>
  <form id="wsNewF" class="lform"><label class="fld">Name<input id="wsNewN" value="${esc(suggestName(WS.email))}" maxlength="80" required></label>
  <div class="mfoot"><span class="sp"></span><button type="button" class="btn ghost" data-act="closeModal">Cancel</button><button class="btn pri" type="submit">Create</button></div></form>`);
}

/* ---------- members and access ---------- */
let memberRows = [];
async function members() {
  closeMenu();
  modal('<h2>Members and access</h2><p class="mu">Loading…</p>', 'wsm');
  await refreshMembers();
}
async function refreshMembers() {
  const { data, error } = await sb.from('workspace_members').select('email, role').eq('workspace_id', WS.id).order('email');
  if (!$('.mcard.wsm') || $('#modal').hidden) return;
  if (error) { $('#mcard').innerHTML = `<h2>Members and access</h2><p class="mu">Couldn’t load the members: ${esc(error.message)}</p><div class="mfoot"><span class="sp"></span><button class="btn pri" data-act="closeModal">Done</button></div>`; return; }
  memberRows = data;
  renderMembers();
}
// The emails of a group's members (from Settings → People), for giving a whole group access.
const groupEmails = g => [...new Set(membersOf(g.name).map(n => (peopleRecs().find(p => !p.group && p.name.toLowerCase() === n.toLowerCase()) || {}).email).filter(Boolean).map(e => e.toLowerCase()))];

function renderMembers() {
  const own = isOwner(), owners = memberRows.filter(r => r.role === 'owner').length;
  const groups = peopleRecs().filter(g => g.group && groupEmails(g).length).sort((a, b) => a.name.localeCompare(b.name));
  const roleSel = (cur, attr) => `<select ${attr}>${Object.keys(ROLES).map(k => `<option value="${k}" ${k === cur ? 'selected' : ''}>${ROLES[k]}</option>`).join('')}</select>`;
  $('#mcard').innerHTML = `<h2>Members and access</h2>
  <p class="mu">Everyone listed can sign in and open <b>${esc(plannerName())}</b>. Owners can edit, rename and manage members; editors can add and change items; viewers can only look.</p>
  <ul class="plist wsl">${memberRows.map(r => {
    const me = r.email === WS.email, lastOwner = r.role === 'owner' && owners === 1;
    const who = personByEmail(r.email);
    return `<li><span class="sp">${esc(r.email)}${who ? ` <span class="mu sm">· ${esc(who.name)}</span>` : ''}${me ? ' <span class="mu sm">(you)</span>' : ''}</span>
    ${own && !(me && lastOwner) ? roleSel(r.role, `data-wsrole="${esc(r.email)}" aria-label="Role for ${esc(r.email)}"`) : `<span class="mu sm">${ROLES[r.role]}</span>`}
    ${own && !me ? `<button class="btn sm ghost" type="button" data-wsact="remove" data-email="${esc(r.email)}">Remove</button>` : ''}</li>`;
  }).join('')}</ul>
  ${own ? `<form id="wsInv" class="kadd2 wsinv"><input id="wsInvE" type="email" placeholder="name@example.org" aria-label="Email address to add" autocomplete="off" required>${roleSel('editor', 'id="wsInvR" aria-label="Role for the new member"')}<button class="btn sm" type="submit">Add</button></form>
  ${groups.length ? `<form id="wsGrp" class="kadd2 wsinv"><select id="wsGrpG" aria-label="Group to add">${groups.map(g => `<option value="${esc(g.id)}">${esc(g.name)} (${groupEmails(g).length} with email)</option>`).join('')}</select>${roleSel('editor', 'id="wsGrpR" aria-label="Role for the group"')}<button class="btn sm" type="submit">Add group</button></form>` : ''}
  <p class="mu sm">They sign in at this page with that email address. Adding them doesn’t send an email, so let them know yourself: <button class="wslink" type="button" data-wsact="copyInvite">copy an invitation message</button>.</p>
  <p class="mu sm">${groups.length ? 'Adding a group adds everyone in it now; people who join the group later need adding too.' : 'To add a whole group at once, give people their emails and put them in a group under Settings → People.'}</p>` : ''}
  <div class="mfoot">${own ? '<button class="btn danger" type="button" data-wsact="delete">Delete this planner</button>' : '<button class="btn ghost" type="button" data-wsact="leave">Leave this planner</button>'}<span class="sp"></span><button class="btn pri" data-act="closeModal">Done</button></div>`;
}

async function addMember() {
  const email = $('#wsInvE').value.trim().toLowerCase(), role = $('#wsInvR').value;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('Enter a full email address.'); return; }
  const { error } = await sb.from('workspace_members').insert({ workspace_id: WS.id, email, role });
  if (error) { toast(error.code === '23505' ? `${email} is already a member.` : 'Couldn’t add them: ' + error.message); return; }
  toast(`Added ${email} as ${ROLES[role].toLowerCase()}`);
  await refreshMembers();
  $('#wsInvE')?.focus();
}
async function addGroup() {
  const g = C.people.get($('#wsGrpG').value), role = $('#wsGrpR').value;
  if (!g) return;
  const have = new Set(memberRows.map(r => r.email)), emails = groupEmails(g).filter(e => !have.has(e));
  if (!emails.length) { toast(`Everyone in ${g.name} with an email is already a member.`); return; }
  const { error } = await sb.from('workspace_members').insert(emails.map(email => ({ workspace_id: WS.id, email, role })));
  if (error) { toast('Couldn’t add them: ' + error.message); return; }
  toast(`Added ${emails.length} ${emails.length === 1 ? 'person' : 'people'} from ${g.name}`);
  await refreshMembers();
}
async function setRole(email, role) {
  const { error } = await sb.from('workspace_members').update({ role }).eq('workspace_id', WS.id).eq('email', email);
  if (error) { toast(error.message); await refreshMembers(); return; }
  if (email === WS.email) { location.reload(); return; } // your own access changed
  toast(`${email} is now ${{ owner: 'an owner', editor: 'an editor', viewer: 'a viewer' }[role]}`);
  await refreshMembers();
}
async function removeMember(email) {
  const { error } = await sb.from('workspace_members').delete().eq('workspace_id', WS.id).eq('email', email);
  if (error) { toast(error.message); return; }
  toast(`Removed ${email}`);
  await refreshMembers();
}
async function leave() {
  const { error } = await sb.from('workspace_members').delete().eq('workspace_id', WS.id).eq('email', WS.email);
  if (error) { toast(error.message); return; }
  LS.set('fl-ws', '');
  location.reload();
}
async function deletePlanner() {
  const { error } = await sb.from('workspaces').delete().eq('id', WS.id);
  if (error) { toast('Couldn’t delete it: ' + error.message); return; }
  LS.set('fl-ws', '');
  location.reload();
}
function invitation() {
  return `I’ve added you to “${plannerName()}”, our project planner.\n\nOpen ${location.origin + location.pathname} and sign in with this email address. If you haven’t used it before, choose “Email me a sign-in link”.`;
}

// Destructive buttons need a second click.
function armed(el, label) {
  if (el.classList.contains('armed')) return true;
  const t = el.textContent;
  el.classList.add('armed');
  el.textContent = label;
  setTimeout(() => { if (el.isConnected) { el.classList.remove('armed'); el.textContent = t; } }, 3500);
  return false;
}

/* ---------- wiring ---------- */
export function initWorkspaces() {
  renderBrand();
  document.addEventListener('click', e => {
    if (e.target.closest('#wsBtn')) { $('#wsMenu') ? closeMenu() : openMenu(); return; }
    const el = e.target.closest('[data-wsact]');
    if (!el) { if (!e.target.closest('#wsMenu')) closeMenu(); return; }
    const a = el.dataset.wsact;
    if (a === 'open') { if (el.dataset.id === WS.id) closeMenu(); else openPlanner(el.dataset.id); }
    else if (a === 'new') newPlanner();
    else if (a === 'members') members();
    else if (a === 'copyInvite') copy(invitation(), 'Invitation copied: paste it into an email or message');
    else if (a === 'remove') { if (armed(el, 'Click again to remove')) removeMember(el.dataset.email); }
    else if (a === 'leave') { if (armed(el, 'Click again to leave')) leave(); }
    else if (a === 'delete') { if (armed(el, 'Click again: this deletes every item in it')) deletePlanner(); }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'stName') rename(t.value);
    else if (t.dataset.wsrole) setRole(t.dataset.wsrole, t.value);
  });
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.id === 'wsInv') { e.preventDefault(); addMember(); }
    else if (f.id === 'wsGrp') { e.preventDefault(); addGroup(); }
    else if (f.id === 'wsNewF') {
      e.preventDefault();
      const b = f.querySelector('[type=submit]');
      b.disabled = true;
      createWorkspace($('#wsNewN').value).catch(err => { b.disabled = false; toast('Couldn’t create it: ' + err.message); });
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#wsMenu')) { e.stopPropagation(); closeMenu(); $('#wsBtn')?.focus(); }
    else if (e.key === 'Enter' && e.target.id === 'stName') { e.preventDefault(); e.target.blur(); }
    else if ($('#wsMenu') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const items = [...$('#wsMenu').querySelectorAll('button')], i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }
  }, true);
  addEventListener('resize', closeMenu);
}

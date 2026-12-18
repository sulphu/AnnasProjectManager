// People and groups, in Settings. A person can be linked to a login by email, and a group
// holds people: assign it like a person, and @"Group" or @Person filters understand it.
import { $, esc, uid } from './util.js';
import { C, put, del, peopleRecs, myName } from './state.js';
import { av, toast } from './ui.js';
import { canEdit } from './store.js';

const low = s => String(s || '').toLowerCase();
const nameTaken = n => peopleRecs().some(p => low(p.name) === low(n));

export function peopleSettingsHtml() { return `<div id="peopleSec">${peopleBody()}</div>`; }

function peopleBody() {
  const all = peopleRecs().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const people = all.filter(p => !p.group), groups = all.filter(p => p.group), mine = myName();
  return `<div class="dsec"><div class="dl">People you can assign</div>
  <ul class="plist ppl">${people.map(p => `<li>${av(String(p.name))}<span class="pn">${esc(p.name)}${p.name === mine ? ' <span class="mu sm">(you)</span>' : ''}</span>
    <input type="email" class="pmail" data-pemail="${esc(p.id)}" value="${esc(p.email || '')}" placeholder="Email, to link their login" aria-label="Email for ${esc(p.name)}" autocomplete="off">
    <button class="btn sm ghost" type="button" data-pact="rm" data-id="${esc(p.id)}">Remove</button></li>`).join('') || '<li class="mu">No one yet. People are added when you assign them.</li>'}</ul>
  <form id="pAdd" class="kadd2"><input id="pAddN" placeholder="Add a person" aria-label="Add a person" autocomplete="off"><button class="btn sm" type="submit">Add</button></form>
  <p class="mu sm">Add someone’s email to link them to their login: their comments carry this name, and <code>@me</code> finds their items. Removing someone keeps them on items they’re assigned to.</p></div>
  <div class="dsec"><div class="dl">Groups</div>
  ${groups.length ? `<ul class="plist grp">${groups.map(g => {
    const mem = (g.members || []).map(String), others = people.filter(p => !mem.some(m => low(m) === low(p.name)));
    return `<li><div class="gh1"><b>${esc(g.name)}</b><span class="mu sm">${mem.length} ${mem.length === 1 ? 'person' : 'people'}</span><span class="sp"></span><button class="btn sm ghost" type="button" data-pact="rmGroup" data-id="${esc(g.id)}">Delete group</button></div>
    <div class="chips">${mem.map(m => `<span class="chipx">${av(m)}${esc(m)}<button type="button" data-pact="rmMember" data-id="${esc(g.id)}" data-v="${esc(m)}" aria-label="Remove ${esc(m)} from ${esc(g.name)}">×</button></span>`).join('')}
    ${others.length ? `<select data-paddm="${esc(g.id)}" aria-label="Add someone to ${esc(g.name)}"><option value="">Add someone…</option>${others.map(p => `<option value="${esc(p.name)}">${esc(p.name)}</option>`).join('')}</select>` : ''}</div></li>`;
  }).join('')}</ul>` : ''}
  <form id="pgNew" class="kadd2"><input id="pgNewN" placeholder="New group, e.g. Field team" aria-label="New group name" autocomplete="off"><button class="btn sm" type="submit">Create group</button></form>
  <p class="mu sm">Assign a group like a person. <code>@"Field team"</code> finds items for the group or anyone in it, and <code>@Vicky</code> includes her groups’ items. Owners can give a whole group access under Members and access.</p></div>`;
}
function refreshPeople() { const s = $('#peopleSec'); if (s) s.innerHTML = peopleBody(); }

// Deleting a group needs a second click.
function armedDel(el) {
  if (el.classList.contains('armed')) return true;
  const t = el.textContent;
  el.classList.add('armed');
  el.textContent = 'Click again to delete';
  setTimeout(() => { if (el.isConnected) { el.classList.remove('armed'); el.textContent = t; } }, 3500);
  return false;
}

export function initPeople() {
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-pact]');
    if (!el || !canEdit()) return;
    const p = C.people.get(el.dataset.id), a = el.dataset.pact;
    if (!p) return;
    if (a === 'rm') { del('people', p.id); toast(`Removed ${p.name}`); }
    else if (a === 'rmGroup') { if (!armedDel(el)) return; del('people', p.id); toast(`Deleted the group ${p.name}`); }
    else if (a === 'rmMember') put('people', { ...p, members: (p.members || []).filter(m => m !== el.dataset.v) });
    setTimeout(refreshPeople, 0);
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.pemail) {
      const p = C.people.get(t.dataset.pemail);
      if (!p || !canEdit()) { refreshPeople(); return; }
      const email = low(t.value.trim());
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('Enter a full email address.'); return; }
      const other = email && peopleRecs().find(x => x.id !== p.id && !x.group && low(x.email) === email);
      if (other) { toast(`${email} is already linked to ${other.name}.`); t.value = p.email || ''; return; }
      put('people', { ...p, email });
      toast(email ? `Linked ${p.name} to ${email}` : `Unlinked ${p.name}`);
      setTimeout(refreshPeople, 0);
    } else if (t.dataset.paddm && t.value) {
      const g = C.people.get(t.dataset.paddm);
      if (!g || !canEdit()) return;
      put('people', { ...g, members: [...(g.members || []), t.value] });
      setTimeout(refreshPeople, 0);
    }
  });
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.id !== 'pAdd' && f.id !== 'pgNew') return;
    e.preventDefault();
    const inp = f.id === 'pAdd' ? $('#pAddN') : $('#pgNewN'), n = inp.value.trim();
    if (!n || !canEdit()) return;
    if (nameTaken(n)) { toast(`${n} is already a person or group.`); return; }
    put('people', f.id === 'pAdd' ? { id: uid(), name: n } : { id: uid(), name: n, group: true, members: [] });
    setTimeout(() => { refreshPeople(); $(f.id === 'pAdd' ? '#pAddN' : '#pgNewN')?.focus(); }, 0);
  });
}

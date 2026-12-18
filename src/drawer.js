// The details drawer: edit every field of one item.
import { $, esc, fd, fdt, clone, LEVEL, TYPES, TN, CHILD, STS, SN, PRI, PN, IC, LS } from './util.js';
import { I, M, ui, kids, desc, prog, crumb, hasTag, setStatus, ensurePerson, save, newItem, saveCol, lineageTags, mergeTags, myName, groupRec, membersOf } from './state.js';
import { allFlat, byDue, parseQuick } from './query.js';
import { av, tyb, blkH, rowLi } from './ui.js';
import { canEdit } from './store.js';
import { PRESETS, RUNITS, presetOf, nextOf } from './repeat.js';

export function parentOpts(type, sel, excl) {
  const bad = excl ? new Set([excl, ...desc(excl).map(d => d.id)]) : new Set();
  return '<option value="">None (top level)</option>' + allFlat()
    .filter(({ it }) => LEVEL[it.type] < LEVEL[type] && !bad.has(it.id))
    .map(({ it, d }) => `<option value="${it.id}" ${it.id === sel ? 'selected' : ''}>${' '.repeat(d)}${esc(it.title)} · ${TN[it.type]}</option>`).join('');
}

export const curItem = () => I.get(ui.open);
const fit = t => { if (t && t.scrollHeight) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; } };

export function openItem(id) {
  if (!I.has(id)) return;
  ui.open = id;
  const d = $('#drawer');
  d.hidden = false;
  renderDrawer();
  d.scrollTop = 0;
}
export function closeDrawer() { ui.open = null; const d = $('#drawer'); d.hidden = true; d.innerHTML = ''; }

export function renderDrawer(keepFocus) {
  M.drawerDirty = false;
  const it = curItem(), dr = $('#drawer');
  if (!it) return;
  const a = document.activeElement, fid = keepFocus && a && dr.contains(a) ? a.id : null, top = dr.scrollTop;
  const k = kids(it.id), p = prog(it), dn = desc(it.id).length;
  const fromParent = it.parent ? lineageTags(it.parent).filter(t => !hasTag(it, t)) : [];
  const below = desc(it.id), needPush = it.tags.length ? below.filter(d => it.tags.some(t => !hasTag(d, t))).length : 0;
  const kidTags = lineageTags(it.id), inhOn = LS.get('fl-inh', true);
  const opt = (list, names, cur) => list.map(t => `<option value="${t}" ${t === cur ? 'selected' : ''}>${names[t]}</option>`).join('');
  dr.innerHTML = `<div class="dh"><span class="mu">${esc(it.key)}</span>${tyb(it.type)}${blkH(it)}<span class="sp"></span><button class="ib" data-act="closeDrawer" aria-label="Close details">${IC.x}</button></div>
  ${it.parent && I.has(it.parent) ? `<button class="crumbb" data-open="${it.parent}">${esc(crumb(it))}</button>` : ''}
  <textarea id="dTitle" class="dtitle" rows="1" aria-label="Title">${esc(it.title)}</textarea>
  <div class="dgrid">
    <label>Type<select id="dType">${opt(TYPES, TN, it.type)}</select></label>
    <label>Status<select id="dStatus">${opt(STS, SN, it.status)}</select></label>
    <label>Priority<select id="dPri">${opt(PRI, PN, it.priority)}</select></label>
    <label>Parent<select id="dParent">${parentOpts(it.type, it.parent, it.id)}</select></label>
    <label>Start<input type="date" id="dStart" value="${it.start}"></label>
    <label>Due<input type="date" id="dDue" value="${it.due}"></label>
  </div>
  <div class="dprog"><label for="dProg">Progress</label><input type="range" id="dProg" min="0" max="100" step="5" value="${p}" ${it.auto && k.length ? 'disabled' : ''}><output id="dProgO">${p}%</output>${k.length ? `<label class="inl"><input type="checkbox" id="dAuto" ${it.auto ? 'checked' : ''}> Average of sub-items</label>` : ''}</div>
  ${repeatSec(it, k.length)}
  <div class="dsec"><div class="dl">People</div><div class="chips">${it.who.map(n => `<span class="chipx" ${groupRec(n) ? `title="Group: ${esc(membersOf(n).join(', ') || 'no one yet')}"` : ''}>${av(n)}${esc(n)}${groupRec(n) ? ' <span class="mu sm">group</span>' : ''}<button data-act="rmWho" data-v="${esc(n)}" aria-label="Remove ${esc(n)}">×</button></span>`).join('')}<input id="dWho" list="plist" placeholder="Add person" aria-label="Add person" autocomplete="off"></div></div>
  <div class="dsec"><div class="dl">Tags</div><div class="chips">${it.tags.map(t => `<span class="chipx">#${esc(t)}<button data-act="rmTag" data-v="${esc(t)}" aria-label="Remove tag ${esc(t)}">×</button></span>`).join('')}<input id="dTag" list="tlist" placeholder="#tag (spaces allowed)" aria-label="Add tag" autocomplete="off"></div>
    ${fromParent.length ? `<div class="inh"><span class="mu sm">From parent:</span>${fromParent.map(t => `<button class="tag add" data-act="addTag" data-v="${esc(t)}" title="Add #${esc(t)} to this item">+ #${esc(t)}</button>`).join('')}<button class="btn sm ghost" data-act="addAllTags">Add all</button></div>` : ''}
    ${needPush ? `<button class="btn sm ghost push" data-act="pushTags">Add this item’s tags to all ${below.length} sub-item${below.length > 1 ? 's' : ''}</button>` : ''}</div>
  <div class="dsec"><div class="dl">Blocked by</div><div class="chips">${it.blockedBy.filter(x => I.has(x)).map(x => { const b = I.get(x); return `<span class="chipx ${b.status === 'done' ? '' : 'bdx'}"><button class="lnk" data-open="${x}">${esc(b.key)} ${esc(b.title)}${b.status === 'done' ? ' ✓' : ''}</button><button data-act="rmBlk" data-v="${x}" aria-label="Remove blocker">×</button></span>`; }).join('')}<select id="dBlk" aria-label="Add a blocking item"><option value="">Add blocking item…</option>${[...I.values()].filter(x => x.id !== it.id && !it.blockedBy.includes(x.id) && x.status !== 'done').sort(byDue).map(x => `<option value="${x.id}">${esc(x.key)} ${esc(x.title)}</option>`).join('')}</select></div></div>
  <div class="dsec"><label for="dNotes" class="dl">Notes</label><textarea id="dNotes" rows="4" placeholder="Details, links, context">${esc(it.notes)}</textarea></div>
  ${CHILD[it.type].length ? `<div class="dsec"><div class="dl">Sub-items (${k.length})</div>${k.length ? `<ul class="rows sm">${k.map(rowLi).join('')}</ul>` : ''}<form id="dKid" class="kadd2"><select id="dKidT" aria-label="Sub-item type">${CHILD[it.type].map(t => `<option value="${t}">${TN[t]}</option>`).join('')}</select><input id="dKidIn" placeholder="Add a sub-item" aria-label="New sub-item title" autocomplete="off"></form>${kidTags.length ? `<label class="inl sm mu"><input type="checkbox" id="dKidInh" ${inhOn ? 'checked' : ''}> Give new sub-items these tags (${kidTags.map(t => '#' + esc(t)).join(' ')})</label>` : ''}</div>` : ''}
  <div class="dsec"><div class="dl">Comments</div>${it.comments.map(c => `<div class="cm"><b>${esc(c.who || 'Someone')}</b> <span class="mu sm">${c.at ? esc(fdt(c.at)) : ''}</span><p>${esc(c.text)}</p></div>`).join('')}
    <form id="dCm">${myName() ? '' : '<input id="dMe" placeholder="Your name" aria-label="Your name">'}<textarea id="dCmIn" rows="2" placeholder="Write a comment" aria-label="Comment"></textarea><button class="btn sm" type="submit">Comment</button></form></div>
  <div class="dfoot"><button class="btn sm ghost" data-act="dup">Duplicate${dn ? ' with sub-items' : ''}</button><span class="sp"></span><button class="btn sm danger" data-act="delItem">Delete${dn ? ` + ${dn} sub-item${dn > 1 ? 's' : ''}` : ''}</button></div>`;
  fit($('#dTitle'));
  dr.scrollTop = top;
  if (fid) document.getElementById(fid)?.focus();
}

function repeatSec(it, nKids) {
  if (it.repeatedTo) {
    const n = I.get(it.repeatedTo);
    return `<div class="dsec"><div class="dl">Repeat</div><p class="mu sm">The next one in this series is ${n ? `<button class="lnk" data-open="${n.id}">${esc(n.key)} ${esc(n.title)}${n.due ? ', due ' + fd(n.due) : ''}</button>` : 'deleted'}.</p></div>`;
  }
  const r = it.repeat, pick = M.repCustom === it.id ? 'custom' : presetOf(r), nx = r ? nextOf(it, M.today) : null;
  const opts = [['none', 'Doesn’t repeat'], ...Object.entries(PRESETS), ['custom', 'Custom…']].map(([v, n]) => `<option value="${v}" ${v === pick ? 'selected' : ''}>${n}</option>`).join('');
  return `<div class="dsec"><label class="dl" for="dRep">Repeat</label><div class="drep"><select id="dRep">${opts}</select>
    ${r && pick === 'custom' ? `<span class="mu sm">every</span><input type="number" id="dRepN" min="1" max="999" value="${r.n}" aria-label="Repeat every"><select id="dRepU" aria-label="Repeat unit">${Object.entries(RUNITS).map(([u, w]) => `<option value="${u}" ${u === r.unit ? 'selected' : ''}>${w[r.n === 1 ? 0 : 1]}</option>`).join('')}</select>` : ''}
    ${r ? `<label class="inl sm">Until <input type="date" id="dRepUntil" value="${r.until}" aria-label="Repeat until"></label><label class="inl sm"><input type="checkbox" id="dRepDone" ${r.fromDone ? 'checked' : ''}> Count from when it’s done</label>` : ''}</div>
    ${r ? `<p class="mu sm">${nx ? `When you tick this done, the next one${nKids ? ` (with its ${nKids} sub-item${nKids > 1 ? 's' : ''})` : ''} is made, due ${fd(nx.anchor)}.` : 'This is the last one in the series.'}</p>` : ''}</div>`;
}

function addChip(t) {
  const it = curItem();
  if (!it) return;
  const v = t.value.trim().replace(t.id === 'dTag' ? /^#+/ : /^@+/, '').trim();
  if (!v || !canEdit()) return;
  const o = clone(it);
  if (t.id === 'dTag') { if (!hasTag(o, v)) o.tags.push(v); }
  else { if (!o.who.some(w => w.toLowerCase() === v.toLowerCase())) o.who.push(v); ensurePerson(v); }
  t.value = '';
  save(o);
  renderDrawer(true);
}

const FIELDS = ['dTitle', 'dType', 'dStatus', 'dPri', 'dParent', 'dStart', 'dDue', 'dProg', 'dAuto', 'dNotes', 'dBlk', 'dRep', 'dRepN', 'dRepU', 'dRepUntil', 'dRepDone'];

export function initDrawer() {
  const dr = $('#drawer');
  dr.addEventListener('change', e => {
    const it = curItem(), t = e.target;
    if (!it) return;
    if (t.id === 'dTag' || t.id === 'dWho') { if (t.value.trim()) addChip(t); return; }
    if (t.id === 'dKidInh') { LS.set('fl-inh', t.checked); return; }
    if (!FIELDS.includes(t.id) || !canEdit()) return;
    const o = clone(it), id = t.id;
    let rerender = true;
    if (id === 'dTitle') { o.title = t.value.trim() || 'Untitled'; rerender = false; }
    else if (id === 'dNotes') { o.notes = t.value; rerender = false; }
    else if (id === 'dType') { o.type = t.value; if (o.parent && I.has(o.parent) && LEVEL[I.get(o.parent).type] >= LEVEL[o.type]) o.parent = null; }
    else if (id === 'dStatus') setStatus(o, t.value);
    else if (id === 'dPri') o.priority = t.value;
    else if (id === 'dParent') { o.parent = t.value || null; o.order = Date.now(); }
    else if (id === 'dStart') { o.start = t.value; if (o.due && o.start && o.start > o.due) o.due = o.start; rerender = !!o.repeat; if (o.repeat) o.repeat.day = 0; }
    else if (id === 'dDue') { o.due = t.value; if (o.start && o.due && o.due < o.start) o.start = o.due; rerender = !!o.repeat; if (o.repeat) o.repeat.day = 0; }
    else if (id === 'dRep') {
      M.repCustom = t.value === 'custom' ? it.id : null;
      if (t.value === 'none') o.repeat = null;
      else {
        const [n, unit] = t.value === 'custom' ? [o.repeat?.n || 1, o.repeat?.unit || 'w'] : [+t.value.slice(1), t.value[0]];
        o.repeat = { ...(o.repeat || {}), n, unit, day: 0 };
        if (!o.due && !o.start) o.due = M.today; // a repeat needs a date to count from
      }
    }
    else if (id === 'dRepN' || id === 'dRepU') { if (o.repeat) { if (id === 'dRepN') o.repeat.n = Math.max(1, +t.value || 1); else o.repeat.unit = t.value; o.repeat.day = 0; M.repCustom = it.id; } }
    else if (id === 'dRepUntil') { if (o.repeat) o.repeat.until = t.value; }
    else if (id === 'dRepDone') { if (o.repeat) o.repeat.fromDone = t.checked; }
    else if (id === 'dProg') { o.progress = +t.value; if (o.progress === 100 && o.status !== 'done') setStatus(o, 'done'); else if (o.progress < 100 && o.status === 'done') o.status = 'doing'; }
    else if (id === 'dAuto') o.auto = t.checked;
    else if (id === 'dBlk') { if (t.value && !o.blockedBy.includes(t.value)) o.blockedBy.push(t.value); }
    save(o);
    if (rerender) renderDrawer(true);
  });
  dr.addEventListener('input', e => {
    if (e.target.id === 'dProg') $('#dProgO').textContent = e.target.value + '%';
    if (e.target.id === 'dTitle') fit(e.target);
  });
  dr.addEventListener('keydown', e => {
    const t = e.target;
    if (e.key === 'Enter' && (t.id === 'dTag' || t.id === 'dWho')) { e.preventDefault(); addChip(t); }
    else if (e.key === 'Enter' && t.id === 'dTitle') { e.preventDefault(); t.blur(); }
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && t.id === 'dCmIn') { e.preventDefault(); $('#dCm').requestSubmit(); }
  });
  dr.addEventListener('submit', e => {
    e.preventDefault();
    e.stopPropagation();
    const it = curItem(), f = e.target;
    if (!it || !canEdit()) return;
    if (f.id === 'dKid') {
      const v = $('#dKidIn').value.trim(), p = parseQuick(v);
      if (!p.title) return;
      const inh = $('#dKidInh');
      if (inh && inh.checked) mergeTags(p.tags, lineageTags(it.id));
      newItem({ ...p, type: $('#dKidT').value, parent: it.id });
      ui.col.delete(it.id); saveCol();
      $('#dKidIn').value = '';
      renderDrawer(true);
    } else if (f.id === 'dCm') {
      const v = $('#dCmIn').value.trim();
      if (!v) return;
      const me = $('#dMe');
      if (me && me.value.trim()) { ui.me = me.value.trim(); LS.set('fl-me', ui.me); }
      const o = clone(it);
      o.comments = [...o.comments, { who: myName() || 'Someone', text: v, at: Date.now() }].slice(-100);
      save(o);
      renderDrawer();
    }
  });
}

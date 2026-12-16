import { esc, fd, LEVEL, STS, SN, PRI, PN } from '../util.js';
import { I, prog, crumb } from '../state.js';
import { vis } from '../query.js';
import { avs, tagc, stc, prc, dueH, pbar, tyb, emptyAll, emptyFilter } from '../ui.js';

const TCOLS = [['key', 'ID'], ['title', 'Title'], ['type', 'Type'], ['status', 'Status'], ['priority', 'Priority'], ['who', 'People'], ['tags', 'Tags'], ['start', 'Start'], ['due', 'Due'], ['progress', 'Progress']];

function tval(it, k) {
  if (k === 'who') return it.who.join(', ').toLowerCase();
  if (k === 'tags') return it.tags.join(', ').toLowerCase();
  if (k === 'type') return LEVEL[it.type];
  if (k === 'status') return STS.indexOf(it.status);
  if (k === 'priority') return PRI.indexOf(it.priority);
  if (k === 'progress') return prog(it);
  if (k === 'key') return parseInt(it.key.replace(/\D/g, '')) || 0;
  return String(it[k] || '').toLowerCase();
}

export function vTickets(p) {
  const [k, dir] = p.sort;
  const a = vis().sort((x, y) => {
    const va = tval(x, k), vb = tval(y, k);
    if (va === '' && vb !== '') return 1;
    if (vb === '' && va !== '') return -1;
    return (va < vb ? -1 : va > vb ? 1 : 0) * dir;
  });
  for (const id of p.sel) if (!I.has(id)) p.sel.delete(id);
  const bulk = p.sel.size ? `<div class="bulk"><b>${p.sel.size} selected</b>
    <select data-bulk="status" aria-label="Set status"><option value="">Status…</option>${STS.map(s => `<option value="${s}">${SN[s]}</option>`).join('')}</select>
    <select data-bulk="priority" aria-label="Set priority"><option value="">Priority…</option>${PRI.map(s => `<option value="${s}">${PN[s]}</option>`).join('')}</select>
    <input data-bulk="tag" list="tlist" placeholder="Add #tag" aria-label="Add tag to selected">
    <input data-bulk="who" list="plist" placeholder="Assign…" aria-label="Assign selected">
    <input data-bulk="due" type="date" aria-label="Set due date">
    <button class="btn sm danger" data-act="bulkDel">Delete</button><button class="btn sm ghost" data-act="clearSel">Clear</button></div>` : '';
  const table = `<div class="scroll"><table class="tbl stack"><thead><tr><th><input type="checkbox" data-selall aria-label="Select all" ${a.length && a.every(i => p.sel.has(i.id)) ? 'checked' : ''}></th>${TCOLS.map(([c, n]) => `<th><button class="sorth" data-act="sort" data-k="${c}">${n}${k === c ? (dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead><tbody>
  ${a.map(it => { const pr = prog(it); return `<tr data-open="${it.id}" class="${p.sel.has(it.id) ? 'sel' : ''} ${it.status === 'done' ? 'isdone' : ''}"><td><input type="checkbox" data-sel="${it.id}" aria-label="Select ${esc(it.key)}" ${p.sel.has(it.id) ? 'checked' : ''}></td><td class="mu nw">${esc(it.key)}</td><td><span class="t1">${esc(it.title)}</span>${it.parent ? `<span class="t2">${esc(crumb(it))}</span>` : ''}</td><td>${tyb(it.type)}</td><td>${stc(it.status)}</td><td class="nw">${prc(it.priority) || `<span class="mu">${PN[it.priority]}</span>`}</td><td>${avs(it.who)}</td><td><span class="tgs">${it.tags.map(tagc).join('')}</span></td><td class="nw mu">${fd(it.start)}</td><td class="nw">${dueH(it)}</td><td><span class="pcell">${pbar(pr)}<span class="mu">${pr}%</span></span></td></tr>`; }).join('')}
  </tbody></table></div>`;
  return {
    title: 'Tickets',
    tools: `<span class="mu sm">${a.length} item${a.length === 1 ? '' : 's'}</span><button class="btn sm ghost" data-act="csv">Copy CSV</button><button class="btn sm" data-act="newTask">New task</button>`,
    body: bulk + (!I.size ? emptyAll() : a.length ? table : emptyFilter()),
  };
}

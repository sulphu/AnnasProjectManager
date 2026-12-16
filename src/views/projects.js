import { esc, fd, TN, CHILD, IC } from '../util.js';
import { I, ui, kids, prog } from '../state.js';
import { flat, filtering } from '../query.js';
import { avs, tagc, prc, dueH, pbar, tyb, blkH, ckb, emptyAll, emptyFilter } from '../ui.js';

export function treeRow({ it, d, match }) {
  const k = kids(it.id), p = prog(it), c = ui.col.has(it.id) && !filtering();
  return `<div class="trow lv-${it.type} ${match ? '' : 'dim'} ${it.status === 'done' ? 'isdone' : ''}" data-open="${it.id}" tabindex="0" style="--d:${d}">
  <span class="tl1">${k.length ? `<button class="chev ${c ? '' : 'o'}" data-tog="${it.id}" aria-label="${c ? 'Expand' : 'Collapse'} ${esc(it.title)}">${IC.chev}</button>` : '<span class="chev"></span>'}${ckb(it)}<span class="ttl">${esc(it.title)}</span>${tyb(it.type)}${blkH(it)}${prc(it.priority)}</span>
  <span class="tmeta"><span class="tl2">${it.tags.map(tagc).join('')}</span><span class="tl3">${avs(it.who)}</span><span class="tl4">${dueH(it) || (it.start ? `<span class="due">From ${fd(it.start)}</span>` : '')}</span><span class="tl5">${pbar(p)}<span class="mu">${p}%</span></span>
  <span class="tl6">${CHILD[it.type].map(t => `<button class="mini" data-add="${it.id}" data-t="${t}">+ ${TN[t]}</button>`).join('')}</span></span></div>`;
}

export function vProjects() {
  const rows = flat();
  return {
    title: 'Projects',
    tools: '<button class="btn sm ghost" data-act="expandAll">Expand all</button><button class="btn sm ghost" data-act="collapseAll">Collapse all</button><button class="btn sm" data-act="newProject">New project</button>',
    body: !I.size ? emptyAll() : rows.length ? `<div class="tree">${rows.map(treeRow).join('')}</div>` : emptyFilter(),
  };
}

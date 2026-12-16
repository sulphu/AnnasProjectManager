import { esc, STS, SN, IC } from '../util.js';
import { C, I, S, prog, crumb } from '../state.js';
import { vis, compile, byDue } from '../query.js';
import { avs, tagc, prc, dueH, pbar, tyb, blkH, emptyAll } from '../ui.js';

// The status board exists until someone edits it; then it is saved like any other.
export const defaultBoard = () => ({ id: 'default', name: 'Status', order: -1, cols: STS.map(s => ({ id: s, name: SN[s], q: 'status:' + s, drop: { status: s, tag: '', who: '' }, limit: 0 })) });
export function boards() {
  const a = [...C.boards.values()].filter(b => b && Array.isArray(b.cols)).sort((x, y) => (x.order || 0) - (y.order || 0));
  if (!a.some(b => b.id === 'default')) a.unshift(defaultBoard());
  return a;
}
export function getBoard(id) { const bs = boards(); return bs.find(b => b.id === id) || bs[0]; }

export function card(it, col, board) {
  const p = prog(it);
  const meta = it.who.length || it.due || p;
  return `<div class="card ${it.status === 'done' ? 'isdone' : ''}" data-card="${it.id}" data-from="${esc(col)}" data-fb="${esc(board)}" data-open="${it.id}" tabindex="0">
  <div class="c1"><span class="mu">${esc(it.key)}</span>${tyb(it.type)}${prc(it.priority)}${blkH(it)}</div>
  <div class="ct">${esc(it.title)}</div>${it.parent ? `<span class="t2">${esc(crumb(it))}</span>` : ''}
  ${it.tags.length ? `<div class="tags">${it.tags.map(tagc).join('')}</div>` : ''}
  ${meta ? `<div class="c3">${avs(it.who)}<span class="sp"></span>${dueH(it)}${p ? `<span class="mu">${p}%</span>` : ''}</div>` : ''}${p && p < 100 ? pbar(p) : ''}</div>`;
}

export function vBoard(p) {
  const b = getBoard(p.board), base = vis();
  const tabs = boards().map(x => `<button role="tab" aria-selected="${x.id === b.id}" data-act="board" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('');
  const cols = b.cols.map(c => {
    const items = base.filter(compile(c.q)).sort(byDue);
    return `<div class="kcol ${c.limit && items.length > c.limit ? 'over' : ''}" data-drop="${esc(c.id)}" data-kind="col" data-board="${esc(b.id)}">
    <div class="kh"><span class="kn">${esc(c.name)}</span><span class="kc">${items.length}${c.limit ? ' / ' + c.limit : ''}</span><button class="ib sm" data-act="editCol" data-id="${esc(c.id)}" aria-label="Edit column ${esc(c.name)}">${IC.dots}</button></div>
    ${c.q ? `<div class="kq">${esc(c.q)}</div>` : ''}
    <div class="kbody">${items.map(it => card(it, c.id, b.id)).join('')}</div>
    <form class="kadd" data-col="${esc(c.id)}" data-board="${esc(b.id)}"><input id="${p.id}-ka-${esc(c.id)}" placeholder="+ Add task" aria-label="Add task to ${esc(c.name)}" autocomplete="off"></form></div>`;
  }).join('');
  return {
    title: 'Board',
    fill: true,
    tools: `<div class="btabs" role="tablist" aria-label="Boards">${tabs}<button class="ib sm" data-act="newBoard" aria-label="New board">${IC.plus}</button></div><span class="sp"></span><button class="btn sm ghost" data-act="editBoard">Board settings</button><button class="btn sm" data-act="newCol">Add column</button>`,
    body: !I.size && !S.ready ? emptyAll() : `<div class="kb">${cols}<button class="kcol kaddcol" data-act="newCol">+ Column</button></div>`,
  };
}

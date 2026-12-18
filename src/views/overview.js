import { esc, fd, addD, TN } from '../util.js';
import { I, M, kids, desc, prog, isOver, peopleNames, allTags } from '../state.js';
import { vis, treeSet, byDue, qtag, qwho } from '../query.js';
import { av, pbar, rowLi, emptyAll } from '../ui.js';
import { chartsHtml, chartsButton, fold } from '../charts.js';

export function vOverview() {
  const r = { title: 'Overview', tools: chartsButton() };
  if (!I.size) return { ...r, body: emptyAll() };
  const all = vis(), open = all.filter(i => i.status !== 'done'), over = open.filter(isOver);
  const wk = addD(M.today, 7), soon = open.filter(i => i.due && i.due >= M.today && i.due <= wk);
  const list = [...over, ...soon].sort(byDue).slice(0, 14), ts = treeSet();
  const roots = kids(null).filter(i => ts.has(i.id) && i.type !== 'subtask');
  const ppl = peopleNames().map(n => { const m = open.filter(i => i.who.includes(n)); return { n, c: m.length, o: m.filter(isOver).length }; }).filter(p => p.c).sort((a, b) => b.c - a.c);
  const mx = Math.max(1, ...ppl.map(p => p.c));
  const tags = [...allTags(all)].sort((a, b) => b[1] - a[1]).slice(0, 30);
  const figs = [[open.length, 'Open'], [over.length, 'Overdue', over.length ? 'bd' : ''], [soon.length, 'Due in 7 days'], [all.filter(i => i.status === 'done').length, 'Done']];
  const sec = (k, title, inner) => fold(k, 'ovsec', `<h3>${title}</h3>`, inner);
  const body = sec('sum', 'Summary', `<div class="figs">${figs.map(f => `<div><div class="fn ${f[2] || ''}">${f[0]}</div><div class="fl">${f[1]}</div></div>`).join('')}</div>`)
  + chartsHtml()
  + `<div class="cols">
    ${sec('due', 'Overdue and due this week', list.length ? `<ul class="rows">${list.map(rowLi).join('')}</ul>` : '<p class="mu">Nothing overdue or due this week.</p>')}
    ${sec('projects', 'Projects', roots.map(p => { const pr = prog(p), o = desc(p.id).filter(d => d.status !== 'done').length; return `<div class="prow" data-open="${p.id}" tabindex="0"><span class="rt"><span class="t1">${esc(p.title)}</span><span class="t2">${TN[p.type]} · ${o} open${p.due ? ' · due ' + fd(p.due) : ''}</span></span><span class="pl">${pbar(pr)}<span>${pr}%</span></span></div>`; }).join('') || '<p class="mu">No projects match.</p>')}
    ${sec('workload', 'Workload', ppl.map(p => `<button class="wl" data-addq="${esc(qwho(p.n))}" title="Filter by ${esc(p.n)}">${av(p.n)}<span class="ttl">${esc(p.n)}</span><span class="wb"><i style="width:${(p.c / mx) * 100}%"></i></span><span class="wc">${p.c} open${p.o ? ` · <b class="bd">${p.o} overdue</b>` : ''}</span></button>`).join('') || '<p class="mu">Assign people to items to see who has what.</p>')}
    ${sec('tags', 'Tags', `<div class="tcloud">${tags.map(([t, c]) => `<button class="tag" data-addq="${esc(qtag(t))}">#${esc(t)} <span class="mu">${c}</span></button>`).join('') || '<p class="mu">Add #tags to items to group them.</p>'}</div>`)}
  </div>`;
  return { ...r, body };
}
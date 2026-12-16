// Split panes: up to three views side by side, each with its own settings.
import { $, $$, esc, LS, ds, T0, diffD, VIEWS, VN, MAX_PANES, IC } from './util.js';
import { C, I, M, S, ui, hooks, index, peopleNames, allTags } from './state.js';
import { setFilter, vis } from './query.js';
import { renderDrawer, closeDrawer } from './drawer.js';
import { vOverview } from './views/overview.js';
import { vProjects } from './views/projects.js';
import { vTickets } from './views/tickets.js';
import { vBoard } from './views/board.js';
import { vGantt, ZOOM } from './views/gantt.js';
import { vCal } from './views/calendar.js';

export const VR = { overview: vOverview, projects: vProjects, tickets: vTickets, board: vBoard, gantt: vGantt, calendar: vCal };

export function newPane(view) {
  return { id: 'p' + Math.random().toString(36).slice(2, 7), view, w: 1, sort: ['due', 1], board: 'default', zoom: 'week', cal: null, calMode: 'due', gKeep: false, sel: new Set(), G: null, dirty: false };
}
export const activePane = () => ui.panes[ui.active] || ui.panes[0];
export function paneOf(el) { const id = el && el.closest && el.closest('[data-pane]')?.dataset.pane; return ui.panes.find(p => p.id === id) || activePane(); }
const viewsFromHash = () => location.hash.slice(1).split('-').filter(v => VIEWS.includes(v)).slice(0, MAX_PANES);

export function savePanes() {
  LS.set('fl-panes', ui.panes.map(p => ({ view: p.view, w: p.w, sort: p.sort, board: p.board, zoom: p.zoom, calMode: p.calMode })));
  const h = ui.panes.map(p => p.view).join('-');
  if (location.hash.slice(1) !== h) { try { history.replaceState(null, '', '#' + h); } catch (e) { location.hash = h; } }
}
export function loadPanes() {
  const saved = LS.get('fl-panes', []);
  const fromHash = viewsFromHash();
  const views = fromHash.length ? fromHash : (Array.isArray(saved) ? saved.map(s => s && s.view).filter(v => VIEWS.includes(v)).slice(0, MAX_PANES) : []);
  ui.panes = (views.length ? views : ['overview']).map((v, i) => {
    const p = newPane(v), s = saved[i];
    if (s && s.view === v) {
      p.w = Math.max(0.2, +s.w || 1);
      if (Array.isArray(s.sort)) p.sort = s.sort;
      if (s.board) p.board = String(s.board);
      if (s.zoom in ZOOM) p.zoom = s.zoom;
      p.calMode = s.calMode === 'span' ? 'span' : 'due';
    }
    return p;
  });
  ui.active = 0;
}
// Back/forward or an edited address: match panes to the hash.
export function routeHash() {
  const v = viewsFromHash();
  if (!v.length || v.join('-') === ui.panes.map(p => p.view).join('-')) return;
  ui.panes = v.map((view, i) => { const p = ui.panes[i] || newPane(view); if (p.view !== view) { p.view = view; p.gKeep = false; } return p; });
  ui.active = Math.min(ui.active, ui.panes.length - 1);
  renderLayout();
}

export function setActive(i) {
  if (i < 0 || i >= ui.panes.length) return;
  ui.active = i;
  $$('.pane').forEach((el, j) => el.classList.toggle('act', j === i && ui.panes.length > 1));
  const v = activePane().view;
  $$('.top nav button').forEach(b => b.setAttribute('aria-current', b.dataset.v === v ? 'page' : 'false'));
}
export function setView(view, p = activePane()) {
  if (!VIEWS.includes(view)) return;
  p.view = view; p.gKeep = false;
  savePanes();
  renderPane(p, true);
  setActive(ui.panes.indexOf(p));
}
export function splitPane() {
  if (ui.panes.length >= MAX_PANES) return false;
  const open = new Set(ui.panes.map(p => p.view));
  const view = ['tickets', 'projects', 'board', 'gantt', 'calendar', 'overview'].find(v => !open.has(v)) || 'tickets';
  ui.panes.splice(ui.active + 1, 0, newPane(view));
  ui.active += 1;
  savePanes();
  renderLayout();
  return true;
}
export function closePane(p) {
  if (ui.panes.length < 2) return;
  const i = ui.panes.indexOf(p);
  ui.panes.splice(i, 1);
  ui.active = Math.max(0, Math.min(ui.active, ui.panes.length - 1));
  savePanes();
  renderLayout();
}

export function renderLayout() {
  const m = $('#main');
  m.innerHTML = ui.panes.map((p, i) => `${i ? `<div class="split" data-split="${i - 1}" role="separator" aria-orientation="vertical" aria-label="Resize panes" tabindex="0"></div>` : ''}<section class="pane glass" data-pane="${p.id}" data-view="${p.view}" style="--w:${p.w}" aria-label="${VN[p.view]}"></section>`).join('');
  m.classList.toggle('multi', ui.panes.length > 1);
  $('#splitBtn').disabled = ui.panes.length >= MAX_PANES;
  ui.panes.forEach(p => renderPane(p, true));
  setActive(ui.active);
}

export const typingIn = el => { const a = document.activeElement; return !!a && el.contains(a) && a.matches('input:not([type=checkbox]):not([type=range]):not([type=file]),textarea,select'); };

export function gToday(p) { const g = $(`[data-pane="${p.id}"] .gwrap`); if (g && p.G) g.scrollLeft = Math.max(0, diffD(p.G.r0, M.today) * p.G.px - 200); }

export function renderPane(p, force) {
  const el = $(`[data-pane="${p.id}"]`);
  if (!el) return;
  if (typingIn(el) && !force) { p.dirty = true; return; }
  p.dirty = false;
  const a = document.activeElement, fid = a && el.contains(a) ? a.id : null;
  const pb = $('.pbody', el), sy = pb ? pb.scrollTop : 0;
  const gw = $('.gwrap', el), gx = gw && gw.scrollLeft, gy = gw && gw.scrollTop;
  const kb = $('.kb', el), kx = kb && kb.scrollLeft, ky = $$('.kbody', el).map(b => b.scrollTop);
  const r = VR[p.view](p);
  const multi = ui.panes.length > 1;
  el.setAttribute('aria-label', VN[p.view]);
  el.dataset.view = p.view;
  el.classList.toggle('fill', !!r.fill);
  el.innerHTML = `<div class="ph"><h2>${esc(r.title)}</h2><div class="tools">${r.tools || ''}</div>${multi ? `<button class="ib" data-act="closePane" aria-label="Close ${VN[p.view]} pane">${IC.x}</button>` : ''}</div><div class="pbody">${r.body}</div>`;
  const pb2 = $('.pbody', el); if (pb2) pb2.scrollTop = sy;
  const g = $('.gwrap', el);
  if (g) { if (p.gKeep && gw) { g.scrollLeft = gx; g.scrollTop = gy; } else { gToday(p); p.gKeep = true; } }
  const k = $('.kb', el);
  if (k && kb) { k.scrollLeft = kx; $$('.kbody', el).forEach((b, i) => (b.scrollTop = ky[i] || 0)); }
  if (fid) document.getElementById(fid)?.focus();
}
export function renderPanes(force) { ui.panes.forEach(p => renderPane(p, force)); }

function lists() {
  $('#plist').innerHTML = peopleNames().map(n => `<option value="${esc(n)}">`).join('');
  $('#tlist').innerHTML = [...allTags().keys()].sort().map(t => `<option value="${esc(t)}">`).join('');
  const hidden = ui.q.trim() ? I.size - vis().length : 0;
  $('#pills').innerHTML = (hidden ? `<span class="pill warn"><button data-act="clearQ" title="Clear the filter">${hidden} hidden by filter · Clear</button></span>` : '') + [...C.filters.values()].sort((a, b) => String(a.name).localeCompare(String(b.name))).map(f => `<span class="pill"><button data-act="useFilter" data-id="${esc(f.id)}">${esc(f.name)}</button><button class="x" data-act="rmFilter" data-id="${esc(f.id)}" aria-label="Remove saved filter ${esc(f.name)}">×</button></span>`).join('');
}

let raf = 0;
export function renderAll() {
  raf = 0;
  const force = S.own;
  S.own = false;
  M.today = ds(T0());
  index();
  setFilter();
  lists();
  renderPanes(force);
  if (ui.open) {
    if (!I.has(ui.open)) { if (S.ready) closeDrawer(); }
    else if (typingIn($('#drawer'))) M.drawerDirty = true;
    else renderDrawer(true);
  }
}
export function sched() { if (!raf) raf = requestAnimationFrame(renderAll); }
hooks.sched = sched;

// Re-render anything that was skipped while someone was typing in it.
export function flushDirty() {
  ui.panes.forEach(p => { if (p.dirty) { const el = $(`[data-pane="${p.id}"]`); if (el && !typingIn(el)) renderPane(p); } });
  if (M.drawerDirty && !typingIn($('#drawer'))) renderDrawer();
}
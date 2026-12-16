// Small helpers, constants and icons shared by every module.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clone = o => JSON.parse(JSON.stringify(o));

// Dates are kept as local 'YYYY-MM-DD' strings so they compare as text.
export const pad = n => String(n).padStart(2, '0');
export const ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const pd = s => { const [a, b, c] = String(s).split('-').map(Number); return new Date(a, (b || 1) - 1, c || 1); };
export const T0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
export const diffD = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const fd = s => { if (!s) return ''; const d = pd(s); return d.getDate() + ' ' + MON[d.getMonth()] + (d.getFullYear() !== T0().getFullYear() ? ' ' + d.getFullYear() : ''); };
export const fdt = t => { const d = new Date(t); return d.getDate() + ' ' + MON[d.getMonth()] + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };

// localStorage that never throws (it can be missing in sandboxed frames).
export const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
};

export const TYPES = ['project', 'subproject', 'task', 'subtask'];
export const LEVEL = { project: 0, subproject: 1, task: 2, subtask: 3 };
export const TN = { project: 'Project', subproject: 'Sub-project', task: 'Task', subtask: 'Sub-task' };
export const CHILD = { project: ['subproject', 'task'], subproject: ['task'], task: ['subtask'], subtask: [] };
export const STS = ['todo', 'doing', 'review', 'done'];
export const SN = { todo: 'To do', doing: 'In progress', review: 'Review', done: 'Done' };
export const PRI = ['urgent', 'high', 'med', 'low'];
export const PN = { urgent: 'Urgent', high: 'High', med: 'Medium', low: 'Low' };
export const VIEWS = ['overview', 'projects', 'tickets', 'board', 'gantt', 'calendar'];
export const VN = { overview: 'Overview', projects: 'Projects', tickets: 'Tickets', board: 'Board', gantt: 'Gantt', calendar: 'Calendar' };
export const MAX_PANES = 3;

const svg = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
export const IC = {
  chev: svg('<path d="m9 6 6 6-6 6"/>'),
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
  dots: svg('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'),
  left: svg('<path d="m15 6-6 6 6 6"/>'),
  right: svg('<path d="m9 6 6 6-6 6"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  split: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M12 4.5v15"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
};

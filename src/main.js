// Entry point.
import { $, VIEWS, VN, IC } from './util.js';
import { ui, index } from './state.js';
import { setFilter } from './query.js';
import { initStore } from './store.js';
import { initDrawer, openItem } from './drawer.js';
import { loadPanes, renderLayout } from './panes.js';
import { initInteract } from './interact.js';
import { initAutocomplete } from './autocomplete.js';
import { initWorkspaces } from './workspaces.js';
import { initPeople } from './people.js';
import { initNotifications } from './notify.js';
import { initCharts } from './charts.js';

// Fill the static chrome.
$('#nav').innerHTML = VIEWS.map(v => `<button data-act="view" data-v="${v}">${VN[v]}</button>`).join('');
$('#splitBtn').innerHTML = IC.split;
$('#setBtn').innerHTML = IC.gear;
$('#helpBtn').innerHTML = IC.help;
$('#qIcon').outerHTML = IC.search;
$('#q').value = ui.q;
$('#hideBtn').setAttribute('aria-pressed', ui.hide);

initDrawer();
initInteract();
initAutocomplete();
initWorkspaces();
initPeople();
initNotifications(openItem);
initCharts();
index();
setFilter();
loadPanes();
renderLayout();
initStore();

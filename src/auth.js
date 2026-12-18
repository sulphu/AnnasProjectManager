// Sign-in page and session handling for the Supabase back end.
// Only used when .env.local has VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.
import { $, esc, LS } from './util.js';
import { ui } from './state.js';
import { sb } from './supabase.js';
import { WS, DEFAULT_NAME, loadWorkspaces, createWorkspace, renderBrand, plannerName, suggestName } from './workspaces.js';
import { startNotifications, stopNotifications } from './notify.js';

export { sb };

let current = null; // the signed-in user's id
let recovering = false; // true while someone is setting a new password from a reset link
const here = () => location.origin + location.pathname;

// The sign-in page shows the planner last opened in this browser; other screens a neutral name.
function screen(html, name = DEFAULT_NAME) {
  let el = $('#login');
  if (!el) { el = document.createElement('div'); el.id = 'login'; document.body.appendChild(el); }
  el.innerHTML = `<div class="lcard glass"><div class="brand"><span class="mark" aria-hidden="true"></span>${esc(name)}</div>${html}<p class="lmsg" id="lMsg" role="status"></p></div>`;
  el.hidden = false;
  setTimeout(() => el.querySelector('input')?.focus(), 0);
}
const hideScreen = () => { const el = $('#login'); if (el) el.hidden = true; };
function msg(text, isErr) { const m = $('#lMsg'); if (m) { m.textContent = text; m.classList.toggle('err', !!isErr); } }
function busy(on) { document.querySelectorAll('#login button').forEach(b => (b.disabled = on)); }
function wireOut() { $('#lOut')?.addEventListener('click', () => sb.auth.signOut()); $('#lReload')?.addEventListener('click', () => location.reload()); }

function showSignIn() {
  screen(`<h1>Sign in</h1>
  <form id="lForm" class="lform">
    <label class="fld">Email<input id="lEmail" type="email" autocomplete="email" required></label>
    <label class="fld">Password<input id="lPass" type="password" autocomplete="current-password"></label>
    <button class="btn pri" type="submit">Sign in</button>
  </form>
  <button class="btn ghost" type="button" id="lLink">Email me a sign-in link instead</button>
  <button class="lnk2" type="button" id="lForgot">Forgot your password?</button>`, plannerName());
  $('#lForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#lEmail').value.trim(), password = $('#lPass').value;
    if (!password) { msg('Enter your password, or use “Email me a sign-in link”.', true); return; }
    busy(true); msg('Signing in…');
    const { error } = await sb.auth.signInWithPassword({ email, password });
    busy(false);
    if (error) msg(error.message, true);
  });
  $('#lLink').addEventListener('click', async () => {
    const email = $('#lEmail').value.trim();
    if (!email) { msg('Enter your email first.', true); $('#lEmail').focus(); return; }
    busy(true); msg('Sending…');
    // New addresses get an account, but they only see planners an owner has added them to.
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: here(), shouldCreateUser: true } });
    busy(false);
    msg(error ? error.message : `Check ${email} for a sign-in link. Open it in this browser.`, !!error);
  });
  $('#lForgot').addEventListener('click', async () => {
    const email = $('#lEmail').value.trim();
    if (!email) { msg('Enter your email first, then click “Forgot your password?”.', true); $('#lEmail').focus(); return; }
    busy(true); msg('Sending…');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: here() });
    busy(false);
    msg(error ? error.message : `If ${email} has an account, a reset link is on its way.`, !!error);
  });
}

function showNewPassword() {
  screen(`<h1>Choose a password</h1>
  <form id="lNew" class="lform">
    <label class="fld">New password<input id="lPass1" type="password" autocomplete="new-password" minlength="8" required></label>
    <button class="btn pri" type="submit">Save password</button>
  </form>`);
  $('#lNew').addEventListener('submit', async e => {
    e.preventDefault();
    busy(true); msg('Saving…');
    const { error } = await sb.auth.updateUser({ password: $('#lPass1').value });
    busy(false);
    if (error) { msg(error.message, true); return; }
    recovering = false;
    hideScreen();
  });
}

// Signed in, but not in any planner yet.
function showNoPlanner(email) {
  if (WS.canCreate) {
    screen(`<h1>Create your planner</h1><p>You’re signed in as <b>${esc(email)}</b>. Give your planner a name. You can change it later in Settings.</p>
    <form id="lCreate" class="lform"><label class="fld">Planner name<input id="lName" value="${esc(suggestName(email))}" maxlength="80" required></label><button class="btn pri" type="submit">Create planner</button></form>
    <button class="btn ghost" type="button" id="lOut">Sign out</button>`);
    $('#lCreate').addEventListener('submit', async e => {
      e.preventDefault();
      busy(true); msg('Creating…');
      try { await createWorkspace($('#lName').value); } catch (err) { busy(false); msg(err.message, true); }
    });
  } else {
    screen(`<h1>No planner yet</h1><p>You’re signed in as <b>${esc(email)}</b>, but no planner has been shared with that email address. Ask a planner’s owner to add you under <b>Members and access</b>, then reload this page.</p>
    <button class="btn" type="button" id="lReload">Reload</button><button class="btn ghost" type="button" id="lOut">Sign out</button>`);
  }
  wireOut();
}

function showProblem(e) {
  const t = (e && (e.code || '') + ' ' + (e.message || '')) || '';
  const oldDb = /workspace|schema cache|does not exist|42P01|PGRST20/i.test(t);
  screen(`<h1>Can’t open your planners</h1><p>${oldDb
    ? 'The database hasn’t been set up for multiple planners yet. Run the new <b>supabase/schema.sql</b> in Supabase’s SQL Editor, then reload.'
    : esc('Something went wrong: ' + ((e && e.message) || 'check your connection') + '.')}</p>
  <button class="btn" type="button" id="lReload">Reload</button><button class="btn ghost" type="button" id="lOut">Sign out</button>`);
  wireOut();
}

function addSignOutButton(email) {
  let b = $('#signOut');
  if (!b) {
    b = document.createElement('button');
    b.id = 'signOut';
    b.className = 'btn sm ghost';
    b.addEventListener('click', () => sb.auth.signOut());
    $('.acts').prepend(b);
  }
  b.textContent = 'Sign out';
  b.title = 'Signed in as ' + email;
}

// Calls onIn(session) once signed in with a planner open, onOut() after signing out.
export function watchAuth(onIn, onOut) {
  sb.auth.onAuthStateChange((event, session) => {
    // Supabase advises not to await its own calls inside this callback, so defer the work.
    setTimeout(async () => {
      if (event === 'PASSWORD_RECOVERY') { recovering = true; showNewPassword(); return; }
      if (session && session.user.id !== current) {
        const email = session.user.email || '';
        let open;
        try { open = await loadWorkspaces(email); } catch (e) { current = null; showProblem(e); return; }
        if (!open) { current = null; showNoPlanner(email); return; }
        current = session.user.id;
        if (!ui.me) { ui.me = email.split('@')[0].replace(/^./, c => c.toUpperCase()); LS.set('fl-me', ui.me); }
        addSignOutButton(email);
        renderBrand();
        if (!recovering) hideScreen();
        onIn(session);
        startNotifications();
      } else if (!session) {
        const was = current;
        current = null;
        $('#signOut')?.remove();
        stopNotifications();
        WS.id = null; WS.role = null; WS.list = [];
        renderBrand();
        showSignIn();
        if (was) onOut();
      }
    }, 0);
  });
}

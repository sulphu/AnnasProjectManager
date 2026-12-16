// Sign-in page and session handling for the Supabase back end.
// Only used when .env.local has VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.
import { createClient } from '@supabase/supabase-js';
import { $, esc, LS } from './util.js';
import { ui } from './state.js';

const env = import.meta.env || {};
export const sb = env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY
  ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)
  : null;

let current = null; // the signed-in user's id
let recovering = false; // true while someone is setting a new password from a reset link
const here = () => location.origin + location.pathname;

function screen(html) {
  let el = $('#login');
  if (!el) { el = document.createElement('div'); el.id = 'login'; document.body.appendChild(el); }
  el.innerHTML = `<div class="lcard glass"><div class="brand"><span class="mark" aria-hidden="true"></span>Anna's project planner</div>${html}<p class="lmsg" id="lMsg" role="status"></p></div>`;
  el.hidden = false;
  setTimeout(() => el.querySelector('input')?.focus(), 0);
}
const hideScreen = () => { const el = $('#login'); if (el) el.hidden = true; };
function msg(text, isErr) { const m = $('#lMsg'); if (m) { m.textContent = text; m.classList.toggle('err', !!isErr); } }
function busy(on) { document.querySelectorAll('#login button').forEach(b => (b.disabled = on)); }

function showSignIn() {
  screen(`<h1>Sign in</h1>
  <form id="lForm" class="lform">
    <label class="fld">Email<input id="lEmail" type="email" autocomplete="email" required></label>
    <label class="fld">Password<input id="lPass" type="password" autocomplete="current-password"></label>
    <button class="btn pri" type="submit">Sign in</button>
  </form>
  <button class="btn ghost" type="button" id="lLink">Email me a sign-in link instead</button>
  <button class="lnk2" type="button" id="lForgot">Forgot your password?</button>`);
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
    // shouldCreateUser: false keeps it invite-only; people must already exist in Supabase.
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: here(), shouldCreateUser: false } });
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

function showNotOnTeam(email) {
  screen(`<h1>Not on the team yet</h1><p>You’re signed in as <b>${esc(email)}</b>, but that email isn’t on this planner’s team list. Ask the owner to add it, then sign in again.</p>
  <button class="btn" type="button" id="lOut">Sign out</button>`);
  $('#lOut').addEventListener('click', () => sb.auth.signOut());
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

// Calls onIn(session) once signed in (and on the team), onOut() after signing out.
export function watchAuth(onIn, onOut) {
  sb.auth.onAuthStateChange((event, session) => {
    // Supabase advises not to await its own calls inside this callback, so defer the work.
    setTimeout(async () => {
      if (event === 'PASSWORD_RECOVERY') { recovering = true; showNewPassword(); return; }
      if (session && session.user.id !== current) {
        const email = session.user.email || '';
        const { data, error } = await sb.from('team_members').select('email').limit(1);
        if (error || !data.length) { current = null; showNotOnTeam(email); return; }
        current = session.user.id;
        if (!ui.me) { ui.me = email.split('@')[0].replace(/^./, c => c.toUpperCase()); LS.set('fl-me', ui.me); }
        addSignOutButton(email);
        if (!recovering) hideScreen();
        onIn(session);
      } else if (!session) {
        const was = current;
        current = null;
        $('#signOut')?.remove();
        showSignIn();
        if (was) onOut();
      }
    }, 0);
  });
}
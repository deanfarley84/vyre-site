import { api } from './api.js';
import { esc, toast, listen, applyBars } from './ui.js';
import { i18n } from './i18n.js';
import { pages as base } from './pages.js';
import { pages2 } from './pages2.js';
import { pages3 } from './pages3.js';
import { setAgents, agentLabel, roleify } from './agents.js';

const pages = { ...base, ...pages2, ...pages3 };

const LOGO = '<img src="logo.svg" width="34" height="34" alt="">';
const root = document.getElementById('app');
const state = {};
let me = null, current = null, recog = null;

// Sidebar, grouped by job area. Empty groups are dropped (for example a staff member with few tabs).
const NAV = {
  owner: [
    ['gOverview', [['today', 'today'], ['outlook', 'outlook'], ['impact', 'impact'], ['office', 'office'], ['systems', 'systems'], ['savings', 'savings'], ['audit', 'audit']]],
    ['gSales', [['sales', 'sales']]],
    ['gOperations', [['escalations', 'escalations'], ['approvals', 'approvals'], ['reports', 'reports'], ['brain', 'brain']]],
    ['gFinance', [['finance', 'finance']]],
    ['gHR', [['team', 'team'], ['askHr', 'askHr']]],
    ['gOnboarding', [['start', 'start'], ['settings', 'settings']]],
    ['gModules', [['modules', 'modules']]],
    ['gWorkspace', [['inbox', 'inbox'], ['tasks', 'tasks'], ['ask', 'ask']]]
  ],
  manager: [
    ['gOverview', [['today', 'today'], ['outlook', 'outlook'], ['impact', 'impact'], ['office', 'office'], ['systems', 'systems'], ['savings', 'savings']]],
    ['gSales', [['sales', 'sales']]],
    ['gOperations', [['escalations', 'escalations'], ['approvals', 'approvals'], ['reports', 'reports'], ['brain', 'brain']]],
    ['gHR', [['team', 'team'], ['askHr', 'askHr']]],
    ['gWorkspace', [['inbox', 'inbox'], ['tasks', 'tasks'], ['ask', 'ask'], ['myApprovals', 'myApprovals']]]
  ],
  staff: [
    ['gWorkspace', [['myDay', 'myDay'], ['inbox', 'inbox'], ['tasks', 'tasks'], ['ask', 'ask'], ['askHr', 'askHr'], ['myApprovals', 'myApprovals']]],
    ['gOperations', [['office', 'office'], ['reports', 'reports'], ['brain', 'brain'], ['audit', 'audit']]]
  ]
};
const home = () => (me.user.role === 'staff' ? 'myDay' : 'today');
// Staff see only the tabs their owner or manager switched on (the server enforces the same list).
const navFor = () => (me.user.role === 'staff' && me.user.tabs ? NAV.staff.map(([h, items]) => [h, items.filter(([id]) => me.user.tabs.includes(id))]) : NAV[me.user.role]).filter(([, items]) => items.length);
// Some pages live under another tab's access (the brain map is part of the brain).
const TAB_OF = { brainmap: 'brain' };
const allowed = (p) => navFor().some(([, items]) => items.some(([id]) => id === (TAB_OF[p] || p)));
const route = () => { const p = location.hash.replace(/^#\//, '').split('?')[0] || home(); return allowed(p) ? p : home(); };
const hashParams = () => new URLSearchParams(location.hash.split('?')[1] || '');

// Two separate sign-ins. Management (owners and managers) and staff each refuse the other's accounts.
function loginView(err, portal = localStorage.getItem('portal') || 'staff') {
  const mg = portal === 'management';
  root.innerHTML = `<div class="login ${mg ? 'mgmt' : ''}"><form class="card" data-login>
    <div class="brand">${LOGO}<b>Adelante OS</b></div>
    <div class="seg portal" role="tablist">${[['staff', i18n.L('Staff', 'Equipo')], ['management', i18n.L('Management', 'Dirección')]].map(([v, l]) => `<button type="button" role="tab" data-portal="${v}" class="${portal === v ? 'on' : ''}" aria-selected="${portal === v}">${l}</button>`).join('')}</div>
    <h1>${mg ? i18n.L('Management sign-in', 'Acceso de dirección') : i18n.L('Staff sign-in', 'Acceso del equipo')}</h1>
    <div class="small muted">${mg ? i18n.L('For owners and managers only: sales, finance, forecasts, approvals and your team.', 'Solo para propietarios y responsables: ventas, finanzas, previsiones, aprobaciones y tu equipo.') : i18n.L('Your day, your tasks and your agents. You see the tabs your manager has given you.', 'Tu día, tus tareas y tus agentes. Ves las pestañas que te ha dado tu responsable.')}</div>
    ${err ? `<div class="error">${esc(err.message || err)}${err.portal ? ` <button type="button" class="btn line small" data-portal="${err.portal}">${err.portal === 'management' ? i18n.L('Go to management sign-in', 'Ir al acceso de dirección') : i18n.L('Go to staff sign-in', 'Ir al acceso del equipo')}</button>` : ''}</div>` : ''}
    <label class="field">${i18n.t('email')}<input name="email" type="email" autocomplete="username" required></label>
    <label class="field">${i18n.t('password')}<input name="password" type="password" autocomplete="current-password" required></label>
    <button class="btn">${i18n.t('signIn')}</button>
    <div class="row">${['en', 'es'].map((l) => `<button type="button" class="btn line small" data-lang="${l}">${l === 'en' ? 'English' : 'Español'}</button>`).join('')}</div>
  </form></div>`;
  root.querySelector('[data-login]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try { await api('/api/auth/login', { method: 'POST', body: { email: f.email.value, password: f.password.value, portal } }); await boot(); }
    catch (er) { loginView(er, portal); }
  });
  root.querySelectorAll('[data-portal]').forEach((b) => b.addEventListener('click', () => { localStorage.setItem('portal', b.dataset.portal); loginView(null, b.dataset.portal); }));
  root.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { i18n.set(b.dataset.lang); loginView(null, portal); }));
}

function shell(content, counts) {
  const nav = navFor().map(([head, items]) => `<div class="navhead">${i18n.t(head)}</div>${items.map(([id, key]) => `<a href="#/${id}" class="${current === id ? 'on' : ''}" ${current === id ? 'aria-current="page"' : ''}><span>${i18n.t(key)}</span>${counts[id] ? `<span class="badge">${counts[id]}</span>` : ''}</a>`).join('')}`).join('');
  return `<div class="shell"><aside class="side"><div class="brand">${LOGO}<div><b>Adelante OS</b><div class="tiny muted">${esc(me.business.name || '')}</div></div></div>
    <nav class="nav" aria-label="Main">${nav}</nav>
    <div class="who"><div class="small"><b>${esc(me.user.name)}</b><div class="tiny muted">${esc([me.user.jobTitle, i18n.t(me.user.role)].filter((x, i, a) => x && a.indexOf(x) === i).join(' · '))}</div></div>
      <div class="seg">${['en', 'es'].map((l) => `<button data-lang="${l}" class="${i18n.lang === l ? 'on' : ''}">${l === 'en' ? 'English' : 'Español'}</button>`).join('')}</div>
      <div class="tiny"><span class="pill ${me.mode.live ? 'ok' : 'warn'}">${me.mode.live ? i18n.t('live') : i18n.t('demo')}</span> ${me.ai ? '' : `<span class="tiny muted">${i18n.L('Rules mode (no AI key)', 'Modo reglas (sin clave de IA)')}</span>`}</div>
      <button class="btn line small" data-signout>${i18n.t('signOut')}</button></div></aside>
    <main class="main" id="main"><div class="top"><form class="cmd" data-cmd><input name="q" placeholder="${i18n.t('cmd')}" autocomplete="off" aria-label="${i18n.t('cmd')}"><button type="button" class="btn ghost small" data-voice>${state.listening ? i18n.t('listening') : i18n.t('speak')}</button><button class="btn">${i18n.t('go')}</button></form></div>
    <div id="page">${content}</div></main></div>`;
}

async function counts() {
  if (me.user.role === 'staff') {
    const [d, tk] = await Promise.all([api('/api/my/drafts'), api('/api/my/tasks')]);
    return { inbox: d.filter((x) => x.status === 'pending').length, tasks: tk.filter((x) => x.status === 'open').length };
  }
  const [e, a, d] = await Promise.all([api('/api/escalations'), api('/api/approvals'), api('/api/my/drafts')]);
  return { escalations: e.filter((x) => x.status === 'open').length, approvals: a.filter((x) => x.status === 'pending').length, inbox: d.filter((x) => x.status === 'pending').length };
}

const ctx = {
  get me() { return me; }, state,
  rerender: () => render(),
  reload: () => boot(),
  voice: (onText) => {
    if (recog) { recog.stop(); recog = null; return; }
    recog = listen(i18n.lang, onText, (s) => {
      state.listening = s === 'listening';
      if (s === 'unsupported') toast(i18n.L('Voice input isn’t supported in this browser.', 'Este navegador no admite la entrada por voz.'));
      if (s !== 'listening') recog = null;
      const b = document.querySelector('[data-voice]'); if (b) b.textContent = state.listening ? i18n.t('listening') : i18n.t('speak');
    });
  }
};

let live = null;
async function render() {
  current = route();
  if (live && live.destroy) live.destroy();
  let page;
  try {
    page = await pages[current](ctx);
  } catch (e) {
    if (e.status === 401) return loginView();
    page = { html: `<div class="error">${esc(e.message)}</div>` };
    if (e.status === 403 && me && me.user.role === 'staff') me = await api('/api/me').catch(() => me);
  }
  const c = await counts().catch(() => ({}));
  const scrollY = window.scrollY;
  root.innerHTML = shell(page.html, c);
  window.scrollTo(0, scrollY);
  applyBars(root);
  bind(page);
  live = page;
  if (page.after) page.after(root);
  const hp = hashParams();
  // Deep links from a strategy suggestion: #/modules?focus=sales scrolls to that module group.
  if (current === 'modules' && !hp.get('focus')) state.focus = null;
  if (hp.get('focus')) { state.focus = hp.get('focus'); const el = document.getElementById('group-' + hp.get('focus')); if (el) { el.classList.add('focus'); el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } }
  if (hp.get('connected')) toast(i18n.L(`Connected: ${hp.get('connected')}`, `Conectado: ${hp.get('connected')}`));
  if (hp.get('error')) toast(i18n.L('The connection didn’t complete. Bruno has a report if anything failed.', 'La conexión no se completó. Bruno tiene un aviso si algo falló.'), 6000);
  if (hp.toString()) history.replaceState(null, '', '#/' + current);
}

function bind(page) {
  const pg = root.querySelector('#page');
  pg.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !page.acts || !page.acts[el.dataset.act]) return;
    e.preventDefault();
    el.disabled = true;
    try { await page.acts[el.dataset.act](el, ctx); } catch (er) { toast(er.message); } finally { if (el.isConnected) el.disabled = false; }
  });
  pg.addEventListener('change', async (e) => {
    const el = e.target.closest('[data-change]');
    if (!el || !page.changes) return;
    try { await page.changes[el.dataset.change](el, ctx); } catch (er) { toast(er.message); }
  });
  pg.querySelectorAll('form[data-submit]').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = f.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
    try { await page.submits[f.dataset.submit](f, ctx); } catch (er) { toast(er.message); if (btn) btn.disabled = false; }
  }));
  root.querySelectorAll('.side [data-lang]').forEach((b) => b.addEventListener('click', () => { i18n.set(b.dataset.lang); render(); }));
  root.querySelector('[data-signout]').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST', body: {} }); me = null; loginView(); });
  root.querySelector('[data-voice]').addEventListener('click', () => ctx.voice((txt) => { const i = root.querySelector('[data-cmd] input'); if (i) i.value = txt; }));
  root.querySelector('[data-cmd]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    if (!q) return;
    try {
      const out = await api('/api/chat', { method: 'POST', body: { text: q, lang: i18n.lang } });
      if (out[0]) toast(`${agentLabel(out[out.length - 1].agent)}: ${roleify(out[out.length - 1].body)}`, 6000);
      location.hash = '#/ask';
      if (current === 'ask') render();
    } catch (er) { toast(er.message); }
  });
}

async function boot() {
  try { me = await api('/api/me'); } catch { return loginView(); }
  setAgents(await api('/api/agents').catch(() => []));
  if (!localStorage.getItem('lang')) i18n.set(me.user.lang || 'en');
  i18n.set(i18n.lang);
  await render();
}

window.addEventListener('hashchange', () => { if (me) render(); });
boot();

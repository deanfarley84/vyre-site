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

const demoRoles = ['owner', 'manager', 'staff'];

function updateDemoNotice() {
  document.getElementById('demoNotice').textContent = i18n.L('Interactive demo · Fictional hotel data', 'Demo interactiva · Datos ficticios de un hotel');
  document.getElementById('demoBack').href = i18n.lang === 'es' ? '../es/' : '../';
}

async function switchRole(role) {
  if (!demoRoles.includes(role)) return;
  sessionStorage.setItem('demoRole', role);
  Object.keys(state).forEach((key) => delete state[key]);
  history.replaceState(null, '', location.pathname + location.search);
  await boot();
}

function shell(content, counts) {
  const nav = navFor().map(([head, items]) => `<div class="navhead">${i18n.t(head)}</div>${items.map(([id, key]) => `<a href="#/${id}" class="${current === id ? 'on' : ''}" ${current === id ? 'aria-current="page"' : ''}><span>${i18n.t(key)}</span>${counts[id] ? `<span class="badge">${counts[id]}</span>` : ''}</a>`).join('')}`).join('');
  return `<div class="shell"><aside class="side"><div class="brand">${LOGO}<div><b>Adelante OS</b><div class="tiny muted">${esc(me.business.name || '')}</div></div></div>
    <button type="button" class="btn line mobile-menu" data-menu aria-expanded="false" aria-controls="portalMenu">${i18n.L('Menu', 'Menú')} · ${i18n.t(current)}</button><div class="sideContent" id="portalMenu"><nav class="nav" aria-label="${i18n.L('Main', 'Principal')}">${nav}</nav>
    <div class="who"><div class="small"><b>${esc(me.user.name)}</b><div class="tiny muted">${esc([me.user.jobTitle, i18n.t(me.user.role)].filter((x, i, a) => x && a.indexOf(x) === i).join(' · '))}</div></div>
      <div class="seg">${['en', 'es'].map((l) => `<button data-lang="${l}" class="${i18n.lang === l ? 'on' : ''}">${l === 'en' ? 'English' : 'Español'}</button>`).join('')}</div>
      <div class="tiny"><span class="pill ${me.mode.live ? 'ok' : 'warn'}">${me.mode.live ? i18n.t('live') : i18n.t('demo')}</span> ${me.ai ? '' : `<span class="tiny muted">${i18n.L('Rules mode (no AI key)', 'Modo reglas (sin clave de IA)')}</span>`}</div>
      <label class="field">${i18n.L('Explore as', 'Explorar como')}<select data-demo-role>${demoRoles.map(r => `<option value="${r}" ${r === me.user.role ? 'selected' : ''}>${i18n.t(r)}</option>`).join('')}</select></label></div></div></aside>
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
  const target = route();
  const changed = target !== current;
  current = target;
  if (live && live.destroy) live.destroy();
  let page;
  try {
    page = await pages[current](ctx);
  } catch (e) {
    page = { html: `<div class="error">${esc(e.message)}</div>` };
    if (e.status === 403 && me && me.user.role === 'staff') me = await api('/api/me').catch(() => me);
  }
  const c = await counts().catch(() => ({}));
  if (route() !== target) return;
  const scrollY = changed ? 0 : window.scrollY;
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
  root.querySelectorAll('.side [data-lang]').forEach((b) => b.addEventListener('click', () => { i18n.set(b.dataset.lang); updateDemoNotice(); render(); }));
  root.querySelector('[data-demo-role]').addEventListener('change', (event) => switchRole(event.target.value));
  const menu = root.querySelector('[data-menu]');
  const side = root.querySelector('.side');
  const toggleMenu = (open) => {
    side.classList.toggle('menu-open', open);
    menu.setAttribute('aria-expanded', String(open));
  };
  menu.addEventListener('click', () => toggleMenu(!side.classList.contains('menu-open')));
  side.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && side.classList.contains('menu-open')) {
      toggleMenu(false);
      menu.focus();
    }
  });
  side.querySelector('nav').addEventListener('click', (event) => {
    if (event.target.closest('a')) toggleMenu(false);
  });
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
  if (!demoRoles.includes(sessionStorage.getItem('demoRole'))) sessionStorage.setItem('demoRole', 'owner');
  me = await api('/api/me');
  setAgents(await api('/api/agents').catch(() => []));
  if (!localStorage.getItem('lang')) i18n.set(me.user.lang || 'en');
  i18n.set(i18n.lang);
  updateDemoNotice();
  await render();
}

const lang = new URLSearchParams(location.search).get('lang');
if (['en', 'es'].includes(lang)) i18n.set(lang);
window.addEventListener('hashchange', () => { if (me) render(); });
boot();

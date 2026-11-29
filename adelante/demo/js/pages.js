import { api } from './api.js';
import { esc, toast } from './ui.js';
import { i18n } from './i18n.js';
import { agentLabel, roleify } from './agents.js';
import { connectorsHtml, connectorActs, connectorSubmits } from './pages2.js';

const t = (k) => i18n.t(k);
const L = (en, es) => i18n.L(en, es);
const eur = (n) => i18n.eur(n);
const dec = (n, d) => i18n.dec(n, d);
const seg = (items, cur, act) => `<div class="seg" role="group">${items.map(([v, label]) => `<button data-act="${act}" data-v="${esc(v)}" class="${String(cur) === String(v) ? 'on' : ''}" aria-pressed="${String(cur) === String(v)}">${esc(label)}</button>`).join('')}</div>`;
const empty = () => `<div class="muted small">${t('none')}</div>`;
const LEVELS_ = () => ({ harm: [L('Could harm the business or its reputation', 'Puede dañar el negocio o su reputación'), 'harm'], senior: [L('Needs senior review', 'Requiere revisión de dirección'), 'senior'], approval: [L('Needs approval', 'Necesita aprobación'), 'warn'], help: [L('Someone needs a manager', 'Alguien necesita a un responsable'), 'ok'] });

// ---------- signal brief (shared by Today and My day) ----------
const NOISE_L = () => ({ brief_item: L('emails, messages and updates Ada summarised or filed', 'correos, mensajes y avisos que Ada resumió o archivó'), parked: L('lower-priority items parked for later', 'asuntos de menor prioridad aparcados para después') });
function briefHtml(b, { picker = '', team = '' } = {}) {
  const done = JSON.parse(sessionStorage.getItem('briefDone') || '{}');
  return `<section class="card strong" aria-labelledby="sb-h">
    <div class="split"><div><div class="eyebrow">${L('Signal brief for today', 'Informe de señales de hoy')} · ${esc(b.name)}, ${esc(b.role)}</div>
      <h2 id="sb-h">${b.signalCount} ${L('signals from', 'señales de')} ${b.inputs} ${L('inputs', 'entradas')} · ${b.noise} ${L('filtered as noise', 'filtradas como ruido')}</h2></div>${picker}</div>
    <div class="row">
      <div class="grow2 list">
        <div class="small" ><b>${L('Do these first: they move your role forward', 'Haz esto primero: hace avanzar tu puesto')}</b></div>
        ${b.signals.length ? b.signals.map((s) => { const k = b.userId + (s.id || s.title); const d = !!done[k]; return `<div class="item ${d ? 'done' : ''}"><div class="n">${s.n}</div><div class="body"><div class="t">${esc(roleify(s.title))}</div><div class="small muted">${esc(roleify(s.why))}</div><div class="tiny">${esc(s.source)} · ${s.minutes} min${s.valueEur ? ' · ' + eur(s.valueEur) : ''}</div></div><button class="btn ghost small" data-act="briefDone" data-k="${esc(k)}" data-task="${s.kind === 'task' ? esc(s.id) : ''}">${d ? t('done') : t('markDone')}</button></div>`; }).join('') : empty()}
        <div class="small muted"><b>${L('Handled or parked as noise:', 'Gestionado o aparcado como ruido:')}</b> ${b.noiseBreakdown.map((x) => `${x.count} ${esc(NOISE_L()[x.action] || x.action.replace(/_/g, ' '))}`).join(' · ') || '0'}</div>
        ${b.growth ? `<div class="item"><div class="body"><div class="small"><b>${L('One move to grow your role', 'Un paso para crecer en tu puesto')}</b></div><div>${esc(roleify(b.growth))}</div></div></div>` : ''}
        ${b.focus ? `<div class="small muted">${L('Best focus window: ', 'Mejor franja para concentrarte: ')}${esc(b.focus)}</div>` : ''}
      </div>
      <div class="grow list">
        <div class="kpi num"><div class="tiny muted">${L('Time saved today', 'Tiempo ahorrado hoy')}</div><div class="v">${i18n.hm(b.saved.minutesToday)}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Worth today', 'Valor hoy')}</div><div class="v">${eur(b.saved.eurToday)}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Worth a month', 'Valor al mes')}</div><div class="v">${eur(b.saved.eurMonth)}</div><div class="tiny muted">${dec(b.saved.hoursMonth, 0)} h</div></div>
        <div class="tiny muted">${L('Basis: ', 'Base: ')}${b.noise} × ${dec(b.saved.basis.triageMinutes, 1)} min ${L('of triage avoided, at', 'de revisión evitada, a')} ${eur(b.saved.basis.hourlyCost)}/h.</div>
      </div>
    </div>${team}</section>`;
}
const briefActs = {
  async briefDone(el, ctx) {
    const done = JSON.parse(sessionStorage.getItem('briefDone') || '{}');
    done[el.dataset.k] = !done[el.dataset.k];
    sessionStorage.setItem('briefDone', JSON.stringify(done));
    if (el.dataset.task && ctx.me.user.id === ctx.state.briefUser) await api(`/api/my/tasks/${el.dataset.task}/done`, { method: 'POST', body: {} }).catch(() => {});
    ctx.rerender();
  }
};


// Layer 1: what's included and the value of working in one place instead of switching between systems.
export function layer1Html(d, { full = false, owner = false } = {}) {
  const items = d.items.map((x) => `<li>${esc(i18n.lang === 'es' ? x.es : x.en)}</li>`).join('');
  const kpis = `<div class="kpis">
    <div class="kpi num"><div class="tiny muted">${L('Saved per person', 'Ahorro por persona')}</div><div class="v">${i18n.hm(d.perPersonDay * 60)}</div><div class="tiny muted">${L('a day', 'al día')} · ${dec(d.perPersonWeek, 2)} h ${L('a week', 'a la semana')}</div></div>
    <div class="kpi num"><div class="tiny muted">${d.staff} ${L('staff together', 'personas juntas')}</div><div class="v">${dec(d.teamWeek, 1)} h</div><div class="tiny muted">${L('a week', 'a la semana')} · ${dec(d.teamYear, 0)} h ${L('a year', 'al año')}</div></div>
    <div class="kpi dark num"><div class="tiny">${L('Value of that time', 'Valor de ese tiempo')}</div><div class="v">${eur(d.valueMonth)}</div><div class="tiny">${L('a month', 'al mes')} · ${eur(d.valueYear)} ${L('a year', 'al año')}</div></div>
    <div class="kpi num"><div class="tiny muted">${L('Installation pays back in', 'La instalación se recupera en')}</div><div class="v">${d.installation.paybackMonths ? dec(d.installation.paybackMonths, 1) : '–'}</div><div class="tiny muted">${L('months, from this alone', 'meses, solo con esto')}</div></div></div>`;
  const basis = `<div class="tiny muted">${L(`Research: workers switch between apps and websites about 1,200 times a day and lose just under 4 hours a week getting back on track (Harvard Business Review, August 2022). We count ${d.recoveryPct}% of that as saved, because messages, bookings, deals, invoices and answers come into one dashboard and one search. Value at ${eur(d.hourly)} an hour (average staff employment cost ÷ 173 h), over ${d.workingWeeks} working weeks a year. This is an estimate: once live, the dashboard measures it.`, `Investigación: las personas cambian de aplicación o web unas 1.200 veces al día y pierden casi 4 horas a la semana en volver a centrarse (Harvard Business Review, agosto de 2022). Contamos como ahorrado un ${d.recoveryPct} % de eso, porque mensajes, reservas, oportunidades, facturas y respuestas llegan a un solo panel y una sola búsqueda. Valor a ${eur(d.hourly)} la hora (coste laboral medio ÷ 173 h), en ${d.workingWeeks} semanas laborables al año. Es una estimación: en marcha, el panel lo mide.`)} <a href="${esc(d.source.url)}" rel="noopener" target="_blank">${L('Source', 'Fuente')}</a></div>`;
  if (!full) return `<section class="card"><div class="split"><h2>${L('Layer 1: one place instead of switching between systems', 'Capa 1: un solo sitio en lugar de saltar entre sistemas')}</h2><a class="btn line small" href="#/modules">${L('What’s included', 'Qué incluye')}</a></div>${kpis}${basis}</section>`;
  return `<section class="card strong" id="layer1"><div class="eyebrow">${L('Layer 1 · the foundation', 'Capa 1 · la base')}</div><h2>${L('Included in every install', 'Incluido en cada instalación')}</h2>
    <div class="grid2"><div><ul class="small">${items}</ul></div>
    <div><h3>${L('Installation', 'Instalación')}</h3><table class="num small"><tbody>
      <tr><td>${L('Installation, from', 'Instalación, desde')}</td><td class="r"><b>${eur(d.installation.minimum)}</b></td></tr>
      <tr><td>· ${L('60% on the day of signature', '60 % el día de la firma')}</td><td class="r">${eur(d.installation.atSignature)}</td></tr>
      <tr><td>· ${L('40% when layer 1 and testing are complete', '40 % al completar la capa 1 y las pruebas')}</td><td class="r">${eur(d.installation.afterLayer1)}</td></tr></tbody></table>
      <div class="notice small">${L('Not included: AI usage (tokens) and third-party subscriptions, such as WhatsApp Business messages, Google Workspace, your CRM or accounts software. These are the customer’s own costs, billed by those providers according to use.', 'No incluido: el uso de IA (tokens) y las suscripciones de terceros, como mensajes de WhatsApp Business, Google Workspace, tu CRM o tu programa de contabilidad. Son costes del cliente, que facturan esos proveedores según el uso.')}</div></div></div>
    <h3>${L('What Layer 1 saves on its own, before any agent', 'Lo que ahorra la capa 1 por sí sola, antes de cualquier agente')}</h3>
    ${owner ? `<div class="row"><label class="field small">${L('Staff who use the systems', 'Personas que usan los sistemas')}<input type="number" min="1" max="5000" value="${d.staff}" data-change="l1" data-k="staff"></label><label class="field small">${L('Share of switching time saved', 'Parte del tiempo de cambio ahorrado')}<select data-change="l1" data-k="recovery">${[10, 15, 25, 35, 50].map((v) => `<option value="${v}" ${v === d.recoveryPct ? 'selected' : ''}>${v}%</option>`).join('')}</select></label></div>` : ''}
    ${kpis}${basis}</section>`;
}

export const pages = {
  // ---------- owner and managers ----------
  async today(ctx) {
    const owner = ctx.me.user.role === 'owner';
    const who = ctx.state.briefUser || ctx.me.user.id;
    const l1 = ctx.me.user.role !== 'staff' ? await api('/api/layer1').catch(() => null) : null;
    const [b, imp, esc_, appr, users, team] = await Promise.all([
      api(`/api/brief?user=${encodeURIComponent(who)}&lang=${i18n.lang}`), api('/api/impact?days=30'), api('/api/escalations'), api('/api/approvals'),
      owner ? api('/api/users') : Promise.resolve([]), owner ? api(`/api/briefs/team?lang=${i18n.lang}`) : Promise.resolve(null)
    ]);
    const openEsc = esc_.filter((e) => e.status === 'open'), pend = appr.filter((a) => a.status === 'pending');
    const picker = owner ? seg(users.filter((u) => u.active).map((u) => [u.id, u.name.split(' ')[0]]), who, 'pickBrief') : '';
    const teamLine = team ? `<div class="small" ><b>${L('Across', 'Entre')} ${team.people.length} ${L('people, briefs save', 'personas, los informes ahorran')} ${i18n.hm(team.minutesToday)} ${L('a day', 'al día')}, ${dec(team.hoursMonth, 0)} h ${L('a month, worth', 'al mes, por valor de')} ${eur(team.eurMonth)} ${L('a month. Ada runs them; these hours count towards Ada’s time saved.', 'al mes. Los prepara Ada; estas horas cuentan en el tiempo ahorrado por Ada.')}</b></div>` : '';
    return {
      html: `${briefHtml(b, { picker, team: teamLine })}
      <div class="kpis">
        <div class="kpi num"><div class="tiny muted">${L('Time given back, 30 days', 'Tiempo devuelto, 30 días')}</div><div class="v">${dec(imp.hours, 0)} h</div><div class="tiny muted">${L('About', 'Unas')} ${dec(imp.hours / 173, 1)} ${L('full-time people', 'personas a jornada completa')}</div></div>
        <div class="kpi dark num"><div class="tiny">${L('Value of time saved, 30 days', 'Valor del tiempo ahorrado, 30 días')}</div><div class="v">${eur(imp.total.eurSaved)}</div><div class="tiny">${L('at an average', 'a una media de')} ${eur(imp.total.avgHourly)}/h</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Revenue verified', 'Ingresos verificados')}</div><div class="v">${eur(imp.total.revVerified / 100)}</div><div class="tiny muted">${L('plus', 'más')} ${eur(imp.total.revEstimate / 100)} ${L('estimated', 'estimados')}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Actions by agents', 'Acciones de agentes')}</div><div class="v">${imp.total.actions.toLocaleString(i18n.lang === 'es' ? 'es-ES' : 'en-GB')}</div></div>
        <a class="kpi num" href="#/escalations"><div class="tiny muted">${t('escalations')}</div><div class="v">${openEsc.length}</div><div class="tiny muted">${openEsc.filter((e) => e.level === 'harm').length} ${L('could harm the business', 'pueden dañar el negocio')}</div></a>
        <a class="kpi num" href="#/approvals"><div class="tiny muted">${t('approvals')}</div><div class="v">${pend.length}</div><div class="tiny muted">${L('waiting for a decision', 'esperan una decisión')}</div></a>
      </div>${l1 ? layer1Html(l1) : ''}`,
      acts: { ...briefActs, pickBrief: (el) => { ctx.state.briefUser = el.dataset.v; ctx.rerender(); } }
    };
  },

  async escalations(ctx) {
    const LEVELS = LEVELS_();
    const rows = await api('/api/escalations');
    const open = rows.filter((r) => r.status === 'open');
    const groups = Object.keys(LEVELS).map((lv) => ({ lv, items: open.filter((r) => r.level === lv) })).filter((g) => g.items.length);
    return {
      html: `<div><div class="eyebrow">${t('escalations')}</div><h1>${open.length} ${L('things need a person', 'asuntos necesitan a una persona')}</h1></div>
      ${groups.length ? groups.map((g) => `<section class="card"><h2>${esc(LEVELS[g.lv][0])} <span class="pill ${LEVELS[g.lv][1]}">${g.items.length}</span></h2><div class="list">${g.items.map((e) => `<div class="item"><div class="body"><div class="t">${esc(e.title)}</div><div class="small muted">${esc(roleify(e.detail || ''))}</div><div class="tiny">${esc([agentLabel(e.agent_id), e.source, e.raised_by_name].filter(Boolean).join(' · '))} · ${i18n.date(e.created_at)}</div></div><div class="row"><button class="btn small" data-act="resolve" data-id="${e.id}">${t('resolve')}</button><button class="btn ghost small" data-act="delegate" data-id="${e.id}">${t('delegate')}</button></div></div>`).join('')}</div></section>`).join('') : `<div class="card">${empty()}</div>`}
      <details class="card"><summary>${L('Resolved and delegated', 'Resueltas y delegadas')} (${rows.length - open.length})</summary><div class="list">${rows.filter((r) => r.status !== 'open').map((e) => `<div class="small">${esc(e.title)} · <span class="pill">${esc(e.status)}</span></div>`).join('')}</div></details>`,
      acts: {
        resolve: async (el) => { await api(`/api/escalations/${el.dataset.id}/resolve`, { method: 'POST', body: {} }); toast(L('Resolved in this demo session.', 'Resuelta en esta sesión de demostración.')); ctx.rerender(); },
        delegate: async (el) => { await api(`/api/escalations/${el.dataset.id}/delegate`, { method: 'POST', body: { agent: 'Ada' } }); toast(L('Delegated to Ada.', 'Delegada en Ada.')); ctx.rerender(); }
      }
    };
  },

  async team(ctx) {
    const [d, users, acc] = await Promise.all([api('/api/team'), api('/api/users'), api('/api/access')]);
    const staffUsers = users.filter((u) => u.role === 'staff' && u.active);
    const TAB = { myDay: L('My day', 'Mi día'), ask: L('Ask an agent', 'Pregunta a un agente'), inbox: L('Inbox', 'Bandeja'), tasks: L('Tasks', 'Tareas'), myApprovals: L('My approvals', 'Mis aprobaciones'), office: L('Office 3D', 'Oficina 3D'), reports: L('Agent reports', 'Informes de agentes'), brain: L('Brain', 'Cerebro'), audit: L('Audit trail (own entries)', 'Auditoría (sus entradas)') };
    const PRESET = { full: L('Everything', 'Todo'), frontDesk: L('Front desk', 'Recepción'), sales: L('Sales', 'Ventas'), minimal: L('Minimal', 'Mínimo') };
    const accessHtml = `<section class="card" id="access"><div class="split"><h2>${L('Staff access', 'Acceso del equipo')}</h2><span class="tiny muted">${L('Choose which tabs each staff member sees. The server enforces it too, so a hidden tab can’t be opened by typing its address.', 'Elige qué pestañas ve cada persona del equipo. El servidor también lo aplica, así que una pestaña oculta no se puede abrir escribiendo su dirección.')}</span></div>
      <div class="scroll"><table class="access"><thead><tr><th>${L('Staff member', 'Persona')}</th>${acc.tabs.map((tb) => `<th class="c">${esc(TAB[tb] || tb)}</th>`).join('')}<th>${L('Quick set', 'Ajuste rápido')}</th></tr></thead><tbody>
      ${staffUsers.map((u) => `<tr><td><b>${esc(u.name)}</b><div class="tiny muted">${esc(u.job_title || '')}</div></td>${acc.tabs.map((tb) => { const on = u.tabs.includes(tb), fixed = acc.always.includes(tb); return `<td class="c"><input type="checkbox" data-change="tab" data-user="${u.id}" data-tab="${tb}" ${on ? 'checked' : ''} ${fixed ? 'disabled' : ''} aria-label="${esc(`${u.name}: ${TAB[tb]}`)}"></td>`; }).join('')}
        <td><select data-change="preset" data-user="${u.id}" aria-label="${L('Quick set for', 'Ajuste rápido para')} ${esc(u.name)}"><option value="">${L('Choose…', 'Elegir…')}</option>${Object.keys(acc.presets).map((k) => `<option value="${k}">${PRESET[k] || k}</option>`).join('')}</select></td></tr>`).join('') || `<tr><td>${L('No staff accounts yet.', 'Aún no hay cuentas de equipo.')}</td></tr>`}
      </tbody></table></div><div class="tiny muted">${L('My day and Ask an agent are always on: they are how work reaches a person. Staff never see sales, finance, forecasts, pricing, settings or other people’s work. Changes are logged in the audit trail and apply on their next click.', 'Mi día y Pregunta a un agente están siempre activas: son la vía por la que el trabajo llega a cada persona. El equipo nunca ve ventas, finanzas, previsiones, precios, ajustes ni el trabajo de otros. Los cambios quedan en la auditoría y se aplican en su siguiente clic.')}</div></section>`;
    const maxM = Math.max(1, ...d.agents.map((a) => a.minutes7));
    const loadPill = { high: ['harm', L('High', 'Alta')], busy: ['warn', L('Busy', 'Ocupado')], healthy: ['ok', L('Healthy', 'Sana')] };
    return {
      html: `<div><div class="eyebrow">${t('team')}</div><h1>${L('People and agents, side by side', 'Personas y agentes, lado a lado')}</h1></div>
      ${accessHtml}
      <section class="card"><h2>${L('People', 'Personas')}</h2><div class="scroll"><table class="num"><thead><tr><th>${L('Name', 'Nombre')}</th><th>${L('Role', 'Puesto')}</th><th class="r">${L('Done, 7 days', 'Hechas, 7 días')}</th><th class="r">${L('Open', 'Abiertas')}</th><th class="r">${L('Time agents saved them, 7 days', 'Tiempo que les ahorraron, 7 días')}</th><th class="r">${L('Average reply', 'Respuesta media')}</th><th>${L('Workload', 'Carga')}</th></tr></thead><tbody>
        ${d.people.map((p) => `<tr><td><b>${esc(p.name)}</b></td><td>${esc(p.job_title || p.role)}</td><td class="r">${p.done7}</td><td class="r">${p.open}</td><td class="r">${i18n.hm(p.saved7)}</td><td class="r">${p.reply_min == null ? '–' : i18n.hm(p.reply_min)}</td><td><span class="pill ${loadPill[p.load][0]}">${loadPill[p.load][1]}</span></td></tr>`).join('')}
      </tbody></table></div><div class="tiny muted">${L('Paz watches workload and productivity trends for people and agents. Monitoring is disclosed to staff and limited to work systems, as Spanish employment law requires.', 'Paz vigila la carga y la productividad de personas y agentes. El seguimiento se comunica al equipo y se limita a herramientas de trabajo, como exige la legislación laboral española.')}</div></section>
      ${d.areas.map((ar) => { const ag = d.agents.filter((a) => a.area === ar.id); if (!ag.length) return ''; return `<section class="card"><h3>${esc(i18n.lang === 'es' ? ar.es : ar.en)}</h3><div class="row">${ag.map((a) => `<div class="agentcard"><div class="avatar">${esc(a.name[0])}</div><div class="body grow"><div class="split"><b>${esc(a.name)} · ${esc(a.title)}</b><span class="pill ai">${t('aiBadge')}</span></div><div class="tiny muted">${L('Answers to', 'Responde ante')} ${esc(a.human_owner || '–')} · ${a.enabled ? L('On', 'Activo') : L('Off', 'Inactivo')}</div><div class="bar"><i data-w="${(a.minutes7 / maxM) * 100}"></i></div><div class="tiny num">${a.actions7} ${L('actions', 'acciones')} · ${i18n.hm(a.minutes7)} ${L('saved, 7 days', 'ahorrados, 7 días')}${a.accept_rate != null ? ` · ${Math.round(a.accept_rate)}% ${L('drafts accepted', 'borradores aceptados')}` : ''}</div></div></div>`).join('')}</div></section>`; }).join('')}`,
      changes: {
        tab: async (el) => { const u = staffUsers.find((x) => x.id === el.dataset.user); const tabs = el.checked ? [...u.tabs, el.dataset.tab] : u.tabs.filter((x) => x !== el.dataset.tab); const r = await api(`/api/users/${u.id}/tabs`, { method: 'PUT', body: { tabs } }); u.tabs = r.tabs; toast(L(`Saved: ${u.name} now sees ${r.tabs.length} tabs.`, `Guardado: ${u.name} ve ahora ${r.tabs.length} pestañas.`)); },
        preset: async (el) => { if (!el.value) return; await api(`/api/users/${el.dataset.user}/tabs`, { method: 'PUT', body: { preset: el.value } }); ctx.rerender(); }
      },
      acts: {}
    };
  },

  async approvals(ctx) {
    const rows = await api('/api/approvals');
    const pend = rows.filter((r) => r.status === 'pending');
    const owner = ctx.me.user.role === 'owner';
    const kindL = { module: L('Module suggested by an agent', 'Módulo sugerido por un agente'), upgrade: L('Upgrade', 'Mejora'), billing: L('Billing', 'Facturación'), refund: L('Refund', 'Reembolso'), discount: L('Discount', 'Descuento'), holiday: L('Holiday', 'Vacaciones'), flag: L('Needs your attention', 'Requiere tu atención'), connection: L('Connection', 'Conexión'), other: L('Request', 'Petición') };
    const ownerOnly = (k) => ['module', 'upgrade', 'billing', 'connection'].includes(k);
    return {
      html: `<div><div class="eyebrow">${t('approvals')}</div><h1>${pend.length} ${L('decisions waiting for you', 'decisiones te esperan')}</h1></div>
      <section class="card"><div class="list">${pend.length ? pend.map((a) => `<div class="item"><div class="body"><div class="tiny"><span class="pill">${esc(kindL[a.kind] || a.kind)}</span> ${esc(a.requested_by_name || agentLabel(a.agent_id) || '')}</div><div class="t">${esc(roleify(a.title))}</div><details class="request-review"><summary>${L('Review request', 'Revisar solicitud')}</summary><p class="small">${esc(roleify(a.detail || a.title))}</p></details>${a.kind === 'module' ? `<div class="tiny">${L('Once approved, the brain writes a build plan tailored to this business and Ada opens the build task. It is billed only once live.', 'Una vez aprobado, el cerebro escribe un plan a medida de este negocio y Ada abre la tarea. Solo se factura cuando está en marcha.')}</div>` : ''}</div>${ownerOnly(a.kind) && !owner ? `<span class="tiny muted">${L('Owner decides', 'Decide la dirección')}</span>` : `<div class="row"><button class="btn small" data-act="decide" data-v="approved" data-id="${a.id}">${t('approve')}</button><button class="btn line small" data-act="decide" data-v="declined" data-id="${a.id}">${t('decline')}</button></div>`}</div>`).join('') : empty()}</div></section>
      <section class="card"><h3>${L('Decided', 'Decididas')}</h3><div class="scroll"><table><tbody>${rows.filter((r) => r.status !== 'pending').slice(0, 30).map((a) => `<tr><td>${esc(a.title)}</td><td><span class="pill ${a.status === 'approved' ? 'ok' : 'warn'}">${esc(a.status)}</span></td><td class="small muted">${esc(a.decided_by_name || '')} · ${a.decided_at ? i18n.date(a.decided_at) : ''}</td></tr>`).join('') || `<tr><td>${empty()}</td></tr>`}</tbody></table></div></section>`,
      acts: {
        decide: async (el) => { const r = await api(`/api/approvals/${el.dataset.id}/decide`, { method: 'POST', body: { decision: el.dataset.v } }); toast(r.followUp?.plan ? L(`Approved. Build plan saved to the brain: ${r.followUp.plan}`, `Aprobado. Plan guardado en el cerebro: ${r.followUp.plan}`) : el.dataset.v === 'approved' ? L('Approved in this demo session.', 'Aprobado en esta sesión de demostración.') : L('Declined in this demo session.', 'Rechazado en esta sesión de demostración.')); ctx.rerender(); }
      }
    };
  },

  async impact(ctx) {
    const days = ctx.state.impactDays || 30;
    const d = await api(`/api/impact?days=${days}`);
    const maxM = Math.max(1, ...d.agents.map((a) => a.minutes));
    return {
      html: `<div class="split"><div><div class="eyebrow">${t('impact')}</div><h1>${L('What your agents gave back', 'Lo que te han devuelto tus agentes')}</h1></div>${seg([[7, L('7 days', '7 días')], [30, L('30 days', '30 días')], [90, L('90 days', '90 días')]], days, 'days')}</div>
      <div class="kpis">
        <div class="kpi num"><div class="tiny muted">${L('Hours saved', 'Horas ahorradas')}</div><div class="v">${dec(d.hours, 0)} h</div><div class="tiny muted">${dec(d.hours / 173, 1)} ${L('full-time months', 'meses a jornada completa')}</div></div>
        <div class="kpi dark num"><div class="tiny">${L('Value of time saved', 'Valor del tiempo ahorrado')}</div><div class="v">${eur(d.total.eurSaved)}</div><div class="tiny">${L('at an average', 'a una media de')} ${eur(d.total.avgHourly)}/h</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Revenue verified', 'Ingresos verificados')}</div><div class="v">${eur(d.total.revVerified / 100)}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Revenue estimated', 'Ingresos estimados')}</div><div class="v">${eur(d.total.revEstimate / 100)}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Total value', 'Valor total')}</div><div class="v">${eur(d.total.eurSaved + (d.total.revVerified + d.total.revEstimate) / 100)}</div><div class="tiny muted">${L('time saved plus revenue', 'tiempo ahorrado más ingresos')}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Actions', 'Acciones')}</div><div class="v">${d.total.actions.toLocaleString('en-GB')}</div></div>
      </div>
      <section class="card"><h2>${L('Savings ledger: every figure traced to an action', 'Registro de ahorros: cada cifra ligada a una acción')}</h2><div class="scroll"><table class="num"><thead><tr><th>${L('Agent', 'Agente')}</th><th></th><th class="r">${L('Actions', 'Acciones')}</th><th class="r">${L('Hours', 'Horas')}</th><th class="r">${L('Hours a working day', 'Horas por día laborable')}</th><th class="r">${L('Hourly rate', 'Coste por hora')}</th><th class="r">${L('Value of time saved', 'Valor del tiempo')}</th><th class="r">${L('Revenue', 'Ingresos')}</th><th>${L('Basis', 'Base')}</th></tr></thead><tbody>
        ${d.agents.map((a) => `<tr><td><b>${esc(agentLabel(a.agent || a.name))}</b></td><td class="w22"><div class="bar"><i data-w="${(a.minutes / maxM) * 100}"></i></div></td><td class="r">${a.actions}</td><td class="r">${dec(a.minutes / 60, 0)}</td><td class="r">${dec(d.measuredHoursDay[a.agent], 1)}</td><td class="r">${eur(a.hourly)}</td><td class="r"><b>${eur(a.eurSaved)}</b></td><td class="r">${eur((a.revVerified + a.revEstimate) / 100)}</td><td class="tiny">${a.kinds.map((k) => `${esc(k.action.replace(/_/g, ' '))}${k.verified ? ' ✓' : ''}`).join(', ')}</td></tr>`).join('') || `<tr><td>${empty()}</td></tr>`}
      </tbody></table></div><div class="tiny muted">${L('Hourly rate = the monthly employment cost of the role the agent covers (salary plus social security, €2,000 to €3,000) ÷ 173 hours. ', 'Coste por hora = coste laboral mensual del puesto que cubre el agente (salario más Seguridad Social, de 2.000 € a 3.000 €) ÷ 173 horas. ')}${L('✓ = verified against a payment, booking, invoice or a person’s approval. Other figures are standard minutes per action × actions. Pricing can run on these measured hours instead of the model.', '✓ = verificado con un pago, una reserva, una factura o la aprobación de una persona. El resto son minutos estándar por acción × acciones. El precio puede calcularse con estas horas medidas en lugar del modelo.')}</div></section>`,
      acts: { days: (el) => { ctx.state.impactDays = Number(el.dataset.v); ctx.rerender(); } }
    };
  },

  async modules(ctx) {
    const owner = ctx.me.user.role === 'owner';
    const st = ctx.state;
    const [m, p, l1, ad] = await Promise.all([api(`/api/modules?lang=${i18n.lang}`), owner ? api(`/api/pricing?basis=${st.basis || 'model'}${st.size ? '&size=' + st.size : ''}`) : Promise.resolve(null), api(`/api/layer1${st.l1 ? '?' + new URLSearchParams(st.l1) : ''}`).catch(() => null), api(`/api/addons?lang=${i18n.lang}`).catch(() => null)]);
    const STATUS_AD = { available: ['ok', L('Available', 'Disponible')], pilot: ['warn', L('Pilot: scope agreed with you first', 'Piloto: alcance acordado contigo antes')] };
    const reqTxt = (r) => r ? `<span class="pill ${r.status === 'live' ? 'ok' : 'warn'}">${{ requested: L('In your plan', 'En tu plan'), emailed: L('In your plan · sent to Adelante', 'En tu plan · enviado a Adelante'), in_progress: L('Being set up', 'En preparación'), live: L('Live', 'Activo') }[r.status] || r.status}</span> <span class="tiny muted">${L('aim: set up by', 'objetivo: listo el')} ${i18n.date(r.due_at)}</span>` : '';
    const addonsHtml = !ad ? '' : `<section class="card" id="addons"><div class="split"><h2>${L('Additional modules', 'Módulos adicionales')}</h2><span class="tiny muted">${L('Each add-on: €500 set-up plus a monthly fee. Add one to your plan and Adelante aims to set it up within 24 hours.', 'Cada complemento: 500 € de puesta en marcha más una cuota mensual. Añádelo a tu plan y Adelante intenta tenerlo listo en 24 horas.')}</span></div>
      <div class="addons">${ad.items.map((x) => `<article class="addon"><div class="split"><b>${esc(x.name)}</b><span class="pill ${STATUS_AD[x.status][0]}">${STATUS_AD[x.status][1]}</span></div>
        <div class="small">${esc(x.job)}</div>
        <div class="small num">${L('Saves about', 'Ahorra unas')} <b>${i18n.dec(x.hoursWeek, 1)} h ${L('a week', 'a la semana')}</b> <span class="tiny muted">(${L('estimate', 'estimación')})</span></div>
        <div class="small num">${L('Your cost', 'Tu coste')}: <b>${eur(x.setup)}</b> ${L('set-up', 'puesta en marcha')} + <b>${eur(x.monthly)}</b>${L(' a month', ' al mes')}</div>
        ${x.thirdParty.length ? `<div class="tp">${L('Third-party costs, paid by you to the provider', 'Costes de terceros, que pagas al proveedor')}: ${x.thirdParty.map(esc).join('; ')}</div>` : `<div class="tiny muted">${L('No third-party costs expected.', 'Sin costes de terceros previstos.')}</div>`}
        <div class="row">${x.request ? reqTxt(x.request) : owner ? `<button class="btn small" data-act="addon" data-id="${x.id}">${L('Add to plan', 'Añadir al plan')}</button>` : `<span class="tiny muted">${L('The owner can request this.', 'La dirección puede solicitarlo.')}</span>`}</div></article>`).join('')}</div>
      <div class="tiny muted">${L('Time saved is an estimate until it’s measured in your install. Prices ex VAT. Billing for an add-on starts when it goes live.', 'El tiempo ahorrado es una estimación hasta que se mida en tu instalación. Precios sin IVA. La factura de un complemento empieza cuando se activa.')}${ad.emailReady ? '' : ' ' + L('Note: outgoing email isn’t set up in this install yet, so requests are queued and Bruno will flag it.', 'Nota: el correo saliente aún no está configurado en esta instalación, así que las solicitudes quedan en cola y Bruno lo avisará.')}</div></section>`;
    const tokensNote = `<div class="notice small">${L('Third-party costs are the customer’s own, billed by each provider according to use. Every agent uses AI (tokens) once an AI key is set; that usage is billed by the AI provider. Agent-specific third-party costs are shown on each agent below.', 'Los costes de terceros son del cliente y los factura cada proveedor según el uso. Todos los agentes usan IA (tokens) cuando hay una clave de IA; ese uso lo factura el proveedor de IA. Los costes de terceros de cada agente se muestran abajo.')}</div>`;
    const area = (id) => m.areas.find((a) => a.id === id);
    const areaName = (id) => (i18n.lang === 'es' ? area(id).es : area(id).en);
    const lineById = p ? Object.fromEntries(p.current.lines.map((l) => [l.id, l])) : {};
    const sz = p ? p.size : 'm';
    const sizeName = (s) => (p ? (i18n.lang === 'es' ? p.sizes[s].es : p.sizes[s].en) : s);
    const q = p && p.current;
    const why = (x) => (x.setupBasis === 'percent' ? `${p.terms.setupPct}% ${L('of the yearly saving (higher than the minimum)', 'del ahorro anual (más que el mínimo)')}` : L('installation minimum for this size', 'mínimo de instalación para este tamaño'));
    const pricing = !p ? '' : `<section class="card strong"><div class="split"><h2>${L('Agent pricing: a share of the staff time they save', 'Precio de los agentes: una parte del tiempo de personal que ahorran')}</h2><div class="row">${seg(['s', 'm', 'l'].map((s) => [s, sizeName(s)]), sz, 'size')}${seg([['model', L('Modelled hours', 'Horas modeladas')], ['measured', L('Measured hours', 'Horas medidas')]], p.basis, 'basis')}</div></div>
      <div class="row">${p.plans.map((x) => `<article class="card grow ${x.size === sz ? 'strong' : ''}"><div class="split"><h3>${esc(sizeName(x.size))}</h3><span class="tiny muted">${esc(i18n.lang === 'es' ? p.sizes[x.size].staffEs : p.sizes[x.size].staffEn)}</span></div>
        <div class="tiny"><b>${x.groups.length} ${L('module groups', 'grupos de módulos')}</b>: ${x.groups.map((g) => esc(areaName(g))).join(', ')}</div><div class="tiny muted">${p.planAgents[x.size].length} ${L('agents', 'agentes')}: ${p.planAgents[x.size].map((id) => id[0].toUpperCase() + id.slice(1)).join(', ')}</div>
        <div class="tiny muted num">${dec(x.hoursDay, 1)} ${L('h a day', 'h al día')} · ${dec(x.fte, 1)} ${L('FTE replaced', 'ETC liberados')}</div>
        <table class="num small"><tbody>
          <tr><td>${L('Employment cost saved a month', 'Coste laboral ahorrado al mes')}</td><td class="r"><b>${eur(x.savedMonth)}</b></td></tr>
          <tr><td>${L('Agent fees a month', 'Cuotas de agentes al mes')}</td><td class="r"><b>${eur(x.fee)}</b>${x.minimumApplies ? L(' (minimum)', ' (mínimo)') : ''}</td></tr>
          <tr><td>${L('Oversight and maintenance a month', 'Supervisión y mantenimiento al mes')}</td><td class="r">${eur(x.care)}</td></tr>
          <tr><td>${L('Installation (layer 1, build and setup)', 'Instalación (capa 1, desarrollo y puesta en marcha)')}</td><td class="r">${eur(x.setup)}</td></tr>
          <tr><td class="tiny muted">${L('60% at signature + 40% after layer 1 and testing', '60 % a la firma + 40 % tras la capa 1 y las pruebas')}</td><td class="r tiny muted">${eur(x.payAtSignature)} + ${eur(x.payAfterLayer1)}</td></tr>
          <tr><td>${L('Adelante Start (setup help)', 'Adelante Start (puesta en marcha)')}</td><td class="r"><b>${L('Free', 'Gratis')}</b> <span class="tiny muted">${L('worth', 'valor')} ${eur(p.startValue)}</span></td></tr>
          <tr><td>${L('Year one total', 'Total primer año')}</td><td class="r"><b>${eur(x.yearOne)}</b></td></tr>
          <tr><td>${L('Client keeps in year one', 'Se queda el cliente el primer año')}</td><td class="r"><b>${eur(x.clientKeepsYearOne)}</b></td></tr>
          <tr><td>${L('Return in year one', 'Retorno el primer año')}</td><td class="r"><b>${dec(x.returnYearOne, 1)}×</b></td></tr></tbody></table>
        <div class="tiny muted">${x.discountPct ? L('Multi-group discount ', 'Descuento por varios grupos ') + x.discountPct + '%' : L('No multi-group discount', 'Sin descuento por grupos')} · ${why(x)}</div>
        <button class="btn ghost small" data-act="usePlan" data-v="${x.size}">${L('Use this plan', 'Usar este plan')}</button></article>`).join('')}</div>
      <div class="row">
        <label class="field">${L('Fee (% of yearly saving)', 'Cuota (% del ahorro anual)')}<input type="number" min="0" max="100" value="${p.terms.feePct}" data-change="term" data-k="feePct"></label>
        <label class="field">${L('Setup (% of yearly saving)', 'Puesta en marcha (% del ahorro anual)')}<input type="number" min="0" max="100" value="${p.terms.setupPct}" data-change="term" data-k="setupPct"></label>
        <label class="field">${L('Minimum agent fees a month, ', 'Cuota mínima al mes, ')}${esc(sizeName(sz).toLowerCase())} (€)<input type="number" min="0" step="50" value="${p.terms.minFee[sz]}" data-change="minFee" data-k="${sz}"></label>
        <label class="field">${L('Installation minimum, ', 'Instalación mínima, ')}${esc(sizeName(sz).toLowerCase())} (€)<input type="number" min="0" step="5" value="${(p.terms.installMin || {})[sz] ?? ''}" data-change="installMin" data-k="${sz}"></label>
      </div>
      <div class="scroll"><table class="num"><thead><tr><th>${L('Agent', 'Agente')}</th><th>${L('Role it covers', 'Puesto que cubre')}</th><th class="r">${L('Saved: day · week · month', 'Ahorro: día · semana · mes')}</th><th class="r">FTE</th><th class="r">${L('Cost saved a month', 'Coste ahorrado al mes')}</th><th class="r">${L('Fee a month', 'Cuota al mes')}</th><th class="r">${L('Client keeps', 'Se queda el cliente')}</th></tr></thead><tbody>
        ${q.groupLines.map((g) => `<tr class="grouprow"><td colspan="4"><b>${esc(areaName(g.group))}</b> <span class="tiny muted">${L('module group', 'grupo de módulos')}</span></td><td class="r">${eur(g.saved)}</td><td class="r"><b>${eur(g.fee)}</b></td><td class="r">${eur(g.keeps)}</td></tr>` + q.lines.filter((l) => g.agents.includes(l.id)).map((l) => `<tr><td>· ${esc(l.name)}</td><td>${esc(l.role)} · ${eur(l.roleCost)}${L('/mo', '/mes')}</td><td class="r">${dec(l.hoursDay, 1)} h · ${dec(l.hoursWeek, 0)} h · ${dec(l.hoursMonth, 0)} h</td><td class="r">${dec(l.fte, 2)}</td><td class="r">${eur(l.saved)}</td><td class="r tiny muted">${eur(l.fee)}</td><td class="r tiny muted">${eur(l.keeps)}</td></tr>`).join('')).join('')}
        <tr class="total"><td>${L('Total', 'Total')}</td><td>${q.lines.length} ${L('agents', 'agentes')} · ${esc(sizeName(sz))}${q.discountPct ? ' · −' + q.discountPct + '%' : ''}</td><td class="r">${dec(q.hoursDay, 1)} h · ${dec(q.hoursDay * 5, 0)} h · ${dec(q.hoursMonth, 0)} h</td><td class="r">${dec(q.fte, 2)}</td><td class="r">${eur(q.savedMonth)}</td><td class="r">${eur(q.feeRaw)}</td><td class="r">${eur(q.savedMonth - q.feeRaw)}</td></tr>
      </tbody></table></div>
      <table class="num"><tbody>
        <tr><td>${L('Agent fees a month', 'Cuotas de agentes al mes')}${q.minimumApplies ? L(' (minimum applies)', ' (se aplica el mínimo)') : ''}</td><td class="r">${eur(q.fee)}</td></tr>
        <tr><td>${L('Oversight and maintenance: 2 h a month minimum (Essential care plan, from month 2)', 'Supervisión y mantenimiento: mínimo 2 h al mes (plan Essential, desde el mes 2)')}</td><td class="r">${eur(q.care)}</td></tr>
        <tr class="total"><td>${L('Monthly total', 'Total al mes')}</td><td class="r">${eur(q.monthly)}</td></tr>
        <tr class="total"><td>${L('Installation: layer 1 build, configuration and setup', 'Instalación: capa 1, desarrollo, configuración y puesta en marcha')} (${why(q)})</td><td class="r">${eur(q.setup)}</td></tr>
        <tr><td>· ${L('60% on the day of signature', '60 % el día de la firma')}</td><td class="r">${eur(q.payAtSignature)}</td></tr>
        <tr><td>· ${L('40% when layer 1 (foundation) and testing are complete', '40 % al completar la capa 1 (base) y las pruebas')}</td><td class="r">${eur(q.payAfterLayer1)}</td></tr>
      </tbody></table>
      <div><b>${L('Year one for this business: ', 'Primer año para este negocio: ')}${eur(q.yearOne)}${L(', against ', ', frente a ')}${eur(q.savedMonth * 12)}${L(' of employment cost saved. The client keeps ', ' de coste laboral ahorrado. El cliente se queda ')}${eur(q.clientKeepsYearOne)} (${dec(q.returnYearOne, 1)}×).</b></div>
      <div class="tiny muted">${L('Hours saved a day × 22 working days ÷ 173 h = FTE replaced. FTE × the role’s monthly employment cost (€2,000 to €3,000) = cost saved. Fee = a share of the yearly saving, spread monthly, never below the size minimum. Installation = the size minimum (Small €4,985, Medium €7,285, Large €10,685) or 5% of the yearly saving, whichever is higher, paid 60% at signature and 40% after layer 1 and testing. AI usage (tokens) and third-party subscriptions are not included: they are the customer’s own costs, according to use. Agents are billed per module group (the job area they work in): switching on a group switches on all its agents. Multi-group discount: 2 groups 5%, 3 or 4 groups 10%, 5 or more 15%. Prices ex VAT. Bill on verified hours only; agree role costs with each client.', 'Horas ahorradas al día × 22 días laborables ÷ 173 h = ETC liberados. ETC × coste laboral mensual del puesto (de 2.000 € a 3.000 €) = coste ahorrado. Cuota = una parte del ahorro anual, repartida por meses, nunca por debajo del mínimo según el tamaño. Instalación = el mínimo por tamaño (pequeña 4.985 €, mediana 7.285 €, grande 10.685 €) o el 5 % del ahorro anual, lo que sea mayor, con un 60 % a la firma y un 40 % tras la capa 1 y las pruebas. El uso de IA (tokens) y las suscripciones de terceros no están incluidos: son costes del cliente, según el uso. Los agentes se facturan por grupo de módulos (el área de trabajo): al activar un grupo se activan todos sus agentes. Descuento por varios grupos: 2 grupos 5 %, 3 o 4 grupos 10 %, 5 o más 15 %. Precios sin IVA. Facturar solo horas verificadas; acordar los costes por puesto con cada cliente.')}</div></section>`;
    const agentCard = (a) => { const l = lineById[a.id]; return `<div class="agentcard"><div class="avatar">${esc(a.name[0])}</div><div class="grow"><div class="split"><b>${esc(a.name)} · ${esc(i18n.lang === 'es' ? a.titleEs : a.title)}</b>${a.core ? `<span class="pill">${L('Core', 'Base')}</span>` : ''}</div><div class="tiny muted">${a.skills.map(esc).join(' · ')}</div>${l ? `<div class="tiny num">${L('Saves', 'Ahorra')} ${dec(l.hoursDay, 1)} ${L('h a day', 'h al día')} = ${dec(l.fte, 2)} ${L('FTE', 'ETC')} ${esc((i18n.lang === 'es' ? a.roleEs : a.role).toLowerCase())} · ${L('fee', 'cuota')} ${eur(l.fee)}${L(' a month', ' al mes')}</div>` : ''}${a.thirdParty && a.thirdParty.length ? `<div class="tp">${L('Third-party cost', 'Coste de terceros')}: ${a.thirdParty.map(esc).join('; ')}</div>` : ''}<span class="tiny">${a.enabled ? L('On', 'Activo') : L('Off', 'Inactivo')}</span></div></div>`; };
    const groupHead = (ar) => {
      const g = q ? q.groupLines.find((x) => x.group === ar.id) : null;
      const ags = m.agents.filter((a) => a.area === ar.id), on = ags.some((a) => a.enabled), core = ags.every((a) => a.core);
      return `<div class="split"><h3>${esc(i18n.lang === 'es' ? ar.es : ar.en)} <span class="tiny muted">· ${L('module group', 'grupo de módulos')}, ${ags.length} ${ags.length === 1 ? L('agent', 'agente') : L('agents', 'agentes')}</span></h3><div class="row">${g ? `<span class="small num">${L('Saves', 'Ahorra')} ${dec(g.fte, 2)} ${L('FTE', 'ETC')} · <b>${eur(g.fee)}${L(' a month', ' al mes')}</b></span>` : ''}${core ? `<span class="pill">${L('Always on', 'Siempre activo')}</span>` : owner ? `<button class="btn ${on ? '' : 'ghost'} small" data-act="group" data-area="${ar.id}" data-on="${on ? 1 : 0}">${on ? L('In your plan · remove', 'En tu plan · quitar') : L('Add to plan', 'Añadir al plan')}</button>` : `<span class="tiny">${on ? L('On', 'Activo') : L('Off', 'Inactivo')}</span>`}</div></div>`;
    };
    return {
      html: `<div><div class="eyebrow">${t('modules')}</div><h1>${L('Each agent is a module, grouped by the job it does', 'Cada agente es un módulo, agrupado por el trabajo que hace')}</h1></div>${l1 ? layer1Html(l1, { full: true, owner }) : ''}${pricing}${tokensNote}
      <section class="card strong"><div class="row"><div class="freeTag">${L('FREE', 'GRATIS')}</div><div class="grow"><h3>Adelante Start</h3><div class="small">${L(`Self-onboarding with Claude or ChatGPT: a guided checklist from Meta Business Suite and WhatsApp to your prices, rules and tone, which builds your business brain and memory. About ${p ? p.startHours : 33} hours of work, normally worth about ${eur(p ? p.startValue : 1496)}.`, `Puesta en marcha con Claude o ChatGPT: una lista guiada desde Meta Business Suite y WhatsApp hasta tus precios, normas y tono, que construye el cerebro y la memoria de tu negocio. Unas ${p ? p.startHours : 33} horas de trabajo, normalmente valoradas en unos ${eur(p ? p.startValue : 1496)}.`)} <b>${L('Free with every install.', 'Gratis con cada instalación.')}</b></div><a class="btn ghost small" href="#/start">${L('Open Adelante Start', 'Abrir Adelante Start')}</a></div></div></section>
      <section class="card"><h3>${L('Layer 1 foundation: included in every install', 'Capa 1, la base: incluida en cada instalación')}</h3><div class="row">${m.agents.filter((a) => a.area === 'platform').map(agentCard).join('')}${m.platform.map((x) => `<div class="agentcard"><div class="grow"><b>${esc(x.name)}</b><div class="tiny muted">${L('Included in every install', 'Incluido en cada instalación')}</div></div></div>`).join('')}</div><div class="tiny muted">${L('Bruno, the tech-support agent, is part of the oversight and maintenance care plan, not billed separately.', 'Bruno, el agente de soporte técnico, forma parte del plan de supervisión y mantenimiento; no se factura aparte.')}</div></section>
      ${m.areas.filter((a) => a.id !== 'platform').map((ar) => `<section class="card ${st.focus === ar.id ? 'focus' : ''}" id="group-${ar.id}">${groupHead(ar)}<div class="row">${m.agents.filter((a) => a.area === ar.id).map(agentCard).join('')}</div></section>`).join('')}
      ${addonsHtml}
      <section class="card"><h3>${L('Extras', 'Extras')}</h3><div class="row">${m.extras.map((x) => `<div class="agentcard"><div class="grow"><b>${esc(x.name)}</b> ${owner ? `<button class="btn ${x.enabled ? '' : 'ghost'} small" data-act="toggle" data-id="${x.id}" data-on="${x.enabled ? 1 : 0}">${x.enabled ? L('On', 'Activo') : L('Switch on', 'Activar')}</button>` : ''}</div></div>`).join('')}</div></section>`,
      acts: {
        size: (el) => { st.size = el.dataset.v; ctx.rerender(); },
        basis: (el) => { st.basis = el.dataset.v; ctx.rerender(); },
        addon: async (el) => { const r = await api(`/api/addons/${el.dataset.id}/request`, { method: 'POST', body: {} }); toast(r.duplicate ? L('Already requested.', 'Ya está solicitado.') : L('Added to your plan and sent to Adelante, who aim to set it up within 24 hours.', 'Añadido a tu plan y enviado a Adelante, que intentará tenerlo listo en 24 horas.'), 6000); ctx.rerender(); },
        group: async (el) => { await api(`/api/modules/group/${el.dataset.area}/toggle`, { method: 'POST', body: { enabled: el.dataset.on !== '1' } }); toast(el.dataset.on === '1' ? L('Removed from your plan. Billing changes from the next invoice.', 'Quitado de tu plan. La factura cambia desde la siguiente.') : L('Added to your plan. Billing changes from the next invoice.', 'Añadido a tu plan. La factura cambia desde la siguiente.')); ctx.rerender(); },
        toggle: async (el) => { await api(`/api/modules/${el.dataset.id}/toggle`, { method: 'POST', body: { enabled: el.dataset.on !== '1' } }); toast(L('Changed and logged. Billing changes from the next invoice.', 'Cambiado y registrado. La factura cambia desde la siguiente.')); ctx.rerender(); },
        usePlan: async (el) => {
          const s = el.dataset.v, want = new Set(p.planAgents[s]); // all agents of the plan's groups
          await api('/api/business', { method: 'PUT', body: { size: s } });
          for (const a of m.agents.filter((x) => !x.core)) if (a.enabled !== want.has(a.id)) await api(`/api/modules/${a.id}/toggle`, { method: 'POST', body: { enabled: want.has(a.id) } });
          st.size = s; toast(L('Plan applied and logged.', 'Plan aplicado y registrado.')); ctx.rerender();
        }
      },
      changes: {
        term: async (el) => { await api('/api/pricing/terms', { method: 'PUT', body: { [el.dataset.k]: Number(el.value) } }); ctx.rerender(); },
        minFee: async (el) => { await api('/api/pricing/terms', { method: 'PUT', body: { minFee: { ...p.terms.minFee, [el.dataset.k]: Number(el.value) } } }); ctx.rerender(); },
        installMin: async (el) => { await api('/api/pricing/terms', { method: 'PUT', body: { installMin: { ...p.terms.installMin, [el.dataset.k]: Number(el.value) } } }); ctx.rerender(); },
        l1: (el) => { st.l1 = { ...(st.l1 || {}), [el.dataset.k]: el.value }; ctx.rerender(); }
      }
    };
  },

  async audit(ctx) {
    const st = ctx.state, owner = ctx.me.user.role === 'owner';
    const qs = new URLSearchParams({ limit: '150', ...(st.auType ? { type: st.auType } : {}), ...(st.auQ ? { q: st.auQ } : {}) });
    const d = await api(`/api/audit?${qs}`);
    const TY = { act: L('Agent action', 'Acción'), data: L('Data access', 'Acceso a datos'), ai: L('AI query', 'Consulta IA'), appr: L('Approval', 'Aprobación'), esc: L('Escalation', 'Alerta'), conn: L('Connection', 'Conexión'), bill: L('Billing', 'Facturación'), auth: L('Sign-in', 'Acceso') };
    return {
      html: `<div><div class="eyebrow">${t('audit')}</div><h1>${L('Everything that happened, and who did it', 'Todo lo que ha pasado y quién lo hizo')}</h1></div>
      <section class="card"><div class="split"><div class="small">${owner ? (d.status ? `${d.status.intact ? '✓ ' + L('Chain verified', 'Cadena verificada') : '⚠ ' + L('Chain broken at entry ', 'Cadena rota en la entrada ') + d.status.brokenAt} · ${i18n.date(d.status.checkedAt)}` : L('Not verified yet', 'Aún sin verificar')) : L('You see your own entries only.', 'Solo ves tus propias entradas.')}</div>
        <div class="row">${owner ? `<button class="btn ghost small" data-act="verify">${t('verify')}</button><a class="btn line small" href="#/audit">${t('export')}</a>` : ''}</div></div>
        <div class="row">${seg([['', L('All', 'Todo')], ...Object.entries(TY)], st.auType || '', 'type')}<input class="input grow" placeholder="${t('search')}" value="${esc(st.auQ || '')}" data-change="q"></div>
        <div class="scroll"><table class="num small"><thead><tr><th>#</th><th>${L('When', 'Cuándo')}</th><th>${L('Who', 'Quién')}</th><th>${L('Type', 'Tipo')}</th><th>${L('What', 'Qué')}</th><th>${L('System', 'Sistema')}</th><th>${L('Outcome', 'Resultado')}</th><th>Hash</th></tr></thead><tbody>
        ${d.rows.map((r) => `<tr><td>${r.seq}</td><td>${i18n.date(r.at)}</td><td>${esc(r.actor_type === 'agent' ? agentLabel(r.actor_id) : r.actor_id)}${r.actor_type === 'agent' ? ' <span class="pill ai">AI</span>' : ''}</td><td><span class="pill">${esc(TY[r.event_type] || r.event_type)}</span></td><td>${esc(r.action)}</td><td>${esc(r.system || '')}</td><td>${esc(r.outcome || '')}</td><td class="tiny muted">${esc(r.hash.slice(0, 10))}…</td></tr>`).join('') || `<tr><td colspan="8">${empty()}</td></tr>`}
        </tbody></table></div><div class="tiny muted">${L('Append-only: each entry carries the hash of the one before, so any edit or deletion breaks the chain. Kept for 12 months in the EU.', 'Solo se añade: cada entrada lleva el hash de la anterior, así que cualquier cambio o borrado rompe la cadena. Se conserva 12 meses en la UE.')}</div></section>`,
      acts: {
        type: (el) => { st.auType = el.dataset.v; ctx.rerender(); },
        verify: async () => { const r = await api('/api/audit/verify'); toast(r.intact ? L('Chain intact.', 'Cadena intacta.') : L('Chain broken at ', 'Cadena rota en ') + r.brokenAt); }
      },
      changes: { q: (el) => { st.auQ = el.value; ctx.rerender(); } }
    };
  },

  async brain(ctx) {
    const st = ctx.state, staff = ctx.me.user.role === 'staff';
    const [stats, hits, note] = await Promise.all([api('/api/brain/stats'), st.bq ? api(`/api/brain/search?q=${encodeURIComponent(st.bq)}`) : Promise.resolve([]), st.bnote ? api(`/api/brain/note?path=${encodeURIComponent(st.bnote)}`).catch(() => null) : Promise.resolve(null)]);
    const md = (s) => esc(s).replace(/\[\[([^\]]+)\]\]/g, '<b>$1</b>').replace(/^## (.+)$/gm, '<h3>$1</h3>').replace(/^# (.+)$/gm, '<h2>$1</h2>').replace(/\n/g, '<br>');
    return {
      html: `<div><div class="eyebrow">${t('brain')}</div><h1>${L('One memory of the business, every fact sourced', 'Una memoria del negocio, cada dato con su fuente')}</h1><a class="btn line small" href="#/brainmap">${L('See it as a 3D library', 'Verlo como biblioteca en 3D')}</a></div>
      <div class="kpis"><div class="kpi num"><div class="tiny muted">${L('Notes you can see', 'Notas que puedes ver')}</div><div class="v">${stats.notes}</div></div><div class="kpi num"><div class="tiny muted">${L('Private to you', 'Solo tuyas')}</div><div class="v">${stats.private_notes}</div></div><div class="kpi num"><div class="tiny muted">${L('Links', 'Enlaces')}</div><div class="v">${stats.links}</div></div></div>
      <section class="card"><form class="cmd" data-submit="search"><input name="q" placeholder="${L('Search the brain, for example: Costa Events', 'Busca en el cerebro, por ejemplo: Costa Events')}" value="${esc(st.bq || '')}"><button class="btn">${t('search')}</button></form>
        <div class="list">${hits.map((h) => `<button class="item" data-act="open" data-v="${esc(h.path)}"><div class="body"><div class="t">${esc(h.title)} ${h.visibility === 'private' ? `<span class="pill">${L('Private', 'Privada')}</span>` : ''}</div><div class="small muted">${esc(h.snippet).replace(/«/g, '<b>').replace(/»/g, '</b>')}</div><div class="tiny">${esc(h.source || '')} · ${esc(h.path)}</div></div></button>`).join('') || (st.bq ? empty() : '')}</div></section>
      ${note ? `<section class="card"><div class="split"><span class="tiny muted">${esc(note.path)} · ${esc(note.source || '')}</span><button class="btn line small" data-act="close">${L('Close', 'Cerrar')}</button></div><div>${md(note.body)}</div></section>` : ''}
      <section class="card"><h3>${staff ? L('Add to your second brain (private to you)', 'Añade a tu segundo cerebro (solo para ti)') : L('Add a note', 'Añadir una nota')}</h3>
        <form data-submit="note" class="list"><label class="field">${L('Title', 'Título')}<input name="title" required></label><label class="field">${L('Note', 'Nota')}<textarea name="body" placeholder="${L('Use [[Name]] to link people, clients or topics.', 'Usa [[Nombre]] para enlazar personas, clientes o temas.')}"></textarea></label>
        ${staff ? '' : `<label class="small"><input type="checkbox" name="private"> ${L('Private to me', 'Solo para mí')}</label>`}<div><button class="btn">${t('save')}</button></div></form></section>`,
      acts: { open: (el) => { st.bnote = el.dataset.v; ctx.rerender(); }, close: () => { st.bnote = null; ctx.rerender(); } },
      submits: {
        search: (f) => { st.bq = f.q.value; st.bnote = null; ctx.rerender(); },
        note: async (f) => { const r = await api('/api/brain/note', { method: 'POST', body: { title: f.title.value, body: f.body.value, visibility: f.private?.checked ? 'private' : 'company' } }); toast(L('Saved to ', 'Guardado en ') + r.path); st.bnote = r.path; ctx.rerender(); }
      }
    };
  },

  async settings(ctx) {
    const [me, ints, users, conns] = await Promise.all([api('/api/me'), api('/api/integrations'), api('/api/users'), connectorsHtml()]);
    const b = me.business || {};
    const status = { connected: ['ok', L('Connected', 'Conectado')], pending: ['warn', L('Waiting for keys', 'Faltan claves')], off: ['', L('Not connected', 'Sin conectar')], error: ['harm', L('Error', 'Error')] };
    return {
      html: `<div><div class="eyebrow">${t('settings')}</div><h1>${esc(b.name || L('Your business', 'Tu negocio'))}</h1></div>
      <section class="card"><h2>${L('Business', 'Negocio')}</h2><form data-submit="biz" class="row">
        <label class="field grow">${L('Name', 'Nombre')}<input name="name" value="${esc(b.name || '')}"></label>
        <label class="field">${L('Industry', 'Sector')}<select name="industry">${['hospitality', 'real-estate', 'wellbeing', 'local-services', 'b2b'].map((x) => `<option ${b.industry === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="field">${L('Size', 'Tamaño')}<select name="size">${[['s', L('Small', 'Pequeña')], ['m', L('Medium', 'Mediana')], ['l', L('Large', 'Grande')]].map(([v, l]) => `<option value="${v}" ${b.size === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field">${L('City', 'Ciudad')}<input name="city" value="${esc(b.city || '')}"></label><div><button class="btn">${t('save')}</button></div></form></section>
      ${conns}
      <section class="card"><div class="split"><h2>${L('Demo or live', 'Demo o en vivo')}</h2>${seg([['0', t('demo')], ['1', t('live')]], me.mode.live ? '1' : '0', 'mode')}</div><div class="small muted">${me.mode.live ? t('liveNote') : t('demoNote')}</div></section>
      <section class="card"><h2>${L('Other connections', 'Otras conexiones')}</h2><div class="small muted">${L('Agents may connect these on their own, read-only: ', 'Los agentes pueden conectar estos por su cuenta, solo lectura: ')}${ints.policy.autoConnect.join(', ')}. ${L('Writing, and anything high-risk, always needs you.', 'Escribir, y cualquier cosa de alto riesgo, siempre te necesita.')}</div>
        <div class="scroll"><table class="small"><thead><tr><th>${L('System', 'Sistema')}</th><th>${L('Status', 'Estado')}</th><th>${L('Access', 'Acceso')}</th><th>${L('Risk', 'Riesgo')}</th><th>${L('Keys still needed (set in Render)', 'Claves pendientes (en Render)')}</th><th></th></tr></thead><tbody>
        ${ints.connectors.filter((c) => !c.prebuilt).map((c) => `<tr><td><b>${esc(c.name)}</b><div class="tiny muted">${esc(c.read.concat(c.write).join(', '))}</div>${c.examples ? `<div class="tiny muted">${esc(c.examples)}</div>` : ''}</td><td><span class="pill ${status[c.status][0]}">${status[c.status][1]}</span></td><td>${esc(c.mode || '–')}</td><td>${esc(c.risk)}</td><td class="tiny">${c.missing.length ? esc(c.missing.join(', ')) : '✓'}</td><td><div class="row">
          ${c.status === 'off' ? `<button class="btn small" data-act="conn" data-k="${c.kind}" data-m="read">${L('Connect, read', 'Conectar, lectura')}</button>${c.write.length ? `<button class="btn ghost small" data-act="conn" data-k="${c.kind}" data-m="write">${L('Read and write', 'Lectura y escritura')}</button>` : ''}<button class="btn line small" data-act="agentConn" data-k="${c.kind}">${L('Let Leo try', 'Que lo intente Leo')}</button>` : `<button class="btn line small" data-act="disc" data-k="${c.kind}">${L('Disconnect', 'Desconectar')}</button>`}</div></td></tr>`).join('')}
        </tbody></table></div></section>
      <section class="card"><h2>${L('Policy', 'Política')}</h2><form data-submit="policy" class="row"><label class="field">${L('Maximum discount without approval (%)', 'Descuento máximo sin aprobación (%)')}<input name="max" type="number" min="0" max="50" value="${ints.policy.maxDiscountPct}"></label><div><button class="btn">${t('save')}</button></div></form></section>
      <section class="card"><h2>${L('People', 'Personas')}</h2><div class="scroll"><table class="small"><tbody>${users.map((u) => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${esc(u.job_title || '')}</td><td class="num">${eur(u.monthly_cost)}${L('/mo', '/mes')}</td></tr>`).join('')}</tbody></table></div>
        <form data-submit="user" class="row"><label class="field">${L('Name', 'Nombre')}<input name="name" required></label><label class="field">${t('email')}<input name="email" type="email" required></label><label class="field">${L('Role', 'Rol')}<select name="role"><option value="staff">staff</option><option value="manager">manager</option></select></label><label class="field">${L('Job title', 'Puesto')}<input name="job"></label><label class="field">${L('Monthly cost (€)', 'Coste mensual (€)')}<input name="cost" type="number" value="2000"></label><label class="field">${L('Temporary password', 'Contraseña temporal')}<input name="pw" minlength="10" required></label><div><button class="btn">${L('Add person', 'Añadir persona')}</button></div></form></section>`,
      acts: {
        ...connectorActs(ctx),
        mode: async (el) => { await api('/api/mode', { method: 'PUT', body: { live: el.dataset.v === '1' } }); ctx.reload(); },
        conn: async (el) => { const r = await api(`/api/integrations/${el.dataset.k}/connect`, { method: 'POST', body: { mode: el.dataset.m } }); toast(r.action === 'connected' ? L('Connected and logged.', 'Conectado y registrado.') : L('Saved. Add the missing keys in Render to finish: ', 'Guardado. Añade en Render las claves que faltan: ') + r.missing.join(', ')); ctx.rerender(); },
        agentConn: async (el) => { const r = await api(`/api/integrations/${el.dataset.k}/agent-connect`, { method: 'POST', body: { mode: 'read' } }); toast(r.action === 'needs_approval' ? L('Outside Leo’s policy, so it’s waiting in Approvals.', 'Fuera de la política de Leo, así que espera en Aprobaciones.') : L('Leo connected it read-only, within policy.', 'Leo lo ha conectado en solo lectura, dentro de la política.')); ctx.rerender(); },
        disc: async (el) => { await api(`/api/integrations/${el.dataset.k}/disconnect`, { method: 'POST', body: {} }); ctx.rerender(); }
      },
      submits: {
        ...connectorSubmits(ctx),
        biz: async (f) => { await api('/api/business', { method: 'PUT', body: { name: f.name.value, industry: f.industry.value, size: f.size.value, city: f.city.value } }); toast(L('Saved.', 'Guardado.')); ctx.reload(); },
        policy: async (f) => { await api('/api/policy', { method: 'PUT', body: { maxDiscountPct: Number(f.max.value) } }); toast(L('Policy saved.', 'Política guardada.')); ctx.rerender(); },
        user: async (f) => { await api('/api/users', { method: 'POST', body: { name: f.name.value, email: f.email.value, role: f.role.value, jobTitle: f.job.value, monthlyCost: Number(f.cost.value), password: f.pw.value } }); toast(L('Added. Share the temporary password in person.', 'Añadida. Comparte la contraseña temporal en persona.')); ctx.rerender(); }
      }
    };
  },

  // ---------- everyone: my work ----------
  async myDay(ctx) {
    ctx.state.briefUser = ctx.me.user.id;
    const [b, drafts] = await Promise.all([api(`/api/brief?lang=${i18n.lang}`), api('/api/my/drafts')]);
    const pend = drafts.filter((d) => d.status === 'pending');
    return {
      html: `<div><div class="eyebrow">${t('myDay')} · ${esc(ctx.me.user.name)}</div><h1>${L('Good morning', 'Buenos días')}, ${esc(ctx.me.user.name.split(' ')[0])}. ${pend.length ? `${pend.length} ${L('drafts need your yes.', 'borradores esperan tu visto bueno.')}` : L('Your agents are on it.', 'Tus agentes están en ello.')}</h1></div>${briefHtml(b)}`,
      acts: briefActs
    };
  },

  async inbox(ctx) {
    const st = ctx.state;
    const drafts = await api('/api/my/drafts');
    const sel = drafts.find((d) => d.id === st.draft) || drafts.find((d) => d.status === 'pending') || drafts[0];
    const tag = { pending: L('Waiting for you', 'Pendiente'), approved: L('Approved', 'Aprobado'), edited: L('Edited', 'Editado'), declined: L('Declined', 'Rechazado'), flagged: L('Flagged to your manager', 'Enviado a tu responsable'), sent: L('Sent', 'Enviado') };
    return {
      html: `<div><div class="eyebrow">${t('inbox')}</div><h1>${L('Drafts your agents prepared', 'Borradores que han preparado tus agentes')}</h1></div>
      <div class="row"><section class="card grow"><div class="list">${drafts.map((d) => `<button class="item" data-act="pick" data-v="${d.id}"><div class="body"><div class="t">${esc(d.subject || d.to_addr)}</div><div class="tiny">${esc(agentLabel(d.agent_id))} · ${esc(d.source || '')} · <span class="pill ${d.status === 'pending' ? 'warn' : 'ok'}">${esc(tag[d.status])}</span></div></div></button>`).join('') || empty()}</div></section>
      ${sel ? `<section class="card grow2"><div class="tiny muted">${L('To', 'Para')}: ${esc(sel.to_addr || '')} · ${L('drafted by', 'redactado por')} ${esc(agentLabel(sel.agent_id))}</div><h2>${esc(sel.subject || '')}</h2>
        ${st.editing === sel.id ? `<form data-submit="save" class="list"><textarea name="body">${esc(sel.body)}</textarea><div class="row"><button class="btn">${L('Save and approve', 'Guardar y aprobar')}</button><button type="button" class="btn line" data-act="cancelEdit">${t('cancel')}</button></div></form>` : `<div class="item"><div class="body">${esc(sel.body)}</div></div>`}
        ${sel.status === 'pending' && st.editing !== sel.id ? `<div class="row"><button class="btn" data-act="do" data-a="approve">${L('Approve and send', 'Aprobar y enviar')}</button><button class="btn ghost" data-act="edit">${t('edit')}</button><button class="btn line" data-act="do" data-a="decline">${t('decline')}</button><button class="btn line" data-act="do" data-a="flag">${t('flag')}</button></div>` : `<div class="small"><span class="pill">${esc(tag[sel.status])}</span></div>`}
        ${ctx.me.mode.live ? '' : `<div class="tiny muted">${t('demoNote')}</div>`}</section>` : ''}</div>`,
      acts: {
        pick: (el) => { st.draft = el.dataset.v; st.editing = null; ctx.rerender(); },
        edit: () => { st.editing = sel.id; ctx.rerender(); },
        cancelEdit: () => { st.editing = null; ctx.rerender(); },
        do: async (el) => { await api(`/api/my/drafts/${sel.id}/${el.dataset.a}`, { method: 'POST', body: {} }); toast({ approve: L('Approved in this demo session.', 'Aprobado en esta sesión de demostración.'), decline: L('Declined.', 'Rechazado.'), flag: L('Flagged to your manager with the thread.', 'Enviado a tu responsable con el hilo.') }[el.dataset.a]); ctx.rerender(); }
      },
      submits: { save: async (f) => { await api(`/api/my/drafts/${sel.id}/edit`, { method: 'POST', body: { body: f.body.value } }); st.editing = null; toast(L('Edited and approved.', 'Editado y aprobado.')); ctx.rerender(); } }
    };
  },

  async tasks(ctx) {
    const rows = await api('/api/my/tasks');
    return {
      html: `<div><div class="eyebrow">${t('tasks')}</div><h1>${rows.filter((r) => r.status === 'open').length} ${L('open tasks', 'tareas abiertas')}</h1></div>
      <section class="card"><form data-submit="add" class="cmd"><input name="title" placeholder="${L('Add a task, or ask an agent to do it in Ask an agent', 'Añade una tarea o pídesela a un agente en Pregunta a un agente')}" required><button class="btn">${L('Add', 'Añadir')}</button></form>
      <div class="list">${rows.map((r) => `<div class="item ${r.status === 'done' ? 'done' : ''}"><div class="body"><div class="t">${esc(r.title)}</div><div class="tiny">${esc(r.agent_id ? agentLabel(r.agent_id) + ' · ' : '')}${esc(r.source || '')}${r.due_at ? ' · ' + i18n.date(r.due_at) : ''}</div></div><button class="btn ghost small" data-act="toggle" data-id="${r.id}">${r.status === 'done' ? L('Reopen', 'Reabrir') : t('markDone')}</button></div>`).join('') || empty()}</div></section>`,
      acts: { toggle: async (el) => { await api(`/api/my/tasks/${el.dataset.id}/done`, { method: 'POST', body: {} }); ctx.rerender(); } },
      submits: { add: async (f) => { await api('/api/my/tasks', { method: 'POST', body: { title: f.title.value } }); ctx.rerender(); } }
    };
  },

  async ask(ctx) {
    const st = ctx.state;
    const [agents, msgs] = await Promise.all([api('/api/agents'), api('/api/chat')]);
    const cur = st.agent || '';
    const byId = Object.fromEntries(agents.map((a) => [a.id, a]));
    const title = (a) => (a ? (i18n.lang === 'es' ? a.titleEs : a.title) : '');
    const who = (id) => { const a = byId[id]; return a ? `${esc(a.name)} <span class="role">${esc(title(a))}</span>` : esc(id); };
    const chips = [i18n.Lraw('Marco, who should I prioritise today?', 'Marco, ¿a quién priorizo hoy?'), i18n.Lraw('Teo, what did Costa Events book last year?', 'Teo, ¿qué reservó Costa Events el año pasado?'), i18n.Lraw('Remind me to call Hans tomorrow at 10', 'Recuérdame llamar a Hans mañana a las 10'), i18n.Lraw('Vega, can I offer 20% discount to Nordic Travel?', 'Vega, ¿puedo ofrecer un 20% de descuento a Nordic Travel?'), i18n.Lraw('I’d like a day off on 19 December', 'Quiero un día libre el 19 de diciembre'), i18n.Lraw('Sol, the guest wants a refund for the spa', 'Sol, el cliente quiere un reembolso del spa'), i18n.Lraw('Email my manager about the Nordic Travel rates', 'Escribe a mi responsable sobre las tarifas de Nordic Travel')];
    const kindL = { decline: L('declined', 'rechazado'), redirect: L('redirected', 'redirigido'), handoff: L('passed on', 'derivado'), ok: L('on it', 'en ello') };
    const secs = (ms) => (ms < 1000 ? `${i18n.dec(ms / 1000, 2)} s` : ms < 60000 ? `${i18n.dec(ms / 1000, 1)} s` : i18n.hm(ms / 60000));
    const about = (s) => (s < 60 ? L(`about ${s} seconds`, `unos ${s} segundos`) : L(`about ${Math.round(s / 60)} min`, `unos ${Math.round(s / 60)} min`));
    const waitsTxt = L('then it waits for a manager’s decision', 'después espera la decisión de un responsable');
    const receipt = (m) => m.receivedBy ? `<div class="receipt">✓ ${L('Received by', 'Recibido por')} ${who(m.receivedBy)}${m.by && m.by !== m.receivedBy ? ` · ${L('handled by', 'lo gestiona')} ${who(m.by)}` : ''} · ${L('expected', 'previsto')} ${about(m.estimateSec)}${m.waits ? ` · ${waitsTxt}` : ''}</div>` : '';
    const took = (m) => m.tookMs != null ? `<div class="took">${L('Done in', 'Hecho en')} <b>${secs(m.tookMs)}</b> <span class="muted">(${L('estimate', 'estimación')} ${about(m.estimateSec)})</span>${m.waits ? ` · ${L('my part is done; the decision is now with a manager. You’ll see it in My approvals.', 'mi parte está hecha; la decisión la tiene ahora un responsable. La verás en Mis aprobaciones.')}` : ''}</div>` : '';
    // Only stamp the last agent reply of each request with the time, so it reads as one report.
    const lastOfBatch = new Set(); msgs.forEach((m, i) => { if (m.sender === 'agent' && (!msgs[i + 1] || msgs[i + 1].sender === 'user')) lastOfBatch.add(i); });
    const bubble = (m, i) => m.sender === 'user' ? `<div class="msg me">${esc(m.body)}</div>${receipt(m.meta || {})}`
      : `<div class="msg agent ${m.kind}"><div class="mh">${who(m.agent_id)} <span class="pill ai">${t('aiBadge')}</span>${kindL[m.kind] ? `<span class="tiny muted">${kindL[m.kind]}</span>` : ''}</div>${esc(roleify(m.body))}${lastOfBatch.has(i) ? took(m.meta || {}) : ''}</div>`;

    // Org chart: Ada at the top, then one column per job area with its lead and team.
    const AREAS = [['management', L('Management', 'Dirección')], ['service', L('Customer service', 'Atención al cliente')], ['sales', L('Sales', 'Ventas')], ['marketing', L('Marketing', 'Marketing')], ['finance', L('Finance', 'Finanzas')], ['operations', L('Operations', 'Operaciones')], ['people', L('People and HR', 'Personas y RR. HH.')], ['platform', L('Tech support', 'Soporte técnico')]];
    const node = (a, lead) => `<button class="onode ${lead ? 'lead' : ''} ${cur === a.id ? 'on' : ''}" data-act="agent" data-v="${a.id}" aria-pressed="${cur === a.id}"><b>${esc(a.name)}</b><span>${esc(title(a))}</span>${(() => { const r = i18n.lang === 'es' ? a.roleEs : a.role; return r && r.toLowerCase() !== title(a).toLowerCase() ? `<small>${L('Covers', 'Cubre')}: ${esc(r)}</small>` : ''; })()}</button>`;
    const ada = byId.ada;
    const cols = AREAS.map(([area, label]) => {
      const team = agents.filter((a) => a.area === area && a.id !== 'ada');
      const lead = team.find((a) => a.reportsTo === 'ada') || team[0];
      const rest = area === 'management' ? team : team.filter((a) => a !== lead);
      if (!team.length) return '';
      return `<div class="ocol"><div class="ohead">${esc(label)}</div>${area === 'management' ? '' : node(lead, true)}${rest.length ? `<div class="oteam">${rest.map((a) => node(a, false)).join('')}</div>` : ''}</div>`;
    }).join('');
    const selected = cur ? byId[cur] : null;
    return {
      html: `<div><div class="eyebrow">${t('ask')}</div><h1>${L('Ask any agent by name', 'Pregunta a cualquier agente por su nombre')}</h1></div>
      <section class="card"><div class="split"><h2>${L('Your AI team', 'Tu equipo de IA')}</h2><span class="tiny muted">${L('Choose who to ask, or let Ada route it. Each agent covers the job shown under their name.', 'Elige a quién preguntar o deja que Ada lo derive. Cada agente cubre el puesto que aparece bajo su nombre.')}</span></div>
        <div class="org"><div class="otop"><button class="onode chief ${cur === '' ? 'on' : ''}" data-act="agent" data-v="" aria-pressed="${cur === ''}"><b>${i18n.Lraw('Let Ada route it', 'Que lo derive Ada')}</b><span>${esc(ada ? `${ada.name} · ${title(ada)}` : '')}</span><small>${L('Sends your request to the right agent', 'Envía tu petición al agente adecuado')}</small></button></div>
        <div class="ocols">${cols}</div></div></section>
      <section class="card"><div class="talkto small">${L('Talking to', 'Hablando con')}: <b>${selected ? `${esc(selected.name)}, ${esc(title(selected))}` : L('Ada, who routes it to the right agent', 'Ada, que lo deriva al agente adecuado')}</b></div>
        <div class="chat" id="chat">${msgs.map(bubble).join('') || `<div class="muted small">${L('Ask a question, set a reminder, or ask an agent to do something. You’ll see who received it and how long it should take, then how long it actually took.', 'Haz una pregunta, pon un recordatorio o pide algo a un agente. Verás quién lo ha recibido y cuánto debería tardar, y después cuánto ha tardado de verdad.')}</div>`}</div>
        <form data-submit="send" class="cmd"><input name="text" id="chatText" placeholder="${t('cmd')}" autocomplete="off" required><button type="button" class="btn ghost small" data-act="voice">${st.listening ? t('listening') : t('speak')}</button><button class="btn">${t('send')}</button></form>
        <div class="row">${chips.map((c) => `<button class="btn line small" data-act="chip" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
        <div class="tiny muted">${L('Times are measured from when your request arrives to when the agent replies. Anything that needs a person’s decision shows that too, so you know what happens next.', 'Los tiempos se miden desde que llega tu petición hasta que responde el agente. Si algo necesita la decisión de una persona, también se indica, para que sepas qué pasa después.')} ${L('Voice uses your browser’s speech service in this version.', 'En esta versión, la voz usa el servicio del navegador.')}</div></section>`,
      after: (root) => { const c = root.querySelector('#chat'); if (c) c.scrollTop = c.scrollHeight; },
      acts: {
        agent: (el) => { st.agent = el.dataset.v; ctx.rerender(); },
        chip: (el) => { const i = document.getElementById('chatText'); i.value = el.dataset.v; i.focus(); },
        voice: () => ctx.voice((txt) => { const i = document.getElementById('chatText'); if (i) i.value = txt; })
      },
      submits: { send: async (f) => {
        const text = f.text.value, agent = st.agent || undefined;
        const chat = document.getElementById('chat');
        // 1. Receipt straight away: who has it and how long it should take.
        const r = await api('/api/chat/receipt', { method: 'POST', body: { text, agent, lang: i18n.lang } });
        const t0 = performance.now();
        chat.insertAdjacentHTML('beforeend', `<div class="msg me">${esc(text)}</div>${receipt({ receivedBy: r.agent, by: r.by, estimateSec: r.seconds, waits: r.waits })}<div class="msg agent working" id="working"><div class="mh">${who(r.by || r.agent)}</div><span class="dots"></span> ${L('Working on it', 'Trabajando en ello')} · <span id="clock">0.0 s</span> ${L('of', 'de')} ${about(r.seconds)}</div>`);
        chat.scrollTop = chat.scrollHeight; f.text.value = '';
        const tick = setInterval(() => { const c = document.getElementById('clock'); if (c) c.textContent = secs(performance.now() - t0); }, 100);
        // 2. The agent does the work; 3. the reply reports how long it actually took.
        try { await api('/api/chat', { method: 'POST', body: { text, agent, lang: i18n.lang } }); await new Promise((res) => setTimeout(res, Math.max(0, 500 - (performance.now() - t0)))); }
        finally { clearInterval(tick); }
        ctx.rerender();
      } }
    };
  },

  async myApprovals(ctx) {
    const rows = await api('/api/approvals');
    const mine = rows.filter((r) => r.requested_by === ctx.me.user.id);
    return {
      html: `<div><div class="eyebrow">${t('myApprovals')}</div><h1>${L('Requests you made', 'Peticiones que has hecho')}</h1></div>
      <section class="card"><div class="list">${mine.map((a) => `<div class="item"><div class="body"><div class="t">${esc(roleify(a.title))}</div><div class="small muted">${esc(a.detail || '')}</div></div><span class="pill ${a.status === 'approved' ? 'ok' : a.status === 'declined' ? 'harm' : 'warn'}">${esc({ pending: L('Waiting', 'Pendiente'), approved: L('Approved', 'Aprobado'), declined: L('Declined', 'Rechazado') }[a.status])}</span></div>`).join('') || empty()}</div></section>
      <div class="row"><section class="card grow"><h3>${L('Ask for approval', 'Pedir aprobación')}</h3><form data-submit="req" class="list">
        <label class="field">${L('Type', 'Tipo')}<select name="kind">${[['other', L('Something else', 'Otra cosa')], ['discount', L('Discount', 'Descuento')], ['refund', L('Refund', 'Reembolso')], ['holiday', L('Holiday', 'Vacaciones')], ['upgrade', L('Tool or upgrade', 'Herramienta o mejora')]].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        <label class="field">${L('What', 'Qué')}<input name="title" required></label><label class="field">${L('Why', 'Por qué')}<textarea name="detail"></textarea></label><label class="field">${L('Amount (€, if any)', 'Importe (€, si aplica)')}<input name="amount" type="number" min="0"></label><div><button class="btn">${t('send')}</button></div></form></section>
      <section class="card grow"><h3>${L('Get a manager’s attention', 'Llamar la atención de un responsable')}</h3><form data-submit="esc" class="list">
        <label class="field">${L('How urgent', 'Urgencia')}<select name="level"><option value="help">${L('I need help', 'Necesito ayuda')}</option><option value="senior">${L('Needs senior review', 'Requiere revisión de dirección')}</option><option value="harm">${L('Could harm the business or its reputation', 'Puede dañar el negocio o su reputación')}</option></select></label>
        <label class="field">${L('What', 'Qué')}<input name="title" required></label><label class="field">${L('Detail', 'Detalle')}<textarea name="detail"></textarea></label><div><button class="btn">${t('send')}</button></div></form></section></div>`,
      submits: {
        req: async (f) => { await api('/api/approvals', { method: 'POST', body: { kind: f.kind.value, title: f.title.value, detail: f.detail.value, amountEur: f.amount.value ? Number(f.amount.value) : undefined } }); toast(L('Sent for approval.', 'Enviado para aprobación.')); ctx.rerender(); },
        esc: async (f) => { await api('/api/escalations', { method: 'POST', body: { level: f.level.value, title: f.title.value, detail: f.detail.value } }); toast(L('Sent. It’s in your manager’s Escalations.', 'Enviado. Está en las Alertas de tu responsable.')); ctx.rerender(); }
      }
    };
  }
};

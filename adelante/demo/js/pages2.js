import { api } from './api.js';
import { views3d } from './pages3.js';
import { agentLabel, roleify } from './agents.js';
import { esc, toast } from './ui.js';
import { i18n } from './i18n.js';
import { mountOffice } from './office.js';

const L = (en, es) => i18n.L(en, es);
const t = (k) => i18n.t(k);
const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60e3));
  return m < 1 ? L('just now', 'ahora mismo') : m < 60 ? L(`${m} min ago`, `hace ${m} min`) : m < 1440 ? L(`${Math.round(m / 60)} h ago`, `hace ${Math.round(m / 60)} h`) : i18n.date(iso);
};
const STATUS = () => ({
  needs_you: [L('Needs you', 'Te necesita'), 'harm'], open: [L('New', 'Nuevo'), 'warn'], investigating: [L('Bruno is looking', 'Bruno lo está revisando'), 'warn'],
  escalated: [L('With Adelante support', 'Con el soporte de Adelante'), 'warn'], fixed: [L('Fixed', 'Arreglado'), 'ok'], resolved: [L('Resolved', 'Resuelto'), 'ok']
});

// One report card: the plain sentence first, the thread with Bruno underneath, one obvious next step.
function reportCard(r, open) {
  const S = STATUS();
  const last = (r.thread || []).filter((x) => x.who === 'bruno').slice(-1)[0];
  return `<article class="report ${r.status}" data-id="${r.id}">
    <button class="report-head" data-act="toggleReport" data-id="${r.id}" aria-expanded="${open}">
      <span class="dot ${r.status === 'needs_you' ? 'red' : ['fixed', 'resolved'].includes(r.status) ? 'green' : 'amber'}" aria-hidden="true"></span>
      <span class="grow"><span class="t">${esc(roleify(r.title))}</span><span class="tiny muted"> · ${esc(agentLabel(r.agent_id))} · ${ago(r.updated_at)}${r.occurrences > 1 ? ` · ${r.occurrences}×` : ''}</span>
      ${last && !open ? `<span class="small muted line1">${esc(roleify(last.text))}</span>` : ''}</span>
      <span class="pill ${S[r.status][1]}">${S[r.status][0]}</span></button>
    ${open ? `<div class="report-body">
      <div class="small">${esc(roleify(r.plain))}</div>
      <div class="thread">${(r.thread || []).map((m) => `<div class="tmsg ${m.who === 'bruno' ? 'bruno' : 'me'}"><b>${m.who === 'bruno' ? esc(agentLabel('bruno')) : esc(m.who)}</b> <span class="tiny muted">${ago(m.at)}</span><div>${esc(roleify(m.text))}</div></div>`).join('')}</div>
      ${r.detail ? `<details class="tiny muted"><summary>${L('Technical detail', 'Detalle técnico')}</summary><code>${esc(roleify(r.detail))}</code></details>` : ''}
      ${r.status !== 'resolved' ? `<form class="cmd" data-submit="addNote" data-id="${r.id}"><input name="note" placeholder="${L('Add detail for Bruno, or just ask him to look again', 'Añade detalle para Bruno o pídele que lo revise otra vez')}" autocomplete="off"><button type="button" class="btn ghost small" data-act="voiceNote">${t('speak')}</button><button class="btn small">${L('Ask Bruno', 'Pedir a Bruno')}</button></form>
      <div class="row"><button class="btn line small" data-act="resolveReport" data-id="${r.id}">${L('Mark as resolved', 'Marcar como resuelto')}</button>${r.system && ['gmail', 'hubspot', 'pipedrive'].includes(r.system) ? `<a class="btn line small" href="#/settings">${L('Open connections', 'Abrir conexiones')}</a>` : ''}</div>` : ''}
    </div>` : ''}
  </article>`;
}

export const pages2 = {
  async start(ctx) {
    const st = ctx.state;
    const d = await api(`/api/start?lang=${i18n.lang}`);
    const pct = Math.round((d.doneCount / d.items.length) * 100);
    const eur = (n) => i18n.eur(n);
    return {
      html: `<div><div class="eyebrow">Adelante Start</div><h1>${L('Get your business set up, step by step', 'Pon en marcha tu negocio, paso a paso')}</h1></div>
      <section class="card strong freebar"><div class="row"><div class="freeTag">${L('FREE', 'GRATIS')}</div><div class="grow"><h2>${L('Included free with your Adelante install', 'Incluido gratis con tu instalación de Adelante')}</h2>
        <div>${L(`About ${Math.round(d.hoursTotal)} hours of setup work. If you hired someone to do it, it would normally cost about ${eur(d.valueTotal)}.`, `Unas ${Math.round(d.hoursTotal)} horas de trabajo de puesta en marcha. Si contrataras a alguien, normalmente costaría unos ${eur(d.valueTotal)}.`)} <b>${L('You pay nothing for it.', 'No pagas nada por ello.')}</b></div>
        <div class="tiny muted">${L(`Value based on about ${eur(d.rateEur)} an hour, a typical rate for this kind of work (estimate).`, `Valor calculado a unos ${eur(d.rateEur)} la hora, una tarifa habitual para este trabajo (estimación).`)}</div></div></div>
        <div class="kpis"><div class="kpi num"><div class="tiny muted">${L('Steps done', 'Pasos hechos')}</div><div class="v">${d.doneCount} / ${d.items.length}</div><div class="bar"><i data-w="${pct}"></i></div></div>
          <div class="kpi num"><div class="tiny muted">${L('Hours saved so far', 'Horas ahorradas hasta ahora')}</div><div class="v">${i18n.dec(d.hoursDone, 1)} h</div></div>
          <div class="kpi num"><div class="tiny muted">${L('Value so far, free', 'Valor hasta ahora, gratis')}</div><div class="v">${eur(d.valueDone)}</div></div></div></section>

      <section class="card"><h2>${L('Three steps', 'Tres pasos')}</h2>
        <div class="grid2">
          <div class="item"><div class="n">1</div><div class="body"><div class="t">${L('Download your setup guide', 'Descarga tu guía')}</div><div class="small muted">${L('A file written for your business. It tells the AI exactly what to ask you.', 'Un archivo escrito para tu negocio. Le dice a la IA exactamente qué preguntarte.')}</div><div class="row"><a class="btn small" href="downloads-en.md" download="adelante-start-en.md">${L('English guide', 'Guía en inglés')}</a><a class="btn ghost small" href="downloads-es.md" download="adelante-start-es.md">${L('Spanish guide', 'Guía en español')}</a></div></div></div>
          <div class="item"><div class="n">2</div><div class="body"><div class="t">${L('Run it in Claude or ChatGPT', 'Ábrela en Claude o ChatGPT')}</div><div class="small muted">${L('Attach the guide and your price list, menu or policies. Type “Help me with my Adelante setup, step by step” and answer its questions. Stop and carry on whenever you like.', 'Adjunta la guía y tu lista de precios, carta o normas. Escribe «Ayúdame con la puesta en marcha de Adelante, paso a paso» y responde a sus preguntas. Para y sigue cuando quieras.')}</div></div></div>
          <div class="item"><div class="n">3</div><div class="body"><div class="t">${L('Paste what it gives you here', 'Pega aquí lo que te dé')}</div><div class="small muted">${L('Your agents learn it straight away. Passwords, card and bank numbers and ID numbers are removed automatically.', 'Tus agentes lo aprenden al momento. Contraseñas, números de tarjeta, cuentas y documentos de identidad se quitan automáticamente.')}</div></div></div>
        </div>
        <form data-submit="importStart" class="list"><label class="field">${L('Paste what the AI gave you', 'Pega lo que te ha dado la IA')}<textarea name="text" rows="6" placeholder="=== FILE: business/profile.md ===
# …
=== END ===" required></textarea></label><div><button class="btn">${L('Add to my brain', 'Añadir a mi cerebro')}</button></div></form>
        ${d.memory ? `<details class="small"><summary>${L('Your business memory', 'La memoria de tu negocio')}</summary><div class="item"><div class="body">${esc(d.memory)}</div></div><div class="tiny muted">${L('Paste this into Claude’s or ChatGPT’s custom instructions so they know your business too.', 'Pégalo en las instrucciones personalizadas de Claude o ChatGPT para que también conozcan tu negocio.')}</div></details>` : ''}</section>

      ${d.groups.map((g) => `<section class="card"><h3>${esc(g.title)}</h3><div class="list">${d.items.filter((i) => i.group === g.id).map((i) => `<div class="item ${i.done ? 'done' : ''}"><div class="n ${i.done ? '' : 'todo'}">${i.done ? '✓' : ''}</div><div class="body"><div class="t">${esc(i.title)}</div><div class="small muted">${esc(i.why)}</div>
          <div class="tiny">${L('About', 'Unos')} ${i18n.hm(i.minutes)} · ${L('worth', 'valor')} ${eur((i.minutes / 60) * d.rateEur)} · <b>${L('free', 'gratis')}</b>${i.ai ? ` · ${L('the guide helps with this', 'la guía te ayuda con esto')}` : ''}</div>
          ${st.openStep === i.id ? `<ol class="small">${i.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}</div>
          <div class="row"><button class="btn line small" data-act="steps" data-id="${i.id}">${st.openStep === i.id ? L('Hide steps', 'Ocultar pasos') : L('Show steps', 'Ver pasos')}</button><button class="btn ${i.done ? 'line' : 'ghost'} small" data-act="mark" data-id="${i.id}" data-done="${i.done ? 0 : 1}">${i.done ? L('Reopen', 'Reabrir') : t('done')}</button></div></div>`).join('')}</div></section>`).join('')}`,
      acts: {
        steps: (el) => { st.openStep = st.openStep === el.dataset.id ? null : el.dataset.id; ctx.rerender(); },
        mark: async (el) => { await api(`/api/start/${el.dataset.id}`, { method: 'POST', body: { done: el.dataset.done === '1' } }); ctx.rerender(); }
      },
      submits: {
        importStart: async (f) => { const r = await api('/api/start/import', { method: 'POST', body: { text: f.text.value } }); toast(L(`Added ${r.files.length} files to your brain${r.memory ? ' and your business memory' : ''}.`, `Añadidos ${r.files.length} archivos a tu cerebro${r.memory ? ' y la memoria del negocio' : ''}.`) + (r.removed ? L(` ${r.removed} sensitive lines removed.`, ` ${r.removed} líneas sensibles eliminadas.`) : ''), 7000); ctx.rerender(); }
      }
    };
  },

  async reports(ctx) {
    const st = ctx.state;
    const d = await api(`/api/reports?lang=${i18n.lang}`);
    const mgmt = ctx.me.user.role !== 'staff';
    const open = (id) => st.openReport === id;
    const head = {
      green: [L('All good. Nothing needs you.', 'Todo bien. Nada te necesita.'), L('Your agents are working normally.', 'Tus agentes trabajan con normalidad.')],
      amber: [L(`Bruno is fixing ${d.beingFixed.length} ${d.beingFixed.length === 1 ? 'thing' : 'things'}.`, `Bruno está arreglando ${d.beingFixed.length} ${d.beingFixed.length === 1 ? 'cosa' : 'cosas'}.`), d.needsYou.length ? L(`${d.needsYou.length} also ${d.needsYou.length === 1 ? 'needs' : 'need'} a minute from you.`, `${d.needsYou.length} también ${d.needsYou.length === 1 ? 'necesita' : 'necesitan'} un minuto tuyo.`) : L('Nothing needs you right now.', 'Ahora mismo nada te necesita.')],
      red: [L(`${d.needsYou.length} ${d.needsYou.length === 1 ? 'thing needs' : 'things need'} you.`, `${d.needsYou.length} ${d.needsYou.length === 1 ? 'cosa te necesita' : 'cosas te necesitan'}.`), L('Each one takes about a minute. Bruno has done the rest.', 'Cada una lleva un minuto. Bruno ha hecho el resto.')]
    }[d.health];
    const maxM = Math.max(1, ...d.done.map((x) => x.minutes));
    return {
      html: `<div class="split"><div><div class="eyebrow">${L('Agent reports', 'Informes de agentes')}</div><h1>${L('What your agents did, and anything that went wrong', 'Lo que han hecho tus agentes y lo que ha fallado')}</h1></div></div>
      <section class="card health ${d.health}" aria-live="polite"><div class="row"><span class="bigdot ${d.health}" aria-hidden="true"></span><div class="grow"><h2>${esc(head[0])}</h2><div class="muted">${esc(head[1])}</div></div></div></section>

      <section class="card"><h3>${L('Something not working? Tell Bruno', '¿Algo no funciona? Díselo a Bruno')}</h3>
        <form class="cmd" data-submit="newReport"><input name="text" id="repText" placeholder="${L('For example: the booking emails stopped arriving this morning', 'Por ejemplo: los correos de reservas dejaron de llegar esta mañana')}" autocomplete="off" required><button type="button" class="btn ghost small" data-act="voiceNew">${st.listening ? t('listening') : t('speak')}</button><button class="btn">${L('Send to Bruno', 'Enviar a Bruno')}</button></form>
        <div class="tiny muted">${L('Bruno checks the connections, jobs and logs, fixes what he safely can, tells you the one step only you can do, and passes anything else to Adelante support.', 'Bruno revisa conexiones, tareas y registros, arregla lo que puede con seguridad, te dice el único paso que solo tú puedes dar y pasa el resto al soporte de Adelante.')}</div></section>

      ${d.needsYou.length ? `<section class="card strong"><h2>${L('Needs you', 'Te necesita')}</h2><div class="list">${d.needsYou.map((r) => reportCard(r, open(r.id) || d.needsYou.length === 1)).join('')}</div></section>` : ''}
      ${d.beingFixed.length ? `<section class="card"><h3>${L('Bruno is on it', 'Bruno está con ello')}</h3><div class="list">${d.beingFixed.map((r) => reportCard(r, open(r.id))).join('')}</div></section>` : ''}

      <section class="card"><div class="split"><h3>${L('What got done today', 'Lo que se ha hecho hoy')}</h3><span class="small muted">${L('About', 'Unas')} ${i18n.dec(d.totalMinutes / 60, 0)} h ${L('of work', 'de trabajo')}</span></div>
        <div class="list">${d.done.slice(0, st.allDone ? 50 : 6).map((x) => `<div class="doneRow"><div class="avatar">${esc(x.name[0])}</div><div class="grow"><div class="small">${esc(roleify(x.text))}</div><div class="bar"><i data-w="${(x.minutes / maxM) * 100}"></i></div></div></div>`).join('') || `<div class="muted small">${t('none')}</div>`}</div>
        ${d.done.length > 6 && !st.allDone ? `<button class="btn line small" data-act="allDone">${L('Show all agents', 'Ver todos los agentes')}</button>` : ''}</section>

      ${d.fixed.length ? `<details class="card"><summary><b>${L('Fixed this week', 'Arreglado esta semana')}</b> (${d.fixed.length})</summary><div class="list">${d.fixed.map((r) => reportCard(r, open(r.id))).join('')}</div></details>` : ''}
      ${mgmt ? '' : `<div class="tiny muted">${L('You see the reports you raised. Your manager sees the rest.', 'Ves los avisos que has creado tú. Tu responsable ve el resto.')}</div>`}`,
      acts: {
        toggleReport: (el) => { st.openReport = st.openReport === el.dataset.id ? null : el.dataset.id; ctx.rerender(); },
        allDone: () => { st.allDone = true; ctx.rerender(); },
        voiceNew: () => ctx.voice((txt) => { const i = document.getElementById('repText'); if (i) i.value = txt; }),
        voiceNote: (el) => ctx.voice((txt) => { const i = el.closest('form').querySelector('input'); if (i) i.value = txt; }),
        resolveReport: async (el) => { await api(`/api/reports/${el.dataset.id}/resolve`, { method: 'POST', body: {} }); toast(L('Marked as resolved.', 'Marcado como resuelto.')); ctx.rerender(); }
      },
      submits: {
        newReport: async (f) => { const r = await api('/api/reports', { method: 'POST', body: { text: f.text.value, lang: i18n.lang } }); st.openReport = r.id; toast(L('Bruno has it.', 'Bruno ya lo tiene.')); ctx.rerender(); },
        addNote: async (f) => { await api(`/api/reports/${f.dataset.id}/bruno`, { method: 'POST', body: { note: f.note.value, lang: i18n.lang } }); st.openReport = f.dataset.id; ctx.rerender(); }
      }
    };
  },

  async office(ctx) {
    const st = ctx.state;
    const d = await api('/api/office');
    const room = (id) => { const r = d.rooms.find((x) => x.id === id); return r ? (i18n.lang === 'es' ? r.es : r.en) : id; };
    const working = d.agents.filter((a) => a.status === 'working').length, errs = d.agents.filter((a) => a.status === 'error').length;
    const panelFor = (sel) => sel ? `<div class="eyebrow">${esc(room(sel.area))}</div><h2>${esc(sel.name)} · ${esc(i18n.lang === 'es' ? sel.titleEs : sel.title)}</h2>
      <div class="row"><span class="pill ${sel.status === 'error' ? 'harm' : sel.status === 'working' ? 'ok' : ''}">${{ working: L('Working', 'Trabajando'), idle: L('Idle', 'En espera'), error: L('Has a problem', 'Tiene un problema') }[sel.status]}</span><span class="pill ai">${t('aiBadge')}</span>${sel.enabled ? '' : `<span class="pill">${L('Switched off', 'Desactivado')}</span>`}</div>
      <div class="kpis"><div class="kpi num"><div class="tiny muted">${L('Actions, 24 h', 'Acciones, 24 h')}</div><div class="v">${sel.today}</div></div><div class="kpi num"><div class="tiny muted">${L('Time saved, 24 h', 'Tiempo ahorrado, 24 h')}</div><div class="v">${i18n.hm(sel.minutesToday)}</div></div></div>
      <div class="small">${sel.lastAction ? `${L('Last did', 'Lo último')}: <b>${esc(sel.lastAction.replace(/_/g, ' '))}</b>, ${sel.lastAgo != null ? i18n.hm(sel.lastAgo) + L(' ago', '') : ''}` : L('No activity yet.', 'Sin actividad todavía.')}</div>
      <div class="small muted">${L('Answers to', 'Responde ante')} ${esc(sel.human || '–')}</div>
      ${sel.faults ? `<div class="notice">${sel.faults} ${L('open problem', 'problema abierto')}${sel.faults > 1 ? 's' : ''}. <a href="#/reports">${L('See reports', 'Ver informes')}</a></div>` : ''}
      <div class="row"><button class="btn small" data-act="askAgent" data-v="${sel.id}">${L('Ask', 'Preguntar a')} ${esc(sel.name)}</button>${sel.status === 'error' ? `<a class="btn ghost small" href="#/reports">${L('Ask Bruno to fix it', 'Pedir a Bruno que lo arregle')}</a>` : ''}</div>`
      : `<h3>${L('Select an agent', 'Selecciona un agente')}</h3><div class="small muted">${L('Drag to turn the office, scroll to zoom, hold Shift and drag to move around. Arrow keys turn it too.', 'Arrastra para girar la oficina, usa la rueda para acercar y mantén Mayús y arrastra para moverte. También gira con las flechas.')}</div>
      <div class="legend small"><span><i class="lg ok"></i>${L('Working', 'Trabajando')}</span><span><i class="lg idle"></i>${L('Idle', 'En espera')}</span><span><i class="lg bad"></i>${L('Has a problem', 'Tiene un problema')}</span><span><i class="lg hand"></i>${L('Hand-off between agents', 'Traspaso entre agentes')}</span><span><i class="lg rep"></i>${L('Work reported to Ada', 'Trabajo informado a Ada')}</span></div>
      <div class="list small">${d.systems.map((s) => `<div>${esc(s.name)} <span class="pill ${s.status === 'connected' ? 'ok' : s.status === 'error' ? 'harm' : 'warn'}">${esc(s.status)}</span> → ${esc(agentLabel(s.agent))}</div>`).join('')}</div>`;
    const panel = panelFor(st.officeSel ? d.agents.find((a) => a.id === st.officeSel) : null);
    let view = null, timer = null;
    return {
      html: `${views3d('office')}<div class="split"><div><div class="eyebrow">${L('Office', 'Oficina')} · ${esc(d.business)}</div><h1>${working} ${L('agents working', 'agentes trabajando')}${errs ? ` · ${errs} ${L('need help', 'necesitan ayuda')}` : ''}</h1></div>
        <div class="row"><button class="btn line small" data-act="rot" data-v="-1" aria-label="${L('Turn left', 'Girar a la izquierda')}">⟲</button><button class="btn line small" data-act="rot" data-v="1" aria-label="${L('Turn right', 'Girar a la derecha')}">⟳</button><button class="btn line small" data-act="zoom" data-v="1.15">+</button><button class="btn line small" data-act="zoom" data-v="0.87">−</button><button class="btn line small" data-act="reset">${L('Reset', 'Restablecer')}</button></div></div>
        <div class="officeWrap"><canvas id="office" tabindex="0" aria-label="${L('3D office: agents in their rooms', 'Oficina 3D: agentes en sus salas')}"></canvas><aside class="card officePanel" id="officePanel">${panel}</aside></div>
        <div class="tiny muted">${L('Live from the work log: refreshed every 30 seconds. Only activity is shown, never message content.', 'En directo desde el registro de trabajo: se actualiza cada 30 segundos. Solo se muestra actividad, nunca el contenido de los mensajes.')}</div>`,
      after: (root) => {
        const cv = root.querySelector('#office');
        view = mountOffice(cv, d, { lang: i18n.lang, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onSelect: (h) => { st.officeSel = h && h.type === 'agent' ? h.id : null; root.querySelector('#officePanel').innerHTML = panelFor(d.agents.find((a) => a.id === st.officeSel)); } });
        if (st.officeSel) view.select(st.officeSel);
        timer = setInterval(async () => { try { view.update(await api('/api/office')); } catch {} }, 30000);
        ctx.state.officeView = view;
      },
      destroy: () => { clearInterval(timer); if (view) view.destroy(); },
      acts: {
        rot: (el) => view && view.rotate(Number(el.dataset.v)),
        zoom: (el) => view && view.zoomBy(Number(el.dataset.v)),
        reset: () => view && view.reset(),
        askAgent: (el) => { st.agent = el.dataset.v; location.hash = '#/ask'; }
      }
    };
  }
};

// The no-code connector cards for Settings.
export async function connectorsHtml() {
  const p = await api('/api/connectors/prebuilt');
  const S = { connected: ['ok', L('Connected', 'Conectado')], error: ['harm', L('Needs attention', 'Necesita atención')], pending: ['warn', L('Waiting', 'Pendiente')], off: ['', L('Not connected', 'Sin conectar')] };
  const status = (x) => `<span class="pill ${S[x.status || 'off'][0]}">${S[x.status || 'off'][1]}</span>${x.last_sync ? ` <span class="tiny muted">${L('Last sync', 'Última sincronización')} ${ago(x.last_sync)}</span>` : ''}${x.last_error ? `<div class="tiny" >${esc(x.last_error)}</div>` : ''}`;
  const tokenCard = (kind, name, steps, ph) => { const x = p[kind]; return `<article class="card conn"><div class="split"><h3>${name}</h3>${status(x)}</div>
    ${x.status === 'connected' || x.status === 'error' ? `<div class="row"><button class="btn small" data-act="syncNow" data-k="${kind}">${L('Sync now', 'Sincronizar ahora')}</button><button class="btn line small" data-act="forget" data-k="${kind}">${L('Disconnect', 'Desconectar')}</button></div>` : ''}
    <details ${x.status === 'connected' ? '' : 'open'}><summary class="small">${x.status === 'connected' ? L('Replace the token', 'Cambiar el token') : L('Connect in 2 minutes', 'Conecta en 2 minutos')}</summary>
      <ol class="small">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
      <form class="cmd" data-submit="saveToken" data-k="${kind}"><input name="token" type="password" placeholder="${ph}" autocomplete="off" required><button class="btn small">${L('Test and connect', 'Probar y conectar')}</button></form></details>
    <div class="tiny muted">${L('Agents read deals and contacts every 15 minutes. Deals with no movement for 10 days become a next step for their owner, and Marco coaches on them.', 'Los agentes leen oportunidades y contactos cada 15 minutos. Las oportunidades sin movimiento en 10 días se convierten en un siguiente paso para su responsable, y Marco ayuda con ellas.')}</div></article>`; };
  return `<section class="card"><div class="split"><h2>${L('Install check', 'Comprobación de instalación')}</h2><button class="btn small" data-act="installCheck">${L('Run the install check', 'Ejecutar la comprobación')}</button></div><div class="small muted" id="icOut">${L('Runs on every deploy and every morning. It tests the settings, the audit chain and every connected system for real. Anything that fails becomes a report for Bruno.', 'Se ejecuta en cada despliegue y cada mañana. Prueba de verdad los ajustes, la cadena de auditoría y cada sistema conectado. Lo que falle se convierte en un aviso para Bruno.')}</div></section>
  <section class="card"><h2>${L('Ready-made connectors', 'Conectores listos')}</h2><div class="small muted">${L('No code. Tokens are tested before they are saved, then stored encrypted. If one stops working, Bruno raises a report and tells you what to do.', 'Sin código. Los tokens se prueban antes de guardarse y se almacenan cifrados. Si uno deja de funcionar, Bruno crea un aviso y te dice qué hacer.')}</div>
  <div class="grid2">
    <article class="card conn"><div class="split"><h3>Gmail</h3>${status(p.gmail)}</div>
      ${p.gmail.status === 'connected' || p.gmail.status === 'error' ? `<div class="row"><button class="btn small" data-act="syncNow" data-k="gmail">${L('Sync now', 'Sincronizar ahora')}</button><a class="btn ghost small" data-demo="1" href="#/settings?mode=${p.gmail.mode || 'read'}">${L('Sign in again', 'Volver a iniciar sesión')}</a><button class="btn line small" data-act="forget" data-k="gmail">${L('Disconnect', 'Desconectar')}</button></div>` : p.gmail.appReady
        ? `<div class="row"><a class="btn" data-demo="1" href="#/settings?mode=read">${L('Connect Gmail (read)', 'Conectar Gmail (lectura)')}</a><a class="btn ghost" data-demo="1" href="#/settings?mode=write">${L('Read and send', 'Lectura y envío')}</a></div><div class="tiny muted">${L('You’ll sign in with Google and approve access. Sending only happens in Live mode, after a person approves each email.', 'Iniciarás sesión con Google y aprobarás el acceso. Solo se envía en modo En vivo, tras aprobar cada correo.')}</div>`
        : `<details open><summary class="small">${L('One-time setup (5 minutes, by Adelante or you)', 'Configuración única (5 minutos, Adelante o tú)')}</summary><ol class="small"><li>${L('In Google Cloud Console, create an OAuth client of type Web application.', 'En Google Cloud Console, crea un cliente OAuth de tipo Aplicación web.')}</li><li>${L('Add this redirect URI:', 'Añade esta URI de redirección:')} <code>${esc(p.redirectUri)}</code></li><li>${L('Paste the client ID and secret here.', 'Pega aquí el ID y el secreto del cliente.')}</li></ol>
          <form data-submit="googleApp" class="list"><label class="field">Client ID<input name="id" placeholder="…apps.googleusercontent.com" required></label><label class="field">Client secret<input name="secret" type="password" required></label><div><button class="btn small">${t('save')}</button></div></form></details>`}
      <div class="tiny muted">${L('Iris sorts the inbox: newsletters and notifications become filtered noise in the brief, invoices are filed for the accountant, and enquiries get a reply drafted by Sol for approval.', 'Iris ordena la bandeja: boletines y avisos pasan a ruido filtrado en el informe, las facturas se archivan para la gestoría y las consultas reciben un borrador de Sol para aprobar.')}</div></article>
    <article class="card conn"><div class="split"><h3>Google Calendar</h3>${status(p.gcal)}</div>
      ${p.gcal.status === 'connected' || p.gcal.status === 'error' ? `<div class="row"><button class="btn small" data-act="syncNow" data-k="gcal">${L('Sync now', 'Sincronizar ahora')}</button><a class="btn ghost small" data-demo="1" href="#/settings?product=gcal&mode=${p.gcal.mode || 'read'}">${L('Sign in again', 'Volver a iniciar sesión')}</a><button class="btn line small" data-act="forget" data-k="gcal">${L('Disconnect', 'Desconectar')}</button></div>`
        : p.gcal.appReady ? `<div class="row"><a class="btn" data-demo="1" href="#/settings?product=gcal&mode=read">${L('Connect Google Calendar', 'Conectar Google Calendar')}</a><a class="btn ghost" data-demo="1" href="#/settings?product=gcal&mode=write">${L('Read and add events', 'Lectura y crear eventos')}</a></div>`
        : `<div class="small muted">${L('Uses the same Google app as Gmail. Save it on the Gmail card first, then come back here.', 'Usa la misma aplicación de Google que Gmail. Guárdala primero en la tarjeta de Gmail y vuelve aquí.')}</div>`}
      <div class="tiny muted">${L('Ada reads the next 7 days: each person’s brief gets their real focus window, and meetings with outside guests get a prep task the day before.', 'Ada lee los próximos 7 días: el informe de cada persona muestra su franja libre real y las reuniones con invitados externos reciben una tarea de preparación el día antes.')}</div></article>
    ${tokenCard('hubspot', 'HubSpot', [L('In HubSpot, open Settings > Integrations > Private apps > Create a private app.', 'En HubSpot, abre Configuración > Integraciones > Aplicaciones privadas > Crear.'), L('Give it the scopes crm.objects.deals.read, crm.objects.contacts.read and crm.objects.owners.read.', 'Dale los permisos crm.objects.deals.read, crm.objects.contacts.read y crm.objects.owners.read.'), L('Copy the access token and paste it here.', 'Copia el token de acceso y pégalo aquí.')], 'pat-eu1-…')}
    ${tokenCard('pipedrive', 'Pipedrive', [L('In Pipedrive, open your profile > Personal preferences > API.', 'En Pipedrive, abre tu perfil > Preferencias personales > API.'), L('Copy your personal API token and paste it here.', 'Copia tu token personal de API y pégalo aquí.')], L('API token', 'Token de API'))}
    <article class="card conn"><h3>${L('Any other CRM', 'Cualquier otro CRM')}</h3><div class="small">${L('Use Make, n8n or Zapier to send deals to this address, signed with the webhook secret:', 'Usa Make, n8n o Zapier para enviar oportunidades a esta dirección, firmadas con el secreto del webhook:')}</div><code class="small">${esc(location.origin)}/hooks/in/crm</code>
      <div class="tiny muted">${L('Fields: type "deal", id, name, amount, stage, closed, close_date, updated_at, owner_email, contact.', 'Campos: type "deal", id, name, amount, stage, closed, close_date, updated_at, owner_email, contact.')}</div></article>
  </div></section>  <section class="card strong"><div class="split"><h2>${L('Finance tools (extra security)', 'Herramientas financieras (seguridad reforzada)')}</h2>${p.stepUp ? `<span class="pill ok">${L('Password confirmed for 5 minutes', 'Contraseña confirmada durante 5 minutos')}</span>` : ''}</div>
    <ul class="small">
      <li>${L('Read-only. Adelante never pays, edits or deletes anything in your finance tools.', 'Solo lectura. Adelante nunca paga, edita ni borra nada en tus herramientas financieras.')}</li>
      <li>${L('Only the owner can connect them, after re-entering their password.', 'Solo la dirección puede conectarlas, tras volver a escribir su contraseña.')}</li>
      <li>${L('Keys are stored with a separate finance encryption key. Only totals, invoice numbers, customers and dates are kept: no bank or card details.', 'Las claves se guardan con una clave de cifrado financiera aparte. Solo se guardan totales, números de factura, clientes y fechas: ningún dato bancario ni de tarjeta.')}</li>
      <li>${L('Every connection, sync and failure is in the audit trail.', 'Cada conexión, sincronización y fallo queda en el registro de auditoría.')}</li></ul>
    <form class="cmd" data-submit="stepUp"><input name="password" type="password" placeholder="${L('Confirm your password to change finance connections', 'Confirma tu contraseña para cambiar conexiones financieras')}" autocomplete="current-password" required><button class="btn small">${L('Confirm', 'Confirmar')}</button></form>
    <div class="grid2">
      <article class="card conn"><div class="split"><h3>Xero</h3>${status(p.xero)}</div>
        ${p.xero.status === 'connected' || p.xero.status === 'error' ? `<div class="row"><button class="btn small" data-act="syncNow" data-k="xero">${L('Sync now', 'Sincronizar ahora')}</button><button class="btn line small" data-act="finForget" data-k="xero">${L('Disconnect', 'Desconectar')}</button></div>`
          : p.xero.appReady ? `<a class="btn" href="#/settings">${L('Connect Xero (read-only)', 'Conectar Xero (solo lectura)')}</a><div class="tiny muted">${L('Confirm your password first; the link works for 5 minutes.', 'Confirma tu contraseña primero; el enlace funciona 5 minutos.')}</div>`
          : `<details open><summary class="small">${L('One-time setup', 'Configuración única')}</summary><ol class="small"><li>${L('At developer.xero.com, create a Web app.', 'En developer.xero.com, crea una aplicación Web.')}</li><li>${L('Redirect URI:', 'URI de redirección:')} <code>${esc(location.origin)}/oauth/xero/callback</code></li><li>${L('Paste the client ID and secret here.', 'Pega aquí el ID y el secreto del cliente.')}</li></ol>
            <form data-submit="xeroApp" class="list"><label class="field">Client ID<input name="id" required></label><label class="field">Client secret<input name="secret" type="password" required></label><div><button class="btn small">${t('save')}</button></div></form></details>`}
        <div class="tiny muted">${L('Rafa reads unpaid sales invoices. Anything overdue becomes a chase task with the amount and days late.', 'Rafa lee las facturas de venta pendientes. Lo vencido se convierte en una tarea de reclamación con el importe y los días de retraso.')}</div></article>
      <article class="card conn"><div class="split"><h3>Holded</h3>${status(p.holded)}</div>
        ${p.holded.status === 'connected' || p.holded.status === 'error' ? `<div class="row"><button class="btn small" data-act="syncNow" data-k="holded">${L('Sync now', 'Sincronizar ahora')}</button><button class="btn line small" data-act="finForget" data-k="holded">${L('Disconnect', 'Desconectar')}</button></div>` : ''}
        <ol class="small"><li>${L('In Holded, open Settings > Developers > API.', 'En Holded, abre Configuración > Desarrolladores > API.')}</li><li>${L('Copy the API key and paste it here.', 'Copia la clave de API y pégala aquí.')}</li></ol>
        <form class="cmd" data-submit="finKey" data-k="holded"><input name="key" type="password" placeholder="${L('Holded API key', 'Clave de API de Holded')}" autocomplete="off" required><button class="btn small">${L('Test and connect', 'Probar y conectar')}</button></form></article>
      <article class="card conn"><div class="split"><h3>Stripe</h3>${status(p.stripe)}</div>
        ${p.stripe.status === 'connected' || p.stripe.status === 'error' ? `<div class="row"><button class="btn small" data-act="syncNow" data-k="stripe">${L('Sync now', 'Sincronizar ahora')}</button><button class="btn line small" data-act="finForget" data-k="stripe">${L('Disconnect', 'Desconectar')}</button></div>` : ''}
        <ol class="small"><li>${L('In Stripe, open Developers > API keys > Create restricted key.', 'En Stripe, abre Desarrolladores > Claves de API > Crear clave restringida.')}</li><li>${L('Give it Read on Balance, Payouts, Charges and Disputes, and nothing else.', 'Dale Lectura en Saldo, Transferencias, Cargos y Disputas, y nada más.')}</li><li>${L('Paste the rk_ key here. Full secret keys (sk_) are refused for your safety.', 'Pega aquí la clave rk_. Las claves secretas completas (sk_) se rechazan por seguridad.')}</li></ol>
        <form class="cmd" data-submit="finKey" data-k="stripe"><input name="key" type="password" placeholder="rk_live_…" autocomplete="off" required><button class="btn small">${L('Test and connect', 'Probar y conectar')}</button></form>
        <div class="tiny muted">${L('Rafa reconciles payouts, and any card dispute goes straight to Escalations with its deadline.', 'Rafa concilia las transferencias y cualquier disputa de tarjeta pasa directa a Alertas con su plazo.')}</div></article>
    </div></section>`;
}


export const connectorActs = (ctx) => ({
  installCheck: async () => { const r = await api('/api/install-check', { method: 'POST', body: {} }); document.getElementById('icOut').innerHTML = `<b>${r.passed} ${L('of', 'de')} ${r.total} ${L('passed', 'superadas')}</b><ul>${r.checks.map((c) => `<li>${c.ok ? '✓' : '✗'} ${esc(c.text)}${c.fix ? ` <span class="muted">${esc(c.fix)}</span>` : ''}</li>`).join('')}</ul>`; },
  syncNow: async (el) => { const r = await api(`/api/connectors/${el.dataset.k}/sync`, { method: 'POST', body: {} }); toast(r.ok ? L('Synced.', 'Sincronizado.') + ' ' + Object.entries(r).filter(([k]) => !['ok'].includes(k)).map(([k, v]) => `${v} ${k}`).join(', ') : L('That didn’t work. Bruno has a report on it.', 'No ha funcionado. Bruno tiene un aviso.')); ctx.rerender(); },
  finForget: async (el) => { await api(`/api/finance/${el.dataset.k}/disconnect`, { method: 'POST', body: {} }); toast(L('Disconnected and key deleted.', 'Desconectado y clave eliminada.')); ctx.rerender(); },
  forget: async (el) => { await api(`/api/connectors/${el.dataset.k}/forget`, { method: 'POST', body: {} }); toast(L('Disconnected and token deleted.', 'Desconectado y token eliminado.')); ctx.rerender(); }
});
export const connectorSubmits = (ctx) => ({
  stepUp: async (f) => { await api('/api/auth/step-up', { method: 'POST', body: { password: f.password.value } }); ctx.state.stepUp = Date.now(); toast(L('Confirmed. Finance connections unlocked for 5 minutes.', 'Confirmado. Conexiones financieras desbloqueadas 5 minutos.')); ctx.rerender(); },
  xeroApp: async (f) => { await api('/api/finance/xero-app', { method: 'POST', body: { clientId: f.id.value.trim(), clientSecret: f.secret.value.trim() } }); toast(L('Saved with finance encryption. Now select Connect Xero.', 'Guardado con cifrado financiero. Ahora selecciona Conectar Xero.')); ctx.rerender(); },
  finKey: async (f) => { const r = await api(`/api/finance/${f.dataset.k}/key`, { method: 'POST', body: { key: f.key.value.trim() } }); toast(r.ok ? L('Connected, read-only.', 'Conectado, solo lectura.') + ' ' + Object.entries(r).filter(([k]) => k !== 'ok').map(([k, v]) => `${v} ${k}`).join(', ') : L('Connected, but the first sync failed. Bruno has a report.', 'Conectado, pero la primera sincronización falló. Bruno tiene un aviso.'), 6000); ctx.rerender(); },
  saveToken: async (f) => { const r = await api(`/api/connectors/${f.dataset.k}/token`, { method: 'POST', body: { token: f.token.value } }); toast(r.ok ? L(`Connected. ${r.deals} deals and ${r.contacts} contacts read; ${r.stale} need a next step.`, `Conectado. ${r.deals} oportunidades y ${r.contacts} contactos leídos; ${r.stale} necesitan un siguiente paso.`) : L('Connected, but the first sync failed. Bruno has a report.', 'Conectado, pero la primera sincronización falló. Bruno tiene un aviso.'), 6000); ctx.rerender(); },
  googleApp: async (f) => { await api('/api/connectors/google-app', { method: 'POST', body: { clientId: f.id.value.trim(), clientSecret: f.secret.value.trim() } }); toast(L('Saved, encrypted. Now select Connect Gmail.', 'Guardado y cifrado. Ahora selecciona Conectar Gmail.')); ctx.rerender(); }
});

import { SNAP, CHAT, RECEIPTS, HRASK } from './demo-data.js';
// Extend the fictional demo snapshot without changing its prices or its example customers.
const operations = [
  {
    "id": "atlas",
    "name": "Atlas",
    "title": "Outcome verification",
    "titleEs": "Verificación de resultados",
    "area": "platform",
    "enabled": true,
    "role": "Outcome verification",
    "roleEs": "Verificación de resultados",
    "reportsTo": "bruno",
    "core": true,
    "skills": [
      "Unsent approvals",
      "Gmail send receipts"
    ],
    "example": "Two approved replies still need a Gmail receipt.",
    "es": "Comprueba los justificantes de envío de los correos aprobados."
  },
  {
    "id": "eva",
    "name": "Eva",
    "title": "Draft quality",
    "titleEs": "Calidad de borradores",
    "area": "platform",
    "enabled": true,
    "role": "Draft quality",
    "roleEs": "Calidad de borradores",
    "reportsTo": "bruno",
    "core": true,
    "skills": [
      "Missing recipients",
      "Unfinished templates"
    ],
    "example": "One draft still contains a placeholder for the customer’s name.",
    "es": "Detecta borradores incompletos y destinatarios ausentes."
  },
  {
    "id": "nora",
    "name": "Nora",
    "title": "Data integrity",
    "titleEs": "Integridad de datos",
    "area": "platform",
    "enabled": true,
    "role": "Data integrity",
    "roleEs": "Integridad de datos",
    "reportsTo": "bruno",
    "core": true,
    "skills": [
      "Duplicate lead emails",
      "Duplicate phone numbers"
    ],
    "example": "Two enquiries share a phone number. Check whether they belong together.",
    "es": "Busca contactos que comparten correo o teléfono."
  },
  {
    "id": "hugo",
    "name": "Hugo",
    "title": "Commitments",
    "titleEs": "Compromisos",
    "area": "platform",
    "enabled": true,
    "role": "Commitments",
    "roleEs": "Compromisos",
    "reportsTo": "bruno",
    "core": true,
    "skills": [
      "Overdue tasks",
      "Deadlines in the next 24 hours"
    ],
    "example": "A promised callback is due today.",
    "es": "Revisa tareas vencidas y compromisos para las próximas 24 horas."
  },
  {
    "id": "alba",
    "name": "Alba",
    "title": "Consent and retention",
    "titleEs": "Consentimiento y conservación",
    "area": "platform",
    "enabled": true,
    "role": "Consent and retention",
    "roleEs": "Consentimiento y conservación",
    "reportsTo": "bruno",
    "core": true,
    "skills": [
      "Missing lead consent",
      "Retention review"
    ],
    "example": "A contact has no recorded consent. Check before outreach.",
    "es": "Revisa el consentimiento registrado y los plazos de conservación."
  },
  {
    "id": "max",
    "name": "Max",
    "title": "AI costs",
    "titleEs": "Costes de IA",
    "area": "platform",
    "enabled": true,
    "role": "AI costs",
    "roleEs": "Costes de IA",
    "reportsTo": "bruno",
    "core": true,
    "skills": [
      "Monthly token usage",
      "Budget alerts"
    ],
    "example": "Review this month’s usage before raising the budget.",
    "es": "Controla el consumo de IA y avisa al alcanzar el presupuesto."
  },
  {
    "id": "elena",
    "name": "Elena",
    "title": "Contract obligations",
    "titleEs": "Obligaciones contractuales",
    "area": "platform",
    "enabled": true,
    "role": "Contract obligations",
    "roleEs": "Obligaciones contractuales",
    "reportsTo": "bruno",
    "core": true,
    "skills": [
      "Renewal notices",
      "Contract deadlines"
    ],
    "example": "A supplier renewal requires a decision within 30 days.",
    "es": "Calcula las fechas de preaviso de los contratos registrados."
  },
  {
    "id": "vera",
    "name": "Vera",
    "title": "Continuous improvement",
    "titleEs": "Mejora continua",
    "area": "platform",
    "enabled": true,
    "role": "Continuous improvement",
    "roleEs": "Mejora continua",
    "reportsTo": "bruno",
    "core": true,
    "skills": [
      "Draft feedback trends",
      "Template review suggestions"
    ],
    "example": "Three replies needed edits. Review the template before reusing it.",
    "es": "Detecta correcciones repetidas y propone revisar plantillas."
  }
];
for (const [path, snapshot] of Object.entries(SNAP)) {
  const members = path.endsWith('/api/agents') ? snapshot :
    /\/api\/(office|team|infrastructure|modules)(\?|$)/.test(path) ? snapshot?.agents : null;
  if (!Array.isArray(members)) continue;
  const owner = members.find(a => a.id === 'ada');
  for (const a of operations) {
    if (!members.some(m => m.id === a.id)) members.push({
      ...a, human: owner?.human, human_owner: owner?.human_owner, actions7: 0, minutes7: 0, accept_rate: null,
      actions24h: 0, today: 0, minutesToday: 0, faults: 0, severity: null, status: 'idle',
      lastAction: null, lastAgo: null, thirdParty: [], roleCost: 0
    });
  }
}
const realRole = () => sessionStorage.getItem('demoRole');
// The demo manager reads the owner's sample data, but sees the manager's menu, and owner-only areas stay closed.
const role = () => (realRole() === 'manager' ? 'owner' : realRole());
const log = JSON.parse(sessionStorage.getItem('demoChat') || '[]');
const strip = (u) => { const [p, q] = u.split('?'); if (!q) return p; const s = new URLSearchParams(q); s.delete('lang'); const r = s.toString(); return r ? p + '?' + r : p; };
const DEMO = (en, es) => (localStorage.getItem('lang') === 'es' ? es : en);
// Keep simulated decisions within this tab and apply them only to rows visible to the selected role.
const decisions = JSON.parse(sessionStorage.getItem('demoDecisions') || '{}');
const lists = ['/api/approvals', '/api/escalations', '/api/my/drafts'];
function rowsFor(path) {
  return (SNAP[role() + ' ' + path] || []).map(row => ({ ...row, ...decisions[path + '/' + row.id] }));
}

function simulateDecision(path, body) {
  const match = path.match(/^(\/api\/(?:approvals|escalations|my\/drafts))\/([^/]+)\/(decide|resolve|delegate|approve|decline|edit|flag)$/);
  if (!match) return null;
  const [, list, id, action] = match;
  const row = rowsFor(list).find(item => item.id === id);
  const unavailable = () => new Error(DEMO('This action is unavailable for this item.', 'Esta acción no está disponible para este elemento.'));
  if (!row) throw unavailable();
  let patch;
  if (list === '/api/approvals' && action === 'decide') {
    const ownerOnly = ['module', 'upgrade', 'billing', 'connection'].includes(row.kind);
    if (realRole() === 'staff' || (ownerOnly && realRole() !== 'owner') || row.status !== 'pending' || !['approved', 'declined'].includes(body.decision)) throw unavailable();
    const user = SNAP[realRole() + ' /api/me'].user;
    patch = { status: body.decision, decided_by: user.id, decided_by_name: user.name, decided_at: new Date().toISOString() };
  } else if (list === '/api/escalations' && ['resolve', 'delegate'].includes(action) && row.status === 'open') {
    patch = { status: action === 'resolve' ? 'resolved' : 'delegated' };
  } else if (list === '/api/my/drafts' && row.status === 'pending') {
    const status = { approve: 'approved', decline: 'declined', edit: 'edited', flag: 'flagged' }[action];
    if (!status) throw unavailable();
    patch = action === 'edit' ? { status, body: String(body.body) } : { status };
  } else throw unavailable();
  decisions[list + '/' + id] = patch;
  sessionStorage.setItem('demoDecisions', JSON.stringify(decisions));
  return { ...row, ...patch };
}
export async function api(path, { method = 'GET', body } = {}) {
  if (!role()) throw Object.assign(new Error('Sign in first.'), { status: 401 });
  if (method === 'POST') {
    const updated = simulateDecision(path, body || {});
    if (updated) return updated;
  }
  if (method === 'GET') {
    if (lists.includes(path)) return rowsFor(path);
    if (realRole() === 'manager' && path === '/api/me') return SNAP['manager /api/me'];
    if (realRole() === 'manager' && ['finance', 'pricing', 'modules', 'integrations', 'connectors', 'start', 'audit'].some((k) => path.startsWith('/api/' + k))) throw Object.assign(new Error(DEMO('You don’t have access to this.', 'No tienes acceso a esto.')), { status: 403 });
    if (path === '/api/chat') return [...SNAP[role() + ' /api/chat'], ...log];
    const lang = localStorage.getItem('lang') || 'en';
    const tries = [path, path.includes('lang=') ? path : path + (path.includes('?') ? '&' : '?') + 'lang=' + lang, strip(path), path.split('?')[0]];
    for (const t of tries) if (SNAP[role() + ' ' + t] !== undefined) return SNAP[role() + ' ' + t];
    if (path.startsWith('/api/brain/search')) return [];
    if (role() === 'staff' && /pricing|team|users|integrations|connectors|impact|start|sales|finance|forecast|strategy|infrastructure/.test(path)) throw Object.assign(new Error('You don’t have access to this.'), { status: 403 });
    return SNAP['owner ' + strip(path)] ?? [];
  }
  if (path === '/api/hr/ask') return HRASK[role() + ' ' + body.text] || { answer: DEMO('This is the demo, so Paz only answers the example questions here. In your own install she answers anything from your HR policies.', 'Esto es la demo, así que Paz solo responde aquí a las preguntas de ejemplo. En tu instalación responde a cualquier cosa con tus normas de RR. HH.'), risk: 'low', category: 'general', caseOpen: false, sources: [] };
  const selected = path.startsWith('/api/chat') && body && operations.find(a =>
    body.agent ? a.id === body.agent : a.id === String(body.text || '').trim().toLowerCase().split(/[^a-z]/)[0]);
  const receipt = selected && { agent: selected.id, by: selected.id, name: selected.name, title: selected.title, titleEs: selected.titleEs, kind: 'answer', seconds: 2, waits: null };
  if (path === '/api/chat/receipt' && selected) return receipt;
  if (path === '/api/chat/receipt') return RECEIPTS[body.text] || { agent: body.agent || 'ada', by: body.agent || 'ada', kind: 'task', seconds: 3, waits: null };
  if (path === '/api/chat') {
    const now = new Date().toISOString();
    const t0 = performance.now();
    const rc = receipt || RECEIPTS[body.text] || { agent: body.agent || 'ada', seconds: 3, waits: null };
    const replies = selected ? [{ agent: selected.id, kind: realRole() === 'owner' ? 'ans' : 'decline',
      body: realRole() === 'owner' ? DEMO('Sample review · ' + selected.example, 'Ejemplo · ' + selected.es) : DEMO('Only the owner can request this review.', 'Solo la dirección puede solicitar esta revisión.') }] : CHAT[body.text] || [{ agent: body.agent || 'ada', kind: 'ok', body: DEMO('This is the demo, so I can’t act on new requests. In your own install I’d do it, or pass it to the right agent.', 'Esto es la demo, así que no puedo actuar con peticiones nuevas. En tu instalación lo haría o se lo pasaría al agente adecuado.') }];
    const tookMs = replies[0].tookMs ?? (performance.now() - t0);
    log.push({ sender: 'user', agent_id: body.agent || replies[0].agent, body: body.text, kind: 'ans', created_at: now, meta: { receivedBy: rc.agent, by: rc.by, estimateSec: rc.seconds, waits: rc.waits } }, ...replies.map((r) => ({ sender: 'agent', agent_id: r.agent, body: r.body, kind: r.kind, created_at: now, meta: { tookMs, estimateSec: rc.seconds, waits: rc.waits } })));
    sessionStorage.setItem('demoChat', JSON.stringify(log));
    return replies;
  }
  if (path === '/api/install-check') return SNAP['owner POST /api/install-check'];
  if (path === '/api/reports') return { id: 'demo', status: 'needs_you', text: DEMO('Demo: in your install Bruno checks the connections, jobs and logs, fixes what he safely can and tells you the one step only you can do.', 'Demo: en tu instalación Bruno revisa conexiones, tareas y registros, arregla lo que puede y te dice el único paso que solo tú puedes dar.') };
  throw Object.assign(new Error(DEMO('Demo with sample data: changes aren’t saved. In your own install this works for real.', 'Demo con datos de ejemplo: los cambios no se guardan. En tu instalación funciona de verdad.')), { status: 400 });
}

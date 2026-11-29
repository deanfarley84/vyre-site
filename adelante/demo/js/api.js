import { SNAP, CHAT, RECEIPTS, HRASK } from './demo-data.js';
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
  if (path === '/api/chat/receipt') return RECEIPTS[body.text] || { agent: body.agent || 'ada', by: body.agent || 'ada', kind: 'task', seconds: 3, waits: null };
  if (path === '/api/chat') {
    const now = new Date().toISOString();
    const t0 = performance.now();
    const rc = RECEIPTS[body.text] || { agent: body.agent || 'ada', seconds: 3, waits: null };
    const replies = CHAT[body.text] || [{ agent: body.agent || 'ada', kind: 'ok', body: DEMO('This is the demo, so I can’t act on new requests. In your own install I’d do it, or pass it to the right agent.', 'Esto es la demo, así que no puedo actuar con peticiones nuevas. En tu instalación lo haría o se lo pasaría al agente adecuado.') }];
    const tookMs = replies[0].tookMs ?? (performance.now() - t0);
    log.push({ sender: 'user', agent_id: body.agent || replies[0].agent, body: body.text, kind: 'ans', created_at: now, meta: { receivedBy: rc.agent, by: rc.by, estimateSec: rc.seconds, waits: rc.waits } }, ...replies.map((r) => ({ sender: 'agent', agent_id: r.agent, body: r.body, kind: r.kind, created_at: now, meta: { tookMs, estimateSec: rc.seconds, waits: rc.waits } })));
    sessionStorage.setItem('demoChat', JSON.stringify(log));
    return replies;
  }
  if (path === '/api/install-check') return SNAP['owner POST /api/install-check'];
  if (path === '/api/reports') return { id: 'demo', status: 'needs_you', text: DEMO('Demo: in your install Bruno checks the connections, jobs and logs, fixes what he safely can and tells you the one step only you can do.', 'Demo: en tu instalación Bruno revisa conexiones, tareas y registros, arregla lo que puede y te dice el único paso que solo tú puedes dar.') };
  throw Object.assign(new Error(DEMO('Demo with sample data: changes aren’t saved. In your own install this works for real.', 'Demo con datos de ejemplo: los cambios no se guardan. En tu instalación funciona de verdad.')), { status: 400 });
}

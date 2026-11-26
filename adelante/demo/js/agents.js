// Agents are always named with their job role: "Marco (Sales manager)". Loaded once after sign-in.
import { i18n } from './i18n.js';

let AG = {};
export function setAgents(list) { AG = Object.fromEntries((list || []).map((a) => [a.id, a])); i18n.post = roleify; }
const byName = (n) => Object.values(AG).find((a) => a.name === n);
const titleOf = (a) => (i18n.lang === 'es' ? a.titleEs : a.title);

// Accepts an id ('marco') or a name ('Marco'). Unknown values come back unchanged.
export function agentLabel(v) {
  if (!v) return '';
  const a = AG[v] || AG[String(v).toLowerCase()] || byName(v);
  return a ? `${a.name} (${titleOf(a)})` : String(v);
}

// Adds the role after the first mention of each agent's name in a piece of text (written by an agent or the
// system). Skips place names such as "Costa del Sol", names that already have a role, and lower-case words.
export function roleify(text) {
  if (!text) return text || '';
  let out = String(text);
  for (const a of Object.values(AG)) {
    const re = new RegExp(`(^|[^\\p{L}])(${a.name})(?![\\p{L}]|\\s*\\(|\\s*·|\\s*,\\s*${titleOf(a)})`, 'u');
    const m = re.exec(out);
    if (!m) continue;
    const before = out.slice(Math.max(0, m.index - 4), m.index + m[1].length).toLowerCase();
    if (/\b(del|de|la|el)\s$/.test(before)) continue;
    const at = m.index + m[1].length + m[2].length;
    out = out.slice(0, at) + ` (${titleOf(a)})` + out.slice(at);
  }
  return out;
}

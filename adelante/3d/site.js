// Interactive 3D views on the public Adelante page. Uses the same engines as the Adelante OS portal,
// fed with a snapshot of the fictional demo business. No network calls, no tracking.
import { mountOffice } from './office.js';
import { mountScene, C3 } from './scene3d.js';
import { DATA } from './data.js';

const AREA = { management: C3.green, service: C3.blue, sales: C3.terra, marketing: C3.olive, finance: C3.mid, operations: '#7C8C6E', people: '#8A6F4D', platform: '#3E6A78' };
const ROLE = Object.fromEntries(DATA.office.agents.map((a) => [a.id, a.title]));
const label = (id, name) => `${name || id} · ${ROLE[id] || ''}`;
const eur = (v) => '€' + Math.round(v).toLocaleString('en-GB');
const JOB = {
  atlas: "Checks which approved emails have a send receipt and flags missing evidence.",
  eva: "Spots blank recipients, incomplete replies and unfilled template fields.",
  nora: "Finds leads that share an email address or phone number.",
  hugo: "Surfaces overdue tasks and commitments due in the next 24 hours.",
  alba: "Flags missing consent records and leads due for a retention review.",
  max: "Tracks monthly AI usage and flags when estimated spend reaches your budget.",
  elena: "Checks registered contract dates and calculates when notice is due.",
  vera: "Finds repeated edits or rejections and suggests which templates to review.",
  ada: 'Writes your morning brief and keeps every agent on task.', mara: 'Turns sales, stock and finance into plain-English reports.', teo: 'Keeps the company brain up to date: prices, policies, know-how.',
  sol: 'Answers customer questions on WhatsApp, email and web, day and night.', luz: 'Takes bookings, confirms them and fills cancellations.', marco: 'Runs the pipeline and makes sure no deal goes quiet.',
  vega: 'Replies to new enquiries in minutes and books the next step.', nico: 'Drafts posts, reviews and campaigns for you to approve.', clara: 'Watches cash, margins and forecasts.',
  rafa: 'Checks card fees and supplier invoices against what you agreed, and drafts the claim.', iris: 'Sorts the inbox and files invoices.', leo: 'Keeps rotas, stock and suppliers in order.',
  bruno: 'Keeps every connection healthy and fixes faults.', paz: 'Onboards staff and handles holiday requests.'
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function scenePicker(panel, title, choices) {
  let field = panel.parentNode.querySelector('.scene-picker');
  if (!field) {
    field = document.createElement('label');
    field.className = 'scene-picker';
    panel.before(field);
  }
  const select = document.createElement('select');
  select.add(new Option('Overview', ''));
  choices.forEach(({ value, text }) => select.add(new Option(text, value)));
  field.replaceChildren(title, select);
  return select;
}

function officeView(canvas, panel) {
  const tip = (a) => `<b>${a.name} · ${a.title}</b><span>${JOB[a.id] || ''}</span><span>${Math.round((a.minutesToday || 0) / 6) / 10} h of work handled today. Anything that leaves the business waits for a person to approve it.</span>`;
  const desks = DATA.office.agents.map((a) => ({ value: a.id, text: label(a.id, a.name) }));
  const select = scenePicker(panel, 'Choose a desk', desks);
  const show = (h) => {
    const a = h && h.type === 'agent' && DATA.office.agents.find((x) => x.id === h.id);
    const system = h?.type === 'system' && DATA.office.systems.find((s) => s.id === h.id);
    select.value = a?.id || '';
    panel.innerHTML = a ? tip(a) : system ? `<b>${system.name}</b><span>Sample connection status: ${system.status}</span>` : defaultPanel.office;
  };
  const view = mountOffice(canvas, DATA.office, { reducedMotion: reduced, onSelect: show });
  select.onchange = () => { view.select(select.value); show({ type: 'agent', id: select.value }); };
  return view;
}

function systemsView(canvas, panel) {
  const d = DATA.infra;
  const STATUS = { connected: C3.ok, error: C3.bad, off: C3.idle, pending: C3.warn };
  const build = () => {
    const items = [], links = [];
    const core = [{ id: 'core:brain', x: 0, y: -2.2 }, { id: 'core:audit', x: -2, y: 1.4 }, { id: 'core:ledger', x: 2, y: 1.4 }];
    d.core.forEach((c, i) => items.push({ kind: 'disc', id: core[i].id, x: core[i].x, y: core[i].y, w: 2.6, h: 1.4, color: i === 0 ? C3.green : i === 1 ? C3.ink : C3.mid, label: c.name, always: true }));
    const agents = d.agents.filter((a) => a.enabled), maxA = Math.max(1, ...agents.map((a) => a.actions24h)), pos = {};
    agents.forEach((a, i) => {
      const t = (i / agents.length) * Math.PI * 2, R = 10;
      pos[a.id] = [Math.cos(t) * R, Math.sin(t) * R];
      items.push({ kind: 'box', id: 'agent:' + a.id, x: pos[a.id][0], y: pos[a.id][1], w: 1.6, d: 1.6, h: 0.6 + (a.actions24h / maxA) * 3.2, color: AREA[a.area] || C3.mid, label: label(a.id, a.name), sub: `${a.actions24h} actions in 24 h`, glow: a.actions24h ? C3.ok : null });
      links.push({ from: [pos[a.id][0], pos[a.id][1], 0.4], to: [core[2].x, core[2].y, 1.2], color: 'rgba(64,86,52,.22)', width: 1, packets: a.actions24h ? 1 : 0, speed: 0.15 + (a.actions24h / maxA) * 0.25, packetColor: C3.ok });
    });
    d.systems.forEach((sy, i) => {
      const t = (i / d.systems.length) * Math.PI * 2 + 0.2, R = 19, x = Math.cos(t) * R, y = Math.sin(t) * R;
      items.push({ kind: 'box', id: 'system:' + sy.id, x, y, w: 2.4, d: 2.4, h: 2.4, color: sy.finance ? '#DCE5D2' : C3.card, label: sy.name, sub: sy.finance ? 'Finance: read-only' : 'Connected by secure API', glow: STATUS.connected, always: true });
      const a = pos[sy.agent];
      if (a) links.push({ from: [x, y, 1], to: [a[0], a[1], 0.6], color: C3.green, width: 2, packets: 2, speed: 0.22, packetColor: sy.finance ? C3.blue : C3.green, reverse: !sy.write || !sy.write.length });
    });
    return { items, links, floor: { w: 46, d: 46, grid: 4, color: '#F6F8F1' } };
  };
  return mountScene(canvas, build, { span: 60, reducedMotion: reduced, onSelect: (h) => {
    if (!h) { panel.innerHTML = defaultPanel.systems; return; }
    const [type, key] = h.id.split(':');
    if (type === 'system') { const s = d.systems.find((x) => x.id === key); panel.innerHTML = `<b>${s.name}</b>${s.examples ? `<span>${s.examples}</span>` : ''}<span>Reads: ${s.read.join(', ') || 'nothing'}</span><span>Writes: ${s.write.join(', ') || 'nothing, read-only'}</span><span>Looked after by ${label(s.agent, DATA.office.agents.find((a) => a.id === s.agent)?.name)}</span>`; }
    else if (type === 'agent') { const a = d.agents.find((x) => x.id === key); panel.innerHTML = `<b>${label(a.id, a.name)}</b><span>${a.actions24h} actions in the last 24 hours, every one logged.</span>`; }
    else panel.innerHTML = { brain: '<b>Company brain</b><span>Your prices, policies and know-how. Every agent reads from it.</span>', audit: '<b>Audit trail</b><span>Every action, by a person or an agent, in a tamper-evident chain.</span>', ledger: '<b>Time and value ledger</b><span>Minutes saved and revenue, recorded per action.</span>' }[key];
  } });
}

function brainView(canvas, panel) {
  const g = DATA.brain, COL = { business: C3.green, clients: C3.terra, people: '#8A6F4D', playbooks: C3.olive, policies: C3.blue, suppliers: '#7C8C6E', finance: C3.mid, runbooks: '#3E6A78', unresolved: C3.idle };
  const NAME = { business: 'Business', clients: 'Clients', people: 'People', playbooks: 'Playbooks', policies: 'Policies', suppliers: 'Suppliers', finance: 'Finance', runbooks: 'Runbooks', unresolved: 'Still to write' };
  const shelves = g.shelves.filter((s) => s.notes), pos = {}, centre = {}, R = 7 + shelves.length * 1.3, RA = R + 9;
  shelves.forEach((sh, i) => {
    const t = (i / shelves.length) * Math.PI * 2 - Math.PI / 2, cx = Math.cos(t) * R, cy = Math.sin(t) * R; centre[sh.id] = [cx, cy];
    const list = g.notes.filter((n) => n.shelf === sh.id), rr = list.length > 1 ? 1.3 + list.length * 0.32 : 0;
    list.forEach((n, j) => { const u = (j / list.length) * Math.PI * 2; pos[n.id] = [cx + Math.cos(u) * rr, cy + Math.sin(u) * rr]; });
  });
  const readers = {}; shelves.forEach((sh) => sh.readers.forEach((a) => { (readers[a] = readers[a] || []).push(sh.id); }));
  const apos = {}; Object.keys(readers).forEach((a, i) => { const angs = readers[a].map((s) => Math.atan2(centre[s][1], centre[s][0])); const t = Math.atan2(angs.reduce((x, v) => x + Math.sin(v), 0), angs.reduce((x, v) => x + Math.cos(v), 0)) + (i % 2 ? 0.12 : -0.12) * (i % 3); apos[a] = [Math.cos(t) * RA, Math.sin(t) * RA]; });
  let sel = null;
  const near = () => sel ? new Set(g.edges.filter((e) => e.from === sel || e.to === sel).flatMap((e) => [e.from, e.to])) : null;
  const build = () => {
    const items = [], links = [], texts = [], nb = near();
    shelves.forEach((sh) => {
      const n = g.notes.filter((x) => x.shelf === sh.id).length, [cx, cy] = centre[sh.id], d = Math.hypot(cx, cy) || 1, off = 3.6 + n * 0.5;
      items.push({ kind: 'disc', id: 'shelf:' + sh.id, x: cx, y: cy, w: 3.4 + n * 0.75, h: 0.35, color: C3.pale });
      texts.push({ x: cx + (cx / d) * off, y: cy + (cy / d) * off, text: `${NAME[sh.id] || sh.id} · ${n}`, bold: true, color: C3.ink });
    });
    g.notes.forEach((n) => { const [x, y] = pos[n.id], dim = nb && !nb.has(n.id);
      items.push(n.unresolved ? { kind: 'disc', id: 'note:' + n.id, x, y, z0: 0.35, w: 0.9, h: 0.25, color: C3.idle, label: n.title, sub: 'Mentioned, no note yet' }
        : { kind: 'box', id: 'note:' + n.id, x, y, z0: 0.35, w: 0.7, d: 1, h: 0.9 + Math.min(3.2, n.size / 90), color: dim ? '#E4E8DD' : COL[n.shelf] || C3.mid, label: n.title, sub: n.source || '', always: nb && nb.has(n.id) }); });
    g.edges.forEach((e) => { const a = pos[e.from], b = pos[e.to]; if (!a || !b) return; const on = !nb || e.from === sel || e.to === sel;
      links.push({ from: [a[0], a[1], 1.4], to: [b[0], b[1], 1.4], color: on ? (e.kind === 'link' ? 'rgba(64,86,52,.75)' : 'rgba(31,78,121,.45)') : 'rgba(205,213,193,.35)', width: on && e.kind === 'link' ? 2 : 1, dashed: e.kind === 'tag', packets: on && nb ? 1 : 0, speed: 0.2, packetColor: C3.ok }); });
    Object.keys(readers).forEach((a) => { const ag = DATA.office.agents.find((x) => x.id === a) || { area: 'management', name: a };
      items.push({ kind: 'box', id: 'agent:' + a, x: apos[a][0], y: apos[a][1], w: 1.3, d: 1.3, h: 1.6, color: AREA[ag.area] || C3.mid, label: label(a, ag.name) });
      readers[a].forEach((sh) => links.push({ from: [apos[a][0], apos[a][1], 1], to: [centre[sh][0], centre[sh][1], 0.6], color: 'rgba(31,78,121,.14)', width: 1, packets: nb ? 0 : 1, speed: 0.12, packetColor: C3.blue, reverse: true })); });
    return { items, links, floor: { w: RA * 2 + 6, d: RA * 2 + 6, grid: 4, color: '#F6F8F1', texts } };
  };
  let view = null;
  view = mountScene(canvas, build, { span: RA * 2.75, startAngle: 0.5, reducedMotion: reduced, onSelect: (h) => {
    const [type, key] = h ? [h.id.split(':')[0], h.id.slice(h.id.indexOf(':') + 1)] : [];
    sel = type === 'note' ? key : null; view.update();
    if (type === 'note') { const n = g.notes.find((x) => x.id === key); const links2 = [...(near() || [])].filter((x) => x !== key).map((x) => g.notes.find((y) => y.id === x)?.title).filter(Boolean);
      panel.innerHTML = `<b>${n.title}</b><span>${n.unresolved ? 'Mentioned in other notes but not written yet: the brain shows you the gaps.' : (n.excerpt || '')}</span>${links2.length ? `<span>Connected to: ${links2.join(', ')}</span>` : ''}`; }
    else if (type === 'agent') panel.innerHTML = `<b>${label(key, DATA.office.agents.find((x) => x.id === key)?.name)}</b><span>Reads from: ${(readers[key] || []).map((x) => NAME[x]).join(', ')}. Answers cite the note they came from.</span>`;
    else if (type === 'shelf') panel.innerHTML = `<b>${NAME[key]}</b><span>${g.notes.filter((n) => n.shelf === key).map((n) => n.title).join(', ')}</span>`;
    else panel.innerHTML = defaultPanel.brain;
  } });
  return view;
}

function savingsView(canvas, panel) {
  // One tower per agent, ranked in two rows of 7, each with its euros and hours on top. "By week" shows 6 towers.
  const d = DATA.weekly;
  const wl = (w) => new Date(w).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const sum = (cells) => cells.reduce((t, c) => ({ h: t.h + c.hours, e: t.e + c.eur }), { h: 0, e: 0 });
  const agents = d.agents.map((a, i) => ({ ...a, cells: d.cells[i], tot: sum(d.cells[i]) }));
  const weeks = d.weeks.map((w, j) => ({ w, j, tot: sum(d.cells.map((r) => r[j])) })).filter((w, k, all) => k >= all.findIndex((x) => x.tot.h > 0));
  const fig = (t) => `${eur(t.e)} · ${Math.round(t.h)} h`;
  let by = 'agents', view = null;
  const build = () => {
    const items = [];
    if (by === 'agents') {
      const ranked = [...agents].sort((a, b) => b.tot.e - a.tot.e), max = Math.max(1, ranked[0].tot.e), half = Math.ceil(ranked.length / 2), sx = 4.6;
      ranked.forEach((a, k) => {
        const row = k < half ? 0 : 1, col = row ? k - half : k, cols = row ? ranked.length - half : half;
        items.push({ kind: 'box', id: 'agent:' + a.id, x: (col - (cols - 1) / 2) * sx, y: row ? 4.2 : -4.2, w: 2.6, d: 2.6, h: 0.3 + (a.tot.e / max) * 7, color: AREA[a.area] || C3.mid, label: label(a.id, a.name), sub: fig(a.tot), always: true });
      });
      return { items, floor: { w: half * sx + 4, d: 20, color: '#F6F8F1' } };
    }
    const max = Math.max(1, ...weeks.map((w) => w.tot.e)), sx = 4.4;
    weeks.forEach((w, k) => items.push({ kind: 'box', id: 'week:' + w.j, x: (k - (weeks.length - 1) / 2) * sx, y: 0, w: 3, d: 3, h: 0.3 + (w.tot.e / max) * 7, color: k === weeks.length - 1 ? C3.olive : C3.green, label: `w/c ${wl(w.w)}`, sub: fig(w.tot), always: true }));
    return { items, floor: { w: weeks.length * sx + 4, d: 12, color: '#F6F8F1' } };
  };
  const toggle = () => `<div class="ctl seg"><button data-by="agents" class="${by === 'agents' ? 'on' : ''}">By agent</button><button data-by="weeks" class="${by === 'weeks' ? 'on' : ''}">By week</button></div>`;
  const bars = (rows) => rows.map((r) => `<div class="mb"><span>${r[0]}</span><b>${r[1]}</b><i style="width:${Math.max(2, r[2])}%"></i></div>`).join('');
  const show = (id) => {
    let body = defaultPanel.savings;
    if (id && id.startsWith('agent:')) {
      const a = agents.find((x) => x.id === id.slice(6)), mx = Math.max(1, ...a.cells.map((c) => c.eur));
      body = `<b>${label(a.id, a.name)}</b><span>${fig(a.tot)} across ${weeks.length} active weeks</span>${bars(weeks.map(({ w, j }) => [`w/c ${wl(w)}`, `${eur(a.cells[j].eur)} · ${a.cells[j].hours.toFixed(1)} h`, (a.cells[j].eur / mx) * 100]))}`;
    } else if (id && id.startsWith('week:')) {
      const j = Number(id.slice(5)), w = weeks.find((x) => x.j === j), top = d.agents.map((a, i) => ({ a, c: d.cells[i][j] })).sort((x, y) => y.c.eur - x.c.eur).slice(0, 5), mx = Math.max(1, top[0].c.eur);
      body = `<b>Week of ${wl(w.w)}: ${fig(w.tot)}</b><span>Top 5 agents that week</span>${bars(top.map((x) => [label(x.a.id, x.a.name), eur(x.c.eur), (x.c.eur / mx) * 100]))}`;
    }
    const choices = by === 'agents'
      ? agents.map((a) => ({ value: 'agent:' + a.id, text: label(a.id, a.name) }))
      : weeks.map((w) => ({ value: 'week:' + w.j, text: 'Week of ' + wl(w.w) }));
    const select = scenePicker(panel, by === 'agents' ? 'Choose an agent' : 'Choose a week', choices);
    select.value = id || '';
    select.onchange = () => { view.select(select.value); show(select.value); panel.parentNode.querySelector('.scene-picker select').focus(); };
    panel.innerHTML = toggle() + body;
    panel.querySelectorAll('[data-by]').forEach((b) => b.addEventListener('click', () => { if (by === b.dataset.by) return; by = b.dataset.by; const old = canvas; canvas = old.cloneNode(false); old.replaceWith(canvas); view.destroy(); view = mount(); outer.view = view; show(null); }));
  };
  const outer = {};
  const mount = () => mountScene(canvas, build, { span: by === 'agents' ? 44 : 34, startAngle: -0.6, reducedMotion: reduced, onSelect: (h) => show(h ? h.id : null) });
  view = mount(); outer.view = view;
  show(null);
  // The page's controls call these, so they always reach the current view.
  return { destroy: () => outer.view.destroy(), rotate: (v) => outer.view.rotate(v), zoomBy: (v) => outer.view.zoomBy(v), reset: () => outer.view.reset() };
}

const tot = DATA.weekly.cells.flat().reduce((t, c) => ({ h: t.h + c.hours, e: t.e + c.eur }), { h: 0, e: 0 });
const wkTot = DATA.weekly.weeks.map((w, j) => DATA.weekly.cells.reduce((t, r) => t + r[j].hours, 0));
const liveWeeks = Math.max(1, wkTot.length - Math.max(0, wkTot.findIndex((h) => h > 0)));
const defaultPanel = {
  office: '<b>The office, live</b><span>Each room is a job area. Each desk is an agent with a job title. Packets are hand-offs between them.</span><span>Your staff manage the agents in their area and approve their work; only exceptions reach management.</span><span>Tap a desk to see what that agent is doing.</span>',
  brain: `<b>The company brain: ${DATA.brain.stats.notes} notes, ${DATA.brain.stats.links} links</b><span>Your prices, policies, clients and suppliers as one library. Each island is a shelf, each book a note, and the lines are links between them, like Obsidian.</span><span>Agents round the edge read from the shelves they use. Tap a book to see what it connects to.</span>`,
  systems: '<b>Your tools, connected</b><span>Your existing systems sit on the outside: email, WhatsApp, calendar, CRM, accounting, payments, your booking system, hotel PMS and ERP. Agents sit in the middle, with the company brain and audit trail at the centre.</span><span>Blue packets are finance data: read-only.</span>',
  savings: `<b>${Math.round(tot.h)} modelled hours, worth ${eur(tot.e)}, across ${liveWeeks} active weeks</b><span>That is about ${Math.round(tot.h / liveWeeks)} hours and ${eur(tot.e / liveWeeks)} a week, ${(tot.h / 40).toFixed(1)} full-time working weeks in total.</span><span>Each tower represents one agent. Taller towers represent more staff time in euros. Tap a tower or choose an agent to see the weekly breakdown.</span><span>Fictional demo data from a modelled hospitality business.</span>`
};
const VIEWS = { office: officeView, brain: brainView, systems: systemsView, savings: savingsView };

export function init(root) {
  const panel = root.querySelector('[data-panel]');
  let view = null, current = null;
  const show = (name) => {
    if (name === current) return; current = name;
    if (view && view.destroy) view.destroy();
    // A fresh canvas each time, so the previous view's listeners go with the old one.
    const old = root.querySelector('canvas'), canvas = old.cloneNode(false); old.replaceWith(canvas);
    root.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === name)));
    panel.parentNode.querySelector('.scene-picker')?.remove();
    panel.innerHTML = defaultPanel[name];
    view = VIEWS[name](canvas, panel);
  };
  root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
  root.querySelectorAll('[data-ctl]').forEach((b) => b.addEventListener('click', () => {
    if (!view) return; const [k, v] = b.dataset.ctl.split(':');
    if (k === 'rot' && view.rotate) view.rotate(Number(v)); if (k === 'zoom' && view.zoomBy) view.zoomBy(Number(v)); if (k === 'reset' && view.reset) view.reset();
  }));
  // Start only when the section scrolls into view, so the page stays fast.
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); show('office'); } }, { rootMargin: '200px' });
  io.observe(root);
}

const el = document.getElementById('see-it');
if (el) init(el);

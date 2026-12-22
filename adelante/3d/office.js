// The 3D office: an isometric, rotatable view of the business. Each job area is a room, each agent sits at a desk,
// hand-offs travel between rooms as packets, and connected systems stand outside as buildings.
// Plain canvas 2D with our own projection: no libraries, works under the strict content security policy.

const C = {
  ink: '#303F2E', green: '#405634', mid: '#526A42', leaf: '#CADCB9', pale: '#E6EDDC', mist: '#EEF3E6', card: '#FFFEF8', line: '#CDD5C1',
  ok: '#3F7D4E', warn: '#B7791F', bad: '#B23A26', idle: '#9AA592', blue: '#1F4E79', terra: '#B5532F', olive: '#5B6B3A', sand: '#DCD2BF'
};
// Room floor tints: calm greens, with the logo colours as small accents on each room's sign.
const ROOM_STYLE = {
  management: { floor: '#E9F0E1', accent: C.green }, service: { floor: '#EEF2E6', accent: C.blue }, sales: { floor: '#F3EFE4', accent: C.terra },
  marketing: { floor: '#F1F0E6', accent: C.olive }, finance: { floor: '#EAF0E8', accent: C.mid }, operations: { floor: '#EFEFE6', accent: C.olive },
  people: { floor: '#F3EEE6', accent: C.terra }, platform: { floor: '#E6ECEC', accent: C.blue }
};
const LAYOUT = [['management', 'service', 'sales', 'marketing'], ['finance', 'operations', 'people', 'platform']];
const RW = 10, RD = 8, GAP = 1.2, CORR = 3.4, WALL = 1.9;

export function mountOffice(canvas, data, { lang = 'en', onSelect, reducedMotion = false } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  let angle = 0, targetAngle = 0, zoom = 1, panX = 0, panY = 0;
  let hover = null, selected = null, raf = 0, t0 = performance.now(), D = data;
  const world = { rooms: {}, agents: {}, systems: [] };

  function layout() {
    world.rooms = {}; world.agents = {}; world.systems = [];
    const cols = LAYOUT[0].length;
    const totalW = cols * RW + (cols - 1) * GAP, totalD = 2 * RD + CORR;
    LAYOUT.forEach((row, r) => row.forEach((id, c) => {
      const x = c * (RW + GAP) - totalW / 2, y = r * (RD + CORR) - totalD / 2;
      world.rooms[id] = { id, x, y, w: RW, d: RD, row: r };
    }));
    for (const room of Object.values(world.rooms)) {
      const list = D.agents.filter((a) => a.area === room.id);
      list.forEach((a, i) => {
        const perRow = Math.min(3, list.length), rowI = Math.floor(i / 3), colI = i % 3;
        const n = rowI === Math.floor((list.length - 1) / 3) ? list.length - rowI * 3 : perRow;
        const fx = (colI + 1) / (n + 1), fy = list.length > 3 ? 0.55 + (rowI - (Math.ceil(list.length / 3) - 1) / 2) * 0.28 : 0.55;
        world.agents[a.id] = { ...a, x: room.x + fx * room.w, y: room.y + fy * room.d, room: room.id, seed: i * 1.7 + room.x, };
      });
    }
    // Systems stand on a ring just outside the building's walls, spread evenly around it.
    const hw = totalW / 2 + 4.5, hd = totalD / 2 + 4.5, per = 4 * (hw + hd);
    D.systems.forEach((sy, i) => {
      let u = ((i + 0.5) / Math.max(D.systems.length, 1)) * per, x, y;
      if (u < 2 * hw) { x = -hw + u; y = -hd; } else if ((u -= 2 * hw) < 2 * hd) { x = hw; y = -hd + u; } else if ((u -= 2 * hd) < 2 * hw) { x = hw - u; y = hd; } else { u -= 2 * hw; x = -hw; y = hd - u; }
      world.systems.push({ ...sy, x, y });
    });
    const R = hw;
    (D.sites || []).forEach((site, i) => world.systems.push({ id: 'site' + i, name: site.name || site, status: 'site', agent: 'ada', x: -R * 1.05 - 4, y: -6 + i * 7, site: true }));
  }

  // ---------- projection ----------
  const rot = (x, y) => { const c = Math.cos(angle), s = Math.sin(angle); return [x * c - y * s, x * s + y * c]; };
  const scale = () => Math.min((W - 20) / 74, (H - 32) / 44) * zoom;
  function P(x, y, z = 0) {
    const [rx, ry] = rot(x, y), k = scale();
    return [W / 2 + panX + (rx - ry) * 0.866 * k, H / 2 + panY + (rx + ry) * 0.5 * k - z * k];
  }
  const depth = (x, y) => { const [rx, ry] = rot(x, y); return rx + ry; };

  function poly(pts, fill, stroke, lw = 1) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f))); return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`; };

  // A box: side faces sorted far-to-near, then the top.
  function box(x, y, w, d, h, color, z0 = 0) {
    const c = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
    const faces = [];
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4];
      faces.push({ dep: depth((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), pts: [P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z0 + h), P(a[0], a[1], z0 + h)], f: i % 2 ? 0.86 : 0.76 });
    }
    faces.sort((p, q) => p.dep - q.dep).forEach((fc) => poly(fc.pts, shade(color, fc.f), 'rgba(48,63,46,.12)'));
    poly(c.map(([px, py]) => P(px, py, z0 + h)), color, 'rgba(48,63,46,.15)');
  }

  // ---------- scene ----------
  function drawFloor() {
    const all = Object.values(world.rooms);
    const minX = Math.min(...all.map((r) => r.x)) - 1.5, maxX = Math.max(...all.map((r) => r.x + r.w)) + 1.5;
    const minY = Math.min(...all.map((r) => r.y)) - 1.5, maxY = Math.max(...all.map((r) => r.y + r.d)) + 1.5;
    // Soft drop shadow, then the building slab.
    ctx.save(); ctx.filter = 'blur(14px)';
    poly([P(minX + 1, minY + 1.5, -0.6), P(maxX + 1, minY + 1.5, -0.6), P(maxX + 1, maxY + 1.5, -0.6), P(minX + 1, maxY + 1.5, -0.6)], 'rgba(48,63,46,.18)');
    ctx.restore();
    box(minX, minY, maxX - minX, maxY - minY, 0.8, '#F4F6EE', -0.8);
    // Corridor.
    const r0 = world.rooms.management, r1 = world.rooms.finance;
    poly([P(minX + 0.6, r0.y + RD + 0.3), P(maxX - 0.6, r0.y + RD + 0.3), P(maxX - 0.6, r1.y - 0.3), P(minX + 0.6, r1.y - 0.3)], '#EBF0E2');
    const cy = r0.y + RD + CORR / 2;
    poly([P(minX + 2, cy - 0.45), P(maxX - 2, cy - 0.45), P(maxX - 2, cy + 0.45), P(minX + 2, cy + 0.45)], 'rgba(202,220,185,.55)');
  }

  // Furniture helpers.
  function plant(x, y) {
    box(x - 0.32, y - 0.32, 0.64, 0.64, 0.55, '#C9B596');
    const k = scale();
    [[0, 0, 1.25, 0.5, '#5E7F4A'], [-0.18, 0.1, 1.05, 0.38, '#4C6A3B'], [0.2, -0.08, 1.1, 0.36, '#6E9157'], [0, 0, 1.55, 0.32, '#7FA266']].forEach(([dx, dy, z, r, c]) => {
      const [px, py] = P(x + dx, y + dy, z); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(px, py, r * k, 0, Math.PI * 2); ctx.fill();
    });
  }
  function chair(x, y, col) {
    box(x - 0.42, y - 0.35, 0.84, 0.7, 0.42, col);
    box(x - 0.42, y + 0.25, 0.84, 0.12, 1.05, shade(col.startsWith('#') ? col : '#55644E', 0.9));
  }

  function roomItems(items, tNow) {
    for (const r of Object.values(world.rooms)) {
      const st = ROOM_STYLE[r.id];
      items.push({ dep: -1e6 + depth(r.x + r.w / 2, r.y + r.d / 2), draw: () => {
        poly([P(r.x, r.y), P(r.x + r.w, r.y), P(r.x + r.w, r.y + r.d), P(r.x, r.y + r.d)], st.floor, C.line, 1.2);
        // Floorboards, faint.
        ctx.strokeStyle = 'rgba(120,100,70,.07)'; ctx.lineWidth = 1;
        for (let i = 0.8; i < r.d; i += 0.8) { const a = P(r.x, r.y + i), b = P(r.x + r.w, r.y + i); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
        // A rug under the desks, in the room's accent colour.
        ctx.globalAlpha = 0.13;
        poly([P(r.x + 0.9, r.y + 1.4), P(r.x + r.w - 0.9, r.y + 1.4), P(r.x + r.w - 0.9, r.y + r.d - 1.3), P(r.x + 0.9, r.y + r.d - 1.3)], st.accent);
        ctx.globalAlpha = 1;
      } });
      // Plants in the two back corners.
      [[r.x + 0.75, r.y + 0.75], [r.x + r.w - 0.75, r.y + 0.75]].forEach(([px, py]) => items.push({ dep: depth(px, py), draw: () => plant(px, py) }));
      // Low glass walls on the two sides furthest from the camera, so the room reads as a room from any angle.
      const sides = [[[r.x, r.y], [r.x + r.w, r.y]], [[r.x + r.w, r.y], [r.x + r.w, r.y + r.d]], [[r.x + r.w, r.y + r.d], [r.x, r.y + r.d]], [[r.x, r.y + r.d], [r.x, r.y]]];
      sides.map((s) => ({ s, dep: depth((s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2) })).sort((a, b) => a.dep - b.dep).slice(0, 2).forEach(({ s, dep }) => {
        items.push({ dep: dep - 50, draw: () => {
          poly([P(s[0][0], s[0][1]), P(s[1][0], s[1][1]), P(s[1][0], s[1][1], WALL), P(s[0][0], s[0][1], WALL)], 'rgba(232,241,246,.62)', 'rgba(48,63,46,.22)');
          const len = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]), n = Math.round(len / 1.6);
          ctx.strokeStyle = 'rgba(48,63,46,.16)'; ctx.lineWidth = 1;
          for (let i = 1; i < n; i++) { const u = i / n, x = s[0][0] + (s[1][0] - s[0][0]) * u, y = s[0][1] + (s[1][1] - s[0][1]) * u; const p = P(x, y, 0.35), q = P(x, y, WALL); ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.stroke(); }
          const sa = P(s[0][0], s[0][1], 0.35), sb = P(s[1][0], s[1][1], 0.35); ctx.beginPath(); ctx.moveTo(...sa); ctx.lineTo(...sb); ctx.stroke();
          const a = P(s[0][0], s[0][1], WALL), b = P(s[1][0], s[1][1], WALL);
          ctx.strokeStyle = st.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
        } });
      });
      // Room sign, in screen space so it always reads.
      items.push({ dep: 1e6 - 10, draw: () => {
        if (W < 600) return;
        const [sx, sy] = P(r.x + r.w / 2, r.y + r.d - 0.7, 0.05);
        const name = lang === 'es' ? D.rooms.find((x) => x.id === r.id).es : D.rooms.find((x) => x.id === r.id).en;
        const agents = D.agents.filter((a) => a.area === r.id);
        const errs = agents.filter((a) => a.status === 'error').length;
        ctx.font = '600 12px "Instrument Sans", sans-serif';
        const tw = ctx.measureText(name).width + 22;
        ctx.fillStyle = 'rgba(255,254,248,.95)'; roundRect(sx - tw / 2, sy - 11, tw, 22, [11, 3, 11, 3]); ctx.fill();
        ctx.strokeStyle = errs ? C.bad : st.accent; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(name, sx, sy + 0.5);
      } });
    }
  }

  function roundRect(x, y, w, h, r) {
    const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r];
    ctx.beginPath(); ctx.moveTo(x + a, y); ctx.lineTo(x + w - b, y); ctx.quadraticCurveTo(x + w, y, x + w, y + b); ctx.lineTo(x + w, y + h - c);
    ctx.quadraticCurveTo(x + w, y + h, x + w - c, y + h); ctx.lineTo(x + d, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - d); ctx.lineTo(x, y + a); ctx.quadraticCurveTo(x, y, x + a, y); ctx.closePath();
  }

  function agentItems(items, tNow) {
    for (const a of Object.values(world.agents)) {
      const dep = depth(a.x, a.y);
      // Desk and monitor.
      items.push({ dep: dep - 0.6, draw: () => {
        box(a.x - 1.3, a.y - 1.55, 2.6, 1.0, 0.8, a.enabled ? '#D8CDB6' : '#E4E1D8');
        const glow = a.status === 'working' && !reducedMotion ? 0.55 + 0.45 * Math.sin(tNow / 350 + a.seed) : a.status === 'working' ? 0.8 : 0.25;
        box(a.x - 0.55, a.y - 1.35, 1.1, 0.14, 0.75, a.status === 'error' ? '#5A2A22' : '#2E3A2C', 0.8);
        const [mx, my] = P(a.x, a.y - 1.2, 1.2);
        ctx.fillStyle = a.status === 'error' ? `rgba(178,58,38,${0.5 + 0.5 * glow})` : `rgba(202,220,185,${glow})`;
        ctx.beginPath(); ctx.ellipse(mx, my, 6 * zoom, 3.4 * zoom, 0, 0, Math.PI * 2); ctx.fill();
      } });
      // Chair behind the agent.
      items.push({ dep: dep - 0.05, draw: () => chair(a.x, a.y + 0.35, a.enabled ? '#59684F' : '#B8BDB0') });
      // The agent.
      items.push({ dep, draw: () => {
        const bob = a.status === 'working' && !reducedMotion ? Math.sin(tNow / 260 + a.seed) * 0.06 : 0;
        const [fx, fy] = P(a.x, a.y, 0);
        const k = scale();
        // Shadow and status ring on the floor.
        ctx.fillStyle = 'rgba(48,63,46,.18)'; ctx.beginPath(); ctx.ellipse(fx, fy, 0.95 * k * 0.866, 0.95 * k * 0.5, 0, 0, Math.PI * 2); ctx.fill();
        const ring = a.status === 'error' ? C.bad : a.status === 'working' ? C.ok : C.idle;
        const pulse = a.status === 'error' && !reducedMotion ? 1 + 0.25 * Math.sin(tNow / 220) : 1;
        ctx.strokeStyle = ring; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(fx, fy, 1.2 * k * 0.866 * pulse, 1.2 * k * 0.5 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
        // Body: a rounded capsule; head: a circle. Muted when the agent is switched off.
        const [bx, by] = P(a.x, a.y, 0.15 + bob), [hx, hy] = P(a.x, a.y, 2.1 + bob);
        const bw = 0.85 * k, bh = by - hy - 0.4 * k;
        ctx.fillStyle = a.enabled ? (a.id === selected ? C.green : C.ink) : '#A9B3A2';
        roundRect(bx - bw / 2, hy + 0.4 * k, bw, bh, [bw / 2, bw / 2, 4, 4]); ctx.fill();
        ctx.fillStyle = a.enabled ? '#F2E6D6' : '#DDD8CE'; ctx.beginPath(); ctx.arc(hx, hy, 0.46 * k, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(48,63,46,.35)'; ctx.lineWidth = 1; ctx.stroke();
        // Initial on the chest.
        ctx.fillStyle = C.card; ctx.font = `700 ${Math.max(8, 0.42 * k)}px "Instrument Sans", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(a.name[0], bx, hy + 0.4 * k + bh * 0.45);
        // Error badge.
        if (a.status === 'error') {
          ctx.fillStyle = C.bad; ctx.beginPath(); ctx.arc(hx + 0.55 * k, hy - 0.5 * k, Math.max(7, 0.3 * k), 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.max(9, 0.36 * k)}px sans-serif`; ctx.fillText('!', hx + 0.55 * k, hy - 0.49 * k);
        }
        // Name tag with job title: collected here, placed without overlaps after the scene is drawn.
        if (zoom > 0.7 || hover === a.id || selected === a.id) tags.push({ a, hx, hy: hy - 0.46 * k - 7 });
        a.desk = P(a.x, a.y - 1.05, 0.8);
        a._hit = [hx, (hy + by) / 2, Math.max(14, 0.9 * k)];
      } });
    }
  }

  function systemItems(items) {
    for (const s of world.systems) {
      const a = world.agents[s.agent];
      const col = s.site ? C.blue : s.status === 'connected' ? C.ok : s.status === 'error' ? C.bad : C.warn;
      if (a) items.push({ dep: -5e5, draw: () => {
        const p1 = P(s.x, s.y, 0.2), p2 = P(a.x, a.y, 0.2);
        ctx.setLineDash([4, 5]); ctx.strokeStyle = s.status === 'error' ? 'rgba(178,58,38,.55)' : 'rgba(64,86,52,.35)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(...p1); ctx.lineTo(...p2); ctx.stroke(); ctx.setLineDash([]);
      } });
      items.push({ dep: depth(s.x, s.y), draw: () => {
        const h = s.site ? 4.2 : 2.4;
        box(s.x - 1.1, s.y - 1.1, 2.2, 2.2, h, s.site ? '#DDE6EE' : '#F2F4EC');
        const [tx, ty] = P(s.x, s.y, h + 0.6);
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(tx, ty, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.font = '600 11px "Instrument Sans", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = C.ink; if (W >= 600 || selected === s.id) ctx.fillText(s.name, Math.max(42, Math.min(W - 42, tx)), ty - 11);
        s._hit = [tx, ty, 22];
      } });
    }
  }

  // Packets travel along flows: from one agent, out to the corridor, along it, and in to the other agent.
  function packetItems(items, tNow) {
    const corrY = world.rooms.management.y + RD + CORR / 2;
    for (const f of D.flows) {
      const a = world.agents[f.from], b = world.agents[f.to];
      if (!a || !b) continue;
      const path = [[a.x, a.y], [a.x, corrY], [b.x, corrY], [b.x, b.y]];
      const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
      const total = lens.reduce((x, y) => x + y, 0) || 1;
      const count = Math.min(3, Math.max(1, f.n));
      for (let j = 0; j < count; j++) {
        const speed = f.kind === 'handoff' ? 7000 : 11000;
        const ph = (tNow + j * speed / count + Math.abs(a.seed) * 400) % speed;
        let u = reducedMotion ? (j + 0.5) / count : Math.min(0.999, Math.max(0, ph / speed));
        let dist = u * total, i = 0;
        while (i < lens.length - 1 && dist > lens[i]) { dist -= lens[i]; i++; }
        const q = lens[i] ? dist / lens[i] : 0;
        const x = path[i][0] + (path[i + 1][0] - path[i][0]) * q, y = path[i][1] + (path[i + 1][1] - path[i][1]) * q;
        items.push({ dep: depth(x, y) + 0.1, draw: () => {
          const [px, py] = P(x, y, 0.5);
          const col = f.kind === 'handoff' ? '216,150,40' : '63,125,78';
          const g = ctx.createRadialGradient(px, py, 0, px, py, 10);
          g.addColorStop(0, `rgba(${col},.95)`); g.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `rgb(${col})`; ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
        } });
      }
    }
  }

  let tags = [], visibleTags = [];
  // Name and job-title tags, nudged upwards until none overlap; a thin line joins a moved tag to its agent.
  function drawTags() {
    visibleTags = [];
    const placed = visibleTags;
    const hit = (r) => placed.some((p) => r.x < p.x + p.w + 4 && r.x + r.w + 4 > p.x && r.y < p.y + p.h + 3 && r.y + r.h + 3 > p.y);
    const active = (t) => t.a.id === selected || t.a.id === hover;
    for (const t of tags.sort((p, q) => Number(active(q)) - Number(active(p)) || q.hy - p.hy)) {
      const a = t.a, on = hover === a.id || selected === a.id, title = W >= 600 || on ? (lang === 'es' ? a.titleEs : a.title) : '';
      ctx.font = '700 11px "Instrument Sans", sans-serif'; const nw = ctx.measureText(a.name).width;
      ctx.font = '500 10px "Instrument Sans", sans-serif'; const tw0 = title ? ctx.measureText(title).width : 0;
      const w = Math.max(nw, tw0) + 14, h = title ? 30 : 17;
      if (t.hx < 0 || t.hx > W || t.hy < 0 || t.hy > H) continue;
      const r = { id: a.id, x: Math.max(3, Math.min(W - w - 3, t.hx - w / 2)), y: Math.min(H - h - 3, t.hy - h), w, h };
      while (hit(r) && r.y >= 3) r.y -= 5;
      if (r.y < 3) continue;
      const centre = r.x + w / 2;
      placed.push(r);
      if (r.y < t.hy - h - 2) { ctx.strokeStyle = 'rgba(48,63,46,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(centre, r.y + h); ctx.lineTo(t.hx, t.hy); ctx.stroke(); }
      ctx.fillStyle = on ? C.green : 'rgba(255,254,248,.96)';
      ctx.shadowColor = 'rgba(48,63,46,.18)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
      roundRect(r.x, r.y, w, h, [9, 3, 9, 3]); ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = on ? C.card : C.ink; ctx.font = '700 11px "Instrument Sans", sans-serif'; ctx.fillText(a.name, centre, r.y + 9);
      if (title) { ctx.fillStyle = on ? C.leaf : C.mid; ctx.font = '500 10px "Instrument Sans", sans-serif'; ctx.fillText(title, centre, r.y + 22); }
    }
  }

  function frame(now) {
    angle += (targetAngle - angle) * 0.12;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const tNow = now - t0;
    drawFloor();
    const items = [];
    roomItems(items, tNow); systemItems(items); agentItems(items, tNow); packetItems(items, tNow);
    tags = [];
    items.sort((p, q) => p.dep - q.dep).forEach((it) => it.draw());
    drawTags();
    if (!reducedMotion || Math.abs(targetAngle - angle) > 0.001) raf = requestAnimationFrame(frame);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1; W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (reducedMotion) requestAnimationFrame(frame);
  }

  // ---------- interaction ----------
  const pick = (mx, my) => {
    const tag = visibleTags.find((r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h);
    if (tag) return { type: 'agent', id: tag.id };
    const hits = [...Object.values(world.agents).flatMap((a) => [
      { type: 'agent', id: a.id, h: a._hit },
      { type: 'agent', id: a.id, h: a.desk && [...a.desk, Math.max(12, 1.25 * scale())] }
    ]), ...world.systems.map((s) => ({ type: 'system', id: s.id, h: s._hit }))].filter((x) => x.h);
    let best = null, bd = 1e9;
    for (const x of hits) { const d = Math.hypot(mx - x.h[0], my - x.h[1]); if (d < x.h[2] && d < bd) { best = x; bd = d; } }
    return best;
  };
  let drag = null;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY, a: targetAngle, px: panX, py: panY, moved: false, shift: e.shiftKey || e.button === 2 }; canvas.setPointerCapture(e.pointerId); };
  const onMove = (e) => {
    const [mx, my] = pos(e);
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.shift) { panX = drag.px + dx; panY = drag.py + dy; } else { targetAngle = drag.a + dx * 0.008; angle = targetAngle; }
      if (reducedMotion) requestAnimationFrame(frame);
      return;
    }
    const h = pick(mx, my);
    const id = h && h.type === 'agent' ? h.id : null;
    if (id !== hover) { hover = id; canvas.style.cursor = h ? 'pointer' : 'grab'; if (reducedMotion) requestAnimationFrame(frame); }
  };
  const onUp = (e) => {
    const was = drag; drag = null;
    if (was && !was.moved) {
      const [mx, my] = pos(e);
      const h = pick(mx, my);
      selected = h ? h.id : null;
      onSelect && onSelect(h);
      if (reducedMotion) requestAnimationFrame(frame);
    }
  };
  const onWheel = (e) => { e.preventDefault(); zoom = Math.max(0.6, Math.min(2.4, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); if (reducedMotion) requestAnimationFrame(frame); };
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') targetAngle -= Math.PI / 2;
    else if (e.key === 'ArrowRight') targetAngle += Math.PI / 2;
    else if (e.key === '+' || e.key === '=') zoom = Math.min(2.4, zoom * 1.15);
    else if (e.key === '-') zoom = Math.max(0.6, zoom / 1.15);
    else return;
    e.preventDefault(); if (reducedMotion) requestAnimationFrame(frame);
  };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('wheel', onWheel, { passive: false }); canvas.addEventListener('keydown', onKey);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  layout(); resize(); raf = requestAnimationFrame(frame);
  return {
    update(next) { D = next; layout(); if (reducedMotion) requestAnimationFrame(frame); },
    rotate(dir) { targetAngle += dir * Math.PI / 2; if (reducedMotion || !raf) raf = requestAnimationFrame(frame); },
    zoomBy(f) { zoom = Math.max(0.6, Math.min(2.4, zoom * f)); if (reducedMotion) requestAnimationFrame(frame); },
    reset() { targetAngle = 0; zoom = 1; panX = 0; panY = 0; if (reducedMotion) requestAnimationFrame(frame); },
    select(id) { selected = id; if (reducedMotion) requestAnimationFrame(frame); },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); }
  };
}

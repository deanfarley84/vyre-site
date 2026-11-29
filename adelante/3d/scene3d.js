// A small isometric 3D scene: boxes, discs, labels and links with travelling packets.
// Used by the Systems view (infrastructure and connections) and the Impact view (time and money saved).
// Plain canvas 2D, our own projection, no libraries: works under the strict content security policy.

export const C3 = {
  ink: '#303F2E', green: '#405634', mid: '#526A42', leaf: '#CADCB9', pale: '#E6EDDC', mist: '#EEF3E6', card: '#FFFEF8', line: '#CDD5C1',
  ok: '#3F7D4E', warn: '#B7791F', bad: '#B23A26', idle: '#9AA592', blue: '#1F4E79', terra: '#B5532F', olive: '#5B6B3A', sand: '#DCD2BF'
};

const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};

// build(scene) returns { items: [...], links: [...], floor } and is called again on update.
// Items: { kind: 'box'|'disc', id, x, y, w, d, h, color, label, sub, pick, glow, z0 }
// Links: { from: [x, y, z], to: [x, y, z], color, speed, packets, dashed, width }
export function mountScene(canvas, build, { onSelect, reducedMotion = false, span = 60, startAngle = 0.35, hoverLabels = false } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, angle = startAngle, targetAngle = startAngle, zoom = 1, panX = 0, panY = 0;
  let hover = null, selected = null, raf = 0, model = build(), grow = reducedMotion ? 1 : 0;
  const t0 = performance.now();

  const rot = (x, y) => { const c = Math.cos(angle), s = Math.sin(angle); return [x * c - y * s, x * s + y * c]; };
  // The diagonal is the greatest footprint during rotation. Reserve a margin on every side.
  const sceneWidth = () => Math.max(span, model.floor ? Math.hypot(model.floor.w, model.floor.d) * Math.SQRT2 * 0.866 : 0);
  const k = () => Math.min(Math.max(1, W - 28) / sceneWidth(), Math.max(1, H - 52) / (span * 0.72)) * zoom;
  const P = (x, y, z = 0) => { const [rx, ry] = rot(x, y), s = k(); return [W / 2 + panX + (rx - ry) * 0.866 * s, H / 2 + panY + (rx + ry) * 0.5 * s - z * s]; };
  const depth = (x, y) => { const [rx, ry] = rot(x, y); return rx + ry; };

  function poly(pts, fill, stroke, lw = 1) {
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  let labels = [], visibleLabels = [];

  function drawBox(it) {
    const h = Math.max(0.02, it.h * grow), z0 = it.z0 || 0;
    const x0 = it.x - it.w / 2, y0 = it.y - it.d / 2, x1 = x0 + it.w, y1 = y0 + it.d;
    const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const on = hover === it.id || selected === it.id;
    // Visible side faces: the two whose outward normal points at the viewer after rotation.
    const faces = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([a, b]) => {
      const mx = (corners[a][0] + corners[b][0]) / 2, my = (corners[a][1] + corners[b][1]) / 2;
      return { a, b, dep: depth(mx, my) };
    }).sort((p, q) => p.dep - q.dep).slice(2);
    for (const f of faces) {
      const [ax, ay] = corners[f.a], [bx, by] = corners[f.b];
      const [rx] = rot(bx - ax, by - ay);
      poly([P(ax, ay, z0), P(bx, by, z0), P(bx, by, z0 + h), P(ax, ay, z0 + h)], shade(it.color, rx > 0 ? 0.78 : 0.9), 'rgba(48,63,46,.25)');
    }
    const top = corners.map(([x, y]) => P(x, y, z0 + h));
    poly(top, shade(it.color, on ? 1.12 : 1.02), on ? C3.ink : 'rgba(48,63,46,.3)', on ? 2 : 1);
    if (it.glow) {
      const [cx, cy] = P(it.x, it.y, z0 + h + 0.6);
      ctx.fillStyle = it.glow; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    }
    const [lx, ly] = P(it.x, it.y, z0 + h);
    it._hit = [lx, ly + (h * k()) / 2, Math.max(16, (Math.max(it.w, it.d) * k()) / 1.6)];
    labels.push({ it, x: lx, y: ly });
  }

  function drawDisc(it) {
    const s = k(), h = Math.max(0.02, (it.h || 0.6) * grow), z0 = it.z0 || 0;
    const [bx, by] = P(it.x, it.y, z0), [tx, ty] = P(it.x, it.y, z0 + h);
    const rx = it.w * 0.866 * s * 0.75, ry = it.w * 0.5 * s * 0.75;
    const on = hover === it.id || selected === it.id;
    ctx.fillStyle = shade(it.color, 0.8);
    ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI); ctx.lineTo(tx - rx, ty); ctx.ellipse(tx, ty, rx, ry, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(it.color, on ? 1.15 : 1.02); ctx.strokeStyle = on ? C3.ink : 'rgba(48,63,46,.3)'; ctx.lineWidth = on ? 2 : 1;
    ctx.beginPath(); ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (it.glow) { ctx.fillStyle = it.glow; ctx.beginPath(); ctx.arc(tx + rx * 0.7, ty - ry * 0.7, 4, 0, Math.PI * 2); ctx.fill(); }
    it._hit = [tx, ty, Math.max(16, rx)];
    labels.push({ it, x: tx, y: ty });
  }

  function label(it, x, y) {
    if (!it.label) return;
    const show = it.always || hover === it.id || selected === it.id || (!hoverLabels && zoom > 1.3);
    if (!show) return;
    if (x < 0 || x > W || y < 0 || y > H) return;
    const active = it.id === selected || it.id === hover;
    const compact = W < 600 && !active;
    const title = compact ? it.label.split(' · ')[0] : it.label;
    const sub = compact ? '' : it.sub;
    ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    const w = Math.min(W - 8, Math.max(ctx.measureText(title).width, sub ? ctx.measureText(sub).width : 0) + 12);
    const h = sub ? 32 : 20;
    const left = Math.max(4, Math.min(W - 4 - w, x - w / 2)), centre = left + w / 2;
    let top = Math.max(4, Math.min(H - 4 - h, y - 7 - h));
    const overlaps = () => visibleLabels.some((r) => left < r.x + r.w + 3 && left + w > r.x - 3 && top < r.y + r.h + 3 && top + h > r.y - 3);
    while (overlaps() && top > 4 && y - top < h + 55) top -= 5;
    if (top < 4 || overlaps()) return;
    visibleLabels.push({ it, x: left, y: top, w, h });
    if (y - top > h + 9) {
      ctx.strokeStyle = C3.mid; ctx.beginPath(); ctx.moveTo(centre, top + h); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.fillStyle = active ? C3.green : 'rgba(255,254,248,.95)'; ctx.strokeStyle = C3.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(left, top, w, h, 6) : ctx.rect(left, top, w, h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = active ? C3.card : C3.ink; ctx.fillText(title, centre, top + 14, w - 8);
    if (sub) { ctx.font = '12px system-ui, sans-serif'; ctx.fillText(sub, centre, top + 27, w - 8); }
  }

  function drawLink(l, tNow) {
    const a = P(...l.from), b = P(...l.to);
    const mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - Math.abs(a[0] - b[0]) * 0.12 - 10;
    ctx.strokeStyle = l.color || C3.line; ctx.lineWidth = l.width || 1.5; ctx.setLineDash(l.dashed ? [5, 5] : []);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(mx, my, b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    const n = reducedMotion ? 0 : l.packets || 0;
    for (let i = 0; i < n; i++) {
      let u = ((tNow / 1000) * (l.speed || 0.25) + i / n) % 1; if (l.reverse) u = 1 - u;
      const px = (1 - u) ** 2 * a[0] + 2 * (1 - u) * u * mx + u * u * b[0], py = (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * my + u * u * b[1];
      ctx.fillStyle = l.packetColor || l.color || C3.green; ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawFloor() {
    const f = model.floor; if (!f) return;
    poly([P(-f.w / 2, -f.d / 2), P(f.w / 2, -f.d / 2), P(f.w / 2, f.d / 2), P(-f.w / 2, f.d / 2)], f.color || '#F4F7EE', C3.line);
    if (f.grid) {
      ctx.strokeStyle = 'rgba(205,213,193,.55)'; ctx.lineWidth = 1;
      for (let x = -f.w / 2; x <= f.w / 2 + 0.01; x += f.grid) { const [a, b] = [P(x, -f.d / 2), P(x, f.d / 2)]; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
      for (let y = -f.d / 2; y <= f.d / 2 + 0.01; y += f.grid) { const [a, b] = [P(-f.w / 2, y), P(f.w / 2, y)]; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
    }
    if (W < 600) return;
    for (const t of f.texts || []) {
      const [x, y] = P(t.x, t.y, 0);
      ctx.font = t.bold ? '700 12px Inter, system-ui, sans-serif' : '11px Inter, system-ui, sans-serif'; ctx.fillStyle = t.color || C3.mid; ctx.textAlign = t.align || 'center'; ctx.fillText(t.text, x, y);
    }
  }

  function frame(now) {
    angle += (targetAngle - angle) * 0.12;
    if (grow < 1) grow = Math.min(1, grow + 0.04);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const tNow = now - t0;
    drawFloor();
    (model.links || []).forEach((l) => drawLink(l, tNow));
    labels = []; visibleLabels = [];
    [...model.items].sort((p, q) => depth(p.x, p.y) - depth(q.x, q.y)).forEach((it) => (it.kind === 'disc' ? drawDisc(it) : drawBox(it)));
    const active = ({ it }) => it.id === selected || it.id === hover;
    labels.sort((a, b) => Number(active(b)) - Number(active(a))).forEach(({ it, x, y }) => label(it, x, y));
    if (!reducedMotion || grow < 1 || Math.abs(targetAngle - angle) > 0.001) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (reducedMotion) requestAnimationFrame(frame); };

  function resize() { const r = canvas.getBoundingClientRect(); dpr = window.devicePixelRatio || 1; W = r.width; H = r.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); kick(); }

  const pick = (mx, my) => {
    const hitLabel = visibleLabels.find((r) => mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h);
    if (hitLabel) return hitLabel.it;
    let best = null, bd = 1e9;
    for (const it of model.items) { if (!it._hit || it.pick === false) continue; const d = Math.hypot(mx - it._hit[0], my - it._hit[1]); if (d < it._hit[2] && d < bd) { best = it; bd = d; } }
    return best;
  };
  let drag = null;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY, a: targetAngle, px: panX, py: panY, moved: false, shift: e.shiftKey || e.button === 2 }; canvas.setPointerCapture(e.pointerId); };
  const onMove = (e) => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.shift) { panX = drag.px + dx; panY = drag.py + dy; } else { targetAngle = drag.a + dx * 0.008; angle = targetAngle; }
      return kick();
    }
    const h = pick(...pos(e)); const id = h ? h.id : null;
    if (id !== hover) { hover = id; canvas.style.cursor = h ? 'pointer' : 'grab'; kick(); }
  };
  const onUp = (e) => { const was = drag; drag = null; if (was && !was.moved) { const h = pick(...pos(e)); selected = h ? h.id : null; onSelect && onSelect(h); kick(); } };
  const onWheel = (e) => { e.preventDefault(); zoom = Math.max(0.5, Math.min(2.6, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); kick(); };
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') targetAngle -= Math.PI / 4; else if (e.key === 'ArrowRight') targetAngle += Math.PI / 4;
    else if (e.key === '+' || e.key === '=') zoom = Math.min(2.6, zoom * 1.15); else if (e.key === '-') zoom = Math.max(0.5, zoom / 1.15); else return;
    e.preventDefault(); kick();
  };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('wheel', onWheel, { passive: false }); canvas.addEventListener('keydown', onKey); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  resize(); raf = requestAnimationFrame(frame);

  return {
    update(regrow = false) { model = build(); if (regrow && !reducedMotion) grow = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); },
    rotate(dir) { targetAngle += (dir * Math.PI) / 4; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); },
    zoomBy(f) { zoom = Math.max(0.5, Math.min(2.6, zoom * f)); kick(); },
    reset() { targetAngle = startAngle; zoom = 1; panX = 0; panY = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); },
    select(id) { selected = id; kick(); },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); }
  };
}

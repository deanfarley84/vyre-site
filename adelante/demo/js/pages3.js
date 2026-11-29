// Sales, Finance, Outlook (forecast and strategy), and the Systems and Savings 3D views.
import { api } from './api.js';
import { esc, toast, applyBars } from './ui.js';
import { i18n } from './i18n.js';
import { mountScene, C3 } from './scene3d.js';
import { agentLabel, roleify } from './agents.js';
import { HR_EXAMPLES } from './hr-examples.js';

const L = (en, es) => i18n.L(en, es);
const eur = (n) => i18n.eur(n);
const dec = (n, d = 1) => i18n.dec(n, d);
const seg = (items, cur, act) => `<div class="seg" role="group">${items.map(([v, label]) => `<button data-act="${act}" data-v="${esc(v)}" class="${String(cur) === String(v) ? 'on' : ''}" aria-pressed="${String(cur) === String(v)}">${esc(label)}</button>`).join('')}</div>`;
const chg = (p, invert = false) => (p == null ? '<span class="tiny muted">–</span>' : `<span class="delta ${(p >= 0) !== invert ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${dec(Math.abs(p), 1)}%</span>`);
const loc = () => (i18n.lang === 'es' ? 'es-ES' : 'en-GB');
const PERIODS = () => [['day', L('Daily', 'Diario')], ['week', L('Weekly', 'Semanal')], ['month', L('Monthly', 'Mensual')], ['quarter', L('Quarterly', 'Trimestral')], ['year', L('Yearly', 'Anual')]];
function bucketLabel(b, unit) {
  const [yy, mm, dd] = String(b).slice(0, 10).split('-').map(Number);
  const d = new Date(yy, mm - 1, dd || 1);
  if (unit === 'day') return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
  if (unit === 'week') return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
  if (unit === 'month') return d.toLocaleDateString(loc(), { month: 'short', year: '2-digit' });
  if (unit === 'quarter') return `${L('Q', 'T')}${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`;
  return String(d.getFullYear());
}
const short = (v) => (Math.abs(v) >= 1e6 ? dec(v / 1e6, 1) + 'm' : Math.abs(v) >= 1e4 ? Math.round(v / 1e3) + 'k' : Math.abs(v) >= 1e3 ? dec(v / 1e3, 1) + 'k' : String(Math.round(v)));
const axisEur = (v) => (v < 0 ? '−€' : '€') + short(Math.abs(v));
const CAT = [C3.green, C3.blue, C3.terra, C3.olive, C3.mid, C3.warn, '#7C8C6E', '#8A6F4D'];

// ---------- SVG charts (attributes only, so the strict content security policy is happy) ----------
function chart({ labels, bars = [], lines = [], band = null, h = 260, stacked = true, yFmt = axisEur, note = '' }) {
  const W = 900, H = h, pl = 56, pr = 14, pt = 14, pb = 34, iw = W - pl - pr, ih = H - pt - pb, n = labels.length;
  const totals = labels.map((_, i) => (stacked ? bars.reduce((t, s) => t + Math.max(0, s.values[i] || 0), 0) : Math.max(0, ...bars.map((s) => s.values[i] || 0))));
  const lineMax = Math.max(0, ...lines.flatMap((s) => s.values.filter((v) => v != null)), ...(band ? band.high : []));
  const lineMin = Math.min(0, ...lines.flatMap((s) => s.values.filter((v) => v != null)));
  const max = Math.max(1, ...totals, lineMax) * 1.08, min = lineMin < 0 ? lineMin * 1.1 : 0;
  const y = (v) => pt + ih - ((v - min) / (max - min)) * ih, x = (i) => pl + (iw / n) * (i + 0.5), bw = Math.max(2, (iw / n) * 0.62);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => min + (max - min) * f);
  const every = Math.ceil(n / 12);
  let svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(note)}">`;
  svg += ticks.map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="${C3.line}" stroke-width="1"/><text x="${pl - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${esc(yFmt(v))}</text>`).join('');
  if (band) {
    const top = band.high.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean), bot = band.low.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean).reverse();
    if (top.length) svg += `<polygon points="${[...top, ...bot].join(' ')}" fill="${C3.leaf}" fill-opacity="0.45"/>`;
  }
  labels.forEach((lab, i) => {
    let acc = 0;
    bars.forEach((s, j) => {
      const v = Math.max(0, s.values[i] || 0); if (!v) return;
      const x0 = stacked ? x(i) - bw / 2 : x(i) - bw / 2 + (bw / bars.length) * j, w = stacked ? bw : bw / bars.length;
      const y0 = stacked ? y(acc + v) : y(v), hh = stacked ? y(acc) - y(acc + v) : y(min > 0 ? min : 0) - y(v);
      svg += `<rect x="${x0}" y="${y0}" width="${w}" height="${Math.max(0.5, hh)}" fill="${s.color}" rx="2"><title>${esc(lab)} · ${esc(s.name)}: ${esc(eur(v))}</title></rect>`;
      if (stacked) acc += v;
    });
    if (i % every === 0 || i === n - 1) svg += `<text x="${x(i)}" y="${H - 12}" text-anchor="middle" class="ax">${esc(lab)}</text>`;
  });
  for (const s of lines) {
    const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(v)]));
    let d = '', pen = false;
    pts.forEach((p) => { if (!p) { pen = false; return; } d += `${pen ? 'L' : 'M'}${p[0]},${p[1]} `; pen = true; });
    svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.5}" ${s.dashed ? 'stroke-dasharray="6 5"' : ''}/>`;
    if (s.dots) pts.forEach((p, i) => { if (p) svg += `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${s.color}"><title>${esc(labels[i])} · ${esc(s.name)}: ${esc(s.fmt ? s.fmt(s.values[i]) : eur(s.values[i]))}</title></circle>`; });
  }
  svg += '</svg>';
  const legend = [...bars, ...lines].map((s) => `<span><i class="sw" data-c="${s.color}"></i>${esc(s.name)}</span>`).join('');
  return `<div class="chartWrap">${svg}<div class="chartLegend tiny">${legend}${band ? `<span><i class="sw" data-c="${C3.leaf}"></i>${L('Likely range (80%)', 'Rango probable (80 %)')}</span>` : ''}</div></div>`;
}
// Legend swatches get their colour from data-c (no inline styles).
export function paintSwatches(root) { root.querySelectorAll('.sw[data-c]').forEach((el) => { el.style.background = el.dataset.c; }); }

const views3d = (cur) => `<div class="tabs3d" role="tablist">${[['office', L('Office', 'Oficina')], ['systems', L('Systems and connections', 'Sistemas y conexiones')], ['savings', L('Time and money saved', 'Tiempo y dinero ahorrados')], ['brainmap', L('Company brain', 'Cerebro de la empresa')]]
  .map(([id, label]) => `<a role="tab" href="#/${id}" class="${cur === id ? 'on' : ''}" aria-selected="${cur === id}">${esc(label)}</a>`).join('')}</div>`;
export { views3d };
let live3d = null;
const ctrl3d = () => `<div class="row"><button class="btn line small" data-act="rot" data-v="-1" aria-label="${L('Turn left', 'Girar a la izquierda')}">⟲</button><button class="btn line small" data-act="rot" data-v="1" aria-label="${L('Turn right', 'Girar a la derecha')}">⟳</button><button class="btn line small" data-act="zoom" data-v="1.15">+</button><button class="btn line small" data-act="zoom" data-v="0.87">−</button><button class="btn line small" data-act="reset">${L('Reset', 'Restablecer')}</button></div>`;
const AREA = { management: C3.green, service: C3.blue, sales: C3.terra, marketing: C3.olive, finance: C3.mid, operations: '#7C8C6E', people: '#8A6F4D', platform: '#3E6A78' };
const AREA_NAME = (a) => ({ management: L('Management', 'Dirección'), service: L('Service', 'Atención'), sales: L('Sales', 'Ventas'), marketing: L('Marketing', 'Marketing'), finance: L('Finance', 'Finanzas'), operations: L('Operations', 'Operaciones'), people: L('People', 'Personas'), platform: L('Platform', 'Plataforma') }[a] || a);


// ---------------- Finance: card payments audit ----------------
const pct2 = (v) => `${dec(v, 2)}%`;
const eur2 = (v) => (i18n.lang === 'es' ? (Number(v) || 0).toFixed(2).replace('.', ',') + ' €' : '€' + (Number(v) || 0).toFixed(2));
const TYPE = () => ({ consumer_debit: L('Consumer debit', 'Débito particular'), consumer_credit: L('Consumer credit', 'Crédito particular'), commercial: L('Business cards', 'Tarjetas de empresa'), intl: L('Non-EU cards', 'Tarjetas de fuera de la UE'), amex: 'American Express', card: L('Card', 'Tarjeta') });
const CH = () => ({ online: L('Online', 'Online'), terminal: L('Card terminal', 'Datáfono') });
const stepUpForm = `<form data-submit="stepup" class="row"><label class="field small">${L('Confirm your password to change contracts or import files', 'Confirma tu contraseña para cambiar contratos o importar archivos')}<input name="password" type="password" autocomplete="current-password" required></label><button class="btn small">${L('Confirm', 'Confirmar')}</button></form>`;
const stepUpSubmit = { stepup: async (f, ctx) => { await api('/api/auth/step-up', { method: 'POST', body: { password: f.password.value } }); toast(L('Confirmed for 5 minutes.', 'Confirmado durante 5 minutos.')); ctx.rerender(); } };

async function paymentsView(ctx, finTabs, finActs) {
  const st = ctx.state;
  const d = await api('/api/finance/payments');
  const k = d.kpis, T = TYPE(), C = CH();
  const issue = (i) => i.kind === 'rate'
    ? `<div class="item"><div class="body"><div class="t">${esc(C[i.channel])} · ${esc(T[i.type] || i.type)}: ${L('charged', 'cobrado')} ${pct2(i.effective)} ${L('against', 'frente a')} ${pct2(i.agreed)} ${L('agreed', 'pactado')}</div><div class="small muted">${i.n} ${L('payments', 'pagos')} · ${esc(i.provider || '')}</div></div><b class="num">${eur(i.over)}</b></div>`
    : `<div class="item"><div class="body"><div class="t">${esc(i.label)}: ${L('billed for', 'facturado por')} ${i.qty} ${L('against', 'frente a')} ${i.agreedQty} ${L('in the contract', 'en el contrato')}</div><div class="small muted">${i.months} ${L('months', 'meses')} · ${esc(i.provider || '')}</div></div><b class="num">${eur(i.over)}</b></div>`;
  const prov = (p) => p.model === 'blended'
    ? `<tr><td><b>${esc(p.name)}</b><div class="tiny muted">${esc(C[p.channel])} · ${L('blended rate', 'tarifa única')}</div></td><td>${Object.entries(p.rates).map(([r, v]) => `${esc({ eea: L('EU cards', 'Tarjetas UE'), uk: L('UK cards', 'Tarjetas UK'), intl: L('Other cards', 'Otras tarjetas') }[r] || r)}: ${dec(v.pct, 2)}% + ${eur2(v.fixedCents / 100)}`).join('<br>')}</td><td>${(p.monthly || []).map((m) => `${esc(m.label)}: ${m.qty} × ${eur2(m.unitCents / 100)}`).join('<br>') || '–'}</td></tr>`
    : `<tr><td><b>${esc(p.name)}</b><div class="tiny muted">${esc(C[p.channel])} · ${L('interchange++ (IC++)', 'intercambio++ (IC++)')}</div></td><td>${L('Interchange at cost', 'Intercambio a coste')} (${Object.entries(p.interchange).map(([t, v]) => `${esc(T[t] || t)} ${dec(v, 2)}%`).join(', ')}) + ${L('scheme fees', 'tasas de marca')} ${dec(p.schemePct, 2)}% + ${L('markup', 'margen')} <b>${dec(p.markupPct, 2)}%</b> + ${eur2(p.fixedCents / 100)}${p.amexPct != null ? `<br>American Express: ${dec(p.amexPct, 2)}% + ${eur2(p.fixedCents / 100)}` : ''}</td><td>${(p.monthly || []).map((m) => `${esc(m.label)}: ${m.qty} × ${eur2(m.unitCents / 100)}`).join('<br>') || '–'}</td></tr>`;
  const labels = d.months.map((m) => bucketLabel(m.month + '-01', 'month'));
  return {
    html: `${finTabs}<div class="split"><div><div class="eyebrow">${L('Finance · owner only', 'Finanzas · solo dirección')}</div><h1>${L('What your card payments cost, against your contract', 'Lo que te cuestan los pagos con tarjeta, frente a tu contrato')}</h1></div></div>
    <div class="kpis">
      <div class="kpi num"><div class="tiny muted">${L('Card payments, 12 months', 'Pagos con tarjeta, 12 meses')}</div><div class="v">${eur(k.volume)}</div><div class="tiny muted">${k.txns.toLocaleString(i18n.lang === 'es' ? 'es-ES' : 'en-GB')} ${L('payments', 'pagos')}</div></div>
      <div class="kpi num"><div class="tiny muted">${L('Fees charged', 'Comisiones cobradas')}</div><div class="v">${eur(k.fees)}</div><div class="tiny muted">${L('effective rate', 'tasa efectiva')} ${pct2(k.effectivePct)}</div></div>
      <div class="kpi num"><div class="tiny muted">${L('Fees your contract allows', 'Comisiones que permite tu contrato')}</div><div class="v">${eur(k.expected)}</div><div class="tiny muted">${pct2(k.agreedPct)}</div></div>
      <div class="kpi dark num"><div class="tiny">${L('Charged above the contract', 'Cobrado por encima del contrato')}</div><div class="v">${eur(k.overTotal)}</div><div class="tiny">${L('about', 'unos')} ${eur(k.runRate)} ${L('a year if it carries on', 'al año si sigue así')}</div></div>
    </div>
    <section class="card"><div class="split"><h2>${L('Where the difference comes from', 'De dónde viene la diferencia')}</h2>${k.overTotal > 0 ? `<button class="btn small" data-act="claim" data-v="payments">${L('Ask Rafa (Revenue recovery) to draft the claim', 'Pedir a Rafa (Recuperación de ingresos) que redacte la reclamación')}</button>` : ''}</div>
      <div class="list">${d.issues.map(issue).join('') || `<div class="muted">${L('Everything matches your contract.', 'Todo coincide con tu contrato.')}</div>`}</div>
      <div class="tiny muted">${L('The draft waits in your inbox with the evidence: nothing is sent to the provider without your approval.', 'El borrador queda en tu bandeja con las pruebas: no se envía nada al proveedor sin tu aprobación.')}</div></section>
    <div class="grid2">
      <section class="card"><h3>${L('Online and card terminal', 'Online y datáfono')}</h3><table class="num"><thead><tr><th></th><th class="r">${L('Payments', 'Pagos')}</th><th class="r">${L('Volume', 'Volumen')}</th><th class="r">${L('Charged', 'Cobrado')}</th><th class="r">${L('Agreed', 'Pactado')}</th></tr></thead><tbody>
        ${d.channels.map((c) => `<tr><td><b>${esc(C[c.channel])}</b></td><td class="r">${c.n}</td><td class="r">${eur(c.volume)}</td><td class="r">${pct2(c.effectivePct)} · ${eur(c.fees)}</td><td class="r">${pct2(c.agreedPct)} · ${eur(c.expected)}</td></tr>`).join('')}</tbody></table></section>
      <section class="card"><h3>${L('By card type', 'Por tipo de tarjeta')}</h3><table class="num"><thead><tr><th></th><th class="r">${L('Volume', 'Volumen')}</th><th class="r">${L('Charged', 'Cobrado')}</th><th class="r">${L('Agreed', 'Pactado')}</th><th class="r">${L('Over', 'Exceso')}</th></tr></thead><tbody>
        ${d.types.map((t) => `<tr><td>${esc(C[t.channel])} · ${esc(T[t.type] || t.type)}</td><td class="r">${eur(t.volume)}</td><td class="r">${pct2(t.effectivePct)}</td><td class="r">${pct2(t.agreedPct)}</td><td class="r ${t.over > 1 ? 'bad' : ''}">${t.over > 1 ? eur(t.over) : '–'}</td></tr>`).join('')}</tbody></table></section>
    </div>
    <section class="card"><h3>${L('Fees by month: charged against agreed', 'Comisiones por mes: cobrado frente a pactado')}</h3>${chart({ labels, stacked: false, bars: [{ name: L('Charged', 'Cobrado'), color: C3.terra, values: d.months.map((m) => m.fees) }, { name: L('Agreed in the contract', 'Pactado en el contrato'), color: C3.green, values: d.months.map((m) => m.expected) }], yFmt: (v) => '€' + short(v), note: L('Fees charged and agreed by month', 'Comisiones cobradas y pactadas por mes') })}</section>
    <section class="card"><h3>${L('Monthly charges', 'Cargos mensuales')}</h3><table class="num"><thead><tr><th>${L('Month', 'Mes')}</th><th>${L('Charge', 'Cargo')}</th><th class="r">${L('Billed', 'Facturado')}</th><th class="r">${L('Agreed', 'Pactado')}</th><th class="r">${L('Over', 'Exceso')}</th></tr></thead><tbody>
      ${d.monthly.slice(-6).reverse().map((m) => `<tr><td>${esc(bucketLabel(m.month + '-01', 'month'))}</td><td>${esc(m.label)} · ${m.qty}</td><td class="r">${eur2(m.charged)}</td><td class="r">${eur2(m.expected)}</td><td class="r ${m.over > 0 ? 'bad' : ''}">${m.over > 0 ? eur2(m.over) : '–'}</td></tr>`).join('') || `<tr><td>${L('No monthly charges imported.', 'No hay cargos mensuales importados.')}</td></tr>`}</tbody></table></section>
    <section class="card"><h3>${L('Examples: payments charged above the contract', 'Ejemplos: pagos cobrados por encima del contrato')}</h3><div class="scroll"><table class="num"><thead><tr><th>${L('Date', 'Fecha')}</th><th>${L('Payment', 'Pago')}</th><th>${L('Type', 'Tipo')}</th><th class="r">${L('Amount', 'Importe')}</th><th class="r">${L('Fee charged', 'Comisión cobrada')}</th><th class="r">${L('Fee agreed', 'Comisión pactada')}</th><th class="r">${L('Over', 'Exceso')}</th></tr></thead><tbody>
      ${d.examples.map((x) => `<tr><td>${esc(new Date(x.at).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }))}</td><td class="tiny">${esc(x.id)}</td><td>${esc(C[x.channel])} · ${esc(T[x.type] || x.type)}</td><td class="r">${eur2(x.amount)}</td><td class="r">${eur2(x.charged)}</td><td class="r">${eur2(x.expected)}</td><td class="r bad">${eur2(x.over)}</td></tr>`).join('') || `<tr><td>${L('None.', 'Ninguno.')}</td></tr>`}</tbody></table></div></section>
    <section class="card"><h2>${L('Your contract', 'Tu contrato')}</h2><div class="scroll"><table><thead><tr><th>${L('Provider', 'Proveedor')}</th><th>${L('Agreed pricing', 'Precio pactado')}</th><th>${L('Monthly fees', 'Cuotas mensuales')}</th></tr></thead><tbody>${d.contract.providers.map(prov).join('')}</tbody></table></div>
      <div class="tiny muted">${L('Enter the rates exactly as they are written in your agreement. Interchange is checked against the EU caps for consumer cards (0.2% debit, 0.3% credit); business and non-EU cards use the rates set here.', 'Introduce las tarifas tal como están en tu contrato. El intercambio se compara con los topes de la UE para tarjetas de particulares (0,2 % débito, 0,3 % crédito); las tarjetas de empresa y de fuera de la UE usan las tarifas indicadas aquí.')}</div>
      <details><summary class="small">${L('Edit the contract', 'Editar el contrato')}</summary>${stepUpForm}<form data-submit="contract" class="list"><label class="field small">${L('Contract (JSON, one entry per provider)', 'Contrato (JSON, una entrada por proveedor)')}<textarea name="json" rows="10">${esc(JSON.stringify(d.contract, null, 2))}</textarea></label><div><button class="btn small">${L('Save contract', 'Guardar contrato')}</button></div></form></details></section>
    <section class="card"><h2>${L('Connect your payment providers', 'Conecta tus proveedores de pago')}</h2>
      <div class="grid2"><div class="item"><div class="body"><div class="t">Stripe <span class="pill ${d.connections.stripe && d.connections.stripe.status === 'connected' ? 'ok' : 'warn'}">${d.connections.stripe && d.connections.stripe.status === 'connected' ? L('Connected by API', 'Conectado por API') : L('Not connected', 'Sin conectar')}</span></div><div class="small muted">${L('Online and Stripe Terminal payments, with the exact fee on each one. Read-only, restricted key, refreshed every 15 minutes.', 'Pagos online y de Stripe Terminal, con la comisión exacta de cada uno. Solo lectura, clave restringida, cada 15 minutos.')}</div><a class="btn line small" href="#/settings">${L('Manage in Settings', 'Gestionar en Ajustes')}</a></div></div>
      <div class="item"><div class="body"><div class="t">${L('Bank terminals and other providers', 'Datáfonos del banco y otros proveedores')}</div><div class="small muted">${L('Redsys, Adyen, Worldline, SumUp, Square and others: connect by API where the provider offers it, or import the monthly settlement file. Columns: id, date, channel, scheme, card_type, region, amount, fee.', 'Redsys, Adyen, Worldline, SumUp, Square y otros: conecta por API si el proveedor lo ofrece, o importa el fichero mensual de liquidación. Columnas: id, date, channel, scheme, card_type, region, amount, fee.')}</div>
        <details><summary class="small">${L('Import a settlement file', 'Importar un fichero de liquidación')}</summary>${stepUpForm}<form data-submit="importTx" class="list"><label class="field small">${L('Provider', 'Proveedor')}<input name="provider" value="bank" required></label><label class="field small">CSV<textarea name="csv" rows="5" placeholder="id,date,channel,scheme,card_type,region,amount,fee"></textarea></label><div><button class="btn small">${L('Import', 'Importar')}</button></div></form></details></div></div></div></section>`,
    after: paintSwatches,
    acts: { ...finActs, claim: async (el) => { const r = await api('/api/finance/claim', { method: 'POST', body: { kind: el.dataset.v } }); toast(L(`Rafa (Revenue recovery) drafted the claim for ${eur(r.value)}. It’s in your inbox for approval.`, `Rafa (Recuperación de ingresos) ha redactado la reclamación por ${eur(r.value)}. Está en tu bandeja para aprobarla.`), 7000); } },
    submits: { ...stepUpSubmit,
      contract: async (f) => { let c; try { c = JSON.parse(f.json.value); } catch { return toast(L('That isn’t valid JSON.', 'Eso no es un JSON válido.')); } await api('/api/finance/payments/contract', { method: 'PUT', body: { contract: c } }); toast(L('Contract saved and logged.', 'Contrato guardado y registrado.')); ctx.rerender(); },
      importTx: async (f) => { const r = await api('/api/finance/payments/import', { method: 'POST', body: { provider: f.provider.value, csv: f.csv.value } }); toast(L(`Imported ${r.ok} payments${r.skipped ? `, skipped ${r.skipped}` : ''}.`, `Importados ${r.ok} pagos${r.skipped ? `, ${r.skipped} omitidos` : ''}.`)); ctx.rerender(); } }
  };
}

// ---------------- Finance: supplier prices against the agreed rate card ----------------
async function suppliersView(ctx, finTabs, finActs) {
  const d = await api('/api/finance/suppliers');
  const k = d.kpis;
  const STATUS = { over: ['harm', L('Above agreed price', 'Por encima de lo pactado')], under: ['ok', L('Below agreed price', 'Por debajo de lo pactado')], no_rate: ['warn', L('Not in the agreement', 'No está en el acuerdo')] };
  return {
    html: `${finTabs}<div><div class="eyebrow">${L('Finance · owner only', 'Finanzas · solo dirección')}</div><h1>${L('What suppliers charged, against what you agreed', 'Lo que cobraron los proveedores, frente a lo que pactaste')}</h1></div>
    <div class="kpis">
      <div class="kpi num"><div class="tiny muted">${L('Supplier invoices checked, 12 months', 'Facturas de proveedores revisadas, 12 meses')}</div><div class="v">${eur(k.charged)}</div><div class="tiny muted">${k.lines} ${L('invoice lines', 'líneas')}</div></div>
      <div class="kpi dark num"><div class="tiny">${L('Charged above agreed prices', 'Cobrado por encima de lo pactado')}</div><div class="v">${eur(k.over)}</div><div class="tiny">${k.linesOver} ${L('lines', 'líneas')}</div></div>
      <div class="kpi num"><div class="tiny muted">${L('Charges not in any agreement', 'Cargos fuera de cualquier acuerdo')}</div><div class="v">${eur(k.notInContract)}</div></div>
    </div>
    <section class="card"><h2>${L('By supplier', 'Por proveedor')}</h2><table class="num"><thead><tr><th>${L('Supplier', 'Proveedor')}</th><th class="r">${L('Invoices', 'Facturas')}</th><th class="r">${L('Charged', 'Cobrado')}</th><th class="r">${L('Above agreed', 'Sobre lo pactado')}</th><th class="r">${L('Not in agreement', 'Fuera del acuerdo')}</th><th></th></tr></thead><tbody>
      ${d.suppliers.map((s) => `<tr><td><b>${esc(s.supplier)}</b></td><td class="r">${s.invoices}</td><td class="r">${eur(s.charged)}</td><td class="r ${s.over > 0 ? 'bad' : ''}">${s.over > 0 ? eur(s.over) : '–'}</td><td class="r">${s.notInContract > 0 ? eur(s.notInContract) : '–'}</td><td>${s.over > 0 ? `<button class="btn small" data-act="claim" data-v="${esc(s.supplier)}">${L('Ask for a credit note', 'Pedir un abono')}</button>` : ''}</td></tr>`).join('')}</tbody></table>
      <div class="tiny muted">${L('Rafa (Revenue recovery) drafts the request with the invoice lines; it waits in your inbox for approval.', 'Rafa (Recuperación de ingresos) redacta la petición con las líneas de factura; queda en tu bandeja para aprobarla.')}</div></section>
    <section class="card"><h2>${L('By item: agreed price against what was charged', 'Por artículo: precio pactado frente a lo cobrado')}</h2><div class="scroll"><table class="num"><thead><tr><th>${L('Item', 'Artículo')}</th><th>${L('Supplier', 'Proveedor')}</th><th class="r">${L('Agreed', 'Pactado')}</th><th class="r">${L('Last charged', 'Último cobrado')}</th><th class="r">${L('Difference', 'Diferencia')}</th><th class="r">${L('Over, 12 months', 'Exceso, 12 meses')}</th></tr></thead><tbody>
      ${d.items.map((i) => `<tr><td>${esc(i.name)} <span class="tiny muted">${esc(i.sku)}</span></td><td>${esc(i.supplier)}</td><td class="r">${eur2(i.agreed)} <span class="tiny muted">${esc(i.unit || '')}</span></td><td class="r">${eur2(i.lastCharged)}</td><td class="r ${i.diffPct > 0.05 ? 'bad' : ''}">${i.diffPct > 0.05 ? '+' + dec(i.diffPct, 1) + '%' : '–'}</td><td class="r ${i.over > 0 ? 'bad' : ''}">${i.over > 0 ? eur(i.over) : '–'}</td></tr>`).join('')}</tbody></table></div></section>
    <section class="card"><h3>${L('Invoice lines to look at', 'Líneas de factura a revisar')}</h3><div class="scroll"><table class="num"><thead><tr><th>${L('Date', 'Fecha')}</th><th>${L('Invoice', 'Factura')}</th><th>${L('Line', 'Línea')}</th><th class="r">${L('Qty', 'Cant.')}</th><th class="r">${L('Charged', 'Cobrado')}</th><th class="r">${L('Agreed', 'Pactado')}</th><th class="r">${L('Over', 'Exceso')}</th><th></th></tr></thead><tbody>
      ${d.lines.map((l) => `<tr><td>${esc(new Date(l.date).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: '2-digit' }))}</td><td>${esc(l.supplier)} · ${esc(l.invoice)}</td><td>${esc(l.description || '')}</td><td class="r">${dec(l.qty, 0)}</td><td class="r">${eur2(l.unitCharged)}</td><td class="r">${l.unitAgreed == null ? '–' : eur2(l.unitAgreed)}</td><td class="r">${l.over == null ? eur2(l.charged) : eur2(l.over)}</td><td><span class="pill ${STATUS[l.status][0]}">${STATUS[l.status][1]}</span></td></tr>`).join('') || `<tr><td>${L('Every line matches the agreed prices.', 'Todas las líneas coinciden con lo pactado.')}</td></tr>`}</tbody></table></div></section>
    <section class="card"><h2>${L('Agreed rate cards', 'Tarifas pactadas')}</h2><div class="scroll"><table class="num"><thead><tr><th>${L('Supplier', 'Proveedor')}</th><th>SKU</th><th>${L('Item', 'Artículo')}</th><th class="r">${L('Agreed price', 'Precio pactado')}</th><th>${L('Valid', 'Vigencia')}</th></tr></thead><tbody>
      ${d.cards.map((c) => `<tr><td>${esc(c.supplier)}</td><td class="tiny">${esc(c.sku)}</td><td>${esc(c.name || '')}</td><td class="r">${eur2(c.agreed)} <span class="tiny muted">${esc(c.unit || '')}</span></td><td class="tiny">${c.valid_to ? L('until ', 'hasta ') + esc(String(c.valid_to).slice(0, 10)) : L('open-ended', 'sin fin')}</td></tr>`).join('')}</tbody></table></div>
      <details><summary class="small">${L('Add or update agreed prices', 'Añadir o actualizar precios pactados')}</summary>${stepUpForm}<form data-submit="rates" class="list"><label class="field small">CSV<textarea name="csv" rows="5" placeholder="supplier,sku,name,unit,price,valid_from,valid_to"></textarea></label><div><button class="btn small">${L('Import', 'Importar')}</button></div></form></details>
      <div class="tiny muted">${L('Invoice lines come from your accounts system (Xero bills or Holded purchases), matched to the agreed price by supplier and SKU on the invoice date.', 'Las líneas de factura vienen de tu contabilidad (gastos de Xero o compras de Holded), comparadas con el precio pactado por proveedor y SKU en la fecha de la factura.')}</div></section>`,
    acts: { ...finActs, claim: async (el) => { const r = await api('/api/finance/claim', { method: 'POST', body: { kind: 'supplier', supplier: el.dataset.v } }); toast(L(`Rafa (Revenue recovery) drafted the credit-note request for ${eur(r.value)}. It’s in your inbox for approval.`, `Rafa (Recuperación de ingresos) ha redactado la petición de abono por ${eur(r.value)}. Está en tu bandeja para aprobarla.`), 7000); } },
    submits: { ...stepUpSubmit, rates: async (f) => { const r = await api('/api/finance/suppliers/ratecard', { method: 'POST', body: { csv: f.csv.value } }); toast(L(`Saved ${r.ok} agreed prices${r.skipped ? `, skipped ${r.skipped}` : ''}.`, `Guardados ${r.ok} precios${r.skipped ? `, ${r.skipped} omitidos` : ''}.`)); ctx.rerender(); } }
  };
}

export const pages3 = {
  // ---------------- Sales ----------------
  async sales(ctx) {
    const st = ctx.state; const period = st.salesPeriod || 'month';
    const d = await api(`/api/sales?period=${period}`);
    const k = d.kpis, labels = d.buckets.map((b) => bucketLabel(b.b, d.unit));
    const cats = [...new Set(d.buckets.flatMap((b) => Object.keys(b.byCategory)))].sort((a, b) => d.buckets.reduce((t, x) => t + (x.byCategory[b] || 0), 0) - d.buckets.reduce((t, x) => t + (x.byCategory[a] || 0), 0));
    const curName = { day: L('Today', 'Hoy'), week: L('This week', 'Esta semana'), month: L('This month', 'Este mes'), quarter: L('This quarter', 'Este trimestre'), year: L('This year', 'Este año') }[period];
    return {
      html: `<div class="split"><div><div class="eyebrow">${L('Sales', 'Ventas')}</div><h1>${L('Sales report', 'Informe de ventas')}</h1></div>${seg(PERIODS(), period, 'period')}</div>
      <div class="kpis">
        <div class="kpi dark num"><div class="tiny">${curName}${L(', so far', ', hasta ahora')}</div><div class="v">${eur(k.current)}</div><div class="tiny">${L('vs the same point last', 'frente al mismo punto del')} ${({ day: L('day', 'día anterior'), week: L('week', 'semana pasada'), month: L('month', 'mes pasado'), quarter: L('quarter', 'trimestre pasado'), year: L('year', 'año pasado') })[period]} ${chg(k.changePct)}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Same point last year', 'Mismo punto del año pasado')}</div><div class="v">${eur(k.sameLastYear)}</div><div class="tiny">${chg(k.vsLastYearPct)}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Total in this view', 'Total en esta vista')}</div><div class="v">${eur(k.totalRange)}</div><div class="tiny muted">${labels.length} ${L('periods', 'periodos')}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Win rate (CRM)', 'Tasa de cierre (CRM)')}</div><div class="v">${k.winRate == null ? '–' : dec(k.winRate, 0) + '%'}</div><div class="tiny muted">${k.won} ${L('won', 'ganadas')} · ${k.lost} ${L('lost', 'perdidas')}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Average deal won', 'Venta media ganada')}</div><div class="v">${eur(k.avgDeal)}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Open pipeline', 'Embudo abierto')}</div><div class="v">${eur(k.pipeline)}</div><div class="tiny muted">${L('weighted', 'ponderado')} ${eur(k.weighted)}</div></div>
      </div>
      <section class="card"><h2>${L('Revenue by line', 'Ingresos por línea')}</h2>${chart({ labels, bars: cats.map((c, i) => ({ name: c, color: CAT[i % CAT.length], values: d.buckets.map((b) => b.byCategory[c] || 0) })), lines: [{ name: L('CRM deals won', 'Ventas CRM ganadas'), color: C3.warn, values: d.buckets.map((b) => b.wonValue), dots: true }], note: L('Revenue by line and CRM deals won', 'Ingresos por línea y ventas CRM ganadas') })}
        <div class="tiny muted">${L('The latest period is still in progress. Revenue comes from your payment, booking and accounts connections; deals from your CRM.', 'El último periodo aún está en curso. Los ingresos vienen de tus conexiones de pagos, reservas y contabilidad; las oportunidades, de tu CRM.')}</div></section>
      <div class="grid2">
        <section class="card"><h3>${L('Where the money came from', 'De dónde vino el dinero')}</h3><table class="num"><thead><tr><th>${L('Channel or customer', 'Canal o cliente')}</th><th></th><th class="r">${L('Revenue', 'Ingresos')}</th><th class="r">${L('Share', 'Peso')}</th></tr></thead><tbody>
          ${d.channels.map((c) => `<tr><td>${esc(c.name)}</td><td class="w22"><div class="bar"><i data-w="${(c.share / Math.max(1, d.channels[0].share)) * 100}"></i></div></td><td class="r">${eur(c.value)}</td><td class="r">${dec(c.share, 1)}%</td></tr>`).join('')}</tbody></table></section>
        <section class="card"><h3>${L('By salesperson (CRM)', 'Por comercial (CRM)')}</h3><table class="num"><thead><tr><th>${L('Owner', 'Responsable')}</th><th class="r">${L('Won', 'Ganadas')}</th><th class="r">${L('Win rate', 'Tasa')}</th><th class="r">${L('Won value', 'Valor ganado')}</th><th class="r">${L('Open', 'Abierto')}</th></tr></thead><tbody>
          ${d.people.map((p) => `<tr><td>${esc(p.name)}</td><td class="r">${p.won}</td><td class="r">${p.winRate == null ? '–' : dec(p.winRate, 0) + '%'}</td><td class="r">${eur(p.wonValue)}</td><td class="r">${eur(p.openValue)}</td></tr>`).join('') || `<tr><td>${L('No deals in this view.', 'Sin oportunidades en esta vista.')}</td></tr>`}</tbody></table></section>
      </div>
      <section class="card"><h3>${L('Open deals, biggest weighted value first', 'Oportunidades abiertas, de mayor a menor valor ponderado')}</h3><div class="scroll"><table class="num"><thead><tr><th>${L('Deal', 'Oportunidad')}</th><th>${L('Customer', 'Cliente')}</th><th>${L('Stage', 'Fase')}</th><th class="r">${L('Value', 'Valor')}</th><th class="r">${L('Chance', 'Probabilidad')}</th><th class="r">${L('Weighted', 'Ponderado')}</th><th>${L('Expected', 'Previsto')}</th><th>${L('Owner', 'Responsable')}</th></tr></thead><tbody>
        ${d.openDeals.map((o) => `<tr><td>${esc(o.name)}</td><td>${esc(o.customer || '')}</td><td>${esc(o.stage || '')}</td><td class="r">${eur(o.value)}</td><td class="r">${dec(o.probability * 100, 0)}%</td><td class="r"><b>${eur(o.value * o.probability)}</b></td><td>${o.expected ? new Date(o.expected).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) : '–'}</td><td>${esc(o.owner || '–')}</td></tr>`).join('') || `<tr><td>${L('No open deals.', 'No hay oportunidades abiertas.')}</td></tr>`}</tbody></table></div></section>`,
      after: paintSwatches,
      acts: { period: (el) => { st.salesPeriod = el.dataset.v; ctx.rerender(); } }
    };
  },

  // ---------------- Finance (owner only) ----------------
  async finance(ctx) {
    const st = ctx.state;
    const view = st.finView || 'overview';
    const finTabs = `<div class="tabs3d" role="tablist">${[['overview', L('Money, costs and stock', 'Dinero, costes y existencias')], ['payments', L('Card payments audit', 'Auditoría de pagos con tarjeta')], ['suppliers', L('Supplier prices', 'Precios de proveedores')]]
      .map(([id, label]) => `<a role="tab" href="#/finance" data-act="finView" data-v="${id}" class="${view === id ? 'on' : ''}" aria-selected="${view === id}">${esc(label)}</a>`).join('')}</div>`;
    const finActs = { finView: (el) => { st.finView = el.dataset.v; ctx.rerender(); } };
    if (view === 'payments') return paymentsView(ctx, finTabs, finActs);
    if (view === 'suppliers') return suppliersView(ctx, finTabs, finActs);
    const period = st.finPeriod || 'month';
    const d = await api(`/api/finance/report?period=${period}`);
    const k = d.kpis, labels = d.buckets.map((b) => bucketLabel(b.b, period));
    const STATE = { low: ['harm', L('Reorder now', 'Pedir ya')], over: ['warn', L('Too much stock', 'Exceso')], slow: ['warn', L('Not moving', 'Sin movimiento')], ok: ['ok', L('OK', 'Bien')] };
    const agingMax = Math.max(1, ...d.aging.map((a) => a.value));
    return {
      html: `${finTabs}<div class="split"><div><div class="eyebrow">${L('Finance · owner only', 'Finanzas · solo dirección')}</div><h1>${L('Money in, money out', 'Lo que entra y lo que sale')}</h1></div>${seg(PERIODS(), period, 'period')}</div>
      <div class="kpis">
        <div class="kpi num"><div class="tiny muted">${L('Revenue', 'Ingresos')}</div><div class="v">${eur(k.revenue)}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Costs', 'Costes')}</div><div class="v">${eur(k.costs)}</div></div>
        <div class="kpi dark num"><div class="tiny">${L('Operating profit', 'Beneficio operativo')}</div><div class="v">${eur(k.profit)}</div><div class="tiny">${L('margin', 'margen')} ${k.margin == null ? '–' : dec(k.margin, 1) + '%'}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Customers owe you (overdue)', 'Te deben (vencido)')}</div><div class="v">${eur(k.receivablesOverdue)}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Bills due in 30 days', 'Facturas a pagar en 30 días')}</div><div class="v">${eur(k.payablesNext30)}</div><div class="tiny muted">${k.payablesCount} ${L('bills', 'facturas')}</div></div>
        <div class="kpi num"><div class="tiny muted">${L('Stock value (at cost)', 'Valor de existencias (a coste)')}</div><div class="v">${eur(k.stockValue)}</div></div>
      </div>
      <section class="card"><h2>${L('Revenue, costs and profit', 'Ingresos, costes y beneficio')}</h2>${chart({ labels, stacked: false, bars: [{ name: L('Revenue', 'Ingresos'), color: C3.green, values: d.buckets.map((b) => b.revenue) }, { name: L('Costs', 'Costes'), color: C3.sand, values: d.buckets.map((b) => b.costs) }], lines: [{ name: L('Profit', 'Beneficio'), color: C3.terra, values: d.buckets.map((b) => b.profit), dots: true }], note: L('Revenue, costs and profit', 'Ingresos, costes y beneficio') })}
        <div class="tiny muted">${L('Costs are bills by the date issued, from your accounts system. Payroll is included as a monthly bill. The latest period is still in progress, so its profit is low until the month closes.', 'Los costes son facturas por fecha de emisión, desde tu contabilidad. Las nóminas se incluyen como una factura mensual. El último periodo sigue en curso, así que su beneficio es bajo hasta que cierre el mes.')}</div></section>
      <div class="grid2">
        <section class="card"><h3>${L('Costs by category', 'Costes por categoría')}</h3><table class="num"><thead><tr><th>${L('Category', 'Categoría')}</th><th class="r">${L('This view', 'Esta vista')}</th><th class="r">${L('Before', 'Antes')}</th><th class="r">${L('Change', 'Cambio')}</th></tr></thead><tbody>
          ${d.costs.map((c) => `<tr><td>${esc(c.category)}</td><td class="r">${eur(c.value)}</td><td class="r">${eur(c.previous)}</td><td class="r">${chg(c.changePct, true)}</td></tr>`).join('')}</tbody></table>
          <div class="tiny muted">${L('“Before” is the same length of time just before this view.', '«Antes» es el mismo tiempo justo antes de esta vista.')}</div></section>
        <section class="card"><h3>${L('Money owed to you, by age', 'Lo que te deben, por antigüedad')}</h3><div class="list">${d.aging.map((a) => `<div><div class="split small"><span>${esc(i18n.lang === 'es' ? ({ 'Not yet due': 'No vencido', '1 to 30 days': '1 a 30 días', '31 to 60 days': '31 a 60 días', '61 to 90 days': '61 a 90 días', 'Over 90 days': 'Más de 90 días' })[a.bucket] : a.bucket)}</span><b>${eur(a.value)}${a.count ? ` · ${a.count} ${a.count === 1 ? L('invoice', 'factura') : L('invoices', 'facturas')}` : ''}</b></div><div class="bar ${/Over|61/.test(a.bucket) ? 'red' : ''}"><i data-w="${(a.value / agingMax) * 100}"></i></div></div>`).join('')}</div>
          ${d.overdue.length ? `<h3>${L('Overdue invoices', 'Facturas vencidas')}</h3><table class="num"><tbody>${d.overdue.map((o) => `<tr><td>${esc(o.number)}</td><td>${esc(o.party)}</td><td class="r">${eur(o.value)}</td><td class="r"><span class="pill ${o.days > 60 ? 'harm' : 'warn'}">${o.days} ${L('days late', 'días de retraso')}</span></td></tr>`).join('')}</tbody></table><div><a class="btn small" href="#/approvals">${L('See Rafa’s reminders', 'Ver los recordatorios de Rafa')}</a></div>` : ''}</section>
      </div>
      <section class="card"><h2>${L('Stock', 'Existencias')}</h2><div class="scroll"><table class="num"><thead><tr><th>${L('Item', 'Artículo')}</th><th>${L('Category', 'Categoría')}</th><th class="r">${L('In stock', 'En stock')}</th><th class="r">${L('Reorder at', 'Pedir en')}</th><th class="r">${L('Days of cover', 'Días de cobertura')}</th><th class="r">${L('Value', 'Valor')}</th><th class="r">${L('Margin', 'Margen')}</th><th>${L('State', 'Estado')}</th></tr></thead><tbody>
        ${d.stock.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${esc(i.category || '')}</td><td class="r">${i.qty}</td><td class="r">${i.reorder ?? '–'}</td><td class="r">${i.daysCover == null ? '–' : Math.round(i.daysCover)}</td><td class="r">${eur(i.value)}</td><td class="r">${i.margin == null ? '–' : dec(i.margin, 0) + '%'}</td><td><span class="pill ${STATE[i.state][0]}">${STATE[i.state][1]}</span></td></tr>`).join('') || `<tr><td>${L('Connect your accounts or stock system to see stock.', 'Conecta tu contabilidad o sistema de existencias para verlas.')}</td></tr>`}</tbody></table></div>
        <div class="tiny muted">${L('Days of cover = stock ÷ average daily use. Over 120 days counts as too much stock; no use in 60 days counts as not moving.', 'Días de cobertura = existencias ÷ consumo medio diario. Más de 120 días es exceso; sin uso en 60 días es sin movimiento.')}</div></section>
      <div class="tiny muted">${L('Read-only from your finance connections. Opening this page is recorded in the audit trail.', 'Solo lectura desde tus conexiones financieras. Abrir esta página queda registrado en la auditoría.')}</div>`,
      after: paintSwatches,
      acts: { ...finActs, period: (el) => { st.finPeriod = el.dataset.v; ctx.rerender(); } }
    };
  },

  // ---------------- Outlook: forecast and the agents' strategic assessment ----------------
  async outlook(ctx) {
    const st = ctx.state; st.fc = st.fc || { improve: 10, decline: 10, horizon: 12 };
    const [f, s] = await Promise.all([api(`/api/forecast?horizon=${st.fc.horizon}&improve=${st.fc.improve}&decline=${st.fc.decline}`), api(`/api/strategy?lang=${i18n.lang}`)]);
    const owner = ctx.me.user.role === 'owner';
    const hist = f.history.slice(-12), labels = [...hist.map((h) => bucketLabel(h.b, 'month')), ...f.points.map((p) => bucketLabel(p.b, 'month'))];
    const pad = (arr, before) => [...Array(before).fill(null), ...arr];
    const lastActual = hist[hist.length - 1].value;
    const join = (k) => [...Array(hist.length - 1).fill(null), lastActual, ...f.points.map((p) => p[k])];
    const T = f.totals, last12 = f.last12;
    const AG = { mara: 'Mara', clara: 'Clara', rafa: 'Rafa', marco: 'Marco', vega: 'Vega', nico: 'Nico', leo: 'Leo', sol: 'Sol', ada: 'Ada' };
    const conf = { high: L('High confidence', 'Confianza alta'), medium: L('Medium confidence', 'Confianza media'), low: L('Low confidence', 'Confianza baja') };
    const effort = { S: L('Quick win', 'Rápido'), M: L('A few weeks', 'Unas semanas'), L: L('Bigger project', 'Proyecto mayor') };
    const card = (x) => `<div class="item strat ${x.status}"><div class="body"><div class="row"><span class="pill ai">${esc(agentLabel(x.agent))}</span><span class="pill">${esc(AREA_NAME(x.area))}</span><span class="pill ${x.confidence === 'high' ? 'ok' : x.confidence === 'low' ? 'warn' : ''}">${conf[x.confidence]}</span><span class="pill">${effort[x.effort]}</span>${x.status === 'planned' ? `<span class="pill ok">${L('Task created', 'Tarea creada')}</span>` : ''}${x.status === 'dismissed' ? `<span class="pill">${L('Dismissed', 'Descartado')}</span>` : ''}</div>
        <div class="t">${esc(x.title)}</div><div class="small">${esc(roleify(x.finding))}</div>
        <ul class="small">${x.actions.map((a) => `<li>${esc(roleify(a))}</li>`).join('')}</ul>
        <div class="tiny muted">${x.impact ? `${L('Worth about', 'Valor aproximado')} <b>${eur(x.impact)}</b> ${esc(x.impactNote)}. ` : esc(x.impactNote ? x.impactNote.charAt(0).toUpperCase() + x.impactNote.slice(1) + '. ' : '')}${L('From', 'Fuente')}: ${esc(x.sources.join(', '))}.</div></div>
        ${owner ? `<div class="row"><a class="btn line small" href="#/modules?focus=${esc(x.area)}">${L('See the', 'Ver el módulo de')} ${esc(AREA_NAME(x.area))}${L(' module and agents', '')}</a></div>` : ''}
        ${owner ? `<div class="row">${x.status === 'new' ? `<button class="btn small" data-act="plan" data-id="${esc(x.id)}">${L('Make it a task', 'Convertir en tarea')}</button><button class="btn line small" data-act="dismiss" data-id="${esc(x.id)}">${L('Dismiss', 'Descartar')}</button>` : `<button class="btn line small" data-act="reset" data-id="${esc(x.id)}">${L('Undo', 'Deshacer')}</button>`}</div>` : ''}</div>`;
    const ctl = (key, label, opts) => `<label class="field small">${label}<select data-change="fc" name="${key}">${opts.map((v) => `<option value="${v}" ${st.fc[key] === v ? 'selected' : ''}>${key === 'horizon' ? v + L(' months', ' meses') : v + '%'}</option>`).join('')}</select></label>`;
    return {
      html: `<div><div class="eyebrow">${L('Management', 'Dirección')}</div><h1>${L('Where the business is heading, and what to do about it', 'Hacia dónde va el negocio y qué hacer')}</h1></div>
      <section class="card strong"><h2>${L('Your agents’ assessment', 'La valoración de tus agentes')}</h2><div>${esc(s.summary)}</div></section>
      <section class="card"><div class="split"><h2>${L('Sales forecast', 'Previsión de ventas')}</h2><div class="row">${ctl('improve', L('If it improves by', 'Si mejora un'), [5, 10, 15, 20, 30])}${ctl('decline', L('If it declines by', 'Si empeora un'), [5, 10, 15, 20, 30])}${ctl('horizon', L('Look ahead', 'Horizonte'), [6, 12, 18, 24])}</div></div>
        ${chart({ labels, h: 300, bars: [{ name: L('Actual', 'Real'), color: C3.green, values: [...hist.map((h) => h.value), ...f.points.map(() => 0)] }], lines: [
          { name: L('Improve', 'Mejora'), color: C3.ok, values: join('improve'), dashed: true }, { name: L('Same trajectory', 'Misma trayectoria'), color: C3.ink, values: join('same') }, { name: L('Decline', 'Empeora'), color: C3.bad, values: join('decline'), dashed: true }],
          band: { low: pad(f.points.map((p) => p.low), hist.length), high: pad(f.points.map((p) => p.high), hist.length) }, note: L('Monthly revenue with three forecast scenarios', 'Ingresos mensuales con tres escenarios de previsión') })}
        <div class="scroll"><table class="num"><thead><tr><th>${L('Next', 'Próximos')}</th><th class="r">${L('Decline', 'Empeora')} (−${st.fc.decline}%)</th><th class="r">${L('Same trajectory', 'Misma trayectoria')}</th><th class="r">${L('Improve', 'Mejora')} (+${st.fc.improve}%)</th><th class="r">${L('Already in the pipeline (weighted)', 'Ya en el embudo (ponderado)')}</th></tr></thead><tbody>
          ${Object.entries(T).map(([m, v]) => `<tr><td>${m} ${L('months', 'meses')}</td><td class="r">${eur(v.decline)}</td><td class="r"><b>${eur(v.same)}</b></td><td class="r">${eur(v.improve)}</td><td class="r">${eur(v.pipeline)}</td></tr>`).join('')}</tbody></table></div>
        <div class="kpis"><div class="kpi num"><div class="tiny muted">${L('Last 12 months', 'Últimos 12 meses')}</div><div class="v">${eur(last12)}</div><div class="tiny">${L('vs the 12 before', 'frente a los 12 anteriores')} ${chg(f.growth12)}</div></div>
          <div class="kpi num"><div class="tiny muted">${L('Last 3 months vs last year', 'Últimos 3 meses frente al año pasado')}</div><div class="v">${chg(f.momentum3)}</div></div>
          <div class="kpi num"><div class="tiny muted">${L('Underlying trend', 'Tendencia de fondo')}</div><div class="v">${f.trendPerMonth >= 0 ? '+' : '−'}${eur(Math.abs(f.trendPerMonth))}</div><div class="tiny muted">${L('a month, after seasonality', 'al mes, sin estacionalidad')}</div></div></div>
        <div class="tiny muted">${L('How it works: we take out your normal seasonal pattern (from 24 months of history), start from the last 3 months, add the trend of the last 12 months (fading over time so one soft quarter isn’t projected forever), and put the season back. Improve and decline build up over 6 months. The shaded range is where 8 in 10 months would land if the next year behaves like the last. This is a forecast, not a promise: treat anything beyond 6 months as a direction, not a number.', 'Cómo funciona: quitamos tu patrón de temporada habitual (con 24 meses de historia), partimos de los últimos 3 meses, añadimos la tendencia de los últimos 12 (que se va atenuando para no proyectar para siempre un trimestre flojo) y volvemos a aplicar la temporada. Mejora y empeora se alcanzan en 6 meses. La zona sombreada es donde caerían 8 de cada 10 meses si el próximo año se comporta como el último. Es una previsión, no una promesa: más allá de 6 meses, tómala como dirección, no como cifra.')}</div></section>
      <section class="card"><div class="split"><h2>${L('Strategy suggestions', 'Sugerencias de estrategia')}</h2><span class="tiny muted">${L('Biggest value first. Nothing happens until you make it a task.', 'Primero lo de más valor. No pasa nada hasta que lo conviertes en tarea.')}</span></div>
        <div class="list">${s.items.map(card).join('') || `<div class="muted">${L('Nothing urgent.', 'Nada urgente.')}</div>`}</div>
        <div class="tiny muted">${L('Each suggestion comes from your own numbers (revenue, CRM, invoices, bills and stock). Impact figures are estimates with the assumption written next to them. Making one a task gives you its first step in your task list.', 'Cada sugerencia sale de tus propios números (ingresos, CRM, facturas, gastos y existencias). Las cifras de impacto son estimaciones con la hipótesis escrita al lado. Convertir una en tarea te pone su primer paso en tu lista de tareas.')}</div></section>`,
      after: paintSwatches,
      changes: { fc: (el) => { st.fc[el.name] = Number(el.value); ctx.rerender(); } },
      acts: {
        plan: async (el) => { await api(`/api/strategy/${el.dataset.id}`, { method: 'POST', body: { action: 'plan' } }); toast(L('Added to your task list.', 'Añadido a tus tareas.')); ctx.rerender(); },
        dismiss: async (el) => { await api(`/api/strategy/${el.dataset.id}`, { method: 'POST', body: { action: 'dismiss' } }); ctx.rerender(); },
        reset: async (el) => { await api(`/api/strategy/${el.dataset.id}`, { method: 'POST', body: { action: 'reset' } }); ctx.rerender(); }
      }
    };
  },

  // ---------------- Systems and connections, in 3D ----------------
  async systems(ctx) {
    const st = ctx.state;
    const d = await api('/api/infrastructure');
    const STATUS = { connected: C3.ok, error: C3.bad, off: C3.idle, pending: C3.warn };
    const stName = (s) => ({ connected: L('Connected', 'Conectado'), error: L('Has a problem', 'Tiene un problema'), off: L('Not connected', 'Sin conectar'), pending: L('Waiting', 'Pendiente') }[s] || s);
    const build = () => {
      const items = [], links = [];
      const core = [{ id: 'core:brain', x: 0, y: -2.2 }, { id: 'core:audit', x: -2, y: 1.4 }, { id: 'core:ledger', x: 2, y: 1.4 }];
      d.core.forEach((c, i) => items.push({ kind: 'disc', id: core[i].id, x: core[i].x, y: core[i].y, w: 2.6, h: 1.4, color: i === 0 ? C3.green : i === 1 ? C3.ink : C3.mid, label: i18n.lang === 'es' ? ({ brain: 'Cerebro', audit: 'Auditoría', ledger: 'Registro de valor' })[c.id] : c.name, always: true }));
      const agents = d.agents.filter((a) => a.enabled);
      const maxA = Math.max(1, ...agents.map((a) => a.actions24h));
      const pos = {};
      agents.forEach((a, i) => {
        const t = (i / agents.length) * Math.PI * 2, R = 10;
        pos[a.id] = [Math.cos(t) * R, Math.sin(t) * R];
        items.push({ kind: 'box', id: 'agent:' + a.id, x: pos[a.id][0], y: pos[a.id][1], w: 1.6, d: 1.6, h: 0.6 + (a.actions24h / maxA) * 3.2, color: AREA[a.area] || C3.mid, label: agentLabel(a.id), sub: `${a.actions24h} ${L('actions, 24 h', 'acciones, 24 h')}`, glow: a.actions24h ? C3.ok : null });
        links.push({ from: [pos[a.id][0], pos[a.id][1], 0.4], to: [core[2].x, core[2].y, 1.2], color: 'rgba(64,86,52,.22)', width: 1, packets: a.actions24h ? 1 : 0, speed: 0.15 + (a.actions24h / maxA) * 0.25, packetColor: C3.ok });
        links.push({ from: [pos[a.id][0], pos[a.id][1], 0.4], to: [core[0].x, core[0].y, 1.4], color: 'rgba(64,86,52,.12)', width: 1 });
      });
      d.systems.forEach((sy, i) => {
        const t = (i / d.systems.length) * Math.PI * 2 + 0.2, R = 19, x = Math.cos(t) * R, y = Math.sin(t) * R;
        const col = STATUS[sy.status] || C3.idle;
        items.push({ kind: 'box', id: 'system:' + sy.id, x, y, w: 2.4, d: 2.4, h: sy.status === 'off' ? 0.8 : 2.4, color: sy.finance ? '#DCE5D2' : C3.card, label: sy.name, sub: stName(sy.status), glow: col, always: sy.status !== 'off' });
        const a = pos[sy.agent];
        if (a) links.push({ from: [x, y, 1], to: [a[0], a[1], 0.6], color: sy.status === 'error' ? C3.bad : sy.status === 'connected' ? C3.green : C3.line, dashed: sy.status !== 'connected', width: sy.status === 'connected' ? 2 : 1.2, packets: sy.status === 'connected' ? 2 : 0, speed: 0.22, packetColor: sy.finance ? C3.blue : C3.green, reverse: !sy.write || !sy.write.length });
      });
      return { items, links, floor: { w: 46, d: 46, grid: 4, color: '#F6F8F1' } };
    };
    const panelFor = (id) => {
      if (!id) return `<h3>${L('How it fits together', 'Cómo encaja todo')}</h3><div class="small muted">${L('Your systems sit on the outside, your agents in the middle ring, and the brain, audit trail and value ledger at the centre. ', 'Tus sistemas están fuera, tus agentes en el anillo central y el cerebro, la auditoría y el registro de valor en el centro. ')}${L('Drag to turn, scroll to zoom, Shift and drag to move. Select anything to see what it does.', 'Arrastra para girar, rueda para acercar, Mayús y arrastra para moverte. Selecciona algo para ver qué hace.')}</div>
        <div class="legend small"><span><i class="lg ok"></i>${L('Connected: data flowing', 'Conectado: datos fluyendo')}</span><span><i class="lg bad"></i>${L('Has a problem', 'Tiene un problema')}</span><span><i class="lg idle"></i>${L('Not connected yet', 'Sin conectar todavía')}</span><span><i class="lg fin"></i>${L('Blue packets: finance data (read-only)', 'Paquetes azules: datos financieros (solo lectura)')}</span></div>
        <div class="kpis"><div class="kpi num"><div class="tiny muted">${L('Connected', 'Conectados')}</div><div class="v">${d.systems.filter((s) => s.status === 'connected').length} / ${d.systems.length}</div></div><div class="kpi num"><div class="tiny muted">${L('Agents on', 'Agentes activos')}</div><div class="v">${d.agents.filter((a) => a.enabled).length}</div></div></div>`;
      const [type, key] = id.split(':');
      if (type === 'system') {
        const s = d.systems.find((x) => x.id === key); const ag = d.agents.find((a) => a.id === s.agent);
        return `<div class="eyebrow">${s.finance ? L('Finance system · high security', 'Sistema financiero · alta seguridad') : L('Connected system', 'Sistema conectado')}</div><h2>${esc(s.name)}</h2>
          <div class="row"><span class="pill ${s.status === 'connected' ? 'ok' : s.status === 'error' ? 'harm' : 'warn'}">${stName(s.status)}</span><span class="pill">${L('Risk', 'Riesgo')}: ${esc(s.risk)}</span>${s.mode ? `<span class="pill">${esc(s.mode)}</span>` : ''}</div>
          ${s.examples ? `<div class="tiny muted">${esc(s.examples)}</div>` : ''}<div class="small"><b>${L('Reads', 'Lee')}:</b> ${esc(s.read.join(', ') || '–')}</div><div class="small"><b>${L('Writes', 'Escribe')}:</b> ${esc(s.write.join(', ') || L('Nothing: read-only', 'Nada: solo lectura'))}</div>
          <div class="small">${L('Looked after by', 'Lo atiende')} <b>${esc(agentLabel(s.agent))}</b>.</div>
          ${s.lastSync ? `<div class="tiny muted">${L('Last sync', 'Última sincronización')}: ${i18n.date(s.lastSync)}</div>` : ''}${s.lastError ? `<div class="notice">${esc(s.lastError)}</div>` : ''}
          <div class="row"><a class="btn small" href="#/settings">${s.status === 'connected' ? L('Manage', 'Gestionar') : L('Connect', 'Conectar')}</a>${s.status === 'error' || s.faults ? `<a class="btn ghost small" href="#/reports">${L('Ask Bruno to fix it', 'Pedir a Bruno que lo arregle')}</a>` : ''}</div>`;
      }
      if (type === 'agent') {
        const a = d.agents.find((x) => x.id === key); const sys = d.systems.filter((s) => s.agent === key);
        return `<div class="eyebrow">${esc(AREA_NAME(a.area))}</div><h2>${esc(a.name)} · ${esc(i18n.lang === 'es' ? a.titleEs : a.title)}</h2><div class="small">${a.actions24h} ${L('actions in the last 24 hours, each logged to the value ledger and the audit trail.', 'acciones en las últimas 24 horas, cada una anotada en el registro de valor y en la auditoría.')}</div>
          <div class="small"><b>${L('Systems', 'Sistemas')}:</b> ${esc(sys.map((s) => s.name).join(', ') || L('Works from the brain only', 'Trabaja solo con el cerebro'))}</div><a class="btn small" href="#/office">${L('See in the office', 'Ver en la oficina')}</a>`;
      }
      return { 'core:brain': `<h2>${L('Company brain', 'Cerebro de la empresa')}</h2><div class="small">${L('Your prices, policies and know-how. Every agent reads from it; it is searchable and every change is logged.', 'Tus precios, normas y saber hacer. Todos los agentes leen de aquí; se puede buscar y cada cambio queda anotado.')}</div><a class="btn small" href="#/brain">${L('Open the brain', 'Abrir el cerebro')}</a>`,
        'core:audit': `<h2>${L('Audit trail', 'Registro de auditoría')}</h2><div class="small">${L('Every action, by a person or an agent, in a tamper-evident chain.', 'Cada acción, de una persona o un agente, en una cadena a prueba de manipulaciones.')}</div><a class="btn small" href="#/audit">${L('Open the audit trail', 'Abrir la auditoría')}</a>`,
        'core:ledger': `<h2>${L('Time and value ledger', 'Registro de tiempo y valor')}</h2><div class="small">${L('Minutes saved and revenue, per action. This is what Impact and pricing are built on.', 'Minutos ahorrados e ingresos, por acción. En esto se basan el impacto y el precio.')}</div><a class="btn small" href="#/savings">${L('See it in 3D', 'Verlo en 3D')}</a>` }[id] || '';
    };
    let view = null, timer = null;
    return {
      html: `${views3d('systems')}<div class="split"><div><div class="eyebrow">${L('Infrastructure', 'Infraestructura')}</div><h1>${d.systems.filter((s) => s.status === 'connected').length} ${L('systems connected to', 'sistemas conectados a')} ${d.agents.filter((a) => a.enabled).length} ${L('agents', 'agentes')}</h1></div>${ctrl3d()}</div>
        <div class="officeWrap"><canvas id="scene" class="scene3d" tabindex="0" aria-label="${L('3D map of systems, agents and connections', 'Mapa 3D de sistemas, agentes y conexiones')}"></canvas><aside class="card officePanel" id="scenePanel"><label class="field">${L('Inspect a system or agent', 'Explorar un sistema o agente')}<select data-system-picker><option value="">${L('Overview', 'Vista general')}</option>${build().items.map(item => `<option value="${esc(item.id)}">${esc(item.label)}</option>`).join('')}</select></label><div class="list" data-system-info aria-live="polite">${panelFor(st.sysSel)}</div></aside></div>
        <div class="tiny muted">${L('Bar height = how busy each agent was in the last 24 hours. Refreshed every 30 seconds.', 'Altura = actividad de cada agente en las últimas 24 horas. Se actualiza cada 30 segundos.')}</div>`,
      after: (root) => {
        const picker = root.querySelector('[data-system-picker]');
        const show = id => {
          st.sysSel = id;
          picker.value = id || '';
          root.querySelector('[data-system-info]').innerHTML = panelFor(id);
        };
        view = mountScene(root.querySelector('#scene'), build, { span: 52, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onSelect: hit => show(hit?.id || null) });
        picker.value = st.sysSel || '';
        if (st.sysSel) view.select(st.sysSel);
        picker.addEventListener('change', () => {
          show(picker.value || null);
          view.select(st.sysSel);
        });
        timer = setInterval(async () => { try { Object.assign(d, await api('/api/infrastructure')); view.update(); } catch {} }, 30000);
      },
      destroy: () => { clearInterval(timer); if (view) view.destroy(); },
      acts: { rot: (el) => view && view.rotate(Number(el.dataset.v)), zoom: (el) => view && view.zoomBy(Number(el.dataset.v)), reset: () => view && view.reset() }
    };
  },

  // ---------------- Ask HR: Paz answers from the HR policies, logs every question, opens confidential cases ----------------
  async askHr(ctx) {
    const st = ctx.state, mgmt = ctx.me.user.role !== 'staff', owner = ctx.me.user.role === 'owner';
    const log = await api('/api/hr/log');
    const RISK = { low: ['ok', L('Low risk', 'Riesgo bajo')], medium: ['warn', L('Medium risk', 'Riesgo medio')], high: ['harm', L('High risk', 'Riesgo alto')] };
    const STATUS = { answered: L('Answered', 'Respondida'), open: L('Open', 'Abierta'), in_review: L('In review', 'En revisión'), closed: L('Closed', 'Cerrada') };
    const CAT = (c) => ({ harassment: L('Harassment or bullying', 'Acoso'), grievance: L('Concern or grievance', 'Queja'), discipline: L('Conduct and discipline', 'Disciplina'), injury: L('Accident or injury', 'Accidente'), health: L('Health and absence', 'Salud y bajas'), pay: L('Pay', 'Salario'), contract: L('Contract', 'Contrato'), leave: L('Holidays and leave', 'Vacaciones y permisos'), conduct: L('Code of conduct', 'Conducta'), rota: L('Rota and shifts', 'Turnos'), whistleblowing: L('Wrongdoing report', 'Denuncia de irregularidad'), legal: L('Legal matter', 'Asunto legal'), general: L('General', 'General') }[c] || c);
    const res = st.hrLast;
    const needs = log.filter((q) => q.case_open && q.status !== 'closed');
    const row = (q) => `<div class="item"><div class="body"><div class="row"><span class="pill ${RISK[q.risk][0]}">${RISK[q.risk][1]}</span><span class="pill">${esc(CAT(q.category))}</span><span class="pill">${STATUS[q.status]}</span>${q.case_open ? `<span class="pill harm">${L('Confidential case', 'Caso confidencial')}</span>` : ''}${q.owner_only ? `<span class="pill">${L('Owner only', 'Solo propiedad')}</span>` : ''}</div>
      <div class="small">${mgmt ? `<b>${esc(q.asker || '')}</b> · ` : ''}${i18n.date(q.created_at)}</div>
      ${st.hrOpen === q.id ? `<div class="small"><b>${L('Question', 'Pregunta')}:</b> ${esc(q.question)}</div><div class="small"><b>${L('Paz answered', 'Paz respondió')}:</b><br>${esc(q.answer).replace(/\n/g, '<br>')}</div>${q.note ? `<div class="small"><b>${L('Note', 'Nota')}:</b> ${esc(q.note)}${q.handled_by_name ? ` (${esc(q.handled_by_name)})` : ''}</div>` : ''}
        ${mgmt && q.status !== 'closed' ? `<form class="row" data-submit="status"><input type="hidden" name="id" value="${q.id}"><input name="note" placeholder="${L('Add a note for the record (optional)', 'Añade una nota para el registro (opcional)')}"><select name="status">${['in_review', 'closed'].map((x) => `<option value="${x}">${STATUS[x]}</option>`).join('')}</select><button class="btn small">${L('Update', 'Actualizar')}</button></form>` : ''}` : ''}
      <button class="btn line small" data-act="toggle" data-v="${q.id}">${st.hrOpen === q.id ? L('Hide', 'Ocultar') : L('Read', 'Leer')}</button></div></div>`;
    return {
      html: `<div><div class="eyebrow">${L('People and HR', 'Personas y RR. HH.')}</div><h1>${L('Ask HR', 'Pregunta a RR. HH.')}</h1>
        <div class="small muted">${esc(agentLabel('paz'))} ${mgmt ? L('answers from your own HR and staff policies, rates the risk, and gives you the steps that protect the business. Every question is logged; the audit trail records the topic and risk, never the words.', 'responde con tus propias normas de RR. HH. y de personal, valora el riesgo y te da los pasos que protegen el negocio. Cada pregunta queda registrada; la auditoría guarda el tema y el riesgo, nunca el texto.') : L('answers from the staff handbook. Anything sensitive is passed in confidence to the right person, and raising a concern in good faith never counts against you.', 'responde con el manual del personal. Cualquier asunto delicado se pasa de forma confidencial a la persona adecuada, y plantear una preocupación de buena fe nunca cuenta en tu contra.')}</div></div>
        ${mgmt && needs.length ? `<div class="notice">${needs.length} ${L('confidential HR case(s) need a response.', 'caso(s) confidenciales de RR. HH. necesitan respuesta.')}</div>` : ''}
        <section class="card"><form class="list" data-submit="ask"><label class="field">${L('Your question', 'Tu pregunta')}<textarea name="text" rows="3" required placeholder="${mgmt ? L('For example: a waiter has been late four times this month. Can I give a written warning?', 'Por ejemplo: un camarero ha llegado tarde cuatro veces este mes. ¿Puedo darle una amonestación por escrito?') : L('For example: what do I do if I’m sick and can’t come in?', 'Por ejemplo: ¿qué hago si estoy enfermo y no puedo venir?')}"></textarea></label><div><button class="btn">${L('Ask Paz', 'Preguntar a Paz')}</button></div></form>
        <div class="row small"><span class="muted">${L('Try', 'Prueba')}:</span>${HR_EXAMPLES[mgmt ? 'mgmt' : 'staff'][i18n.lang === 'es' ? 'es' : 'en'].map((x) => `<button class="btn line small" data-act="try" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        ${res ? `<div class="card"><div class="row"><span class="pill ${RISK[res.risk][0]}">${RISK[res.risk][1]}</span><span class="pill">${esc(CAT(res.category))}</span>${res.caseOpen ? `<span class="pill harm">${L('Confidential case opened', 'Caso confidencial abierto')}</span>` : ''}</div><div>${esc(res.answer).replace(/\n/g, '<br>')}</div></div>` : ''}</section>
        <section class="card"><h2>${mgmt ? L('HR log', 'Registro de RR. HH.') : L('Your HR questions', 'Tus preguntas de RR. HH.')}</h2>
          ${mgmt && !owner ? `<div class="tiny muted">${L('Matters about a manager, wrongdoing reports and legal matters go to the owner only.', 'Los asuntos sobre un responsable, las denuncias de irregularidades y los asuntos legales van solo a la propiedad.')}</div>` : ''}
          <div class="list">${log.map(row).join('') || `<div class="muted small">${L('No questions yet.', 'Aún no hay preguntas.')}</div>`}</div></section>
        <div class="tiny muted">${L('Paz is not a lawyer. For sanctions, dismissals and legal questions she will always tell you to check with your employment adviser first.', 'Paz no es abogada. Para sanciones, despidos y asuntos legales siempre te dirá que lo consultes antes con tu asesor laboral.')}</div>`,
      acts: { toggle: (el) => { st.hrOpen = st.hrOpen === el.dataset.v ? null : el.dataset.v; ctx.rerender(); }, try: async (el) => { st.hrLast = await api('/api/hr/ask', { method: 'POST', body: { text: el.dataset.v, lang: i18n.lang } }); ctx.rerender(); } },
      submits: {
        ask: async (f) => { st.hrLast = await api('/api/hr/ask', { method: 'POST', body: { text: f.text.value, lang: i18n.lang } }); ctx.rerender(); },
        status: async (f) => { await api(`/api/hr/${f.id.value}`, { method: 'POST', body: { status: f.status.value, note: f.note.value || null } }); toast(L('Updated and logged.', 'Actualizado y registrado.')); ctx.rerender(); }
      }
    };
  },

  // ---------------- The company brain as a 3D library ----------------
  // Each folder is a shelf, each note a book (taller = longer), [[links]] arc between books as in Obsidian,
  // and the agents stand round the outside, reading from the shelves they use.
  async brainmap(ctx) {
    const st = ctx.state;
    const [g, agents] = await Promise.all([api('/api/brain/graph'), api('/api/agents').catch(() => [])]);
    const SHELF_COL = { business: C3.green, clients: C3.terra, people: '#8A6F4D', playbooks: C3.olive, policies: C3.blue, suppliers: '#7C8C6E', finance: C3.mid, runbooks: '#3E6A78', private: '#6B5B7B', unresolved: C3.idle, general: C3.mid };
    const SHELF_NAME = (s) => ({ business: L('Business', 'Negocio'), clients: L('Clients', 'Clientes'), people: L('People', 'Personas'), playbooks: L('Playbooks', 'Guías'), policies: L('Policies', 'Normas'), suppliers: L('Suppliers', 'Proveedores'), finance: L('Finance', 'Finanzas'), runbooks: L('Runbooks', 'Procedimientos'), private: L('Private notes', 'Notas privadas'), unresolved: L('Mentioned, no note yet', 'Mencionado, sin nota'), general: L('General', 'General') }[s] || s);
    const byId = Object.fromEntries(g.notes.map((n) => [n.id, n]));
    const shelves = g.shelves.filter((s) => s.notes);
    const pos = {}, centre = {};
    const R = 7 + shelves.length * 1.3;
    shelves.forEach((sh, i) => {
      const t = (i / shelves.length) * Math.PI * 2 - Math.PI / 2, cx = Math.cos(t) * R, cy = Math.sin(t) * R;
      centre[sh.id] = [cx, cy];
      const list = g.notes.filter((n) => n.shelf === sh.id), rr = list.length > 1 ? 1.3 + list.length * 0.32 : 0;
      list.forEach((n, j) => { const u = (j / list.length) * Math.PI * 2; pos[n.id] = [cx + Math.cos(u) * rr, cy + Math.sin(u) * rr]; });
    });
    const readers = {};
    shelves.forEach((sh) => sh.readers.forEach((a) => { (readers[a] = readers[a] || []).push(sh.id); }));
    const readerIds = Object.keys(readers), RA = R + 9, apos = {};
    readerIds.forEach((a, i) => {
      // Sit each agent near the average angle of the shelves it reads.
      const angs = readers[a].map((s) => Math.atan2(centre[s][1], centre[s][0]));
      const ax = angs.reduce((t, x) => t + Math.cos(x), 0), ay = angs.reduce((t, x) => t + Math.sin(x), 0);
      const t = Math.atan2(ay, ax) + (i % 2 ? 0.12 : -0.12) * (i % 3);
      apos[a] = [Math.cos(t) * RA, Math.sin(t) * RA];
    });
    const q = (st.bmq || '').trim().toLowerCase();
    const match = (n) => q && (n.title.toLowerCase().includes(q) || (n.excerpt || '').toLowerCase().includes(q) || n.tags.some((t) => t.toLowerCase().includes(q)));
    const sel = () => st.bmSel || null;
    const linked = (id) => new Set(g.edges.filter((e) => e.from === id || e.to === id).flatMap((e) => [e.from, e.to]));
    const build = () => {
      const s = sel(), [type, key] = s ? [s.split(':')[0], s.slice(s.indexOf(':') + 1)] : [];
      const near = type === 'note' ? linked(key) : null;
      const items = [], links = [], texts = [];
      shelves.forEach((sh) => {
        const n = g.notes.filter((x) => x.shelf === sh.id).length;
        items.push({ kind: 'disc', id: 'shelf:' + sh.id, x: centre[sh.id][0], y: centre[sh.id][1], w: 3.4 + n * 0.75, h: 0.35, color: sh.id === 'unresolved' ? '#E9ECE3' : C3.pale, label: SHELF_NAME(sh.id), sub: `${n} ${n === 1 ? L('note', 'nota') : L('notes', 'notas')}` });
        // Shelf names sit on the floor just outside each island, so the books never hide them.
        const [cx, cy] = centre[sh.id], d = Math.hypot(cx, cy) || 1, off = 3.6 + n * 0.5;
        texts.push({ x: cx + (cx / d) * off, y: cy + (cy / d) * off, text: `${SHELF_NAME(sh.id)} · ${n}`, bold: true, color: C3.ink });
      });
      g.notes.forEach((n) => {
        const [x, y] = pos[n.id], hit = match(n), dim = near && !near.has(n.id);
        if (n.unresolved) items.push({ kind: 'disc', id: 'note:' + n.id, x, y, z0: 0.35, w: 0.9, h: 0.25, color: dim ? '#EEF0EA' : C3.idle, label: n.title, sub: L('No note yet', 'Sin nota'), glow: hit ? C3.warn : null });
        else items.push({ kind: 'box', id: 'note:' + n.id, x, y, z0: 0.35, w: 0.7, d: 1.0, h: 0.9 + Math.min(3.2, n.size / 90), color: dim ? '#E4E8DD' : SHELF_COL[n.shelf] || C3.mid, label: n.title, sub: n.visibility === 'private' ? L('Private', 'Privada') : (n.source || ''), glow: hit ? C3.warn : n.degree >= 3 ? C3.ok : null, always: hit || (near && near.has(n.id) && n.id !== key) });
      });
      g.edges.forEach((e) => {
        const a = pos[e.from], b = pos[e.to]; if (!a || !b) return;
        const on = near ? (e.from === key || e.to === key) : (type === 'shelf' ? byId[e.from].shelf === key || byId[e.to].shelf === key : true);
        links.push({ from: [a[0], a[1], 1.4], to: [b[0], b[1], 1.4], color: on ? (e.kind === 'link' ? 'rgba(64,86,52,.75)' : 'rgba(31,78,121,.45)') : 'rgba(205,213,193,.35)', width: on && e.kind === 'link' ? 2 : 1, dashed: e.kind === 'tag', packets: on && e.kind === 'link' && near ? 1 : 0, speed: 0.2, packetColor: C3.ok });
      });
      readerIds.forEach((a) => {
        const ag = agents.find((x) => x.id === a) || { area: 'management' };
        const on = type === 'agent' ? key === a : type === 'shelf' ? readers[a].includes(key) : type === 'note' ? readers[a].includes(byId[key]?.shelf) : false;
        items.push({ kind: 'box', id: 'agent:' + a, x: apos[a][0], y: apos[a][1], w: 1.3, d: 1.3, h: 1.6, color: AREA[ag.area] || C3.mid, label: agentLabel(a), always: on, glow: on ? C3.blue : null });
        readers[a].forEach((sh) => links.push({ from: [apos[a][0], apos[a][1], 1], to: [centre[sh][0], centre[sh][1], 0.6], color: on ? 'rgba(31,78,121,.6)' : 'rgba(31,78,121,.10)', width: on ? 2 : 1, packets: on || !s ? 1 : 0, speed: 0.12, packetColor: C3.blue, reverse: true }));
      });
      return { items, links, floor: { w: RA * 2 + 6, d: RA * 2 + 6, grid: 4, color: '#F6F8F1', texts } };
    };
    const panel = () => {
      const s = sel();
      const legend = `<div class="list small">${shelves.map((sh) => `<button class="item" data-act="pick" data-v="shelf:${esc(sh.id)}"><i class="sw" data-c="${SHELF_COL[sh.id] || C3.mid}"></i> ${esc(SHELF_NAME(sh.id))} <span class="muted">· ${sh.notes}</span></button>`).join('')}</div>`;
      if (!s) return `<h3>${L('How to read it', 'Cómo leerlo')}</h3><div class="small muted">${L('Each island is a shelf of the library, each book a note: taller books hold more. Lines are [[links]] between notes; dashed lines join notes that share a tag. The agents round the edge read from the shelves they use, shown by the blue packets.', 'Cada isla es una estantería, cada libro una nota: los más altos tienen más contenido. Las líneas son [[enlaces]] entre notas; las discontinuas unen notas con una etiqueta en común. Los agentes del borde leen de las estanterías que usan (paquetes azules).')}</div>
        <div class="kpis"><div class="kpi num"><div class="tiny muted">${L('Notes', 'Notas')}</div><div class="v">${g.stats.notes}</div></div><div class="kpi num"><div class="tiny muted">${L('Links', 'Enlaces')}</div><div class="v">${g.stats.links}</div></div><div class="kpi num"><div class="tiny muted">${L('To write', 'Por escribir')}</div><div class="v">${g.stats.unresolved}</div></div></div>${legend}`;
      const [type, key] = [s.split(':')[0], s.slice(s.indexOf(':') + 1)];
      if (type === 'note') {
        const n = byId[key]; const nb = [...linked(key)].filter((x) => x !== key).map((x) => byId[x]).filter(Boolean);
        const who = (g.shelves.find((x) => x.id === n.shelf) || { readers: [] }).readers;
        return `<div class="eyebrow">${esc(SHELF_NAME(n.shelf))}</div><h2>${esc(n.title)}</h2>
          ${n.unresolved ? `<div class="small">${L('Mentioned in other notes but not written yet. Writing it fills a gap the agents would otherwise ask you about.', 'Se menciona en otras notas pero aún no existe. Escribirla llena un hueco por el que los agentes te preguntarían.')}</div>` : `<div class="row">${n.tags.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}${n.visibility === 'private' ? `<span class="pill warn">${L('Private', 'Privada')}</span>` : ''}</div><div class="small">${esc(n.excerpt || '')}${n.size > 240 ? '…' : ''}</div><div class="tiny muted">${L('Source', 'Fuente')}: ${esc(n.source || '–')}</div>`}
          ${nb.length ? `<div class="small"><b>${L('Connected to', 'Conectada con')}</b></div><div class="row">${nb.map((x) => `<button class="btn line small" data-act="pick" data-v="note:${esc(x.id)}">${esc(x.title)}</button>`).join('')}</div>` : ''}
          ${who.length ? `<div class="small"><b>${L('Read by', 'La leen')}:</b> ${who.map((a) => esc(agentLabel(a))).join(', ')}</div>` : ''}
          <div class="row">${n.unresolved ? '' : `<button class="btn small" data-act="open" data-v="${esc(n.id)}">${L('Open the note', 'Abrir la nota')}</button>`}<button class="btn line small" data-act="pick" data-v="">${L('Back', 'Volver')}</button></div>`;
      }
      if (type === 'shelf') {
        const list = g.notes.filter((n) => n.shelf === key); const sh = g.shelves.find((x) => x.id === key);
        return `<div class="eyebrow">${L('Shelf', 'Estantería')}</div><h2>${esc(SHELF_NAME(key))}</h2><div class="list small">${list.map((n) => `<button class="item" data-act="pick" data-v="note:${esc(n.id)}">${esc(n.title)}</button>`).join('')}</div>
          ${sh.readers.length ? `<div class="small"><b>${L('Read by', 'La leen')}:</b> ${sh.readers.map((a) => esc(agentLabel(a))).join(', ')}</div>` : ''}<button class="btn line small" data-act="pick" data-v="">${L('Back', 'Volver')}</button>`;
      }
      return `<div class="eyebrow">${L('Agent', 'Agente')}</div><h2>${esc(agentLabel(key))}</h2><div class="small">${L('Reads from', 'Lee de')}: ${(readers[key] || []).map((x) => esc(SHELF_NAME(x))).join(', ')}.</div><div class="small muted">${L('Agents answer from these notes and cite them, so a change here changes their answers straight away.', 'Los agentes responden con estas notas y las citan: si cambias una nota, cambian sus respuestas al momento.')}</div><button class="btn line small" data-act="pick" data-v="">${L('Back', 'Volver')}</button>`;
    };
    let view = null;
    const refresh = (root) => { root.querySelector('#scenePanel').innerHTML = panel(); paintSwatches(root); if (view) { view.update(); view.select(st.bmSel ? (st.bmSel.startsWith('note:') || st.bmSel.startsWith('agent:') || st.bmSel.startsWith('shelf:') ? st.bmSel : null) : null); } };
    return {
      html: `${views3d('brainmap')}<div class="split"><div><div class="eyebrow">${L('Company brain', 'Cerebro de la empresa')}</div><h1>${g.stats.notes} ${L('notes,', 'notas,')} ${g.stats.links} ${L('links, one library your agents read from', 'enlaces, una biblioteca de la que leen tus agentes')}</h1></div>${ctrl3d()}</div>
        <form class="cmd" data-submit="find"><input name="q" value="${esc(st.bmq || '')}" placeholder="${L('Light up notes about…, for example: refund', 'Ilumina notas sobre…, por ejemplo: reembolso')}"><button class="btn">${L('Find', 'Buscar')}</button>${st.bmq ? `<button type="button" class="btn line" data-act="clearq">${L('Clear', 'Borrar')}</button>` : ''}</form>
        <div class="officeWrap"><canvas id="scene" class="scene3d" tabindex="0" aria-label="${L('3D map of the company brain: shelves of notes, links between them and the agents that read them', 'Mapa 3D del cerebro de la empresa: estanterías de notas, enlaces entre ellas y los agentes que las leen')}"></canvas><aside class="card officePanel" id="scenePanel">${panel()}</aside></div>
        <div class="tiny muted">${L('The brain is plain Markdown files, so it also opens in Obsidian. You only see the notes you are allowed to: private notes stay with their owner.', 'El cerebro son archivos Markdown, así que también se abre en Obsidian. Solo ves las notas que puedes ver: las privadas se quedan con su dueño.')}</div>`,
      after: (root) => {
        paintSwatches(root);
        view = mountScene(root.querySelector('#scene'), build, { span: RA * 2.75, startAngle: 0.5, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onSelect: (h) => { st.bmSel = h ? h.id : null; refresh(root); } });
        if (st.bmSel) refresh(root);
        live3d = { root, refresh };
      },
      destroy: () => { if (view) view.destroy(); live3d = null; },
      submits: { find: (f) => { st.bmq = f.q.value; const hit = g.notes.find((n) => match(n)); st.bmSel = hit ? 'note:' + hit.id : null; ctx.rerender(); } },
      acts: {
        pick: (el) => { st.bmSel = el.dataset.v || null; if (live3d) live3d.refresh(live3d.root); },
        open: (el) => { st.bnote = el.dataset.v; location.hash = '#/brain'; },
        clearq: () => { st.bmq = ''; st.bmSel = null; ctx.rerender(); },
        rot: (el) => view && view.rotate(Number(el.dataset.v)), zoom: (el) => view && view.zoomBy(Number(el.dataset.v)), reset: () => view && view.reset()
      }
    };
  },

  // ---------------- Time and money saved, in 3D ----------------
  async savings(ctx) {
    // One tower per agent (or per week), ranked, each with its euros and hours on top. Select a tower for its
    // week-by-week breakdown. Replaces the 84-column grid, which was too busy to read.
    const st = ctx.state; const mode = st.savMode || 'eur', by = st.savBy || 'agents';
    const d = await api('/api/impact/weekly?weeks=6');
    const wl = (w) => new Date(w).toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
    const sum = (cells) => cells.reduce((t, c) => ({ h: t.h + c.hours, e: t.e + c.eur }), { h: 0, e: 0 });
    const agents = d.agents.map((a, i) => ({ ...a, cells: d.cells[i], tot: sum(d.cells[i]) }));
    const weeks = d.weeks.map((w, j) => ({ id: 'w' + j, w, cells: d.cells.map((r) => r[j]), tot: sum(d.cells.map((r) => r[j])) }));
    const all = sum(d.cells.flat());
    // Weeks before the first saving (for example before go-live) are left out, so averages are fair.
    const firstLive = Math.max(0, weeks.findIndex((w) => w.tot.h > 0)), live = weeks.slice(firstLive);
    const v = (t) => (mode === 'eur' ? t.e : t.h);
    const fig = (t) => `${eur(t.e)} · ${dec(t.h, 0)} h`;
    const build = () => {
      const items = [], texts = [];
      if (by === 'agents') {
        const ranked = [...agents].sort((a, b) => v(b.tot) - v(a.tot)), max = Math.max(1, ...ranked.map((a) => v(a.tot)));
        const half = Math.ceil(ranked.length / 2), sx = 4.6;
        ranked.forEach((a, k) => {
          const row = k < half ? 0 : 1, col = row ? k - half : k, cols = row ? ranked.length - half : half;
          const x = (col - (cols - 1) / 2) * sx, y = row ? 4.2 : -4.2;
          items.push({ kind: 'box', id: 'agent:' + a.id, x, y, w: 2.6, d: 2.6, h: 0.3 + (v(a.tot) / max) * 7, color: AREA[a.area] || C3.mid, label: agentLabel(a.id), sub: fig(a.tot), always: true });
        });
        return { items, floor: { w: half * sx + 4, d: 20, color: '#F6F8F1', texts } };
      }
      const max = Math.max(1, ...live.map((w) => v(w.tot))), sx = 4.4;
      live.forEach((w, jj) => {
        const j = jj + firstLive, x = (jj - (live.length - 1) / 2) * sx;
        items.push({ kind: 'box', id: 'week:' + j, x, y: 0, w: 3, d: 3, h: 0.3 + (v(w.tot) / max) * 7, color: j === weeks.length - 1 ? C3.olive : C3.green, label: `${L('w/c', 'sem.')} ${wl(w.w)}`, sub: fig(w.tot), always: true });
      });
      return { items, floor: { w: live.length * sx + 4, d: 12, color: '#F6F8F1', texts } };
    };
    const detail = (id) => {
      if (!id) return `<div class="tiny muted">${L('Select a tower for its week-by-week figures.', 'Selecciona una torre para ver sus cifras semana a semana.')}</div>`;
      const [type, key] = id.split(':');
      if (type === 'agent') {
        const a = agents.find((x) => x.id === key), mx = Math.max(1, ...a.cells.map((c) => c.eur));
        return `<h3>${esc(agentLabel(a.id))}</h3><div class="small"><b>${fig(a.tot)}</b> ${L(`over ${live.length} active weeks`, `durante ${live.length} semanas de actividad`)}</div><div class="list small">${a.cells.slice(firstLive).map((c, j) => `<div><div class="split"><span>${L('w/c', 'sem.')} ${wl(d.weeks[firstLive + j])}</span><b>${eur(c.eur)} · ${dec(c.hours, 1)} h</b></div><div class="bar"><i data-w="${(c.eur / mx) * 100}"></i></div></div>`).join('')}</div>`;
      }
      const w = weeks[Number(key)], top = d.agents.map((a, i) => ({ a, c: w.cells[i] })).sort((x, y) => y.c.eur - x.c.eur).slice(0, 5), mx = Math.max(1, top[0]?.c.eur || 1);
      return `<h3>${L('Week of', 'Semana del')} ${wl(w.w)}</h3><div class="small"><b>${fig(w.tot)}</b></div><div class="small muted">${L('Top 5 agents that week', 'Los 5 agentes con más ahorro esa semana')}</div><div class="list small">${top.map((x) => `<div><div class="split"><span>${esc(agentLabel(x.a.id))}</span><b>${eur(x.c.eur)}</b></div><div class="bar"><i data-w="${(x.c.eur / mx) * 100}"></i></div></div>`).join('')}</div>`;
    };
    let view = null;
    return {
      html: `${views3d('savings')}<div class="split"><div><div class="eyebrow">${L('Impact in 3D', 'Impacto en 3D')}</div><h1>${dec(all.h, 0)} h ${L('saved, worth', 'ahorradas, que valen')} ${eur(all.e)}, ${L(`over ${live.length} active weeks`, `durante ${live.length} semanas de actividad`)}</h1></div>
        <div class="row">${seg([['agents', L('By agent', 'Por agente')], ['weeks', L('By week', 'Por semana')]], by, 'by')}${seg([['eur', L('Money', 'Dinero')], ['hours', L('Hours', 'Horas')]], mode, 'mode')}${ctrl3d()}</div></div>
        <div class="kpis"><div class="kpi num"><div class="tiny muted">${L('Value saved', 'Valor ahorrado')}</div><div class="v">${eur(all.e)}</div></div><div class="kpi num"><div class="tiny muted">${L('Hours saved', 'Horas ahorradas')}</div><div class="v">${dec(all.h, 0)} h</div></div><div class="kpi num"><div class="tiny muted">${L('Per week', 'Por semana')}</div><div class="v">${eur(all.e / Math.max(1, live.length))}</div></div><div class="kpi num"><div class="tiny muted">${L('Full-time weeks', 'Semanas a jornada completa')}</div><div class="v">${dec(all.h / 40, 1)}</div></div></div>
        <div class="officeWrap"><canvas id="scene" class="scene3d" tabindex="0" aria-label="${L('3D towers of time and money saved', 'Torres 3D de tiempo y dinero ahorrados')}"></canvas>
          <aside class="card officePanel" id="scenePanel"><label class="field">${by === 'agents' ? L('Inspect an agent', 'Explorar un agente') : L('Inspect a week', 'Explorar una semana')}<select data-savings-picker><option value="">${L('Overview', 'Vista general')}</option>${build().items.map(item => `<option value="${esc(item.id)}">${esc(item.label)} · ${esc(item.sub)}</option>`).join('')}</select></label><div id="selInfo" aria-live="polite">${detail(null)}</div>${by === 'agents' ? `<div class="tiny muted">${L('The agents with the highest totals are in the back row.', 'Los agentes con los totales más altos están en la fila trasera.')}</div>` : ''}<div class="tiny muted">${L('Height shows', 'La altura muestra')} ${mode === 'eur' ? L('the value of the time saved, at the hourly cost of the role each agent covers.', 'el valor del tiempo ahorrado, al coste por hora del puesto que cubre cada agente.') : L('hours saved.', 'las horas ahorradas.')}</div><a class="btn line small" href="#/impact">${L('See the full ledger', 'Ver el registro completo')}</a></aside></div>`,
      after: (root) => {
        const picker = root.querySelector('[data-savings-picker]');
        const show = id => {
          picker.value = id || '';
          const info = root.querySelector('#selInfo');
          info.innerHTML = detail(id);
          applyBars(info);
        };
        view = mountScene(root.querySelector('#scene'), build, { span: by === 'agents' ? 44 : 34, startAngle: -0.6, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onSelect: hit => show(hit?.id || null) });
        picker.addEventListener('change', () => {
          const id = picker.value || null;
          view.select(id);
          show(id);
        });
      },
      destroy: () => view && view.destroy(),
      acts: { mode: (el) => { st.savMode = el.dataset.v; ctx.rerender(); }, by: (el) => { st.savBy = el.dataset.v; ctx.rerender(); }, rot: (el) => view && view.rotate(Number(el.dataset.v)), zoom: (el) => view && view.zoomBy(Number(el.dataset.v)), reset: () => view && view.reset() }
    };
  }
};

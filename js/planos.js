/* ============================================================
   CAD → Modelo · planos.js — lámina con rótulo editable + cantidades
   Genera una vista de planta embebida, un cuadro de rótulo editable
   y las tablas de cantidades (ML de tubo por Ø y accesorios/dispositivos).
   ============================================================ */
import M, { levelElements, quantities, factor, systemName, activeLevel, save } from './model.js';
import { PIPES, pipeLabel, systemColor, DEVICES, deviceName, symbolMarkup, SYSTEMS } from './catalog.js';

const sy = (y) => -y;

function planSvg(levelId) {
  const { pipes, fittings, devices } = levelElements(levelId);
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  const grow = (x, y) => { minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); };
  if (M.dxf) { const b = M.dxf.bounds; grow(b.minx, b.miny); grow(b.maxx, b.maxy); }
  for (const p of pipes) { grow(p.x1, p.y1); grow(p.x2, p.y2); }
  for (const d of devices) grow(d.x, d.y);
  if (!Number.isFinite(minx)) { minx = 0; miny = 0; maxx = 1000; maxy = 700; }
  const pad = Math.max(maxx - minx, maxy - miny) * 0.05 + 1;
  const vb = `${minx - pad} ${sy(maxy) - pad} ${(maxx - minx) + 2 * pad} ${(maxy - miny) + 2 * pad}`;

  let s = `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;background:#fff">`;
  if (M.dxf) for (const seg of M.dxf.segments)
    s += `<line x1="${seg.x1}" y1="${sy(seg.y1)}" x2="${seg.x2}" y2="${sy(seg.y2)}" stroke="#c9d2df" stroke-width="0.5" vector-effect="non-scaling-stroke"/>`;
  for (const p of pipes) {
    if (p.vertical) { s += `<circle cx="${p.x1}" cy="${sy(p.y1)}" r="3" fill="none" stroke="${systemColor(p.sys)}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`; continue; }
    const mm = (PIPES[p.pipeId] || {}).mm || 25;
    s += `<line x1="${p.x1}" y1="${sy(p.y1)}" x2="${p.x2}" y2="${sy(p.y2)}" stroke="${systemColor(p.sys)}" stroke-width="${1 + mm / 30}" stroke-linecap="round" vector-effect="non-scaling-stroke" ${p.conn ? 'stroke-dasharray="6 4"' : ''}/>`;
  }
  for (const ft of fittings) {
    const col = ft.kind === 'codo' ? '#c8901a' : ft.kind === 'tee' ? '#2f8f2f' : '#c2521f';
    s += `<circle cx="${ft.x}" cy="${sy(ft.y)}" r="2.6" fill="#fff" stroke="${col}" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`;
  }
  for (const d of devices) {
    const col = systemColor((DEVICES[d.type] || {}).sys);
    s += `<g transform="translate(${d.x},${sy(d.y)}) rotate(${-(d.rot || 0)})" style="color:${col}">${symbolMarkup(d.type)}</g>`;
  }
  s += `</svg>`;
  return s;
}

export function renderPlanos(host) {
  const q = quantities();
  const tb = M.titleblock;
  const lv = activeLevel();

  const pipeRows = Object.entries(q.pipeByKey).sort().map(([k, m]) => {
    const [sys, pid] = k.split('|');
    return `<tr><td><span class="sw" style="background:${systemColor(sys)}"></span>${systemName(sys)}</td><td>${pipeLabel(pid)}</td><td class="num">${m.toFixed(2)}</td><td>ml</td></tr>`;
  }).join('') || `<tr><td colspan="4" class="dim">Sin tubería modelada.</td></tr>`;

  const fitLabel = { codo: 'Codo', tee: 'Tee', cruz: 'Cruz' };
  const fitRows = Object.entries(q.fitByKind).map(([k, n]) =>
    `<tr><td>${fitLabel[k] || k}</td><td class="num">${n}</td><td>und</td></tr>`).join('')
    || `<tr><td colspan="3" class="dim">Sin accesorios.</td></tr>`;

  const devRows = Object.entries(q.devByType).map(([t, n]) =>
    `<tr><td>${deviceName(t)}</td><td class="num">${n}</td><td>und</td></tr>`).join('')
    || `<tr><td colspan="3" class="dim">Sin dispositivos.</td></tr>`;

  const fld = (key, label, w = 1) =>
    `<div class="tb-f" style="grid-column:span ${w}"><label>${label}</label><input data-tb="${key}" value="${(tb[key] || '').toString().replace(/"/g, '&quot;')}"></div>`;

  host.innerHTML = `<div class="planos-wrap">
    <div class="planos-toolbar">
      <div class="ptitle">Lámina · ${lv.name}</div>
      <div class="spacer"></div>
      <button class="btn sm" id="pl-print">🖨 Imprimir / PDF</button>
    </div>
    <div class="sheet" id="sheet">
      <div class="sheet-plan">${planSvg(lv.id)}</div>
      <div class="sheet-side">
        <div class="qbox">
          <h4>Tubería (longitud lineal)</h4>
          <table class="data sm"><thead><tr><th>Sistema</th><th>Ø</th><th class="num">Cant</th><th>Un</th></tr></thead>
            <tbody>${pipeRows}</tbody>
            <tfoot><tr><td colspan="2" style="text-align:right"><b>Total</b></td><td class="num"><b>${q.totalPipe.toFixed(2)}</b></td><td>ml</td></tr></tfoot></table>
        </div>
        <div class="qbox">
          <h4>Accesorios</h4>
          <table class="data sm"><thead><tr><th>Tipo</th><th class="num">Cant</th><th>Un</th></tr></thead><tbody>${fitRows}</tbody></table>
        </div>
        <div class="qbox">
          <h4>Dispositivos</h4>
          <table class="data sm"><thead><tr><th>Tipo</th><th class="num">Cant</th><th>Un</th></tr></thead><tbody>${devRows}</tbody></table>
        </div>
      </div>
      <div class="titleblock">
        <div class="tb-logo"><div class="mark"><span>LC</span></div><div><b>Life</b>City · BIM Hub<br><span class="dim">CAD → Modelo MEP</span></div></div>
        <div class="tb-grid">
          ${fld('proyecto', 'Proyecto', 2)}
          ${fld('cliente', 'Cliente', 2)}
          ${fld('plano', 'Plano', 2)}
          ${fld('lamina', 'Lámina')}
          ${fld('escala', 'Escala')}
          ${fld('fecha', 'Fecha')}
          ${fld('dibujo', 'Dibujó')}
          ${fld('revision', 'Rev.')}
        </div>
      </div>
    </div>
  </div>`;

  host.querySelectorAll('[data-tb]').forEach(inp =>
    inp.addEventListener('change', () => { M.titleblock[inp.dataset.tb] = inp.value; save(); }));
  host.querySelector('#pl-print').addEventListener('click', () => window.print());
}

/* ============================================================
   CAD → Modelo · view2d.js — vista en PLANTA (SVG, top-down)
   Capas: DXF de fondo / tubos / accesorios / dispositivos / selección.
   Interacción: pan/zoom, colocar dispositivo, seleccionar (clic + caja),
   arrastrar, rotar (R), borrar (Supr). Eje Y del DXF apunta arriba
   (se voltea: svgY = -y) para mantener textos legibles.
   ============================================================ */
import M, { levelElements, activeLevel, addDevice } from './model.js';
import { symbolMarkup, deviceName, PIPES, systemColor, DEVICES } from './catalog.js';

const SVGNS = 'http://www.w3.org/2000/svg';
let st = null;

export function mountPlan(host, ectx) {
  host.innerHTML = `<svg id="plan-svg" xmlns="${SVGNS}">
      <g id="p-grid"></g>
      <g id="p-dxf"></g>
      <g id="p-pipes"></g>
      <g id="p-fittings"></g>
      <g id="p-devices"></g>
      <g id="p-overlay"></g>
    </svg>
    <div class="ehint" id="p-hint">Rueda: zoom · Arrastra vacío: desplazar · Shift+arrastre: caja de selección</div>`;
  const svg = host.querySelector('#plan-svg');
  st = { host, svg, ectx, view: { x: -100, y: -100, w: 1000, h: 700 }, pan: null, drag: null, band: null };
  svg.addEventListener('wheel', onWheel, { passive: false });
  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  requestAnimationFrame(() => { fit(); });
  renderPlan();
}

export function planFit() { fit(); }

/* world(x, y_dxf) -> svg(x, -y) */
const sy = (y) => -y;

function toWorld(evt) {
  const pt = st.svg.createSVGPoint();
  pt.x = evt.clientX; pt.y = evt.clientY;
  const p = pt.matrixTransform(st.svg.getScreenCTM().inverse());
  return { x: p.x, y: -p.y };
}

export function renderPlan() {
  if (!st) return;
  const v = st.view;
  st.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  renderGrid();
  renderDxf();
  renderPipes();
  renderFittings();
  renderDevices();
  renderOverlay();
}

function renderGrid() {
  const g = st.svg.querySelector('#p-grid');
  if (st.ectx.gridOff) { g.innerHTML = ''; return; }
  const v = st.view;
  // paso de grid adaptativo (~10 líneas visibles)
  const raw = v.w / 12;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map(m => m * pow).find(s => v.w / s < 22) || pow * 10;
  const x0 = Math.floor(v.x / step) * step, x1 = v.x + v.w;
  const y0 = Math.floor(v.y / step) * step, y1 = v.y + v.h;
  let s = '';
  for (let x = x0; x <= x1; x += step)
    s += `<line x1="${x}" y1="${v.y}" x2="${x}" y2="${y1}" stroke="#141c28" stroke-width="0.7" vector-effect="non-scaling-stroke"/>`;
  for (let y = y0; y <= y1; y += step)
    s += `<line x1="${v.x}" y1="${y}" x2="${x1}" y2="${y}" stroke="#141c28" stroke-width="0.7" vector-effect="non-scaling-stroke"/>`;
  g.innerHTML = s;
}

function renderDxf() {
  const g = st.svg.querySelector('#p-dxf');
  if (!M.dxf || st.ectx.dxfOff) { g.innerHTML = ''; return; }
  const sel = st.ectx.dxfLayers || new Set();
  let s = '';
  for (const seg of M.dxf.segments) {
    const on = sel.has(seg.layer);
    const col = on ? '#3aa0ff' : '#2a3446';
    const w = on ? 1.1 : 0.7;
    s += `<line x1="${seg.x1}" y1="${sy(seg.y1)}" x2="${seg.x2}" y2="${sy(seg.y2)}" stroke="${col}" stroke-width="${w}" vector-effect="non-scaling-stroke" opacity="${on ? .9 : .5}"/>`;
  }
  g.innerHTML = s;
}

function pipeW(p) { const mm = (PIPES[p.pipeId] || {}).mm || 25; return 1.2 + mm / 26; }

function renderPipes() {
  const g = st.svg.querySelector('#p-pipes');
  const { pipes } = levelElements(st.ectx.activeLevelId);
  let s = '';
  for (const p of pipes) {
    if (p.vertical) {
      // bajante: punto con anillo
      s += `<circle class="pk" data-id="${p.id}" cx="${p.x1}" cy="${sy(p.y1)}" r="${pipeW(p) + 1.5}" fill="none" stroke="${systemColor(p.sys)}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`;
      s += `<circle class="pk" data-id="${p.id}" cx="${p.x1}" cy="${sy(p.y1)}" r="1.4" fill="${systemColor(p.sys)}"/>`;
      continue;
    }
    const dash = p.conn ? 'stroke-dasharray="6 4"' : '';
    s += `<line class="pk" data-id="${p.id}" x1="${p.x1}" y1="${sy(p.y1)}" x2="${p.x2}" y2="${sy(p.y2)}" stroke="${systemColor(p.sys)}" stroke-width="${pipeW(p)}" stroke-linecap="round" vector-effect="non-scaling-stroke" ${dash}/>`;
  }
  g.innerHTML = s;
  g.querySelectorAll('.pk').forEach(n => n.addEventListener('pointerdown', e => onElDown(e, n.dataset.id)));
}

function renderFittings() {
  const g = st.svg.querySelector('#p-fittings');
  const { fittings } = levelElements(st.ectx.activeLevelId);
  let s = '';
  for (const f of fittings) {
    const col = f.kind === 'codo' ? '#f4b942' : f.kind === 'tee' ? '#6bd96b' : '#ff7a45';
    s += `<circle class="fk" data-id="${f.id}" cx="${f.x}" cy="${sy(f.y)}" r="3.2" fill="#0b0f16" stroke="${col}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`;
  }
  g.innerHTML = s;
  g.querySelectorAll('.fk').forEach(n => n.addEventListener('pointerdown', e => onElDown(e, n.dataset.id)));
}

function renderDevices() {
  const g = st.svg.querySelector('#p-devices');
  const { devices } = levelElements(st.ectx.activeLevelId);
  let s = '';
  for (const d of devices) {
    const col = systemColor((DEVICES[d.type] || {}).sys);
    s += `<g class="dk" data-id="${d.id}" transform="translate(${d.x},${sy(d.y)}) rotate(${-(d.rot || 0)})" style="color:${col};cursor:move">
      <g transform="scale(${st.ectx.symScale || 1})">${symbolMarkup(d.type)}</g></g>`;
  }
  g.innerHTML = s;
  g.querySelectorAll('.dk').forEach(n => n.addEventListener('pointerdown', e => onElDown(e, n.dataset.id)));
}

function renderOverlay() {
  const g = st.svg.querySelector('#p-overlay');
  let s = '';
  const all = M.pipes.concat(M.fittings, M.devices);
  for (const id of st.ectx.sel) {
    const el = all.find(e => e.id === id);
    if (!el) continue;
    if (el.x1 != null && !el.vertical) {
      s += `<line x1="${el.x1}" y1="${sy(el.y1)}" x2="${el.x2}" y2="${sy(el.y2)}" stroke="#4dd0e1" stroke-width="${pipeW(el) + 2.5}" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".35"/>`;
    } else {
      const cx = el.x1 != null ? el.x1 : el.x, cy = el.x1 != null ? el.y1 : el.y;
      s += `<circle cx="${cx}" cy="${sy(cy)}" r="14" fill="none" stroke="#4dd0e1" stroke-width="1.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`;
    }
  }
  if (st.band) {
    const b = st.band;
    const x = Math.min(b.x0, b.x1), y = Math.min(sy(b.y0), sy(b.y1));
    const w = Math.abs(b.x1 - b.x0), h = Math.abs(b.y1 - b.y0);
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(77,208,225,.08)" stroke="#4dd0e1" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`;
  }
  g.innerHTML = s;
}

/* ---------------- interacción ---------------- */
function onWheel(e) {
  e.preventDefault();
  const w = toWorld(e);
  const f = e.deltaY < 0 ? 0.86 : 1.16;
  const v = st.view;
  v.x = w.x - (w.x - v.x) * f;
  v.y = sy(w.y) - (sy(w.y) - v.y) * f;
  v.w *= f; v.h *= f;
  renderPlan();
}

function onDown(e) {
  if (e.target.closest('.pk,.fk,.dk')) return;
  const w = toWorld(e);
  const tool = st.ectx.tool;
  if (tool !== 'select' && DEVICES[tool] && e.button === 0) {
    addDevice(tool, w.x, w.y, st.ectx.activeLevelId, 0);
    st.ectx.onChange && st.ectx.onChange();
    renderPlan();
    return;
  }
  if (e.shiftKey && e.button === 0) {   // caja de selección
    st.band = { x0: w.x, y0: w.y, x1: w.x, y1: w.y };
    return;
  }
  st.pan = { sx: e.clientX, sy: e.clientY, vx: st.view.x, vy: st.view.y };
  if (!e.shiftKey) { st.ectx.sel.clear(); st.ectx.onSel && st.ectx.onSel(); renderOverlay(); }
}

function onMove(e) {
  if (st.pan) {
    const scale = st.view.w / st.svg.clientWidth;
    st.view.x = st.pan.vx - (e.clientX - st.pan.sx) * scale;
    st.view.y = st.pan.vy - (e.clientY - st.pan.sy) * scale;
    renderPlan();
    return;
  }
  if (st.band) { const w = toWorld(e); st.band.x1 = w.x; st.band.y1 = w.y; renderOverlay(); return; }
  if (st.drag) {
    const w = toWorld(e);
    const dx = w.x - st.drag.ox, dy = w.y - st.drag.oy;
    for (const it of st.drag.items) {
      if (it.el.x1 != null) { it.el.x1 = it.x1 + dx; it.el.y1 = it.y1 + dy; it.el.x2 = it.x2 + dx; it.el.y2 = it.y2 + dy; }
      else { it.el.x = it.x + dx; it.el.y = it.y + dy; }
    }
    renderPipes(); renderFittings(); renderDevices(); renderOverlay();
  }
}

function onUp() {
  if (st.band) {
    const b = st.band;
    const xmin = Math.min(b.x0, b.x1), xmax = Math.max(b.x0, b.x1);
    const ymin = Math.min(b.y0, b.y1), ymax = Math.max(b.y0, b.y1);
    const inBox = (x, y) => x >= xmin && x <= xmax && y >= ymin && y <= ymax;
    const { pipes, fittings, devices } = levelElements(st.ectx.activeLevelId);
    for (const p of pipes) { const mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2; if (inBox(mx, my)) st.ectx.sel.add(p.id); }
    for (const f of fittings) if (inBox(f.x, f.y)) st.ectx.sel.add(f.id);
    for (const d of devices) if (inBox(d.x, d.y)) st.ectx.sel.add(d.id);
    st.band = null; st.ectx.onSel && st.ectx.onSel(); renderPlan();
  }
  if (st.drag) { st.drag = null; st.ectx.onChange && st.ectx.onChange(); }
  st.pan = null;
}

function onElDown(e, id) {
  e.stopPropagation();
  const all = M.pipes.concat(M.fittings, M.devices);
  const el = all.find(x => x.id === id); if (!el) return;
  if (!e.shiftKey && !st.ectx.sel.has(id)) st.ectx.sel.clear();
  st.ectx.sel.add(id);
  st.ectx.onSel && st.ectx.onSel();
  if (e.button === 0) {
    const w = toWorld(e);
    const items = [...st.ectx.sel].map(sid => {
      const e2 = all.find(x => x.id === sid); if (!e2) return null;
      return { el: e2, x: e2.x, y: e2.y, x1: e2.x1, y1: e2.y1, x2: e2.x2, y2: e2.y2 };
    }).filter(Boolean);
    st.drag = { ox: w.x, oy: w.y, items };
  }
  renderOverlay();
}

/* rotación / borrado se despachan desde app.js con acceso al ectx */
export function rotateSelection() {
  for (const id of st.ectx.sel) {
    const d = M.devices.find(x => x.id === id);
    if (d) d.rot = ((d.rot || 0) + 90) % 360;
  }
  renderDevices();
}

function fit() {
  const svg = st.svg;
  const aspect = svg.clientWidth / Math.max(1, svg.clientHeight);
  let b = null;
  if (M.dxf) b = M.dxf.bounds;
  const els = levelElements(st.ectx.activeLevelId);
  const xs = [], ys = [];
  for (const p of els.pipes) { xs.push(p.x1, p.x2); ys.push(p.y1, p.y2); }
  for (const d of els.devices) { xs.push(d.x); ys.push(d.y); }
  let minx, miny, maxx, maxy;
  if (b) { minx = b.minx; miny = b.miny; maxx = b.maxx; maxy = b.maxy; }
  if (xs.length) {
    minx = Math.min(minx ?? Infinity, ...xs); maxx = Math.max(maxx ?? -Infinity, ...xs);
    miny = Math.min(miny ?? Infinity, ...ys); maxy = Math.max(maxy ?? -Infinity, ...ys);
  }
  if (minx == null || !Number.isFinite(minx)) { minx = 0; miny = 0; maxx = 1000; maxy = 700; }
  const padX = (maxx - minx) * 0.08 + 1, padY = (maxy - miny) * 0.08 + 1;
  let w = (maxx - minx) + padX * 2, h = (maxy - miny) + padY * 2;
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  // en coordenadas svg, y = -maxy arriba
  st.view = { x: minx - padX, y: sy(maxy) - padY, w, h };
  renderPlan();
}

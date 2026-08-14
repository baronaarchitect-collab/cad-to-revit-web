/* ============================================================
   CAD → Modelo · view2d.js — vista en PLANTA (SVG, top-down)
   Rendimiento: el DXF de fondo se dibuja UNA vez como 2 <path>
   combinados (no miles de <line>), y el pan/zoom solo mueve el
   viewBox. Tema claro/oscuro con líneas contrastadas.
   Eje Y del DXF apunta arriba (se voltea: svgY = -y).
   ============================================================ */
import M, { levelElements, addDevice } from './model.js';
import { symbolMarkup, PIPES, systemColor, DEVICES } from './catalog.js';

const SVGNS = 'http://www.w3.org/2000/svg';
let st = null;

const THEME = {
  dark:  { bg: '#0b0f16', dxf: '#33465e', dxfSel: '#3aa0ff', gridMinor: '#141c28', gridMajor: '#1b2636' },
  light: { bg: '#ffffff', dxf: '#c2ccd8', dxfSel: '#1560d0', gridMinor: '#eef1f6', gridMajor: '#dde3ec' },
};
function th() { return THEME[st.ectx.theme] || THEME.dark; }

export function mountPlan(host, ectx) {
  host.innerHTML = `<svg id="plan-svg" xmlns="${SVGNS}">
      <rect id="p-bg" x="-100000" y="-100000" width="200000" height="200000"/>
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
  // delegación: un solo listener por capa interactiva (evita miles de listeners)
  for (const gid of ['p-pipes', 'p-fittings', 'p-devices']) {
    svg.querySelector('#' + gid).addEventListener('pointerdown', e => {
      const node = e.target.closest('[data-id]');
      if (node) onElDown(e, node.dataset.id);
    });
  }
  requestAnimationFrame(() => { fit(); });
  applyBg();
  renderDxfStatic();
  renderPlan();
}

export function planFit() { fit(); }
export function setPlanTheme(t) { if (!st) return; st.ectx.theme = t; applyBg(); renderDxfStatic(); renderPlan(); }
export function refreshDxf() { if (st) { renderDxfStatic(); } }

const sy = (y) => -y;

function applyBg() { st.svg.querySelector('#p-bg').setAttribute('fill', th().bg); }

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
  renderPipes();
  renderFittings();
  renderDevices();
  renderOverlay();
}

/* ---- DXF: 2 paths combinados, se construye una sola vez ---- */
function renderDxfStatic() {
  const g = st.svg.querySelector('#p-dxf');
  if (!M.dxf || st.ectx.dxfOff) { g.innerHTML = ''; return; }
  const sel = st.ectx.dxfLayers || new Set();
  const unselD = [], selD = [];
  for (const s of M.dxf.segments) {
    const d = `M${s.x1} ${sy(s.y1)}L${s.x2} ${sy(s.y2)}`;
    (sel.has(s.layer) ? selD : unselD).push(d);
  }
  const c = th();
  let out = '';
  if (unselD.length) out += `<path d="${unselD.join('')}" fill="none" stroke="${c.dxf}" stroke-width="0.8" vector-effect="non-scaling-stroke" opacity="0.75"/>`;
  if (selD.length) out += `<path d="${selD.join('')}" fill="none" stroke="${c.dxfSel}" stroke-width="1.3" vector-effect="non-scaling-stroke"/>`;
  g.innerHTML = out;
}

function renderGrid() {
  const g = st.svg.querySelector('#p-grid');
  if (st.ectx.gridOff) { g.innerHTML = ''; return; }
  const v = st.view, c = th();
  const raw = v.w / 12;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map(mm => mm * pow).find(s => v.w / s < 22) || pow * 10;
  const x0 = Math.floor(v.x / step) * step, x1 = v.x + v.w;
  const y0 = Math.floor(v.y / step) * step, y1 = v.y + v.h;
  const s = [];
  for (let x = x0; x <= x1; x += step)
    s.push(`<line x1="${x}" y1="${v.y}" x2="${x}" y2="${y1}" stroke="${c.gridMinor}" stroke-width="0.7" vector-effect="non-scaling-stroke"/>`);
  for (let y = y0; y <= y1; y += step)
    s.push(`<line x1="${v.x}" y1="${y}" x2="${x1}" y2="${y}" stroke="${c.gridMinor}" stroke-width="0.7" vector-effect="non-scaling-stroke"/>`);
  g.innerHTML = s.join('');
}

function pipeW(p) { const mm = (PIPES[p.pipeId] || {}).mm || 25; return 1.2 + mm / 26; }

function renderPipes() {
  const g = st.svg.querySelector('#p-pipes');
  const { pipes } = levelElements(st.ectx.activeLevelId);
  const s = [];
  for (const p of pipes) {
    if (p.vertical) {
      s.push(`<circle data-id="${p.id}" cx="${p.x1}" cy="${sy(p.y1)}" r="${pipeW(p) + 1.5}" fill="none" stroke="${systemColor(p.sys)}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`);
      s.push(`<circle data-id="${p.id}" cx="${p.x1}" cy="${sy(p.y1)}" r="1.4" fill="${systemColor(p.sys)}"/>`);
      continue;
    }
    const dash = p.conn ? 'stroke-dasharray="6 4"' : '';
    s.push(`<line data-id="${p.id}" x1="${p.x1}" y1="${sy(p.y1)}" x2="${p.x2}" y2="${sy(p.y2)}" stroke="${systemColor(p.sys)}" stroke-width="${pipeW(p)}" stroke-linecap="round" vector-effect="non-scaling-stroke" ${dash}/>`);
  }
  g.innerHTML = s.join('');
}

function renderFittings() {
  const g = st.svg.querySelector('#p-fittings');
  const { fittings } = levelElements(st.ectx.activeLevelId);
  const s = [];
  for (const f of fittings) {
    const col = f.kind === 'codo' ? '#f4b942' : f.kind === 'tee' ? '#6bd96b' : '#ff7a45';
    s.push(`<circle data-id="${f.id}" cx="${f.x}" cy="${sy(f.y)}" r="3.2" fill="${th().bg}" stroke="${col}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`);
  }
  g.innerHTML = s.join('');
}

function renderDevices() {
  const g = st.svg.querySelector('#p-devices');
  const { devices } = levelElements(st.ectx.activeLevelId);
  const s = [];
  for (const d of devices) {
    const col = systemColor((DEVICES[d.type] || {}).sys);
    s.push(`<g data-id="${d.id}" transform="translate(${d.x},${sy(d.y)}) rotate(${-(d.rot || 0)})" style="color:${col};cursor:move">
      <g transform="scale(${st.ectx.symScale || 1})">${symbolMarkup(d.type)}</g></g>`);
  }
  g.innerHTML = s.join('');
}

function renderOverlay() {
  const g = st.svg.querySelector('#p-overlay');
  const s = [];
  const all = M.pipes.concat(M.fittings, M.devices);
  for (const id of st.ectx.sel) {
    const el = all.find(e => e.id === id);
    if (!el) continue;
    if (el.x1 != null && !el.vertical) {
      s.push(`<line x1="${el.x1}" y1="${sy(el.y1)}" x2="${el.x2}" y2="${sy(el.y2)}" stroke="#4dd0e1" stroke-width="${pipeW(el) + 2.5}" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".35"/>`);
    } else {
      const cx = el.x1 != null ? el.x1 : el.x, cy = el.x1 != null ? el.y1 : el.y;
      s.push(`<circle cx="${cx}" cy="${sy(cy)}" r="14" fill="none" stroke="#4dd0e1" stroke-width="1.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`);
    }
  }
  if (st.band) {
    const b = st.band;
    const x = Math.min(b.x0, b.x1), y = Math.min(sy(b.y0), sy(b.y1));
    const w = Math.abs(b.x1 - b.x0), h = Math.abs(b.y1 - b.y0);
    s.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(77,208,225,.08)" stroke="#4dd0e1" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`);
  }
  g.innerHTML = s.join('');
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
  // pan/zoom: solo viewBox + grid (el DXF ya está dibujado y se reposiciona solo)
  st.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  renderGrid();
}

function onDown(e) {
  if (e.target.closest('[data-id]')) return;
  const w = toWorld(e);
  const tool = st.ectx.tool;
  if (tool !== 'select' && DEVICES[tool] && e.button === 0) {
    st.ectx.beginAction && st.ectx.beginAction();
    addDevice(tool, w.x, w.y, st.ectx.activeLevelId, 0);
    st.ectx.onChange && st.ectx.onChange();
    renderDevices();
    return;
  }
  if (e.shiftKey && e.button === 0) { st.band = { x0: w.x, y0: w.y, x1: w.x, y1: w.y }; return; }
  st.pan = { sx: e.clientX, sy: e.clientY, vx: st.view.x, vy: st.view.y };
  if (!e.shiftKey) { st.ectx.sel.clear(); st.ectx.onSel && st.ectx.onSel(); renderOverlay(); }
}

function onMove(e) {
  if (st.pan) {
    const scale = st.view.w / st.svg.clientWidth;
    st.view.x = st.pan.vx - (e.clientX - st.pan.sx) * scale;
    st.view.y = st.pan.vy - (e.clientY - st.pan.sy) * scale;
    st.svg.setAttribute('viewBox', `${st.view.x} ${st.view.y} ${st.view.w} ${st.view.h}`);
    renderGrid();
    return;
  }
  if (st.band) { const w = toWorld(e); st.band.x1 = w.x; st.band.y1 = w.y; renderOverlay(); return; }
  if (st.drag) {
    const w = toWorld(e);
    const dx = w.x - st.drag.ox, dy = w.y - st.drag.oy;
    if (!st.drag.moved && (dx || dy)) { st.ectx.beginAction && st.ectx.beginAction(); st.drag.moved = true; }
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
    st.band = null; st.ectx.onSel && st.ectx.onSel(); renderOverlay();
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
  let b = M.dxf ? M.dxf.bounds : null;
  const els = levelElements(st.ectx.activeLevelId);
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  if (b) { minx = b.minx; miny = b.miny; maxx = b.maxx; maxy = b.maxy; }
  const grow = (x, y) => { if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; };
  for (const p of els.pipes) { grow(p.x1, p.y1); grow(p.x2, p.y2); }
  for (const d of els.devices) grow(d.x, d.y);
  if (!Number.isFinite(minx)) { minx = 0; miny = 0; maxx = 1000; maxy = 700; }
  const padX = (maxx - minx) * 0.08 + 1, padY = (maxy - miny) * 0.08 + 1;
  let w = (maxx - minx) + padX * 2, h = (maxy - miny) + padY * 2;
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  st.view = { x: minx - padX, y: sy(maxy) - padY, w, h };
  renderPlan();
}

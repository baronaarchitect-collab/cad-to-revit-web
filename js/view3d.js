/* ============================================================
   CAD → Modelo · view3d.js — visor 3D orbital propio (SVG)
   Proyección en perspectiva + orden del pintor. Sin librerías
   externas: tubos = líneas sombreadas por profundidad, codos =
   esferas, dispositivos = cajas, niveles = rejillas de referencia.
   Arrastre: orbitar · Rueda: zoom · Shift/derecho: encuadre.
   ============================================================ */
import M, { factor } from './model.js';
import { PIPES, systemColor, DEVICES } from './catalog.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const VB = 1000, FOCAL = 1000;
let st = null;

export function mount3d(host, ectx) {
  host.innerHTML = `<svg id="v3-svg" xmlns="${SVGNS}" viewBox="${-VB / 2} ${-VB / 2} ${VB} ${VB}"></svg>
    <div class="ehint" id="v3-hint">Arrastra: orbitar · Rueda: zoom · Shift+arrastre: encuadrar</div>
    <div class="v3-axis" id="v3-axis"></div>`;
  const svg = host.querySelector('#v3-svg');
  st = { host, svg, ectx, cam: null, drag: null };
  svg.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', () => st && (st.drag = null));
  svg.addEventListener('wheel', onWheel, { passive: false });
  frameModel();
  render3d();
}

/* ---- centro/escala del modelo en metros (bucles, sin spread) ---- */
function center() {
  const f = factor();
  const b = M.dxf ? M.dxf.bounds : null;
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity, maxZ = 3;
  if (b) { minx = b.minx; maxx = b.maxx; miny = b.miny; maxy = b.maxy; }
  const grow = (x, y) => { if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; };
  for (const p of M.pipes) { grow(p.x1, p.y1); grow(p.x2, p.y2); if (p.z > maxZ) maxZ = p.z; if (p.z2 > maxZ) maxZ = p.z2; }
  for (const d of M.devices) { grow(d.x, d.y); if (d.z > maxZ) maxZ = d.z; }
  for (const l of M.levels) if (l.elev > maxZ) maxZ = l.elev;
  if (!Number.isFinite(minx)) { minx = 0; maxx = 1000; miny = 0; maxy = 700; }
  const cx = (minx + maxx) / 2 * f, cy = (miny + maxy) / 2 * f;
  const rad = 0.5 * Math.hypot((maxx - minx) * f, (maxy - miny) * f) + 1;
  return { cx, cy, rad, maxZ, bounds: { minx, maxx, miny, maxy } };
}

function frameModel() {
  const c = center(); st._c = c;
  st.cam = { az: -0.9, el: 0.5, dist: c.rad * 2.4 + 4, tx: 0, ty: 0, tz: c.maxZ * 0.4 };
}

/* punto mundo (unidades DXF, z metros) -> metros centrado. Usa el centro cacheado. */
function P(xu, yu, zm) {
  const f = factor(), c = st._c || (st._c = center());
  return [xu * f - c.cx - st.cam.tx, yu * f - c.cy - st.cam.ty, zm - st.cam.tz];
}

/* proyección; devuelve {x,y,z(depth)} o null si detrás de cámara */
function project(p) {
  const cam = st.cam;
  const ce = Math.cos(cam.el), se = Math.sin(cam.el), ca = Math.cos(cam.az), sa = Math.sin(cam.az);
  const eye = [cam.dist * ce * ca, cam.dist * ce * sa, cam.dist * se];
  const fwd = norm([-eye[0], -eye[1], -eye[2]]);
  const right = norm(cross(fwd, [0, 0, 1]));
  const up = cross(right, fwd);
  const rel = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  const cz = dot(rel, fwd);
  if (cz < 0.05) return null;
  const cx = dot(rel, right), cy = dot(rel, up);
  return { x: cx / cz * FOCAL, y: -cy / cz * FOCAL, z: cz };
}

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

export function setTheme3d(t) { if (st) { st.ectx.theme = t; render3d(); } }
function bg3() { return st.ectx.theme === 'light' ? 'radial-gradient(900px 600px at 60% 20%,#f4f7fb 0%,#e6ebf2 60%)' : 'radial-gradient(900px 600px at 60% 20%,#12202e 0%,#0b0f16 60%)'; }

export function render3d() {
  if (!st) return;
  st.svg.style.background = bg3();
  const prims = [];
  const c = center(); st._c = c;
  const f = factor();

  // rejillas de nivel
  const b = c.bounds;
  const nx = 6, ny = 6;
  const lightBg = st.ectx.theme === 'light';
  for (const l of M.levels) {
    const active = l.id === st.ectx.activeLevelId;
    const col = lightBg ? (active ? '#9fb3c8' : '#cdd7e3') : (active ? '#2f4056' : '#1b2636');
    for (let i = 0; i <= nx; i++) {
      const xu = b.minx + (b.maxx - b.minx) * i / nx;
      seg(prims, P(xu, b.miny, l.elev), P(xu, b.maxy, l.elev), col, 0.5, .5);
    }
    for (let j = 0; j <= ny; j++) {
      const yu = b.miny + (b.maxy - b.miny) * j / ny;
      seg(prims, P(b.minx, yu, l.elev), P(b.maxx, yu, l.elev), col, 0.5, .5);
    }
    // etiqueta de nivel
    const lp = project(P(b.minx, b.miny, l.elev));
    if (lp) prims.push({ z: lp.z, svg: `<text x="${lp.x}" y="${lp.y}" font-size="13" font-family="JetBrains Mono" fill="${active ? '#4dd0e1' : '#5d6b7f'}">${l.name} (${l.elev.toFixed(2)} m)</text>` });
  }

  // tubos
  for (const p of M.pipes) {
    const col = systemColor(p.sys);
    const mm = (PIPES[p.pipeId] || {}).mm || 25;
    const w = 1.2 + mm / 20;
    seg(prims, P(p.x1, p.y1, p.z), P(p.x2, p.y2, p.z2), col, w, 1);
  }
  // codos / accesorios
  for (const ft of M.fittings) {
    const pr = project(P(ft.x, ft.y, ft.z));
    if (!pr) continue;
    const col = ft.kind === 'codo' ? '#f4b942' : ft.kind === 'tee' ? '#6bd96b' : '#ff7a45';
    const r = Math.max(1.6, 700 / pr.z * 0.02);
    prims.push({ z: pr.z, svg: `<circle cx="${pr.x}" cy="${pr.y}" r="${r}" fill="${shade(col, pr.z, c)}" stroke="#0b0f16" stroke-width="0.6"/>` });
  }
  // dispositivos como cajas
  for (const d of M.devices) {
    boxPrim(prims, d, c);
  }

  prims.sort((a, b2) => b2.z - a.z);   // lejos primero
  st.svg.innerHTML = prims.map(p => p.svg).join('');
  drawAxis();
}

function seg(prims, a, b, col, w, op) {
  const pa = project(a), pb = project(b);
  if (!pa || !pb) return;
  const z = (pa.z + pb.z) / 2;
  const c = center();
  prims.push({ z, svg: `<line x1="${pa.x}" y1="${pa.y}" x2="${pb.x}" y2="${pb.y}" stroke="${shade(col, z, c)}" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>` });
}

function boxPrim(prims, d, c) {
  const f = factor();
  const s = 0.18 / f;             // media huella ~0.36 m en unidades
  const h = 0.20;                 // alto de la caja (m)
  const z0 = d.z, z1 = d.z + h;
  const cs = [
    [d.x - s, d.y - s, z0], [d.x + s, d.y - s, z0], [d.x + s, d.y + s, z0], [d.x - s, d.y + s, z0],
    [d.x - s, d.y - s, z1], [d.x + s, d.y - s, z1], [d.x + s, d.y + s, z1], [d.x - s, d.y + s, z1],
  ].map(p => P(p[0], p[1], p[2]));
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const col = systemColor((DEVICES[d.type] || {}).sys);
  let zsum = 0, nz = 0;
  const projs = cs.map(project);
  for (const pr of projs) if (pr) { zsum += pr.z; nz++; }
  const zc = nz ? zsum / nz : 999;
  let s2 = '';
  for (const [i, j] of edges) {
    const a = projs[i], b = projs[j];
    if (a && b) s2 += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${shade(col, zc, c)}" stroke-width="1.3"/>`;
  }
  // marca sobre la caja
  const top = project(P(d.x, d.y, z1 + 0.02));
  if (top) s2 += `<circle cx="${top.x}" cy="${top.y}" r="2" fill="${col}"/>`;
  prims.push({ z: zc, svg: s2 });
}

/* atenúa un color hex por profundidad relativa al radio del modelo */
function shade(hex, z, c) {
  const near = c.rad * 0.8, far = c.rad * 3.2 + 6;
  let t = (z - near) / (far - near);
  t = Math.max(0, Math.min(0.6, t));
  const k = 1 - t;
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), bl = parseInt(hex.slice(5, 7), 16);
  const target = st.ectx.theme === 'light' ? 235 : 11;   // atenúa hacia el fondo
  const mix = (v) => Math.round(v * k + target * (1 - k));
  return `rgb(${mix(r)},${mix(g)},${mix(bl)})`;
}

function drawAxis() {
  const el = st.host.querySelector('#v3-axis'); if (!el) return;
  const cam = st.cam;
  const ce = Math.cos(cam.el), se = Math.sin(cam.el), ca = Math.cos(cam.az), sa = Math.sin(cam.az);
  const eye = [cam.dist * ce * ca, cam.dist * ce * sa, cam.dist * se];
  const fwd = norm([-eye[0], -eye[1], -eye[2]]);
  const right = norm(cross(fwd, [0, 0, 1])), up = cross(right, fwd);
  const ax = (v) => `${dot(v, right) * 22},${-dot(v, up) * 22}`;
  el.innerHTML = `<svg viewBox="-30 -30 60 60" width="60" height="60">
    <line x1="0" y1="0" x2="${ax([1, 0, 0])}" stroke="#ff5252" stroke-width="2"/>
    <line x1="0" y1="0" x2="${ax([0, 1, 0])}" stroke="#6bd96b" stroke-width="2"/>
    <line x1="0" y1="0" x2="${ax([0, 0, 1])}" stroke="#4dd0e1" stroke-width="2"/></svg>`;
}

/* ---------------- interacción ---------------- */
function onDown(e) {
  st.drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 2, cam: { ...st.cam } };
  e.preventDefault();
}
function onMove(e) {
  if (!st || !st.drag) return;
  const dx = e.clientX - st.drag.x, dy = e.clientY - st.drag.y;
  if (st.drag.pan) {
    const k = st.cam.dist / FOCAL;
    st.cam.tx = st.drag.cam.tx - dx * k;
    st.cam.tz = st.drag.cam.tz + dy * k;
  } else {
    st.cam.az = st.drag.cam.az - dx * 0.008;
    st.cam.el = Math.max(-1.45, Math.min(1.45, st.drag.cam.el + dy * 0.008));
  }
  render3d();
}
function onWheel(e) {
  e.preventDefault();
  st.cam.dist *= e.deltaY < 0 ? 0.9 : 1.11;
  st.cam.dist = Math.max(1, st.cam.dist);
  render3d();
}

export function reframe3d() { frameModel(); render3d(); }

/* ============================================================
   CAD → Modelo · model.js — estado + persistencia + algoritmos
   - niveles (planta/3D), tubos, accesorios (codos/tees/cruz),
     dispositivos, grupos.
   - modelado desde el DXF: tubería por capa, codos en
     intersecciones, conexión de extremos libres a dispositivos.
   - cantidades: ML de tubo por Ø y unidades de accesorios.
   ============================================================ */
import { UNIT_FACTOR, PIPES, DEVICES, guessDevice, SYSTEMS } from './catalog.js';

const LS = 'cadmodel_v1';

const M = {
  units: 'mm',
  levels: [
    { id: 'L1', name: 'Nivel 1', elev: 0.0 },
    { id: 'L2', name: 'Nivel 2', elev: 3.0 },
  ],
  activeLevelId: 'L1',
  dxf: null,
  dxfName: '',
  pipes: [],
  fittings: [],
  devices: [],
  groups: [],
  seq: 1,
  titleblock: {
    proyecto: 'Proyecto CAD → Modelo',
    plano: 'Planta de instalaciones',
    lamina: 'H-01',
    escala: '1:50',
    fecha: new Date().toISOString().slice(0, 10),
    dibujo: 'LC',
    revision: 'A',
    cliente: 'Life City BIM',
  },
};

/* ---------- utilidades ---------- */
const uid = (p) => p + (M.seq++);
export function factor() { return UNIT_FACTOR[M.units] || 0.001; }
export function level(id) { return M.levels.find(l => l.id === id) || M.levels[0]; }
export function activeLevel() { return level(M.activeLevelId); }
export function m2u(m) { return m / factor(); }          // metros -> unidades del dibujo
export function u2m(u) { return u * factor(); }          // unidades -> metros

/* tolerancia de nodo, en unidades del dibujo (~20 mm reales) */
function nodeTol() { return Math.max(1e-6, 0.02 / factor()); }
/* tolerancia para conectar extremo a dispositivo (~0.8 m reales) */
function connTol() { return 0.8 / factor(); }

/* ---------- persistencia ---------- */
export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(LS) || 'null');
    if (s) Object.assign(M, s);
  } catch (_) {}
  return M;
}
export function save() { try { localStorage.setItem(LS, JSON.stringify(M)); } catch (_) {} }
export function model() { return M; }

/* ---------- DXF ---------- */
export function setDxf(parsed, name) {
  M.dxf = parsed; M.dxfName = name; save();
}

/* ---------- niveles ---------- */
export function addLevel(name, elev) {
  const id = uid('L');
  M.levels.push({ id, name: name || 'Nivel', elev: +elev || 0 });
  M.levels.sort((a, b) => a.elev - b.elev);
  save(); return id;
}
export function updateLevel(id, name, elev) {
  const l = level(id); if (!l) return;
  const oldElev = l.elev;
  l.name = name; l.elev = +elev;
  // reubica en Z los elementos de ese nivel al cambiar su cota
  const d = l.elev - oldElev;
  if (d) shiftLevelElems(id, d);
  M.levels.sort((a, b) => a.elev - b.elev);
  save();
}
export function removeLevel(id) {
  if (M.levels.length <= 1) return false;
  M.pipes = M.pipes.filter(p => p.levelId !== id);
  M.fittings = M.fittings.filter(f => f.levelId !== id);
  M.devices = M.devices.filter(d => d.levelId !== id);
  M.levels = M.levels.filter(l => l.id !== id);
  if (M.activeLevelId === id) M.activeLevelId = M.levels[0].id;
  save(); return true;
}
function shiftLevelElems(levelId, dz) {
  for (const p of M.pipes) if (p.levelId === levelId) { p.z += dz; p.z2 += dz; }
  for (const f of M.fittings) if (f.levelId === levelId) f.z += dz;
  for (const d of M.devices) if (d.levelId === levelId) d.z += dz;
}

/* ---------- dispositivos ---------- */
export function addDevice(type, x, y, levelId, rot = 0) {
  const def = DEVICES[type] || {};
  const lv = level(levelId || M.activeLevelId);
  const id = uid('d');
  M.devices.push({ id, type, x, y, z: lv.elev + (def.hz || 0), levelId: lv.id, rot, groupId: null });
  save(); return id;
}

/* Detecta dispositivos del DXF (INSERT por nombre de bloque; POINT/CIRCLE por capa)
   y los coloca a su altura predeterminada en el nivel activo. */
export function detectDevices(levelId) {
  if (!M.dxf) return { placed: 0, byType: {} };
  const lv = level(levelId || M.activeLevelId);
  const byType = {};
  let placed = 0;
  const push = (type, x, y, rot, block) => {
    const def = DEVICES[type];
    M.devices.push({ id: uid('d'), type, x, y, z: lv.elev + (def.hz || 0), levelId: lv.id, rot: rot || 0, groupId: null, src: 'dxf', block: block || '' });
    byType[type] = (byType[type] || 0) + 1; placed++;
  };
  // 1) INSERT: empareja por nombre de bloque, si no por capa (método del skill dxf-bloques-a-revit).
  //    El nombre del bloque se guarda para caracterizar (equivalente a "Comments" en Revit).
  let insMatched = 0;
  const seen = new Set();
  for (const ins of M.dxf.inserts) {
    const t = guessDevice(ins.block) || guessDevice(ins.layer);
    if (!t) continue;
    const key = t + '|' + Math.round(ins.x) + '|' + Math.round(ins.y);
    if (seen.has(key)) continue;   // evita duplicados por inserciones anidadas
    seen.add(key);
    push(t, ins.x, ins.y, ins.rot, ins.block);
    insMatched++;
  }
  // 2) Solo si NINGÚN bloque coincidió: fallback a POINT/CIRCLE por nombre de capa
  //    (planos que dibujan los aparatos como círculos sueltos, sin bloque).
  if (!insMatched) {
    for (const pt of M.dxf.points) {
      const t = guessDevice(pt.layer);
      if (!t) continue;
      const key = t + '|' + Math.round(pt.x) + '|' + Math.round(pt.y);
      if (seen.has(key)) continue;
      seen.add(key);
      push(t, pt.x, pt.y, 0, pt.layer);
    }
  }
  save();
  return { placed, byType };
}

/* Estadística de bloques del DXF: nombre, conteo y tipo sugerido.
   Base del mapeo manual (método del skill dxf-bloques-a-revit). */
export function dxfBlockStats() {
  if (!M.dxf) return [];
  const map = {};
  for (const ins of M.dxf.inserts) {
    const b = ins.block || '(sin nombre)';
    if (!map[b]) map[b] = { block: b, count: 0, guess: guessDevice(ins.block) || guessDevice(ins.layer) || '' };
    map[b].count++;
  }
  return Object.values(map).sort((a, b) => b.count - a.count);
}

/* Coloca dispositivos desde un mapeo bloque→tipo, en el PUNTO y ROTACIÓN
   exactos de cada INSERT, a la altura del dispositivo. Guarda el nombre
   del bloque para caracterizar (equivalente a "Comments" en Revit). */
export function placeDevicesFromMapping(mapping, levelId) {
  if (!M.dxf) return { placed: 0, byType: {} };
  const lv = level(levelId || M.activeLevelId);
  const byType = {}; let placed = 0; const seen = new Set();
  for (const ins of M.dxf.inserts) {
    const t = mapping[ins.block];
    if (!t || !DEVICES[t]) continue;
    const key = t + '|' + ins.x.toFixed(2) + '|' + ins.y.toFixed(2);
    if (seen.has(key)) continue;
    seen.add(key);
    const def = DEVICES[t];
    M.devices.push({ id: uid('d'), type: t, x: ins.x, y: ins.y, z: lv.elev + (def.hz || 0), levelId: lv.id, rot: ins.rot || 0, groupId: null, src: 'dxf', block: ins.block });
    byType[t] = (byType[t] || 0) + 1; placed++;
  }
  save();
  return { placed, byType };
}

/* ---------- modelado de tubería ---------- */
export function modelPipes(layerSet, sys, pipeId, levelId, offsetM) {
  if (!M.dxf) return { count: 0 };
  const lv = level(levelId || M.activeLevelId);
  const z = lv.elev + (+offsetM || 0);
  let count = 0;
  for (const s of M.dxf.segments) {
    if (!layerSet.has(s.layer)) continue;
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    if (len < nodeTol()) continue;
    M.pipes.push({
      id: uid('p'), sys, pipeId, levelId: lv.id, groupId: null,
      x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, z, z2: z, layer: s.layer,
    });
    count++;
  }
  rebuildFittings();
  save();
  return { count };
}

/* Reconstruye codos/tees/cruces desde los tubos horizontales, por (nivel,z). */
export function rebuildFittings() {
  M.fittings = [];
  const tol = nodeTol();
  const groups = {};
  for (const p of M.pipes) {
    if (p.vertical) continue;
    const gk = p.levelId + '|' + p.z.toFixed(3);
    (groups[gk] = groups[gk] || []).push(p);
  }
  for (const gk in groups) buildFittings(groups[gk], tol, gk.split('|')[0], +gk.split('|')[1]);
}

function buildFittings(pipes, tol, levelId, z) {
  const key = (x, y) => Math.round(x / tol) + '_' + Math.round(y / tol);
  const nodes = new Map();
  const addArm = (x, y, dx, dy) => {
    const k = key(x, y);
    let nd = nodes.get(k);
    if (!nd) { nd = { x, y, arms: [] }; nodes.set(k, nd); }
    nd.arms.push({ dx, dy });
  };
  // brazos por extremo de tubo
  for (const p of pipes) {
    addArm(p.x1, p.y1, p.x2 - p.x1, p.y2 - p.y1);
    addArm(p.x2, p.y2, p.x1 - p.x2, p.y1 - p.y2);
  }
  // uniones en T: un nodo que cae sobre el interior de otro tubo suma dos brazos
  for (const nd of nodes.values()) {
    for (const p of pipes) {
      const hit = onInterior(nd.x, nd.y, p, tol);
      if (hit) { nd.arms.push({ dx: hit.dx, dy: hit.dy }); nd.arms.push({ dx: -hit.dx, dy: -hit.dy }); }
    }
  }
  for (const nd of nodes.values()) {
    const deg = nd.arms.length;
    if (deg < 2) { nd.free = true; continue; }
    if (deg === 2) {
      const ang = angleBetween(nd.arms[0], nd.arms[1]);
      if (ang > 168) continue;                 // tramo recto (unión), sin codo
      M.fittings.push(fit('codo', nd.x, nd.y, levelId, z, Math.round(ang)));
    } else if (deg === 3) {
      M.fittings.push(fit('tee', nd.x, nd.y, levelId, z));
    } else {
      M.fittings.push(fit('cruz', nd.x, nd.y, levelId, z));
    }
  }
  return nodes;
}

function fit(kind, x, y, levelId, z, angle) {
  return { id: uid('f'), kind, x, y, z, levelId, groupId: null, angle: angle || 90 };
}
function angleBetween(a, b) {
  const la = Math.hypot(a.dx, a.dy), lb = Math.hypot(b.dx, b.dy);
  if (la < 1e-9 || lb < 1e-9) return 180;
  let c = (a.dx * b.dx + a.dy * b.dy) / (la * lb);
  c = Math.max(-1, Math.min(1, c));
  return Math.acos(c) * 180 / Math.PI;
}
function onInterior(px, py, s, tol) {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
  const L2 = dx * dx + dy * dy;
  if (L2 < 1e-9) return null;
  const t = ((px - s.x1) * dx + (py - s.y1) * dy) / L2;
  if (t <= 0.03 || t >= 0.97) return null;         // no cerca de sus extremos
  const cx = s.x1 + t * dx, cy = s.y1 + t * dy;
  if (Math.hypot(px - cx, py - cy) > tol) return null;
  return { dx, dy };
}

/* ---------- conexión de extremos libres a dispositivos ---------- */
export function connectEndpoints(pipeSubset) {
  const tol = nodeTol();
  const pool = pipeSubset && pipeSubset.length ? pipeSubset : M.pipes.filter(p => !p.vertical);
  // nodos de grado por (levelId,z)
  const key = (x, y) => Math.round(x / tol) + '_' + Math.round(y / tol);
  const deg = new Map();
  for (const p of pool) {
    if (p.vertical) continue;
    for (const [x, y] of [[p.x1, p.y1], [p.x2, p.y2]]) {
      const k = p.levelId + '|' + p.z.toFixed(3) + '|' + key(x, y);
      deg.set(k, (deg.get(k) || 0) + 1);
    }
  }
  let made = 0;
  const done = new Set();
  for (const p of pool) {
    if (p.vertical) continue;
    for (const [x, y] of [[p.x1, p.y1], [p.x2, p.y2]]) {
      const kk = p.levelId + '|' + p.z.toFixed(3) + '|' + key(x, y);
      if ((deg.get(kk) || 0) !== 1) continue;      // solo extremos libres
      if (done.has(kk)) continue;
      // prioriza un dispositivo del mismo sistema; si no hay, el más cercano
      const dev = nearestDevice(x, y, connTol(), p.sys) || nearestDevice(x, y, connTol());
      if (!dev) continue;
      done.add(kk);
      // tramo horizontal del extremo al dispositivo (si están separados en planta)
      if (Math.hypot(dev.x - x, dev.y - y) > tol) {
        M.pipes.push({ id: uid('p'), sys: p.sys, pipeId: p.pipeId, levelId: p.levelId, groupId: null,
          x1: x, y1: y, x2: dev.x, y2: dev.y, z: p.z, z2: p.z, conn: true });
      }
      // bajante/subida vertical hasta la altura del dispositivo
      M.pipes.push({ id: uid('p'), sys: p.sys, pipeId: p.pipeId, levelId: p.levelId, groupId: null,
        x1: dev.x, y1: dev.y, x2: dev.x, y2: dev.y, z: p.z, z2: dev.z, vertical: true, conn: true, toDevice: dev.id });
      // codo en el quiebre horizontal→vertical
      M.fittings.push(fit('codo', dev.x, dev.y, p.levelId, p.z, 90));
      made++;
    }
  }
  save();
  return { made };
}
function nearestDevice(x, y, tol, sys) {
  let best = null, bd = tol;
  for (const d of M.devices) {
    if (sys && (DEVICES[d.type] || {}).sys !== sys) continue;
    const dist = Math.hypot(d.x - x, d.y - y);
    if (dist <= bd) { bd = dist; best = d; }
  }
  return best;
}

/* ---------- grupos ---------- */
export function makeGroup(ids, name) {
  const id = uid('g');
  const lv = M.activeLevelId;
  M.groups.push({ id, name: name || ('Grupo ' + M.groups.length + 1), levelId: lv });
  for (const el of elementsById(ids)) el.groupId = id;
  save(); return id;
}
export function ungroup(groupId) {
  for (const el of M.pipes.concat(M.fittings, M.devices)) if (el.groupId === groupId) el.groupId = null;
  M.groups = M.groups.filter(g => g.id !== groupId);
  save();
}
export function moveGroupToLevel(groupId, newLevelId) {
  const g = M.groups.find(x => x.id === groupId); if (!g) return;
  const newElev = level(newLevelId).elev;
  const oldElev = level(g.levelId).elev;
  const dz = newElev - oldElev;
  for (const p of M.pipes) if (p.groupId === groupId) { p.z += dz; p.z2 += dz; p.levelId = newLevelId; }
  for (const f of M.fittings) if (f.groupId === groupId) { f.z += dz; f.levelId = newLevelId; }
  for (const d of M.devices) if (d.groupId === groupId) { d.z += dz; d.levelId = newLevelId; }
  g.levelId = newLevelId;
  save();
}
export function groupOf(el) { return el && el.groupId ? M.groups.find(g => g.id === el.groupId) : null; }
export function elementsById(ids) {
  const set = new Set(ids);
  return M.pipes.concat(M.fittings, M.devices).filter(e => set.has(e.id));
}
export function deleteIds(ids) {
  const set = new Set(ids);
  M.pipes = M.pipes.filter(p => !set.has(p.id));
  M.fittings = M.fittings.filter(f => !set.has(f.id));
  M.devices = M.devices.filter(d => !set.has(d.id));
  save();
}

/* ---------- cantidades ---------- */
export function quantities() {
  const f = factor();
  const pipeByKey = {};   // sys|pipeId -> meters
  for (const p of M.pipes) {
    const L = p.vertical ? Math.abs(p.z2 - p.z) : Math.hypot(p.x2 - p.x1, p.y2 - p.y1) * f;
    const k = p.sys + '|' + p.pipeId;
    pipeByKey[k] = (pipeByKey[k] || 0) + L;
  }
  const fitByKind = {};
  for (const ft of M.fittings) fitByKind[ft.kind] = (fitByKind[ft.kind] || 0) + 1;
  const devByType = {};
  for (const d of M.devices) devByType[d.type] = (devByType[d.type] || 0) + 1;
  const totalPipe = Object.values(pipeByKey).reduce((a, b) => a + b, 0);
  return { pipeByKey, fitByKind, devByType, totalPipe };
}

/* elementos visibles en un nivel (para planta) */
export function levelElements(levelId) {
  return {
    pipes: M.pipes.filter(p => p.levelId === levelId),
    fittings: M.fittings.filter(f => f.levelId === levelId),
    devices: M.devices.filter(d => d.levelId === levelId),
  };
}

/* ---------- historial (deshacer / rehacer) ---------- */
let _undo = [], _redo = [];
function snap() {
  return JSON.stringify({
    pipes: M.pipes, fittings: M.fittings, devices: M.devices, groups: M.groups,
    levels: M.levels, activeLevelId: M.activeLevelId, titleblock: M.titleblock, seq: M.seq,
  });
}
function restore(s) {
  const o = JSON.parse(s);
  M.pipes = o.pipes; M.fittings = o.fittings; M.devices = o.devices; M.groups = o.groups;
  M.levels = o.levels; M.activeLevelId = o.activeLevelId; M.titleblock = o.titleblock; M.seq = o.seq;
  save();
}
/* Llamar ANTES de cada acción que modifica el modelo. */
export function pushHistory() { _undo.push(snap()); if (_undo.length > 80) _undo.shift(); _redo.length = 0; }
export function undo() { if (!_undo.length) return false; _redo.push(snap()); restore(_undo.pop()); return true; }
export function redo() { if (!_redo.length) return false; _undo.push(snap()); restore(_redo.pop()); return true; }
export function canUndo() { return _undo.length > 0; }
export function canRedo() { return _redo.length > 0; }

export function clearModel() {
  M.pipes = []; M.fittings = []; M.devices = []; M.groups = [];
  save();
}
export function systemName(sys) { return (SYSTEMS[sys] && SYSTEMS[sys].name) || sys; }

export default M;

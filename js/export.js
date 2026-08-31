/* ============================================================
   CAD → Modelo · export.js — exporta el modelo a JSON para el
   plugin de Revit (CadModeloImporter), que crea tubería + codos
   NATIVOS de Revit. Todo en METROS, recentrado al mínimo del
   modelo (cerca del origen) para evitar el aviso de "lejos del
   origen" en Revit. Z es la elevación real (m).
   ============================================================ */
import M, { u2m, quantities, systemName } from './model.js';
import { PIPES, SYSTEMS, deviceName, pipeLabel } from './catalog.js';

const r6 = (v) => Math.round(v * 1e6) / 1e6;

export function buildRevitModel() {
  // mínimo del modelo en metros → recentrar
  let minX = Infinity, minY = Infinity;
  for (const p of M.pipes) {
    minX = Math.min(minX, u2m(Math.min(p.x1, p.x2)));
    minY = Math.min(minY, u2m(Math.min(p.y1, p.y2)));
  }
  for (const d of M.devices) { minX = Math.min(minX, u2m(d.x)); minY = Math.min(minY, u2m(d.y)); }
  if (!Number.isFinite(minX)) { minX = 0; minY = 0; }

  const P = (xu, yu, z) => [r6(u2m(xu) - minX), r6(u2m(yu) - minY), r6(z)];
  const lvl = (id) => { const l = M.levels.find(x => x.id === id); return l ? l.name : ''; };
  const grp = (id) => { const g = M.groups.find(x => x.id === id); return g ? g.name : null; };

  const pipes = M.pipes.map(p => ({
    id: p.id,
    system: p.sys,
    systemName: systemName(p.sys),
    diameter_mm: (PIPES[p.pipeId] || {}).mm || 25,
    diameter_label: pipeLabel(p.pipeId),
    level: lvl(p.levelId),
    group: grp(p.groupId),
    start: P(p.x1, p.y1, p.z),
    end: P(p.x2, p.y2, p.z2),
    vertical: !!p.vertical,
    connector: !!p.conn,
  }));

  const fittings = M.fittings.map(ft => ({
    kind: ft.kind, level: lvl(ft.levelId), angle: ft.angle || 90, position: P(ft.x, ft.y, ft.z),
  }));

  const devices = M.devices.map(d => ({
    type: d.type, name: deviceName(d.type), block: d.block || '',
    level: lvl(d.levelId), rotation_deg: d.rot || 0, position: P(d.x, d.y, d.z),
  }));

  const levels = M.levels.map(l => ({ name: l.name, elevation: r6(l.elev) }));
  const q = quantities();

  return {
    format: 'CADMODEL-MEP',
    version: 1,
    units: 'm',
    source: 'CAD → Modelo MEP (web)',
    project: M.titleblock ? M.titleblock.proyecto : '',
    basePoint_m: [r6(minX), r6(minY), 0],
    levels, pipes, fittings, devices,
    summary: {
      pipes: pipes.length,
      totalPipe_m: r6(q.totalPipe),
      fittings: q.fitByKind,
      devices: devices.length,
    },
  };
}

export function downloadRevitJson() {
  const data = buildRevitModel();
  if (!data.pipes.length && !data.devices.length) return { ok: false, pipes: 0 };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const base = ((M.titleblock && M.titleblock.proyecto) || 'modelo').replace(/[^\w\-]+/g, '_').slice(0, 60) || 'modelo';
  a.href = url; a.download = base + '.cadmodel.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, pipes: data.pipes.length, devices: data.devices.length };
}

/* ============================================================
   CAD → Modelo · app.js — shell + orquestación del flujo
   Flujo: 1) Insertar DXF  2) Detectar dispositivos  3) Modelar
   tubería  4) Conectar extremos → agrupar / cambiar de nivel.
   Vistas: Planta (2D) y 3D + apartado de Planos.
   ============================================================ */
import M, {
  load, save, model, setDxf, factor, u2m,
  addLevel, updateLevel, removeLevel, level, activeLevel,
  detectDevices, modelPipes, connectEndpoints, rebuildFittings,
  makeGroup, ungroup, moveGroupToLevel, groupOf, deleteIds, elementsById,
  clearModel, systemName,
  dxfBlockStats, placeDevicesFromMapping,
  pushHistory, undo, redo, canUndo, canRedo,
} from './model.js';
import { parseDxf } from './dxf.js';
import {
  SYSTEMS, PIPES, DEVICES, PALETTE_GROUPS, symbolMarkup, deviceName,
  pipeLabel, systemColor, UNIT_FACTOR,
} from './catalog.js';
import { mountPlan, renderPlan, planFit, rotateSelection, setPlanTheme, refreshDxf } from './view2d.js';
import { mount3d, render3d, reframe3d, setTheme3d } from './view3d.js';
import { renderPlanos } from './planos.js';
import { downloadRevitJson } from './export.js';
import { toast, modal, confirmDialog } from './ui.js';

load();

const cfg = {
  layers: new Set(),
  sys: 'hidraulico',
  pipeId: SYSTEMS.hidraulico.pipes[0],
  levelId: M.activeLevelId,
  offset: 0.3,
};

const ectx = {
  tool: 'select',
  sel: new Set(),
  activeLevelId: M.activeLevelId,
  dxfLayers: cfg.layers,
  gridOff: false,
  dxfOff: false,
  theme: 'dark',
  symScale: 1,
  onChange: () => { save(); refresh(); },
  onSel: () => buildInspector(),
  beginAction: () => pushHistory(),   // snapshot antes de mover/colocar en el lienzo
};

let viewMode = '2d';

function computeSymScale() { ectx.symScale = (0.3 / factor()) / 12; }
computeSymScale();

/* ---------------- layout ---------------- */
const root = document.getElementById('root');
root.innerHTML = `
  <div id="cad-app">
    <aside class="rail" id="rail"></aside>
    <section class="stage">
      <div class="stage-toolbar" id="stage-toolbar"></div>
      <div class="stage-body">
        <div class="canvas-host" id="host-2d"></div>
        <div class="canvas-host hidden" id="host-3d"></div>
        <div class="canvas-host hidden scroll" id="host-planos"></div>
      </div>
    </section>
    <aside class="inspector" id="inspector"></aside>
  </div>`;

buildRail();
buildToolbar();
buildInspector();
mountPlan(document.getElementById('host-2d'), ectx);
mount3d(document.getElementById('host-3d'), ectx);
window.addEventListener('keydown', onKey);

/* ---------------- barra izquierda ---------------- */
function buildRail() {
  const rail = document.getElementById('rail');
  const dxf = M.dxf;
  const layerRows = dxf ? dxf.layerList.map(name =>
    `<label class="lyr"><input type="checkbox" data-lyr="${enc(name)}" ${cfg.layers.has(name) ? 'checked' : ''}>
       <span class="lyr-n">${name}</span><span class="lyr-c">${dxf.layers[name]}</span></label>`).join('')
    : `<div class="dim sm">Inserta un DXF para ver sus capas.</div>`;

  const sysOpts = Object.entries(SYSTEMS).map(([k, v]) =>
    `<option value="${k}" ${cfg.sys === k ? 'selected' : ''}>${v.name}</option>`).join('');
  const pipeOpts = SYSTEMS[cfg.sys].pipes.map(pid =>
    `<option value="${pid}" ${cfg.pipeId === pid ? 'selected' : ''}>${pipeLabel(pid)}</option>`).join('');
  const lvlOpts = M.levels.map(l =>
    `<option value="${l.id}" ${cfg.levelId === l.id ? 'selected' : ''}>${l.name} · ${l.elev.toFixed(2)} m</option>`).join('');
  const unitOpts = Object.keys(UNIT_FACTOR).map(u =>
    `<option value="${u}" ${M.units === u ? 'selected' : ''}>${u}</option>`).join('');

  const levelList = M.levels.map(l =>
    `<div class="lv-row ${l.id === ectx.activeLevelId ? 'on' : ''}" data-lv="${l.id}">
       <span class="lv-name">${l.name}</span><span class="lv-el">${l.elev.toFixed(2)} m</span>
       <button class="ic" data-lvedit="${l.id}" title="Editar">✎</button>
       <button class="ic" data-lvdel="${l.id}" title="Eliminar">✕</button></div>`).join('');

  const pal = PALETTE_GROUPS.map(g =>
    `<div class="pal-title">${g.title}</div>` + g.items.map(t =>
      `<div class="ptool ${ectx.tool === t ? 'on' : ''}" data-tool="${t}" style="color:${systemColor((DEVICES[t] || {}).sys)}">
         <svg viewBox="-16 -16 32 32">${symbolMarkup(t)}</svg>
         <span style="color:var(--text)">${deviceName(t)}</span></div>`).join('')).join('');

  rail.innerHTML = `
    <h3 class="rail-h">Proceso</h3>
    <div class="proc">
      <button class="pbtn" id="b-dxf"><b>1</b> Insertar DXF</button>
      <button class="pbtn" id="b-detect" ${M.dxf ? '' : 'disabled'}><b>2</b> Detectar dispositivos</button>
      <button class="pbtn" id="b-pipes" ${M.dxf ? '' : 'disabled'}><b>3</b> Modelar tubería</button>
      <button class="pbtn" id="b-connect"><b>4</b> Conectar extremos</button>
    </div>
    <input type="file" id="dxf-file" accept=".dxf" class="hidden">
    ${M.dxf ? `<div class="dim sm" style="margin:6px 2px">📄 ${M.dxfName}</div>` : ''}

    <h3 class="rail-h">Configuración de modelado</h3>
    <div class="cfg">
      <div class="f"><label>Unidades del DXF</label><select id="c-units">${unitOpts}</select></div>
      <div class="f"><label>Sistema</label><select id="c-sys">${sysOpts}</select></div>
      <div class="f"><label>Tipo de tubo</label><select id="c-pipe">${pipeOpts}</select></div>
      <div class="f"><label>Nivel</label><select id="c-level">${lvlOpts}</select></div>
      <div class="f"><label>Desfase del nivel (m)</label><input type="number" id="c-offset" step="0.05" value="${cfg.offset}"></div>
      <label class="rail-sub">Capa(s) a modelar</label>
      <div class="lyrs">${layerRows}</div>
    </div>

    <h3 class="rail-h">Niveles <button class="ic add" id="lv-add" title="Añadir nivel">＋</button></h3>
    <div class="levels">${levelList}</div>

    <h3 class="rail-h">Dispositivos (colocar manual)</h3>
    <div class="ptool ${ectx.tool === 'select' ? 'on' : ''}" data-tool="select">
      <svg viewBox="-14 -14 28 28"><path d="M-6 -8 L6 2 L-1 2 L2 8 L-2 8 L-4 2 L-8 4 Z" fill="currentColor"/></svg> Seleccionar</div>
    ${pal}`;

  // proceso
  rail.querySelector('#b-dxf').addEventListener('click', () => rail.querySelector('#dxf-file').click());
  rail.querySelector('#dxf-file').addEventListener('change', onDxfFile);
  rail.querySelector('#b-detect').addEventListener('click', doDetect);
  rail.querySelector('#b-pipes').addEventListener('click', doModelPipes);
  rail.querySelector('#b-connect').addEventListener('click', doConnect);

  // config
  rail.querySelectorAll('[data-lyr]').forEach(cb => cb.addEventListener('change', () => {
    const name = dec(cb.dataset.lyr);
    if (cb.checked) cfg.layers.add(name); else cfg.layers.delete(name);
    refreshDxf();
  }));
  rail.querySelector('#c-units').addEventListener('change', e => { M.units = e.target.value; save(); computeSymScale(); refreshViews(); });
  rail.querySelector('#c-sys').addEventListener('change', e => {
    cfg.sys = e.target.value; cfg.pipeId = SYSTEMS[cfg.sys].pipes[0]; buildRail();
  });
  rail.querySelector('#c-pipe').addEventListener('change', e => { cfg.pipeId = e.target.value; });
  rail.querySelector('#c-level').addEventListener('change', e => { cfg.levelId = e.target.value; });
  rail.querySelector('#c-offset').addEventListener('change', e => { cfg.offset = +e.target.value || 0; });

  // niveles
  rail.querySelectorAll('[data-lv]').forEach(row => row.addEventListener('click', e => {
    if (e.target.closest('.ic')) return;
    ectx.activeLevelId = row.dataset.lv; M.activeLevelId = row.dataset.lv; save();
    buildRail(); refreshViews();
  }));
  rail.querySelector('#lv-add').addEventListener('click', () => editLevel(null));
  rail.querySelectorAll('[data-lvedit]').forEach(b => b.addEventListener('click', () => editLevel(b.dataset.lvedit)));
  rail.querySelectorAll('[data-lvdel]').forEach(b => b.addEventListener('click', () => {
    confirmDialog('Eliminar nivel', 'Se eliminarán también los elementos modelados en ese nivel. ¿Continuar?', () => {
      pushHistory();
      if (removeLevel(b.dataset.lvdel)) { ectx.activeLevelId = M.activeLevelId; cfg.levelId = M.activeLevelId; buildRail(); refreshViews(); }
      else toast('Debe existir al menos un nivel.');
    });
  }));

  // paleta
  rail.querySelectorAll('.ptool').forEach(el => el.addEventListener('click', () => {
    ectx.tool = el.dataset.tool;
    rail.querySelectorAll('.ptool').forEach(x => x.classList.toggle('on', x === el));
  }));
}

/* ---------------- barra superior de la vista ---------------- */
function buildToolbar() {
  const tb = document.getElementById('stage-toolbar');
  tb.innerHTML = `
    <div class="seg">
      <button class="segb ${viewMode === '2d' ? 'on' : ''}" data-view="2d">Planta</button>
      <button class="segb ${viewMode === '3d' ? 'on' : ''}" data-view="3d">3D</button>
      <button class="segb ${viewMode === 'planos' ? 'on' : ''}" data-view="planos">Planos</button>
    </div>
    <div class="spacer"></div>
    <span class="lvchip">Nivel activo: <b>${activeLevel().name}</b></span>
    <button class="btn sm" id="t-undo" title="Deshacer (Ctrl+Z)" ${canUndo() ? '' : 'disabled'}>↶ Deshacer</button>
    <button class="btn sm" id="t-redo" title="Rehacer (Ctrl+Y)" ${canRedo() ? '' : 'disabled'}>↷ Rehacer</button>
    <button class="btn sm" id="t-fit">Encuadrar</button>
    <button class="btn sm" id="t-grid">Grid</button>
    <button class="btn sm" id="t-theme">${ectx.theme === 'dark' ? '☀ Fondo claro' : '🌙 Fondo oscuro'}</button>
    <button class="btn sm primary" id="t-export">⬇ Exportar a Revit</button>
    <button class="btn sm ghost" id="t-clear">Limpiar modelo</button>`;
  tb.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));
  tb.querySelector('#t-undo').addEventListener('click', doUndo);
  tb.querySelector('#t-redo').addEventListener('click', doRedo);
  tb.querySelector('#t-fit').addEventListener('click', () => { if (viewMode === '2d') planFit(); else if (viewMode === '3d') reframe3d(); });
  tb.querySelector('#t-grid').addEventListener('click', () => { ectx.gridOff = !ectx.gridOff; renderPlan(); });
  tb.querySelector('#t-theme').addEventListener('click', () => {
    ectx.theme = ectx.theme === 'dark' ? 'light' : 'dark';
    setPlanTheme(ectx.theme); setTheme3d(ectx.theme); buildToolbar();
  });
  tb.querySelector('#t-export').addEventListener('click', () => {
    const r = downloadRevitJson();
    if (!r.ok) return toast('No hay nada que exportar. Modela tubería o coloca dispositivos primero.');
    toast(`Exportado ${r.pipes} tubos y ${r.devices} dispositivos a JSON. Ábrelo con el plugin de Revit (Life City BIM → Importar tubería).`);
  });
  tb.querySelector('#t-clear').addEventListener('click', () => confirmDialog('Limpiar modelo', 'Elimina tubos, accesorios, dispositivos y grupos (mantiene el DXF y los niveles).', () => { pushHistory(); clearModel(); ectx.sel.clear(); refresh(); }));
}

function switchView(mode) {
  viewMode = mode;
  document.getElementById('host-2d').classList.toggle('hidden', mode !== '2d');
  document.getElementById('host-3d').classList.toggle('hidden', mode !== '3d');
  document.getElementById('host-planos').classList.toggle('hidden', mode !== 'planos');
  buildToolbar();
  if (mode === '2d') renderPlan();
  if (mode === '3d') { reframe3d(); }
  if (mode === 'planos') renderPlanos(document.getElementById('host-planos'));
}

/* ---------------- inspector (derecha) ---------------- */
function buildInspector() {
  const box = document.getElementById('inspector');
  const sel = [...ectx.sel];
  const els = elementsById(sel);
  let selHtml;
  if (!els.length) selHtml = `<div class="dim sm">Nada seleccionado. Clic para seleccionar; Shift+arrastre = caja.</div>`;
  else {
    const byKind = {};
    for (const e of els) {
      const k = e.type ? 'dispositivo' : (e.kind ? 'accesorio' : 'tubo');
      byKind[k] = (byKind[k] || 0) + 1;
    }
    const g = els.map(e => e.groupId).find(Boolean);
    selHtml = `<div class="sel-sum">${Object.entries(byKind).map(([k, n]) => `<span class="pill">${n} ${k}${n > 1 ? 's' : ''}</span>`).join(' ')}</div>
      ${g ? `<div class="dim sm" style="margin-top:6px">En grupo: <b>${(groupOf({ groupId: g }) || {}).name || g}</b></div>` : ''}
      <div class="ins-actions">
        <button class="btn sm" id="i-rot">Rotar 90° (R)</button>
        <button class="btn sm" id="i-del">Borrar (Supr)</button>
      </div>`;
  }

  const groupList = M.groups.length ? M.groups.map(gr => {
    const lvOpts = M.levels.map(l => `<option value="${l.id}" ${l.id === gr.levelId ? 'selected' : ''}>${l.name}</option>`).join('');
    return `<div class="gr-row">
      <span class="gr-name">${gr.name}</span>
      <select class="gr-lv" data-grlv="${gr.id}">${lvOpts}</select>
      <button class="ic" data-grdel="${gr.id}" title="Desagrupar">⤫</button></div>`;
  }).join('') : `<div class="dim sm">Sin grupos. Selecciona elementos y usa “Agrupar”.</div>`;

  box.innerHTML = `
    <h3 class="rail-h">Selección</h3>
    <div id="ins-sel">${selHtml}</div>
    <div class="ins-actions" style="margin-top:12px">
      <button class="btn sm primary" id="i-group" ${ectx.sel.size ? '' : 'disabled'}>Agrupar selección</button>
    </div>
    <h3 class="rail-h">Grupos <span class="dim">(cambiar de nivel)</span></h3>
    <div class="groups">${groupList}</div>

    <h3 class="rail-h">Leyenda</h3>
    <div class="legend">
      ${Object.entries(SYSTEMS).map(([k, v]) => `<div class="lg"><span class="sw" style="background:${v.color}"></span>${v.name}</div>`).join('')}
      <div class="lg"><span class="dot" style="background:#f4b942"></span>Codo</div>
      <div class="lg"><span class="dot" style="background:#6bd96b"></span>Tee</div>
      <div class="lg"><span class="dot" style="background:#ff7a45"></span>Cruz</div>
    </div>`;

  const bind = (id, fn) => { const el = box.querySelector('#' + id); if (el) el.addEventListener('click', fn); };
  bind('i-rot', () => { pushHistory(); rotateSelection(); save(); if (viewMode === '3d') render3d(); });
  bind('i-del', doDelete);
  bind('i-group', doGroup);
  box.querySelectorAll('[data-grlv]').forEach(sel2 => sel2.addEventListener('change', () => {
    pushHistory(); moveGroupToLevel(sel2.dataset.grlv, sel2.value); refresh(); toast('Grupo movido de nivel.');
  }));
  box.querySelectorAll('[data-grdel]').forEach(b => b.addEventListener('click', () => { pushHistory(); ungroup(b.dataset.grdel); refresh(); }));
}

/* ---------------- acciones del flujo ---------------- */
function onDxfFile(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const parsed = parseDxf(rd.result);
      setDxf(parsed, file.name);
      cfg.layers.clear();
      // preselecciona la capa con más geometría lineal como conveniencia
      if (parsed.layerList[0]) cfg.layers.add(parsed.layerList[0]);
      buildRail();
      if (viewMode !== '2d') switchView('2d');
      refreshDxf(); planFit(); buildToolbar();
      toast(`DXF cargado: ${parsed.segments.length} segmentos · ${parsed.inserts.length} bloques · ${parsed.layerList.length} capas.`);
    } catch (err) {
      toast('No se pudo leer el DXF: ' + err.message);
    }
  };
  rd.readAsText(file);
  e.target.value = '';
}

function doDetect() {
  if (!M.dxf) return toast('Primero inserta un DXF.');
  const stats = dxfBlockStats();
  if (!stats.length) {
    // DXF sin bloques INSERT: fallback por capa/puntos
    pushHistory();
    const r = detectDevices(ectx.activeLevelId);
    refresh();
    return toast(r.placed ? `Colocados ${r.placed} dispositivos (por capa) en su punto exacto.` : 'El DXF no tiene bloques ni puntos reconocibles como dispositivos.');
  }
  const devOpts = Object.entries(DEVICES).map(([k, v]) => ({ k, name: v.name, hz: v.hz }));
  const rows = stats.map(s => `<tr>
      <td><b>${s.block}</b></td>
      <td class="num">${s.count}</td>
      <td><select data-map="${enc(s.block)}">
        <option value="">— no colocar —</option>
        ${devOpts.map(o => `<option value="${o.k}" ${s.guess === o.k ? 'selected' : ''}>${o.name} · ${o.hz.toFixed(2)} m</option>`).join('')}
      </select></td></tr>`).join('');
  const bg = modal('Detectar dispositivos · mapear bloques del DXF', `
    <div class="dim sm" style="margin-bottom:12px;line-height:1.6">Método del skill <code>dxf-bloques-a-revit</code>: cada bloque del DXF se coloca como el dispositivo elegido, en su <b>punto y rotación exactos</b>, a la <b>altura</b> del dispositivo en el <b>nivel activo</b> (${activeLevel().name}). El nombre del bloque se guarda para caracterizar.</div>
    <table class="data sm"><thead><tr><th>Bloque del DXF</th><th class="num"># inserciones</th><th>Colocar como…</th></tr></thead>
      <tbody>${rows}</tbody></table>`,
    { wide: true, footHtml: `<button class="btn ghost" data-x>Cancelar</button><button class="btn primary" data-ok>Colocar en su punto exacto</button>` });
  bg.querySelector('[data-x]').addEventListener('click', () => bg.close());
  bg.querySelector('[data-ok]').addEventListener('click', () => {
    const mapping = {};
    bg.querySelectorAll('[data-map]').forEach(sel => { if (sel.value) mapping[dec(sel.dataset.map)] = sel.value; });
    bg.close();
    if (!Object.keys(mapping).length) return toast('No elegiste ningún bloque para colocar.');
    pushHistory();
    const r = placeDevicesFromMapping(mapping, ectx.activeLevelId);
    refresh();
    const detail = Object.entries(r.byType).map(([t, n]) => `${n}× ${deviceName(t)}`).join(' · ');
    toast(`Colocados ${r.placed} dispositivos en su punto exacto. ${detail}`);
  });
}

function doModelPipes() {
  if (!M.dxf) return toast('Primero inserta un DXF.');
  if (!cfg.layers.size) return toast('Marca al menos una capa a modelar en la configuración.');
  pushHistory();
  const r = modelPipes(cfg.layers, cfg.sys, cfg.pipeId, cfg.levelId, cfg.offset);
  refresh();
  const nf = M.fittings.length;
  toast(`Modelados ${r.count} tramos de ${systemName(cfg.sys)} en ${level(cfg.levelId).name}. Codos/accesorios: ${nf}.`);
}

function doConnect() {
  if (!M.pipes.length) return toast('No hay tubería modelada.');
  if (!M.devices.length) return toast('No hay dispositivos. Detéctalos o colócalos primero.');
  // si hay tubos seleccionados, conecta solo esos; si no, todos
  const selPipes = elementsById([...ectx.sel]).filter(e => e.x1 != null && !e.vertical);
  pushHistory();
  const r = connectEndpoints(selPipes.length ? selPipes : null);
  refresh();
  toast(r.made ? `Conectados ${r.made} extremos libres al dispositivo más cercano (bajante/subida vertical + codo).`
    : 'No se encontraron extremos libres cerca de un dispositivo (revisa la tolerancia/posiciones).');
}

function doGroup() {
  if (!ectx.sel.size) return;
  pushHistory();
  const id = makeGroup([...ectx.sel], 'Grupo ' + (M.groups.length + 1));
  toast('Grupo creado. Cámbialo de nivel desde el panel “Grupos”.');
  refresh();
}

function doDelete() {
  if (!ectx.sel.size) return;
  pushHistory();
  deleteIds([...ectx.sel]);
  ectx.sel.clear();
  rebuildFittings(); save();
  refresh();
}

function onKey(e) {
  if (e.key === 'Escape') { ectx.tool = 'select'; ectx.sel.clear(); buildRail(); renderPlan(); buildInspector(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && ectx.sel.size) { doDelete(); }
  if (e.key === 'r' && ectx.sel.size) { pushHistory(); rotateSelection(); save(); if (viewMode === '3d') render3d(); }
  const mod = e.ctrlKey || e.metaKey;
  if (mod && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) { e.preventDefault(); doUndo(); }
  if (mod && ((e.key === 'z' || e.key === 'Z') && e.shiftKey || e.key === 'y' || e.key === 'Y')) { e.preventDefault(); doRedo(); }
}

function doUndo() { if (undo()) { afterHistory(); toast('Deshecho'); } else toast('Nada que deshacer'); }
function doRedo() { if (redo()) { afterHistory(); toast('Rehecho'); } else toast('Nada que rehacer'); }
function afterHistory() {
  ectx.activeLevelId = M.activeLevelId; cfg.levelId = M.activeLevelId; ectx.sel.clear();
  buildRail(); buildToolbar(); buildInspector(); refreshViews();
}

/* ---------------- niveles: editor ---------------- */
function editLevel(id) {
  const l = id ? level(id) : null;
  const bg = modal(id ? 'Editar nivel' : 'Nuevo nivel', `
    <div class="f"><label>Nombre</label><input id="lv-n" value="${l ? l.name : 'Nivel ' + (M.levels.length + 1)}"></div>
    <div class="f"><label>Elevación (m)</label><input id="lv-e" type="number" step="0.05" value="${l ? l.elev : 3.0}"></div>`,
    { footHtml: `<button class="btn ghost" data-x>Cancelar</button><button class="btn primary" data-ok>Guardar</button>` });
  bg.querySelector('[data-x]').addEventListener('click', () => bg.close());
  bg.querySelector('[data-ok]').addEventListener('click', () => {
    const name = bg.querySelector('#lv-n').value.trim() || 'Nivel';
    const elev = +bg.querySelector('#lv-e').value || 0;
    pushHistory();
    if (id) updateLevel(id, name, elev); else { const nid = addLevel(name, elev); ectx.activeLevelId = nid; M.activeLevelId = nid; cfg.levelId = nid; }
    bg.close(); buildRail(); refreshViews();
  });
}

/* ---------------- refresco ---------------- */
function refreshViews() {
  if (viewMode === '2d') renderPlan();
  else if (viewMode === '3d') render3d();
  else renderPlanos(document.getElementById('host-planos'));
  buildToolbar();
}
function refresh() { save(); buildRail(); buildInspector(); refreshViews(); }

/* ---------------- helpers ---------------- */
function enc(s) { return s.replace(/"/g, '&quot;'); }
function dec(s) { return s.replace(/&quot;/g, '"'); }

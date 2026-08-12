/* ============================================================
   CAD → Modelo · dxf.js — parser DXF ASCII con expansión de BLOQUES
   Igual que el plugin CAD→Revit (que recorre GeometryInstance /
   GetInstanceGeometry recursivamente): la geometría dentro de los
   bloques se APLANA a coordenadas de modelo, transformada por el
   punto de inserción, la rotación y la escala de cada INSERT.
   Extrae por capa: LINE, LWPOLYLINE, POLYLINE, ARC, CIRCLE, POINT.
   Los INSERT se registran (nombre, punto, rotación) para colocar
   dispositivos, y además se expanden recursivamente.
   ============================================================ */

function tokenize(text) {
  const lines = text.split(/\r\n|\r|\n/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i].trim(), 10);
    if (Number.isNaN(code)) { i -= 1; continue; }
    pairs.push({ code, value: lines[i + 1] });
  }
  return pairs;
}

/* Tessela un arco a segmentos en coordenadas locales */
function arcSegs(cx, cy, r, a0deg, a1deg, layer, out) {
  let a0 = a0deg * Math.PI / 180, a1 = a1deg * Math.PI / 180;
  if (a1 < a0) a1 += Math.PI * 2;
  const span = a1 - a0;
  const steps = Math.max(2, Math.ceil(span / (Math.PI / 24)));
  let px = cx + r * Math.cos(a0), py = cy + r * Math.sin(a0);
  for (let k = 1; k <= steps; k++) {
    const a = a0 + span * (k / steps);
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    out.push({ kind: 'seg', layer, x1: px, y1: py, x2: x, y2: y });
    px = x; py = y;
  }
}

/* Lee un conjunto de entidades (de ENTITIES o del cuerpo de un BLOCK)
   hasta encontrar `stop` (ENDSEC/ENDBLK). Devuelve {prims, end}. */
function readEntities(pairs, start, stop) {
  const prims = [];
  let i = start;
  const n = pairs.length;
  let polyOpen = null;
  while (i < n) {
    const p = pairs[i];
    if (p.code !== 0) { i++; continue; }
    const ent = p.value.trim();
    if (ent === stop || ent === 'ENDSEC' || ent === 'EOF' || ent === 'ENDBLK') { return { prims, end: i }; }

    // reunir campos hasta el próximo code 0
    i++;
    const f = {};
    const xs = [], ys = [];
    let vx = null, vy = null;
    while (i < n && pairs[i].code !== 0) {
      const c = pairs[i].code, v = pairs[i].value;
      if (ent === 'LWPOLYLINE') {
        if (c === 10) { if (vx !== null) { xs.push(vx); ys.push(vy); } vx = parseFloat(v); }
        else if (c === 20) { vy = parseFloat(v); }
        else f[c] = v;
      } else f[c] = v;
      i++;
    }
    if (ent === 'LWPOLYLINE' && vx !== null) { xs.push(vx); ys.push(vy); }
    const layer = (f[8] || '0').trim();

    switch (ent) {
      case 'LINE': {
        const a = [parseFloat(f[10]), parseFloat(f[20]), parseFloat(f[11]), parseFloat(f[21])];
        if (a.every(Number.isFinite)) prims.push({ kind: 'seg', layer, x1: a[0], y1: a[1], x2: a[2], y2: a[3] });
        break;
      }
      case 'LWPOLYLINE': {
        const closed = (parseInt(f[70] || '0', 10) & 1) === 1;
        for (let k = 0; k < xs.length - 1; k++)
          prims.push({ kind: 'seg', layer, x1: xs[k], y1: ys[k], x2: xs[k + 1], y2: ys[k + 1] });
        if (closed && xs.length > 2)
          prims.push({ kind: 'seg', layer, x1: xs[xs.length - 1], y1: ys[ys.length - 1], x2: xs[0], y2: ys[0] });
        break;
      }
      case 'POLYLINE': {
        polyOpen = { layer, verts: [], closed: (parseInt(f[70] || '0', 10) & 1) === 1 };
        break;
      }
      case 'VERTEX': {
        if (polyOpen) {
          const x = parseFloat(f[10]), y = parseFloat(f[20]);
          if (Number.isFinite(x) && Number.isFinite(y)) polyOpen.verts.push([x, y]);
        }
        break;
      }
      case 'SEQEND': {
        if (polyOpen) {
          const vv = polyOpen.verts, lay = polyOpen.layer;
          for (let k = 0; k < vv.length - 1; k++)
            prims.push({ kind: 'seg', layer: lay, x1: vv[k][0], y1: vv[k][1], x2: vv[k + 1][0], y2: vv[k + 1][1] });
          if (polyOpen.closed && vv.length > 2)
            prims.push({ kind: 'seg', layer: lay, x1: vv[vv.length - 1][0], y1: vv[vv.length - 1][1], x2: vv[0][0], y2: vv[0][1] });
          polyOpen = null;
        }
        break;
      }
      case 'ARC': {
        const cx = parseFloat(f[10]), cy = parseFloat(f[20]), r = parseFloat(f[40]);
        const a0 = parseFloat(f[50]), a1 = parseFloat(f[51]);
        if ([cx, cy, r, a0, a1].every(Number.isFinite)) arcSegs(cx, cy, r, a0, a1, layer, prims);
        break;
      }
      case 'CIRCLE': {
        const cx = parseFloat(f[10]), cy = parseFloat(f[20]), r = parseFloat(f[40]);
        if ([cx, cy, r].every(Number.isFinite)) { arcSegs(cx, cy, r, 0, 360, layer, prims); prims.push({ kind: 'point', layer, x: cx, y: cy }); }
        break;
      }
      case 'POINT': {
        const x = parseFloat(f[10]), y = parseFloat(f[20]);
        if (Number.isFinite(x) && Number.isFinite(y)) prims.push({ kind: 'point', layer, x, y });
        break;
      }
      case 'INSERT': {
        const x = parseFloat(f[10]), y = parseFloat(f[20]);
        if (Number.isFinite(x) && Number.isFinite(y)) prims.push({
          kind: 'insert', block: (f[2] || '').trim(), layer,
          x, y, rot: parseFloat(f[50] || '0') || 0,
          sx: parseFloat(f[41] || '1') || 1, sy: parseFloat(f[42] || '1') || 1,
        });
        break;
      }
    }
  }
  return { prims, end: i };
}

/* ---- BLOCKS: nombre -> {base:[bx,by], prims} ---- */
function parseBlocks(pairs) {
  const blocks = {};
  const n = pairs.length;
  let i = 0;
  // localizar sección BLOCKS
  for (; i < n; i++) if (pairs[i].code === 2 && pairs[i].value.trim() === 'BLOCKS') { i++; break; }
  while (i < n) {
    const p = pairs[i];
    if (p.code === 0 && p.value.trim() === 'ENDSEC') break;
    if (p.code === 0 && p.value.trim() === 'BLOCK') {
      i++;
      const f = {};
      while (i < n && pairs[i].code !== 0) { f[pairs[i].code] = pairs[i].value; i++; }
      const name = (f[2] || '').trim();
      const base = [parseFloat(f[10]) || 0, parseFloat(f[20]) || 0];
      const { prims, end } = readEntities(pairs, i, 'ENDBLK');
      blocks[name] = { base, prims };
      i = end;
      continue;
    }
    i++;
  }
  return blocks;
}

/* ---- matrices afines 2x3: [a,b,c,d,e,f]  (X = a·x + c·y + e, Y = b·x + d·y + f) ---- */
const IDENT = [1, 0, 0, 1, 0, 0];
function apply(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
function mul(m1, m2) { // m1 ∘ m2  (aplica m2, luego m1)
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}
/* transform de un INSERT: lleva las coords locales del bloque (rel. a su base) al mundo */
function insertMatrix(ins, base) {
  const th = ins.rot * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th);
  const a = ins.sx * cs, b = ins.sx * sn, c = -ins.sy * sn, d = ins.sy * cs;
  const bx = base ? base[0] : 0, by = base ? base[1] : 0;
  const e = ins.x - (a * bx + c * by);
  const g = ins.y - (b * bx + d * by);
  return [a, b, c, d, e, g];
}

/* Aplana prims al mundo con la matriz `m`, expandiendo INSERTs recursivamente. */
function flatten(prims, m, ctxLayer, out, blocks, depth) {
  for (const p of prims) {
    const layer = (p.layer && p.layer !== '0') ? p.layer : (ctxLayer || p.layer || '0');
    if (p.kind === 'seg') {
      const a = apply(m, p.x1, p.y1), b = apply(m, p.x2, p.y2);
      out.segments.push({ layer, x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
      bump(out, layer);
    } else if (p.kind === 'point') {
      const a = apply(m, p.x, p.y);
      out.points.push({ layer, x: a[0], y: a[1] });
      bump(out, layer);
    } else if (p.kind === 'insert') {
      const a = apply(m, p.x, p.y);
      const rotDeg = Math.atan2(m[1], m[0]) * 180 / Math.PI + p.rot;
      out.inserts.push({ block: p.block, layer, x: a[0], y: a[1], rot: rotDeg });
      bump(out, layer);
      const def = blocks[p.block];
      if (def && depth < 8) {
        const m2 = mul(m, insertMatrix(p, def.base));
        flatten(def.prims, m2, layer, out, blocks, depth + 1);
      }
    }
  }
}
function bump(out, layer) { out.layers[layer] = (out.layers[layer] || 0) + 1; }

export function parseDxf(text) {
  const pairs = tokenize(text);
  const blocks = parseBlocks(pairs);

  // localizar ENTITIES
  let start = 0;
  for (let i = 0; i < pairs.length; i++)
    if (pairs[i].code === 2 && pairs[i].value.trim() === 'ENTITIES') { start = i + 1; break; }
  const { prims } = readEntities(pairs, start, 'ENDSEC');

  const out = { segments: [], inserts: [], points: [], layers: {} };
  flatten(prims, IDENT, null, out, blocks, 0);

  // límites
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  const grow = (x, y) => { minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); };
  for (const s of out.segments) { grow(s.x1, s.y1); grow(s.x2, s.y2); }
  for (const p of out.points) grow(p.x, p.y);
  for (const p of out.inserts) grow(p.x, p.y);
  if (!Number.isFinite(minx)) { minx = 0; miny = 0; maxx = 100; maxy = 100; }

  return {
    segments: out.segments, inserts: out.inserts, points: out.points, layers: out.layers,
    bounds: { minx, miny, maxx, maxy },
    layerList: Object.keys(out.layers).sort((a, b) => out.layers[b] - out.layers[a]),
  };
}

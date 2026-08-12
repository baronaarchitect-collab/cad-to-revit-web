/* ============================================================
   CAD → Modelo · catalog.js
   Catálogos de: sistemas MEP, tipos de tubería (diámetros),
   y tipos de dispositivo (símbolo en planta + altura de montaje
   predeterminada + palabras clave para detectarlos en el DXF).
   Basado en las paletas de la repo 74 (ARQ Life City).
   ============================================================ */

/* ---------- Sistemas ---------- */
export const SYSTEMS = {
  hidraulico:   { name: 'Hidráulico (presión)', color: '#4dd0e1', pipes: ['pf12', 'pf34', 'pf1'] },
  sanitario:    { name: 'Sanitario / desagüe',  color: '#9c6bff', pipes: ['san2', 'san3', 'san4'] },
  gas:          { name: 'Gas',                   color: '#ffb300', pipes: ['gas12', 'gas34', 'gas1'] },
  contra_incendio:{ name: 'Contra incendio',    color: '#ff5252', pipes: ['ci1', 'ci2', 'ci25'] },
  electrico:    { name: 'Eléctrico (conduit)',  color: '#f4b942', pipes: ['emt12', 'emt34', 'emt1'] },
  hvac:         { name: 'HVAC (ducto redondo)', color: '#6bd96b', pipes: ['duc4', 'duc6', 'duc8'] },
};

/* ---------- Tubería: diámetro exterior en mm ---------- */
export const PIPES = {
  pf12:  { label: 'PF Ø ½"',   mm: 21.3, sys: 'hidraulico' },
  pf34:  { label: 'PF Ø ¾"',   mm: 26.7, sys: 'hidraulico' },
  pf1:   { label: 'PF Ø 1"',   mm: 33.4, sys: 'hidraulico' },
  san2:  { label: 'San Ø 2"',  mm: 60.3, sys: 'sanitario' },
  san3:  { label: 'San Ø 3"',  mm: 88.9, sys: 'sanitario' },
  san4:  { label: 'San Ø 4"',  mm: 114.3, sys: 'sanitario' },
  gas12: { label: 'Gas Ø ½"',  mm: 21.3, sys: 'gas' },
  gas34: { label: 'Gas Ø ¾"',  mm: 26.7, sys: 'gas' },
  gas1:  { label: 'Gas Ø 1"',  mm: 33.4, sys: 'gas' },
  ci1:   { label: 'CI Ø 1"',   mm: 33.4, sys: 'contra_incendio' },
  ci2:   { label: 'CI Ø 2"',   mm: 60.3, sys: 'contra_incendio' },
  ci25:  { label: 'CI Ø 2½"',  mm: 73.0, sys: 'contra_incendio' },
  emt12: { label: 'EMT Ø ½"',  mm: 17.9, sys: 'electrico' },
  emt34: { label: 'EMT Ø ¾"',  mm: 23.4, sys: 'electrico' },
  emt1:  { label: 'EMT Ø 1"',  mm: 29.5, sys: 'electrico' },
  duc4:  { label: 'Ducto Ø 4"', mm: 101.6, sys: 'hvac' },
  duc6:  { label: 'Ducto Ø 6"', mm: 152.4, sys: 'hvac' },
  duc8:  { label: 'Ducto Ø 8"', mm: 203.2, sys: 'hvac' },
};

/* ---------- Símbolos de dispositivo (SVG, currentColor, centrado en 0,0) ---------- */
const S = 11;
const txt = (t, dy = 4, size = 10) =>
  `<text x="0" y="${dy}" text-anchor="middle" font-size="${size}" font-family="JetBrains Mono, monospace" fill="currentColor" font-weight="600">${t}</text>`;

const SYMBOLS = {
  tablero:     () => `<rect x="-13" y="-9" width="26" height="18" rx="2" fill="rgba(244,185,66,.18)" stroke="currentColor" stroke-width="1.6"/>${txt('T', 4)}`,
  toma_normal: () => `<circle r="${S}" fill="none" stroke="currentColor" stroke-width="1.6"/><line x1="-${S}" y1="0" x2="${S}" y2="0" stroke="currentColor" stroke-width="1.6"/><line x1="-4" y1="-5" x2="-4" y2="0" stroke="currentColor" stroke-width="1.4"/><line x1="4" y1="-5" x2="4" y2="0" stroke="currentColor" stroke-width="1.4"/>`,
  toma_gfci:   () => `<circle r="${S}" fill="none" stroke="currentColor" stroke-width="1.6"/><line x1="-${S}" y1="0" x2="${S}" y2="0" stroke="currentColor" stroke-width="1.6"/>${txt('GFI', -3, 7)}`,
  toma_220:    () => `<circle r="${S}" fill="none" stroke="currentColor" stroke-width="1.6"/><line x1="-${S}" y1="0" x2="${S}" y2="0" stroke="currentColor" stroke-width="1.6"/>${txt('220', -3, 7)}`,
  luminaria:   () => `<circle r="${S}" fill="none" stroke="currentColor" stroke-width="1.6"/><line x1="-7" y1="-7" x2="7" y2="7" stroke="currentColor" stroke-width="1.4"/><line x1="7" y1="-7" x2="-7" y2="7" stroke="currentColor" stroke-width="1.4"/>`,
  interruptor: () => `${txt('S', 5, 13)}<line x1="4" y1="-8" x2="10" y2="-13" stroke="currentColor" stroke-width="1.4"/>`,
  lavamanos:   () => `<ellipse rx="12" ry="9" fill="none" stroke="currentColor" stroke-width="1.6"/><circle r="1.6" cy="-3" fill="currentColor"/>`,
  ducha:       () => `<rect x="-11" y="-11" width="22" height="22" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle r="4" fill="none" stroke="currentColor" stroke-width="1.3"/>`,
  sanitario:   () => `<ellipse rx="8" ry="11" cy="1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="-9" y="-13" width="18" height="6" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
  lavaplatos:  () => `<rect x="-13" y="-9" width="26" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="-5" r="4" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="5" r="4" fill="none" stroke="currentColor" stroke-width="1.3"/>`,
  sifon:       () => `<circle r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><line x1="-6" y1="-6" x2="6" y2="6" stroke="currentColor" stroke-width="1.3"/><line x1="6" y1="-6" x2="-6" y2="6" stroke="currentColor" stroke-width="1.3"/>`,
  estufa:      () => `<rect x="-12" y="-12" width="24" height="24" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="-5" cy="-5" r="2.4" fill="currentColor"/><circle cx="5" cy="-5" r="2.4" fill="currentColor"/><circle cx="-5" cy="5" r="2.4" fill="currentColor"/><circle cx="5" cy="5" r="2.4" fill="currentColor"/>`,
  calentador:  () => `<circle r="12" fill="none" stroke="currentColor" stroke-width="1.6"/>${txt('CAL', 3, 7)}`,
  rociador:    () => `<circle r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><circle r="2" fill="currentColor"/><line x1="-8" y1="0" x2="8" y2="0" stroke="currentColor" stroke-width="1.2"/><line x1="0" y1="-8" x2="0" y2="8" stroke="currentColor" stroke-width="1.2"/>`,
  medidor:     () => `<circle r="${S}" fill="none" stroke="currentColor" stroke-width="1.6"/>${txt('M', 4, 11)}`,
  bajante:     () => `<circle r="9" fill="rgba(77,208,225,.18)" stroke="currentColor" stroke-width="1.6"/>${txt('BR', 3, 7)}`,
  difusor:     () => `<rect x="-11" y="-11" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5"/><line x1="-11" y1="-11" x2="11" y2="11" stroke="currentColor" stroke-width="1.1"/><line x1="11" y1="-11" x2="-11" y2="11" stroke="currentColor" stroke-width="1.1"/>`,
};

/* ---------- Tipos de dispositivo ----------
   hz = altura de montaje predeterminada (m) del punto de conexión.
   keys = subcadenas para auto-detectar el dispositivo por nombre de bloque/capa del DXF.  */
export const DEVICES = {
  tablero:     { name: 'Tablero',        disc: 'electrico', hz: 1.60, sys: 'electrico', keys: ['tablero', 'panel', 'board', 'tab'] },
  toma_normal: { name: 'Toma normal',    disc: 'electrico', hz: 0.40, sys: 'electrico', keys: ['toma', 'tomacorriente', 'outlet', 'receptacle', 'socket'] },
  toma_gfci:   { name: 'Toma GFCI',      disc: 'electrico', hz: 1.10, sys: 'electrico', keys: ['gfci', 'gfi'] },
  toma_220:    { name: 'Toma 220V',      disc: 'electrico', hz: 0.40, sys: 'electrico', keys: ['220', '220v'] },
  luminaria:   { name: 'Luminaria',      disc: 'electrico', hz: 2.40, sys: 'electrico', keys: ['lampara', 'lum', 'light', 'luminaria', 'led'] },
  interruptor: { name: 'Interruptor',    disc: 'electrico', hz: 1.10, sys: 'electrico', keys: ['interruptor', 'switch', 'apagador'] },
  medidor:     { name: 'Medidor',        disc: 'comun',     hz: 1.50, sys: 'electrico', keys: ['medidor', 'meter', 'contador'] },
  lavamanos:   { name: 'Lavamanos',      disc: 'hidraulico', hz: 0.55, sys: 'hidraulico', keys: ['lavamanos', 'lavabo', 'sink', 'basin'] },
  ducha:       { name: 'Ducha',          disc: 'hidraulico', hz: 2.10, sys: 'hidraulico', keys: ['ducha', 'shower', 'regadera'] },
  sanitario:   { name: 'Sanitario',      disc: 'sanitario', hz: 0.20, sys: 'sanitario', keys: ['sanitario', 'inodoro', 'wc', 'toilet'] },
  lavaplatos:  { name: 'Lavaplatos',     disc: 'hidraulico', hz: 0.90, sys: 'hidraulico', keys: ['lavaplatos', 'cocina', 'kitchen'] },
  sifon:       { name: 'Sifón / desagüe', disc: 'sanitario', hz: 0.05, sys: 'sanitario', keys: ['sifon', 'desague', 'drain', 'floor drain', 'fd'] },
  estufa:      { name: 'Estufa',         disc: 'gas',       hz: 0.90, sys: 'gas', keys: ['estufa', 'stove', 'cocina gas'] },
  calentador:  { name: 'Calentador',     disc: 'gas',       hz: 1.20, sys: 'gas', keys: ['calentador', 'heater', 'boiler', 'calef'] },
  rociador:    { name: 'Rociador',       disc: 'contra_incendio', hz: 2.70, sys: 'contra_incendio', keys: ['rociador', 'sprinkler', 'spk'] },
  bajante:     { name: 'Bajante / riser', disc: 'comun',    hz: 0.00, sys: 'sanitario', keys: ['bajante', 'riser', 'br', 'columna'] },
  difusor:     { name: 'Difusor HVAC',   disc: 'hvac',      hz: 2.70, sys: 'hvac', keys: ['difusor', 'diffuser', 'rejilla', 'grille'] },
};

/* Agrupación de la paleta por disciplina para la barra lateral */
export const PALETTE_GROUPS = [
  { title: 'Eléctrico',  items: ['tablero', 'toma_normal', 'toma_gfci', 'toma_220', 'luminaria', 'interruptor', 'medidor'] },
  { title: 'Hidráulico', items: ['lavamanos', 'ducha', 'lavaplatos'] },
  { title: 'Sanitario',  items: ['sanitario', 'sifon', 'bajante'] },
  { title: 'Gas',        items: ['estufa', 'calentador'] },
  { title: 'Incendio',   items: ['rociador'] },
  { title: 'HVAC',       items: ['difusor'] },
];

export function symbolMarkup(type) {
  const fn = SYMBOLS[type];
  return fn ? fn() : `<circle r="9" fill="none" stroke="currentColor" stroke-width="1.4"/>`;
}
export function deviceName(type) { return (DEVICES[type] && DEVICES[type].name) || type; }
export function pipeLabel(id) { return (PIPES[id] && PIPES[id].label) || id; }
export function pipeMm(id) { return (PIPES[id] && PIPES[id].mm) || 25; }
export function systemColor(sys) { return (SYSTEMS[sys] && SYSTEMS[sys].color) || '#4dd0e1'; }

/* Factores de conversión de unidades del DXF a metros */
export const UNIT_FACTOR = { mm: 0.001, cm: 0.01, m: 1.0, in: 0.0254, ft: 0.3048 };

/* Intenta emparejar un nombre de bloque/capa del DXF con un tipo de dispositivo */
export function guessDevice(rawName) {
  if (!rawName) return null;
  const n = String(rawName).toLowerCase().replace(/[_\-\s]+/g, ' ').trim();
  let best = null, bestLen = 0;
  for (const [type, def] of Object.entries(DEVICES)) {
    for (const k of def.keys) {
      if (n.includes(k) && k.length > bestLen) { best = type; bestLen = k.length; }
    }
  }
  return best;
}

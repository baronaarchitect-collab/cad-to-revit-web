/* ============================================================
   CAD → Modelo · ui.js — modal + toast (misma estética repo 74)
   ============================================================ */
export function toast(msg, ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

export function modal(title, bodyHtml, { wide = false, footHtml = '' } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" style="${wide ? 'max-width:min(1040px,96vw)' : ''}">
    <header><h3>${title}</h3><button class="btn ghost sm" data-close>✕</button></header>
    <div class="body">${bodyHtml}</div>
    ${footHtml ? `<div class="foot">${footHtml}</div>` : ''}
  </div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  bg.addEventListener('click', e => { if (e.target === bg) close(); });
  bg.querySelector('[data-close]').addEventListener('click', close);
  bg.close = close;
  return bg;
}

export function confirmDialog(title, msg, onYes) {
  const bg = modal(title, `<div style="font-size:13px;line-height:1.6">${msg}</div>`, {
    footHtml: `<button class="btn ghost" data-no>Cancelar</button><button class="btn primary" data-yes>Aceptar</button>`,
  });
  bg.querySelector('[data-no]').addEventListener('click', () => bg.close());
  bg.querySelector('[data-yes]').addEventListener('click', () => { bg.close(); onYes(); });
}

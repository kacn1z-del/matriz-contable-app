// ════════════════════════════════════════════════════════════════
// FORMULARIOS DE VBA (UserForm) EN PANTALLA
// El motor (src/12-formularios.js) lleva el estado de cada formulario y sus
// controles; acá se dibuja una ventana por formulario y lo que hace la
// persona (clics, teclas, foco) vuelve al motor con f.uiCorrer(...), que
// dispara los eventos del código (Click, Change, BeforeUpdate, KeyPress…).
// Medidas: el motor trabaja en puntos (pt); en pantalla 1 pt = 4/3 px.
// ════════════════════════════════════════════════════════════════
var VBA_UF_CSS = [
  '#vbaUFVelo{position:fixed;inset:0;background:rgba(0,0,0,.04);display:none}',
  '.vbaUF{position:fixed;background:#f0f0f0;border:1px solid #6f7f8f;box-shadow:0 12px 34px rgba(0,0,0,.30);border-radius:7px 7px 3px 3px;color:#000;user-select:none;-webkit-user-select:none;outline:none}',
  '.vbaUF.ufDestello{animation:ufDestello .12s 3 alternate}',
  '@keyframes ufDestello{to{box-shadow:0 0 0 3px #0078d7,0 12px 34px rgba(0,0,0,.3)}}',
  '.vbaUFT{height:30px;display:flex;align-items:center;padding:0 0 0 10px;background:#fff;border-bottom:1px solid #d9dee4;border-radius:7px 7px 0 0;cursor:move;font:13px "Segoe UI",Tahoma,sans-serif;touch-action:none}',
  '.vbaUFT b{flex:1;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}',
  '.vbaUFX{width:46px;height:29px;border:0;background:none;font-size:14px;cursor:default;border-radius:0 7px 0 0;color:#222}',
  '.vbaUFX:hover{background:#e81123;color:#fff}',
  '.vbaUFC{position:relative;overflow:hidden;background-repeat:no-repeat;background-position:center}',
  '.vbaUF .ufc{position:absolute;box-sizing:border-box;margin:0;line-height:1.15}',
  '.vbaUF .ufc *{box-sizing:border-box}',
  '.vbaUF .ufLbl{overflow:hidden;padding:0 1px}',
  '.vbaUF input.ufc,.vbaUF textarea.ufc{border:1px solid #7a7a7a;padding:1px 3px;outline:none;resize:none;user-select:text;-webkit-user-select:text;border-radius:0}',
  '.vbaUF textarea.ufc{overflow:auto;white-space:pre-wrap}',
  '.vbaUF input.ufc:focus,.vbaUF textarea.ufc:focus{border-color:#0078d7}',
  '.vbaUF .ufBtn{border:1px solid #adadad;background:#e1e1e1;border-radius:0;padding:1px 4px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;cursor:default;outline:none;white-space:pre-wrap;text-align:center}',
  '.vbaUF .ufBtn:hover:not(:disabled){background:#e5f1fb;border-color:#0078d7}',
  '.vbaUF .ufBtn:active:not(:disabled),.vbaUF .ufBtn.ufApretado{background:#cce4f7;border-color:#005499;box-shadow:inset 1px 1px 2px rgba(0,0,0,.25)}',
  '.vbaUF .ufBtn.ufDef{border:2px solid #0078d7}',
  '.vbaUF .ufBtn:focus-visible,.vbaUF .ufMarca:focus-visible .ufTx,.vbaUF .ufLista:focus-visible,.vbaUF .ufTabs:focus-visible .ufTab.ufSel{outline:1px dotted #000;outline-offset:-3px}',
  '.vbaUF .ufBtn img{max-width:100%;max-height:70%;pointer-events:none}',
  '.vbaUF .ufMarca{display:flex;align-items:center;gap:5px;outline:none;cursor:default;padding:0 2px}',
  '.vbaUF .ufCaja{flex:none;width:13px;height:13px;border:1px solid #333;background:#fff;display:flex;align-items:center;justify-content:center;font-size:11px;line-height:1;font-weight:700}',
  '.vbaUF .ufRadio .ufCaja{border-radius:50%}',
  '.vbaUF .ufRadio .ufCaja.ufSi::after{content:"";width:7px;height:7px;border-radius:50%;background:#333}',
  '.vbaUF .ufCheck .ufCaja.ufSi::after{content:"✓"}',
  '.vbaUF .ufCaja.ufNulo{background:#c8c8c8}',
  '.vbaUF .ufMarca:hover .ufCaja{border-color:#0078d7}',
  '.vbaUF .ufTx{flex:1;min-width:0;overflow:hidden;white-space:pre-wrap}',
  '.vbaUF .ufLista{border:1px solid #7a7a7a;background:#fff;overflow:auto;outline:none;cursor:default}',
  '.vbaUF .ufLista:focus{border-color:#0078d7}',
  '.vbaUF .ufFila{display:flex;white-space:nowrap}',
  '.vbaUF .ufFila>span{overflow:hidden;text-overflow:ellipsis;padding:0 3px;flex:none}',
  '.vbaUF .ufFila>span:last-child{flex:1 0 auto}',
  '.vbaUF .ufFila.ufSel{background:#0078d7;color:#fff}',
  '.vbaUF .ufLista:not(:focus) .ufFila.ufSel{background:#cce4f7;color:#000}',
  '.vbaUF .ufFila.ufCab{background:#f0f0f0;border-bottom:1px solid #c8c8c8;position:sticky;top:0;font-weight:600}',
  '.vbaUF .ufCombo{display:flex;border:1px solid #7a7a7a;background:#fff}',
  '.vbaUF .ufCombo:focus-within{border-color:#0078d7}',
  '.vbaUF .ufCombo input{flex:1;min-width:0;border:0;outline:none;padding:1px 3px;background:transparent;font:inherit;color:inherit;user-select:text;-webkit-user-select:text}',
  '.vbaUF .ufCombo.ufSolo input{cursor:default;user-select:none}',
  '.vbaUF .ufCombo button{flex:none;width:17px;border:0;border-left:1px solid #d0d0d0;background:#f0f0f0;font-size:8px;cursor:default;padding:0}',
  '.vbaUF .ufCombo button:hover{background:#e5f1fb}',
  '.vbaUF .ufDesp{position:absolute;z-index:5;background:#fff;border:1px solid #7a7a7a;overflow:auto;box-shadow:0 4px 12px rgba(0,0,0,.2);cursor:default}',
  '.vbaUF .ufDesp .ufFila.ufSel{background:#0078d7;color:#fff}',
  '.vbaUF .ufMarco{border:0}',
  '.vbaUF .ufMarco>.ufBorde{position:absolute;left:0;right:0;bottom:0;border:1px solid #c8c8c8;box-shadow:inset 1px 1px 0 #fff;pointer-events:none}',
  '.vbaUF .ufMarco>.ufLeyenda{position:absolute;left:6px;top:0;padding:0 2px;white-space:nowrap;max-width:calc(100% - 12px);overflow:hidden;text-overflow:ellipsis}',
  '.vbaUF .ufArea{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden}',
  '.vbaUF .ufTabs{position:absolute;left:0;top:0;right:0;display:flex;align-items:flex-end;gap:0;outline:none;overflow:hidden}',
  '.vbaUF .ufTab{border:1px solid #c8c8c8;border-bottom:0;background:#e9e9e9;padding:2px 8px;margin-right:-1px;white-space:nowrap;cursor:default;position:relative;top:1px}',
  '.vbaUF .ufTab.ufSel{background:inherit;padding-bottom:4px;z-index:1;top:1px}',
  '.vbaUF .ufTab.ufDes{color:#a0a0a0}',
  '.vbaUF .ufPanel{position:absolute;left:0;right:0;bottom:0;border:1px solid #c8c8c8;overflow:hidden}',
  '.vbaUF .ufGiro{display:flex;outline:none}',
  '.vbaUF .ufGiro button,.vbaUF .ufBarra button{flex:1;border:1px solid #adadad;background:#e1e1e1;font-size:8px;padding:0;cursor:default;min-width:0;min-height:0;line-height:1}',
  '.vbaUF .ufGiro button:hover,.vbaUF .ufBarra button:hover{background:#e5f1fb}',
  '.vbaUF .ufBarra{display:flex;background:#f0f0f0;outline:none;border:1px solid #e0e0e0}',
  '.vbaUF .ufBarra button{flex:none}',
  '.vbaUF .ufRiel{flex:1;position:relative;background:#e8e8e8}',
  '.vbaUF .ufPulgar{position:absolute;background:#c1c1c1;border-radius:2px}',
  '.vbaUF .ufPulgar:hover{background:#a8a8a8}',
  '.vbaUF .ufImg{background-repeat:no-repeat;background-position:center;overflow:hidden}',
  '.vbaUF .ufDesc{border:1px dashed #999;background:repeating-linear-gradient(45deg,#f6f6f6,#f6f6f6 6px,#ececec 6px,#ececec 12px);color:#666;display:flex;align-items:center;justify-content:center;font-size:11px;overflow:hidden;text-align:center}',
  '.vbaUF .ufOff{color:#a0a0a0 !important}',
  '#vbaChip.ufPausa{display:none !important}'
].join('\n');

var vbaUF = { recs: {}, orden: [], z0: 100010, cuentaPg: 0 };
function vbaUFEstilos() {
  if (document.getElementById('vbaUFEstilo')) return;
  var st = document.createElement('style'); st.id = 'vbaUFEstilo'; st.textContent = VBA_UF_CSS; document.head.appendChild(st);
  var velo = document.createElement('div'); velo.id = 'vbaUFVelo'; document.body.appendChild(velo);
  velo.addEventListener('mousedown', function (e) { e.preventDefault(); var r = vbaUFModalArriba(); if (r) { r.el.classList.remove('ufDestello'); void r.el.offsetWidth; r.el.classList.add('ufDestello'); vbaUFEnfocarActual(r); } });
  // Con un formulario modal abierto, el teclado no llega a la hoja
  document.addEventListener('keydown', function (e) {
    var r = vbaUFModalArriba(); if (!r) return;
    var dlg = document.getElementById('vbaDlgOv');
    if (r.el.contains(e.target) || (dlg && dlg.contains(e.target))) return;
    if (dlg && dlg.classList.contains('show')) return;
    e.preventDefault(); e.stopPropagation(); vbaUFEnfocarActual(r);
  }, true);
}
function vbaUFAbierto() { return vbaUF.orden.some(function (u) { var r = vbaUF.recs[u]; return r && r.f.visible; }); }
function vbaUFModalArriba() {
  for (var i = vbaUF.orden.length - 1; i >= 0; i--) { var r = vbaUF.recs[vbaUF.orden[i]]; if (r && r.f.visible && r.f.modal) return r; }
  return null;
}
// Orden de las ventanas (la última, arriba) y el velo que bloquea lo de atrás de un formulario modal
function vbaUFApilar() {
  var velo = document.getElementById('vbaUFVelo'), modal = vbaUFModalArriba(), z = vbaUF.z0;
  vbaUF.orden.forEach(function (u) { var r = vbaUF.recs[u]; if (!r) return; if (r === modal) { velo.style.zIndex = z; z++; } r.el.style.zIndex = z; z += 2; });
  velo.style.display = modal ? 'block' : 'none';
  var chip = document.getElementById('vbaChip'); if (chip) chip.classList.toggle('ufPausa', !!modal);
}
function vbaUFAlFrente(r) { var i = vbaUF.orden.indexOf(r.f.uid); if (i !== -1) vbaUF.orden.splice(i, 1); vbaUF.orden.push(r.f.uid); vbaUFApilar(); }

// ── Lo que el motor le pide a la pantalla ──
function vbaAgregarHostFormularios(host) {
  host.formularioMostrar = function (f) { vbaUFMostrar(f); };
  host.formularioOcultar = function (f) { var r = vbaUF.recs[f.uid]; if (!r) return; vbaUFCerrarDesp(r); r.el.style.display = 'none'; vbaUFApilar(); };
  host.formularioDescargar = function (f) {
    var r = vbaUF.recs[f.uid]; if (!r) return;
    vbaUFCerrarDesp(r); if (r.el.parentNode) r.el.parentNode.removeChild(r.el);
    delete vbaUF.recs[f.uid]; vbaUF.orden = vbaUF.orden.filter(function (u) { return u !== f.uid; }); vbaUFApilar();
  };
  host.formularioRefrescar = function (f) { var r = vbaUF.recs[f.uid]; if (r) vbaUFProgramar(r); };
  host.formularioFoco = function (f, c) { var r = vbaUF.recs[f.uid]; if (!r || !f.visible) return; vbaUFPintar(r); var el = vbaUFFocoDe(r, c); if (el) setTimeout(function () { el.focus(); }, 0); };
  host.formularioDesplegar = function (f, c) { var r = vbaUF.recs[f.uid]; if (!r || !f.visible) return; setTimeout(function () { vbaUFPintar(r); vbaUFAbrirDesp(r, c); }, 0); };
  host.errorEvento = function (ev) {
    var p = vbaEstado.proyecto;
    vbaMostrarError(ev);
    // Como en Excel: un error sin manejar en un evento termina todo (se cierran los formularios)
    if (p && !vbaEsCancelacion(ev)) { if (vbaRun.corriendo && p.cancelar) p.cancelar(); p.cerrarFormularios(); }
  };
}

function vbaUFEscala(f) { return 4 / 3 * ((f.zoom || 100) / 100); }
function vbaUFMostrar(f) {
  vbaUI(); vbaUFEstilos();
  if (vbaRun.corriendo && typeof vbaPintar === 'function') { try { vbaPintar(false); } catch (e) {} }
  var r = vbaUF.recs[f.uid];
  if (!r) r = vbaUFCrearVentana(f);
  r.el.style.display = '';
  vbaUFPintar(r);
  if (!r.ubicado) {
    r.ubicado = true;
    var w = r.el.offsetWidth, h = r.el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, x, y;
    if (f.inicio === 0 && f.left !== null && f.top !== null) { x = f.left * 4 / 3; y = f.top * 4 / 3; }
    else if (f.inicio === 3) { var n = Object.keys(vbaUF.recs).length - 1; x = 40 + 24 * n; y = 40 + 24 * n; }
    else { x = (vw - w) / 2; y = (vh - h) / 2.4; }
    vbaUFMover(r, x, y);
  }
  vbaUFAlFrente(r);
  // El primer control en el orden de tabulación recibe el foco (sin disparar Enter, como en Excel)
  var prim = f.activo && f.activo.form === f && vbaUFFocoDe(r, f.activo) ? f.activo : vbaUFOrdenTab(r)[0];
  if (prim) { r.enfocado = prim; f.activo = prim; prim.valorAlEntrar = prim.valor(); }
  setTimeout(function () { vbaUFEnfocarActual(r); }, 0);
}
function vbaUFMover(r, x, y) {
  var w = r.el.offsetWidth, vw = window.innerWidth, vh = window.innerHeight;
  x = Math.max(Math.min(x, vw - 60), 60 - w); y = Math.max(0, Math.min(y, vh - 34));
  r.el.style.left = Math.round(x) + 'px'; r.el.style.top = Math.round(y) + 'px';
  r.f.left = Math.round(x * 0.75 * 100) / 100; r.f.top = Math.round(y * 0.75 * 100) / 100;
}
function vbaUFEnfocarActual(r) {
  if (!r.f.visible) return;
  var el = r.enfocado ? vbaUFFocoDe(r, r.enfocado) : null;
  r.silencio = true;
  try { (el || r.el).focus({ preventScroll: true }); } catch (e) {}
  r.silencio = false;
}

function vbaUFCrearVentana(f) {
  var el = document.createElement('div'); el.className = 'vbaUF'; el.tabIndex = -1; el.setAttribute('role', 'dialog');
  el.innerHTML = '<div class="vbaUFT"><b></b><button type="button" class="vbaUFX" title="Cerrar" tabindex="-1">✕</button></div><div class="vbaUFC"></div>';
  document.body.appendChild(el);
  var r = { f: f, el: el, titulo: el.querySelector('.vbaUFT'), cuerpo: el.querySelector('.vbaUFC'), els: {}, areasPg: {}, enfocado: null, espera: null, silencio: false, pendiente: false };
  vbaUF.recs[f.uid] = r; vbaUF.orden.push(f.uid);
  // Arrastrar por la barra de título
  r.titulo.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.vbaUFX') || e.button !== 0) return;
    e.preventDefault(); vbaUFAlFrente(r);
    var x0 = e.clientX - r.el.offsetLeft, y0 = e.clientY - r.el.offsetTop;
    function mov(ev) { vbaUFMover(r, ev.clientX - x0, ev.clientY - y0); }
    function fin() { document.removeEventListener('pointermove', mov); document.removeEventListener('pointerup', fin); }
    document.addEventListener('pointermove', mov); document.addEventListener('pointerup', fin);
  });
  el.querySelector('.vbaUFX').addEventListener('click', function () { vbaUFEvento(r, 'uiCerrar', []); });
  el.addEventListener('mousedown', function (e) {
    if (!vbaUFModalArriba() || vbaUFModalArriba() === r) vbaUFAlFrente(r);
    var t = e.target;
    if (r.desp && !r.desp.contains(t) && !(t.closest('.ufCombo'))) vbaUFCerrarDesp(r);
    // Tocar algo que no recibe el foco (etiquetas, el fondo) no saca el foco del control actual
    if (!t.closest('input,textarea,[tabindex]:not(.vbaUF),button')) e.preventDefault();
    if (t === r.cuerpo && e.detail === 1) vbaUFEvento(r, 'uiClic', [null]);
  });
  el.addEventListener('dblclick', function (e) {
    var c = vbaUFControlDe(r, e.target);
    if (e.target === r.cuerpo) vbaUFEvento(r, 'uiDobleClic', [null]);
    else if (c && c.tipo !== 'ListBox' && c.tipo !== 'CommandButton' && c.enabled) vbaUFEvento(r, 'uiDobleClic', [c]);
  });
  el.addEventListener('focusin', function (e) { vbaUFAlFoco(r, e.target); });
  el.addEventListener('keydown', function (e) { vbaUFTeclaAbajo(r, e); });
  el.addEventListener('keyup', function (e) { var c = vbaUFControlDe(r, e.target) || null; if (r.f.tieneEvento(c || r.f, 'KeyUp')) vbaUFEvento(r, 'uiTecla', [c, 'KeyUp', e.keyCode, vbaUFShift(e)]); });
  el.addEventListener('keypress', function (e) { vbaUFTeclaPulsada(r, e); });
  el.addEventListener('compositionstart', function () { r.componiendo = true; });
  el.addEventListener('compositionend', function (e) { r.componiendo = false; var c = vbaUFControlDe(r, e.target); if (c) vbaUFEscribio(r, c, e.target); });
  // Ratón: MouseDown/MouseUp/MouseMove solo si el código los usa
  ['mousedown', 'mouseup', 'mousemove'].forEach(function (tipo) {
    el.addEventListener(tipo, function (e) {
      if (e.target.closest('.vbaUFT')) return;
      var c = vbaUFControlDe(r, e.target), obj = c || (e.target === r.cuerpo ? r.f : null); if (!obj) return;
      var ev = { mousedown: 'MouseDown', mouseup: 'MouseUp', mousemove: 'MouseMove' }[tipo];
      if (!r.f.tieneEvento(obj, ev)) return;
      if (tipo === 'mousemove') { var ahora = Date.now(); if (r.ultMov && ahora - r.ultMov < 60) return; r.ultMov = ahora; }
      var base = (c ? r.els[c.uid] : r.cuerpo).getBoundingClientRect(), esc = vbaUFEscala(r.f);
      var boton = tipo === 'mousemove' ? ((e.buttons & 1 ? 1 : 0) | (e.buttons & 2 ? 2 : 0) | (e.buttons & 4 ? 4 : 0)) : ({ 0: 1, 1: 4, 2: 2 }[e.button] || 1);
      vbaUFEvento(r, 'uiRaton', [c || null, ev, boton, vbaUFShift(e), (e.clientX - base.left) / esc, (e.clientY - base.top) / esc]);
    });
  });
  el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  return r;
}
function vbaUFShift(e) { return (e.shiftKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.altKey ? 4 : 0); }
function vbaUFControlDe(r, t) {
  var n = t && t.closest ? t.closest('[data-uf]') : null;
  if (!n || !r.el.contains(n)) return null;
  return r.porUid ? r.porUid[n.getAttribute('data-uf')] || null : null;
}

// ── Correr algo en el motor desde la ventana ──
// Si hay un cambio de foco en curso (con su BeforeUpdate/Exit), lo que sigue espera a que termine.
function vbaUFEvento(r, metodo, args) {
  var correr = function () {
    vbaUFLeerSeleccion(r);
    var p = r.f.uiCorrer.apply(r.f, [metodo].concat(args));
    var s = p.sincrono;
    p.then(function () { if (vbaRun.corriendo) { try { vbaPintar(false); } catch (e) {} } }, function () {});
    var q = p.catch(function () { return undefined; });
    q.sincrono = s; return q;
  };
  if (r.espera) { var e = r.espera; return e.then(correr); }
  return correr();
}
// Si el evento terminó sin esperar, usa el resultado ya; si no, cuando llegue
function vbaUFLuego(p, fn) {
  if (p.sincrono && p.sincrono.listo) { fn(p.sincrono.error ? undefined : p.sincrono.valor, true); return; }
  p.then(function (v) { fn(v, false); });
}
// La posición del cursor en el cuadro de texto que tiene el foco (para SelStart/SelLength/SelText)
function vbaUFLeerSeleccion(r) {
  var c = r.enfocado; if (!c || (c.tipo !== 'TextBox' && c.tipo !== 'ComboBox')) return;
  var el = vbaUFFocoDe(r, c); if (!el || document.activeElement !== el || el.selectionStart == null) return;
  c.selStart = el.selectionStart; c.selLength = el.selectionEnd - el.selectionStart;
}

// ── Foco: Enter / BeforeUpdate / AfterUpdate / Exit ──
function vbaUFAlFoco(r, t) {
  if (r.silencio) return;
  var c = vbaUFControlDe(r, t);
  if (!c || c === r.enfocado) return;
  var prev = r.enfocado, vivo = prev && r.porUid && r.porUid[prev.uid] === prev;
  r.enfocado = c;
  var p = vivo ? vbaUFEvento(r, 'uiSalir', [prev]) : null;
  var siguiente = function (cancelado) {
    if (cancelado) { r.enfocado = prev; vbaUFEnfocarActual(r); return null; }
    return vbaUFEvento(r, 'uiEntrar', [c]);
  };
  var trans;
  if (!p) trans = siguiente(false);
  else if (p.sincrono && p.sincrono.listo) trans = siguiente(!p.sincrono.error && p.sincrono.valor === true);
  else trans = p.then(function (v) { return siguiente(v === true); });
  if (trans && !(trans.sincrono && trans.sincrono.listo)) {
    var marca = r.espera = Promise.resolve(trans).then(function () { if (r.espera === marca) r.espera = null; });
  }
}

// ── Teclado ──
function vbaUFTeclaAbajo(r, e) {
  if (e.target.closest('.vbaUFT')) return;
  var c = vbaUFControlDe(r, e.target), k = e.key;
  // Lista desplegable abierta: flechas, Enter y Esc son para ella
  if (r.desp && r.despDe === c && vbaUFTeclaDesp(r, c, e)) return;
  if (e.isComposing || r.componiendo) return;
  var seguir = function () { vbaUFTeclaNormal(r, c, e, k); };
  if (r.f.tieneEvento(c || r.f, 'KeyDown')) {
    var p = vbaUFEvento(r, 'uiTecla', [c, 'KeyDown', e.keyCode, vbaUFShift(e)]);
    if (p.sincrono && p.sincrono.listo) { if (!p.sincrono.error && p.sincrono.valor === 0) { e.preventDefault(); return; } }
    else if (/^(Tab|Enter|Escape)$/.test(k)) { e.preventDefault(); p.then(function (v) { if (v !== 0) vbaUFTeclaNormal(r, c, { preventDefault: function () {}, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, target: e.target, sintetico: true }, k); }); return; }
  }
  seguir();
}
function vbaUFTeclaNormal(r, c, e, k) {
  if (k === 'Tab') {
    if (c && c.tipo === 'TextBox' && c.multiLinea && c.extra && c.extra.tabkeybehavior && MotorVBA.valores.aNumero(c.extra.tabkeybehavior)) return;
    e.preventDefault(); vbaUFSaltar(r, c, e.shiftKey ? -1 : 1); return;
  }
  if (k === 'Escape') {
    e.preventDefault(); if (e.stopPropagation) e.stopPropagation();
    var bc = r.f.uiBotonDe('cancel'); if (bc) vbaUFClicBoton(r, bc);
    return;
  }
  if (k === 'Enter') {
    if (c && (c.tipo === 'CommandButton' || c.tipo === 'ToggleButton') && !e.sintetico) return; // el botón con foco se aprieta solo
    if (c && c.tipo === 'TextBox' && c.multiLinea) {
      var ekb = c.extra && c.extra.enterkeybehavior && MotorVBA.valores.aNumero(c.extra.enterkeybehavior);
      if (ekb || e.ctrlKey) { if (e.ctrlKey && !ekb) { e.preventDefault(); vbaUFInsertar(r, c, e.target, '\n'); } return; }
    }
    e.preventDefault();
    var bd = r.f.uiBotonDe('default');
    if (bd) vbaUFClicBoton(r, bd); else vbaUFSaltar(r, c, 1);
    return;
  }
  if (!c || !c.enabled) return;
  var t = c.tipo;
  if (k === ' ' && (t === 'CheckBox' || t === 'OptionButton')) { e.preventDefault(); vbaUFEvento(r, 'uiClic', [c]); return; }
  if (t === 'ListBox' && !c.locked) {
    var n = c.items.length, i = c.indice, pag = Math.max(1, Math.floor((r.els[c.uid].clientHeight || 60) / vbaUFAltoFila(r, c)) - 1), j = null;
    if (k === 'ArrowDown') j = Math.min(n - 1, i + 1); else if (k === 'ArrowUp') j = Math.max(0, i - 1);
    else if (k === 'Home') j = 0; else if (k === 'End') j = n - 1; else if (k === 'PageDown') j = Math.min(n - 1, i + pag); else if (k === 'PageUp') j = Math.max(0, i - pag);
    else if (k === ' ' && c.multiSelect && i >= 0) { e.preventDefault(); vbaUFEvento(r, 'uiMarcar', [c, i, !c.seleccion[i]]); return; }
    if (j !== null && n) { e.preventDefault(); if (j < 0) j = 0; if (c.multiSelect) { c.indice = j; if (c.multiSelect === 2 && !e.ctrlKey) vbaUFSoloUno(r, c, j); else vbaUFProgramar(r); } else if (j !== i) vbaUFEvento(r, 'uiIndice', [c, j]); }
    return;
  }
  if (t === 'ComboBox' && (k === 'F4' || (e.altKey && (k === 'ArrowDown' || k === 'ArrowUp')))) { e.preventDefault(); vbaUFAbrirDesp(r, c); return; }
  if (t === 'ComboBox' && !c.locked && (k === 'ArrowDown' || k === 'ArrowUp')) { e.preventDefault(); var jj = Math.max(0, Math.min(c.items.length - 1, c.indice + (k === 'ArrowDown' ? 1 : -1))); if (c.items.length && jj !== c.indice) vbaUFEvento(r, 'uiIndice', [c, jj]); return; }
  if (t === 'ComboBox' && c.estilo === 2 && k.length === 1 && !e.ctrlKey && !e.altKey) {
    e.preventDefault(); var low = k.toLowerCase(), n2 = c.items.length;
    for (var d = 1; d <= n2; d++) { var q = (c.indice + d) % n2; if (String(c.textoItem(q)).toLowerCase().indexOf(low) === 0) { vbaUFEvento(r, 'uiIndice', [c, q]); break; } }
    return;
  }
  if ((t === 'SpinButton' || t === 'ScrollBar') && /^Arrow/.test(k)) { e.preventDefault(); var arriba = k === 'ArrowUp' || k === 'ArrowRight'; if (t === 'SpinButton') vbaUFEvento(r, 'uiGiro', [c, arriba]); else vbaUFEvento(r, 'uiDesplazar', [c, vbaUFLimitar(c, c.numero + (arriba ? 1 : -1) * c.pequeno)]); return; }
  if ((t === 'ScrollBar') && (k === 'PageDown' || k === 'PageUp')) { e.preventDefault(); vbaUFEvento(r, 'uiDesplazar', [c, vbaUFLimitar(c, c.numero + (k === 'PageDown' ? 1 : -1) * c.grande)]); return; }
  if ((t === 'MultiPage' || t === 'TabStrip') && (k === 'ArrowRight' || k === 'ArrowLeft') && e.target.classList.contains('ufTabs')) {
    e.preventDefault(); var cant = t === 'MultiPage' ? c.paginas.length : c.pestanas.length, ni = c.indice + (k === 'ArrowRight' ? 1 : -1);
    if (ni >= 0 && ni < cant) vbaUFEvento(r, 'uiValor', [c, ni]);
    return;
  }
  if (t === 'OptionButton' && /^Arrow/.test(k)) {
    e.preventDefault(); var g = [c].concat(c.grupo()).filter(function (x) { return x.visible && x.enabled; });
    g.sort(function (a, b) { return a.tabIndex - b.tabIndex; });
    var ix = g.indexOf(c), sig = g[(ix + (k === 'ArrowDown' || k === 'ArrowRight' ? 1 : g.length - 1)) % g.length];
    if (sig && sig !== c) { var elS = vbaUFFocoDe(r, sig); if (elS) elS.focus(); vbaUFEvento(r, 'uiClic', [sig]); }
  }
}
function vbaUFLimitar(c, n) { var lo = Math.min(c.min, c.max), hi = Math.max(c.min, c.max); return Math.max(lo, Math.min(hi, n)); }
// KeyPress: el código puede anular la tecla (KeyAscii = 0) o cambiarla (por ejemplo a mayúscula)
function vbaUFTeclaPulsada(r, e) {
  var c = vbaUFControlDe(r, e.target);
  if (!e.charCode || e.ctrlKey || e.altKey || e.metaKey) return;
  if (!r.f.tieneEvento(c || r.f, 'KeyPress')) return;
  var esTexto = c && (c.tipo === 'TextBox' || c.tipo === 'ComboBox') && !c.locked && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') && !e.target.readOnly;
  var codigo = e.charCode, objetivo = e.target;
  var p = vbaUFEvento(r, 'uiTecla', [c, 'KeyPress', codigo, 0]);
  if (p.sincrono && p.sincrono.listo) {
    var v = p.sincrono.error ? codigo : p.sincrono.valor;
    if (v === 0) { e.preventDefault(); return; }
    if (v !== codigo && esTexto) { e.preventDefault(); vbaUFInsertar(r, c, objetivo, String.fromCharCode(v)); }
    return;
  }
  e.preventDefault();
  if (esTexto) p.then(function (v) { if (v && v !== 0) vbaUFInsertar(r, c, objetivo, String.fromCharCode(v)); });
}
function vbaUFInsertar(r, c, el, txt) {
  if (!el || el.selectionStart == null) return;
  if (c.maxLength && el.value.length - (el.selectionEnd - el.selectionStart) + txt.length > c.maxLength) return;
  el.setRangeText(txt, el.selectionStart, el.selectionEnd, 'end');
  vbaUFEscribio(r, c, el);
}
function vbaUFEscribio(r, c, el) {
  if (r.componiendo) return;
  if (c.locked || !c.enabled) { vbaUFProgramar(r); return; }
  var v = el.value;
  if (c.maxLength && v.length > c.maxLength) { v = v.slice(0, c.maxLength); el.value = v; }
  if (c.tipo === 'TextBox' && !c.multiLinea) v = v.replace(/[\r\n]+/g, '');
  vbaUFEvento(r, 'uiValor', [c, v]);
}

// ── Orden de tabulación ──
function vbaUFEnfocable(c) {
  return /^(TextBox|ComboBox|ListBox|CommandButton|ToggleButton|CheckBox|OptionButton|SpinButton|ScrollBar|MultiPage|TabStrip)$/.test(c.tipo);
}
function vbaUFOrdenTab(r) {
  var out = [];
  var orden = function (l) { return l.map(function (c, i) { return { c: c, i: i }; }).sort(function (a, b) { var ta = a.c.tabIndex < 0 ? 1e6 + a.i : a.c.tabIndex, tb = b.c.tabIndex < 0 ? 1e6 + b.i : b.c.tabIndex; return ta - tb || a.i - b.i; }).map(function (x) { return x.c; }); };
  var rec = function (l) {
    orden(l).forEach(function (c) {
      if (!c.visible || !c.enabled) return;
      if (vbaUFEnfocable(c) && c.tabStop) {
        // De un grupo de botones de opción, solo entra el marcado (o el primero)
        if (c.tipo === 'OptionButton' && c.estado !== true && c.grupo().some(function (x) { return x.estado === true && x.visible && x.enabled; })) {} else out.push(c);
      }
      if (c.hijos && c.tipo === 'Frame') rec(c.hijos);
      if (c.paginas && c.paginas[c.indice]) rec(c.paginas[c.indice].hijos);
    });
  };
  rec(r.f.hijos);
  return out.filter(function (c) { return !!vbaUFFocoDe(r, c); });
}
function vbaUFSaltar(r, c, dir) {
  var l = vbaUFOrdenTab(r); if (!l.length) return;
  var i = l.indexOf(c), sig = l[i === -1 ? 0 : (i + dir + l.length) % l.length];
  var el = vbaUFFocoDe(r, sig); if (!el) return;
  el.focus();
  if ((sig.tipo === 'TextBox' || sig.tipo === 'ComboBox') && el.select && !sig.multiLinea) { try { el.select(); } catch (e) {} }
}
// El elemento que recibe el foco para un control
function vbaUFFocoDe(r, c) {
  var el = c && r.els[c.uid]; if (!el || !el.isConnected) return null;
  if (c.tipo === 'ComboBox') return el._in;
  if (c.tipo === 'MultiPage' || c.tipo === 'TabStrip') return el._tabs;
  if (el.offsetParent === null && el.style.position !== 'fixed') return null;
  return el;
}
// Un clic en un botón: primero se termina el cambio de foco (si BeforeUpdate lo cancela, no hay clic)
function vbaUFClicBoton(r, c) {
  var hacer = function () { vbaUFEvento(r, 'uiClic', [c]); };
  if (r.espera) r.espera.then(function () { if (r.enfocado === c || !vbaUFFocoDe(r, c) || document.activeElement === vbaUFFocoDe(r, c)) hacer(); });
  else hacer();
}

// ── Dibujo ──
function vbaUFProgramar(r) {
  if (r.pendiente) return;
  r.pendiente = true;
  Promise.resolve().then(function () { r.pendiente = false; if (vbaUF.recs[r.f.uid] === r && r.f.visible) vbaUFPintar(r); });
}
function vbaUFFuente(fu, esc) {
  fu = fu || { nombre: 'Tahoma', tam: 8.25 };
  return 'font-family:"' + String(fu.nombre || 'Tahoma').replace(/"/g, '') + '",Tahoma,"Segoe UI",sans-serif;font-size:' + ((fu.tam || 8.25) * esc).toFixed(2) + 'px;font-weight:' + (fu.negrita ? 700 : 400) +
    ';font-style:' + (fu.cursiva ? 'italic' : 'normal') + ';text-decoration:' + ([fu.subrayado ? 'underline' : '', fu.tachado ? 'line-through' : ''].join(' ').trim() || 'none') + ';';
}
function vbaUFPintar(r) {
  var f = r.f, esc = vbaUFEscala(f);
  r.esc = esc;
  r.titulo.querySelector('b').textContent = f.caption;
  r.cuerpo.style.width = Math.round(f.anchoIn * esc) + 'px'; r.cuerpo.style.height = Math.round(f.altoIn * esc) + 'px';
  r.cuerpo.style.background = f.fondo; r.cuerpo.style.color = f.tinta;
  r.cuerpo.style.backgroundImage = f.imagen ? 'url("' + f.imagen + '")' : '';
  r.cuerpo.style.cssText += ';' + vbaUFFuente(f.fuente, esc);
  r.el.classList.toggle('ufOff', !f.enabled);
  var vivos = {}; r.porUid = {};
  f.todos().forEach(function (c) { r.porUid[c.uid] = c; });
  vbaUFPintarLista(r, r.cuerpo, f.hijos, vivos, true);
  Object.keys(r.els).forEach(function (u) { if (!vivos[u]) { var x = r.els[u]; if (x.parentNode) x.parentNode.removeChild(x); delete r.els[u]; } });
  if (r.desp && r.despDe && (!vivos[r.despDe.uid] || !r.despDe.visible)) vbaUFCerrarDesp(r);
  else if (r.desp) vbaUFPintarDesp(r);
  if (r.enfocado && !vivos[r.enfocado.uid]) r.enfocado = null;
}
function vbaUFPintarLista(r, cont, lista, vivos, habil) {
  var esc = r.esc, prev = null;
  (lista || []).forEach(function (c) {
    vivos[c.uid] = 1;
    var el = r.els[c.uid];
    var clave = c.tipo + (c.tipo === 'TextBox' ? (c.multiLinea ? 'm' : 's') : '');
    if (el && el._clave !== clave) { if (el.parentNode) el.parentNode.removeChild(el); el = null; }
    if (!el) { el = vbaUFCrearControl(r, c); el._clave = clave; el.setAttribute('data-uf', c.uid); r.els[c.uid] = el; }
    var ref = prev ? prev.nextSibling : cont.firstChild;
    if (ref !== el) cont.insertBefore(el, ref);
    prev = el;
    el.style.left = (c.x * esc).toFixed(1) + 'px'; el.style.top = (c.y * esc).toFixed(1) + 'px';
    el.style.width = Math.max(0, c.w * esc).toFixed(1) + 'px'; el.style.height = Math.max(0, c.h * esc).toFixed(1) + 'px';
    el.style.display = c.visible ? '' : 'none';
    el.title = c.tip || '';
    var activo = habil && c.enabled && r.f.enabled;
    vbaUFActualizar(r, c, el, activo);
    if (c.hijos && c.tipo === 'Frame') vbaUFPintarLista(r, el._area, c.hijos, vivos, activo);
    if (c.paginas) {
      c.paginas.forEach(function (p, i) {
        var pk = p._ufId || (p._ufId = 'pg' + (++vbaUF.cuentaPg));
        var area = r.areasPg[pk];
        if (!area) { area = document.createElement('div'); area.className = 'ufArea'; r.areasPg[pk] = area; }
        if (area.parentNode !== el._panel) el._panel.appendChild(area);
        area.style.display = i === c.indice ? '' : 'none';
        area.style.background = p.fondo || '';
        vbaUFPintarLista(r, area, p.hijos, vivos, activo && p.enabled);
      });
      Array.prototype.slice.call(el._panel.children).forEach(function (a) { if (!c.paginas.some(function (p) { return r.areasPg[p._ufId] === a; })) el._panel.removeChild(a); });
    }
  });
}
function vbaUFCrearControl(r, c) {
  var t = c.tipo, el;
  var eventoEn = function (nodo, tipo, fn) { nodo.addEventListener(tipo, function (e) { var cc = r.porUid[el.getAttribute('data-uf')]; if (cc) fn(e, cc); }); };
  if (t === 'TextBox') {
    el = document.createElement(c.multiLinea ? 'textarea' : 'input'); el.className = 'ufc';
    if (!c.multiLinea) el.type = 'text';
    el.spellcheck = false; el.autocomplete = 'off';
    eventoEn(el, 'input', function (e, cc) { if (!e.isComposing) vbaUFEscribio(r, cc, el); });
  } else if (t === 'CommandButton' || t === 'ToggleButton') {
    el = document.createElement('button'); el.type = 'button'; el.className = 'ufc ufBtn';
    eventoEn(el, 'click', function (e, cc) { vbaUFClicBoton(r, cc); });
  } else if (t === 'CheckBox' || t === 'OptionButton') {
    el = document.createElement('div'); el.className = 'ufc ufMarca ' + (t === 'CheckBox' ? 'ufCheck' : 'ufRadio');
    el.innerHTML = '<span class="ufCaja"></span><span class="ufTx"></span>';
    el._caja = el.firstChild; el._tx = el.lastChild;
    eventoEn(el, 'click', function (e, cc) { vbaUFClicBoton(r, cc); });
  } else if (t === 'ListBox') {
    el = document.createElement('div'); el.className = 'ufc ufLista';
    eventoEn(el, 'mousedown', function (e, cc) {
      var fila = e.target.closest('.ufFila'); if (!fila || fila.classList.contains('ufCab')) return;
      e.preventDefault(); el.focus();
      if (!cc.enabled || cc.locked) return;
      var i = +fila.getAttribute('data-i');
      var hacer = function () {
        if (cc.multiSelect === 1 || (cc.multiSelect === 2 && (e.ctrlKey || e.metaKey))) { cc.indice = i; vbaUFEvento(r, 'uiMarcar', [cc, i, !cc.seleccion[i]]); }
        else if (cc.multiSelect === 2 && e.shiftKey && cc.indice >= 0) { var a = Math.min(cc.indice, i), b = Math.max(cc.indice, i); for (var k = 0; k < cc.items.length; k++) { var si = k >= a && k <= b; if (!!cc.seleccion[k] !== si) vbaUFEvento(r, 'uiMarcar', [cc, k, si]); } }
        else if (cc.multiSelect === 2) { cc.indice = i; vbaUFSoloUno(r, cc, i); }
        else if (i !== cc.indice) vbaUFEvento(r, 'uiIndice', [cc, i]);
      };
      if (r.espera) r.espera.then(function () { if (r.enfocado === cc) hacer(); }); else hacer();
    });
    eventoEn(el, 'dblclick', function (e, cc) { if (e.target.closest('.ufFila') && cc.enabled) vbaUFEvento(r, 'uiDobleClic', [cc]); });
  } else if (t === 'ComboBox') {
    el = document.createElement('div'); el.className = 'ufc ufCombo';
    el.innerHTML = '<input type="text" spellcheck="false" autocomplete="off"><button type="button" tabindex="-1">▼</button>';
    el._in = el.firstChild; el._btn = el.lastChild;
    el._in.setAttribute('data-uf-in', '1');
    eventoEn(el._in, 'input', function (e, cc) { if (!e.isComposing) vbaUFEscribio(r, cc, el._in); });
    eventoEn(el._btn, 'mousedown', function (e, cc) { e.preventDefault(); if (!cc.enabled) return; el._in.focus(); if (r.desp && r.despDe === cc) vbaUFCerrarDesp(r); else vbaUFAbrirDesp(r, cc); });
    eventoEn(el._in, 'mousedown', function (e, cc) { if (cc.estilo === 2 && cc.enabled) { if (r.desp && r.despDe === cc) vbaUFCerrarDesp(r); else setTimeout(function () { vbaUFAbrirDesp(r, cc); }, 0); } });
    eventoEn(el._in, 'blur', function () { setTimeout(function () { if (r.desp && document.activeElement !== el._in) vbaUFCerrarDesp(r); }, 0); });
  } else if (t === 'Frame') {
    el = document.createElement('div'); el.className = 'ufc ufMarco';
    el.innerHTML = '<div class="ufBorde"></div><div class="ufLeyenda"></div><div class="ufArea"></div>';
    el._borde = el.children[0]; el._ley = el.children[1]; el._area = el.children[2];
  } else if (t === 'MultiPage' || t === 'TabStrip') {
    el = document.createElement('div'); el.className = 'ufc';
    el.innerHTML = '<div class="ufTabs" tabindex="0"></div><div class="ufPanel"></div>';
    el._tabs = el.children[0]; el._panel = el.children[1];
    eventoEn(el._tabs, 'mousedown', function (e, cc) {
      var tab = e.target.closest('.ufTab'); el._tabs.focus(); e.preventDefault();
      if (!tab || !cc.enabled) return;
      var i = +tab.getAttribute('data-i');
      if (cc.tipo === 'MultiPage' && cc.paginas[i] && !cc.paginas[i].enabled) return;
      if (i !== cc.indice) vbaUFEvento(r, 'uiValor', [cc, i]);
    });
  } else if (t === 'SpinButton') {
    el = document.createElement('div'); el.className = 'ufc ufGiro'; el.tabIndex = 0;
    el.innerHTML = '<button type="button" tabindex="-1"></button><button type="button" tabindex="-1"></button>';
    [0, 1].forEach(function (k) { vbaUFRepetir(el.children[k], function () { var cc = r.porUid[el.getAttribute('data-uf')]; if (cc && cc.enabled) { el.focus(); vbaUFEvento(r, 'uiGiro', [cc, k === 0]); } }); });
  } else if (t === 'ScrollBar') {
    el = document.createElement('div'); el.className = 'ufc ufBarra'; el.tabIndex = 0;
    el.innerHTML = '<button type="button" tabindex="-1"></button><div class="ufRiel"><div class="ufPulgar"></div></div><button type="button" tabindex="-1"></button>';
    el._riel = el.children[1]; el._pulgar = el._riel.firstChild;
    var mover = function (delta) { var cc = r.porUid[el.getAttribute('data-uf')]; if (cc && cc.enabled) { el.focus(); vbaUFEvento(r, 'uiDesplazar', [cc, vbaUFLimitar(cc, cc.numero + delta(cc))]); } };
    vbaUFRepetir(el.children[0], function () { mover(function (cc) { return -cc.pequeno * (cc.min <= cc.max ? 1 : -1); }); });
    vbaUFRepetir(el.children[2], function () { mover(function (cc) { return cc.pequeno * (cc.min <= cc.max ? 1 : -1); }); });
    el._riel.addEventListener('mousedown', function (e) {
      var cc = r.porUid[el.getAttribute('data-uf')]; if (!cc || !cc.enabled) return;
      e.preventDefault(); el.focus();
      var vert = el._vertical, rr = el._riel.getBoundingClientRect(), pr = el._pulgar.getBoundingClientRect();
      if (e.target === el._pulgar) {
        var ini = vert ? e.clientY : e.clientX, pos0 = vert ? pr.top - rr.top : pr.left - rr.left, largo = (vert ? rr.height - pr.height : rr.width - pr.width) || 1;
        var mov = function (ev) {
          var p = Math.max(0, Math.min(largo, pos0 + (vert ? ev.clientY : ev.clientX) - ini)), n = Math.round(cc.min + (cc.max - cc.min) * p / largo);
          if (n !== cc.numero) vbaUFEvento(r, 'uiDesplazar', [cc, n]);
        };
        var fin = function () { document.removeEventListener('mousemove', mov); document.removeEventListener('mouseup', fin); };
        document.addEventListener('mousemove', mov); document.addEventListener('mouseup', fin);
      } else {
        var antes = vert ? e.clientY < pr.top : e.clientX < pr.left;
        mover(function (x) { return (antes ? -1 : 1) * x.grande * (x.min <= x.max ? 1 : -1); });
      }
    });
  } else if (t === 'Label') {
    el = document.createElement('div'); el.className = 'ufc ufLbl';
    eventoEn(el, 'click', function (e, cc) { if (cc.enabled) vbaUFEvento(r, 'uiClic', [cc]); });
  } else if (t === 'Image') {
    el = document.createElement('div'); el.className = 'ufc ufImg';
    eventoEn(el, 'click', function (e, cc) { if (cc.enabled) vbaUFEvento(r, 'uiClic', [cc]); });
  } else {
    el = document.createElement('div'); el.className = 'ufc ufDesc';
  }
  return el;
}
// Mantener apretado repite (botones de giro y flechas de la barra)
function vbaUFRepetir(b, fn) {
  b.addEventListener('mousedown', function (e) {
    if (e.button !== 0) return; e.preventDefault(); fn();
    var t1 = null, t0 = setTimeout(function () { t1 = setInterval(fn, 70); }, 400);
    var fin = function () { clearTimeout(t0); clearInterval(t1); document.removeEventListener('mouseup', fin); b.removeEventListener('mouseleave', fin); };
    document.addEventListener('mouseup', fin); b.addEventListener('mouseleave', fin);
  });
}
function vbaUFTexto(el, txt) { if (el.textContent !== txt) el.textContent = txt; }
function vbaUFBorde(c, esc) {
  if (c.borde === 1) return '1px solid ' + (c.colorBorde || '#000');
  if (c.efecto === 2) return '1px solid #828790'; // hundido
  if (c.efecto === 1) return '1px solid #fff;box-shadow:inset -1px -1px 0 #a0a0a0'; // en relieve
  if (c.efecto === 3) return '1px solid #a0a0a0'; // grabado
  return '';
}
function vbaUFActualizar(r, c, el, activo) {
  var esc = r.esc, t = c.tipo, NULO = MotorVBA.valores.NULO;
  var fuente = vbaUFFuente(c.fuente, esc);
  if (el._fuente !== fuente) { el.style.cssText = el.style.cssText.replace(/font-[^;]*;|text-decoration[^;]*;/g, '') + ';' + fuente; el._fuente = fuente; }
  el.style.color = activo ? c.tinta : '#a0a0a0';
  var alin = { 1: 'left', 2: 'center', 3: 'right' }[c.alinear] || 'left';
  if (t === 'TextBox') {
    el.disabled = !activo; el.readOnly = !!c.locked;
    el.style.background = c.opaco === false ? 'transparent' : c.fondo; el.style.textAlign = alin;
    var bd = vbaUFBorde(c, esc); el.style.border = c.efecto === 0 && c.borde !== 1 ? '0' : (bd ? bd.split(';')[0] : '');
    el.style.webkitTextSecurity = c.passwordChar ? 'disc' : '';
    if (c.passwordChar && !c.multiLinea && el.type !== 'password') el.type = 'password'; else if (!c.passwordChar && el.type === 'password') el.type = 'text';
    if (c.maxLength) el.maxLength = c.maxLength; else el.removeAttribute('maxlength');
    if (el.value !== c.texto) {
      var foco = document.activeElement === el, s0 = el.selectionStart, s1 = el.selectionEnd, largo0 = el.value.length;
      el.value = c.texto;
      if (foco && !c.selCambio) { var dlt = c.texto.length - largo0; try { el.setSelectionRange(Math.max(0, s0 + dlt), Math.max(0, s1 + dlt)); } catch (e) {} }
    }
    if (c.selCambio) { c.selCambio = false; try { el.setSelectionRange(c.selStart, c.selStart + c.selLength); } catch (e) {} }
    el.tabIndex = c.tabStop ? 0 : -1;
    return;
  }
  if (t === 'CommandButton' || t === 'ToggleButton') {
    el.disabled = !activo;
    el.style.background = c.fondo && c.fondo !== '#f0f0f0' ? c.fondo : '';
    el.classList.toggle('ufDef', !!c.esDefault);
    el.classList.toggle('ufApretado', t === 'ToggleButton' && c.estado === true);
    var firma = (c.imagen || '') + '\u0001' + c.caption;
    if (el._firma !== firma) { el._firma = firma; el.innerHTML = (c.imagen ? '<img src="' + c.imagen + '" alt="">' : '') + (c.caption ? '<span>' + vbaEsc(c.caption) + '</span>' : ''); }
    el.style.whiteSpace = c.wordWrap ? 'pre-wrap' : 'pre';
    el.tabIndex = c.tabStop ? 0 : -1;
    if (t === 'ToggleButton') el.setAttribute('aria-pressed', c.estado === true ? 'true' : 'false');
    return;
  }
  if (t === 'CheckBox' || t === 'OptionButton') {
    el.style.background = c.opaco === false ? 'transparent' : c.fondo;
    el._caja.className = 'ufCaja' + (c.estado === true ? ' ufSi' : c.estado === NULO ? ' ufNulo' : '');
    el._caja.style.borderColor = activo ? '' : '#a0a0a0';
    vbaUFTexto(el._tx, c.caption); el._tx.style.textAlign = alin; el._tx.style.whiteSpace = c.wordWrap ? 'pre-wrap' : 'pre';
    el.style.flexDirection = c.extra && c.extra.alignment !== undefined && MotorVBA.valores.aNumero(c.extra.alignment) === 0 ? 'row-reverse' : 'row';
    el.tabIndex = activo ? (c.tabStop ? 0 : -1) : -1;
    el.setAttribute('role', t === 'CheckBox' ? 'checkbox' : 'radio'); el.setAttribute('aria-checked', c.estado === true ? 'true' : c.estado === NULO ? 'mixed' : 'false');
    return;
  }
  if (t === 'Label') {
    el.style.background = c.opaco === false ? 'transparent' : c.fondo;
    var bdl = vbaUFBorde(c, esc); el.style.border = bdl ? bdl.split(';')[0] : '0'; el.style.boxShadow = /box-shadow:([^;]+)/.test(bdl) ? RegExp.$1 : '';
    el.style.textAlign = alin; el.style.whiteSpace = c.wordWrap ? 'pre-wrap' : 'pre';
    el.style.backgroundImage = c.imagen ? 'url("' + c.imagen + '")' : ''; el.style.backgroundRepeat = 'no-repeat'; el.style.backgroundPosition = 'center';
    vbaUFTexto(el, c.caption);
    return;
  }
  if (t === 'Image') {
    el.style.backgroundColor = c.opaco === false ? 'transparent' : c.fondo;
    el.style.backgroundImage = c.imagen ? 'url("' + c.imagen + '")' : '';
    el.style.backgroundSize = { 1: '100% 100%', 3: 'contain' }[c.picSizeMode] || 'auto';
    var bdi = vbaUFBorde(c, esc); el.style.border = bdi ? bdi.split(';')[0] : '0';
    return;
  }
  if (t === 'ListBox') { vbaUFActualizarLista(r, c, el, activo); el.tabIndex = c.tabStop ? 0 : -1; return; }
  if (t === 'ComboBox') {
    el.style.background = c.fondo; el._in.disabled = !activo; el._in.readOnly = !!c.locked || c.estilo === 2;
    el.classList.toggle('ufSolo', c.estilo === 2); el._in.style.textAlign = alin; el._btn.disabled = !activo;
    el._in.style.color = activo ? c.tinta : '#a0a0a0';
    if (el._in.value !== c.texto) {
      var focoC = document.activeElement === el._in, a0 = el._in.selectionStart, a1 = el._in.selectionEnd, l0 = el._in.value.length;
      el._in.value = c.texto;
      if (focoC && !c.selCambio && c.estilo !== 2) { var dc = c.texto.length - l0; try { el._in.setSelectionRange(Math.max(0, a0 + dc), Math.max(0, a1 + dc)); } catch (e) {} }
    }
    if (c.selCambio) { c.selCambio = false; try { el._in.setSelectionRange(c.selStart, c.selStart + c.selLength); } catch (e) {} }
    el._in.tabIndex = c.tabStop ? 0 : -1;
    return;
  }
  if (t === 'Frame') {
    el.style.background = c.fondo;
    var hl = c.caption ? (c.fuente && c.fuente.tam || 8.25) * esc * 1.25 : 0;
    el._borde.style.top = (hl / 2) + 'px'; el._ley.style.display = c.caption ? '' : 'none'; el._ley.style.background = c.fondo;
    if (c.borde === 1) { el._borde.style.border = '1px solid ' + (c.colorBorde || '#000'); el._borde.style.boxShadow = 'none'; } else { el._borde.style.border = ''; el._borde.style.boxShadow = ''; }
    vbaUFTexto(el._ley, c.caption);
    return;
  }
  if (t === 'MultiPage' || t === 'TabStrip') {
    el.style.background = t === 'MultiPage' ? (c.fondo || '') : 'transparent';
    var tabs = t === 'MultiPage' ? c.paginas.map(function (p) { return { tx: p.caption, vis: p.visible, hab: p.enabled, tip: p.tip }; }) : c.pestanas.map(function (p) { return { tx: p.caption, vis: true, hab: true }; });
    var firmaT = JSON.stringify(tabs) + '|' + c.indice;
    if (el._firma !== firmaT) {
      el._firma = firmaT;
      el._tabs.innerHTML = tabs.map(function (p, i) { return p.vis ? '<span class="ufTab' + (i === c.indice ? ' ufSel' : '') + (p.hab ? '' : ' ufDes') + '" data-i="' + i + '"' + (p.tip ? ' title="' + vbaEsc(p.tip) + '"' : '') + '>' + vbaEsc(p.tx) + '</span>' : ''; }).join('');
    }
    var alto = (c.fuente && c.fuente.tam || 8.25) * esc * 1.25 + 8;
    el._tabs.style.height = alto + 'px'; el._panel.style.top = alto + 'px';
    el._panel.style.background = t === 'MultiPage' ? (c.fondo || '') : 'transparent';
    el._tabs.tabIndex = activo && c.tabStop ? 0 : -1;
    return;
  }
  if (t === 'SpinButton' || t === 'ScrollBar') {
    var vert = c.orientacion === 0 ? true : c.orientacion === 1 ? false : c.h >= c.w;
    el.style.flexDirection = vert ? 'column' : 'row';
    var b0 = el.firstChild, b1 = el.lastChild;
    b0.textContent = vert ? '▲' : '◀'; b1.textContent = vert ? '▼' : '▶';
    if (t === 'SpinButton' && !vert) { b0.textContent = '◀'; b1.textContent = '▶'; el.insertBefore(b0, el.firstChild); }
    b0.disabled = b1.disabled = !activo;
    el.tabIndex = activo && c.tabStop ? 0 : -1;
    if (t === 'ScrollBar') {
      el._vertical = vert;
      var lado = (vert ? c.w : c.h) * esc;
      b0.style.width = vert ? '100%' : lado + 'px'; b0.style.height = vert ? lado + 'px' : '100%';
      b1.style.width = b0.style.width; b1.style.height = b0.style.height;
      var rango = Math.abs(c.max - c.min), frac = rango ? (c.numero - Math.min(c.min, c.max)) / rango : 0;
      if (c.min > c.max) frac = 1 - frac;
      var largo = Math.max(0, (vert ? c.h : c.w) * esc - 2 * lado), tp = Math.max(10, Math.min(largo, rango ? largo * Math.min(1, c.grande / (rango + c.grande)) : largo));
      var pos = (largo - tp) * frac, pu = el._pulgar.style;
      if (vert) { pu.left = '1px'; pu.right = '1px'; pu.width = ''; pu.top = pos + 'px'; pu.height = tp + 'px'; }
      else { pu.top = '1px'; pu.bottom = '1px'; pu.height = ''; pu.left = pos + 'px'; pu.width = tp + 'px'; }
      pu.display = activo ? '' : 'none';
    }
    return;
  }
  // Control que no sabemos dibujar
  vbaUFTexto(el, c.nombre);
}
// Anchos de columna: "72 pt;0;1 in;2 cm"
function vbaUFAnchosColumnas(c, esc, total) {
  var n = Math.max(1, c.columnCount > 0 ? c.columnCount : c.columnCount === -1 ? c.items.reduce(function (m, f) { return Math.max(m, f.length); }, 1) : 1);
  var partes = String(c.columnWidths || '').split(';'), anchos = [], usados = 0, libres = 0;
  for (var i = 0; i < n; i++) {
    var m = /^\s*([\d.,]+)\s*(pt|in|cm|mm)?\s*$/i.exec(partes[i] || '');
    if (m) { var v = parseFloat(m[1].replace(',', '.')), u = (m[2] || 'pt').toLowerCase(); v *= u === 'in' ? 72 : u === 'cm' ? 72 / 2.54 : u === 'mm' ? 72 / 25.4 : 1; anchos.push(v * esc); usados += v * esc; }
    else { anchos.push(null); libres++; }
  }
  var resto = libres ? Math.max(30 * esc, (total - usados) / libres) : 0;
  return anchos.map(function (a, i) { return a === null ? (i === n - 1 && libres === 1 ? null : resto) : a; });
}
function vbaUFAltoFila(r, c) { return Math.round((c.fuente && c.fuente.tam || 8.25) * r.esc * 1.3); }
function vbaUFFilasHTML(r, c, anchos, sel) {
  var h = vbaUFAltoFila(r, c);
  return c.items.map(function (f, i) {
    return '<div class="ufFila' + (sel(i) ? ' ufSel' : '') + '" data-i="' + i + '" style="height:' + h + 'px;line-height:' + h + 'px">' +
      anchos.map(function (a, j) { return a === 0 ? '' : '<span' + (a ? ' style="width:' + a.toFixed(1) + 'px"' : '') + '>' + vbaEsc(c.textoItem(i, j)) + '</span>'; }).join('') + '</div>';
  }).join('');
}
function vbaUFActualizarLista(r, c, el, activo) {
  el.style.background = c.fondo;
  var anchos = vbaUFAnchosColumnas(c, r.esc, c.w * r.esc - 18);
  var sel = c.multiSelect ? function (i) { return !!c.seleccion[i]; } : function (i) { return i === c.indice; };
  var firma = JSON.stringify(c.items) + '|' + anchos.join(',') + '|' + c.indice + '|' + (c.multiSelect ? c.seleccion.join('') : '') + '|' + c.columnHeads + '|' + r.esc;
  if (el._firma === firma) return;
  var cambioIndice = el._indice !== c.indice;
  el._firma = firma; el._indice = c.indice;
  var cab = c.columnHeads ? '<div class="ufFila ufCab" style="height:' + vbaUFAltoFila(r, c) + 'px">' + anchos.map(function (a) { return a === 0 ? '' : '<span' + (a ? ' style="width:' + a.toFixed(1) + 'px"' : '') + '></span>'; }).join('') + '</div>' : '';
  var st = el.scrollTop;
  el.innerHTML = cab + vbaUFFilasHTML(r, c, anchos, sel);
  el.scrollTop = st;
  if (cambioIndice && c.indice >= 0) { var fila = el.querySelector('.ufFila[data-i="' + c.indice + '"]'); if (fila) { var h = fila.offsetTop, hh = fila.offsetHeight; if (h < el.scrollTop + (c.columnHeads ? hh : 0)) el.scrollTop = h - (c.columnHeads ? hh : 0); else if (h + hh > el.scrollTop + el.clientHeight) el.scrollTop = h + hh - el.clientHeight; } }
}
// Multiselección extendida sin Ctrl: queda marcado solo uno
function vbaUFSoloUno(r, c, i) {
  r.f.ui(function* () {
    for (var k = 0; k < c.items.length; k++) if (k !== i && c.seleccion[k]) yield* this.uiMarcar(c, k, false);
    if (!c.seleccion[i]) yield* this.uiMarcar(c, i, true);
  }).catch(function () {});
}

// ── Lista desplegable del ComboBox ──
function vbaUFAbrirDesp(r, c) {
  if (!c || c.tipo !== 'ComboBox' || !c.enabled || c.locked) return;
  vbaUFCerrarDesp(r);
  if (r.f.tieneEvento(c, 'DropButtonClick')) vbaUFEvento(r, 'disparar', [c, 'DropButtonClick', []]);
  var d = document.createElement('div'); d.className = 'ufDesp';
  r.desp = d; r.despDe = c; r.despMarca = c.indice;
  r.cuerpo.appendChild(d);
  d.addEventListener('mousedown', function (e) {
    e.preventDefault();
    var fila = e.target.closest('.ufFila'); if (!fila) return;
    var i = +fila.getAttribute('data-i'); vbaUFCerrarDesp(r);
    vbaUFEvento(r, 'uiIndice', [c, i]);
  });
  d.addEventListener('mousemove', function (e) { var fila = e.target.closest('.ufFila'); if (fila) { var i = +fila.getAttribute('data-i'); if (i !== r.despMarca) { r.despMarca = i; vbaUFPintarDesp(r); } } });
  vbaUFPintarDesp(r);
}
function vbaUFPintarDesp(r) {
  var c = r.despDe, d = r.desp, el = r.els[c.uid]; if (!el) return;
  var esc = r.esc, cr = el.getBoundingClientRect(), br = r.cuerpo.getBoundingClientRect();
  var alto = vbaUFAltoFila(r, c), n = Math.max(1, Math.min(c.listRows || 8, c.items.length));
  var ancho = Math.max(cr.width, c.extra && c.extra.listwidth ? MotorVBA.valores.aNumero(c.extra.listwidth) * esc : 0);
  d.style.left = (cr.left - br.left) + 'px'; d.style.width = ancho + 'px'; d.style.height = (n * alto + 2) + 'px';
  var abajo = cr.bottom - br.top, espacio = br.height - abajo;
  d.style.top = (espacio < n * alto && cr.top - br.top > espacio ? cr.top - br.top - n * alto - 2 : abajo) + 'px';
  d.style.color = '#000'; d.style.cssText += ';' + vbaUFFuente(c.fuente, esc);
  var anchos = vbaUFAnchosColumnas(c, esc, ancho - 18);
  var firma = JSON.stringify(c.items) + '|' + r.despMarca;
  if (d._firma !== firma) {
    d._firma = firma;
    d.innerHTML = c.items.length ? vbaUFFilasHTML(r, c, anchos, function (i) { return i === r.despMarca; }) : '<div class="ufFila" style="color:#888;padding:0 4px">(vacía)</div>';
    var f = d.querySelector('.ufSel'); if (f) { if (f.offsetTop < d.scrollTop) d.scrollTop = f.offsetTop; else if (f.offsetTop + f.offsetHeight > d.scrollTop + d.clientHeight) d.scrollTop = f.offsetTop + f.offsetHeight - d.clientHeight; }
  }
}
function vbaUFCerrarDesp(r) { if (r.desp && r.desp.parentNode) r.desp.parentNode.removeChild(r.desp); r.desp = null; r.despDe = null; }
function vbaUFTeclaDesp(r, c, e) {
  var k = e.key, n = c.items.length;
  if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'PageDown' || k === 'PageUp') {
    e.preventDefault(); var paso = k === 'PageDown' || k === 'PageUp' ? (c.listRows || 8) : 1;
    r.despMarca = Math.max(0, Math.min(n - 1, (r.despMarca < 0 ? -1 : r.despMarca) + (k === 'ArrowDown' || k === 'PageDown' ? paso : -paso)));
    vbaUFPintarDesp(r); return true;
  }
  if (k === 'Enter' || (k === 'Tab' && r.despMarca >= 0)) {
    var i = r.despMarca; vbaUFCerrarDesp(r);
    if (k === 'Enter') e.preventDefault();
    if (i >= 0 && i !== c.indice) vbaUFEvento(r, 'uiIndice', [c, i]);
    return k === 'Enter';
  }
  if (k === 'Escape' || k === 'F4' || (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown'))) { e.preventDefault(); e.stopPropagation(); vbaUFCerrarDesp(r); return true; }
  return false;
}

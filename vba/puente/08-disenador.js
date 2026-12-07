// ════════════════════════════════════════════════════════════════
// DISEÑADOR DE FORMULARIOS (UserForm)
// Crear y cambiar formularios dentro de la app: caja de herramientas,
// mover y cambiar el tamaño con el ratón, propiedades, páginas y pestañas.
// Se dibuja con el mismo código que la ventana en ejecución (07-formularios).
// Medidas en puntos, como en Excel; la cuadrícula es de 6 pt.
// ════════════════════════════════════════════════════════════════
var VBA_DIS_CSS = [
  '#vbaDis{position:fixed;inset:0;z-index:100020;background:rgba(15,23,42,.38);display:none;align-items:center;justify-content:center;padding:10px;font:13px "Segoe UI",system-ui,sans-serif;color:#1f2d16}',
  '#vbaDis.show{display:flex}',
  '#vbaDis .disVen{background:#fff;border-radius:14px;box-shadow:0 18px 48px rgba(0,0,0,.3);width:min(1280px,100%);height:min(860px,100%);display:flex;flex-direction:column;overflow:hidden}',
  '#vbaDis .disCab{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #e3e9e0;background:#f6f8f4;flex-wrap:wrap}',
  '#vbaDis .disCab b{flex:1;min-width:120px;font-size:14px}',
  '#vbaDis .disCuerpo{flex:1;display:flex;min-height:0}',
  '#vbaDis .disHerr{width:148px;flex:none;border-right:1px solid #e3e9e0;padding:8px;overflow:auto;display:flex;flex-direction:column;gap:4px;background:#fbfcfa}',
  '#vbaDis .disHerr button{display:flex;align-items:center;gap:7px;text-align:left;border:1px solid transparent;background:none;border-radius:8px;padding:5px 7px;cursor:pointer;font:inherit;color:inherit}',
  '#vbaDis .disHerr button:hover{background:#eef4ea;border-color:#d5e2cc}',
  '#vbaDis .disHerr i{font-style:normal;width:22px;text-align:center;font-size:14px;flex:none}',
  '#vbaDis .disHerr small{color:#64748b;margin:6px 2px 0;font-size:11px}',
  '#vbaDis .disLienzo{flex:1;overflow:auto;background:#e9ece6 radial-gradient(#cfd5ca 1px,transparent 1px) 0 0/12px 12px;position:relative;padding:28px}',
  '#vbaDis .disLienzo .vbaUF{position:relative;display:inline-block;box-shadow:0 8px 24px rgba(0,0,0,.22)}',
  '#vbaDis .disLienzo .vbaUFC{background-image:radial-gradient(rgba(0,0,0,.28) .8px,transparent .9px)!important;background-size:8px 8px!important}',
  '#vbaDis .disVidrio{position:absolute;inset:0;z-index:3;cursor:default}',
  '#vbaDis .disSel{position:absolute;z-index:4;border:1px dashed #0b57d0;pointer-events:none}',
  '#vbaDis .disSel i{position:absolute;width:7px;height:7px;background:#fff;border:1px solid #0b57d0;pointer-events:auto}',
  '#vbaDis .disProps{width:292px;flex:none;border-left:1px solid #e3e9e0;overflow:auto;padding:8px 10px;background:#fbfcfa}',
  '#vbaDis .disProps h4{margin:4px 0 6px;font-size:13px}',
  '#vbaDis .disProps select.disQuien{width:100%;margin-bottom:8px;padding:5px;border-radius:8px;border:1px solid #cbd5c4}',
  '#vbaDis .disFila{display:flex;align-items:center;gap:6px;margin:3px 0}',
  '#vbaDis .disFila label{width:112px;flex:none;color:#475569;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '#vbaDis .disFila input[type=text],#vbaDis .disFila input[type=number],#vbaDis .disFila select{flex:1;min-width:0;padding:4px 6px;border:1px solid #cbd5c4;border-radius:6px;font:inherit;font-size:12px}',
  '#vbaDis .disFila input[type=color]{width:40px;height:24px;padding:0;border:1px solid #cbd5c4;border-radius:4px}',
  '#vbaDis .disGrupo{margin:10px 0 4px;font-size:11px;font-weight:800;color:#2e7d32;text-transform:uppercase;letter-spacing:.04em}',
  '#vbaDis .disAyuda{color:#64748b;font-size:12px;margin:8px 0}',
  '#vbaDis .disPie{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}'
].join('\n');

var vbaDis = null; // { mod, diseno, sel, deshacer:[], rehacer:[] }
var VBA_DIS_HERR = [
  ['Label', 'A', 'Etiqueta'], ['TextBox', 'ab|', 'Cuadro de texto'], ['ComboBox', '▾', 'Cuadro combinado'], ['ListBox', '☰', 'Cuadro de lista'],
  ['CheckBox', '☑', 'Casilla'], ['OptionButton', '◉', 'Botón de opción'], ['ToggleButton', '⇆', 'Botón de alternar'], ['CommandButton', '▭', 'Botón de comando'],
  ['Frame', '⬚', 'Marco'], ['MultiPage', '🗂', 'Páginas (MultiPage)'], ['TabStrip', '⧉', 'Pestañas (TabStrip)'], ['ScrollBar', '⇕', 'Barra de desplazamiento'],
  ['SpinButton', '⇳', 'Botón de número'], ['Image', '🖼', 'Imagen']
];
var VBA_DIS_TAM = { Label: [72, 18], TextBox: [72, 18], ComboBox: [72, 18], ListBox: [72, 72], CheckBox: [108, 18], OptionButton: [108, 18], ToggleButton: [72, 24], CommandButton: [72, 24],
  Frame: [144, 96], MultiPage: [192, 120], TabStrip: [192, 96], ScrollBar: [12.75, 96], SpinButton: [12.75, 25.5], Image: [72, 72] };
var VBA_DIS_EVENTO = { CommandButton: 'Click', Label: 'Click', CheckBox: 'Click', OptionButton: 'Click', ToggleButton: 'Click', Image: 'Click', Frame: 'Click', ListBox: 'Click',
  TextBox: 'Change', ComboBox: 'Change', SpinButton: 'Change', ScrollBar: 'Change', MultiPage: 'Change', TabStrip: 'Change' };

function vbaDisUI() {
  if (document.getElementById('vbaDis')) return;
  vbaUI(); vbaUFEstilos();
  var st = document.createElement('style'); st.textContent = VBA_DIS_CSS; document.head.appendChild(st);
  var d = document.createElement('div'); d.id = 'vbaDis';
  d.innerHTML = '<div class="disVen" role="dialog" aria-label="Diseñador de formularios"><div class="disCab"><span>🪟</span><b id="disTitulo"></b>' +
    '<button type="button" class="vbaBtn" id="disDeshacer" title="Deshacer (Ctrl+Z)">↶</button><button type="button" class="vbaBtn" id="disRehacer" title="Rehacer (Ctrl+Y)">↷</button>' +
    '<button type="button" class="vbaBtn" id="disCodigo" title="Ver el código del formulario">📝 Código</button><button type="button" class="vbaBtn ok" id="disProbar" title="Guarda y muestra el formulario (F5)">▶ Probar</button>' +
    '<button type="button" class="vbaBtn" id="disCerrar" title="Cerrar">✕</button></div>' +
    '<div class="disCuerpo"><div class="disHerr" id="disHerr"></div><div class="disLienzo" id="disLienzo"></div><div class="disProps" id="disProps"></div></div></div>';
  document.body.appendChild(d);
  var h = document.getElementById('disHerr');
  h.innerHTML = '<small>Clic para agregar</small>' + VBA_DIS_HERR.map(function (x) { return '<button type="button" data-t="' + x[0] + '" title="' + x[0] + '"><i>' + x[1] + '</i>' + x[2] + '</button>'; }).join('') +
    '<small style="margin-top:10px">Doble clic en un control: escribir su evento. Supr: borrar. Flechas: mover (Mayús: tamaño).</small>';
  h.querySelectorAll('button[data-t]').forEach(function (b) { b.addEventListener('click', function () { vbaDisAgregar(b.getAttribute('data-t')); }); });
  document.getElementById('disCerrar').addEventListener('click', vbaDisCerrar);
  document.getElementById('disDeshacer').addEventListener('click', function () { vbaDisDeshacer(false); });
  document.getElementById('disRehacer').addEventListener('click', function () { vbaDisDeshacer(true); });
  document.getElementById('disCodigo').addEventListener('click', function () { var n = vbaDis.mod.nombre; vbaDisCerrar(); vbaAbrir('codigo', { modulo: n }); });
  document.getElementById('disProbar').addEventListener('click', vbaDisProbar);
  d.addEventListener('keydown', vbaDisTecla);
}
// Abre el diseñador para un módulo de formulario
function vbaAbrirDisenador(nombre) {
  var v = vbaDatos(); if (!v) return;
  var mod = v.modulos.filter(function (m) { return m.nombre === nombre && m.tipo === 'formulario'; })[0]; if (!mod) return;
  if (!mod.formulario || !mod.formulario.diseno) mod.formulario = { diseno: { caption: mod.nombre, ancho: 240, alto: 180, inicio: 1, controles: [] }, editado: true };
  vbaDisUI();
  vbaDis = { mod: mod, diseno: mod.formulario.diseno, sel: null, deshacer: [], rehacer: [] };
  document.getElementById('vbaDis').classList.add('show');
  document.getElementById('disTitulo').textContent = 'Diseñador — ' + mod.nombre;
  vbaDisPintar();
  setTimeout(function () { document.getElementById('disLienzo').focus(); }, 30);
}
function vbaDisCerrar() { vbaDisGuardarYa(); vbaDisSalir(); }
function vbaDisSalir() { document.getElementById('vbaDis').classList.remove('show'); document.getElementById('disLienzo').innerHTML = ''; vbaDis = null; }

// ── Modelo ──
// Recorre todos los controles: fn(c, lista, contenedor) — contenedor es el diseño, un Frame o una página
function vbaDisRecorrer(fn) {
  var rec = function (lista, cont) { (lista || []).forEach(function (c) { fn(c, lista, cont); if (c.tipo === 'Frame') rec(c.controles || (c.controles = []), c); if (c.paginas) c.paginas.forEach(function (p) { rec(p.controles || (p.controles = []), p); }); }); };
  rec(vbaDis.diseno.controles || (vbaDis.diseno.controles = []), vbaDis.diseno);
}
function vbaDisBuscar(nombre) {
  var r = null, n = String(nombre || '').toLowerCase();
  vbaDisRecorrer(function (c, lista, cont) { if (!r && String(c.nombre).toLowerCase() === n) r = { c: c, lista: lista, cont: cont }; });
  return r;
}
function vbaDisNombreLibre(base) {
  var usados = {}; vbaDisRecorrer(function (c) { usados[String(c.nombre).toLowerCase()] = 1; if (c.paginas) c.paginas.forEach(function (p) { usados[String(p.nombre).toLowerCase()] = 1; }); });
  var i = 1; while (usados[(base + i).toLowerCase()]) i++;
  return base + i;
}
function vbaDisCopia(x) { return JSON.parse(JSON.stringify(x, function (k, v) { return k === 'crudo' || k === 'sitio' || k === 'props' || k === 'contenedor' || k === 'textProps' || k === 'pestanas' ? undefined : v; })); }
// Antes de cada cambio: guardar para Deshacer
function vbaDisAntes() { vbaDis.deshacer.push(JSON.stringify(vbaDisCopia(vbaDis.diseno))); if (vbaDis.deshacer.length > 60) vbaDis.deshacer.shift(); vbaDis.rehacer = []; }
function vbaDisDeshacer(rehacer) {
  var de = rehacer ? vbaDis.rehacer : vbaDis.deshacer, a = rehacer ? vbaDis.deshacer : vbaDis.rehacer;
  if (!de.length) return;
  a.push(JSON.stringify(vbaDisCopia(vbaDis.diseno)));
  var d = JSON.parse(de.pop());
  Object.keys(vbaDis.diseno).forEach(function (k) { delete vbaDis.diseno[k]; });
  Object.keys(d).forEach(function (k) { vbaDis.diseno[k] = d[k]; });
  if (vbaDis.sel && !vbaDisBuscar(vbaDis.sel)) vbaDis.sel = null;
  vbaDisCambio();
}
// Después de cada cambio: redibujar y guardar (el formulario queda "editado": al exportar se escribe de nuevo)
var vbaDisTemporizador = null;
function vbaDisCambio() {
  vbaDis.mod.formulario.editado = true;
  vbaDisPintar();
  clearTimeout(vbaDisTemporizador); vbaDisTemporizador = setTimeout(vbaDisGuardarYa, 600);
}
function vbaDisGuardarYa() {
  if (!vbaDisTemporizador) return;
  clearTimeout(vbaDisTemporizador); vbaDisTemporizador = null;
  vbaGuardarCodigoEditado(vbaConfiable());
}

// ── Dibujo ──
function vbaDisPintar() {
  var lienzo = document.getElementById('disLienzo'), d = vbaDis.diseno;
  var f = MotorVBA.vistaFormulario(vbaDis.mod.nombre, d);
  var el = document.createElement('div'); el.className = 'vbaUF';
  el.innerHTML = '<div class="vbaUFT"><b></b><button type="button" class="vbaUFX" tabindex="-1">✕</button></div><div class="vbaUFC"></div>';
  var r = { f: f, el: el, titulo: el.querySelector('.vbaUFT'), cuerpo: el.querySelector('.vbaUFC'), els: {}, areasPg: {} };
  var scroll = [lienzo.scrollLeft, lienzo.scrollTop];
  lienzo.innerHTML = ''; lienzo.appendChild(el); lienzo.tabIndex = 0;
  vbaUFPintar(r);
  r.titulo.style.cursor = 'default';
  el.querySelectorAll('input,textarea,button,[tabindex]').forEach(function (x) { x.tabIndex = -1; });
  var vidrio = document.createElement('div'); vidrio.className = 'disVidrio'; r.cuerpo.appendChild(vidrio);
  // Agarradera para el tamaño del formulario
  vbaDis.vista = r; lienzo.scrollLeft = scroll[0]; lienzo.scrollTop = scroll[1];
  vidrio.addEventListener('mousedown', vbaDisRatonAbajo);
  vidrio.addEventListener('dblclick', vbaDisDobleClic);
  r.titulo.addEventListener('mousedown', function (e) { e.preventDefault(); vbaDis.sel = null; vbaDisPintarSeleccion(); vbaDisPintarProps(); lienzo.focus(); });
  vbaDisPintarSeleccion();
  vbaDisPintarProps();
}
// Rectángulo de un control en coordenadas del cuerpo del formulario (px)
function vbaDisRect(nombre) {
  var r = vbaDis.vista, vc = r.f.control(nombre); if (!vc) return null;
  var el = r.els[vc.uid]; if (!el || !el.offsetParent) return null;
  var a = el.getBoundingClientRect(), b = r.cuerpo.getBoundingClientRect();
  return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
}
function vbaDisPintarSeleccion() {
  var r = vbaDis.vista, viejo = r.cuerpo.querySelector('.disSel'); if (viejo) viejo.remove();
  var sel = document.createElement('div'); sel.className = 'disSel';
  var esForm = !vbaDis.sel, rc;
  if (esForm) rc = { x: 0, y: 0, w: r.cuerpo.clientWidth, h: r.cuerpo.clientHeight };
  else { rc = vbaDisRect(vbaDis.sel); if (!rc) return; }
  sel.style.left = (rc.x - 1) + 'px'; sel.style.top = (rc.y - 1) + 'px'; sel.style.width = (rc.w + 2) + 'px'; sel.style.height = (rc.h + 2) + 'px';
  var asas = esForm ? ['e', 's', 'se'] : ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
  asas.forEach(function (a) {
    var i = document.createElement('i'); i.setAttribute('data-a', a);
    i.style.left = /w/.test(a) ? '-4px' : /e/.test(a) ? 'calc(100% - 4px)' : 'calc(50% - 4px)';
    i.style.top = /^n/.test(a) ? '-4px' : /^s/.test(a) ? 'calc(100% - 4px)' : 'calc(50% - 4px)';
    i.style.cursor = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' }[a];
    i.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); vbaDisArrastrar(e, a); });
    sel.appendChild(i);
  });
  if (esForm) { sel.style.border = '0'; sel.style.zIndex = 5; }
  r.cuerpo.appendChild(sel);
}

// ── Ratón: elegir, mover, cambiar tamaño ──
function vbaDisControlEn(x, y) {
  var r = vbaDis.vista, lista = document.elementsFromPoint(x, y);
  for (var i = 0; i < lista.length; i++) {
    var e = lista[i]; if (!r.cuerpo.contains(e)) continue;
    var tab = e.closest && e.closest('.ufTab');
    var n = e.getAttribute && e.getAttribute('data-uf');
    if (tab) { var mp = tab.closest('[data-uf]'); return { nombre: r.porUid[mp.getAttribute('data-uf')].nombre, pestana: +tab.getAttribute('data-i') }; }
    if (n && r.porUid[n]) return { nombre: r.porUid[n].nombre };
  }
  return null;
}
function vbaDisRatonAbajo(e) {
  if (e.button !== 0) return;
  e.preventDefault(); document.getElementById('disLienzo').focus();
  var hit = vbaDisControlEn(e.clientX, e.clientY);
  if (hit && hit.pestana !== undefined) {
    var b = vbaDisBuscar(hit.nombre);
    if (b && b.c.tipo === 'MultiPage' && (+b.c.valor || 0) !== hit.pestana) { b.c.valor = hit.pestana; vbaDis.sel = hit.nombre; vbaDisPintar(); return; }
  }
  vbaDis.sel = hit ? hit.nombre : null;
  vbaDisPintarSeleccion(); vbaDisPintarProps();
  if (hit) vbaDisArrastrar(e, 'mover');
}
function vbaDisArrastrar(e, modo) {
  var esc = vbaDis.vista.esc, x0 = e.clientX, y0 = e.clientY, b = vbaDis.sel ? vbaDisBuscar(vbaDis.sel) : null, d = vbaDis.diseno;
  var c = b ? b.c : null, ini = c ? { x: c.x, y: c.y, w: c.w, h: c.h } : { w: d.ancho, h: d.alto }, movio = false;
  var rejilla = function (v, libre) { return libre ? Math.round(v * 4) / 4 : Math.round(v / 6) * 6; };
  var mov = function (ev) {
    var dx = (ev.clientX - x0) / esc, dy = (ev.clientY - y0) / esc;
    if (!movio && Math.abs(dx) + Math.abs(dy) < 1.5) return;
    if (!movio) { vbaDisAntes(); movio = true; }
    var libre = ev.altKey;
    if (!c) { d.ancho = Math.max(30, rejilla(ini.w + (/e/.test(modo) ? dx : 0), libre)); d.alto = Math.max(20, rejilla(ini.h + (/s/.test(modo) ? dy : 0), libre)); }
    else if (modo === 'mover') { c.x = rejilla(ini.x + dx, libre); c.y = rejilla(ini.y + dy, libre); }
    else {
      var x = ini.x, y = ini.y, w = ini.w, h = ini.h;
      if (/e/.test(modo)) w = Math.max(3, rejilla(ini.x + ini.w + dx, libre) - ini.x);
      if (/s/.test(modo)) h = Math.max(3, rejilla(ini.y + ini.h + dy, libre) - ini.y);
      if (/w/.test(modo)) { x = Math.min(ini.x + ini.w - 3, rejilla(ini.x + dx, libre)); w = ini.x + ini.w - x; }
      if (/^n/.test(modo)) { y = Math.min(ini.y + ini.h - 3, rejilla(ini.y + dy, libre)); h = ini.y + ini.h - y; }
      c.x = x; c.y = y; c.w = w; c.h = h;
    }
    vbaDisPintarRapido();
  };
  var fin = function () { document.removeEventListener('mousemove', mov); document.removeEventListener('mouseup', fin); if (movio) vbaDisCambio(); };
  document.addEventListener('mousemove', mov); document.addEventListener('mouseup', fin);
}
// Mientras se arrastra: redibuja sin tocar el panel de propiedades
var vbaDisCuadro = 0;
function vbaDisPintarRapido() {
  if (vbaDisCuadro) return;
  vbaDisCuadro = requestAnimationFrame(function () {
    vbaDisCuadro = 0;
    var props = document.getElementById('disProps'), guardar = vbaDisPintarProps;
    vbaDisPintarProps = function () {}; try { vbaDisPintar(); } finally { vbaDisPintarProps = guardar; }
    vbaDisActualizarCamposPos();
  });
}
function vbaDisActualizarCamposPos() {
  var b = vbaDis.sel ? vbaDisBuscar(vbaDis.sel) : null, o = b ? b.c : null, d = vbaDis.diseno;
  var campos = { x: o ? o.x : null, y: o ? o.y : null, w: o ? o.w : d.ancho, h: o ? o.h : d.alto };
  Object.keys(campos).forEach(function (k) { var i = document.querySelector('#disProps [data-k="' + (o ? k : k === 'w' ? 'ancho' : k === 'h' ? 'alto' : '-') + '"]'); if (i && campos[k] !== null) i.value = +(+campos[k]).toFixed(2); });
}
function vbaDisDobleClic(e) {
  var hit = vbaDisControlEn(e.clientX, e.clientY);
  var b = hit ? vbaDisBuscar(hit.nombre) : null;
  vbaDisIrAEvento(b ? b.c.nombre : 'UserForm', b ? (VBA_DIS_EVENTO[b.c.tipo] || 'Click') : 'Click');
}
// Lleva al código del evento (lo crea vacío si no existe), como el editor de VBA
function vbaDisIrAEvento(objeto, evento) {
  vbaDisGuardarYa();
  var mod = vbaDis.mod, nombre = objeto + '_' + evento, re = new RegExp('^\\s*(Private\\s+|Public\\s+)?Sub\\s+' + nombre + '\\s*\\(', 'im');
  var args = { KeyPress: 'ByVal KeyAscii As MSForms.ReturnInteger', KeyDown: 'ByVal KeyCode As MSForms.ReturnInteger, ByVal Shift As Integer', BeforeUpdate: 'ByVal Cancel As MSForms.ReturnBoolean',
    Exit: 'ByVal Cancel As MSForms.ReturnBoolean', DblClick: 'ByVal Cancel As MSForms.ReturnBoolean', QueryClose: 'Cancel As Integer, CloseMode As Integer' }[evento] || '';
  if (!re.test(mod.codigo)) { var conf = vbaConfiable(); mod.codigo = mod.codigo.replace(/\s*$/, '') + '\n\nPrivate Sub ' + nombre + '(' + args + ')\n    \nEnd Sub\n'; vbaGuardarCodigoEditado(conf); }
  var lineas = mod.codigo.split('\n'), n = 1;
  for (var i = 0; i < lineas.length; i++) if (re.test(lineas[i] + '(') || new RegExp('Sub\\s+' + nombre + '\\s*\\(', 'i').test(lineas[i])) { n = i + 2; break; }
  var m = mod.nombre;
  vbaDisSalir();
  vbaAbrir('codigo', { modulo: m, linea: n });
}

// ── Agregar, borrar, duplicar ──
// Dónde va un control nuevo: el marco o la página elegida, o el contenedor del control elegido
function vbaDisDestino() {
  var b = vbaDis.sel ? vbaDisBuscar(vbaDis.sel) : null;
  if (!b) return vbaDis.diseno.controles;
  if (b.c.tipo === 'Frame') return b.c.controles || (b.c.controles = []);
  if (b.c.tipo === 'MultiPage' && b.c.paginas && b.c.paginas.length) { var p = b.c.paginas[+b.c.valor || 0] || b.c.paginas[0]; return p.controles || (p.controles = []); }
  return b.lista;
}
function vbaDisAgregar(tipo) {
  vbaDisAntes();
  var destino = vbaDisDestino(), t0 = VBA_DIS_TAM[tipo] || [72, 18], nombre = vbaDisNombreLibre(tipo);
  var x = 12, y = 12, ocupado = function (x, y) { return destino.some(function (c) { return Math.abs(c.x - x) < 6 && Math.abs(c.y - y) < 6; }); };
  while (ocupado(x, y) && y < 400) { x += 12; y += 12; }
  var c = { tipo: tipo, nombre: nombre, x: x, y: y, w: t0[0], h: t0[1], visible: true, enabled: true, tabStop: true, tabIndex: destino.length };
  if (/^(CommandButton|Label|CheckBox|OptionButton|ToggleButton|Frame)$/.test(tipo)) c.caption = nombre;
  if (/^(CheckBox|OptionButton|ToggleButton)$/.test(tipo)) c.valor = '0';
  if (tipo === 'Label') { c.wordWrap = true; c.tabStop = false; }
  if (tipo === 'Frame') { c.controles = []; c.efecto = 3; }
  if (tipo === 'MultiPage') { c.paginas = [{ nombre: vbaDisNombreLibre('Page'), caption: 'Page1', controles: [] }]; c.paginas.push({ nombre: vbaDisNombreLibre('Page').replace(/\d+$/, function (n) { return +n + 1; }), caption: 'Page2', controles: [] }); c.valor = 0; }
  if (tipo === 'TabStrip') { c.pestanasTitulos = ['Tab1', 'Tab2']; c.valor = 0; }
  if (tipo === 'SpinButton' || tipo === 'ScrollBar') { c.min = 0; c.max = 100; c.pequeno = 1; c.grande = 1; c.orientacion = -1; c.valor = 0; }
  if (tipo === 'Image') { c.picSizeMode = 0; c.borde = 1; c.colorBorde = '#646464'; c.tabStop = false; }
  if (tipo === 'ListBox' || tipo === 'ComboBox') { c.columnCount = 1; c.boundColumn = 1; c.listRows = 8; c.estilo = 0; c.multiSelect = 0; }
  destino.push(c);
  vbaDis.sel = nombre;
  vbaDisCambio();
}
function vbaDisBorrar() {
  var b = vbaDis.sel ? vbaDisBuscar(vbaDis.sel) : null; if (!b) return;
  vbaDisAntes(); b.lista.splice(b.lista.indexOf(b.c), 1); vbaDis.sel = null; vbaDisCambio();
}
function vbaDisDuplicar() {
  var b = vbaDis.sel ? vbaDisBuscar(vbaDis.sel) : null; if (!b) return;
  vbaDisAntes();
  var c = vbaDisCopia(b.c), base = b.c.tipo;
  var renombrar = function (x) { x.nombre = vbaDisNombreLibre(x.tipo || base); (x.controles || []).forEach(function (y) { renombrar(y); }); (x.paginas || []).forEach(function (p) { p.nombre = vbaDisNombreLibre('Page'); (p.controles || []).forEach(renombrar); }); };
  renombrar(c);
  if (b.c.caption === b.c.nombre) c.caption = c.nombre;
  c.x += 12; c.y += 12; b.lista.push(c); vbaDis.sel = c.nombre; vbaDisCambio();
}
function vbaDisTecla(e) {
  if (!vbaDis) return;
  var t = e.target;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) { if (e.key === 'Escape') t.blur(); return; }
  var k = e.key, ctrl = e.ctrlKey || e.metaKey;
  if (k === 'Escape') { e.preventDefault(); if (vbaDis.sel) { var b0 = vbaDisBuscar(vbaDis.sel); vbaDis.sel = b0 && b0.cont !== vbaDis.diseno && b0.cont.tipo === 'Frame' ? b0.cont.nombre : null; vbaDisPintarSeleccion(); vbaDisPintarProps(); } else vbaDisCerrar(); return; }
  if (ctrl && (k === 'z' || k === 'Z')) { e.preventDefault(); vbaDisDeshacer(e.shiftKey); return; }
  if (ctrl && (k === 'y' || k === 'Y')) { e.preventDefault(); vbaDisDeshacer(true); return; }
  if (ctrl && (k === 'd' || k === 'D')) { e.preventDefault(); vbaDisDuplicar(); return; }
  if (k === 'F5') { e.preventDefault(); vbaDisProbar(); return; }
  if (k === 'F7') { e.preventDefault(); document.getElementById('disCodigo').click(); return; }
  if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); vbaDisBorrar(); return; }
  if (/^Arrow/.test(k) && vbaDis.sel) {
    e.preventDefault(); var b = vbaDisBuscar(vbaDis.sel); if (!b) return;
    var paso = ctrl ? 0.75 : 6, dx = k === 'ArrowLeft' ? -paso : k === 'ArrowRight' ? paso : 0, dy = k === 'ArrowUp' ? -paso : k === 'ArrowDown' ? paso : 0;
    vbaDisAntes();
    if (e.shiftKey) { b.c.w = Math.max(3, b.c.w + dx); b.c.h = Math.max(3, b.c.h + dy); } else { b.c.x += dx; b.c.y += dy; }
    vbaDisCambio();
  }
}

// ── Propiedades ──
var VBA_DIS_TEXTO = /^(CommandButton|Label|CheckBox|OptionButton|ToggleButton|Frame)$/;
function vbaDisListaProps(c) {
  var t = c.tipo, L = [];
  var es = function (re) { return re.test(t); };
  L.push(['General']);
  L.push(['(Name)', 'nombre', 'nombre']);
  if (VBA_DIS_TEXTO.test(t)) L.push(['Caption', 'caption', 'texto']);
  if (t === 'TextBox') L.push(['Text', 'valor', 'texto']);
  if (t === 'ComboBox') L.push(['Text', 'valor', 'texto']);
  if (es(/^(CheckBox|OptionButton|ToggleButton)$/)) L.push(['Value', 'valor', 'opciones', [['0', 'False'], ['1', 'True']]]);
  if (es(/^(SpinButton|ScrollBar)$/)) L.push(['Value', 'valor', 'numero']);
  if (es(/^(MultiPage|TabStrip)$/)) L.push(['Value (página)', 'valor', 'numero']);
  L.push(['ControlTipText', 'tip', 'texto'], ['Tag', 'tag', 'texto']);
  L.push(['Posición y tamaño'], ['Left', 'x', 'numero'], ['Top', 'y', 'numero'], ['Width', 'w', 'numero'], ['Height', 'h', 'numero']);
  L.push(['Comportamiento'], ['Visible', 'visible', 'si', true], ['Enabled', 'enabled', 'si', true]);
  if (es(/^(TextBox|ComboBox|ListBox|CheckBox|OptionButton|ToggleButton)$/)) L.push(['Locked', 'locked', 'si', false]);
  if (t !== 'Label' && t !== 'Image') L.push(['TabStop', 'tabStop', 'si', true], ['TabIndex', 'tabIndex', 'numero']);
  if (t === 'CommandButton') L.push(['Default (Enter)', 'esDefault', 'si', false], ['Cancel (Esc)', 'esCancel', 'si', false]);
  if (t === 'TextBox') L.push(['MultiLine', 'multiLinea', 'si', false], ['PasswordChar', 'passwordChar', 'texto'], ['MaxLength', 'maxLength', 'numero']);
  if (es(/^(TextBox|Label|CommandButton|ToggleButton|CheckBox|OptionButton)$/)) L.push(['WordWrap', 'wordWrap', 'si', t === 'Label']);
  if (t === 'Label' || t === 'TextBox') L.push(['AutoSize', 'autoSize', 'si', false]);
  if (t === 'OptionButton') L.push(['GroupName', 'groupName', 'texto']);
  if (es(/^(TextBox|ComboBox|ListBox|CheckBox|OptionButton|ToggleButton|SpinButton|ScrollBar)$/)) L.push(['ControlSource', 'controlSource', 'texto', 'Ej.: Hoja1!B2']);
  if (t === 'ListBox' || t === 'ComboBox') {
    L.push(['Lista'], ['RowSource', 'rowSource', 'texto', 'Ej.: Hoja1!A2:B20'], ['ColumnCount', 'columnCount', 'numero'], ['ColumnWidths', 'columnWidths', 'texto', 'Ej.: 60 pt;40 pt'], ['BoundColumn', 'boundColumn', 'numero']);
    if (t === 'ComboBox') L.push(['Style', 'estilo', 'opciones', [[0, '0 - DropDownCombo'], [2, '2 - DropDownList']]], ['ListRows', 'listRows', 'numero']);
    else L.push(['MultiSelect', 'multiSelect', 'opciones', [[0, '0 - Single'], [1, '1 - Multi'], [2, '2 - Extended']]]);
  }
  if (es(/^(SpinButton|ScrollBar)$/)) {
    L.push(['Valores'], ['Min', 'min', 'numero'], ['Max', 'max', 'numero'], ['SmallChange', 'pequeno', 'numero']);
    if (t === 'ScrollBar') L.push(['LargeChange', 'grande', 'numero']);
    L.push(['Orientation', 'orientacion', 'opciones', [[-1, 'Automática'], [0, 'Vertical'], [1, 'Horizontal']]]);
  }
  if (t === 'TabStrip') L.push(['Pestañas'], ['Títulos (separados por ;)', 'pestanasTitulos', 'lista']);
  if (t === 'Image') L.push(['Imagen'], ['Picture', 'imagen', 'imagen'], ['PictureSizeMode', 'picSizeMode', 'opciones', [[0, '0 - Clip'], [1, '1 - Stretch'], [3, '3 - Zoom']]]);
  L.push(['Apariencia']);
  if (t !== 'Image' && t !== 'SpinButton' && t !== 'ScrollBar') {
    L.push(['ForeColor', 'tinta', 'color'], ['BackColor', 'fondo', 'color']);
    if (es(/^(Label|TextBox|CheckBox|OptionButton)$/)) L.push(['BackStyle', 'opaco', 'opciones', [[true, '1 - Opaque'], [false, '0 - Transparent']]]);
    if (es(/^(Label|TextBox|ComboBox|CommandButton|CheckBox|OptionButton|ToggleButton)$/)) L.push(['TextAlign', 'alinear', 'opciones', [[1, '1 - Left'], [2, '2 - Center'], [3, '3 - Right']]]);
  } else L.push(['BackColor', 'fondo', 'color']);
  if (es(/^(Label|TextBox|Frame|Image|ListBox|ComboBox)$/)) L.push(['BorderStyle', 'borde', 'opciones', [[0, '0 - None'], [1, '1 - Single']]], ['BorderColor', 'colorBorde', 'color']);
  if (es(/^(Label|TextBox|Frame|Image|ListBox|ComboBox|CheckBox|OptionButton)$/)) L.push(['SpecialEffect', 'efecto', 'opciones', [[0, '0 - Flat'], [1, '1 - Raised'], [2, '2 - Sunken'], [3, '3 - Etched'], [6, '6 - Bump']]]);
  if (es(/^(CommandButton|ToggleButton|Label)$/)) L.push(['Picture', 'imagen', 'imagen']);
  if (t !== 'Image' && t !== 'SpinButton' && t !== 'ScrollBar') L.push(['Fuente'], ['Font.Name', 'fuente.nombre', 'texto'], ['Font.Size', 'fuente.tam', 'numero'], ['Font.Bold', 'fuente.negrita', 'si', false], ['Font.Italic', 'fuente.cursiva', 'si', false], ['Font.Underline', 'fuente.subrayado', 'si', false]);
  return L;
}
function vbaDisListaPropsForm() {
  return [['Formulario'], ['(Name)', '@nombre', 'nombre'], ['Caption', 'caption', 'texto'], ['Width (interior)', 'ancho', 'numero'], ['Height (interior)', 'alto', 'numero'],
    ['StartUpPosition', 'inicio', 'opciones', [[0, '0 - Manual'], [1, '1 - CenterOwner'], [2, '2 - CenterScreen'], [3, '3 - WindowsDefault']]],
    ['BackColor', 'fondo', 'color'], ['ForeColor', 'tinta', 'color'], ['Picture', 'imagen', 'imagen'],
    ['Fuente'], ['Font.Name', 'fuente.nombre', 'texto'], ['Font.Size', 'fuente.tam', 'numero'], ['Font.Bold', 'fuente.negrita', 'si', false]];
}
function vbaDisValor(o, k) { var p = k.split('.'); for (var i = 0; i < p.length; i++) { if (o == null) return undefined; o = o[p[i]]; } return o; }
function vbaDisPoner(o, k, v) {
  var p = k.split('.');
  for (var i = 0; i < p.length - 1; i++) { if (!o[p[i]] || typeof o[p[i]] !== 'object') o[p[i]] = p[i] === 'fuente' ? { nombre: 'Tahoma', tam: 8.25 } : {}; o = o[p[i]]; }
  o[p[p.length - 1]] = v;
}
function vbaDisPintarProps() {
  var cu = document.getElementById('disProps'); if (!cu || !vbaDis) return;
  var b = vbaDis.sel ? vbaDisBuscar(vbaDis.sel) : null, obj = b ? b.c : vbaDis.diseno, lista = b ? vbaDisListaProps(obj) : vbaDisListaPropsForm();
  var nombres = [['', vbaDis.mod.nombre + ' (UserForm)']];
  vbaDisRecorrer(function (c) { nombres.push([c.nombre, c.nombre + ' (' + c.tipo + ')']); });
  var vista = vbaDis.vista && vbaDis.vista.f, vc = b && vista ? vista.control(obj.nombre) : null;
  var html = '<select class="disQuien" id="disQuien">' + nombres.map(function (n) { return '<option value="' + vbaEsc(n[0]) + '"' + ((vbaDis.sel || '') === n[0] ? ' selected' : '') + '>' + vbaEsc(n[1]) + '</option>'; }).join('') + '</select>';
  lista.forEach(function (p, i) {
    if (p.length === 1) { html += '<div class="disGrupo">' + vbaEsc(p[0]) + '</div>'; return; }
    var k = p[1], tipo = p[2], v = k === '@nombre' ? vbaDis.mod.nombre : vbaDisValor(obj, k);
    if (v === undefined && vc && k.indexOf('.') === -1) { var vv = { fondo: vc.fondo, tinta: vc.tinta, alinear: vc.alinear, opaco: vc.opaco, borde: vc.borde, efecto: vc.efecto }[k]; if (vv !== undefined) v = vv; }
    if (v === undefined && !b) { var fv = { fondo: '#f0f0f0', tinta: '#000000', inicio: 1 }[k]; if (fv !== undefined) v = fv; }
    if (v === undefined && k.indexOf('fuente.') === 0) { var fu = (vc && vc.fuente) || (vista && vista.fuente) || {}; v = fu[k.slice(7)]; }
    var campo;
    if (tipo === 'si') campo = '<input type="checkbox" data-k="' + k + '"' + ((v === undefined ? p[3] : !!v) ? ' checked' : '') + '>';
    else if (tipo === 'opciones') campo = '<select data-k="' + k + '">' + p[3].map(function (o) { return '<option value="' + i + ':' + p[3].indexOf(o) + '"' + (String(v) === String(o[0]) ? ' selected' : '') + '>' + vbaEsc(o[1]) + '</option>'; }).join('') + '</select>';
    else if (tipo === 'color') campo = '<input type="color" data-k="' + k + '" value="' + (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '#000000') + '"><span style="font-size:11px;color:#64748b">' + vbaEsc(v || 'automático') + '</span>';
    else if (tipo === 'numero') campo = '<input type="number" step="any" data-k="' + k + '" value="' + (v === undefined || v === null || v === '' ? '' : +(+v).toFixed(2)) + '">';
    else if (tipo === 'imagen') campo = '<button type="button" class="vbaBtn" data-img="' + k + '" style="padding:3px 8px">Elegir…</button>' + (v ? '<button type="button" class="vbaBtn" data-quitar="' + k + '" style="padding:3px 8px">Quitar</button>' : '');
    else if (tipo === 'lista') campo = '<input type="text" data-k="' + k + '" value="' + vbaEsc((v || []).join(';')) + '">';
    else campo = '<input type="text" data-k="' + k + '" spellcheck="false" value="' + vbaEsc(v === undefined || v === null ? '' : v) + '"' + (p[3] && typeof p[3] === 'string' ? ' placeholder="' + vbaEsc(p[3]) + '"' : '') + '>';
    html += '<div class="disFila"><label title="' + vbaEsc(p[0]) + '">' + vbaEsc(p[0]) + '</label>' + campo + '</div>';
  });
  // Páginas de un MultiPage
  if (b && obj.tipo === 'MultiPage') {
    var pg = obj.paginas || [], act = +obj.valor || 0;
    html += '<div class="disGrupo">Páginas</div><div class="disAyuda">Los controles nuevos van a la página que está a la vista (clic en su pestaña para cambiarla).</div>' +
      pg.map(function (p, i) { return '<div class="disFila"><label>' + (i === act ? '▶ ' : '') + vbaEsc(p.nombre) + '</label><input type="text" data-pag="' + i + '" value="' + vbaEsc(p.caption) + '" title="Título de la página"></div>'; }).join('') +
      '<div class="disPie"><button type="button" class="vbaBtn" id="disPagMas">+ Página</button><button type="button" class="vbaBtn peligro" id="disPagMenos"' + (pg.length < 2 ? ' disabled' : '') + '>Quitar la página a la vista</button></div>';
  }
  if (b) html += '<div class="disPie"><button type="button" class="vbaBtn" id="disEvento">📝 Evento ' + vbaEsc(VBA_DIS_EVENTO[obj.tipo] || 'Click') + '</button><button type="button" class="vbaBtn" id="disDup">Duplicar</button><button type="button" class="vbaBtn peligro" id="disBorrar">Borrar</button></div>' +
    '<div class="disAyuda">Para pasar un control a un marco o a otra página: borralo y agregalo de nuevo con el marco o la página elegidos.</div>';
  else html += '<div class="disPie"><button type="button" class="vbaBtn" id="disEvento">📝 Evento Initialize</button></div>';
  cu.innerHTML = html;
  document.getElementById('disQuien').addEventListener('change', function () { vbaDis.sel = this.value || null; vbaDisPintarSeleccion(); vbaDisPintarProps(); });
  cu.querySelectorAll('[data-k]').forEach(function (inp) {
    inp.addEventListener('change', function () { vbaDisCambiarProp(obj, b, lista, inp); });
    if (inp.type === 'color') inp.addEventListener('input', function () { vbaDisCambiarProp(obj, b, lista, inp, true); });
  });
  cu.querySelectorAll('[data-img]').forEach(function (bt) { bt.addEventListener('click', function () { vbaDisElegirImagen(obj, bt.getAttribute('data-img')); }); });
  cu.querySelectorAll('[data-quitar]').forEach(function (bt) { bt.addEventListener('click', function () { vbaDisAntes(); delete obj[bt.getAttribute('data-quitar')]; vbaDisCambio(); }); });
  cu.querySelectorAll('[data-pag]').forEach(function (inp) { inp.addEventListener('change', function () { vbaDisAntes(); obj.paginas[+inp.getAttribute('data-pag')].caption = inp.value; vbaDisCambio(); }); });
  var mas = document.getElementById('disPagMas'); if (mas) mas.addEventListener('click', function () { vbaDisAntes(); var n = vbaDisNombreLibre('Page'); obj.paginas.push({ nombre: n, caption: n, controles: [] }); obj.valor = obj.paginas.length - 1; vbaDisCambio(); });
  var menos = document.getElementById('disPagMenos');
  if (menos) menos.addEventListener('click', function () {
    var i = +obj.valor || 0, p = obj.paginas[i];
    var hacer = function () { vbaDisAntes(); obj.paginas.splice(i, 1); obj.valor = Math.max(0, i - 1); vbaDisCambio(); };
    if (p && p.controles && p.controles.length) vbaDialogo({ titulo: 'Quitar página', texto: 'La página «' + p.caption + '» tiene ' + p.controles.length + ' control(es). ¿Quitarla con todo?', botones: [{ texto: 'Cancelar', valor: 0, cancelar: true }, { texto: 'Quitar', valor: 1, ok: true }] }).then(function (r) { if (r.valor === 1) hacer(); });
    else hacer();
  });
  var ev = document.getElementById('disEvento'); if (ev) ev.addEventListener('click', function () { vbaDisIrAEvento(b ? obj.nombre : 'UserForm', b ? (VBA_DIS_EVENTO[obj.tipo] || 'Click') : 'Initialize'); });
  var dup = document.getElementById('disDup'); if (dup) dup.addEventListener('click', vbaDisDuplicar);
  var bo = document.getElementById('disBorrar'); if (bo) bo.addEventListener('click', vbaDisBorrar);
}
function vbaDisCambiarProp(obj, b, lista, inp, enVivo) {
  var k = inp.getAttribute('data-k'), def = lista.filter(function (p) { return p[1] === k; })[0], tipo = def[2], v;
  if (tipo === 'si') v = inp.checked;
  else if (tipo === 'numero') { if (inp.value === '') return; v = +inp.value; if (!isFinite(v)) return; }
  else if (tipo === 'opciones') { var ix = +String(inp.value).split(':')[1]; v = def[3][ix][0]; }
  else if (tipo === 'lista') v = inp.value.split(';').map(function (s) { return s.trim(); }).filter(function (s) { return s !== ''; });
  else v = inp.value;
  if (tipo === 'nombre') {
    v = String(v).trim();
    if (!/^[A-Za-zÀ-ɏ][\wÀ-ɏ]{0,39}$/.test(v)) { aviso('Nombre no válido: usá letras, números y _ (sin espacios).'); vbaDisPintarProps(); return; }
    if (k === '@nombre') { vbaDisRenombrarForm(v); return; }
    var otro = vbaDisBuscar(v); if (otro && otro.c !== obj) { aviso('Ya hay un control llamado «' + v + '».'); vbaDisPintarProps(); return; }
    vbaDisAntes();
    if (obj.caption === obj.nombre) obj.caption = v;
    obj.nombre = v; vbaDis.sel = v; vbaDisCambio(); return;
  }
  if (k === 'esDefault' && v) vbaDisRecorrer(function (c) { if (c !== obj) c.esDefault = false; });
  if (k === 'esCancel' && v) vbaDisRecorrer(function (c) { if (c !== obj) c.esCancel = false; });
  if (k === 'passwordChar') v = String(v).slice(0, 1);
  if (!enVivo) vbaDisAntes();
  else if (!vbaDis.enColor) { vbaDisAntes(); vbaDis.enColor = true; setTimeout(function () { if (vbaDis) vbaDis.enColor = false; }, 800); }
  vbaDisPoner(obj, k, v);
  if (enVivo) { vbaDis.mod.formulario.editado = true; vbaDisPintarRapido(); clearTimeout(vbaDisTemporizador); vbaDisTemporizador = setTimeout(vbaDisGuardarYa, 600); }
  else vbaDisCambio();
}
function vbaDisRenombrarForm(n) {
  var v = vbaDatos(), mod = vbaDis.mod;
  if (v.modulos.some(function (m) { return m !== mod && m.nombre.toLowerCase() === n.toLowerCase(); })) { aviso('Ya hay un módulo con ese nombre.'); vbaDisPintarProps(); return; }
  var conf = vbaConfiable();
  mod.codigo = mod.codigo.replace(/(Attribute\s+VB_Name\s*=\s*")[^"]*"/i, '$1' + n + '"');
  if (vbaDis.diseno.caption === mod.nombre) vbaDis.diseno.caption = n;
  mod.nombre = n; mod.formulario.editado = true;
  document.getElementById('disTitulo').textContent = 'Diseñador — ' + n;
  vbaGuardarCodigoEditado(conf); vbaDisPintar();
}
function vbaDisElegirImagen(obj, k) {
  var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/bmp,image/gif,image/jpeg,image/png';
  inp.addEventListener('change', function () {
    var f = inp.files && inp.files[0]; if (!f) return;
    if (f.size > 1.5 * 1024 * 1024) { aviso('La imagen es muy grande (máximo 1,5 MB).'); return; }
    var lector = new FileReader();
    lector.onload = function () {
      var url = String(lector.result);
      // Excel (MSForms) no abre PNG: se pasa a JPG (o BMP si tiene transparencia, que JPG no guarda)
      if (/^data:image\/png/i.test(url)) {
        var img = new Image();
        img.onload = function () { var cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; var g = cv.getContext('2d'); g.fillStyle = obj.fondo || '#f0f0f0'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0); vbaDisAntes(); obj[k] = cv.toDataURL('image/jpeg', 0.92); vbaDisCambio(); };
        img.src = url; return;
      }
      vbaDisAntes(); obj[k] = url.replace(/^data:image\/x-ms-bmp/i, 'data:image/bmp'); vbaDisCambio();
    };
    lector.readAsDataURL(f);
  });
  inp.click();
}
// Guarda y muestra el formulario como lo haría UserForm1.Show
function vbaDisProbar() {
  if (!vbaDis) return;
  var n = vbaDis.mod.nombre;
  vbaDisCerrar();
  vbaMostrarFormulario(n);
}
function vbaMostrarFormulario(nombre) {
  if (vbaRun.corriendo) { aviso('Ya hay una macro en ejecución.'); return; }
  var p = vbaAsegurarProyecto();
  if (!p) { aviso('Primero habilitá el contenido VBA de este libro.'); return; }
  var info = p.agregarModulo({ nombre: '__Mostrar', tipo: 'modulo', codigo: 'Sub Mostrar__()\n' + nombre + '.Show\nEnd Sub\n' });
  p.modulos.pop();
  if (info.error) { p.errores.pop(); aviso(info.error); return; }
  vbaCerrarVentana(); vbaChipNombre(nombre + '.Show');
  p.correr({ proc: info.ast.procs['mostrar__'], inst: p.crearInstancia(info) }, []).then(function () {}, function (e) { vbaMostrarError(e); });
}
// Nuevo formulario (desde la pestaña Código)
function vbaCrearFormulario() {
  var v = vbaAsegurarDatos(), conf = vbaConfiable() || v.modulos.length === 0;
  var n = vbaNombreModuloLibre('UserForm');
  v.modulos.push({ nombre: n, tipo: 'formulario', codigo: 'Option Explicit\n\nPrivate Sub UserForm_Initialize()\n    \nEnd Sub\n',
    formulario: { diseno: { caption: n, ancho: 240, alto: 180, inicio: 1, controles: [] }, editado: true } });
  vbaModSel = v.modulos.length - 1;
  vbaGuardarCodigoEditado(conf);
  vbaAbrirDisenador(n);
}

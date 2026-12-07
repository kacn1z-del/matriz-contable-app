// ════════════════════════════════════════════════════════════════
// PUENTE: proyecto VBA del libro + complementos, confianza, ejecución
// El código del libro vive en opcionesLibro.vba = { proyecto, archivo,
// modulos: [{ nombre, tipo, codigo }], codigos: { Hoja1: 'Ventas' } }.
// Los complementos (.xlam) se guardan en este dispositivo y valen para
// todos los libros, igual que en Excel.
// ════════════════════════════════════════════════════════════════
var VBA_CLAVE_CONFIANZA = 'mcr_vba_confianza_v1', VBA_CLAVE_COMPLEMENTOS = 'mcr_vba_complementos_v1';
var vbaEstado = { proyecto: null, refDatos: undefined, version: 0, versionUsada: -1, firma: null, mapaUDF: null, reUDF: null, complementos: null, host: null };

function vbaDatos() {
  var v = typeof opcionesLibro !== 'undefined' && opcionesLibro ? opcionesLibro.vba : null;
  return v && v.modulos && v.modulos.length ? v : null;
}
function vbaHost() { return vbaEstado.host || (vbaEstado.host = crearHostMatriz()); }
function vbaFirmaCodigo(v) {
  if (!v) return '';
  return 'v' + hashSimple(v.modulos.map(function (m) { return m.nombre + '\u0001' + m.tipo + '\u0001' + m.codigo; }).join('\u0002'));
}
function vbaListaConfianza() { try { return JSON.parse(localStorage.getItem(VBA_CLAVE_CONFIANZA) || '[]') || []; } catch (e) { return []; } }
function vbaConfiable() { var v = vbaDatos(); return !!v && vbaListaConfianza().indexOf(vbaFirmaCodigo(v)) !== -1; }
function vbaConfiar() {
  var v = vbaDatos(); if (!v) return;
  var l = vbaListaConfianza(), f = vbaFirmaCodigo(v);
  if (l.indexOf(f) === -1) l.push(f);
  try { localStorage.setItem(VBA_CLAVE_CONFIANZA, JSON.stringify(l.slice(-300))); } catch (e) {}
  vbaEstado.version++;
}
function vbaComplementos() {
  if (!vbaEstado.complementos) { try { vbaEstado.complementos = JSON.parse(localStorage.getItem(VBA_CLAVE_COMPLEMENTOS) || '[]') || []; } catch (e) { vbaEstado.complementos = []; } }
  return vbaEstado.complementos;
}
function vbaGuardarComplementos(lista) {
  vbaEstado.complementos = lista; vbaEstado.version++;
  try { localStorage.setItem(VBA_CLAVE_COMPLEMENTOS, JSON.stringify(lista)); return true; }
  catch (e) { alert('No hay espacio en este dispositivo para guardar el complemento.'); return false; }
}
// Proyecto armado con el código del libro (si es de confianza) y los complementos activos.
// Se reutiliza mientras el código no cambie, así las variables Public/Static conservan su valor.
function vbaAsegurarProyecto() {
  var datos = typeof opcionesLibro !== 'undefined' && opcionesLibro ? opcionesLibro.vba : undefined;
  if (vbaEstado.versionUsada === vbaEstado.version && vbaEstado.refDatos === datos) return vbaEstado.proyecto;
  var v = vbaDatos(), conf = vbaConfiable(), comps = vbaComplementos().filter(function (c) { return c.activo !== false; });
  var firma = (conf ? vbaFirmaCodigo(v) : '-') + '|' + comps.map(function (c) { return c.id + ':' + c.firma; }).join(',');
  vbaEstado.refDatos = datos; vbaEstado.versionUsada = vbaEstado.version;
  if (vbaEstado.proyecto && vbaEstado.firma === firma) return vbaEstado.proyecto;
  if (vbaEstado.proyecto && vbaEstado.proyecto.cerrarFormularios) { try { vbaEstado.proyecto.cerrarFormularios(); } catch (e) {} }
  vbaEstado.firma = firma; vbaEstado.proyecto = null; vbaEstado.mapaUDF = null; vbaEstado.reUDF = null;
  if (!conf && !comps.length) return null;
  var modulos = [], usados = {};
  if (conf) v.modulos.forEach(function (m) { usados[m.nombre.toLowerCase()] = 1; modulos.push({ nombre: m.nombre, tipo: m.tipo, codigo: m.codigo, formulario: m.tipo === 'formulario' && m.formulario ? m.formulario.diseno : null }); });
  comps.forEach(function (c) {
    (c.modulos || []).forEach(function (m) {
      if (m.tipo === 'documento' || m.tipo === 'formulario') return;
      var n = m.nombre, i = 2;
      while (usados[n.toLowerCase()]) n = m.nombre + '_' + i++;
      usados[n.toLowerCase()] = 1;
      modulos.push({ nombre: n, tipo: m.tipo, codigo: m.codigo, deComplemento: true });
    });
  });
  var p;
  try { p = MotorVBA.crearProyecto({ host: vbaHost(), nombre: (conf && v.proyecto) || 'VBAProject', modulos: modulos, codigosHoja: (conf && v.codigos) || {} }); }
  catch (e) { console.error('VBA:', e); return null; }
  vbaEstado.proyecto = p;
  var mapa = {}, nombres = [];
  p.funciones().forEach(function (f) { var k = f.nombre.toUpperCase(); if (!mapa[k]) { mapa[k] = f.nombre; nombres.push(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); } });
  vbaEstado.mapaUDF = mapa;
  vbaEstado.reUDF = nombres.length ? new RegExp('(^|[^A-Za-z0-9_.!$\'\u00C0-\u024F])(' + nombres.join('|') + ')\\s*\\(', 'i') : null;
  if (typeof invalidarCalculoTodo === 'function') invalidarCalculoTodo();
  return p;
}
function vbaProyectoDelLibro() { var p = vbaAsegurarProyecto(); return p && vbaConfiable() ? p : null; }
function vbaReiniciarProyecto() {
  vbaEstado.proyecto = null; vbaEstado.firma = null; vbaEstado.version++;
  if (typeof invalidarCalculoTodo === 'function') invalidarCalculoTodo();
}

// ── Funciones VBA usadas en celdas (UDF): =MiFuncion(A1:A10; 2) ──
var VBA_LITERAL_ERROR = { '#N/A': 'NOD()', '#DIV/0!': '(1/0)', '#VALUE!': 'VALOR("x")', '#NUM!': 'RAIZ(-1)', '#REF!': 'INDICE(A1;0;5)', '#NAME?': 'VALOR("x")', '#NULL!': 'VALOR("x")' };
function vbaExpandirUDF(expr) {
  if (typeof expr !== 'string' || expr.indexOf('(') === -1) return expr;
  if (!vbaEstado.reUDF && vbaEstado.versionUsada === vbaEstado.version && vbaEstado.refDatos === (typeof opcionesLibro !== 'undefined' && opcionesLibro ? opcionesLibro.vba : undefined)) return expr;
  var p = vbaAsegurarProyecto();
  if (!p || !vbaEstado.reUDF || !vbaEstado.reUDF.test(expr)) return expr;
  return vbaExpandirUDFEn(expr, p, 0);
}
function vbaCierreParentesis(s, ab) {
  var prof = 0, cad = false;
  for (var k = ab; k < s.length; k++) {
    var c = s.charAt(k);
    if (c === '"') { cad = !cad; continue; }
    if (cad) continue;
    if (c === '(') prof++;
    else if (c === ')') { prof--; if (prof === 0) return k; }
  }
  return -1;
}
function vbaSepararArgs(s) {
  var out = [], prof = 0, cad = false, ini = 0;
  if (!s.trim()) return out;
  for (var i = 0; i < s.length; i++) {
    var c = s.charAt(i);
    if (c === '"') { cad = !cad; continue; }
    if (cad) continue;
    if (c === '(' || c === '{') prof++;
    else if (c === ')' || c === '}') prof--;
    else if (prof === 0 && (c === ';' || c === ',')) { out.push(s.slice(ini, i)); ini = i + 1; }
  }
  out.push(s.slice(ini));
  return out;
}
function vbaExpandirUDFEn(expr, p, prof) {
  if (prof > 20) return expr;
  var out = '', i = 0, enCad = false, mapa = vbaEstado.mapaUDF || {};
  while (i < expr.length) {
    var ch = expr.charAt(i);
    if (ch === '"') { enCad = !enCad; out += ch; i++; continue; }
    if (enCad) { out += ch; i++; continue; }
    var m = /^([A-Za-z_\u00C0-\u024F][A-Za-z0-9_\u00C0-\u024F.]*)\s*\(/.exec(expr.slice(i, i + 300));
    var antes = i > 0 ? expr.charAt(i - 1) : '';
    if (m && !/[A-Za-z0-9_.!$'\u00C0-\u024F]/.test(antes)) {
      var real = mapa[m[1].toUpperCase()];
      if (real) {
        var ab = i + m[0].length - 1, cierre = vbaCierreParentesis(expr, ab);
        if (cierre > 0) { out += vbaLlamarUDF(p, real, expr.slice(ab + 1, cierre), prof); i = cierre + 1; continue; }
      }
      out += m[1]; i += m[1].length; continue;
    }
    out += ch; i++;
  }
  return out;
}
var VBA_RX_REF = /^(?:('(?:[^']|'')+'|[^'!();,{}"\s]+)!)?([A-Za-z]{1,3})(\d{1,7})(?::([A-Za-z]{1,3})(\d{1,7}))?$/;
function vbaArgUDF(texto, p, prof) {
  var t = texto.trim();
  if (t === '') return MotorVBA.valores.FALTANTE;
  t = vbaExpandirUDFEn(t, p, prof + 1);
  var m = VBA_RX_REF.exec(t.replace(/\$/g, ''));
  if (m) {
    var h = m[1] ? (m[1].charAt(0) === "'" ? m[1].slice(1, -1).replace(/''/g, "'") : m[1]) : (hojaFormulaActual || activeSheet);
    if (sheets.indexOf(h) !== -1) {
      var r1 = +m[3] - 1, c1 = colIndex(m[2].toUpperCase()), r2 = m[5] ? +m[5] - 1 : r1, c2 = m[4] ? colIndex(m[4].toUpperCase()) : c1;
      return p.rangoDe(h, Math.min(r1, r2), Math.min(c1, c2), Math.max(r1, r2), Math.max(c1, c2));
    }
  }
  var v = vbaEvaluarEnHoja(t, hojaFormulaActual || activeSheet);
  if (v && v.matriz) return MotorVBA.valores.arreglo2D(v.matriz.map(function (f) { return f.map(MotorVBA.valores.deHost); }));
  return MotorVBA.valores.deHost(v);
}
function vbaLiteralDeVBA(v, enMatriz) {
  var V = MotorVBA.valores;
  v = V.v_(v);
  if (v instanceof V.ArregloVBA) {
    var filas = V.filasDeArreglo(v);
    return vbaLiteralFormula({ matriz: filas.map(function (f) { return f.map(function (x) { var y = V.v_(x); return y instanceof V.ArregloVBA ? '' : V.aHost(y); }); }) });
  }
  if (v === V.VACIO || v === null || v === undefined || v === V.NULO) return '0';
  var h = V.aHost(v);
  if (h && h.error) return VBA_LITERAL_ERROR[h.error] || 'VALOR("x")';
  if (h && h.fecha !== undefined && !enMatriz) {
    var s = h.fecha, dias = Math.floor(s + 1e-9), fr = s - dias, d = new Date(Date.UTC(1899, 11, 30) + dias * 86400000);
    var lit = 'FECHA(' + d.getUTCFullYear() + ';' + (d.getUTCMonth() + 1) + ';' + d.getUTCDate() + ')';
    return fr > 1e-9 ? '(' + lit + '+' + fr + ')' : lit;
  }
  return vbaLiteralFormula(h);
}
function vbaLlamarUDF(p, nombre, interior, prof) {
  var vals;
  try { vals = vbaSepararArgs(interior).map(function (a) { return vbaArgUDF(a, p, prof); }); }
  catch (e) { return VBA_LITERAL_ERROR['#VALUE!']; }
  vbaRun.enUDF++;
  try { return vbaLiteralDeVBA(p.llamarFuncion(nombre, vals)); }
  catch (e) { if (window.console) console.warn('VBA ' + nombre + ':', e && e.message); return VBA_LITERAL_ERROR['#VALUE!']; }
  finally { vbaRun.enUDF--; }
}

// ── Ejecución de macros con la interfaz ──
// modo 'evento': un clic o una tecla en un formulario (UserForm). No muestra el aviso de "Ejecutando"
// y la copia para Deshacer se toma recién si el evento cambia alguna celda.
function vbaInicioMacro(modo) {
  if (vbaRun.corriendo++ === 0) {
    if (typeof soltarCeldaEnfocadaSinEditar === 'function') { try { soltarCeldaEnfocadaSinEditar(); } catch (e) {} }
    vbaRun.modoEvento = modo === 'evento';
    if (vbaRun.modoEvento) vbaRun.copiaPendiente = true; else { vbaRun.copiaPendiente = false; snapshot(); }
    vbaRun.maxFila = -1; vbaRun.maxCol = -1; vbaRun.seleccion = null; vbaRun.pantalla = true; vbaRun.hojasCambiadas = false; vbaRun.estructura = false;
    if (!vbaRun.modoEvento) vbaChip(true);
  }
}
function vbaCopiaDeshacerPendiente() { if (vbaRun.copiaPendiente) { vbaRun.copiaPendiente = false; snapshot(); } }
function vbaFinMacro() {
  if (--vbaRun.corriendo > 0) return;
  vbaRun.corriendo = 0;
  vbaChip(false);
  if (vbaRun.modoEvento) {
    vbaRun.modoEvento = false;
    var tocado = !vbaRun.copiaPendiente || vbaRun.maxFila >= 0 || vbaRun.hojasCambiadas || vbaRun.estructura;
    vbaRun.copiaPendiente = false;
    if (!tocado) return;
  }
  var p = vbaEstado.proyecto, v = vbaDatos();
  if (p && v && vbaConfiable()) {
    var cod = {}; Object.keys(p.codigos).forEach(function (k) { var mod = p.modulos.filter(function (m) { return m.nombre.toLowerCase() === k; })[0]; cod[mod ? mod.nombre : k] = p.codigos[k]; });
    if (JSON.stringify(cod) !== JSON.stringify(v.codigos || {})) { v.codigos = cod; vbaEstado.refDatos = v; }
  }
  vbaPintar(true);
  autoSave();
}
function vbaPintar(final) {
  if (vbaRun.maxFila + 1 > ROWS) ROWS = Math.min(MAX_FILAS_HOJA, vbaRun.maxFila + 1);
  if (vbaRun.maxCol + 1 > COLS) COLS = Math.min(MAX_COLUMNAS, vbaRun.maxCol + 1);
  if (typeof hojaOculta === 'function' && hojaOculta(activeSheet)) { var vis = sheets.filter(function (h) { return !hojaOculta(h); }); if (vis.length) activeSheet = vis[0]; }
  buildTable(); renderTabs();
  var s = vbaRun.seleccion;
  if (s && s.hoja === activeSheet && typeof seleccionarRangoPorCodigo === 'function') {
    try {
      seleccionarRangoPorCodigo(s.r1, s.c1, Math.min(s.r2, ROWS - 1), Math.min(s.c2, COLS - 1));
      var ref = document.getElementById('cellRef'); if (ref) ref.textContent = cellId(s.r, s.c);
    } catch (e) {}
  }
  if (final) vbaRun.seleccion = s;
}
function vbaRefrescarSiHaceFalta(forzar) { if (vbaRun.corriendo && (forzar || vbaRun.pantalla)) vbaPintar(false); }
function vbaEsCancelacion(e) { return e && e.numero === undefined && /se detuvo/.test(e.message || ''); }
function vbaEjecutarMacro(nombre, opciones) {
  if (vbaRun.corriendo) { aviso('Ya hay una macro en ejecución.'); return Promise.resolve(false); }
  var p = vbaAsegurarProyecto();
  if (!p) { aviso('Primero habilitá el contenido VBA de este libro.'); return Promise.resolve(false); }
  vbaCerrarVentana();
  vbaChipNombre(nombre);
  return p.ejecutar(nombre, opciones).then(function () {
    var st = document.getElementById('saveStatus'); if (st && !/^📜/.test(st.textContent)) st.textContent = '▶ Macro «' + nombre.replace(/^.*\./, '') + '» terminada';
    return true;
  }, function (e) { vbaMostrarError(e); return false; });
}
function vbaMostrarError(e) {
  if (vbaEsCancelacion(e)) { var st = document.getElementById('saveStatus'); if (st) st.textContent = '■ Macro detenida'; return; }
  var compila = e && e.numero === -1;
  var donde = e && e.modulo ? '\n\nEn ' + e.modulo + (e.proc ? ' › ' + e.proc : '') + (e.linea ? ', línea ' + e.linea : '') : '';
  var txt = (compila ? 'Error de compilación:\n\n' : 'Se ha producido el error \'' + (e && e.numero) + '\' en tiempo de ejecución:\n\n') + ((e && (e.descripcion || e.message)) || String(e)) + donde;
  var botones = e && e.modulo && vbaDatos() ? [{ texto: 'Finalizar', valor: 0 }, { texto: 'Depurar', valor: 1, ok: true }] : [{ texto: 'Aceptar', valor: 0, ok: true }];
  vbaDialogo({ titulo: 'Microsoft Visual Basic', icono: '⛔', texto: txt, botones: botones }).then(function (r) {
    if (r.valor === 1) vbaAbrir('codigo', { modulo: e.modulo, linea: e.linea });
  });
}
// ── Eventos ──
function vbaColaEventos(llamadas) {
  var i = 0;
  (function sig() {
    if (i >= llamadas.length) return;
    var f = llamadas[i++];
    Promise.resolve().then(f).then(sig, function (e) { vbaMostrarError(e); });
  })();
}
function vbaAlEditarCelda(hoja, id) {
  if (vbaRun.corriendo) return;
  var p = vbaProyectoDelLibro(); if (!p || !p.excel.eventos) return;
  var r = filaDe(id), c = colDe(id), rango = { hoja: hoja, r1: r, c1: c, r2: r, c2: c }, cola = [];
  if (p.tieneEvento('Worksheet_Change', hoja)) cola.push(function () { return p.disparar('Worksheet_Change', hoja, [{ rango: rango }]); });
  if (p.tieneEvento('Workbook_SheetChange')) cola.push(function () { return p.disparar('Workbook_SheetChange', null, [{ hoja: hoja }, { rango: rango }]); });
  if (cola.length) vbaColaEventos(cola);
}
function vbaAlCambiarHoja(anterior, nueva) {
  if (vbaRun.corriendo || anterior === nueva) return;
  var p = vbaProyectoDelLibro(); if (!p || !p.excel.eventos) return;
  var cola = [];
  if (anterior && sheets.indexOf(anterior) !== -1 && p.tieneEvento('Worksheet_Deactivate', anterior)) cola.push(function () { return p.disparar('Worksheet_Deactivate', anterior, []); });
  if (p.tieneEvento('Worksheet_Activate', nueva)) cola.push(function () { return p.disparar('Worksheet_Activate', nueva, []); });
  if (p.tieneEvento('Workbook_SheetActivate')) cola.push(function () { return p.disparar('Workbook_SheetActivate', null, [{ hoja: nueva }]); });
  if (cola.length) vbaColaEventos(cola);
}
function vbaAlAbrirLibro() {
  var p = vbaProyectoDelLibro(); if (!p) return;
  var cola = [];
  if (p.tieneEvento('Workbook_Open')) cola.push(function () { return p.disparar('Workbook_Open', null, []); });
  var ao = p.buscarMacro('auto_open');
  if (ao && ao.inst.info.tipo === 'modulo' && !ao.inst.info.deComplemento) cola.push(function () { return p.ejecutar('Auto_Open'); });
  if (cola.length) setTimeout(function () { vbaColaEventos(cola); }, 300);
}
function vbaHojaRenombrada(vieja, nueva) {
  var v = vbaDatos();
  if (v && v.codigos) Object.keys(v.codigos).forEach(function (k) { if (v.codigos[k] === vieja) v.codigos[k] = nueva; });
  if (vbaEstado.proyecto) vbaEstado.proyecto.renombrarHoja(vieja, nueva);
}
// Al cargar otro estado (deshacer, nube, respaldo): el proyecto se rearma solo si cambió el código
function vbaLibroCambiado() { vbaActualizarBarra(); }

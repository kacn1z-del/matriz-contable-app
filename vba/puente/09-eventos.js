// ── Eventos por cambios del usuario y al guardar / imprimir ──
// Antes de cada acción del usuario (snapshot) se toma una "sombra" de las hojas que tienen
// Worksheet_Change o Workbook_SheetChange; al terminarla (autoSave) se comparan y se dispara
// UN evento por hoja con Target = todas las celdas que cambiaron (pegar, borrar, rellenar, deshacer…).
// Los cambios hechos por las macros disparan sus eventos en el momento, desde el motor.
var vbaSombra = {}, vbaSombraProy = null;
function vbaSombraAntes() {
  if (vbaRun.corriendo) return;
  var p = vbaDatos() ? vbaProyectoDelLibro() : null;
  vbaSombra = {}; vbaSombraProy = p;
  if (!p) return;
  sheets.forEach(function (h) { if (p.hayEventoCambio(h)) vbaSombra[h] = Object.assign({}, sheetData[h] || {}); });
}
// Celdas sueltas → rectángulos (tramos por fila, unidos hacia abajo si tienen las mismas columnas)
function vbaAreasDeIds(ids) {
  var porFila = {};
  ids.forEach(function (k) { var r = filaDe(k), c = colDe(k); (porFila[r] = porFila[r] || []).push(c); });
  var tramos = [];
  Object.keys(porFila).map(Number).sort(function (a, b) { return a - b; }).forEach(function (r) {
    var cs = porFila[r].sort(function (a, b) { return a - b; }), ini = cs[0], ant = cs[0];
    for (var i = 1; i <= cs.length; i++) {
      if (i < cs.length && cs[i] === ant + 1) { ant = cs[i]; continue; }
      tramos.push({ r1: r, c1: ini, r2: r, c2: ant });
      if (i < cs.length) { ini = ant = cs[i]; }
    }
  });
  var areas = [];
  tramos.forEach(function (t) {
    var prev = areas.filter(function (a) { return a.c1 === t.c1 && a.c2 === t.c2 && a.r2 === t.r1 - 1; })[0];
    if (prev) prev.r2 = t.r2; else areas.push(t);
  });
  return areas.slice(0, 2000);
}
function vbaDetectarCambiosUsuario() {
  if (vbaRun.corriendo) return;
  if (vbaRun.sinDetectar) { vbaRun.sinDetectar = false; vbaSombraAntes(); return; }
  var hojas = Object.keys(vbaSombra); if (!hojas.length) return;
  var p = vbaProyectoDelLibro();
  if (!p || p !== vbaSombraProy) { vbaSombraAntes(); return; }
  var cola = [];
  hojas.forEach(function (h) {
    if (sheets.indexOf(h) === -1) return;
    var antes = vbaSombra[h], ahora = sheetData[h] || {}, ids = [], k;
    var txt = function (v) { return v === undefined || v === null ? '' : String(v); };
    for (k in antes) if (txt(ahora[k]) !== txt(antes[k])) ids.push(k);
    for (k in ahora) if (!(k in antes) && txt(ahora[k]) !== '') ids.push(k);
    vbaSombra[h] = Object.assign({}, ahora);
    ids = ids.filter(function (x) { return /^[A-Z]+\d+$/.test(x); });
    if (!ids.length || !p.excel.eventos) return;
    var areas = vbaAreasDeIds(ids);
    if (p.tieneEvento('Worksheet_Change', h)) cola.push(function () { return p.dispararRef('Worksheet_Change', h, [{ hoja: h, areas: areas }]); });
    if (p.tieneEvento('Workbook_SheetChange')) cola.push(function () { return p.dispararRef('Workbook_SheetChange', null, [{ hoja: h }, { hoja: h, areas: areas }]); });
  });
  if (cola.length) vbaColaEventos(cola);
}
// ── Guardar / imprimir ──
function vbaVerdad(v) { return v === true || (typeof v === 'number' && v !== 0) || (typeof v === 'string' && /^(true|verdadero|-1|1)$/i.test(v)); }
function vbaHayEventoLibro(ev) { var p = vbaDatos() ? vbaProyectoDelLibro() : null; return !!(p && p.excel.eventos && p.tieneEvento(ev)); }
// Workbook_BeforeSave(ByVal SaveAsUI As Boolean, Cancel As Boolean) → promesa de "¿cancelar?"
function vbaAntesDeGuardar(comoUI) {
  if (vbaRun.corriendo || !vbaHayEventoLibro('Workbook_BeforeSave')) return Promise.resolve(false);
  return vbaProyectoDelLibro().dispararRef('Workbook_BeforeSave', null, [!!comoUI, false])
    .then(function (r) { return !!(r && vbaVerdad(r[1])); }, function (e) { vbaMostrarError(e); return true; });
}
function vbaDespuesDeGuardar(ok) {
  if (vbaRun.corriendo || !vbaHayEventoLibro('Workbook_AfterSave')) return;
  vbaProyectoDelLibro().dispararRef('Workbook_AfterSave', null, [!!ok]).catch(vbaMostrarError);
}
// Workbook_BeforePrint(Cancel As Boolean)
function vbaAntesDeImprimir() {
  if (vbaRun.corriendo || !vbaHayEventoLibro('Workbook_BeforePrint')) return Promise.resolve(false);
  return vbaProyectoDelLibro().dispararRef('Workbook_BeforePrint', null, [false])
    .then(function (r) { return !!(r && vbaVerdad(r[0])); }, function (e) { vbaMostrarError(e); return true; });
}

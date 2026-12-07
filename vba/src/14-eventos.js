// ── Eventos de cambio provocados por el código (como en Excel) ──
// Cuando una macro escribe en celdas (Value, Formula, ClearContents, Copy Destination…), Excel dispara
// Worksheet_Change y Workbook_SheetChange EN ESE MOMENTO, salvo que Application.EnableEvents = False.
// Aquí se corren en línea con un Diferido, así el orden y el efecto de EnableEvents son los de Excel.
var CAMBIA_ASIG = { '': 1, value: 1, value2: 1, item: 1, cells: 1, formula: 1, formulalocal: 1, formula2: 1, formulaarray: 1, formular1c1: 1, formular1c1local: 1, formula2r1c1: 1 };
var CAMBIA_MET = { clear: 1, clearcontents: 1, 'delete': 1, insert: 1, pastespecial: 1, replace: 1, sort: 1, filldown: 1, fillright: 1, fillup: 1, fillleft: 1, removeduplicates: 1, texttocolumns: 1 };
var PROF_MAX_EVENTOS = 40;
(function () {
  var asig = Rango.prototype.asignar, obt = Rango.prototype.obtener;
  Rango.prototype.asignar = function (n, a, v, f) {
    var r = asig.call(this, n, a, v, f);
    if (r === NO_ENCONTRADO || !CAMBIA_ASIG[n]) return r;
    var t = this;
    if ((n === '' && a && a.length) || n === 'item' || n === 'cells') { try { t = this.item(v_(a[0]), a.length > 1 ? v_(a[1]) : undefined); } catch (e) { t = this; } }
    return t.eventoCambio(r);
  };
  Rango.prototype.obtener = function (n, a, nm, f) {
    var r = obt.call(this, n, a, nm, f);
    if (r === NO_ENCONTRADO || r instanceof Diferido) return r;
    if (CAMBIA_MET[n]) return this.eventoCambio(r);
    if (n === 'copy' || n === 'cut' || n === 'autofill') {
      var d = arg(a || [], nm || {}, 0, 'destination');
      if (d instanceof Rango) {
        if (n !== 'autofill') { var bo = this.limites(), bd = d.limites(); if (bd.r1 === bd.r2 && bd.c1 === bd.c2) d = new Rango(this.modelo, d.hoja, [{ r1: bd.r1, c1: bd.c1, r2: bd.r1 + bo.r2 - bo.r1, c2: bd.c1 + bo.c2 - bo.c1 }]); }
        return d.eventoCambio(r);
      }
    }
    return r;
  };
  Rango.prototype.eventoCambio = function (r) {
    var M = this.modelo, p = M && M.proy;
    if (!M || !M.eventos || !p || typeof p.hayEventoCambio !== 'function' || !p.hayEventoCambio(this.hoja)) return r;
    if (r instanceof Espera) return r;
    var hoja = this.hoja, areas = this.areas.map(function (x) { return { r1: x.r1, c1: x.c1, r2: x.r2, c2: x.c2 }; });
    return new Diferido((function* () { yield* p.eventosCambioGen(hoja, new Rango(M, hoja, areas)); return r; })());
  };
})();
Proyecto.prototype.hayEventoCambio = function (hoja) { return this.tieneEvento('Worksheet_Change', hoja) || this.tieneEvento('Workbook_SheetChange'); };
Proyecto.prototype.eventosCambioGen = function* (hoja, rango) {
  if (!this.excel.eventos) return;
  this.profEventos = (this.profEventos || 0) + 1;
  try {
    if (this.profEventos > PROF_MAX_EVENTOS) throw err(28, 'Espacio de pila insuficiente: Worksheet_Change se llama a sí mismo sin parar (usá Application.EnableEvents = False antes de escribir en la hoja)');
    var interp = this.interprete, inst = this.documentoDeHoja(hoja), p = inst && inst.info.ast && inst.info.ast.procs['worksheet_change'];
    if (p) yield* interp.llamarProc({ proc: p, inst: inst }, [{ v: rango }], interp.nuevoFrame(inst, null), {});
    if (!this.excel.eventos) return;
    var il = this.instanciaLibro(), q = il && il.info.ast && il.info.ast.procs['workbook_sheetchange'];
    if (q) yield* interp.llamarProc({ proc: q, inst: il }, [{ v: new Hoja(this.excel, hoja) }, { v: rango }], interp.nuevoFrame(il, null), {});
  } finally { this.profEventos--; }
};
// Evento con argumentos ByRef (Cancel…): devuelve los valores finales de los argumentos.
// args: valores de VBA o { rango: {hoja, r1, c1, r2, c2} } / { areas: [...], hoja } / { hoja }
Proyecto.prototype.dispararRef = function (evento, hoja, args) {
  var self = this;
  var cajas = (args || []).map(function (a) {
    var v = a;
    if (a && a.areas) v = new Rango(self.excel, a.hoja, a.areas.map(function (x) { return { r1: x.r1, c1: x.c1, r2: x.r2, c2: x.c2 }; }));
    else if (a && a.rango) v = self.excel.rango(a.rango.hoja, a.rango.r1, a.rango.c1, a.rango.r2, a.rango.c2);
    else if (a && a.hoja && Object.keys(a).length === 1) v = new Hoja(self.excel, a.hoja);
    var slot = new Slot(v, typeof v === 'boolean' ? 'boolean' : null);
    return { v: v, slot: slot }; // slot: así los argumentos ByRef (Cancel) vuelven con el valor que dejó el evento
  });
  if (!this.excel.eventos) return Promise.resolve(null);
  var inst = hoja ? this.documentoDeHoja(hoja) : this.instanciaLibro();
  var p = inst && inst.info.ast && inst.info.ast.procs[evento.toLowerCase()];
  if (!p) return Promise.resolve(null);
  return this.correr({ proc: p, inst: inst }, cajas).then(function () { return cajas.map(function (c) { return v_(c.slot.v); }); });
};

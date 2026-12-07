// ════════════════════════════════════════════════════════════════
// 5) INTÉRPRETE
// Cada evaluación es un generador: cuando algo tiene que esperar al usuario
// (MsgBox, InputBox) se "cede" una Espera con la promesa, y quien corre la
// macro la espera y sigue. Así la misma ejecución sirve tanto para macros
// (asíncronas) como para funciones de celda (síncronas, sin cuadros).
// ════════════════════════════════════════════════════════════════
function Espera(promesa, valorSincrono) { this.promesa = promesa; this.sincrono = valorSincrono; }
var PAUSA = { pausa: true };
function Slot(v, tipo) { this.v = v === undefined ? VACIO : v; this.tipo = tipo || null; }
function SaltoGoto(etiqueta) { this.etiqueta = etiqueta; }
function SaltoReanudar(indice) { this.indice = indice; }
function SalidaProc() {}
function SalidaBucle(que) { this.que = que; }
function FinPrograma() {}
function Cancelado() { this.message = 'La macro se detuvo'; }
function esSenalControl(e) { return e instanceof SaltoGoto || e instanceof SaltoReanudar || e instanceof SalidaProc || e instanceof SalidaBucle || e instanceof FinPrograma || e instanceof Cancelado; }
function anotarError(e, s, f) {
  var ev = aErrorVBA(e);
  if (ev.linea === undefined) {
    ev.linea = s && s.linea !== undefined ? s.linea : null;
    ev.modulo = f && f.inst && f.inst.info ? f.inst.info.nombre : null;
    ev.proc = f && f.proc ? f.proc.nombre : null;
  }
  return ev;
}
function aErrorVBA(e) {
  if (e instanceof ErrorVBA) return e;
  if (e && e.esSintaxis) return new ErrorVBA(-1, e.message);
  return new ErrorVBA(1004, (e && e.message) || String(e));
}
// Referencia a un módulo usada como calificador: Module1.Foo
function RefModulo(inst) { this.inst = inst; this.tipoNombre = inst.info.nombre; }
// Instancia de un Type definido por el usuario
function InstTipo(def) { this.def = def; this.campos = {}; this.tipoNombre = def.nombre; }
InstTipo.prototype.copiar = function () {
  var c = new InstTipo(this.def);
  for (var k in this.campos) { var v = this.campos[k]; c.campos[k] = v instanceof ArregloVBA || v instanceof InstTipo ? v.copiar() : v; }
  return c;
};
function copiarValor(v) { return v instanceof ArregloVBA || v instanceof InstTipo ? v.copiar() : v; }

function Interprete(proyecto) {
  this.proy = proyecto;
  this.pasos = 0;
  this.profundidad = 0;
  this.cancelado = false;
  this.err = { numero: 0, descripcion: '', fuente: '' };
  this.modoSincrono = false;
}
Interprete.prototype = {
  // ── Pasos / bucles infinitos ──
  contar: function () {
    if (this.cancelado) throw new Cancelado();
    if (++this.pasos > CONFIG.limitePasos) throw err(28, 'La macro hizo demasiadas operaciones (¿un bucle sin fin?). Se detuvo por seguridad.');
    return (this.pasos & 4095) === 0;
  },
  // ── Variables ──
  buscarSlot: function (n, f) {
    if (f.vars[n]) return f.vars[n];
    if (f.inst.vars[n]) return f.inst.vars[n];
    var g = this.proy.globales[n];
    if (g) return g;
    return null;
  },
  buscarProc: function (n, f, tipo) {
    var mod = f.inst.info.ast;
    if (mod) {
      var p = mod.procs[n + (tipo ? '|' + tipo : '')] || (!tipo ? (mod.procs[n] || mod.procs[n + '|propget']) : null);
      if (p) return { proc: p, inst: f.inst };
    }
    var g = this.proy.procsGlobales[n + (tipo ? '|' + tipo : '')] || (!tipo ? (this.proy.procsGlobales[n] || this.proy.procsGlobales[n + '|propget']) : null);
    return g || null;
  },
  nuevoFrame: function (inst, proc) {
    return { inst: inst, proc: proc, vars: Object.create(null), withs: [], onError: null, manejando: false, puntoError: null, indiceTop: 0, cuerpoTop: null, me: inst.me, hojaDoc: inst.hojaDoc || null };
  },
  // ── Expresiones ──
  evaluar: function* (e, f) {
    switch (e.k) {
      case 'lit': return e.v;
      case 'fecha': { var fd = fechaDeTexto(e.v, true); if (!fd) throw err(13); return fd; }
      case 'paren': return yield* this.evaluar(e.a, f);
      case 'id': return yield* this.evaluarId(e.nombre, f, e);
      case 'corchete': {
        var mod = this.proy.excel;
        return mod.evaluar(e.texto, mod.hojaDeContexto(f));
      }
      case 'miembro': {
        var obj = e.obj ? yield* this.evaluar(e.obj, f) : this.objetoWith(f);
        return yield* this.obtenerMiembro(obj, e.nombre, [], {}, f);
      }
      case 'bang': {
        var ob = e.obj ? yield* this.evaluar(e.obj, f) : this.objetoWith(f);
        return yield* this.aplicarArgs(ob, [e.nombre], {}, f);
      }
      case 'llamar': return yield* this.evaluarLlamada(e, f, false);
      case 'new': return yield* this.crearObjeto(e.clase, f);
      case 'typeof': {
        var o = yield* this.evaluar(e.expr, f);
        if (!esObjeto(o)) return false;
        var tn = nombreTipo(o).toLowerCase();
        return tn === e.tipo || e.tipo === 'object' || (e.tipo === 'range' && tn === 'range') || (e.tipo === 'control' && !!o.esControlMSForms) || (e.tipo === 'userform' && !!o.esFormulario);
      }
      case 'un': {
        var a = yield* this.evaluar(e.a, f);
        return operarUnario(e.op, v_(a));
      }
      case 'bin': {
        if (e.op === 'IS') {
          var ia = yield* this.evaluar(e.a, f), ib = yield* this.evaluar(e.b, f);
          return mismoObjeto(ia, ib);
        }
        var va = v_(yield* this.evaluar(e.a, f)), vb = v_(yield* this.evaluar(e.b, f));
        return operar(e.op, va, vb, f.inst.info.ast && f.inst.info.ast.comparacionTexto);
      }
    }
    throw err(5, 'Expresión desconocida');
  },
  objetoWith: function (f) {
    if (!f.withs.length) throw err(91, 'Se usó ".algo" fuera de un bloque With');
    return f.withs[f.withs.length - 1];
  },
  evaluarId: function* (nombre, f) {
    var n = nombre.toLowerCase();
    var s = this.buscarSlot(n, f);
    if (s) {
      if (s.autoNuevo && s.v === null) s.v = yield* this.crearObjeto(s.autoNuevo, f);
      return s.v;
    }
    if (n === 'me') { if (f.me === undefined || f.me === null) throw err(91, '"Me" solo se puede usar en módulos de clase, de hoja o ThisWorkbook'); return f.me; }
    var pr = this.buscarProc(n, f);
    if (pr) return yield* this.llamarProc(pr, [], f);
    var r = yield* this.resolverGlobal(n, [], {}, f, true);
    if (r !== NO_ENCONTRADO) return r;
    if (f.inst.info.ast && f.inst.info.ast.opcionExplicita) throw err(-1, 'Variable no definida: ' + nombre);
    f.vars[n] = new Slot(VACIO);
    return VACIO;
  },
  // Módulos, nombres de código de hojas, enumeraciones, constantes, funciones de VBA y objetos de Excel
  resolverGlobal: function* (n, args, nombrados, f, soloNombre) {
    var p = this.proy;
    // Dentro del código de un formulario: sus controles y sus propiedades sin "Me."
    var fm = f && f.inst && f.inst.form;
    if (fm) {
      var cf = fm.control(n);
      if (cf) return args.length || Object.keys(nombrados).length ? yield* this.aplicarArgs(cf, args, nombrados, f) : cf;
      if (OF_IMPLICITOS[n] && !(args.length && OF_SOLO_SIN_ARGS[n])) {
        var rf = fm.obtener(n, args, nombrados, f);
        if (rf instanceof Diferido) rf = yield* rf.gen; else if (rf instanceof Espera) rf = yield rf;
        if (rf !== NO_ENCONTRADO) return rf;
      }
    }
    // Formularios: UserForm1 sin New es la instancia por defecto
    if (p.clases[n] && p.clases[n].info.tipo === 'formulario') {
      var uf = yield* p.formularioPredeterminado(n);
      return soloNombre || (!args.length && !Object.keys(nombrados).length) ? uf : yield* this.aplicarArgs(uf, args, nombrados, f);
    }
    if (p.instancias[n] && soloNombre) {
      var inst = p.instancias[n];
      if (inst.info.tipo === 'documento') return this.proy.objetoDeDocumento(inst);
      return new RefModulo(inst);
    }
    if (soloNombre && p.miembrosEnum[n] !== undefined) return p.miembrosEnum[n];
    if (soloNombre && p.enums[n]) return p.enums[n];
    if (soloNombre && CONSTANTES[n] !== undefined) return CONSTANTES[n];
    var b = BIBLIOTECA[n];
    if (b) {
      var res = b.call(this, args, nombrados, f);
      if (res instanceof Diferido) res = yield* res.gen;
      else if (res instanceof Espera) res = yield res;
      return res;
    }
    if (p.excel) {
      var r = p.excel.global(n, args, nombrados, f);
      if (r !== NO_ENCONTRADO) { if (r instanceof Diferido) r = yield* r.gen; else if (r instanceof Espera) r = yield r; return r; }
    }
    return NO_ENCONTRADO;
  },
  evaluarArgs: function* (lista, f, conSlots) {
    var args = [], nombrados = {};
    for (var i = 0; i < lista.length; i++) {
      var a = lista[i];
      if (!a) { args.push(conSlots ? { v: FALTANTE } : FALTANTE); continue; }
      var v, slot = null;
      if (conSlots && a.expr.k === 'id' && !a.nombre) {
        slot = this.buscarSlot(a.expr.nombre.toLowerCase(), f);
      }
      if (slot) v = slot.v; else v = yield* this.evaluar(a.expr, f);
      if (a.nombre) nombrados[a.nombre] = conSlots ? { v: v, slot: slot } : v;
      else args.push(conSlots ? { v: v, slot: slot } : v);
    }
    return { args: args, nombrados: nombrados };
  },
  evaluarLlamada: function* (e, f) {
    var fn = e.fn;
    if (fn.k === 'id') {
      var n = fn.nombre.toLowerCase();
      var s = this.buscarSlot(n, f);
      // Dentro de "Function Foo", Foo(x) es una llamada recursiva (salvo que Foo devuelva un arreglo)
      var recursiva = s && f.proc && f.proc.nombre.toLowerCase() === n && f.vars[n] === s && !(s.v instanceof ArregloVBA);
      if (s && !recursiva) {
        var ea = yield* this.evaluarArgs(e.args, f, false);
        if (s.autoNuevo && s.v === null) s.v = yield* this.crearObjeto(s.autoNuevo, f);
        return yield* this.aplicarArgs(s.v, ea.args, ea.nombrados, f);
      }
      var pr = this.buscarProc(n, f);
      if (pr) {
        var eaP = yield* this.evaluarArgs(e.args, f, true);
        return yield* this.llamarProc(pr, eaP.args, f, eaP.nombrados);
      }
      var eaG = yield* this.evaluarArgs(e.args, f, false);
      var r = yield* this.resolverGlobal(n, eaG.args, eaG.nombrados, f, false);
      if (r !== NO_ENCONTRADO) return r;
      // Nombre de módulo/hoja/constante seguido de (x): se evalúa y se indexa
      var r2 = yield* this.resolverGlobal(n, [], {}, f, true);
      if (r2 !== NO_ENCONTRADO) return yield* this.aplicarArgs(r2, eaG.args, eaG.nombrados, f);
      throw err(35, 'Sub o Function no definida: ' + fn.nombre);
    }
    if (fn.k === 'miembro') {
      var obj = fn.obj ? yield* this.evaluar(fn.obj, f) : this.objetoWith(f);
      if (obj instanceof RefModulo || (esObjeto(obj) && obj.__inst)) {
        var eaM = yield* this.evaluarArgs(e.args, f, true);
        return yield* this.obtenerMiembro(obj, fn.nombre, eaM.args, eaM.nombrados, f, true);
      }
      var eaO = yield* this.evaluarArgs(e.args, f, false);
      return yield* this.obtenerMiembro(obj, fn.nombre, eaO.args, eaO.nombrados, f);
    }
    var base = yield* this.evaluar(fn, f);
    var eaB = yield* this.evaluarArgs(e.args, f, false);
    return yield* this.aplicarArgs(base, eaB.args, eaB.nombrados, f);
  },
  // valor(args): índice de arreglo o miembro por defecto del objeto
  aplicarArgs: function* (v, args, nombrados, f) {
    if (!args.length && !Object.keys(nombrados).length) return v;
    if (v instanceof ArregloVBA) return v.obtener(args.map(v_));
    if (v === null) throw err(91);
    if (esObjeto(v)) return yield* this.obtenerMiembro(v, '', args, nombrados, f);
    if (typeof v === 'string' && args.length) throw err(13, 'No coinciden los tipos: se usó un texto como si fuera un arreglo');
    throw err(13);
  },
  obtenerMiembro: function* (obj, nombre, args, nombrados, f, conSlots) {
    var n = nombre.toLowerCase();
    var sinSlots = function (l) { return conSlots ? l.map(function (a) { return a.v; }) : l; };
    var nomSinSlots = function (o) { if (!conSlots) return o; var r = {}; for (var k in o) r[k] = o[k].v; return r; };
    if (obj === null || obj === VACIO || obj === undefined) throw err(91, 'Variable de objeto no establecida (se usó .' + nombre + ' sobre Nothing)');
    if (obj instanceof RefModulo) {
      var inst = obj.inst, p = inst.info.ast.procs[n] || inst.info.ast.procs[n + '|propget'];
      if (p) return yield* this.llamarProc({ proc: p, inst: inst }, conSlots ? args : args.map(function (v) { return { v: v }; }), f, conSlots ? nombrados : envolverNombrados(nombrados));
      if (inst.vars[n]) return yield* this.aplicarArgs(inst.vars[n].v, sinSlots(args), nomSinSlots(nombrados), f);
      throw err(438, 'El módulo ' + inst.info.nombre + ' no tiene "' + nombre + '"');
    }
    if (obj.__inst) { // instancia de clase del usuario
      var ci = obj.__inst, pc = ci.info.ast.procs[n + '|propget'] || ci.info.ast.procs[n];
      if (pc && pc.tipo !== 'proplet' && pc.tipo !== 'propset') {
        var ax = conSlots ? args : args.map(function (v) { return { v: v }; });
        if (pc.params.length === 0 && ax.length) {
          var rv = yield* this.llamarProc({ proc: pc, inst: ci }, [], f, {});
          return yield* this.aplicarArgs(rv, sinSlots(args), {}, f);
        }
        return yield* this.llamarProc({ proc: pc, inst: ci }, ax, f, conSlots ? nombrados : envolverNombrados(nombrados));
      }
      if (ci.vars[n] && ci.vars[n].publico) return yield* this.aplicarArgs(ci.vars[n].v, sinSlots(args), nomSinSlots(nombrados), f);
      if (typeof obj.obtener === 'function') { // UserForm: Show, Hide, Caption, controles…
        var rfo = obj.obtener(n, sinSlots(args), nomSinSlots(nombrados), f);
        if (rfo instanceof Diferido) rfo = yield* rfo.gen; else if (rfo instanceof Espera) rfo = yield rfo;
        if (rfo !== NO_ENCONTRADO) return rfo;
      }
      if (n === '' ) throw err(438, 'La clase ' + ci.info.nombre + ' no tiene un miembro predeterminado');
      throw err(438, 'La clase ' + ci.info.nombre + ' no tiene "' + nombre + '"');
    }
    if (obj instanceof InstTipo) {
      if (!(n in obj.campos)) throw err(438, 'El tipo ' + obj.def.nombre + ' no tiene el campo "' + nombre + '"');
      return yield* this.aplicarArgs(obj.campos[n], sinSlots(args), {}, f);
    }
    if (!esObjeto(obj)) {
      if (n === '' && obj instanceof ArregloVBA) return obj.obtener(sinSlots(args));
      throw err(424, 'Se requiere un objeto para usar .' + nombre);
    }
    // Procedimientos escritos en el módulo de una hoja: Hoja1.MiMacro
    var doc = obj.moduloDocumento && obj.moduloDocumento();
    if (doc && doc.info.ast) {
      var pd = doc.info.ast.procs[n] || doc.info.ast.procs[n + '|propget'];
      if (pd) return yield* this.llamarProc({ proc: pd, inst: doc }, conSlots ? args : args.map(function (v) { return { v: v }; }), f, conSlots ? nombrados : envolverNombrados(nombrados));
      if (doc.vars[n] && doc.vars[n].publico) return doc.vars[n].v;
    }
    if (typeof obj.obtener !== 'function') throw err(438);
    var r = obj.obtener(n, sinSlots(args), nomSinSlots(nombrados), f);
    if (r instanceof Diferido) r = yield* r.gen;
    else if (r instanceof Espera) r = yield r;
    if (r === NO_ENCONTRADO) throw err(438, 'El objeto ' + nombreTipo(obj) + ' no admite la propiedad o método "' + nombre + '"');
    return r;
  },
  asignarMiembro: function* (obj, nombre, args, valor, esSet, f) {
    var n = nombre.toLowerCase();
    if (obj === null || obj === VACIO || obj === undefined) throw err(91);
    if (obj instanceof RefModulo) {
      var inst = obj.inst, pl = inst.info.ast.procs[n + (esSet ? '|propset' : '|proplet')] || inst.info.ast.procs[n + '|proplet'];
      if (pl) { yield* this.llamarProc({ proc: pl, inst: inst }, args.map(function (v) { return { v: v }; }).concat([{ v: valor }]), f, {}); return; }
      if (inst.vars[n]) { this.asignarSlot(inst.vars[n], valor, esSet); return; }
      throw err(438);
    }
    if (obj.__inst) {
      var ci = obj.__inst, pc = ci.info.ast.procs[n + (esSet ? '|propset' : '|proplet')] || ci.info.ast.procs[n + '|proplet'] || ci.info.ast.procs[n + '|propset'];
      if (pc) { yield* this.llamarProc({ proc: pc, inst: ci }, args.map(function (v) { return { v: v }; }).concat([{ v: valor }]), f, {}); return; }
      if (ci.vars[n] && ci.vars[n].publico) {
        if (args.length) { var actual = ci.vars[n].v; if (actual instanceof ArregloVBA) { actual.poner(args.map(v_), esSet ? valor : copiarValor(v_(valor))); return; } }
        this.asignarSlot(ci.vars[n], valor, esSet); return;
      }
      if (typeof obj.asignar === 'function') {
        var rfa = obj.asignar(n, args, esSet ? valor : v_(valor), f);
        if (rfa instanceof Diferido) { yield* rfa.gen; return; }
        if (rfa instanceof Espera) { yield rfa; return; }
        if (rfa !== NO_ENCONTRADO) return;
      }
      throw err(438, 'La clase ' + ci.info.nombre + ' no tiene la propiedad "' + nombre + '"');
    }
    if (obj instanceof InstTipo) {
      if (!(n in obj.campos)) throw err(438);
      if (args.length && obj.campos[n] instanceof ArregloVBA) { obj.campos[n].poner(args.map(v_), esSet ? valor : copiarValor(v_(valor))); return; }
      var tipoCampo = obj.def.tiposCampos[n];
      obj.campos[n] = esSet ? valor : convertirATipo(copiarValor(v_(valor)), tipoCampo);
      return;
    }
    if (!esObjeto(obj) || typeof obj.asignar !== 'function') throw err(424);
    var r = obj.asignar(n, args, esSet ? valor : v_(valor), f);
    if (r instanceof Diferido) { yield* r.gen; return; }
    if (r instanceof Espera) yield r;
    if (r === NO_ENCONTRADO) throw err(438, 'No se puede asignar la propiedad "' + nombre + '" de ' + nombreTipo(obj));
  },
  asignarSlot: function (slot, valor, esSet) {
    if (slot.constante) throw err(-1, 'No se puede asignar un valor a una constante');
    if (esSet) {
      if (valor !== null && !esObjeto(valor) && !(valor instanceof RefModulo)) throw err(424, 'Se requiere un objeto: Set solo asigna objetos');
      if (slot.withEvents) { // WithEvents: los eventos del objeto llegan a <variable>_<Evento>
        if (slot.v && slot.v.quitarOyente) slot.v.quitarOyente(slot.withEvents.inst, slot.withEvents.nombre);
        if (valor && valor.agregarOyente) valor.agregarOyente(slot.withEvents.inst, slot.withEvents.nombre);
      }
      slot.v = valor; return;
    }
    if (esObjeto(valor) && !(valor instanceof InstTipo)) valor = valorPorDefecto(valor);
    if (slot.v instanceof ArregloVBA && slot.v.fijo) throw err(10, 'No se puede asignar a una matriz de tamaño fijo');
    slot.v = convertirATipo(copiarValor(valor), slot.tipo);
  },
  // Asigna "destino = valor" (o "Set destino = valor")
  asignar: function* (destino, valor, esSet, f) {
    if (destino.k === 'id') {
      var n = destino.nombre.toLowerCase();
      var s = this.buscarSlot(n, f);
      if (s) {
        if (!esSet && esObjeto(s.v) && s.v !== null && !s.tipo && !(s.v instanceof InstTipo) && typeof s.v.asignar === 'function' && s.objetoFijo) { yield* this.asignarMiembro(s.v, '', [], valor, false, f); return; }
        this.asignarSlot(s, valor, esSet); return;
      }
      var pl = this.buscarProc(n, f, esSet ? 'propset' : 'proplet') || this.buscarProc(n, f, 'proplet');
      if (pl) { yield* this.llamarProc(pl, [{ v: valor }], f, {}); return; }
      // En un formulario: TextBox1 = "x", Caption = "Título"
      var fmA = f.inst && f.inst.form;
      if (fmA) {
        var cA = fmA.control(n);
        if (cA) { yield* this.asignarMiembro(cA, '', [], valor, esSet, f); return; }
        if (OF_IMPLICITOS[n]) { var ra = fmA.asignar(n, [], esSet ? valor : v_(valor), f); if (ra instanceof Diferido) { yield* ra.gen; return; } if (ra !== NO_ENCONTRADO) return; }
      }
      // ActiveCell = 5, Selection = "x": propiedad por defecto de un objeto global
      var g = yield* this.resolverGlobal(n, [], {}, f, true);
      if (g !== NO_ENCONTRADO && esObjeto(g) && !esSet) { yield* this.asignarMiembro(g, '', [], valor, false, f); return; }
      if (f.inst.info.ast && f.inst.info.ast.opcionExplicita) throw err(-1, 'Variable no definida: ' + destino.nombre);
      var ns = f.vars[n] = new Slot(VACIO);
      this.asignarSlot(ns, valor, esSet);
      return;
    }
    if (destino.k === 'miembro') {
      var obj = destino.obj ? yield* this.evaluar(destino.obj, f) : this.objetoWith(f);
      yield* this.asignarMiembro(obj, destino.nombre, [], valor, esSet, f);
      return;
    }
    if (destino.k === 'bang') {
      var ob = destino.obj ? yield* this.evaluar(destino.obj, f) : this.objetoWith(f);
      yield* this.asignarMiembro(ob, '', [destino.nombre], valor, esSet, f);
      return;
    }
    if (destino.k === 'llamar') {
      var fn = destino.fn, ea = yield* this.evaluarArgs(destino.args, f, false), args = ea.args.map(v_);
      if (fn.k === 'id') {
        var nn = fn.nombre.toLowerCase(), sl = this.buscarSlot(nn, f);
        if (sl) {
          if (sl.v instanceof ArregloVBA) {
            var actual = sl.v.obtener(args);
            if (actual instanceof InstTipo && !esSet) { sl.v.poner(args, copiarValor(v_(valor))); return; }
            sl.v.poner(args, esSet ? valor : convertirATipo(copiarValor(v_(valor)), sl.v.tipoElem || null));
            return;
          }
          if (esObjeto(sl.v)) { yield* this.asignarMiembro(sl.v, '', ea.args, valor, esSet, f); return; }
          throw err(13, '"' + fn.nombre + '" no es un arreglo');
        }
        var plA = this.buscarProc(nn, f, esSet ? 'propset' : 'proplet') || this.buscarProc(nn, f, 'proplet');
        if (plA) { yield* this.llamarProc(plA, ea.args.map(function (v) { return { v: v }; }).concat([{ v: valor }]), f, {}); return; }
        // Range("A1") = 5, Cells(1, 1) = "x"
        var obj2 = yield* this.evaluarLlamada(destino, f);
        if (esObjeto(obj2)) { yield* this.asignarMiembro(obj2, '', [], valor, esSet, f); return; }
        throw err(424);
      }
      if (fn.k === 'miembro') {
        var base = fn.obj ? yield* this.evaluar(fn.obj, f) : this.objetoWith(f);
        // Propiedad con argumentos (dic.Item("k") = v, obj.Lista(2) = x) o miembro por defecto del resultado (ws.Cells(1, 1) = 5)
        if (base && base.__inst) {
          var ci = base.__inst, n2 = fn.nombre.toLowerCase();
          if (ci.info.ast.procs[n2 + '|proplet'] || ci.info.ast.procs[n2 + '|propset']) { yield* this.asignarMiembro(base, fn.nombre, ea.args, valor, esSet, f); return; }
          if (ci.vars[n2] && ci.vars[n2].v instanceof ArregloVBA) { yield* this.asignarMiembro(base, fn.nombre, args, valor, esSet, f); return; }
        }
        if (base instanceof InstTipo && base.campos[fn.nombre.toLowerCase()] instanceof ArregloVBA) { yield* this.asignarMiembro(base, fn.nombre, args, valor, esSet, f); return; }
        if (base instanceof RefModulo) {
          var vm = base.inst.vars[fn.nombre.toLowerCase()];
          if (vm && vm.v instanceof ArregloVBA) { vm.v.poner(args, copiarValor(v_(valor))); return; }
        }
        if (esObjeto(base) && typeof base.asignar === 'function' && base.asignaConArgs && base.asignaConArgs(fn.nombre.toLowerCase())) {
          var rr = base.asignar(fn.nombre.toLowerCase(), ea.args, esSet ? valor : v_(valor), f);
          if (rr instanceof Diferido) { yield* rr.gen; return; }
          if (rr instanceof Espera) yield rr;
          if (rr !== NO_ENCONTRADO) return;
        }
        var res = yield* this.obtenerMiembro(base, fn.nombre, ea.args, ea.nombrados, f);
        if (res instanceof ArregloVBA) throw err(13);
        yield* this.asignarMiembro(res, '', [], valor, esSet, f);
        return;
      }
      var b2 = yield* this.evaluar(fn, f);
      if (b2 instanceof ArregloVBA) { b2.poner(args, copiarValor(v_(valor))); return; }
      yield* this.asignarMiembro(b2, '', ea.args, valor, esSet, f);
      return;
    }
    throw err(-1, 'No se puede asignar a esta expresión');
  },
  crearObjeto: function* (clase, f) {
    var c = this.proy.clases[clase];
    if (c && c.info.tipo === 'formulario') return yield* this.proy.crearFormulario(c);
    if (c) {
      var inst = this.proy.crearInstancia(c.info);
      var obj = { __inst: inst, tipoNombre: c.nombre };
      inst.me = obj;
      this.proy.iniciarVariablesModulo(inst, false);
      var ini = c.ast.procs['class_initialize'];
      if (ini) yield* this.llamarProc({ proc: ini, inst: inst }, [], f, {});
      return obj;
    }
    var t = this.proy.tipos[clase];
    if (t) return this.proy.crearTipo(t);
    var o = crearObjetoIncorporado(clase, this);
    if (o) return o;
    throw err(429, 'No se puede crear un objeto "' + clase + '"');
  },
  // ── Procedimientos ──
  llamarProc: function* (ref, args, fLlamador, nombrados) {
    var proc = ref.proc;
    if (proc.api) throw err(32809, 'La macro usa "' + proc.nombre + '", una función de Windows (Declare). Eso solo existe en Excel para Windows y no se puede ejecutar aquí.');
    if (++this.profundidad > 800) { this.profundidad = 0; throw err(28, 'Demasiadas llamadas anidadas (¿recursión sin fin?)'); }
    var f = this.nuevoFrame(ref.inst, proc);
    try {
      nombrados = nombrados || {};
      var nPos = 0;
      for (var i = 0; i < proc.params.length; i++) {
        var p = proc.params[i], pn = p.nombre.toLowerCase();
        if (p.paramarray) {
          var resto = args.slice(i).map(function (a) { return a.v; });
          f.vars[pn] = new Slot(arregloDeLista(resto, 0));
          nPos = args.length;
          break;
        }
        var a = i < args.length ? args[i] : nombrados[pn];
        nPos++;
        if (!a || a.v === FALTANTE) {
          if (!p.opcional) throw err(449, 'Falta el argumento "' + p.nombre + '" al llamar a ' + proc.nombre);
          var def = p.def ? yield* this.evaluar(p.def, f) : (p.tipo && TIPOS_SIMPLES[p.tipo.nombre] && p.tipo.nombre !== 'variant' ? valorInicialDeTipo(p.tipo) : FALTANTE);
          f.vars[pn] = new Slot(def === FALTANTE ? def : convertirATipo(def, p.tipo && p.tipo.nombre), p.tipo && TIPOS_SIMPLES[p.tipo.nombre] ? p.tipo.nombre : null);
          continue;
        }
        var tipoP = p.tipo && TIPOS_SIMPLES[p.tipo.nombre] && p.tipo.nombre !== 'variant' ? p.tipo.nombre : null;
        if (!p.byval && a.slot && !(tipoP && a.slot.tipo !== tipoP && !(a.slot.v instanceof ArregloVBA))) { f.vars[pn] = a.slot; continue; }
        var v = a.v;
        if (tipoP && !p.esArreglo) { if (esObjeto(v)) v = valorPorDefecto(v); v = convertirATipo(v, tipoP); }
        else if (p.byval) v = copiarValor(v);
        f.vars[pn] = new Slot(v, p.esArreglo ? null : tipoP);
        if (v && v.retorno) f.vars[pn].objetoFijo = true; // Cancel As MSForms.ReturnBoolean: "Cancel = True" cambia su valor
      }
      if (args.length > nPos && !proc.params.some(function (p) { return p.paramarray; })) throw err(450, 'Se pasaron demasiados argumentos a ' + proc.nombre);
      if (proc.tipo === 'function' || proc.tipo === 'propget') {
        var tr = proc.tipoRet;
        f.vars[proc.nombre.toLowerCase()] = new Slot(tr && TIPOS_SIMPLES[tr.nombre] ? valorInicialDeTipo(tr) : (tr && tr.nombre !== 'variant' && !this.proy.tipos[tr.nombre] ? null : VACIO), tr && TIPOS_SIMPLES[tr.nombre] && tr.nombre !== 'variant' ? tr.nombre : null);
        if (tr && this.proy.tipos[tr.nombre]) f.vars[proc.nombre.toLowerCase()].v = this.proy.crearTipo(this.proy.tipos[tr.nombre]);
      }
      f.cuerpoTop = proc.cuerpo;
      try { yield* this.ejecutarBloque(proc.cuerpo, f); }
      catch (e) {
        if (e instanceof SalidaProc) {}
        else if (e instanceof SaltoGoto) throw err(-1, 'No existe la etiqueta "' + e.etiqueta + '" en ' + proc.nombre);
        else throw e;
      }
      if (proc.tipo === 'function' || proc.tipo === 'propget') return f.vars[proc.nombre.toLowerCase()].v;
      return VACIO;
    } finally { this.profundidad--; }
  },
  // ── Sentencias ──
  ejecutarBloque: function* (lista, f) {
    var i = 0, esTop = lista === f.cuerpoTop;
    while (i < lista.length) {
      if (esTop) f.indiceTop = i;
      try {
        if (this.contar()) yield PAUSA;
        yield* this.ejecutar(lista[i], f);
        i++;
      } catch (e) {
        if (e instanceof SaltoGoto) {
          var idx = indiceEtiqueta(lista, e.etiqueta);
          if (idx >= 0) { i = idx + 1; continue; }
          throw e;
        }
        if (e instanceof SaltoReanudar && esTop) { i = e.indice; continue; }
        if (esSenalControl(e)) throw e;
        // Error en tiempo de ejecución (se anota dónde ocurrió, para mostrar módulo y línea)
        if (!f.onError || f.manejando) throw anotarError(e, lista[i], f);
        var ev = aErrorVBA(e);
        this.err = { numero: ev.numero, descripcion: ev.descripcion, fuente: this.proy.nombreProyecto || 'VBAProject' };
        if (f.onError === 'siguiente') { i++; continue; }
        f.manejando = true;
        f.puntoError = { esTop: esTop, i: i, top: f.indiceTop };
        var idx2 = indiceEtiqueta(lista, f.onError.etiqueta);
        if (idx2 >= 0) { i = idx2 + 1; continue; }
        throw new SaltoGoto(f.onError.etiqueta);
      }
    }
  },
  ejecutar: function* (s, f) {
    switch (s.k) {
      case 'nada': case 'etiqueta': return;
      case 'asig': {
        var v = yield* this.evaluar(s.valor, f);
        yield* this.asignar(s.destino, v, s.set, f);
        return;
      }
      case 'llamada': {
        var e = s.expr;
        // "MiSub" o "MiSub a, b": llamada a procedimiento (aunque sea Function, se descarta el resultado)
        if (e.fn.k === 'id') {
          var n = e.fn.nombre.toLowerCase();
          var pr = this.buscarProc(n, f);
          if (pr && !this.buscarSlot(n, f)) {
            var ea = yield* this.evaluarArgs(e.args, f, true);
            yield* this.llamarProc(pr, ea.args, f, ea.nombrados);
            return;
          }
        }
        var r = yield* this.evaluarLlamada(e, f);
        if (r instanceof Espera) yield r;
        return;
      }
      case 'dim': return yield* this.declarar(s, f, false);
      case 'const': {
        for (var ci = 0; ci < s.items.length; ci++) {
          var it = s.items[ci], sl = new Slot(yield* this.evaluar(it.expr, f));
          sl.constante = true;
          f.vars[it.nombre.toLowerCase()] = sl;
        }
        return;
      }
      case 'redim': {
        for (var ri = 0; ri < s.items.length; ri++) {
          var item = s.items[ri], lim = yield* this.limites(item.dims, f);
          if (item.destino.k === 'id') {
            var nm = item.destino.nombre.toLowerCase(), slot = this.buscarSlot(nm, f);
            if (!slot) { slot = f.vars[nm] = new Slot(VACIO); }
            var tipoE = item.tipo ? item.tipo.nombre : (slot.v instanceof ArregloVBA ? slot.v.tipoElem : null);
            if (slot.v instanceof ArregloVBA && slot.v.fijo) throw err(10);
            if (s.preserve && slot.v instanceof ArregloVBA) slot.v.redimensionar(lim, true);
            else { slot.v = this.nuevoArreglo(lim, item.tipo || (tipoE ? { nombre: tipoE } : null)); }
          } else {
            var arr = yield* this.evaluar(item.destino, f);
            if (arr instanceof ArregloVBA) arr.redimensionar(lim, s.preserve);
            else {
              var nuevo = this.nuevoArreglo(lim, item.tipo);
              yield* this.asignar(item.destino, nuevo, false, f);
            }
          }
        }
        return;
      }
      case 'if': {
        for (var k = 0; k < s.ramas.length; k++) {
          var c = v_(yield* this.evaluar(s.ramas[k].cond, f));
          if (c !== NULO && aBooleano(c)) { yield* this.ejecutarBloque(s.ramas[k].cuerpo, f); return; }
        }
        if (s.sino) yield* this.ejecutarBloque(s.sino, f);
        return;
      }
      case 'select': {
        var val = v_(yield* this.evaluar(s.expr, f)), txt = f.inst.info.ast && f.inst.info.ast.comparacionTexto;
        for (var ca = 0; ca < s.casos.length; ca++) {
          var caso = s.casos[ca];
          for (var cc = 0; cc < caso.conds.length; cc++) {
            var cd = caso.conds[cc], ok;
            if (cd.tipo === 'val') ok = aBooleano(operar('=', val, v_(yield* this.evaluar(cd.expr, f)), txt));
            else if (cd.tipo === 'rango') ok = aBooleano(operar('>=', val, v_(yield* this.evaluar(cd.desde, f)), txt)) && aBooleano(operar('<=', val, v_(yield* this.evaluar(cd.hasta, f)), txt));
            else ok = aBooleano(operar(cd.op, val, v_(yield* this.evaluar(cd.expr, f)), txt));
            if (ok) { yield* this.ejecutarBloque(caso.cuerpo, f); return; }
          }
        }
        if (s.sino) yield* this.ejecutarBloque(s.sino, f);
        return;
      }
      case 'for': {
        var desde = v_(yield* this.evaluar(s.desde, f)), hasta = aNumero(v_(yield* this.evaluar(s.hasta, f)));
        var paso = s.paso ? aNumero(v_(yield* this.evaluar(s.paso, f))) : 1;
        yield* this.asignar(s.var, desde, false, f);
        try {
          while (true) {
            var actual = aNumero(v_(yield* this.evaluar(s.var, f)));
            if (paso >= 0 ? actual > hasta + 1e-12 : actual < hasta - 1e-12) break;
            if (this.contar()) yield PAUSA;
            yield* this.ejecutarBloque(s.cuerpo, f);
            var sigV = aNumero(v_(yield* this.evaluar(s.var, f))) + paso;
            yield* this.asignar(s.var, sigV, false, f);
          }
        } catch (e) { if (!(e instanceof SalidaBucle && e.que === 'for')) throw e; }
        return;
      }
      case 'foreach': {
        var col = yield* this.evaluar(s.coleccion, f), items;
        if (col instanceof ArregloVBA) items = col.porFilas();
        else if (esObjeto(col) && typeof col.elementos === 'function') items = col.elementos();
        else if (col === null) throw err(91);
        else throw err(424, 'For Each necesita una colección o un arreglo');
        try {
          for (var ii = 0; ii < items.length; ii++) {
            var el = items[ii];
            if (esObjeto(el)) {
              if (s.var.k === 'id') { var sv = this.buscarSlot(s.var.nombre.toLowerCase(), f) || (f.vars[s.var.nombre.toLowerCase()] = new Slot(VACIO)); sv.v = el; }
              else yield* this.asignar(s.var, el, true, f);
            } else yield* this.asignar(s.var, el, false, f);
            if (this.contar()) yield PAUSA;
            yield* this.ejecutarBloque(s.cuerpo, f);
          }
        } catch (e) { if (!(e instanceof SalidaBucle && e.que === 'for')) throw e; }
        return;
      }
      case 'do': {
        var que = s.esWhile ? 'while' : 'do';
        try {
          while (true) {
            if (s.pre) { var cpre = aBooleano(v_(yield* this.evaluar(s.condPre, f))); if (s.pre === 'WHILE' ? !cpre : cpre) break; }
            if (this.contar()) yield PAUSA;
            yield* this.ejecutarBloque(s.cuerpo, f);
            if (s.post) { var cpo = aBooleano(v_(yield* this.evaluar(s.condPost, f))); if (s.post === 'WHILE' ? !cpo : cpo) break; }
          }
        } catch (e) { if (!(e instanceof SalidaBucle && (e.que === que || (que === 'do' && e.que === 'do')))) throw e; }
        return;
      }
      case 'with': {
        var o = yield* this.evaluar(s.obj, f);
        f.withs.push(o);
        try { yield* this.ejecutarBloque(s.cuerpo, f); } finally { f.withs.pop(); }
        return;
      }
      case 'exit':
        if (s.que === 'sub' || s.que === 'function' || s.que === 'property') throw new SalidaProc();
        if (s.que === 'for') throw new SalidaBucle('for');
        if (s.que === 'do') throw new SalidaBucle('do');
        throw err(-1, 'Exit ' + s.que + ' no válido');
      case 'goto': throw new SaltoGoto(s.etiqueta);
      case 'onerror':
        this.err = { numero: 0, descripcion: '', fuente: '' };
        f.manejando = false;
        f.onError = s.modo === 'cero' ? null : s.modo === 'siguiente' ? 'siguiente' : { etiqueta: s.etiqueta };
        return;
      case 'resume': {
        if (!f.puntoError) throw err(20);
        var pe = f.puntoError;
        f.manejando = false; f.puntoError = null;
        this.err = { numero: 0, descripcion: '', fuente: '' };
        if (s.modo === 'etiqueta') throw new SaltoGoto(s.etiqueta);
        var destinoI = pe.top + (s.modo === 'siguiente' ? 1 : 0);
        if (pe.esTop) destinoI = pe.i + (s.modo === 'siguiente' ? 1 : 0);
        throw new SaltoReanudar(destinoI);
      }
      case 'end': throw new FinPrograma();
      case 'debugprint': {
        var texto = '';
        for (var pi = 0; pi < s.partes.length; pi++) {
          var parte = s.partes[pi];
          if (parte.sep === ',') texto += '\t';
          else if (parte.sep) {}
          else { var pv = v_(yield* this.evaluar(parte.expr, f)); texto += pv === NULO ? 'Null' : (typeof pv === 'number' && pv >= 0 ? ' ' : '') + aTexto(pv) + (typeof pv === 'number' ? ' ' : ''); }
        }
        var ultima = s.partes[s.partes.length - 1];
        this.bufferDebug = (this.bufferDebug || '') + texto;
        if (ultima && ultima.sep) return; // "Debug.Print x;" no cambia de línea
        var lineaD = this.bufferDebug.replace(/\s+$/, '');
        this.bufferDebug = '';
        if (this.proy.host.imprimir) this.proy.host.imprimir(lineaD);
        return;
      }
      case 'erase': {
        for (var ei = 0; ei < s.items.length; ei++) {
          var ar = yield* this.evaluar(s.items[ei], f);
          if (!(ar instanceof ArregloVBA)) throw err(13);
          if (ar.fijo) { var ini = ar.valorInicial; for (var di = 0; di < ar.datos.length; di++) ar.datos[di] = typeof ini === 'function' ? ini() : (ini === undefined ? VACIO : ini); }
          else { ar.lim = []; ar.datos = []; }
        }
        return;
      }
      case 'midasig': {
        var ea2 = s.args, destino = ea2[0].expr;
        var orig = aTexto(v_(yield* this.evaluar(destino, f))), ini2 = aNumero(v_(yield* this.evaluar(ea2[1].expr, f)));
        var nuevoTxt = aTexto(v_(yield* this.evaluar(s.valor, f)));
        var lg = ea2[2] ? aNumero(v_(yield* this.evaluar(ea2[2].expr, f))) : nuevoTxt.length;
        lg = Math.min(lg, nuevoTxt.length, orig.length - ini2 + 1);
        var res = orig.slice(0, ini2 - 1) + nuevoTxt.slice(0, lg) + orig.slice(ini2 - 1 + lg);
        yield* this.asignar(destino, res, false, f);
        return;
      }
      case 'archivo':
        throw err(32809, 'La instrucción "' + s.que + '" trabaja con archivos del disco de Windows, que no existen en el teléfono ni en la web. Guardá los datos en una hoja o exportá a CSV.');
    }
    throw err(-1, 'Sentencia no soportada: ' + s.k);
  },
  limites: function* (dims, f) {
    var base = f && f.inst && f.inst.info.ast ? f.inst.info.ast.base : 0, lim = [];
    for (var i = 0; i < dims.length; i++) {
      var lo = dims[i][0] ? aEntero(v_(yield* this.evaluar(dims[i][0], f))) : base;
      var hi = aEntero(v_(yield* this.evaluar(dims[i][1], f)));
      lim.push([lo, hi]);
    }
    return lim;
  },
  nuevoArreglo: function (lim, tipo) {
    var self = this, ini;
    if (tipo && this.proy.tipos[tipo.nombre]) { var def = this.proy.tipos[tipo.nombre]; ini = function () { return self.proy.crearTipo(def); }; }
    else ini = valorInicialDeTipo(tipo);
    var a = new ArregloVBA(lim, ini);
    a.tipoElem = tipo && TIPOS_SIMPLES[tipo.nombre] && tipo.nombre !== 'variant' ? tipo.nombre : null;
    return a;
  },
  declarar: function* (s, f, esModulo) {
    var destino = esModulo ? f.inst.vars : f.vars;
    for (var i = 0; i < s.vars.length; i++) {
      var d = s.vars[i], n = d.nombre.toLowerCase();
      // Una variable estática conserva su valor entre llamadas
      var estatico = s.estatico || (f.proc && f.proc.estatico);
      if (!esModulo && estatico) {
        var claveE = f.proc.nombre.toLowerCase() + '|' + n;
        var almacen = f.inst.estaticos || (f.inst.estaticos = {});
        if (almacen[claveE]) { destino[n] = almacen[claveE]; continue; }
      }
      if (destino[n] && !esModulo) continue; // Dim dentro de un bucle no reinicia la variable
      var slot = yield* this.crearSlotDeclarado(d, f);
      if (esModulo) slot.publico = !!s.publico;
      destino[n] = slot;
      if (!esModulo && estatico) f.inst.estaticos[f.proc.nombre.toLowerCase() + '|' + n] = slot;
    }
  },
  crearSlotDeclarado: function* (d, f) {
    var tipo = d.tipo, tn = tipo ? tipo.nombre : null;
    if (d.dims) {
      if (!d.dims.length) { var vacio = this.nuevoArreglo([], tipo); return new Slot(vacio); }
      var lim = yield* this.limites(d.dims, f);
      var arr = this.nuevoArreglo(lim, tipo);
      arr.fijo = true;
      return new Slot(arr);
    }
    if (tn && this.proy.tipos[tn]) return new Slot(this.proy.crearTipo(this.proy.tipos[tn]));
    if (tipo && tipo.nuevo) { var sn = new Slot(null); sn.autoNuevo = tn; return sn; }
    var simple = tn && TIPOS_SIMPLES[tn] && tn !== 'variant';
    var sl = new Slot(valorInicialDeTipo(tipo), simple ? tn : null);
    return sl;
  }
};
var NO_ENCONTRADO = { noEncontrado: true };
function envolverNombrados(o) { var r = {}; for (var k in o) r[k] = { v: o[k] }; return r; }
function indiceEtiqueta(lista, etiqueta) {
  for (var i = 0; i < lista.length; i++) if (lista[i].k === 'etiqueta' && lista[i].nombre === etiqueta) return i;
  return -1;
}
function mismoObjeto(a, b) {
  if (a === null || b === null) return a === b;
  if (a === VACIO || b === VACIO) throw err(424);
  if (a && b && typeof a.clave === 'function' && typeof b.clave === 'function') return a.clave() === b.clave();
  return a === b;
}
// ── Operadores ──
function esNumerico(v) { return typeof v === 'number' || typeof v === 'boolean' || v instanceof Fecha || v === VACIO; }
function operarUnario(op, a) {
  if (op === '-') {
    if (a === NULO) return NULO;
    if (a instanceof Fecha) return new Fecha(-a.s);
    return -aNumero(a);
  }
  if (op === 'NOT') {
    if (a === NULO) return NULO;
    if (typeof a === 'boolean') return !a;
    return ~aEntero(a);
  }
  throw err(5);
}
function compararValores(a, b, texto) {
  if (a === VACIO && typeof b === 'string') a = '';
  if (b === VACIO && typeof a === 'string') b = '';
  if (typeof a === 'string' && typeof b === 'string') {
    if (texto) { a = a.toLowerCase(); b = b.toLowerCase(); }
    return a < b ? -1 : a > b ? 1 : 0;
  }
  if (typeof a === 'string' || typeof b === 'string') {
    // Número contra texto: si el texto es un número se comparan como números
    var s = typeof a === 'string' ? a : b, n = numeroDeTexto(s, true);
    if (isNaN(n)) return typeof a === 'string' ? 1 : -1;
    if (typeof a === 'string') a = n; else b = n;
  }
  var x = aNumero(a), y = aNumero(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
function patronLike(p, texto) {
  var re = '', i = 0;
  while (i < p.length) {
    var c = p.charAt(i);
    if (c === '*') re += '[\\s\\S]*';
    else if (c === '?') re += '[\\s\\S]';
    else if (c === '#') re += '\\d';
    else if (c === '[') {
      var j = p.indexOf(']', i + 1);
      if (j === -1) { re += '\\['; }
      else {
        var clase = p.slice(i + 1, j);
        if (clase.charAt(0) === '!') clase = '^' + clase.slice(1);
        re += '[' + clase.replace(/\\/g, '\\\\') + ']';
        i = j;
      }
    } else re += c.replace(/[.+^${}()|\\\/]/g, '\\$&');
    i++;
  }
  return new RegExp('^' + re + '$', texto ? 'i' : '');
}
function operar(op, a, b, texto) {
  if (a === NULO || b === NULO) {
    if (op === '&') return aTexto(a === NULO ? '' : a) + aTexto(b === NULO ? '' : b);
    return NULO;
  }
  switch (op) {
    case '&': return aTexto(a) + aTexto(b);
    case '+':
      if (typeof a === 'string' && typeof b === 'string') return a + b;
      if (a === VACIO && typeof b === 'string') return b;
      if (b === VACIO && typeof a === 'string') return a;
      if (a instanceof Fecha || b instanceof Fecha) return new Fecha(aNumero(a) + aNumero(b));
      return aNumero(a) + aNumero(b);
    case '-':
      if (a instanceof Fecha && !(b instanceof Fecha)) return new Fecha(a.s - aNumero(b));
      return aNumero(a) - aNumero(b);
    case '*': return aNumero(a) * aNumero(b);
    case '/': { var d = aNumero(b); if (d === 0) throw err(11); return aNumero(a) / d; }
    case '\\': { var d2 = aEntero(b); if (d2 === 0) throw err(11); return Math.trunc(aEntero(a) / d2); }
    case 'MOD': { var d3 = aEntero(b); if (d3 === 0) throw err(11); var r = aEntero(a) % d3; return r === 0 ? 0 : r; }
    case '^': return Math.pow(aNumero(a), aNumero(b));
    case '=': return compararValores(a, b, texto) === 0;
    case '<>': return compararValores(a, b, texto) !== 0;
    case '<': return compararValores(a, b, texto) < 0;
    case '>': return compararValores(a, b, texto) > 0;
    case '<=': return compararValores(a, b, texto) <= 0;
    case '>=': return compararValores(a, b, texto) >= 0;
    case 'LIKE': return patronLike(aTexto(b), texto).test(aTexto(a));
    case 'AND': case 'OR': case 'XOR': case 'EQV': case 'IMP': {
      if (typeof a === 'boolean' && typeof b === 'boolean') {
        if (op === 'AND') return a && b; if (op === 'OR') return a || b; if (op === 'XOR') return a !== b;
        if (op === 'EQV') return a === b; return !a || b;
      }
      var x = aEntero(a), y = aEntero(b);
      if (op === 'AND') return x & y; if (op === 'OR') return x | y; if (op === 'XOR') return x ^ y;
      if (op === 'EQV') return ~(x ^ y); return (~x) | y;
    }
  }
  throw err(5, 'Operador desconocido ' + op);
}
// ── Cómo se corre un generador ──
function correrSincrono(gen) {
  var r = gen.next();
  while (!r.done) {
    var v = r.value, entrada;
    if (v === PAUSA) entrada = undefined;
    else if (v instanceof Espera) {
      if (v.sincrono === undefined) throw err(32809, 'Una función usada en una celda no puede mostrar cuadros de diálogo (MsgBox/InputBox).');
      entrada = v.sincrono;
    }
    r = gen.next(entrada);
  }
  return r.value;
}
function correrAsincrono(gen) {
  return new Promise(function (resolver, rechazar) {
    function paso(entrada, esError) {
      var r;
      try {
        while (true) {
          r = esError ? gen.throw(entrada) : gen.next(entrada);
          esError = false; entrada = undefined;
          if (r.done) { resolver(r.value); return; }
          if (r.value === PAUSA) { setTimeout(function () { paso(undefined); }, 0); return; }
          if (r.value instanceof Espera) {
            Promise.resolve(r.value.promesa).then(function (x) { paso(x); }, function (e) { paso(e, true); });
            return;
          }
        }
      } catch (e) { rechazar(e); }
    }
    paso(undefined);
  });
}

// ════════════════════════════════════════════════════════════════
// 9) PROYECTO VBA: módulos cargados + API para la app
// ════════════════════════════════════════════════════════════════
function Proyecto(opciones) {
  this.host = opciones.host;
  this.nombreProyecto = opciones.nombre || 'VBAProject';
  this.modulos = [];             // [{ nombre, tipo, codigo, ast, error }]
  this.instancias = {};          // nombre en minúsculas → instancia (módulos estándar y de documento)
  this.clases = {};              // clases del usuario
  this.tipos = {};               // Type ... End Type
  this.enums = {}; this.miembrosEnum = {};
  this.globales = Object.create(null);
  this.procsGlobales = Object.create(null);
  this.codigos = {};             // nombre de código (Sheet1) → nombre de hoja
  this.predeterminados = {};     // formularios: instancia por defecto (UserForm1 sin New)
  this.formulariosVivos = [];
  this.errores = [];
  this.interprete = new Interprete(this);
  this.excel = new ModeloExcel(this, this.host);
  var self = this;
  Object.keys(opciones.codigosHoja || {}).forEach(function (k) { self.codigos[k.toLowerCase()] = opciones.codigosHoja[k]; });
  (opciones.modulos || []).forEach(function (m) { self.agregarModulo(m); });
  this.inicializar();
}
Proyecto.prototype = {
  agregarModulo: function (m) {
    var info = { nombre: m.nombre, tipo: m.tipo || 'modulo', codigo: m.codigo || '', ast: null, error: null, deComplemento: !!m.deComplemento, formulario: m.formulario || null };
    try { info.ast = parsearModulo(info.codigo, info.nombre); }
    catch (e) { info.error = e.message; this.errores.push({ modulo: info.nombre, mensaje: e.message, linea: e.linea || null }); }
    this.modulos.push(info);
    return info;
  },
  crearInstancia: function (info) {
    return { info: info, vars: Object.create(null), estaticos: null, me: null, hojaDoc: null };
  },
  crearTipo: function (def) {
    var t = new InstTipo(def), self = this;
    def.campos.forEach(function (c) {
      var n = c.nombre.toLowerCase();
      if (c.dims) {
        if (!c.dims.length) t.campos[n] = self.interprete.nuevoArreglo([], c.tipo);
        else {
          var lim = correrSincrono(self.interprete.limites(c.dims, { inst: { info: { ast: { base: 0 } } } }));
          var a = self.interprete.nuevoArreglo(lim, c.tipo); a.fijo = true; t.campos[n] = a;
        }
      } else if (c.tipo && self.tipos[c.tipo.nombre]) t.campos[n] = self.crearTipo(self.tipos[c.tipo.nombre]);
      else t.campos[n] = valorInicialDeTipo(c.tipo);
    });
    return t;
  },
  inicializar: function () {
    var self = this, interp = this.interprete;
    // 1) Tipos y enumeraciones de todos los módulos
    this.modulos.forEach(function (info) {
      if (!info.ast) return;
      Object.keys(info.ast.tipos).forEach(function (k) {
        var def = info.ast.tipos[k];
        def.tiposCampos = {};
        def.campos.forEach(function (c) { def.tiposCampos[c.nombre.toLowerCase()] = c.tipo && TIPOS_SIMPLES[c.tipo.nombre] && c.tipo.nombre !== 'variant' && !c.dims ? c.tipo.nombre : null; });
        self.tipos[k] = def;
      });
    });
    // 2) Instancias de módulos estándar y de documento; clases aparte
    this.modulos.forEach(function (info) {
      if (!info.ast) return;
      var n = info.nombre.toLowerCase();
      if (info.tipo === 'clase' || info.tipo === 'formulario') { self.clases[n] = { nombre: info.nombre, ast: info.ast, info: info }; return; }
      var inst = self.crearInstancia(info);
      self.instancias[n] = inst;
      if (info.tipo === 'documento') {
        var hoja = self.hojaDeCodigo(info.nombre);
        if (hoja) { inst.hojaDoc = hoja; inst.me = new Hoja(self.excel, hoja); }
        else inst.me = self.excel.libro;
      }
      // Procedimientos públicos de módulos estándar: visibles desde todo el proyecto
      if (info.tipo === 'modulo') {
        info.ast.orden.forEach(function (clave) {
          var p = info.ast.procs[clave];
          if (p.publico && !self.procsGlobales[clave]) self.procsGlobales[clave] = { proc: p, inst: inst };
        });
      }
    });
    // 3) Enumeraciones (valores) y variables/constantes de módulo
    this.modulos.forEach(function (info) {
      if (!info.ast) return;
      var inst = self.instancias[info.nombre.toLowerCase()];
      var f = interp.nuevoFrame(inst || self.crearInstancia(info), null);
      Object.keys(info.ast.enums).forEach(function (k) {
        var en = info.ast.enums[k], siguiente = 0, obj = { tipoNombre: en.nombre, valores: {} };
        en.miembros.forEach(function (m) {
          var v = m.expr ? aNumero(v_(correrSincrono(interp.evaluar(m.expr, f)))) : siguiente;
          siguiente = v + 1;
          self.miembrosEnum[m.nombre.toLowerCase()] = v;
          obj.valores[m.nombre.toLowerCase()] = v;
        });
        obj.obtener = function (n2) { return n2 in obj.valores ? obj.valores[n2] : NO_ENCONTRADO; };
        obj.asignar = function () { return NO_ENCONTRADO; };
        self.enums[k] = obj;
      });
    });
    this.modulos.forEach(function (info) {
      if (!info.ast || info.tipo === 'clase' || info.tipo === 'formulario') return;
      var inst = self.instancias[info.nombre.toLowerCase()];
      self.iniciarVariablesModulo(inst, info.tipo === 'modulo');
    });
  },
  iniciarVariablesModulo: function (inst, publicas) {
    var self = this, interp = this.interprete, f = interp.nuevoFrame(inst, null);
    inst.info.ast.decls.forEach(function (d) {
      try {
        if (d.k === 'const') {
          d.items.forEach(function (it) {
            var sl = new Slot(correrSincrono(interp.evaluar(it.expr, f)));
            sl.constante = true; sl.publico = d.publico;
            inst.vars[it.nombre.toLowerCase()] = sl;
            if (publicas && d.publico) self.globales[it.nombre.toLowerCase()] = sl;
          });
        } else {
          d.vars.forEach(function (v) {
            var sl = correrSincrono(interp.crearSlotDeclarado(v, f));
            sl.publico = !!d.publico;
            if (v.withEvents) sl.withEvents = { inst: inst, nombre: v.nombre.toLowerCase() };
            inst.vars[v.nombre.toLowerCase()] = sl;
            if (publicas && d.publico) self.globales[v.nombre.toLowerCase()] = sl;
          });
        }
      } catch (e) { self.errores.push({ modulo: inst.info.nombre, mensaje: e.message, linea: d.linea || null }); }
    });
  },
  // ── Nombres de código de hojas ──
  hojaDeCodigo: function (codigo) {
    var h = this.codigos[String(codigo).toLowerCase()];
    if (h && this.host.hojas().indexOf(h) !== -1) return h;
    return null;
  },
  codigoDeHoja: function (hoja) {
    for (var k in this.codigos) if (this.codigos[k] === hoja) {
      for (var i = 0; i < this.modulos.length; i++) if (this.modulos[i].nombre.toLowerCase() === k) return this.modulos[i].nombre;
      return k;
    }
    return null;
  },
  documentoDeHoja: function (hoja) {
    var cod = this.codigoDeHoja(hoja);
    return cod ? this.instancias[cod.toLowerCase()] || null : null;
  },
  renombrarHoja: function (vieja, nueva) {
    for (var k in this.codigos) if (this.codigos[k] === vieja) this.codigos[k] = nueva;
    for (var n in this.instancias) if (this.instancias[n].hojaDoc === vieja) { this.instancias[n].hojaDoc = nueva; this.instancias[n].me = new Hoja(this.excel, nueva); }
  },
  objetoDeDocumento: function (inst) { return inst.hojaDoc ? new Hoja(this.excel, inst.hojaDoc) : this.excel.libro; },
  instanciaLibro: function () {
    for (var n in this.instancias) { var i = this.instancias[n]; if (i.info.tipo === 'documento' && !i.hojaDoc) return i; }
    return null;
  },
  // ── Búsqueda de macros ──
  buscarMacro: function (nombre, modulo) {
    nombre = String(nombre).toLowerCase();
    if (modulo) {
      var inst = this.instancias[modulo.toLowerCase()];
      if (inst && inst.info.ast && inst.info.ast.procs[nombre]) return { proc: inst.info.ast.procs[nombre], inst: inst };
      return null;
    }
    if (this.procsGlobales[nombre]) return this.procsGlobales[nombre];
    for (var n in this.instancias) {
      var i = this.instancias[n];
      if (i.info.ast && i.info.ast.procs[nombre]) return { proc: i.info.ast.procs[nombre], inst: i };
    }
    return null;
  },
  // Macros que se pueden ejecutar desde el panel (Sub públicas sin parámetros obligatorios)
  macros: function () {
    var out = [];
    this.modulos.forEach(function (info) {
      if (!info.ast || info.tipo === 'clase' || info.tipo === 'formulario' || info.deComplemento) return;
      info.ast.orden.forEach(function (k) {
        var p = info.ast.procs[k];
        if (p.tipo !== 'sub' || !p.publico || p.api) return;
        if (p.params.some(function (x) { return !x.opcional && !x.paramarray; })) return;
        if (info.tipo === 'documento' && /^(workbook|worksheet)_/i.test(p.nombre)) return;
        out.push({ nombre: p.nombre, modulo: info.nombre, linea: p.linea, completo: info.nombre + '.' + p.nombre });
      });
    });
    return out;
  },
  // Funciones que se pueden usar en celdas (Function públicas de módulos estándar)
  funciones: function () {
    var out = [];
    this.modulos.forEach(function (info) {
      if (!info.ast || info.tipo !== 'modulo') return;
      info.ast.orden.forEach(function (k) {
        var p = info.ast.procs[k];
        if (p.tipo === 'function' && p.publico && !p.api) out.push({ nombre: p.nombre, modulo: info.nombre, params: p.params.map(function (x) { return x.nombre; }), deComplemento: info.deComplemento });
      });
    });
    return out;
  },
  // ── Ejecución ──
  ejecutar: function (nombre, opciones) {
    opciones = opciones || {};
    var partes = String(nombre).replace(/^.*!/, '').split('.');
    var ref = this.buscarMacro(partes.pop(), partes.length ? partes.pop() : null);
    if (!ref) return Promise.reject(err(35, 'No existe la macro "' + nombre + '"'));
    // Application.Caller: el nombre de la forma o del control que lanzó la macro
    var ex = this.excel, antes = ex.llamador;
    ex.llamador = opciones.llamador || null;
    var fin = function () { ex.llamador = antes; };
    return this.correr(ref, (opciones.args || []).map(function (v) { return { v: v }; })).then(function (r) { fin(); return r; }, function (e) { fin(); throw e; });
  },
  correr: function (ref, args) {
    var interp = this.interprete, self = this;
    interp.pasos = 0; interp.cancelado = false; interp.profundidad = 0;
    var fRaiz = interp.nuevoFrame(ref.inst, null);
    if (this.host.inicioMacro) this.host.inicioMacro();
    var gen = (function* () {
      try { return yield* interp.llamarProc(ref, args, fRaiz, {}); }
      catch (e) { if (e instanceof FinPrograma) return VACIO; throw e; }
    })();
    var vaciarDebug = function () { if (interp.bufferDebug) { if (self.host.imprimir) self.host.imprimir(interp.bufferDebug.replace(/\s+$/, '')); interp.bufferDebug = ''; } };
    return correrAsincrono(gen).then(function (r) {
      vaciarDebug();
      if (self.host.finMacro) self.host.finMacro(null);
      return r;
    }, function (e) {
      vaciarDebug();
      var ev = e instanceof Cancelado ? e : aErrorVBA(e);
      if (self.host.finMacro) self.host.finMacro(ev);
      throw ev;
    });
  },
  cancelar: function () { this.interprete.cancelado = true; },
  // Llama a una Function desde una celda (síncrono, sin cuadros de diálogo)
  llamarFuncion: function (nombre, args) {
    var ref = this.buscarMacro(nombre);
    if (!ref || (ref.proc.tipo !== 'function' && ref.proc.tipo !== 'propget')) throw err(35);
    var interp = this.interprete, antes = { pasos: interp.pasos, prof: interp.profundidad, limite: CONFIG.limitePasos, cancelado: interp.cancelado };
    interp.pasos = 0; interp.profundidad = 0; interp.cancelado = false;
    CONFIG.limitePasos = 2000000;
    try {
      var fRaiz = interp.nuevoFrame(ref.inst, null);
      return correrSincrono(interp.llamarProc(ref, args.map(function (v) { return { v: v }; }), fRaiz, {}));
    } finally { interp.pasos = antes.pasos; interp.profundidad = antes.prof; CONFIG.limitePasos = antes.limite; interp.cancelado = antes.cancelado; }
  },
  // Eventos: Workbook_Open, Worksheet_Change(Target), Worksheet_SelectionChange, Worksheet_Activate…
  tieneEvento: function (evento, hoja) {
    var inst = hoja ? this.documentoDeHoja(hoja) : this.instanciaLibro();
    return !!(inst && inst.info.ast && inst.info.ast.procs[evento.toLowerCase()]);
  },
  disparar: function (evento, hoja, args) {
    if (!this.excel.eventos) return Promise.resolve(false);
    var inst = hoja ? this.documentoDeHoja(hoja) : this.instanciaLibro();
    if (!inst || !inst.info.ast) return Promise.resolve(false);
    var p = inst.info.ast.procs[evento.toLowerCase()];
    if (!p) return Promise.resolve(false);
    var self = this;
    var valores = (args || []).map(function (a) {
      if (a && a.rango) return self.excel.rango(a.rango.hoja, a.rango.r1, a.rango.c1, a.rango.r2, a.rango.c2);
      if (a && a.hoja) return new Hoja(self.excel, a.hoja);
      return a;
    });
    return this.correr({ proc: p, inst: inst }, valores.map(function (v) { return { v: v }; })).then(function () { return true; });
  },
  rangoDe: function (hoja, r1, c1, r2, c2) { return this.excel.rango(hoja, r1, c1, r2, c2); }
};

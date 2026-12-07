// ════════════════════════════════════════════════════════════════
// 3) PARSER: tokens → árbol (módulo con procedimientos y sentencias)
// ════════════════════════════════════════════════════════════════
var PALABRAS_SENTENCIA = {
  'END': 1, 'ELSE': 1, 'ELSEIF': 1, 'NEXT': 1, 'LOOP': 1, 'WEND': 1, 'CASE': 1, 'DIM': 1, 'REDIM': 1, 'IF': 1, 'FOR': 1, 'DO': 1,
  'WHILE': 1, 'SELECT': 1, 'WITH': 1, 'EXIT': 1, 'GOTO': 1, 'ON': 1, 'RESUME': 1, 'SET': 1, 'LET': 1, 'CALL': 1, 'CONST': 1,
  'STATIC': 1, 'PRIVATE': 1, 'PUBLIC': 1, 'SUB': 1, 'FUNCTION': 1, 'PROPERTY': 1, 'OPTION': 1, 'ERASE': 1, 'STOP': 1, 'DEBUG': 1, 'TYPE': 1, 'ENUM': 1
};
function Parser(toks, modulo) {
  this.toks = toks; this.p = 0; this.modulo = modulo;
}
Parser.prototype = {
  ver: function (d) { return this.toks[this.p + (d || 0)]; },
  sig: function () { return this.toks[this.p++]; },
  error: function (msg, tk) { tk = tk || this.ver(); return ErrorSintaxis(msg, tk && tk.linea, this.modulo); },
  esId: function (tk, palabra) { return tk && tk.t === 'id' && !tk.corchete && tk.mayus === palabra; },
  es: function (palabra, d) { return this.esId(this.ver(d), palabra); },
  esOp: function (op, d) { var tk = this.ver(d); return tk && tk.t === 'op' && tk.v === op; },
  aceptar: function (palabra) { if (this.es(palabra)) { this.p++; return true; } return false; },
  aceptarOp: function (op) { if (this.esOp(op)) { this.p++; return true; } return false; },
  esperar: function (palabra) { if (!this.aceptar(palabra)) throw this.error('Se esperaba "' + palabra + '"'); },
  esperarOp: function (op) { if (!this.aceptarOp(op)) throw this.error('Se esperaba "' + op + '"'); },
  finSentencia: function () { var tk = this.ver(); return tk.t === 'nl' || tk.t === 'eof' || (tk.t === 'id' && tk.mayus === 'ELSE' && this.enIfLinea); },
  saltarNl: function () { while (this.ver().t === 'nl') this.p++; },
  terminarSentencia: function () {
    if (this.ver().t === 'nl') { this.p++; return; }
    if (this.ver().t === 'eof') return;
    if (this.enIfLinea && this.es('ELSE')) return;
    throw this.error('Fin de sentencia esperado, se encontró "' + this.ver().v + '"');
  },
  nombre: function () {
    var tk = this.sig();
    if (!tk || tk.t !== 'id') throw this.error('Se esperaba un nombre', tk);
    return tk.v;
  },
  // ── Módulo ──
  modulo_: function () {
    var mod = { procs: {}, orden: [], decls: [], tipos: {}, enums: {}, opcionExplicita: false, base: 0, comparacionTexto: false };
    this.saltarNl();
    // Cabecera de los .cls/.frm exportados: VERSION 1.0 CLASS / BEGIN ... END
    if (this.es('VERSION')) { while (!(this.ver().t === 'eof')) { if (this.es('END') && this.ver(1).t === 'nl') { this.p++; break; } this.p++; } }
    while (this.ver().t !== 'eof') {
      this.saltarNl();
      if (this.ver().t === 'eof') break;
      var linea = this.ver().linea;
      if (this.es('ATTRIBUTE')) { while (!this.finSentencia()) this.p++; this.terminarSentencia(); continue; }
      if (this.es('OPTION')) {
        this.p++;
        var que = this.nombre().toUpperCase();
        if (que === 'EXPLICIT') mod.opcionExplicita = true;
        else if (que === 'BASE') mod.base = this.sig().v | 0;
        else if (que === 'COMPARE') mod.comparacionTexto = this.nombre().toUpperCase() === 'TEXT';
        else while (!this.finSentencia()) this.p++;
        this.terminarSentencia(); continue;
      }
      var publico = true, estatico = false, amigo = false;
      var guardar = this.p;
      while (this.es('PUBLIC') || this.es('PRIVATE') || this.es('GLOBAL') || this.es('STATIC') || this.es('FRIEND')) {
        var mod_ = this.sig().mayus;
        if (mod_ === 'PRIVATE') publico = false;
        if (mod_ === 'STATIC') estatico = true;
        if (mod_ === 'FRIEND') amigo = true;
      }
      if (this.es('SUB') || this.es('FUNCTION') || this.es('PROPERTY')) {
        var proc = this.procedimiento(publico, estatico);
        var clave = proc.nombre.toLowerCase() + (proc.tipo.indexOf('prop') === 0 ? '|' + proc.tipo : '');
        mod.procs[clave] = proc; mod.orden.push(clave);
        continue;
      }
      if (this.es('DECLARE')) { // API de Windows: se registra para dar un error claro si se llama
        this.p++; this.aceptar('PTRSAFE');
        var esF = this.sig().mayus === 'FUNCTION', nomD = this.nombre();
        while (!this.finSentencia()) this.p++;
        this.terminarSentencia();
        mod.procs[nomD.toLowerCase()] = { tipo: esF ? 'function' : 'sub', nombre: nomD, api: true, params: [], cuerpo: [], publico: publico };
        continue;
      }
      if (this.es('TYPE')) { this.p++; this.tipoUsuario(mod); continue; }
      if (this.es('ENUM')) { this.p++; this.enumeracion(mod); continue; }
      if (this.es('EVENT') || this.es('IMPLEMENTS') || this.es('DEFINT') || this.es('DEFLNG') || this.es('DEFSTR') || this.es('DEFDBL') || this.es('DEFBOOL') || this.es('DEFVAR')) {
        while (!this.finSentencia()) this.p++; this.terminarSentencia(); continue;
      }
      if (this.p > guardar && !this.es('DIM') && !this.es('CONST')) {
        // Public x As Long (sin Dim)
        var d = this.declaracion(false);
        d.publico = publico; d.linea = linea; mod.decls.push(d);
        continue;
      }
      if (this.es('DIM')) { this.p++; var d2 = this.declaracion(false); d2.publico = false; d2.linea = linea; mod.decls.push(d2); continue; }
      if (this.es('CONST')) { this.p++; var c2 = this.constante(); c2.publico = publico; mod.decls.push(c2); continue; }
      throw this.error('Sentencia no válida fuera de un procedimiento: "' + this.ver().v + '"');
    }
    return mod;
  },
  tipoUsuario: function (mod) {
    var nombre = this.nombre(), campos = [];
    this.terminarSentencia();
    while (true) {
      this.saltarNl();
      if (this.es('END') && this.es('TYPE', 1)) { this.p += 2; break; }
      if (this.ver().t === 'eof') throw this.error('Falta End Type');
      var c = this.variableDecl();
      campos.push(c);
      this.terminarSentencia();
    }
    mod.tipos[nombre.toLowerCase()] = { nombre: nombre, campos: campos };
  },
  enumeracion: function (mod) {
    var nombre = this.nombre(), miembros = [], siguiente = 0;
    this.terminarSentencia();
    while (true) {
      this.saltarNl();
      if (this.es('END') && this.es('ENUM', 1)) { this.p += 2; break; }
      if (this.ver().t === 'eof') throw this.error('Falta End Enum');
      var n = this.nombre(), expr = null;
      if (this.aceptarOp('=')) expr = this.expr();
      miembros.push({ nombre: n, expr: expr });
      this.terminarSentencia();
    }
    mod.enums[nombre.toLowerCase()] = { nombre: nombre, miembros: miembros };
  },
  procedimiento: function (publico, estatico) {
    var tk = this.sig(), tipo = tk.mayus === 'SUB' ? 'sub' : tk.mayus === 'FUNCTION' ? 'function' : null;
    if (!tipo) { var cual = this.sig().mayus; tipo = cual === 'GET' ? 'propget' : cual === 'LET' ? 'proplet' : 'propset'; }
    var nombre = this.nombre(), params = [];
    if (this.aceptarOp('(')) {
      if (!this.aceptarOp(')')) {
        do { params.push(this.parametro()); } while (this.aceptarOp(','));
        this.esperarOp(')');
      }
    }
    var tipoRet = null;
    if (this.aceptar('AS')) tipoRet = this.tipoDecl();
    this.terminarSentencia();
    var fin = tipo === 'sub' ? 'SUB' : tipo === 'function' ? 'FUNCTION' : 'PROPERTY';
    var self = this;
    var cuerpo = this.bloque(function () { return self.es('END') && self.es(fin, 1); });
    this.p += 2; this.terminarSentencia();
    return { tipo: tipo, nombre: nombre, params: params, cuerpo: cuerpo, publico: publico, estatico: estatico, tipoRet: tipoRet, linea: tk.linea };
  },
  parametro: function () {
    var p = { opcional: false, byval: false, paramarray: false, def: null, esArreglo: false, tipo: null };
    while (true) {
      if (this.aceptar('OPTIONAL')) p.opcional = true;
      else if (this.aceptar('BYVAL')) p.byval = true;
      else if (this.aceptar('BYREF')) p.byval = false;
      else if (this.aceptar('PARAMARRAY')) p.paramarray = true;
      else break;
    }
    p.nombre = this.nombre();
    if (this.aceptarOp('(')) { this.esperarOp(')'); p.esArreglo = true; }
    if (this.aceptar('AS')) p.tipo = this.tipoDecl();
    if (this.aceptarOp('=')) p.def = this.expr();
    return p;
  },
  tipoDecl: function () {
    var nuevo = this.aceptar('NEW');
    var n = this.nombre();
    while (this.aceptarOp('.')) n += '.' + this.nombre();
    if (this.aceptarOp('*')) this.expr(); // String * 10
    return { nombre: n.toLowerCase(), nuevo: nuevo };
  },
  variableDecl: function () {
    var conEventos = !!this.aceptar('WITHEVENTS');
    var v = { nombre: this.nombre(), dims: null, tipo: null };
    if (conEventos) v.withEvents = true;
    if (this.aceptarOp('(')) {
      v.dims = [];
      if (!this.aceptarOp(')')) {
        do {
          var a = this.expr(), b = null;
          if (this.aceptar('TO')) { b = this.expr(); v.dims.push([a, b]); } else v.dims.push([null, a]);
        } while (this.aceptarOp(','));
        this.esperarOp(')');
      }
    }
    if (this.aceptar('AS')) v.tipo = this.tipoDecl();
    return v;
  },
  declaracion: function (estatico) {
    var vars = [];
    do { vars.push(this.variableDecl()); } while (this.aceptarOp(','));
    this.terminarSentencia();
    return { k: 'dim', vars: vars, estatico: estatico };
  },
  constante: function () {
    var items = [];
    do {
      var n = this.nombre();
      if (this.aceptar('AS')) this.tipoDecl();
      this.esperarOp('=');
      items.push({ nombre: n, expr: this.expr() });
    } while (this.aceptarOp(','));
    this.terminarSentencia();
    return { k: 'const', items: items };
  },
  // Lee sentencias hasta que fin() sea verdadero (sin consumir el terminador)
  bloque: function (fin) {
    var lista = [];
    while (true) {
      this.saltarNl();
      if (this.ver().t === 'eof') throw this.error('Falta el cierre de un bloque (End Sub, End If, Next, Loop…)');
      if (fin()) return lista;
      var s = this.sentencia();
      if (s) { if (Array.isArray(s)) lista.push.apply(lista, s); else lista.push(s); }
    }
  },
  sentencia: function () {
    var tk = this.ver(), linea = tk.linea, s = this.sentencia_();
    if (s && !Array.isArray(s) && s.linea === undefined) s.linea = linea;
    return s;
  },
  sentencia_: function () {
    var tk = this.ver();
    // Etiqueta: "Salir:" al principio de la línea
    if (tk.t === 'id' && !PALABRAS_SENTENCIA[tk.mayus] && this.ver(1).t === 'nl' && this.ver(1).v === ':' && (this.p === 0 || this.ver(-1).t === 'nl')) {
      this.p += 2; return { k: 'etiqueta', nombre: tk.v.toLowerCase() };
    }
    if (tk.t === 'num' && (this.p === 0 || (this.ver(-1).t === 'nl' && this.ver(-1).v === '\n'))) { this.p++; return { k: 'etiqueta', nombre: String(tk.v) }; }
    if (tk.t !== 'id' || tk.corchete) return this.sentenciaExpr();
    switch (tk.mayus) {
      case 'DIM': this.p++; return this.declaracion(false);
      case 'STATIC': this.p++; return this.declaracion(true);
      case 'PRIVATE': case 'PUBLIC': this.p++; this.aceptar('DIM'); return this.declaracion(false);
      case 'CONST': this.p++; return this.constante();
      case 'REDIM': return this.redim();
      case 'IF': return this.si();
      case 'SELECT': return this.seleccion();
      case 'FOR': return this.para();
      case 'DO': return this.hacer();
      case 'WHILE': return this.mientras();
      case 'WITH': return this.con();
      case 'EXIT': this.p++; var que = this.nombre().toLowerCase(); this.terminarSentencia(); return { k: 'exit', que: que };
      case 'GOTO': this.p++; var et = this.sig(); this.terminarSentencia(); return { k: 'goto', etiqueta: String(et.v).toLowerCase() };
      case 'GOSUB': throw this.error('GoSub no está soportado');
      case 'ON': return this.enError();
      case 'RESUME':
        this.p++;
        var r = { k: 'resume', modo: 'mismo' };
        if (this.aceptar('NEXT')) r.modo = 'siguiente';
        else if (!this.finSentencia()) { r.modo = 'etiqueta'; r.etiqueta = String(this.sig().v).toLowerCase(); }
        this.terminarSentencia(); return r;
      case 'END':
        if (this.ver(1).t === 'nl' || this.ver(1).t === 'eof') { this.p++; this.terminarSentencia(); return { k: 'end' }; }
        throw this.error('"End ' + this.ver(1).v + '" sin su apertura');
      case 'STOP': this.p++; this.terminarSentencia(); return { k: 'nada' };
      case 'SET': this.p++; return this.asignacion(true);
      case 'LET': this.p++; return this.asignacion(false);
      case 'CALL':
        this.p++;
        var ex = this.postfijo(false);
        this.terminarSentencia();
        return { k: 'llamada', expr: ex.k === 'llamar' ? ex : { k: 'llamar', fn: ex, args: [] } };
      case 'ERASE':
        this.p++; var items = [];
        do { items.push(this.postfijo(false)); } while (this.aceptarOp(','));
        this.terminarSentencia(); return { k: 'erase', items: items };
      case 'DEBUG':
        if (this.esOp('.', 1) && this.esId(this.ver(2), 'PRINT')) { this.p += 3; return this.imprimirDebug(); }
        if (this.esOp('.', 1) && this.esId(this.ver(2), 'ASSERT')) { this.p += 3; var ea = this.expr(); this.terminarSentencia(); return { k: 'nada', expr: ea }; }
        break;
      case 'OPEN': case 'CLOSE': case 'PRINT': case 'WRITE': case 'INPUT': case 'LINE': case 'GET': case 'PUT': case 'KILL': case 'MKDIR': case 'CHDIR': case 'RMDIR': case 'FILECOPY': case 'NAME':
        if (tk.mayus === 'LINE' && !this.es('INPUT', 1)) break;
        if (tk.mayus === 'NAME' && this.esOp('(', 1)) break;
        if ((tk.mayus === 'GET' || tk.mayus === 'PUT' || tk.mayus === 'INPUT' || tk.mayus === 'PRINT' || tk.mayus === 'WRITE') && !this.esOp('#', 1)) break;
        if ((tk.mayus === 'OPEN' || tk.mayus === 'CLOSE') && (this.esOp('=', 1) || this.esOp('.', 1) || this.esOp('(', 1) && tk.mayus === 'CLOSE')) break;
        while (!this.finSentencia()) this.p++;
        this.terminarSentencia();
        return { k: 'archivo', que: tk.v };
      case 'MID': case 'MID$':
        if (this.esOp('(', 1)) {
          // Mid(s, i, n) = "x" (sentencia)
          var guardar = this.p;
          try {
            this.p++; var e = this.postfijoDesde({ k: 'id', nombre: 'Mid' }, false);
            if (this.aceptarOp('=')) { var v = this.expr(); this.terminarSentencia(); return { k: 'midasig', args: e.args, valor: v }; }
          } catch (err) {}
          this.p = guardar;
        }
        break;
      case 'TYPE': case 'ENUM': case 'DECLARE': throw this.error('"' + tk.v + '" solo se puede usar al principio del módulo');
    }
    return this.sentenciaExpr();
  },
  imprimirDebug: function () {
    var partes = [];
    while (!this.finSentencia()) {
      if (this.aceptarOp(';')) { partes.push({ sep: ';' }); continue; }
      if (this.aceptarOp(',')) { partes.push({ sep: ',' }); continue; }
      partes.push({ expr: this.expr() });
    }
    this.terminarSentencia();
    return { k: 'debugprint', partes: partes };
  },
  asignacion: function (esSet) {
    var destino = this.postfijo(false);
    this.esperarOp('=');
    var valor = this.expr();
    this.terminarSentencia();
    return { k: 'asig', destino: destino, valor: valor, set: esSet };
  },
  // Sentencia que empieza con una expresión: asignación o llamada
  sentenciaExpr: function () {
    var e = this.postfijo(true);
    if (this.esOp('=')) {
      this.p++;
      var v = this.expr();
      this.terminarSentencia();
      return { k: 'asig', destino: e, valor: v, set: false };
    }
    if (this.finSentencia()) {
      this.terminarSentencia();
      return { k: 'llamada', expr: e.k === 'llamar' ? e : { k: 'llamar', fn: e, args: [] } };
    }
    // Llamada sin paréntesis: MsgBox "Hola", vbInformation
    var args = this.listaArgs(function (p) { return p.finSentencia(); });
    this.terminarSentencia();
    return { k: 'llamada', expr: { k: 'llamar', fn: e, args: args } };
  },
  listaArgs: function (fin) {
    var args = [];
    if (fin(this)) return args;
    while (true) {
      if (this.esOp(',')) { args.push(null); this.p++; continue; }
      var arg;
      if (this.ver().t === 'id' && this.esOp(':=', 1)) { var nom = this.sig().v; this.p++; arg = { nombre: nom.toLowerCase(), expr: this.expr() }; }
      else { this.aceptar('BYVAL'); arg = { expr: this.expr() }; }
      args.push(arg);
      if (!this.aceptarOp(',')) break;
      if (fin(this)) { args.push(null); break; }
    }
    return args;
  },
  redim: function () {
    this.p++;
    var preserve = this.aceptar('PRESERVE'), items = [];
    do {
      var nombre = this.nombre(), base = { k: 'id', nombre: nombre };
      var destino = base;
      while (this.esOp('.')) { this.p++; destino = { k: 'miembro', obj: destino, nombre: this.nombre() }; }
      this.esperarOp('(');
      var dims = [];
      do {
        var a = this.expr(), b = null;
        if (this.aceptar('TO')) { b = this.expr(); dims.push([a, b]); } else dims.push([null, a]);
      } while (this.aceptarOp(','));
      this.esperarOp(')');
      var tipo = null;
      if (this.aceptar('AS')) tipo = this.tipoDecl();
      items.push({ destino: destino, dims: dims, tipo: tipo });
    } while (this.aceptarOp(','));
    this.terminarSentencia();
    return { k: 'redim', preserve: preserve, items: items };
  },
  si: function () {
    this.p++;
    var cond = this.expr();
    this.esperar('THEN');
    var self = this;
    if (this.ver().t !== 'nl' || this.ver().v === ':') {
      // If en una sola línea: If c Then a: b Else c: d
      if (this.ver().t === 'nl' && this.ver().v === ':') this.p++;
      var antes = this.enIfLinea; this.enIfLinea = true;
      var entonces = this.sentenciasLinea(), sino = null;
      if (this.aceptar('ELSE')) sino = this.sentenciasLinea();
      this.enIfLinea = antes;
      if (this.ver().t === 'nl') this.p++;
      return { k: 'if', ramas: [{ cond: cond, cuerpo: entonces }], sino: sino };
    }
    var ramas = [], sinoB = null;
    var cuerpo = this.bloque(function () { return self.es('ELSEIF') || self.es('ELSE') || (self.es('END') && self.es('IF', 1)) || self.es('ENDIF'); });
    ramas.push({ cond: cond, cuerpo: cuerpo });
    while (true) {
      if (this.aceptar('ELSEIF')) {
        var c2 = this.expr(); this.esperar('THEN'); this.terminarSentencia();
        ramas.push({ cond: c2, cuerpo: this.bloque(function () { return self.es('ELSEIF') || self.es('ELSE') || (self.es('END') && self.es('IF', 1)) || self.es('ENDIF'); }) });
        continue;
      }
      if (this.es('ELSE') && this.es('IF', 1)) {
        this.p += 2; var c3 = this.expr(); this.esperar('THEN'); this.terminarSentencia();
        ramas.push({ cond: c3, cuerpo: this.bloque(function () { return self.es('ELSEIF') || self.es('ELSE') || (self.es('END') && self.es('IF', 1)) || self.es('ENDIF'); }) });
        continue;
      }
      if (this.aceptar('ELSE')) {
        if (this.ver().t === 'nl' && this.ver().v === ':') this.p++;
        sinoB = this.bloque(function () { return (self.es('END') && self.es('IF', 1)) || self.es('ENDIF'); });
        continue;
      }
      break;
    }
    if (this.aceptar('ENDIF')) {} else { this.esperar('END'); this.esperar('IF'); }
    this.terminarSentencia();
    return { k: 'if', ramas: ramas, sino: sinoB };
  },
  sentenciasLinea: function () {
    var lista = [];
    while (true) {
      var tk = this.ver();
      if (tk.t === 'eof' || (tk.t === 'nl' && tk.v === '\n') || this.es('ELSE')) break;
      if (tk.t === 'nl') { this.p++; continue; }
      var s = this.sentencia();
      if (s) lista.push(s);
      // sentencia() ya consumió el separador (":" o salto de línea). Si fue un salto, terminó el If.
      var prev = this.ver(-1);
      if (prev && prev.t === 'nl' && prev.v === '\n') { this.p--; break; }
    }
    return lista;
  },
  seleccion: function () {
    this.p++; this.esperar('CASE');
    var expr = this.expr(); this.terminarSentencia();
    var casos = [], sino = null, self = this;
    var finCaso = function () { return self.es('CASE') || (self.es('END') && self.es('SELECT', 1)); };
    this.saltarNl();
    while (this.aceptar('CASE')) {
      if (this.aceptar('ELSE')) { if (this.ver().t === 'nl' && this.ver().v === ':') this.p++; else this.terminarSentencia(); sino = this.bloque(finCaso); continue; }
      var conds = [];
      do {
        if (this.aceptar('IS')) {
          var op = this.sig().v;
          conds.push({ tipo: 'is', op: op, expr: this.expr() });
        } else {
          var a = this.expr();
          if (this.aceptar('TO')) conds.push({ tipo: 'rango', desde: a, hasta: this.expr() });
          else conds.push({ tipo: 'val', expr: a });
        }
      } while (this.aceptarOp(','));
      if (this.ver().t === 'nl' && this.ver().v === ':') this.p++; else this.terminarSentencia();
      casos.push({ conds: conds, cuerpo: this.bloque(finCaso) });
    }
    this.esperar('END'); this.esperar('SELECT'); this.terminarSentencia();
    return { k: 'select', expr: expr, casos: casos, sino: sino };
  },
  para: function () {
    this.p++;
    var self = this;
    if (this.aceptar('EACH')) {
      var v = this.postfijo(false); this.esperar('IN');
      var col = this.expr(); this.terminarSentencia();
      var cuerpo = this.bloque(function () { return self.es('NEXT'); });
      this.finNext();
      return { k: 'foreach', var: v, coleccion: col, cuerpo: cuerpo };
    }
    var vr = this.postfijo(false);
    this.esperarOp('=');
    var desde = this.expr(); this.esperar('TO');
    var hasta = this.expr(), paso = null;
    if (this.aceptar('STEP')) paso = this.expr();
    this.terminarSentencia();
    var cuerpo2 = this.bloque(function () { return self.es('NEXT'); });
    this.finNext();
    return { k: 'for', var: vr, desde: desde, hasta: hasta, paso: paso, cuerpo: cuerpo2 };
  },
  finNext: function () {
    this.esperar('NEXT');
    // "Next i, j" cierra dos bucles: se deja un "Next j" sintético para el de afuera
    if (!this.finSentencia()) {
      this.nombre();
      if (this.aceptarOp(',')) {
        this.p--; this.toks[this.p] = { t: 'id', v: 'Next', mayus: 'NEXT', linea: this.ver().linea };
        return;
      }
    }
    this.terminarSentencia();
  },
  hacer: function () {
    this.p++;
    var pre = null, condPre = null, self = this;
    if (this.es('WHILE') || this.es('UNTIL')) { pre = this.sig().mayus; condPre = this.expr(); }
    this.terminarSentencia();
    var cuerpo = this.bloque(function () { return self.es('LOOP'); });
    this.p++;
    var post = null, condPost = null;
    if (this.es('WHILE') || this.es('UNTIL')) { post = this.sig().mayus; condPost = this.expr(); }
    this.terminarSentencia();
    return { k: 'do', pre: pre, condPre: condPre, post: post, condPost: condPost, cuerpo: cuerpo };
  },
  mientras: function () {
    this.p++;
    var cond = this.expr(), self = this;
    this.terminarSentencia();
    var cuerpo = this.bloque(function () { return self.es('WEND') || (self.es('END') && self.es('WHILE', 1)); });
    if (this.aceptar('WEND')) {} else this.p += 2;
    this.terminarSentencia();
    return { k: 'do', pre: 'WHILE', condPre: cond, cuerpo: cuerpo, esWhile: true };
  },
  con: function () {
    this.p++;
    var obj = this.expr(), self = this;
    this.terminarSentencia();
    var cuerpo = this.bloque(function () { return self.es('END') && self.es('WITH', 1); });
    this.p += 2; this.terminarSentencia();
    return { k: 'with', obj: obj, cuerpo: cuerpo };
  },
  enError: function () {
    this.p++;
    if (this.aceptar('LOCAL')) {}
    if (!this.aceptar('ERROR')) throw this.error('Solo se soporta "On Error"');
    var r;
    if (this.aceptar('RESUME')) { this.esperar('NEXT'); r = { k: 'onerror', modo: 'siguiente' }; }
    else {
      this.esperar('GOTO');
      var et = this.sig();
      if (et.t === 'num' && et.v === 0) r = { k: 'onerror', modo: 'cero' };
      else if (et.t === 'op' && et.v === '-') { this.sig(); r = { k: 'onerror', modo: 'cero' }; }
      else r = { k: 'onerror', modo: 'goto', etiqueta: String(et.v).toLowerCase() };
    }
    this.terminarSentencia();
    return r;
  },
  // ── Expresiones ──
  expr: function () { return this.binario(0); },
  binario: function (nivel) {
    var NIVELES = [['IMP'], ['EQV'], ['XOR'], ['OR', 'ORELSE'], ['AND', 'ANDALSO']];
    if (nivel < NIVELES.length) {
      var a = this.binario(nivel + 1);
      while (true) {
        var tk = this.ver();
        if (tk.t === 'id' && !tk.corchete && NIVELES[nivel].indexOf(tk.mayus) !== -1) { this.p++; a = { k: 'bin', op: tk.mayus.replace('ELSE', '').replace('ALSO', ''), a: a, b: this.binario(nivel + 1) }; }
        else return a;
      }
    }
    return this.negacion();
  },
  negacion: function () {
    if (this.aceptar('NOT')) return { k: 'un', op: 'NOT', a: this.negacion() };
    return this.comparacion();
  },
  comparacion: function () {
    var a = this.concat();
    while (true) {
      var tk = this.ver();
      if (tk.t === 'op' && (tk.v === '=' || tk.v === '<>' || tk.v === '<' || tk.v === '>' || tk.v === '<=' || tk.v === '>=')) { this.p++; a = { k: 'bin', op: tk.v, a: a, b: this.concat() }; continue; }
      if (this.es('LIKE')) { this.p++; a = { k: 'bin', op: 'LIKE', a: a, b: this.concat() }; continue; }
      if (this.es('IS')) { this.p++; a = { k: 'bin', op: 'IS', a: a, b: this.concat() }; continue; }
      return a;
    }
  },
  concat: function () {
    var a = this.suma();
    while (this.esOp('&')) { this.p++; a = { k: 'bin', op: '&', a: a, b: this.suma() }; }
    return a;
  },
  suma: function () {
    var a = this.nivelMod();
    while (this.esOp('+') || this.esOp('-')) { var op = this.sig().v; a = { k: 'bin', op: op, a: a, b: this.nivelMod() }; }
    return a;
  },
  nivelMod: function () {
    var a = this.divEntera();
    while (this.es('MOD')) { this.p++; a = { k: 'bin', op: 'MOD', a: a, b: this.divEntera() }; }
    return a;
  },
  divEntera: function () {
    var a = this.producto();
    while (this.esOp('\\')) { this.p++; a = { k: 'bin', op: '\\', a: a, b: this.producto() }; }
    return a;
  },
  producto: function () {
    var a = this.unario();
    while (this.esOp('*') || this.esOp('/')) { var op = this.sig().v; a = { k: 'bin', op: op, a: a, b: this.unario() }; }
    return a;
  },
  unario: function () {
    if (this.aceptarOp('-')) return { k: 'un', op: '-', a: this.unario() };
    if (this.aceptarOp('+')) return this.unario();
    return this.potencia();
  },
  potencia: function () {
    var a = this.primario();
    while (this.esOp('^')) {
      this.p++;
      var b = this.esOp('-') ? (this.p++, { k: 'un', op: '-', a: this.primario() }) : this.primario();
      a = { k: 'bin', op: '^', a: a, b: b };
    }
    return a;
  },
  primario: function () {
    var tk = this.ver();
    if (tk.t === 'num') { this.p++; return { k: 'lit', v: tk.v }; }
    if (tk.t === 'str') { this.p++; return { k: 'lit', v: tk.v }; }
    if (tk.t === 'fecha') { this.p++; return { k: 'fecha', v: tk.v }; }
    if (tk.t === 'op' && tk.v === '(') {
      this.p++; var e = this.expr(); this.esperarOp(')');
      return this.postfijoDesde({ k: 'paren', a: e }, false);
    }
    if (this.es('NEW')) { this.p++; var cl = this.nombre(); while (this.aceptarOp('.')) cl += '.' + this.nombre(); return { k: 'new', clase: cl.toLowerCase() }; }
    if (this.es('TYPEOF')) { this.p++; var ex = this.postfijo(false); this.esperar('IS'); var t = this.nombre(); while (this.aceptarOp('.')) t = this.nombre(); return { k: 'typeof', expr: ex, tipo: t.toLowerCase() }; }
    if (this.es('ADDRESSOF')) { this.p++; return { k: 'lit', v: this.nombre() }; }
    if (tk.t === 'id' || (tk.t === 'op' && (tk.v === '.' || tk.v === '!'))) return this.postfijo(false);
    throw this.error('Expresión no válida cerca de "' + (tk.v === '\n' ? 'fin de línea' : tk.v) + '"');
  },
  postfijo: function (enSentencia) {
    var tk = this.ver(), base;
    if (tk.t === 'op' && tk.v === '.') { this.p++; base = { k: 'miembro', obj: null, nombre: this.nombreMiembro() }; }
    else if (tk.t === 'op' && tk.v === '!') { this.p++; base = { k: 'bang', obj: null, nombre: this.nombreMiembro() }; }
    else {
      this.p++;
      if (tk.t !== 'id') throw this.error('Se esperaba un nombre', tk);
      // [A1], [Hoja2!B3:C4], [SUMA(A1:A3)]: atajo de Evaluate
      if (tk.corchete && (/^\$?[A-Za-z]{1,3}\$?\d+(:\$?[A-Za-z]{1,3}\$?\d+)?$/.test(tk.v) || /[!:()+\-*\/ ,]/.test(tk.v))) base = { k: 'corchete', texto: tk.v };
      else base = { k: 'id', nombre: tk.v };
    }
    return this.postfijoDesde(base, enSentencia);
  },
  nombreMiembro: function () {
    var tk = this.sig();
    if (!tk || tk.t !== 'id') throw this.error('Se esperaba el nombre de una propiedad o método', tk);
    return tk.v;
  },
  postfijoDesde: function (e, enSentencia) {
    while (true) {
      var tk = this.ver();
      if (tk.t === 'op' && tk.v === '.') { this.p++; e = { k: 'miembro', obj: e, nombre: this.nombreMiembro() }; continue; }
      if (tk.t === 'op' && tk.v === '!' && this.ver(1).t === 'id') { this.p++; e = { k: 'bang', obj: e, nombre: this.nombreMiembro() }; continue; }
      if (tk.t === 'op' && tk.v === '(') {
        // En una sentencia, "Foo (1), 2" pasa (1) como argumento: el espacio antes del
        // paréntesis indica que empiezan los argumentos sin paréntesis.
        if (enSentencia && tk.espacio && (e.k === 'id' || e.k === 'miembro')) {
          var guardar = this.p;
          // ¿Es "Foo (a)" seguido del fin? Entonces da igual: se trata como llamada.
          this.p++;
          var prof = 1;
          while (prof > 0 && this.ver().t !== 'eof' && this.ver().t !== 'nl') { if (this.esOp('(')) prof++; else if (this.esOp(')')) prof--; this.p++; }
          var cierraSentencia = this.finSentencia() || this.esOp('=') || this.esOp('.');
          this.p = guardar;
          if (!cierraSentencia) return e;
        }
        this.p++;
        var self = this;
        var args = this.listaArgs(function (p) { return p.esOp(')'); });
        this.esperarOp(')');
        e = { k: 'llamar', fn: e, args: args };
        continue;
      }
      return e;
    }
  }
};
function parsearModulo(codigo, nombre) {
  var p = new Parser(tokenizar(codigo, nombre), nombre);
  return p.modulo_();
}

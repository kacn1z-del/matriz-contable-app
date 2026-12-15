/* Motor VBA de Matriz Contable CR — generado por vba/construir.js desde vba/src. No editar a mano. */
var MotorVBA = (function () {
// ── 01-ovba.js ──
// ════════════════════════════════════════════════════════════════
// 1) EXTRAER EL CÓDIGO VBA DE UN ARCHIVO DE EXCEL
// Un .xlsm/.xlam guarda las macros en xl/vbaProject.bin (un archivo OLE,
// como los .xls viejos). Dentro, cada módulo es un "stream" comprimido con
// el algoritmo de MS-OVBA; el stream VBA/dir (también comprimido) dice cómo
// se llama cada módulo y desde qué byte empieza su código fuente.
// ════════════════════════════════════════════════════════════════
var PAGINAS_CODIGO = {
  874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5',
  1250: 'windows-1250', 1251: 'windows-1251', 1252: 'windows-1252', 1253: 'windows-1253', 1254: 'windows-1254',
  1255: 'windows-1255', 1256: 'windows-1256', 1257: 'windows-1257', 1258: 'windows-1258', 10000: 'macintosh', 65001: 'utf-8'
};
function aBytes(x) {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  if (Array.isArray(x)) return Uint8Array.from(x);
  if (typeof x === 'string') { var u = new Uint8Array(x.length); for (var i = 0; i < x.length; i++) u[i] = x.charCodeAt(i) & 255; return u; }
  if (x && x.buffer) return new Uint8Array(x.buffer, x.byteOffset || 0, x.byteLength);
  return new Uint8Array(0);
}
function decodificarTexto(bytes, pagina) {
  var etiqueta = PAGINAS_CODIGO[pagina] || 'windows-1252';
  try { return new TextDecoder(etiqueta).decode(bytes); }
  catch (e) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return s; }
}
// MS-OVBA 2.4.1: descompresión por "chunks" de 4096 bytes
function descomprimirOVBA(buf, inicio) {
  inicio = inicio || 0;
  if (buf[inicio] !== 1) throw new Error('El código VBA no tiene el formato comprimido esperado');
  var out = [], pos = inicio + 1;
  while (pos < buf.length - 1) {
    var cab = buf[pos] | (buf[pos + 1] << 8);
    var tam = (cab & 0x0FFF) + 3, comprimido = (cab >> 15) & 1;
    var finChunk = Math.min(buf.length, pos + tam);
    pos += 2;
    var inicioSalida = out.length;
    if (!comprimido) {
      for (var k = 0; k < 4096 && pos < buf.length; k++) out.push(buf[pos++]);
      continue;
    }
    while (pos < finChunk) {
      var banderas = buf[pos++];
      for (var bit = 0; bit < 8 && pos < finChunk; bit++) {
        if (((banderas >> bit) & 1) === 0) { out.push(buf[pos++]); continue; }
        var token = buf[pos] | (buf[pos + 1] << 8); pos += 2;
        var d = out.length - inicioSalida;
        var bits = Math.max(Math.ceil(Math.log2(d)), 4);
        var mascaraLargo = 0xFFFF >> bits;
        var largo = (token & mascaraLargo) + 3;
        var desplaz = ((token & (~mascaraLargo & 0xFFFF)) >> (16 - bits)) + 1;
        var desde = out.length - desplaz;
        for (var j = 0; j < largo; j++) out.push(out[desde + j]);
      }
    }
  }
  return Uint8Array.from(out);
}
// Recorre los registros del stream "dir" (MS-OVBA 2.3.4.2)
function leerDirVBA(dir) {
  var p = 0, pagina = 1252, modulos = [], actual = null, nombreProyecto = '';
  function u16(i) { return dir[i] | (dir[i + 1] << 8); }
  function u32(i) { return (dir[i] | (dir[i + 1] << 8) | (dir[i + 2] << 16) | (dir[i + 3] << 24)) >>> 0; }
  while (p + 6 <= dir.length) {
    var id = u16(p), tam = u32(p + 2), dato = p + 6;
    if (id === 0x0009) { p = dato + 6; continue; }       // PROJECTVERSION: el tamaño dice 4 pero son 6
    var bytes = dir.subarray(dato, dato + tam);
    if (id === 0x0003) pagina = u16(dato);
    else if (id === 0x0004) nombreProyecto = decodificarTexto(bytes, pagina);
    else if (id === 0x0019) { actual = { nombre: decodificarTexto(bytes, pagina), stream: '', desplazamiento: 0, tipo: 'modulo' }; modulos.push(actual); }
    else if (id === 0x0047 && actual) { try { var n = new TextDecoder('utf-16le').decode(bytes); if (n) actual.nombre = n; } catch (e) {} }
    else if (id === 0x001A && actual) actual.stream = decodificarTexto(bytes, pagina);
    else if (id === 0x0031 && actual) actual.desplazamiento = u32(dato);
    else if (id === 0x0021 && actual) actual.tipo = 'modulo';
    else if (id === 0x0022 && actual) actual.tipo = 'clase';
    else if (id === 0x0025 && actual) actual.soloLectura = true;
    else if (id === 0x0028 && actual) actual.privado = true;
    p = dato + tam;
  }
  return { pagina: pagina, nombreProyecto: nombreProyecto, modulos: modulos };
}
// El stream PROJECT (texto plano) distingue Document= (hojas/ThisWorkbook),
// Class= (módulos de clase) y BaseClass= (formularios de usuario)
function leerProyectoTexto(txt) {
  var tipos = {};
  String(txt || '').split(/\r?\n/).forEach(function (l) {
    var m = /^(Document|Module|Class|BaseClass)=([^\/\r\n]+)/.exec(l);
    if (m) tipos[m[2].trim().toLowerCase()] = { Document: 'documento', Module: 'modulo', Class: 'clase', BaseClass: 'formulario' }[m[1]];
  });
  return tipos;
}
// cfb: objeto de XLSX.CFB.read (lista FullPaths + FileIndex). Devuelve
// { proyecto, modulos: [{ nombre, tipo, codigo }] } o null si no hay VBA.
function extraerVBAdeCFB(cfb) {
  if (!cfb || !cfb.FullPaths) return null;
  function buscar(sufijo) {
    sufijo = sufijo.toLowerCase();
    for (var i = 0; i < cfb.FullPaths.length; i++) {
      var fp = String(cfb.FullPaths[i]).toLowerCase();
      if (fp.slice(-sufijo.length) === sufijo && cfb.FileIndex[i] && cfb.FileIndex[i].content) return { ruta: cfb.FullPaths[i], datos: aBytes(cfb.FileIndex[i].content) };
    }
    return null;
  }
  var dirE = buscar('/vba/dir');
  if (!dirE) return null;
  var base = dirE.ruta.slice(0, dirE.ruta.length - 'dir'.length); // ".../VBA/"
  var raiz = base.replace(/VBA\/$/i, '');
  var info = leerDirVBA(descomprimirOVBA(dirE.datos, 0));
  var tipos = {};
  for (var i = 0; i < cfb.FullPaths.length; i++) {
    if (String(cfb.FullPaths[i]).toLowerCase() === (raiz + 'PROJECT').toLowerCase() && cfb.FileIndex[i].content) {
      tipos = leerProyectoTexto(decodificarTexto(aBytes(cfb.FileIndex[i].content), info.pagina));
    }
  }
  var modulos = [];
  info.modulos.forEach(function (m) {
    var s = null;
    for (var i = 0; i < cfb.FullPaths.length; i++) {
      if (String(cfb.FullPaths[i]).toLowerCase() === (base + m.stream).toLowerCase() && cfb.FileIndex[i].content) { s = aBytes(cfb.FileIndex[i].content); break; }
    }
    if (!s) return;
    var codigo = '';
    try { codigo = decodificarTexto(descomprimirOVBA(s, m.desplazamiento), info.pagina); } catch (e) { codigo = "' (No se pudo leer el código de este módulo: " + e.message + ')'; }
    var tipo = tipos[m.nombre.toLowerCase()] || m.tipo;
    var mod = { nombre: m.nombre, tipo: tipo, codigo: codigo.replace(/\r\n?/g, '\n') };
    // Formulario: su diseño vive en un almacenamiento con el nombre del flujo del módulo
    if (tipo === 'formulario') { try { mod.formulario = formularioDeCFB(cfb, raiz + (m.stream || m.nombre) + '/'); } catch (e) { mod.formulario = null; } }
    modulos.push(mod);
  });
  return { proyecto: info.nombreProyecto, pagina: info.pagina, modulos: modulos };
}

// ── 02-lexico.js ──
// ════════════════════════════════════════════════════════════════
// 2) ANALIZADOR LÉXICO: texto VBA → lista de tokens
// Tipos: id, num, str, fecha, op, nl (fin de sentencia: salto de línea o ":"), eof
// ════════════════════════════════════════════════════════════════
function ErrorSintaxis(msg, linea, modulo) {
  var e = new Error(msg + (linea ? ' (línea ' + linea + (modulo ? ' de ' + modulo : '') + ')' : ''));
  e.esSintaxis = true; e.linea = linea; e.modulo = modulo;
  return e;
}
var RX_FECHA_LITERAL = /^#\s*(\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}(\s+\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?)?|\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?)\s*#/i;
// "&" o "#" pegados a un nombre son sufijo de tipo (Dim n&, total# = 0) solo si
// después viene el final de la sentencia, una coma, un paréntesis, "=" o "As";
// si no, son el operador de concatenar (a& "x") o el número de archivo.
function esSufijoTipo(src, k) {
  var resto = src.substr(k, 12);
  return /^[ \t]*($|[\r\n,):=]|As\b)/i.test(resto) && !/^[ \t]*:=/.test(resto);
}
function tokenizar(src, modulo) {
  var toks = [], i = 0, n = src.length, linea = 1;
  // Une las líneas que terminan en " _" (continuación)
  src = src.replace(/[ \t]_[ \t]*\r?\n/g, function () { return '  '; });
  n = src.length;
  function push(t, v, extra) {
    var tk = { t: t, v: v, linea: linea };
    if (extra) for (var k in extra) tk[k] = extra[k];
    toks.push(tk);
    return tk;
  }
  var inicioLinea = true;
  while (i < n) {
    var c = src.charAt(i);
    if (c === '\n') { push('nl', '\n'); linea++; i++; inicioLinea = true; continue; }
    if (c === '\r') { i++; continue; }
    if (c === ' ' || c === '\t' || c === ' ') { i++; continue; }
    var espacio = i > 0 && /[ \t]/.test(src.charAt(i - 1));
    // Comentario: ' ...  o  Rem ...
    if (c === "'" || (/^rem\b/i.test(src.substr(i, 4)) && (inicioLinea || (toks.length && toks[toks.length - 1].t === 'nl')))) {
      while (i < n && src.charAt(i) !== '\n') i++;
      continue;
    }
    inicioLinea = false;
    if (c === ':') {
      if (src.charAt(i + 1) === '=') { push('op', ':='); i += 2; continue; }
      push('nl', ':'); i++; continue;
    }
    if (c === '"') {
      var s = ''; i++;
      while (i < n) {
        var ch = src.charAt(i);
        if (ch === '"') { if (src.charAt(i + 1) === '"') { s += '"'; i += 2; continue; } i++; break; }
        if (ch === '\n') break;
        s += ch; i++;
      }
      push('str', s); continue;
    }
    if (c === '#') {
      var mf = RX_FECHA_LITERAL.exec(src.substr(i, 40));
      if (mf) { push('fecha', mf[1].trim()); i += mf[0].length; continue; }
      push('op', '#'); i++; continue;
    }
    if (c === '&' && /[hHoO]/.test(src.charAt(i + 1))) {
      var base = /[hH]/.test(src.charAt(i + 1)) ? 16 : 8, j = i + 2, dig = '';
      while (j < n && (base === 16 ? /[0-9a-fA-F]/ : /[0-7]/).test(src.charAt(j))) dig += src.charAt(j++);
      if (dig) {
        if (/[&%^]/.test(src.charAt(j))) j++;
        var vNum = parseInt(dig, base);
        // &HFFFF (Integer) y &HFFFFFFFF (Long) son negativos en VBA
        if (src.charAt(j - 1) !== '&' && dig.length <= 4 && vNum > 0x7FFF) vNum -= 0x10000;
        else if (dig.length > 4 && dig.length <= 8 && vNum > 0x7FFFFFFF) vNum -= 0x100000000;
        push('num', vNum); i = j; continue;
      }
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src.charAt(i + 1)))) {
      var mN = /^(\d*\.?\d+(?:[eEdD][+\-]?\d+)?|\d+\.)/.exec(src.substr(i, 60));
      var txt = mN[0];
      i += txt.length;
      if (/[%&!#@^]/.test(src.charAt(i))) i++;
      push('num', parseFloat(txt.replace(/[dD]/, 'e')), { espacio: espacio }); continue;
    }
    if (c === '[') {
      var cierre = src.indexOf(']', i);
      if (cierre > i) { push('id', src.slice(i + 1, cierre), { espacio: espacio, corchete: true }); i = cierre + 1; continue; }
    }
    if (/[A-Za-z_À-ɏ]/.test(c)) {
      var j2 = i;
      while (j2 < n && /[A-Za-z0-9_À-ɏ]/.test(src.charAt(j2))) j2++;
      var nombre = src.slice(i, j2);
      // Sufijos de tipo: Left$, n%, x&, d#, s!, c@
      if (/[$%@]/.test(src.charAt(j2)) && !/[A-Za-z0-9_]/.test(src.charAt(j2 + 1) || '')) j2++;
      else if (/[&#]/.test(src.charAt(j2)) && esSufijoTipo(src, j2 + 1)) j2++;
      else if (src.charAt(j2) === '!' && !/[A-Za-z_\[]/.test(src.charAt(j2 + 1) || '')) j2++;
      push('id', nombre, { espacio: espacio, mayus: nombre.toUpperCase() });
      i = j2; continue;
    }
    var dos = src.substr(i, 2);
    if (dos === '<>' || dos === '<=' || dos === '>=' || dos === '=<' || dos === '=>') {
      push('op', dos === '=<' ? '<=' : dos === '=>' ? '>=' : dos, { espacio: espacio }); i += 2; continue;
    }
    if ('+-*/\\^&=<>(),.;!'.indexOf(c) !== -1) { push('op', c, { espacio: espacio }); i++; continue; }
    throw ErrorSintaxis('Carácter inesperado "' + c + '"', linea, modulo);
  }
  push('nl', '\n');
  push('eof', null);
  return toks;
}

// ── 03-parser.js ──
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

// ── 04-valores.js ──
// ════════════════════════════════════════════════════════════════
// 4) VALORES DE VBA: Empty, Null, Nothing, fechas, arreglos, errores
// ════════════════════════════════════════════════════════════════
var CONFIG = { decimal: ',', miles: '.', formatoFecha: 'dd/mm/yyyy', limitePasos: 50000000 };
function Especial(nombre) { this.nombre = nombre; }
Especial.prototype.toString = function () { return this.nombre; };
var VACIO = new Especial('Empty');
var NULO = new Especial('Null');
var FALTANTE = new Especial('Missing');
// Fecha = número de serie de Excel/OLE (días desde 30/12/1899, fracción = hora)
function Fecha(serie) { this.s = serie; }
Fecha.prototype.valueOf = function () { return this.s; };
var MS_DIA = 86400000, EPOCA_OLE = Date.UTC(1899, 11, 30);
function fechaDeComponentes(a, m, d, h, mi, s) {
  var t = Date.UTC(a, m - 1, d, h || 0, mi || 0, s || 0);
  return new Fecha(Math.round((t - EPOCA_OLE) / 1000) / 86400);
}
function componentesDeFecha(f) {
  var serie = f instanceof Fecha ? f.s : Number(f);
  var ms = Math.round(serie * 86400) * 1000;
  var d = new Date(EPOCA_OLE + ms);
  return { a: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), ds: d.getUTCDay() };
}
function ahoraFecha() {
  var d = new Date();
  return fechaDeComponentes(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
}
function dos(n) { return (n < 10 ? '0' : '') + n; }
function textoDeFecha(f) {
  var c = componentesDeFecha(f), serie = f.s, frac = serie - Math.floor(serie);
  var txtF = dos(c.d) + '/' + dos(c.m) + '/' + c.a;
  var txtH = dos(c.h) + ':' + dos(c.mi) + ':' + dos(c.s);
  if (Math.floor(serie) === 0 && frac) return txtH;
  return frac ? txtF + ' ' + txtH : txtF;
}
// Interpreta un texto como fecha (dd/mm/aaaa, aaaa-mm-dd, "15 de marzo de 2024", hh:mm)
var MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
var MESES_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function fechaDeTexto(t, literalVBA) {
  t = String(t).trim();
  var m, h = 0, mi = 0, s = 0;
  var mh = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|a\.?\s?m\.?|p\.?\s?m\.?)?\s*$/i.exec(t);
  if (mh) {
    h = +mh[1]; mi = +mh[2]; s = +(mh[3] || 0);
    var ampm = (mh[4] || '').toLowerCase().replace(/[\s.]/g, '');
    if (ampm === 'pm' && h < 12) h += 12; if (ampm === 'am' && h === 12) h = 0;
    t = t.slice(0, mh.index).trim();
    if (!t) return new Fecha((h * 3600 + mi * 60 + s) / 86400);
  }
  if ((m = /^(\d{4})[\-\/](\d{1,2})[\-\/](\d{1,2})$/.exec(t))) return fechaDeComponentes(+m[1], +m[2], +m[3], h, mi, s);
  if ((m = /^(\d{1,2})[\-\/.](\d{1,2})[\-\/.](\d{2,4})$/.exec(t))) {
    var a = +m[3]; if (a < 100) a += a < 30 ? 2000 : 1900;
    // Los literales #m/d/aaaa# de VBA van en formato de EE. UU.; los textos, en el de la región (d/m/aaaa)
    return literalVBA ? fechaDeComponentes(a, +m[1], +m[2], h, mi, s) : fechaDeComponentes(a, +m[2], +m[1], h, mi, s);
  }
  var tl = t.toLowerCase().replace(/,/g, ' ').replace(/\s+de\s+/g, ' ').replace(/\s+/g, ' ');
  var partes = tl.split(' ');
  if (partes.length === 3) {
    var idx = function (x) { var i = MESES_ES.indexOf(x); if (i === -1) i = MESES_EN.indexOf(x); if (i === -1) { MESES_ES.some(function (n, k) { if (x.length >= 3 && n.indexOf(x) === 0) { i = k; return true; } }); } if (i === -1) { MESES_EN.some(function (n, k) { if (x.length >= 3 && n.indexOf(x) === 0) { i = k; return true; } }); } return i; };
    var im = idx(partes[1]);
    if (im !== -1 && /^\d+$/.test(partes[0]) && /^\d+$/.test(partes[2])) return fechaDeComponentes(+partes[2], im + 1, +partes[0], h, mi, s);
    im = idx(partes[0]);
    if (im !== -1 && /^\d+$/.test(partes[1]) && /^\d+$/.test(partes[2])) return fechaDeComponentes(+partes[2], im + 1, +partes[1], h, mi, s);
  }
  return null;
}
// ── Errores en tiempo de ejecución ──
function ErrorVBA(numero, descripcion) {
  this.numero = numero; this.descripcion = descripcion || DESCRIPCIONES_ERROR[numero] || ('Error ' + numero);
  this.message = this.descripcion;
}
ErrorVBA.prototype = Object.create(Error.prototype);
ErrorVBA.prototype.name = 'ErrorVBA';
var DESCRIPCIONES_ERROR = {
  5: 'Llamada a un procedimiento o argumento no válido', 6: 'Desbordamiento', 9: 'El subíndice está fuera del intervalo',
  11: 'División por cero', 13: 'No coinciden los tipos', 91: 'Variable de objeto o bloque With no establecido',
  92: 'Bucle For no inicializado', 94: 'Uso no válido de Null', 424: 'Se requiere un objeto', 438: 'El objeto no admite esta propiedad o método',
  449: 'Argumento no opcional', 450: 'Número de argumentos incorrecto', 457: 'Esta clave ya está asociada a un elemento de esta colección',
  1004: 'Error definido por la aplicación o el objeto', 35: 'Sub o Function no definida', 10: 'La matriz está fija o temporalmente bloqueada',
  7: 'Memoria insuficiente', 28: 'Espacio de pila insuficiente', 20: 'Resume sin error', 3: 'Return sin GoSub', 76: 'No se encontró la ruta de acceso',
  429: 'ActiveX no puede crear el objeto', 32809: 'Esta función no está disponible en Matriz Contable'
};
function err(n, d) { return new ErrorVBA(n, d); }
// ── Arreglos ──
function ArregloVBA(limites, valorInicial) {
  this.lim = limites; // [[lb, ub], ...]
  var total = limites.length ? 1 : 0;
  limites.forEach(function (l) { total *= Math.max(0, l[1] - l[0] + 1); });
  if (total > 20000000) throw err(7);
  this.datos = new Array(total);
  var ini = valorInicial === undefined ? VACIO : valorInicial;
  for (var i = 0; i < total; i++) this.datos[i] = typeof ini === 'function' ? ini() : ini;
  this.fijo = false;
  this.valorInicial = valorInicial;
}
ArregloVBA.prototype.indice = function (idx) {
  if (idx.length !== this.lim.length) throw err(9);
  var pos = 0;
  for (var d = 0; d < this.lim.length; d++) {
    var i = Math.round(aNumero(idx[d])), l = this.lim[d];
    if (i < l[0] || i > l[1]) throw err(9);
    pos = pos * (l[1] - l[0] + 1) + (i - l[0]);
  }
  return pos;
};
ArregloVBA.prototype.obtener = function (idx) { return this.datos[this.indice(idx)]; };
ArregloVBA.prototype.poner = function (idx, v) { this.datos[this.indice(idx)] = v; };
ArregloVBA.prototype.copiar = function () {
  var c = Object.create(ArregloVBA.prototype);
  c.lim = this.lim.map(function (l) { return l.slice(); });
  c.datos = this.datos.map(function (v) { return v instanceof ArregloVBA ? v.copiar() : v; });
  c.fijo = false; c.valorInicial = this.valorInicial;
  return c;
};
ArregloVBA.prototype.redimensionar = function (limites, preservar) {
  var nuevo = new ArregloVBA(limites, this.valorInicial);
  if (preservar && this.datos.length) {
    if (limites.length !== this.lim.length) throw err(9);
    for (var d = 0; d < limites.length - 1; d++) if (limites[d][0] !== this.lim[d][0] || limites[d][1] !== this.lim[d][1]) throw err(9, 'Con ReDim Preserve solo se puede cambiar la última dimensión');
    var self = this;
    recorrerIndices(this.lim, function (idx) {
      var u = idx[idx.length - 1], ul = limites[limites.length - 1];
      if (u >= ul[0] && u <= ul[1]) nuevo.poner(idx, self.obtener(idx));
    });
  }
  this.lim = nuevo.lim; this.datos = nuevo.datos;
};
ArregloVBA.prototype.porFilas = function () {
  // Orden de VBA para For Each: primero la primera dimensión (orden por columnas)
  var out = [], self = this;
  var lim = this.lim.slice().reverse();
  recorrerIndices(lim, function (idx) { out.push(self.obtener(idx.slice().reverse())); });
  return out;
};
function recorrerIndices(lim, fn) {
  if (!lim.length) return;
  for (var d = 0; d < lim.length; d++) if (lim[d][1] < lim[d][0]) return;
  var idx = lim.map(function (l) { return l[0]; });
  while (true) {
    fn(idx.slice());
    var d2 = idx.length - 1;
    while (d2 >= 0) { idx[d2]++; if (idx[d2] <= lim[d2][1]) break; idx[d2] = lim[d2][0]; d2--; }
    if (d2 < 0) return;
  }
}
function arregloDeLista(lista, base) {
  base = base || 0;
  var a = new ArregloVBA([[base, base + lista.length - 1]]);
  for (var i = 0; i < lista.length; i++) a.datos[i] = lista[i];
  return a;
}
function arreglo2D(filas) { // filas: [[...], ...] → arreglo (1 To n, 1 To m)
  var nf = filas.length, nc = nf ? filas[0].length : 0;
  var a = new ArregloVBA([[1, nf], [1, nc]]);
  for (var r = 0; r < nf; r++) for (var c = 0; c < nc; c++) a.datos[r * nc + c] = filas[r][c];
  return a;
}
// ── Conversiones ──
function esObjeto(v) { return v !== null && typeof v === 'object' && !(v instanceof Especial) && !(v instanceof Fecha) && !(v instanceof ArregloVBA) && !(v instanceof ErrorCelda); }
// Valor de error de una celda (#N/A, #DIV/0!…): CVErr
function ErrorCelda(codigo) { this.codigo = codigo; }
ErrorCelda.prototype.toString = function () { return 'Error ' + this.codigo; };
var CODIGOS_ERROR_CELDA = { 2000: '#NULL!', 2007: '#DIV/0!', 2015: '#VALUE!', 2023: '#REF!', 2029: '#NAME?', 2036: '#NUM!', 2042: '#N/A' };
function numeroDeTexto(t, estricto) {
  var s = String(t).trim();
  if (s === '') return estricto ? NaN : 0;
  var neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/^[₡$€]\s*|\s*[₡$€]$/g, '').replace(/[\s ]/g, '');
  var pct = false;
  if (/%$/.test(s)) { pct = true; s = s.slice(0, -1); }
  if (/^&H[0-9A-F]+$/i.test(s)) return parseInt(s.slice(2), 16);
  var dec = CONFIG.decimal, mil = dec === ',' ? '.' : ',';
  // Acepta "1.234,5" (región) y también "1234.5" cuando no hay ambigüedad
  if (s.indexOf(dec) !== -1) s = s.split(mil).join('').replace(dec, '.');
  else if (dec === ',' && /^[+\-]?\d{1,3}(\.\d{3})+$/.test(s)) s = s.split('.').join('');
  else if (dec === '.') s = s.split(',').join('');
  if (!/^[+\-]?(\d+\.?\d*|\.\d+)([eE][+\-]?\d+)?$/.test(s)) return NaN;
  var n = parseFloat(s);
  if (pct) n /= 100;
  return neg ? -n : n;
}
function aNumero(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? -1 : 0;
  if (v === VACIO || v === undefined) return 0;
  if (v instanceof Fecha) return v.s;
  if (typeof v === 'string') {
    var n = numeroDeTexto(v, true);
    if (isNaN(n)) { var f = fechaDeTexto(v); if (f) return f.s; throw err(13); }
    return n;
  }
  if (v === NULO) throw err(94);
  if (v === null) throw err(91);
  if (esObjeto(v)) return aNumero(valorPorDefecto(v));
  throw err(13);
}
function textoDeNumero(n) {
  if (!isFinite(n)) return n > 0 ? '1,#INF' : n < 0 ? '-1,#INF' : '-1,#IND';
  var t;
  if (n !== 0 && (Math.abs(n) >= 1e15 || Math.abs(n) < 1e-4) && Math.abs(n) !== 0) {
    t = Number(n.toPrecision(15)).toExponential().replace(/e\+?/, 'E+').replace('E+-', 'E-');
    t = t.replace(/\.?0+E/, 'E');
  } else t = String(Number(n.toPrecision(15)));
  return CONFIG.decimal === ',' ? t.replace('.', ',') : t;
}
function aTexto(v) {
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return textoDeNumero(v);
  if (typeof v === 'boolean') return v ? 'Verdadero' : 'Falso';
  if (v === VACIO || v === undefined) return '';
  if (v instanceof Fecha) return textoDeFecha(v);
  if (v instanceof ErrorCelda) return 'Error ' + v.codigo;
  if (v === NULO) throw err(94);
  if (v === null) throw err(91);
  if (v instanceof ArregloVBA) throw err(13);
  if (esObjeto(v)) return aTexto(valorPorDefecto(v));
  return String(v);
}
function aBooleano(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (v === VACIO || v === undefined) return false;
  if (typeof v === 'string') {
    var t = v.trim().toLowerCase();
    if (t === 'true' || t === 'verdadero') return true;
    if (t === 'false' || t === 'falso') return false;
    var n = numeroDeTexto(v, true);
    if (isNaN(n)) throw err(13);
    return n !== 0;
  }
  if (v instanceof Fecha) return v.s !== 0;
  if (v === NULO) throw err(94);
  if (esObjeto(v)) return aBooleano(valorPorDefecto(v));
  throw err(13);
}
function aFecha(v) {
  if (v instanceof Fecha) return v;
  if (typeof v === 'number') return new Fecha(v);
  if (typeof v === 'string') { var f = fechaDeTexto(v); if (f) return f; var n = numeroDeTexto(v, true); if (!isNaN(n)) return new Fecha(n); throw err(13); }
  if (v === VACIO) return new Fecha(0);
  if (esObjeto(v)) return aFecha(valorPorDefecto(v));
  throw err(13);
}
// Redondeo "de banquero" que usan CInt/CLng y Round de VBA
function redondeoBanquero(x, dec) {
  var f = Math.pow(10, dec || 0), y = x * f, r = Math.round(y);
  if (Math.abs(y % 1) === 0.5 || Math.abs(Math.abs(y - Math.trunc(y)) - 0.5) < 1e-9) r = 2 * Math.round(y / 2);
  return r / f;
}
function aEntero(v, min, max) {
  var n = redondeoBanquero(aNumero(v), 0);
  if (min !== undefined && (n < min || n > max)) throw err(6);
  return n;
}
// Propiedad por defecto de un objeto (Range → Value)
function valorPorDefecto(o) {
  if (o && typeof o.porDefecto === 'function') return o.porDefecto();
  if (o && o.__clase && o.__clase.procs && o.__clase.procs['value|propget']) throw err(438);
  throw err(438);
}
// Convierte objetos con propiedad por defecto en su valor (para operadores)
function v_(x) { return esObjeto(x) && typeof x.porDefecto === 'function' ? x.porDefecto() : x; }
function nombreTipo(v) {
  if (v === VACIO || v === undefined) return 'Empty';
  if (v === NULO) return 'Null';
  if (v === null) return 'Nothing';
  if (typeof v === 'string') return 'String';
  if (typeof v === 'boolean') return 'Boolean';
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 2147483648 ? (Math.abs(v) < 32768 ? 'Integer' : 'Long') : 'Double';
  if (v instanceof Fecha) return 'Date';
  if (v instanceof ErrorCelda) return 'Error';
  if (v instanceof ArregloVBA) { var t = v.datos.length ? nombreTipo(v.datos[0]) : 'Variant'; return (v.tipoElem || 'Variant') + '()'; }
  if (v && v.__clase) return v.__clase.nombre;
  if (v && v.tipoNombre) return v.tipoNombre;
  return 'Object';
}
function codigoVarType(v) {
  if (v === VACIO || v === undefined) return 0;
  if (v === NULO) return 1;
  if (v instanceof ArregloVBA) return 8204;
  var t = nombreTipo(v);
  return { Integer: 2, Long: 3, Double: 5, Date: 7, String: 8, Boolean: 11, Error: 10, Nothing: 9 }[t] || 9;
}
// Convierte al tipo declarado de una variable (Dim x As Long…)
function convertirATipo(v, tipo) {
  if (!tipo) return v;
  switch (tipo) {
    case 'integer': return aEntero(v, -32768, 32767);
    case 'long': case 'longlong': case 'longptr': return aEntero(v, -2147483648 * (tipo === 'long' ? 1 : 4294967296), 2147483647 * (tipo === 'long' ? 1 : 4294967296));
    case 'byte': return aEntero(v, 0, 255);
    case 'double': case 'single': case 'decimal': return aNumero(v);
    case 'currency': return Math.round(aNumero(v) * 10000) / 10000;
    case 'string': return aTexto(v);
    case 'boolean': return aBooleano(v);
    case 'date': return aFecha(v);
    default: return v;
  }
}
function valorInicialDeTipo(tipo) {
  switch (tipo && tipo.nombre) {
    case 'integer': case 'long': case 'byte': case 'double': case 'single': case 'currency': case 'decimal': case 'longlong': case 'longptr': return 0;
    case 'string': return '';
    case 'boolean': return false;
    case 'date': return new Fecha(0);
    case undefined: case null: case 'variant': return VACIO;
    default: return null; // objetos: Nothing
  }
}
var TIPOS_SIMPLES = { integer: 1, long: 1, byte: 1, double: 1, single: 1, currency: 1, decimal: 1, longlong: 1, longptr: 1, string: 1, boolean: 1, date: 1, variant: 1 };

// ── 05-interprete.js ──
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

// ── 06-biblioteca.js ──
// ════════════════════════════════════════════════════════════════
// 6) BIBLIOTECA DE VBA: funciones, constantes, Collection y Dictionary
// ════════════════════════════════════════════════════════════════
function arg(args, nombrados, i, nombre, def) {
  var v = i < args.length ? args[i] : undefined;
  if ((v === undefined || v === FALTANTE) && nombrados && nombre && nombrados[nombre] !== undefined) v = nombrados[nombre];
  if (v === undefined || v === FALTANTE) return def;
  return v;
}
function argReq(args, nombrados, i, nombre) {
  var v = arg(args, nombrados, i, nombre);
  if (v === undefined) throw err(449, 'Falta el argumento "' + nombre + '"');
  return v;
}
function N(args, n, i, nombre, def) { var v = arg(args, n, i, nombre, def); if (v === undefined) throw err(449, 'Falta el argumento "' + nombre + '"'); return aNumero(v_(v)); }
function T(args, n, i, nombre, def) { var v = arg(args, n, i, nombre, def); if (v === undefined) throw err(449, 'Falta el argumento "' + nombre + '"'); v = v_(v); if (v === NULO) return NULO; return aTexto(v); }
var COLORES_VB = { vbblack: 0, vbred: 255, vbgreen: 65280, vbyellow: 65535, vbblue: 16711680, vbmagenta: 16711935, vbcyan: 16776960, vbwhite: 16777215 };
var CONSTANTES = {
  'true': true, 'false': false, 'empty': VACIO, 'null': NULO, 'nothing': null,
  vbcrlf: '\r\n', vbnewline: '\r\n', vbcr: '\r', vblf: '\n', vbtab: '\t', vbnullstring: '', vbnullchar: '\0', vbback: '\b', vbformfeed: '\f', vbverticaltab: '\v',
  vbokonly: 0, vbokcancel: 1, vbabortretryignore: 2, vbyesnocancel: 3, vbyesno: 4, vbretrycancel: 5,
  vbcritical: 16, vbquestion: 32, vbexclamation: 48, vbinformation: 64, vbdefaultbutton1: 0, vbdefaultbutton2: 256, vbdefaultbutton3: 512, vbapplicationmodal: 0, vbsystemmodal: 4096, vbmsgboxsetforeground: 65536,
  vbok: 1, vbcancel: 2, vbabort: 3, vbretry: 4, vbignore: 5, vbyes: 6, vbno: 7,
  vbbinarycompare: 0, vbtextcompare: 1, vbdatabasecompare: 2,
  vbuppercase: 1, vblowercase: 2, vbpropercase: 3, vbunicode: 64, vbfromunicode: 128,
  vbsunday: 1, vbmonday: 2, vbtuesday: 3, vbwednesday: 4, vbthursday: 5, vbfriday: 6, vbsaturday: 7, vbusesystemdayofweek: 0, vbfirstjan1: 1, vbfirstfourdays: 2, vbfirstfullweek: 3,
  vbgeneraldate: 0, vblongdate: 1, vbshortdate: 2, vblongtime: 3, vbshorttime: 4,
  vbempty: 0, vbnull: 1, vbinteger: 2, vblong: 3, vbsingle: 4, vbdouble: 5, vbcurrency: 6, vbdate: 7, vbstring: 8, vbobject: 9, vberror: 10, vbboolean: 11, vbvariant: 12, vbdecimal: 14, vbbyte: 17, vbarray: 8192,
  vbusedefault: -2, vbtrue: -1, vbfalse: 0, vbobjecterror: -2147221504,
  vbblack: 0, vbred: 255, vbgreen: 65280, vbyellow: 65535, vbblue: 16711680, vbmagenta: 16711935, vbcyan: 16776960, vbwhite: 16777215,
  // Formularios (UserForm / MSForms)
  vbmodal: 1, vbmodeless: 0, vbformcontrolmenu: 0, vbformcode: 1, vbappwindows: 2, vbapptaskmanager: 3, vbformmdiform: 4,
  fmmultiselectsingle: 0, fmmultiselectmulti: 1, fmmultiselectextended: 2, fmstyledropdowncombo: 0, fmstyledropdownlist: 2,
  fmorientationauto: -1, fmorientationvertical: 0, fmorientationhorizontal: 1, fmtextalignleft: 1, fmtextaligncenter: 2, fmtextalignright: 3,
  fmborderstylenone: 0, fmborderstylesingle: 1, fmspecialeffectflat: 0, fmspecialeffectraised: 1, fmspecialeffectsunken: 2, fmspecialeffectetched: 3, fmspecialeffectbump: 6,
  fmbackstyletransparent: 0, fmbackstyleopaque: 1, fmscrollbarsnone: 0, fmscrollbarshorizontal: 1, fmscrollbarsvertical: 2, fmscrollbarsboth: 3,
  fmpicturesizemodeclip: 0, fmpicturesizemodestretch: 1, fmpicturesizemodezoom: 3, fmmatchentryfirstletter: 0, fmmatchentrycomplete: 1, fmmatchentrynone: 2,
  fmliststyleplain: 0, fmliststyleoption: 1, fmmousepointerdefault: 0, fmmousepointerarrow: 1, fmmousepointerhourglass: 11, fmenterfieldbehaviorselectall: 0, fmenterfieldbehaviorrecallselection: 1,
  fmcyclealltabs: 0, fmcyclecurrentform: 2, fmtabstyletabs: 0, fmtabstylebuttons: 1, fmtabstylenone: 2,
  vbkeyreturn: 13, vbkeyescape: 27, vbkeytab: 9, vbkeyback: 8, vbkeydelete: 46, vbkeyinsert: 45, vbkeyspace: 32, vbkeyup: 38, vbkeydown: 40, vbkeyleft: 37, vbkeyright: 39,
  vbkeyhome: 36, vbkeyend: 35, vbkeypageup: 33, vbkeypagedown: 34, vbkeyshift: 16, vbkeycontrol: 17, vbkeymenu: 18, vbkeyadd: 107, vbkeysubtract: 109, vbkeydecimal: 110,
  vbkeyf1: 112, vbkeyf2: 113, vbkeyf3: 114, vbkeyf4: 115, vbkeyf5: 116, vbkeyf6: 117, vbkeyf7: 118, vbkeyf8: 119, vbkeyf9: 120, vbkeyf10: 121, vbkeyf11: 122, vbkeyf12: 123, vbkey0: 48, vbkey1: 49, vbkey2: 50, vbkey3: 51, vbkey4: 52, vbkey5: 53, vbkey6: 54, vbkey7: 55, vbkey8: 56, vbkey9: 57, vbkeya: 65, vbkeyb: 66, vbkeyc: 67, vbkeyd: 68, vbkeye: 69, vbkeyf: 70, vbkeyg: 71, vbkeyh: 72, vbkeyi: 73, vbkeyj: 74, vbkeyk: 75, vbkeyl: 76, vbkeym: 77, vbkeyn: 78, vbkeyo: 79, vbkeyp: 80, vbkeyq: 81, vbkeyr: 82, vbkeys: 83, vbkeyt: 84, vbkeyu: 85, vbkeyv: 86, vbkeyw: 87, vbkeyx: 88, vbkeyy: 89, vbkeyz: 90,
  // Excel
  xlup: -4162, xldown: -4121, xltoleft: -4159, xltoright: -4161,
  xlvalues: -4163, xlformulas: -4123, xlcomments: -4144, xlpart: 2, xlwhole: 1, xlbyrows: 1, xlbycolumns: 2, xlnext: 1, xlprevious: 2,
  xlascending: 1, xldescending: 2, xlyes: 1, xlno: 2, xlguess: 0, xlsortonvalues: 0, xltoptobottom: 1, xllefttoright: 2,
  xlpastevalues: -4163, xlpasteformats: -4122, xlpasteall: -4104, xlpasteformulas: -4123, xlpastevaluesandnumberformats: 12, xlpastecolumnwidths: 8, xlpasteallexceptborders: 7,
  xlpastespecialoperationnone: -4142, xlpastespecialoperationadd: 2, xlpastespecialoperationsubtract: 3, xlpastespecialoperationmultiply: 4, xlpastespecialoperationdivide: 5,
  xlshiftdown: -4121, xlshifttoright: -4161, xlshiftup: -4162, xlshifttoleft: -4159,
  xlcenter: -4108, xlleft: -4131, xlright: -4152, xlgeneral: 1, xljustify: -4130, xltop: -4160, xlbottom: -4107, xlcenteracrossselection: 7, xlfill: 5, xldistributed: -4117,
  xlnone: -4142, xlautomatic: -4105, xlsolid: 1, xlcontinuous: 1, xldash: -4115, xldot: -4118, xldouble: -4119, xllinestylenone: -4142,
  xlthin: 2, xlmedium: -4138, xlthick: 4, xlhairline: 1,
  xledgeleft: 7, xledgetop: 8, xledgebottom: 9, xledgeright: 10, xlinsidevertical: 11, xlinsidehorizontal: 12, xldiagonaldown: 5, xldiagonalup: 6,
  xlcalculationmanual: -4135, xlcalculationautomatic: -4105, xlcalculationsemiautomatic: 2,
  xlportrait: 1, xllandscape: 2, xlpaperletter: 1, xlpapera4: 9, xlpaperlegal: 5, xldownthenover: 1, xloverthendown: 2,
  xlprinterrorsdisplayed: 0, xlprinterrorsblank: 1, xlprinterrorsdash: 2, xlprinterrorsna: 3, xlpagebreakmanual: -4135, xlpagebreakautomatic: -4105, xlpagebreaknone: -4142,
  xlcelltypeblanks: 4, xlcelltypeconstants: 2, xlcelltypeformulas: -4123, xlcelltypelastcell: 11, xlcelltypevisible: 12, xlcelltypecomments: -4144,
  xlworksheet: -4167, xlsheetvisible: -1, xlsheethidden: 0, xlsheetveryhidden: 2,
  xla1: 1, xlr1c1: -4150, xlerrdiv0: 2007, xlerrna: 2042, xlerrname: 2029, xlerrnull: 2000, xlerrnum: 2036, xlerrref: 2023, xlerrvalue: 2015,
  xlfilldefault: 0, xlfillcopy: 1, xlfillseries: 2, xlfillformats: 3, xlfillvalues: 4, xlgrowthtrend: 10, xllineartrend: 9,
  xlwait: 2, xldefault: -4143, xlnorthwestarrow: 1, xlibeam: 3,
  xlunderlinestylesingle: 2, xlunderlinestylenone: -4142, xlunderlinestyledouble: -4119,
  xlthemecoloraccent1: 5, xlthemecolordark1: 1, xlthemecolorlight1: 2,
  xlopenxmlworkbookmacroenabled: 52, xlopenxmlworkbook: 51, xlcsv: 6, xltypepdf: 0,
  xlfiltervalues: 7, xland: 1, xlor: 2, xltop10items: 3, xlfiltercopy: 2, xlfilterinplace: 1,
  xlinsideall: 0, msoTrue: -1, msofalse: 0, msotrue: -1,
  // Formas, controles de formulario y gráficos
  xlon: 1, xloff: -4146, xlmixed: 2,
  xlbuttoncontrol: 0, xlcheckbox: 1, xldropdown: 2, xleditbox: 3, xlgroupbox: 4, xllabel: 5, xllistbox: 6, xloptionbutton: 7, xlscrollbar: 8, xlspinner: 9,
  msoautoshape: 1, msocallout: 2, msochart: 3, msocomment: 4, msofreeform: 5, msogroup: 6, msoembeddedoleobject: 7, msoformcontrol: 8, msoline: 9, msolinkedoleobject: 10,
  msolinkedpicture: 11, msoolecontrolobject: 12, msopicture: 13, msoplaceholder: 14, msotexteffect: 15, msomedia: 16, msotextbox: 17, msosmartart: 24, msoshapetypemixed: -2,
  msoshaperectangle: 1, msoshaperoundedrectangle: 5, msoshapeoval: 9, msoshaperightarrow: 33, msoshapeleftarrow: 34, msoshapeuparrow: 35, msoshapedownarrow: 36, msoshapemixed: -2, msoshapenotprimitive: 138,
  msotextorientationhorizontal: 1, msotextorientationupward: 2, msotextorientationdownward: 3,
  msoalignleft: 1, msoaligncenter: 2, msoalignright: 3, msoanchortop: 1, msoanchormiddle: 3, msoanchorbottom: 4,
  msobringtofront: 0, msosendtoback: 1, msobringforward: 2, msosendbackward: 3,
  msoconnectorstraight: 1, xlmoveandsize: 1, xlmove: 2, xlfreefloating: 3,
  xlcolumnclustered: 51, xlcolumnstacked: 52, xlcolumnstacked100: 53, xl3dcolumnclustered: 54, xlbarclustered: 57, xlbarstacked: 58, xlline: 4, xllinemarkers: 65,
  xlpie: 5, xl3dpie: -4102, xldoughnut: -4120, xlarea: 1, xlareastacked: 76, xlxyscatter: -4169, xlxyscatterlines: 74, xlxyscatterlinesnomarkers: 75, xlradar: -4151, xlbubble: 15,
  xlwaterfall: 119, xlfunnel: 123, xlcolumns: 2, xlrows: 1
};
// ── Format() de VBA (lo más usado) ──
function formatearNumero(n, patron) {
  var secciones = patron.split(';');
  var sec = secciones[0];
  if (n < 0 && secciones[1] !== undefined) { sec = secciones[1]; n = -n; }
  else if (n === 0 && secciones[2] !== undefined) sec = secciones[2];
  var literalAntes = '', literalDespues = '';
  // Texto entre comillas y caracteres escapados
  sec = sec.replace(/"([^"]*)"/g, function (m, t) { return '\u0001' + t + '\u0002'; }).replace(/\\(.)/g, '\u0001$1\u0002');
  var pct = /%/.test(sec.replace(/\u0001[^\u0002]*\u0002/g, ''));
  if (pct) n *= 100;
  var mCient = /[eE][+\-]/.exec(sec);
  var cuerpo = sec.replace(/\u0001[^\u0002]*\u0002/g, '');
  var iNum = cuerpo.search(/[0#?]/), fNum = Math.max(cuerpo.lastIndexOf('0'), cuerpo.lastIndexOf('#'), cuerpo.lastIndexOf('?'));
  var bruto = sec;
  // separa la parte numérica del resto
  var mm = /^(.*?)([#0?,.]*[#0?](?:[#0?,.]*[#0?])?(?:[eE][+\-][0#]+)?|[#0?]?[.,][#0?]+)(.*)$/.exec(bruto);
  if (!mm) return bruto.replace(/[\u0001\u0002]/g, '');
  literalAntes = mm[1]; literalDespues = mm[3];
  var num = mm[2];
  var partes = num.split('.');
  var ent = partes[0], dec = partes[1] || '';
  var conMiles = /,/.test(ent);
  // Comas al final de la parte entera dividen entre 1000
  var escala = /,+$/.exec(ent); if (escala && !/[0#?]/.test(ent.slice(escala.index))) { n /= Math.pow(1000, escala[0].length); ent = ent.slice(0, escala.index); conMiles = /,/.test(ent); }
  var nDec = dec.replace(/[^0#?]/g, '').length, decMin = (dec.match(/0/g) || []).length;
  var txt;
  if (mCient) {
    txt = n.toExponential(nDec);
    var ex = /e([+\-])(\d+)/.exec(txt), mant = txt.split('e')[0];
    var digExp = (num.split(/[eE][+\-]/)[1] || '0').length;
    var expTxt = ex[2]; while (expTxt.length < digExp) expTxt = '0' + expTxt;
    txt = mant.replace('.', CONFIG.decimal) + 'E' + (ex[1] === '-' ? '-' : (/E\+/i.test(num) ? '+' : '')) + expTxt;
  } else {
    var fijo = (Math.round(Math.abs(n) * Math.pow(10, nDec) + 1e-9) / Math.pow(10, nDec)).toFixed(nDec);
    var pe = fijo.split('.'), e = pe[0], d = pe[1] || '';
    while (d.length > decMin && d.charAt(d.length - 1) === '0') d = d.slice(0, -1);
    var minEnt = (ent.match(/0/g) || []).length;
    if (e === '0' && minEnt === 0) e = '';
    while (e.length < minEnt) e = '0' + e;
    if (conMiles) e = e.replace(/\B(?=(\d{3})+(?!\d))/g, CONFIG.miles === '.' ? '.' : ',');
    txt = e + (d.length || /\.$/.test(num) || (dec && decMin) ? CONFIG.decimal + d : (dec.length && d.length ? CONFIG.decimal + d : ''));
    if (n < 0 && secciones.length < 2 && Number(fijo) !== 0) txt = '-' + txt;
  }
  return (literalAntes + txt + literalDespues).replace(/[\u0001\u0002]/g, '');
}
var NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function formatearFecha(f, patron) {
  var c = componentesDeFecha(f);
  var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
  var out = '', i = 0, p = patron;
  var tieneAmPm = /am\/pm|a\/p/i.test(p);
  while (i < p.length) {
    var resto = p.slice(i), m;
    if ((m = /^"([^"]*)"/.exec(resto))) { out += m[1]; i += m[0].length; continue; }
    if (resto.charAt(0) === '\\') { out += resto.charAt(1); i += 2; continue; }
    if ((m = /^(yyyy|yy|aaaa|aa)/i.exec(resto))) { out += m[1].length === 4 ? c.a : dos(c.a % 100); i += m[0].length; continue; }
    if ((m = /^(dddd|ddd|dd|d)/i.exec(resto))) { var k = m[1].length; out += k === 4 ? cap(NOMBRES_DIA[c.ds]) : k === 3 ? cap(NOMBRES_DIA[c.ds].slice(0, 3)) : k === 2 ? dos(c.d) : c.d; i += k; continue; }
    if ((m = /^(hh|h)/i.exec(resto))) { var hh = tieneAmPm ? ((c.h + 11) % 12) + 1 : c.h; out += m[1].length === 2 ? dos(hh) : hh; i += m[1].length; continue; }
    if ((m = /^(nn|n)/i.exec(resto))) { out += m[1].length === 2 ? dos(c.mi) : c.mi; i += m[1].length; continue; }
    if ((m = /^(ss|s)/i.exec(resto))) { out += m[1].length === 2 ? dos(c.s) : c.s; i += m[1].length; continue; }
    if ((m = /^(mmmm|mmm|mm|m)/i.exec(resto))) {
      var km = m[1].length;
      // "mm" después de horas significa minutos
      var antes = out.replace(/\s+$/, '');
      var esMinuto = km <= 2 && (/[:]$/.test(antes) && /h/i.test(p.slice(0, i))) || (km <= 2 && /^m{1,2}:?s/i.test(resto.replace(/^m+/, function (x) { return x; })) && false);
      if (km <= 2 && /h{1,2}[^dmy]*$/i.test(p.slice(0, i))) esMinuto = true;
      if (esMinuto) out += km === 2 ? dos(c.mi) : c.mi;
      else out += km === 4 ? cap(MESES_ES[c.m - 1]) : km === 3 ? cap(MESES_ES[c.m - 1].slice(0, 3)) : km === 2 ? dos(c.m) : c.m;
      i += km; continue;
    }
    if ((m = /^am\/pm/i.exec(resto))) { out += c.h < 12 ? (m[0] === 'AM/PM' ? 'AM' : 'am') : (m[0] === 'AM/PM' ? 'PM' : 'pm'); i += 5; continue; }
    if ((m = /^a\/p/i.exec(resto))) { out += c.h < 12 ? 'a' : 'p'; i += 3; continue; }
    out += resto.charAt(0); i++;
  }
  return out;
}
function formatVBA(v, patron) {
  v = v_(v);
  if (v === NULO) return NULO;
  if (v === VACIO) return '';
  if (patron === undefined || patron === '') {
    if (typeof v === 'boolean') return v ? 'Verdadero' : 'Falso';
    return aTexto(v);
  }
  var pl = String(patron).toLowerCase();
  var NOMBRADOS = {
    'general number': null, 'currency': '₡#,##0.00;-₡#,##0.00', 'fixed': '0.00', 'standard': '#,##0.00', 'percent': '0.00%', 'scientific': '0.00E+00',
    'yes/no': 'yesno', 'true/false': 'truefalse', 'on/off': 'onoff', 'general date': 'gd', 'long date': 'dddd, d" de "mmmm" de "yyyy', 'medium date': 'dd-mmm-yy',
    'short date': 'dd/mm/yyyy', 'long time': 'hh:nn:ss', 'medium time': 'hh:nn AM/PM', 'short time': 'hh:nn'
  };
  if (pl in NOMBRADOS) {
    var np = NOMBRADOS[pl];
    if (np === null) return aTexto(aNumero(v));
    if (np === 'yesno') return aBooleano(v) ? 'Sí' : 'No';
    if (np === 'truefalse') return aBooleano(v) ? 'Verdadero' : 'Falso';
    if (np === 'onoff') return aBooleano(v) ? 'Activado' : 'Desactivado';
    if (np === 'gd') return textoDeFecha(aFecha(v));
    patron = np;
  }
  var esFecha = /[dyhns]|mmm|^m{1,2}$|[/:]m|m[/:]|aaaa/i.test(String(patron).replace(/"[^"]*"/g, '')) && !/[0#]/.test(String(patron).replace(/"[^"]*"/g, ''));
  if (esFecha) return formatearFecha(aFecha(v), String(patron));
  if (String(patron) === '@' || /^[@&]+$/.test(String(patron))) return aTexto(v);
  if (/^[<>!]$/.test(String(patron))) return String(patron) === '>' ? aTexto(v).toUpperCase() : aTexto(v).toLowerCase();
  var n;
  try { n = aNumero(v); } catch (e) { return aTexto(v); }
  return formatearNumero(n, String(patron));
}
// ── Funciones ──
// Solver: una celda o rango llega como su dirección; lo demás, como valor
function refSolver(v) { if (v === undefined || v === FALTANTE) return ''; if (esObjeto(v) && typeof v.direccion === 'function') return v.direccion(true, true); v = v_(v); return v === NULO ? '' : aTexto(v); }
function valSolver(v) { if (v === undefined || v === FALTANTE) return ''; v = v_(v); return v === NULO ? '' : v; }
function solverHost(ctx, op, a) { var host = ctx && ctx.proy && ctx.proy.host; return host && host.solver ? host.solver(op, a) : 13; }
function fnMsgBox(args, nm) {
  var host = this.proy.host;
  var texto = T(args, nm, 0, 'prompt'), botones = N(args, nm, 1, 'buttons', 0), titulo = T(args, nm, 2, 'title', 'Microsoft Excel');
  var porDefecto = (botones & 7) === 4 || (botones & 7) === 3 ? 6 : 1;
  return new Espera(host.msgbox ? host.msgbox(texto === NULO ? 'Null' : texto, botones, titulo) : Promise.resolve(porDefecto), porDefecto);
}
function fnInputBox(args, nm) {
  var host = this.proy.host;
  var texto = T(args, nm, 0, 'prompt'), titulo = T(args, nm, 1, 'title', 'Microsoft Excel'), def = T(args, nm, 2, 'default', '');
  return new Espera(Promise.resolve(host.inputbox ? host.inputbox(texto, titulo, def) : def).then(function (r) { return r === null || r === false ? '' : String(r); }), def);
}
function dimension(args, nm) { var a = argReq(args, nm, 0, 'arrayname'); var d = N(args, nm, 1, 'dimension', 1); if (!(a instanceof ArregloVBA)) throw err(13); if (!a.lim.length || d < 1 || d > a.lim.length) throw err(9); return a.lim[d - 1]; }
function intervaloFecha(i) {
  i = String(i).toLowerCase();
  if (['yyyy', 'q', 'm', 'y', 'd', 'w', 'ww', 'h', 'n', 's'].indexOf(i) === -1) throw err(5, 'Intervalo no válido: ' + i);
  return i;
}
function sumarFecha(intervalo, n, f) {
  var c = componentesDeFecha(f), frac = f.s - Math.floor(f.s);
  n = Math.trunc(n);
  switch (intervalo) {
    case 'yyyy': case 'q': case 'm': {
      var meses = intervalo === 'yyyy' ? n * 12 : intervalo === 'q' ? n * 3 : n;
      var total = c.a * 12 + (c.m - 1) + meses, a = Math.floor(total / 12), m = total % 12 + 1;
      var ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
      return fechaDeComponentes(a, m, Math.min(c.d, ultimo), c.h, c.mi, c.s);
    }
    case 'y': case 'd': case 'w': return new Fecha(f.s + n);
    case 'ww': return new Fecha(f.s + 7 * n);
    case 'h': return new Fecha(f.s + n / 24);
    case 'n': return new Fecha(f.s + n / 1440);
    case 's': return new Fecha(f.s + n / 86400);
  }
  return f;
}
function difFecha(intervalo, f1, f2, primerDia) {
  var c1 = componentesDeFecha(f1), c2 = componentesDeFecha(f2);
  switch (intervalo) {
    case 'yyyy': return c2.a - c1.a;
    case 'q': return (c2.a * 4 + Math.floor((c2.m - 1) / 3)) - (c1.a * 4 + Math.floor((c1.m - 1) / 3));
    case 'm': return (c2.a * 12 + c2.m) - (c1.a * 12 + c1.m);
    case 'y': case 'd': return Math.floor(f2.s) - Math.floor(f1.s);
    case 'w': return Math.trunc((Math.floor(f2.s) - Math.floor(f1.s)) / 7);
    case 'ww': {
      var pd = (primerDia || 1) - 1;
      var inicioSemana = function (s) { var ds = componentesDeFecha(new Fecha(s)).ds; return Math.floor(s) - ((ds - pd + 7) % 7); };
      return Math.round((inicioSemana(f2.s) - inicioSemana(f1.s)) / 7);
    }
    case 'h': return Math.floor(Math.round(f2.s * 24 * 3600) / 3600) - Math.floor(Math.round(f1.s * 24 * 3600) / 3600);
    case 'n': return Math.floor(Math.round(f2.s * 86400) / 60) - Math.floor(Math.round(f1.s * 86400) / 60);
    case 's': return Math.round(f2.s * 86400) - Math.round(f1.s * 86400);
  }
}
function diaSemana(f, primer) {
  var ds = componentesDeFecha(f).ds; // 0 = domingo
  primer = primer || 1;
  return ((ds - (primer - 1) + 7) % 7) + 1;
}
var aleatorioSemilla = null;
function aleatorio() { return Math.random(); }
var BIBLIOTECA = {
  msgbox: fnMsgBox, inputbox: fnInputBox,
  // Complemento Solver (Solver.xlam): SolverOk, SolverAdd, SolverSolve…
  solverreset: function () { return solverHost(this, 'reset', []); },
  solverok: function (a, n) { return solverHost(this, 'ok', [refSolver(arg(a, n, 0, 'setcell')), valSolver(arg(a, n, 1, 'maxminval')), valSolver(arg(a, n, 2, 'valueof')), refSolver(arg(a, n, 3, 'bychange')), valSolver(arg(a, n, 4, 'engine'))]); },
  solveradd: function (a, n) { return solverHost(this, 'add', [refSolver(arg(a, n, 0, 'cellref')), valSolver(arg(a, n, 1, 'relation')), refSolver(arg(a, n, 2, 'formulatext'))]); },
  solverchange: function (a, n) { solverHost(this, 'borrar', [refSolver(arg(a, n, 0, 'cellref')), valSolver(arg(a, n, 1, 'relation'))]); return solverHost(this, 'add', [refSolver(arg(a, n, 0, 'cellref')), valSolver(arg(a, n, 1, 'relation')), refSolver(arg(a, n, 2, 'formulatext'))]); },
  solverdelete: function (a, n) { return solverHost(this, 'borrar', [refSolver(arg(a, n, 0, 'cellref')), valSolver(arg(a, n, 1, 'relation'))]); },
  solveroptions: function (a, n) { return solverHost(this, 'opciones', [valSolver(arg(a, n, 8, 'assumenonneg'))]); },
  solversolve: function () { return solverHost(this, 'resolver', []); },
  solverfinish: function () { return 0; },
  solverfinishdialog: function () { return 0; },
  // Texto
  len: function (a, n) { var v = v_(argReq(a, n, 0, 'string')); if (v === NULO) return NULO; return aTexto(v).length; },
  left: function (a, n) { var t = T(a, n, 0, 'string'); if (t === NULO) return NULO; return t.slice(0, Math.max(0, N(a, n, 1, 'length'))); },
  right: function (a, n) { var t = T(a, n, 0, 'string'); if (t === NULO) return NULO; var k = N(a, n, 1, 'length'); return k <= 0 ? '' : t.slice(-k); },
  mid: function (a, n) { var t = T(a, n, 0, 'string'); if (t === NULO) return NULO; var i = N(a, n, 1, 'start'); if (i < 1) throw err(5); var l = arg(a, n, 2, 'length'); return l === undefined ? t.slice(i - 1) : t.substr(i - 1, Math.max(0, aNumero(v_(l)))); },
  ucase: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.toUpperCase(); },
  lcase: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.toLowerCase(); },
  trim: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.replace(/^ +| +$/g, ''); },
  ltrim: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.replace(/^ +/, ''); },
  rtrim: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.replace(/ +$/, ''); },
  space: function (a, n) { return new Array(Math.max(0, N(a, n, 0, 'number')) + 1).join(' '); },
  string: function (a, n) { var k = N(a, n, 0, 'number'), c = v_(argReq(a, n, 1, 'character')); var ch = typeof c === 'number' ? String.fromCharCode(c) : aTexto(c).charAt(0); return new Array(Math.max(0, k) + 1).join(ch); },
  instr: function (a, n) {
    var inicio = 1, i = 0;
    if (a.length >= 3 && typeof v_(a[0]) === 'number') { inicio = aNumero(v_(a[0])); i = 1; }
    var t = T(a, n, i, 'string1'), b = T(a, n, i + 1, 'string2'), modo = arg(a, n, i + 2, 'compare', 0);
    if (t === NULO || b === NULO) return NULO;
    if (aNumero(v_(modo)) === 1) { t = t.toLowerCase(); b = b.toLowerCase(); }
    if (inicio < 1) throw err(5);
    if (b === '') return inicio > t.length + 1 ? 0 : inicio;
    return t.indexOf(b, inicio - 1) + 1;
  },
  instrrev: function (a, n) {
    var t = T(a, n, 0, 'stringcheck'), b = T(a, n, 1, 'stringmatch'), inicio = N(a, n, 2, 'start', -1), modo = N(a, n, 3, 'compare', 0);
    if (modo === 1) { t = t.toLowerCase(); b = b.toLowerCase(); }
    if (inicio === -1) inicio = t.length;
    if (b === '') return inicio;
    return t.lastIndexOf(b, inicio - b.length) + 1;
  },
  replace: function (a, n) {
    var t = T(a, n, 0, 'expression'), b = T(a, n, 1, 'find'), r = T(a, n, 2, 'replace'), inicio = N(a, n, 3, 'start', 1), cuenta = N(a, n, 4, 'count', -1), modo = N(a, n, 5, 'compare', 0);
    if (b === '') return t.slice(inicio - 1);
    var s = t.slice(inicio - 1), out = '', hechos = 0, pos = 0;
    var buscar = modo === 1 ? s.toLowerCase() : s, bb = modo === 1 ? b.toLowerCase() : b;
    while (cuenta === -1 || hechos < cuenta) {
      var k = buscar.indexOf(bb, pos);
      if (k === -1) break;
      out += s.slice(pos, k) + r; pos = k + b.length; hechos++;
    }
    return out + s.slice(pos);
  },
  strreverse: function (a, n) { return T(a, n, 0, 'expression').split('').reverse().join(''); },
  strcomp: function (a, n) { var x = T(a, n, 0, 'string1'), y = T(a, n, 1, 'string2'), m = N(a, n, 2, 'compare', 0); if (m === 1) { x = x.toLowerCase(); y = y.toLowerCase(); } return x < y ? -1 : x > y ? 1 : 0; },
  strconv: function (a, n) {
    var t = T(a, n, 0, 'string'), c = N(a, n, 1, 'conversion');
    if ((c & 3) === 1) return t.toUpperCase();
    if ((c & 3) === 2) return t.toLowerCase();
    if ((c & 3) === 3) return t.toLowerCase().replace(/(^|[\s\-.,;:!?¿¡(])(\S)/g, function (m, p, l) { return p + l.toUpperCase(); });
    return t;
  },
  asc: function (a, n) { var t = T(a, n, 0, 'string'); if (!t.length) throw err(5); var c = t.charCodeAt(0); return c; },
  ascw: function (a, n) { var t = T(a, n, 0, 'string'); if (!t.length) throw err(5); return t.charCodeAt(0); },
  chr: function (a, n) { return String.fromCharCode(N(a, n, 0, 'charcode')); },
  chrw: function (a, n) { return String.fromCharCode(N(a, n, 0, 'charcode')); },
  split: function (a, n) {
    var t = T(a, n, 0, 'expression'), sep = T(a, n, 1, 'delimiter', ' '), lim = N(a, n, 2, 'limit', -1), modo = N(a, n, 3, 'compare', 0);
    if (t === '') return new ArregloVBA([[0, -1]]);
    var partes;
    if (sep === '') partes = [t];
    else if (modo === 1) partes = t.split(new RegExp(sep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    else partes = t.split(sep);
    if (lim > 0 && partes.length > lim) partes = partes.slice(0, lim - 1).concat([partes.slice(lim - 1).join(sep)]);
    return arregloDeLista(partes, 0);
  },
  join: function (a, n) {
    var arr = argReq(a, n, 0, 'sourcearray'), sep = T(a, n, 1, 'delimiter', ' ');
    if (!(arr instanceof ArregloVBA)) throw err(13);
    return arr.datos.map(function (x) { return aTexto(v_(x)); }).join(sep);
  },
  filter: function (a, n) {
    var arr = argReq(a, n, 0, 'sourcearray'), b = T(a, n, 1, 'match'), incluir = aBooleano(v_(arg(a, n, 2, 'include', true))), modo = N(a, n, 3, 'compare', 0);
    if (!(arr instanceof ArregloVBA)) throw err(13);
    var res = arr.datos.map(function (x) { return aTexto(v_(x)); }).filter(function (s) { var hay = modo === 1 ? s.toLowerCase().indexOf(b.toLowerCase()) !== -1 : s.indexOf(b) !== -1; return hay === incluir; });
    return res.length ? arregloDeLista(res, 0) : new ArregloVBA([[0, -1]]);
  },
  format: function (a, n) { return formatVBA(argReq(a, n, 0, 'expression'), arg(a, n, 1, 'format') !== undefined ? aTexto(v_(arg(a, n, 1, 'format'))) : undefined); },
  formatnumber: function (a, n) { var d = N(a, n, 1, 'numdigitsafterdecimal', 2); return formatearNumero(N(a, n, 0, 'expression'), '#,##0' + (d > 0 ? '.' + new Array(d + 1).join('0') : '')); },
  formatcurrency: function (a, n) { var d = N(a, n, 1, 'numdigitsafterdecimal', 2); var x = N(a, n, 0, 'expression'); return (x < 0 ? '-' : '') + '₡' + formatearNumero(Math.abs(x), '#,##0' + (d > 0 ? '.' + new Array(d + 1).join('0') : '')); },
  formatpercent: function (a, n) { var d = N(a, n, 1, 'numdigitsafterdecimal', 2); return formatearNumero(N(a, n, 0, 'expression'), '0' + (d > 0 ? '.' + new Array(d + 1).join('0') : '') + '%'); },
  formatdatetime: function (a, n) { var f = aFecha(v_(argReq(a, n, 0, 'date'))), m = N(a, n, 1, 'namedformat', 0); return [textoDeFecha(f), formatearFecha(f, 'dddd, d" de "mmmm" de "yyyy'), formatearFecha(f, 'dd/mm/yyyy'), formatearFecha(f, 'hh:nn:ss'), formatearFecha(f, 'hh:nn')][m] || textoDeFecha(f); },
  hex: function (a, n) { var x = Math.round(N(a, n, 0, 'number')); if (x < 0) x = x >>> 0; return x.toString(16).toUpperCase(); },
  oct: function (a, n) { var x = Math.round(N(a, n, 0, 'number')); if (x < 0) x = x >>> 0; return x.toString(8); },
  val: function (a, n) {
    var t = T(a, n, 0, 'string').replace(/[\s\t\n]/g, '');
    if (/^&H/i.test(t)) return parseInt(t.slice(2), 16) || 0;
    var m = /^[+\-]?(\d+\.?\d*|\.\d+)([eEdD][+\-]?\d+)?/.exec(t);
    return m ? parseFloat(m[0].replace(/[dD]/, 'e')) : 0;
  },
  str: function (a, n) { var x = N(a, n, 0, 'number'); var t = String(Number(x.toPrecision(15))); return x >= 0 ? ' ' + t : t; },
  // Conversión
  cstr: function (a, n) { return aTexto(v_(argReq(a, n, 0, 'expression'))); },
  cdbl: function (a, n) { return aNumero(v_(argReq(a, n, 0, 'expression'))); },
  csng: function (a, n) { return aNumero(v_(argReq(a, n, 0, 'expression'))); },
  cdec: function (a, n) { return aNumero(v_(argReq(a, n, 0, 'expression'))); },
  ccur: function (a, n) { return Math.round(aNumero(v_(argReq(a, n, 0, 'expression'))) * 10000) / 10000; },
  cint: function (a, n) { return aEntero(v_(argReq(a, n, 0, 'expression')), -32768, 32767); },
  clng: function (a, n) { return aEntero(v_(argReq(a, n, 0, 'expression')), -2147483648, 2147483647); },
  clnglng: function (a, n) { return aEntero(v_(argReq(a, n, 0, 'expression'))); },
  cbyte: function (a, n) { return aEntero(v_(argReq(a, n, 0, 'expression')), 0, 255); },
  cbool: function (a, n) { return aBooleano(v_(argReq(a, n, 0, 'expression'))); },
  cdate: function (a, n) { return aFecha(v_(argReq(a, n, 0, 'expression'))); },
  cvdate: function (a, n) { return aFecha(v_(argReq(a, n, 0, 'expression'))); },
  cvar: function (a, n) { return v_(argReq(a, n, 0, 'expression')); },
  cverr: function (a, n) { return new ErrorCelda(N(a, n, 0, 'expression')); },
  // Comprobaciones
  isnumeric: function (a, n) {
    var v = v_(argReq(a, n, 0, 'expression'));
    if (typeof v === 'number' || typeof v === 'boolean' || v === VACIO) return true;
    if (typeof v === 'string') return !isNaN(numeroDeTexto(v, true));
    if (v instanceof Fecha) return false;
    return false;
  },
  isdate: function (a, n) { var v = v_(argReq(a, n, 0, 'expression')); if (v instanceof Fecha) return true; if (typeof v === 'string') return !!fechaDeTexto(v); return false; },
  isempty: function (a, n) { var v = v_(argReq(a, n, 0, 'expression')); return v === VACIO; },
  isnull: function (a, n) { return v_(argReq(a, n, 0, 'expression')) === NULO; },
  isobject: function (a, n) { var v = argReq(a, n, 0, 'expression'); return v === null || esObjeto(v); },
  isarray: function (a, n) { return argReq(a, n, 0, 'varname') instanceof ArregloVBA; },
  iserror: function (a, n) { return v_(argReq(a, n, 0, 'expression')) instanceof ErrorCelda; },
  ismissing: function (a, n) { return a[0] === FALTANTE; },
  typename: function (a, n) { return nombreTipo(argReq(a, n, 0, 'varname')); },
  vartype: function (a, n) { return codigoVarType(argReq(a, n, 0, 'varname')); },
  // Arreglos
  array: function (a, n, f) { var base = f && f.inst && f.inst.info.ast ? f.inst.info.ast.base : 0; return arregloDeLista(a.map(function (x) { return x === FALTANTE ? VACIO : x; }), base); },
  lbound: function (a, n) { return dimension(a, n)[0]; },
  ubound: function (a, n) { return dimension(a, n)[1]; },
  // Matemáticas
  abs: function (a, n) { return Math.abs(N(a, n, 0, 'number')); },
  sgn: function (a, n) { var x = N(a, n, 0, 'number'); return x > 0 ? 1 : x < 0 ? -1 : 0; },
  int: function (a, n) { return Math.floor(N(a, n, 0, 'number')); },
  fix: function (a, n) { return Math.trunc(N(a, n, 0, 'number')); },
  round: function (a, n) { return redondeoBanquero(N(a, n, 0, 'expression'), N(a, n, 1, 'numdecimalplaces', 0)); },
  sqr: function (a, n) { var x = N(a, n, 0, 'number'); if (x < 0) throw err(5); return Math.sqrt(x); },
  exp: function (a, n) { return Math.exp(N(a, n, 0, 'number')); },
  log: function (a, n) { var x = N(a, n, 0, 'number'); if (x <= 0) throw err(5); return Math.log(x); },
  sin: function (a, n) { return Math.sin(N(a, n, 0, 'number')); },
  cos: function (a, n) { return Math.cos(N(a, n, 0, 'number')); },
  tan: function (a, n) { return Math.tan(N(a, n, 0, 'number')); },
  atn: function (a, n) { return Math.atan(N(a, n, 0, 'number')); },
  rnd: function (a, n) { return aleatorio(); },
  randomize: function () { return VACIO; },
  rgb: function (a, n) { var c = function (x) { return Math.max(0, Math.min(255, Math.round(x))); }; return c(N(a, n, 0, 'red')) + c(N(a, n, 1, 'green')) * 256 + c(N(a, n, 2, 'blue')) * 65536; },
  qbcolor: function (a, n) { var p = [0, 8388608, 32768, 8421376, 128, 8388736, 32896, 12632256, 8421504, 16711680, 65280, 16776960, 255, 16711935, 65535, 16777215]; return p[N(a, n, 0, 'color') & 15]; },
  // Lógica
  iif: function (a, n) { return aBooleano(v_(argReq(a, n, 0, 'expression'))) ? arg(a, n, 1, 'truepart', VACIO) : arg(a, n, 2, 'falsepart', VACIO); },
  choose: function (a, n) { var i = Math.floor(N(a, n, 0, 'index')); return i >= 1 && i < a.length ? a[i] : NULO; },
  switch: function (a) { for (var i = 0; i + 1 < a.length; i += 2) if (aBooleano(v_(a[i]))) return a[i + 1]; return NULO; },
  nz: function (a, n) { var v = v_(a[0]); return v === NULO ? arg(a, n, 1, 'valueifnull', '') : v; },
  // Fechas
  now: function () { return ahoraFecha(); },
  date: function () { return new Fecha(Math.floor(ahoraFecha().s)); },
  time: function () { var s = ahoraFecha().s; return new Fecha(s - Math.floor(s)); },
  timer: function () { var d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; },
  year: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'date')))).a; },
  month: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'date')))).m; },
  day: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'date')))).d; },
  hour: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'time')))).h; },
  minute: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'time')))).mi; },
  second: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'time')))).s; },
  weekday: function (a, n) { return diaSemana(aFecha(v_(argReq(a, n, 0, 'date'))), N(a, n, 1, 'firstdayofweek', 1)); },
  weekdayname: function (a, n) { var d = N(a, n, 0, 'weekday'), abrev = aBooleano(v_(arg(a, n, 1, 'abbreviate', false))), p = N(a, n, 2, 'firstdayofweek', 1); var t = NOMBRES_DIA[(d - 1 + p - 1) % 7]; return abrev ? t.slice(0, 3) : t; },
  monthname: function (a, n) { var m = N(a, n, 0, 'month'), abrev = aBooleano(v_(arg(a, n, 1, 'abbreviate', false))); if (m < 1 || m > 12) throw err(5); var t = MESES_ES[m - 1]; return abrev ? t.slice(0, 3) : t; },
  dateserial: function (a, n) {
    var y = N(a, n, 0, 'year'), m = N(a, n, 1, 'month'), d = N(a, n, 2, 'day');
    if (y < 100) y += y < 30 ? 2000 : 1900;
    var t = Date.UTC(y, m - 1, d);
    return new Fecha(Math.round((t - EPOCA_OLE) / MS_DIA));
  },
  timeserial: function (a, n) { return new Fecha((N(a, n, 0, 'hour') * 3600 + N(a, n, 1, 'minute') * 60 + N(a, n, 2, 'second')) / 86400); },
  datevalue: function (a, n) { var f = aFecha(v_(argReq(a, n, 0, 'date'))); return new Fecha(Math.floor(f.s)); },
  timevalue: function (a, n) { var f = aFecha(v_(argReq(a, n, 0, 'time'))); return new Fecha(f.s - Math.floor(f.s)); },
  dateadd: function (a, n) { return sumarFecha(intervaloFecha(T(a, n, 0, 'interval')), N(a, n, 1, 'number'), aFecha(v_(argReq(a, n, 2, 'date')))); },
  datediff: function (a, n) { return difFecha(intervaloFecha(T(a, n, 0, 'interval')), aFecha(v_(argReq(a, n, 1, 'date1'))), aFecha(v_(argReq(a, n, 2, 'date2'))), N(a, n, 3, 'firstdayofweek', 1)); },
  datepart: function (a, n) {
    var i = intervaloFecha(T(a, n, 0, 'interval')), f = aFecha(v_(argReq(a, n, 1, 'date'))), c = componentesDeFecha(f);
    switch (i) {
      case 'yyyy': return c.a; case 'q': return Math.floor((c.m - 1) / 3) + 1; case 'm': return c.m; case 'y': return Math.floor(f.s) - Math.floor(fechaDeComponentes(c.a, 1, 1).s) + 1;
      case 'd': return c.d; case 'w': return diaSemana(f, N(a, n, 2, 'firstdayofweek', 1)); case 'ww': return difFecha('ww', fechaDeComponentes(c.a, 1, 1), f, N(a, n, 2, 'firstdayofweek', 1)) + 1;
      case 'h': return c.h; case 'n': return c.mi; case 's': return c.s;
    }
  },
  // Entorno
  environ: function (a, n) { var k = T(a, n, 0, 'expression').toLowerCase(); return { username: (this.proy.host.usuario && this.proy.host.usuario()) || 'usuario', computername: 'MatrizContable', os: 'MatrizContable' }[k] || ''; },
  unload: function (args) {
    var o = args[0];
    if (o && o.esFormulario) return new Diferido((function* () { yield* o.descargar(1); return VACIO; })());
    throw err(361, 'No se puede cargar o descargar este objeto');
  },
  load: function (args) {
    var o = args[0];
    if (o && o.esFormulario) return new Diferido((function* () { if (!o.cargado) { o.proy.iniciarVariablesModulo(o.inst, false); o.inicializado = false; } yield* o.cargar(); return VACIO; })());
    throw err(361, 'No se puede cargar o descargar este objeto');
  },
  doevents: function () { return new Espera(new Promise(function (r) { setTimeout(function () { r(0); }, 0); }), 0); },
  beep: function () { return VACIO; },
  shell: function () { throw err(32809, 'Shell (abrir programas de Windows) no está disponible.'); },
  sendkeys: function () { throw err(32809, 'SendKeys no está disponible.'); },
  dir: function () { throw err(32809, 'Dir (buscar archivos en el disco) no está disponible: la matriz no tiene acceso a las carpetas de tu equipo.'); },
  curdir: function () { return ''; },
  freefile: function () { return 1; },
  error: function (a, n) { var k = N(a, n, 0, 'errornumber', this.err.numero); return DESCRIPCIONES_ERROR[k] || (k ? 'Error definido por la aplicación o el objeto' : ''); },
  createobject: function (a, n) {
    var clase = T(a, n, 0, 'class').toLowerCase();
    var o = crearObjetoIncorporado(clase, this);
    if (o) return o;
    throw err(429, 'No se puede crear el objeto "' + clase + '"' + (/excel\.application|word|outlook|access/.test(clase) ? ': la matriz no puede abrir otros programas de Office.' : /filesystemobject|wscript|shell/.test(clase) ? ': no hay acceso a los archivos de tu equipo.' : '.'));
  },
  getobject: function () { throw err(429, 'GetObject no está disponible.'); },
  callbyname: function (a, n, f) {
    var obj = argReq(a, n, 0, 'object'), nombre = T(a, n, 1, 'procname'), tipo = N(a, n, 2, 'calltype', 1), resto = a.slice(3);
    var self = this;
    return new Espera(correrAsincrono((function* () {
      if (tipo === 4) { yield* self.asignarMiembro(obj, nombre, resto.slice(0, -1), resto[resto.length - 1], false, f); return VACIO; }
      return yield* self.obtenerMiembro(obj, nombre, resto, {}, f);
    })()), undefined);
  }
};
// ── Collection (1 a N, con claves opcionales) ──
function Coleccion() { this.items = []; this.claves = []; this.tipoNombre = 'Collection'; }
Coleccion.prototype = {
  posDe: function (i) {
    i = v_(i);
    if (typeof i === 'string') {
      var k = i.toLowerCase();
      for (var j = 0; j < this.claves.length; j++) if (this.claves[j] === k) return j;
      throw err(5, 'No hay ningún elemento con la clave "' + i + '"');
    }
    var n = Math.round(aNumero(i));
    if (n < 1 || n > this.items.length) throw err(9);
    return n - 1;
  },
  obtener: function (n, a, nm) {
    switch (n) {
      case 'count': return this.items.length;
      case '': case 'item': return this.items[this.posDe(argReq(a, nm, 0, 'index'))];
      case 'add': {
        var item = argReq(a, nm, 0, 'item'), clave = arg(a, nm, 1, 'key'), antes = arg(a, nm, 2, 'before'), despues = arg(a, nm, 3, 'after');
        var k = clave === undefined ? null : aTexto(v_(clave)).toLowerCase();
        if (k !== null && this.claves.indexOf(k) !== -1) throw err(457);
        var pos = this.items.length;
        if (antes !== undefined) pos = this.posDe(antes);
        else if (despues !== undefined) pos = this.posDe(despues) + 1;
        this.items.splice(pos, 0, item); this.claves.splice(pos, 0, k);
        return VACIO;
      }
      case 'remove': { var p = this.posDe(argReq(a, nm, 0, 'index')); this.items.splice(p, 1); this.claves.splice(p, 1); return VACIO; }
    }
    return NO_ENCONTRADO;
  },
  asignar: function () { return NO_ENCONTRADO; },
  elementos: function () { return this.items.slice(); }
};
// ── Scripting.Dictionary ──
function Diccionario() { this.mapa = new Map(); this.modo = 0; this.tipoNombre = 'Dictionary'; }
Diccionario.prototype = {
  clave: null,
  norm: function (k) {
    k = v_(k);
    if (typeof k === 'string') return 's:' + (this.modo === 1 ? k.toLowerCase() : k);
    if (typeof k === 'number') return 'n:' + k;
    if (typeof k === 'boolean') return 'b:' + k;
    if (k instanceof Fecha) return 'n:' + k.s;
    if (k === VACIO) return 'e:';
    if (esObjeto(k)) { if (!k.__idDic) k.__idDic = Math.random().toString(36).slice(2); return 'o:' + k.__idDic; }
    return 'x:' + String(k);
  },
  obtener: function (n, a, nm) {
    switch (n) {
      case 'count': return this.mapa.size;
      case 'comparemode': return this.modo;
      case 'add': {
        var k = argReq(a, nm, 0, 'key'), nk = this.norm(k);
        if (this.mapa.has(nk)) throw err(457, 'Esta clave ya existe en el Dictionary: ' + aTexto(v_(k)));
        this.mapa.set(nk, { k: v_(k), v: argReq(a, nm, 1, 'item') }); return VACIO;
      }
      case 'exists': return this.mapa.has(this.norm(argReq(a, nm, 0, 'key')));
      case '': case 'item': {
        var k2 = argReq(a, nm, 0, 'key'), nk2 = this.norm(k2);
        // Como en VBA: leer una clave que no existe la crea vacía
        if (!this.mapa.has(nk2)) this.mapa.set(nk2, { k: v_(k2), v: VACIO });
        return this.mapa.get(nk2).v;
      }
      case 'keys': { var ks = []; this.mapa.forEach(function (e) { ks.push(e.k); }); return arregloDeLista(ks, 0); }
      case 'items': { var vs = []; this.mapa.forEach(function (e) { vs.push(e.v); }); return arregloDeLista(vs, 0); }
      case 'remove': { var nk3 = this.norm(argReq(a, nm, 0, 'key')); if (!this.mapa.has(nk3)) throw err(32811, 'La clave no existe'); this.mapa.delete(nk3); return VACIO; }
      case 'removeall': this.mapa.clear(); return VACIO;
    }
    return NO_ENCONTRADO;
  },
  asignaConArgs: function (n) { return n === 'item' || n === 'key'; },
  asignar: function (n, a, valor) {
    if (n === '' || n === 'item') { var k = argReq(a, {}, 0, 'key'), nk = this.norm(k); var e = this.mapa.get(nk); if (e) e.v = valor; else this.mapa.set(nk, { k: v_(k), v: valor }); return; }
    if (n === 'comparemode') { this.modo = aNumero(valor); return; }
    if (n === 'key') {
      var vieja = this.norm(argReq(a, {}, 0, 'key'));
      var ent = this.mapa.get(vieja); if (!ent) throw err(32811);
      this.mapa.delete(vieja); this.mapa.set(this.norm(valor), { k: v_(valor), v: ent.v }); return;
    }
    return NO_ENCONTRADO;
  },
  elementos: function () { var ks = []; this.mapa.forEach(function (e) { ks.push(e.k); }); return ks; }
};
// ── VBScript.RegExp (muy usado para validar textos) ──
function ExpresionRegular() { this.patron = ''; this.global = false; this.ignorar = false; this.multilinea = false; this.tipoNombre = 'IRegExp2'; }
ExpresionRegular.prototype = {
  re: function () { return new RegExp(this.patron, (this.global ? 'g' : '') + (this.ignorar ? 'i' : '') + (this.multilinea ? 'm' : '')); },
  obtener: function (n, a, nm) {
    switch (n) {
      case 'pattern': return this.patron; case 'global': return this.global; case 'ignorecase': return this.ignorar; case 'multiline': return this.multilinea;
      case 'test': return this.re().test(T(a, nm, 0, 'sourcestring'));
      case 'replace': return T(a, nm, 0, 'sourcestring').replace(this.re(), T(a, nm, 1, 'replacestring'));
      case 'execute': {
        var t = T(a, nm, 0, 'sourcestring'), re = this.re(), lista = [], m;
        if (this.global) { while ((m = re.exec(t)) !== null) { lista.push(coincidencia(m)); if (m[0] === '') re.lastIndex++; } }
        else if ((m = re.exec(t))) lista.push(coincidencia(m));
        return new ListaSoloLectura(lista, 'MatchCollection');
      }
    }
    return NO_ENCONTRADO;
  },
  asignar: function (n, a, v) {
    if (n === 'pattern') this.patron = aTexto(v); else if (n === 'global') this.global = aBooleano(v);
    else if (n === 'ignorecase') this.ignorar = aBooleano(v); else if (n === 'multiline') this.multilinea = aBooleano(v);
    else return NO_ENCONTRADO;
  }
};
function coincidencia(m) {
  return {
    tipoNombre: 'Match',
    porDefecto: function () { return m[0]; },
    obtener: function (n, a) {
      if (n === 'value' || n === '') return m[0];
      if (n === 'firstindex') return m.index;
      if (n === 'length') return m[0].length;
      if (n === 'submatches') return new ListaSoloLectura(m.slice(1).map(function (x) { return x === undefined ? VACIO : x; }), 'SubMatches', 0);
      return NO_ENCONTRADO;
    },
    asignar: function () { return NO_ENCONTRADO; }
  };
}
function ListaSoloLectura(items, tipo, base) { this.items = items; this.tipoNombre = tipo; this.base = base === undefined ? 0 : base; }
ListaSoloLectura.prototype = {
  obtener: function (n, a) {
    if (n === 'count') return this.items.length;
    if (n === '' || n === 'item') { var i = aNumero(v_(a[0])) - this.base; if (i < 0 || i >= this.items.length) throw err(9); return this.items[i]; }
    return NO_ENCONTRADO;
  },
  asignar: function () { return NO_ENCONTRADO; },
  elementos: function () { return this.items.slice(); }
};
function crearObjetoIncorporado(clase, interprete) {
  clase = String(clase).toLowerCase();
  if (clase === 'collection' || clase === 'vba.collection') return new Coleccion();
  if (clase === 'scripting.dictionary' || clase === 'dictionary') return new Diccionario();
  if (clase === 'vbscript.regexp' || clase === 'regexp') return new ExpresionRegular();
  return null;
}

// ── 07-excel.js ──
// ════════════════════════════════════════════════════════════════
// 7) MODELO DE OBJETOS DE EXCEL (Application, Workbook, Worksheet, Range…)
// Trabaja sobre un "host" (la hoja de la app) con una interfaz sencilla
// de celdas por fila/columna (0-based). Ver crearHostMatriz en el puente.
// ════════════════════════════════════════════════════════════════
var MAX_FILAS = 1048576, MAX_COLS = 16384;
var PALETA_COLORINDEX = [null, '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF', '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080',
  '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF', '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF', '00CCFF', 'CCFFFF',
  'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99', '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696', '003366', '339966', '003300', '333300',
  '993300', '993366', '333399', '333333'];
function colorVBAaHex(c) {
  c = Math.round(aNumero(c)) & 0xFFFFFF;
  var r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  return '#' + [r, g, b].map(function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('');
}
function hexAColorVBA(h) {
  if (!h) return null;
  var m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim());
  if (!m) return null;
  var n = parseInt(m[1], 16);
  return ((n >> 16) & 255) + ((n >> 8) & 255) * 256 + (n & 255) * 65536;
}
function colorIndexDeHex(h) {
  if (!h) return -4142;
  var x = String(h).replace('#', '').toUpperCase();
  var i = PALETA_COLORINDEX.indexOf(x);
  return i > 0 ? i : 1;
}
function letraCol(c) { var t = ''; c = c + 1; while (c > 0) { var r = (c - 1) % 26; t = String.fromCharCode(65 + r) + t; c = Math.floor((c - 1) / 26); } return t; }
function indiceCol(s) { var n = 0; s = String(s).toUpperCase(); for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n - 1; }
function textoRef(r, c, absF, absC) { return (absC ? '$' : '') + letraCol(c) + (absF ? '$' : '') + (r + 1); }
function citarHoja(h) { return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(h) ? h : "'" + String(h).replace(/'/g, "''") + "'"; }
// ── Convierte referencias R1C1 (FormulaR1C1 de la grabadora) a A1 ──
function r1c1AA1(formula, fila, col) {
  var out = '', i = 0, enTexto = false;
  var rx = /^R(\[-?\d+\]|\d+)?C(\[-?\d+\]|\d+)?(?![A-Za-z0-9_(])/i;
  var rxFila = /^R(\[-?\d+\]|\d+)?(?::R(\[-?\d+\]|\d+)?)?(?![A-Za-z0-9_(\[])/i;
  while (i < formula.length) {
    var ch = formula.charAt(i);
    if (ch === '"') { enTexto = !enTexto; out += ch; i++; continue; }
    if (enTexto) { out += ch; i++; continue; }
    var previo = i > 0 ? formula.charAt(i - 1) : '';
    if ((ch === 'R' || ch === 'r') && !/[A-Za-z0-9_.]/.test(previo)) {
      var m = rx.exec(formula.slice(i));
      if (m) {
        var f = m[1] === undefined ? fila : m[1].charAt(0) === '[' ? fila + parseInt(m[1].slice(1, -1), 10) : parseInt(m[1], 10) - 1;
        var c = m[2] === undefined ? col : m[2].charAt(0) === '[' ? col + parseInt(m[2].slice(1, -1), 10) : parseInt(m[2], 10) - 1;
        var absF = m[1] !== undefined && m[1].charAt(0) !== '[', absC = m[2] !== undefined && m[2].charAt(0) !== '[';
        out += textoRef(f, c, absF, absC);
        i += m[0].length; continue;
      }
    }
    if ((ch === 'C' || ch === 'c') && !/[A-Za-z0-9_.]/.test(previo)) {
      var mc = /^C(\[-?\d+\]|\d+)?(?::C(\[-?\d+\]|\d+)?)?(?![A-Za-z0-9_(\[])/i.exec(formula.slice(i));
      if (mc && (mc[1] !== undefined || mc[0].indexOf(':') !== -1)) {
        var conv = function (t) { return t === undefined ? col : t.charAt(0) === '[' ? col + parseInt(t.slice(1, -1), 10) : parseInt(t, 10) - 1; };
        var c1 = conv(mc[1]), c2 = mc[0].indexOf(':') !== -1 ? conv(mc[2]) : c1;
        out += letraCol(c1) + ':' + letraCol(c2);
        i += mc[0].length; continue;
      }
    }
    out += ch; i++;
  }
  return out;
}
function a1AR1C1(formula, fila, col) {
  var enTexto = false, out = '';
  var partes = formula.split('"');
  return partes.map(function (p, k) {
    if (k % 2 === 1) return p;
    return p.replace(/(^|[^A-Za-z0-9_.])(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_(])/g, function (m, pre, aC, letras, aF, num) {
      var c = indiceCol(letras), f = parseInt(num, 10) - 1;
      if (c >= MAX_COLS) return m;
      return pre + 'R' + (aF ? (f + 1) : (f === fila ? '' : '[' + (f - fila) + ']')) + 'C' + (aC ? (c + 1) : (c === col ? '' : '[' + (c - col) + ']'));
    });
  }).join('"');
}
// ── Interpretación de direcciones "A1", "B2:D5", "A:C", "3:5", "Hoja1!A1", "A1,C3" ──
function parsearDireccion(dir, hojaPorDefecto, modelo) {
  var txt = String(dir).trim();
  var areas = [], hoja = hojaPorDefecto;
  var trozos = dividirFueraDeComillas(txt, ',');
  if (trozos.length > 1 && trozos.every(function (t) { return /[A-Za-z]+\d+|\d+:\d+|[A-Za-z]+:[A-Za-z]+/.test(t); })) {
    // Varias áreas
  } else trozos = [txt];
  for (var i = 0; i < trozos.length; i++) {
    var t = trozos[i].trim(), mh = /^(?:'((?:[^']|'')+)'|([^'!]+))!(.+)$/.exec(t);
    if (mh) { hoja = modelo.nombreHojaReal((mh[1] || mh[2]).replace(/''/g, "'")); t = mh[3]; }
    t = t.replace(/\$/g, '').toUpperCase();
    var m;
    if ((m = /^([A-Z]{1,3})(\d+)(?::([A-Z]{1,3})(\d+))?$/.exec(t))) {
      var r1 = +m[2] - 1, c1 = indiceCol(m[1]), r2 = m[3] ? +m[4] - 1 : r1, c2 = m[3] ? indiceCol(m[3]) : c1;
      areas.push(norm(r1, c1, r2, c2));
    } else if ((m = /^([A-Z]{1,3}):([A-Z]{1,3})$/.exec(t))) areas.push(norm(0, indiceCol(m[1]), MAX_FILAS - 1, indiceCol(m[2])));
    else if ((m = /^(\d+):(\d+)$/.exec(t))) areas.push(norm(+m[1] - 1, 0, +m[2] - 1, MAX_COLS - 1));
    else if ((m = /^([A-Z]{1,3})$/.exec(t)) && false) {}
    else {
      var nom = modelo.host.rangoNombrado && modelo.host.rangoNombrado(trozos[i].trim());
      if (nom) { hoja = nom.hoja; areas.push(norm(nom.r1, nom.c1, nom.r2, nom.c2)); continue; }
      return null;
    }
  }
  return { hoja: hoja, areas: areas };
}
function norm(r1, c1, r2, c2) { return { r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) }; }
function dividirFueraDeComillas(t, sep) {
  var out = [], cur = '', q = false;
  for (var i = 0; i < t.length; i++) { var c = t.charAt(i); if (c === "'") q = !q; if (c === sep && !q) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out;
}
// Valores entre el host y VBA
function deHost(v) {
  if (v === '' || v === null || v === undefined) return VACIO;
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return v;
  if (v.fecha !== undefined) return new Fecha(v.fecha);
  if (v.error) { for (var k in CODIGOS_ERROR_CELDA) if (CODIGOS_ERROR_CELDA[k] === v.error || v.error === CODIGOS_ERROR_ES[CODIGOS_ERROR_CELDA[k]]) return new ErrorCelda(+k); return new ErrorCelda(2015); }
  return v;
}
var CODIGOS_ERROR_ES = { '#NULL!': '#NULO!', '#DIV/0!': '#DIV/0!', '#VALUE!': '#VALOR!', '#REF!': '#REF!', '#NAME?': '#NOMBRE?', '#NUM!': '#NUM!', '#N/A': '#N/A' };
function aHost(v) {
  v = v_(v);
  if (v === VACIO || v === null || v === undefined || v === NULO) return '';
  if (typeof v === 'number') { if (!isFinite(v)) throw err(6); return v; }
  if (typeof v === 'string' || typeof v === 'boolean') return v;
  if (v instanceof Fecha) return { fecha: v.s };
  if (v instanceof ErrorCelda) return { error: CODIGOS_ERROR_CELDA[v.codigo] || '#VALUE!' };
  if (v instanceof ArregloVBA) throw err(13);
  return aTexto(v);
}
// ── El modelo ──
function ModeloExcel(proyecto, host) {
  this.proy = proyecto; this.host = host;
  this.pantalla = true; this.alertas = true; this.eventos = true;
  this.portapapeles = null; this.ultimaBusqueda = null;
  this.ordenes = {};
  var self = this;
  this.app = new ObjExcel('Application', this, {
    obtener: function (n, a, nm, f) { return self.miembroApp(n, a, nm, f); },
    asignar: function (n, a, v) { return self.asignarApp(n, a, v); }
  });
  this.libro = new ObjExcel('Workbook', this, {
    obtener: function (n, a, nm, f) { return self.miembroLibro(n, a, nm, f); },
    asignar: function (n, a, v) { if (n === 'saved') return; return NO_ENCONTRADO; }
  });
  this.libro.clave = function () { return 'libro'; };
  this.wf = new ObjExcel('WorksheetFunction', this, {
    obtener: function (n, a) { return self.funcionHoja(n, a, true); },
    asignar: function () { return NO_ENCONTRADO; }
  });
  this.objErr = new ObjExcel('ErrObject', this, {
    obtener: function (n, a, nm) {
      var e = self.proy.interprete.err;
      switch (n) {
        case '': case 'number': return e.numero;
        case 'description': return e.descripcion;
        case 'source': return e.fuente;
        case 'clear': self.proy.interprete.err = { numero: 0, descripcion: '', fuente: '' }; return VACIO;
        case 'raise': {
          var num = N(a, nm, 0, 'number'), fuente = arg(a, nm, 1, 'source'), desc = arg(a, nm, 2, 'description');
          var ev = new ErrorVBA(num, desc !== undefined ? aTexto(v_(desc)) : undefined);
          throw ev;
        }
        case 'helpcontext': return 0; case 'helpfile': return ''; case 'lastdllerror': return 0;
      }
      return NO_ENCONTRADO;
    },
    asignar: function (n, a, v) {
      var e = self.proy.interprete.err;
      if (n === 'number' || n === '') e.numero = aNumero(v); else if (n === 'description') e.descripcion = aTexto(v); else if (n === 'source') e.fuente = aTexto(v); else return NO_ENCONTRADO;
    }
  });
  this.objErr.porDefecto = function () { return self.proy.interprete.err.numero; };
  this.objDebug = new ObjExcel('Debug', this, {
    obtener: function (n, a) { if (n === 'print') { self.host.imprimir && self.host.imprimir(a.map(function (x) { return aTexto(v_(x)); }).join(' ')); return VACIO; } if (n === 'assert') return VACIO; return NO_ENCONTRADO; },
    asignar: function () { return NO_ENCONTRADO; }
  });
}
// PageSetup de una hoja: lee y escribe la configuración de página de la app (colWidths[hoja].pagina)
var PS_PAPEL = { carta: 1, a4: 9, oficio: 5 }, PS_PAPEL_INV = { 1: 'carta', 9: 'a4', 5: 'oficio' };
var PS_ERR = { mostrar: 0, blanco: 1, guiones: 2, nd: 3 }, PS_ERR_INV = ['mostrar', 'blanco', 'guiones', 'nd'];
var PS_FRANJA = 12.5, PT_MM = 25.4 / 72;
function pageSetupObj(M, h) {
  var H = M.host;
  var leer = function () { return (H.leerPagina && H.leerPagina(h)) || {}; };
  var poner = function (c) { if (H.ponerPagina) H.ponerPagina(h, c); };
  var mm = function (v, d) { v = parseFloat(v); return isFinite(v) && v >= 0 ? v : d; };
  var abs = function (r) { return String(r || '').replace(/^([A-Z]+)(\d+)$/i, '$$$1$$$2').toUpperCase(); };
  return new ObjExcel('PageSetup', M, {
    obtener: function (n) {
      var c = leer(), g = c.margenes || {}, mg = mm(c.margen, 12);
      switch (n) {
        case 'orientation': return c.orientacion === 'landscape' ? 2 : 1;
        case 'papersize': return PS_PAPEL[c.papel || 'carta'] || 1;
        case 'zoom': return (c.paginasAncho || c.paginasAlto || c.ajuste === 'ancho') ? false : (c.escala || 100);
        case 'fittopageswide': return c.ajuste === 'ancho' ? 1 : (c.paginasAncho || (c.paginasAlto ? false : 1));
        case 'fittopagestall': return c.ajuste === 'ancho' ? false : (c.paginasAlto || (c.paginasAncho ? false : 1));
        case 'printarea': { if (!c.area) return ''; var p = String(c.area).split(':'); return abs(p[0]) + (p[1] ? ':' + abs(p[1]) : ''); }
        case 'printtitlerows': { var f = c.filasRep; return f ? '$' + (f.a + 1) + ':$' + (f.b + 1) : ''; }
        case 'printtitlecolumns': return '';
        case 'leftmargin': return mm(g.izq, mg) / PT_MM;
        case 'rightmargin': return mm(g.der, mm(g.izq, mg)) / PT_MM;
        case 'topmargin': return (mm(g.sup, 6.5) + PS_FRANJA) / PT_MM;
        case 'bottommargin': return (mm(g.inf, 12.5) + 6) / PT_MM;
        case 'headermargin': return 6 / PT_MM;
        case 'footermargin': return 4 / PT_MM;
        case 'centerhorizontally': return !!c.centrarH;
        case 'centervertically': return !!c.centrarV;
        case 'printgridlines': return !!c.cuadricula;
        case 'blackandwhite': return !!c.byn;
        case 'draft': return !!c.borrador;
        case 'firstpagenumber': return c.primeraPag > 1 ? c.primeraPag : -4105;
        case 'order': return c.ordenPag === 'derecha' ? 2 : 1;
        case 'printerrors': return PS_ERR[c.errImp || 'mostrar'] || 0;
        case 'centerheader': return H.encabezadoPie ? H.encabezadoPie('enc') : '';
        case 'centerfooter': return H.encabezadoPie ? H.encabezadoPie('pie') : '';
        case 'leftheader': case 'rightheader': case 'leftfooter': case 'rightfooter': case 'printheadings': case 'printcomments': case 'printquality': case 'differentfirstpageheaderfooter': case 'oddandevenpagesheaderfooter': case 'scalewithdocheaderfooter': case 'alignmarginsheaderfooter': return n.indexOf('header') !== -1 || n.indexOf('footer') !== -1 ? (n.indexOf('margins') !== -1 || n.indexOf('scale') !== -1 ? true : (n.indexOf('different') !== -1 || n.indexOf('oddandeven') !== -1 ? false : '')) : (n === 'printcomments' ? -4142 : (n === 'printquality' ? 600 : false));
        case 'parent': return new Hoja(M, h);
      }
      return NO_ENCONTRADO;
    },
    asignar: function (n, a, v) {
      var c = leer(), x = v_(v);
      if (!c.margenes) c.margenes = {};
      switch (n) {
        case 'orientation': c.orientacion = aNumero(x) === 2 ? 'landscape' : 'portrait'; break;
        case 'papersize': c.papel = PS_PAPEL_INV[aNumero(x)] || c.papel || 'carta'; break;
        case 'zoom':
          if (x === false || (typeof x === 'boolean')) { if (!c.paginasAncho && !c.paginasAlto && c.ajuste !== 'ancho') c.paginasAncho = 1; delete c.escala; }
          else { c.escala = Math.max(10, Math.min(400, Math.round(aNumero(x)))); delete c.paginasAncho; delete c.paginasAlto; c.ajuste = 'normal'; }
          break;
        case 'fittopageswide': case 'fittopagestall': {
          var k = n === 'fittopageswide' ? 'paginasAncho' : 'paginasAlto', otro = n === 'fittopageswide' ? 'paginasAlto' : 'paginasAncho';
          if (c.ajuste === 'ancho') { c.paginasAncho = 1; c.paginasAlto = 0; c.ajuste = 'normal'; }
          c[k] = typeof x === 'boolean' ? 0 : Math.max(0, Math.min(50, Math.round(aNumero(x))));
          if (c[otro] === undefined) c[otro] = 0;
          if (!c.paginasAncho && !c.paginasAlto) { delete c.paginasAncho; delete c.paginasAlto; }
          delete c.escala; break;
        }
        case 'printarea': { var t = aTexto(x).replace(/\$/g, '').replace(/^.*!/, '').split(',')[0].trim().toUpperCase(); if (t && !/^[A-Z]+\d+(:[A-Z]+\d+)?$/.test(t)) throw err(1004, 'PrintArea no válida: ' + aTexto(x)); c.area = t; break; }
        case 'printtitlerows': { var tr = aTexto(x).replace(/\$/g, '').replace(/^.*!/, '').trim(), m = /^(\d+)(?::(\d+))?$/.exec(tr); if (!tr) delete c.filasRep; else if (m) { var a1 = +m[1] - 1, b1 = +(m[2] || m[1]) - 1; c.filasRep = { a: Math.min(a1, b1), b: Math.max(a1, b1) }; c.repetir = true; } else throw err(1004, 'PrintTitleRows no válida: ' + tr); break; }
        case 'leftmargin': c.margenes.izq = Math.round(aNumero(x) * PT_MM * 10) / 10; break;
        case 'rightmargin': c.margenes.der = Math.round(aNumero(x) * PT_MM * 10) / 10; break;
        case 'topmargin': c.margenes.sup = Math.max(0, Math.round((aNumero(x) * PT_MM - PS_FRANJA) * 10) / 10); break;
        case 'bottommargin': c.margenes.inf = Math.max(0, Math.round((aNumero(x) * PT_MM - 6) * 10) / 10); break;
        case 'centerhorizontally': c.centrarH = aBooleano(x); break;
        case 'centervertically': c.centrarV = aBooleano(x); break;
        case 'printgridlines': c.cuadricula = aBooleano(x); break;
        case 'blackandwhite': c.byn = aBooleano(x); break;
        case 'draft': c.borrador = aBooleano(x); break;
        case 'firstpagenumber': { var fp = aNumero(x); if (fp > 1) c.primeraPag = Math.round(fp); else delete c.primeraPag; break; }
        case 'order': if (aNumero(x) === 2) c.ordenPag = 'derecha'; else delete c.ordenPag; break;
        case 'printerrors': { var e = PS_ERR_INV[aNumero(x)]; if (e && e !== 'mostrar') c.errImp = e; else delete c.errImp; break; }
        case 'centerheader': case 'leftheader': case 'rightheader': if (H.encabezadoPie && (n === 'centerheader' || aTexto(x))) H.encabezadoPie('enc', aTexto(x)); return;
        case 'centerfooter': case 'leftfooter': case 'rightfooter': if (H.encabezadoPie && (n === 'centerfooter' || aTexto(x))) H.encabezadoPie('pie', aTexto(x)); return;
        case 'headermargin': case 'footermargin': case 'printheadings': case 'printcomments': case 'printquality': case 'differentfirstpageheaderfooter': case 'oddandevenpagesheaderfooter': case 'scalewithdocheaderfooter': case 'alignmarginsheaderfooter': case 'printtitlecolumns': return;
        default: return NO_ENCONTRADO;
      }
      if (!Object.keys(c.margenes).length) delete c.margenes;
      poner(c);
    }
  });
}
// HPageBreaks / VPageBreaks: Count, Item(i).Location, Add Before:=Range
function saltosObj(M, h, eje) {
  var H = M.host, k = eje === 'f' ? 'saltosF' : 'saltosC';
  var lista = function () { var c = (H.leerPagina && H.leerPagina(h)) || {}; return (c[k] || []).slice().sort(function (a, b) { return a - b; }); };
  var item = function (i) {
    var L = lista(); if (i < 1 || i > L.length) throw err(9, 'Subíndice fuera del intervalo');
    var pos = L[i - 1];
    return new ObjExcel(eje === 'f' ? 'HPageBreak' : 'VPageBreak', M, {
      obtener: function (n, a) {
        if (n === 'location') return eje === 'f' ? M.rango(h, pos, 0) : M.rango(h, 0, pos);
        if (n === 'type') return -4135; if (n === 'extent') return 1;
        if (n === 'delete') { var c = H.leerPagina(h) || {}; c[k] = (c[k] || []).filter(function (x) { return x !== pos; }); H.ponerPagina(h, c); return VACIO; }
        return NO_ENCONTRADO;
      },
      asignar: function () { return NO_ENCONTRADO; }
    });
  };
  return new ObjExcel(eje === 'f' ? 'HPageBreaks' : 'VPageBreaks', M, {
    obtener: function (n, a, nm) {
      if (n === 'count') return lista().length;
      if (n === 'item' || n === '') return item(aNumero(v_(argReq(a, nm, 0, 'index'))));
      if (n === 'add') {
        var r = argReq(a, nm, 0, 'before'); if (!(r instanceof Rango)) throw err(13, 'Add necesita un rango');
        var b = r.limites(), pos = eje === 'f' ? b.r1 : b.c1;
        if (pos > 0) { var c = H.leerPagina(h) || {}; c[k] = c[k] || []; if (c[k].indexOf(pos) === -1) c[k].push(pos); c[k].sort(function (x, y) { return x - y; }); H.ponerPagina(h, c); }
        return VACIO;
      }
      return NO_ENCONTRADO;
    },
    asignar: function () { return NO_ENCONTRADO; },
    elementos: function () { return lista().map(function (_, i) { return item(i + 1); }); }
  });
}
// Objeto genérico con funciones obtener/asignar
function ObjExcel(tipo, modelo, impl) {
  this.tipoNombre = tipo; this.modelo = modelo;
  this.obtener = impl.obtener; this.asignar = impl.asignar;
  if (impl.elementos) this.elementos = impl.elementos;
  if (impl.porDefecto) this.porDefecto = impl.porDefecto;
  if (impl.clave) this.clave = impl.clave;
}
ModeloExcel.prototype = {
  nombreHojaReal: function (n) {
    var hs = this.host.hojas(), nl = String(n).toLowerCase();
    for (var i = 0; i < hs.length; i++) if (hs[i].toLowerCase() === nl) return hs[i];
    // Nombre de código (Sheet1/Hoja1) usado como nombre
    var porCodigo = this.proy.hojaDeCodigo(n);
    if (porCodigo) return porCodigo;
    throw err(9, 'No existe la hoja "' + n + '"');
  },
  hoja: function (nombre) { return new Hoja(this, this.nombreHojaReal(nombre)); },
  hojaActiva: function () { return new Hoja(this, this.host.hojaActiva()); },
  rango: function (hoja, r1, c1, r2, c2) { return new Rango(this, hoja, [norm(r1, c1, r2 === undefined ? r1 : r2, c2 === undefined ? c1 : c2)]); },
  rangoDeArgs: function (hoja, a, nm) {
    var x = argReq(a, nm, 0, 'cell1'), y = arg(a, nm, 1, 'cell2');
    if (x instanceof Rango && y === undefined) return x;
    if (x instanceof Rango || y instanceof Rango) {
      var rx = x instanceof Rango ? x : this.rangoDeTexto(hoja, aTexto(v_(x)));
      var ry = y instanceof Rango ? y : this.rangoDeTexto(hoja, aTexto(v_(y)));
      var b1 = rx.limites(), b2 = ry.limites();
      return new Rango(this, rx.hoja, [norm(Math.min(b1.r1, b2.r1), Math.min(b1.c1, b2.c1), Math.max(b1.r2, b2.r2), Math.max(b1.c2, b2.c2))]);
    }
    var t = aTexto(v_(x));
    if (y !== undefined) t += ':' + aTexto(v_(y));
    return this.rangoDeTexto(hoja, t);
  },
  rangoDeTexto: function (hoja, t) {
    var p = parsearDireccion(t, hoja, this);
    if (!p || !p.areas.length) throw err(1004, 'La referencia "' + t + '" no es válida');
    return new Rango(this, p.hoja, p.areas);
  },
  celdas: function (hoja, a, nm) {
    if (!a.length) return new Rango(this, hoja, [norm(0, 0, MAX_FILAS - 1, MAX_COLS - 1)]);
    var f = aNumero(v_(a[0])), cv = a.length > 1 ? v_(a[1]) : undefined;
    if (cv === undefined) { var idx = Math.round(f) - 1; return this.rango(hoja, Math.floor(idx / MAX_COLS), idx % MAX_COLS); }
    var c = typeof cv === 'string' && !/^\d+$/.test(cv) ? indiceCol(cv) : Math.round(aNumero(cv)) - 1;
    f = Math.round(f) - 1;
    if (f < 0 || c < 0 || f >= MAX_FILAS || c >= MAX_COLS) throw err(1004, 'Cells(' + (f + 1) + ', ' + (c + 1) + ') está fuera de la hoja');
    return this.rango(hoja, f, c);
  },
  filasDe: function (hoja, a) {
    var r = new Rango(this, hoja, [norm(0, 0, MAX_FILAS - 1, MAX_COLS - 1)]);
    r.modo = 'filas';
    if (!a.length) return r;
    var x = v_(a[0]);
    if (typeof x === 'string') { var m = /^\$?(\d+)(?::\$?(\d+))?$/.exec(x.trim()); if (!m) throw err(1004); var rr = new Rango(this, hoja, [norm(+m[1] - 1, 0, (m[2] ? +m[2] : +m[1]) - 1, MAX_COLS - 1)]); rr.modo = 'filas'; return rr; }
    var n = Math.round(aNumero(x)) - 1;
    return new Rango(this, hoja, [norm(n, 0, n, MAX_COLS - 1)]);
  },
  columnasDe: function (hoja, a) {
    var r = new Rango(this, hoja, [norm(0, 0, MAX_FILAS - 1, MAX_COLS - 1)]);
    r.modo = 'columnas';
    if (!a.length) return r;
    var x = v_(a[0]);
    if (typeof x === 'string' && !/^\d+$/.test(x)) { var m = /^\$?([A-Za-z]{1,3})(?::\$?([A-Za-z]{1,3}))?$/.exec(x.trim()); if (!m) throw err(1004); var rr = new Rango(this, hoja, [norm(0, indiceCol(m[1]), MAX_FILAS - 1, indiceCol(m[2] || m[1]))]); rr.modo = 'columnas'; return rr; }
    var n = Math.round(aNumero(x)) - 1;
    return new Rango(this, hoja, [norm(0, n, MAX_FILAS - 1, n)]);
  },
  hojaDeContexto: function (f) { return (f && f.hojaDoc) || this.host.hojaActiva(); },
  // Nombres sin calificar: Range, Cells, ActiveSheet, Application…
  global: function (n, a, nm, f) {
    var h = this.hojaDeContexto(f);
    switch (n) {
      case 'application': return this.app;
      case 'range': return this.rangoDeArgs(h, a, nm);
      case 'cells': return this.celdas(h, a, nm);
      case 'rows': return this.filasDe(h, a);
      case 'columns': return this.columnasDe(h, a);
      case 'err': return a.length ? NO_ENCONTRADO : this.objErr;
      case 'debug': return this.objDebug;
      case 'worksheetfunction': return this.wf;
      case 'me': return NO_ENCONTRADO;
      case 'evaluate': return this.evaluar(aTexto(v_(argReq(a, nm, 0, 'name'))), h);
    }
    var r = this.miembroApp(n, a, nm, f);
    return r;
  },
  miembroApp: function (n, a, nm, f) {
    var self = this, h = this.hojaDeContexto(f);
    switch (n) {
      case 'application': case 'parent': return this.app;
      case 'name': return 'Microsoft Excel';
      case 'version': return '16.0';
      case 'operatingsystem': return 'Matriz Contable CR';
      case 'username': return (this.host.usuario && this.host.usuario()) || 'Usuario';
      case 'path': case 'defaultfilepath': case 'startuppath': return '';
      case 'pathseparator': return '/';
      case 'centimeterstopoints': return aNumero(v_(argReq(a, nm, 0, 'centimeters'))) * 72 / 2.54;
      case 'inchestopoints': return aNumero(v_(argReq(a, nm, 0, 'inches'))) * 72;
      case 'decimalseparator': return CONFIG.decimal;
      case 'thousandsseparator': return CONFIG.miles;
      case 'usesystemseparators': return true;
      case 'screenupdating': return this.pantalla;
      case 'displayalerts': return this.alertas;
      case 'enableevents': return this.eventos;
      case 'displaystatusbar': case 'enablecancelkey': case 'interactive': case 'visible': case 'displayformulabar': case 'askToupdatelinks': return true;
      case 'calculation': return this.host.calculoManual && this.host.calculoManual() ? -4135 : -4105;
      case 'statusbar': return this.barraEstado || false;
      case 'cutcopymode': return this.portapapeles ? 1 : false;
      case 'activesheet': return new Hoja(this, this.host.hojaActiva());
      case 'activeworkbook': case 'thisworkbook': return this.libro;
      case 'workbooks': return this.coleccionLibros();
      case 'worksheets': case 'sheets': return a.length ? this.coleccionHojas().obtener('', a, nm) : this.coleccionHojas();
      case 'activecell': { var s = this.host.seleccion(); return this.rango(s.hoja, s.r, s.c); }
      case 'selection': { var s2 = this.host.seleccion(); return new Rango(this, s2.hoja, [norm(s2.r1, s2.c1, s2.r2, s2.c2)]); }
      case 'activewindow': case 'windows': return this.ventana();
      case 'range': return this.rangoDeArgs(h, a, nm);
      case 'cells': return this.celdas(h, a, nm);
      case 'rows': return this.filasDe(h, a);
      case 'columns': return this.columnasDe(h, a);
      case 'worksheetfunction': return this.wf;
      case 'names': return this.coleccionNombres();
      case 'caller': {
        if (this.llamador) return this.llamador;
        var c = this.host.celdaLlamadora && this.host.celdaLlamadora();
        return c ? this.rango(c.hoja, c.r, c.c) : new ErrorCelda(2023);
      }
      case 'volatile': case 'wait': case 'quit': case 'calculatefull': case 'calculatefullrebuild': case 'printcommunication': case 'displayfullscreen': case 'cursor': case 'windowstate': case 'enableanimations': return VACIO;
      case 'calculate': this.host.calcular && this.host.calcular(); return VACIO;
      case 'evaluate': return this.evaluar(aTexto(v_(argReq(a, nm, 0, 'name'))), h);
      case 'intersect': return this.interseccion(a.filter(function (x) { return x !== FALTANTE; }));
      case 'union': return this.union(a.filter(function (x) { return x !== FALTANTE; }));
      case 'goto': { var dest = argReq(a, nm, 0, 'reference'); var rg = dest instanceof Rango ? dest : this.rangoDeTexto(h, aTexto(v_(dest))); rg.seleccionar(); return VACIO; }
      case 'run': return this.ejecutarMacro(a, nm, f);
      case 'ontime': return this.alHora(a, nm);
      case 'inputbox': return this.cuadroEntrada(a, nm, h);
      case 'getopenfilename': case 'getsaveasfilename': return false;
      case 'transpose': return this.funcionHoja('transpose', a, false);
      case 'convertformula': {
        var fo = aTexto(v_(argReq(a, nm, 0, 'formula'))), de = N(a, nm, 1, 'fromreferencestyle'), rel = arg(a, nm, 4, 'relativeto');
        var base = rel instanceof Rango ? rel.limites() : { r1: 0, c1: 0 };
        return de === -4150 ? r1c1AA1(fo, base.r1, base.c1) : a1AR1C1(fo, base.r1, base.c1);
      }
      case 'international': { var i = N(a, nm, 0, 'index'); return i === 3 ? CONFIG.decimal : i === 4 ? CONFIG.miles : VACIO; }
      case 'max': case 'min': case 'sum': case 'average': case 'count': case 'counta': case 'match': case 'index': case 'vlookup': case 'hlookup': case 'countif': case 'sumif': case 'round': case 'roundup': case 'rounddown': case 'large': case 'small': case 'median': case 'and': case 'or': case 'text': case 'trim': case 'proper':
        return this.funcionHoja(n, a, false);
      case 'dialogs': case 'filedialog': case 'commandbars': case 'vbe': case 'addins': throw err(32809, 'Application.' + n + ' no está disponible en la matriz.');
    }
    return NO_ENCONTRADO;
  },
  asignarApp: function (n, a, v) {
    switch (n) {
      case 'screenupdating': this.pantalla = aBooleano(v); if (this.host.pantalla) this.host.pantalla(this.pantalla); return;
      case 'displayalerts': this.alertas = aBooleano(v); return;
      case 'enableevents': this.eventos = aBooleano(v); return;
      case 'calculation': if (this.host.ponerCalculoManual) this.host.ponerCalculoManual(aNumero(v) === -4135); return;
      case 'statusbar': this.barraEstado = v === false ? false : aTexto(v); if (this.host.estado) this.host.estado(v === false ? '' : aTexto(v)); return;
      case 'cutcopymode': this.portapapeles = null; return;
      case 'displaystatusbar': case 'enablecancelkey': case 'interactive': case 'visible': case 'cursor': case 'windowstate': case 'displayformulabar': case 'askToupdatelinks': case 'printcommunication': case 'enableanimations': case 'displayfullscreen': case 'usesystemseparators': return;
      case 'decimalseparator': return;
    }
    return NO_ENCONTRADO;
  },
  miembroLibro: function (n, a, nm, f) {
    switch (n) {
      case 'name': return (this.host.nombreLibro && this.host.nombreLibro()) || 'Libro1.xlsm';
      case 'fullname': return (this.host.nombreLibro && this.host.nombreLibro()) || 'Libro1.xlsm';
      case 'path': return '';
      case 'worksheets': case 'sheets': return a.length ? this.coleccionHojas().obtener('', a, nm) : this.coleccionHojas();
      case 'activesheet': return new Hoja(this, this.host.hojaActiva());
      case 'application': return this.app;
      case 'parent': return this.app;
      case 'names': return this.coleccionNombres();
      case 'save': this.host.guardar && this.host.guardar(); return VACIO;
      case 'saveas': case 'savecopyas': this.host.guardar && this.host.guardar(); if (this.host.estado) this.host.estado('SaveAs: el libro se guarda en la matriz (no en una carpeta de Windows).'); return VACIO;
      case 'close': return VACIO;
      case 'saved': return true;
      case 'readonly': return false;
      case 'activate': return VACIO;
      case 'refreshall': this.host.calcular && this.host.calcular(); return VACIO;
      case 'protect': case 'unprotect': return VACIO;
      case 'exportasfixedformat': if (this.host.exportarPdf) this.host.exportarPdf(); return VACIO;
      case 'codename': return 'ThisWorkbook';
      case 'windows': return this.ventana();
    }
    var doc = this.proy.instanciaDocumentoLibro && this.proy.instanciaDocumentoLibro();
    return NO_ENCONTRADO;
  },
  coleccionLibros: function () {
    var self = this;
    return new ObjExcel('Workbooks', this, {
      obtener: function (n, a) {
        if (n === 'count') return 1;
        if (n === '' || n === 'item') return self.libro;
        if (n === 'open' || n === 'add') throw err(32809, 'Abrir o crear otros libros desde una macro no está disponible: la matriz trabaja con un libro a la vez.');
        return NO_ENCONTRADO;
      },
      asignar: function () { return NO_ENCONTRADO; },
      elementos: function () { return [self.libro]; }
    });
  },
  coleccionHojas: function () {
    var self = this;
    return new ObjExcel('Sheets', this, {
      obtener: function (n, a, nm) {
        var hs = self.host.hojas();
        switch (n) {
          case 'count': return hs.length;
          case '': case 'item': {
            var x = v_(argReq(a, nm, 0, 'index'));
            if (x instanceof ArregloVBA) return new Hoja(self, self.nombreHojaReal(aTexto(x.datos[0])));
            if (typeof x === 'string') return self.hoja(x);
            var i = Math.round(aNumero(x));
            if (i < 1 || i > hs.length) throw err(9, 'No existe la hoja número ' + i);
            return new Hoja(self, hs[i - 1]);
          }
          case 'add': {
            var antes = arg(a, nm, 0, 'before'), despues = arg(a, nm, 1, 'after'), cuantas = aNumero(v_(arg(a, nm, 2, 'count', 1)));
            var ref = despues instanceof Hoja ? { despues: despues.nombre } : antes instanceof Hoja ? { antes: antes.nombre } : { antes: self.host.hojaActiva() };
            var ultima = null;
            for (var k = 0; k < cuantas; k++) { ultima = self.host.agregarHoja(null, ref); ref = { despues: ultima }; }
            self.host.activarHoja(ultima);
            return new Hoja(self, ultima);
          }
          case 'select': return VACIO;
          case 'delete': if (self.host.estado) self.host.estado('Sheets.Delete no se ejecutó: eliminaría todas las hojas.'); return VACIO;
          case 'visible': return true;
          case 'application': return self.app;
          case 'parent': return self.libro;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n) { if (n === 'visible') return; return NO_ENCONTRADO; },
      elementos: function () { return self.host.hojas().map(function (h) { return new Hoja(self, h); }); }
    });
  },
  coleccionNombres: function () {
    var self = this;
    var nombre = function (n) {
      return new ObjExcel('Name', self, {
        obtener: function (k) {
          var r = self.host.rangoNombrado(n);
          if (!r) throw err(1004, 'No existe el nombre "' + n + '"');
          switch (k) {
            case 'name': return n;
            case 'referstorange': return self.rango(r.hoja, r.r1, r.c1, r.r2, r.c2);
            case 'refersto': case '': case 'value': return '=' + citarHoja(r.hoja) + '!' + textoRef(r.r1, r.c1, true, true) + (r.r2 !== r.r1 || r.c2 !== r.c1 ? ':' + textoRef(r.r2, r.c2, true, true) : '');
            case 'delete': self.host.ponerRangoNombrado(n, null); return VACIO;
            case 'visible': return true;
          }
          return NO_ENCONTRADO;
        },
        asignar: function (k, a, v) { if (k === 'refersto') { var rr = self.rangoDeTexto(self.host.hojaActiva(), aTexto(v).replace(/^=/, '')); self.host.ponerRangoNombrado(n, rr.refHost()); return; } if (k === 'visible') return; return NO_ENCONTRADO; }
      });
    };
    return new ObjExcel('Names', this, {
      obtener: function (n, a, nm) {
        var lista = self.host.listaNombres ? self.host.listaNombres() : [];
        switch (n) {
          case 'count': return lista.length;
          case '': case 'item': { var x = v_(argReq(a, nm, 0, 'index')); return nombre(typeof x === 'string' ? x : lista[aNumero(x) - 1]); }
          case 'add': {
            var nom = aTexto(v_(argReq(a, nm, 0, 'name'))), ref = argReq(a, nm, 1, 'refersto');
            var rg = ref instanceof Rango ? ref : self.rangoDeTexto(self.host.hojaActiva(), aTexto(v_(ref)).replace(/^=/, ''));
            self.host.ponerRangoNombrado(nom, rg.refHost());
            return nombre(nom);
          }
        }
        return NO_ENCONTRADO;
      },
      asignar: function () { return NO_ENCONTRADO; },
      elementos: function () { return (self.host.listaNombres ? self.host.listaNombres() : []).map(nombre); }
    });
  },
  ventana: function () {
    var self = this;
    return new ObjExcel('Window', this, {
      obtener: function (n, a) {
        switch (n) {
          case 'freezepanes': return !!(self.host.congelado && self.host.congelado());
          case 'zoom': return self.host.zoom ? self.host.zoom() : 100;
          case 'displaygridlines': case 'displayheadings': case 'displayworkbooktabs': return true;
          case 'scrollrow': case 'scrollcolumn': return 1;
          case 'splitrow': case 'splitcolumn': return 0;
          case 'activesheet': return new Hoja(self, self.host.hojaActiva());
          case 'activecell': { var s = self.host.seleccion(); return self.rango(s.hoja, s.r, s.c); }
          case 'selection': { var s2 = self.host.seleccion(); return new Rango(self, s2.hoja, [norm(s2.r1, s2.c1, s2.r2, s2.c2)]); }
          case '': case 'item': case 'activate': return this;
          case 'smallscroll': case 'largescroll': return VACIO;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        switch (n) {
          case 'freezepanes': { var s = self.host.seleccion(); if (self.host.congelar) self.host.congelar(s.hoja, aBooleano(v) ? s.r : 0, aBooleano(v) ? s.c : 0); return; }
          case 'splitrow': if (self.host.congelar) { var s3 = self.host.seleccion(); self.splitF = aNumero(v); self.host.congelar(s3.hoja, self.splitF, self.splitC || 0); } return;
          case 'splitcolumn': if (self.host.congelar) { var s4 = self.host.seleccion(); self.splitC = aNumero(v); self.host.congelar(s4.hoja, self.splitF || 0, self.splitC); } return;
          case 'zoom': if (self.host.ponerZoom) self.host.ponerZoom(aNumero(v)); return;
          case 'scrollrow': case 'scrollcolumn': case 'displaygridlines': case 'displayheadings': case 'displayworkbooktabs': case 'windowstate': case 'displayzeros': case 'tabratio': return;
        }
        return NO_ENCONTRADO;
      }
    });
  },
  // Evaluate("A1:B3") devuelve el rango; Evaluate("SUM(A1:A3)") el resultado
  evaluar: function (t, hoja) {
    var s = String(t).trim().replace(/^=/, '');
    var p = null;
    try { p = parsearDireccion(s, hoja, this); } catch (e) { p = null; }
    if (p && p.areas.length) return new Rango(this, p.hoja, p.areas);
    if (!this.host.evaluar) throw err(1004);
    var r = deHost(this.host.evaluar(s, hoja));
    return r;
  },
  // WorksheetFunction.X(args) y Application.X(args): usan el motor de fórmulas de la matriz
  funcionHoja: function (n, a, lanzar) {
    if (!this.host.funcionHoja) throw err(438);
    var args = a.map(function (x) {
      if (x === FALTANTE) return { omitido: true };
      if (x instanceof Rango) return { rango: x.refTexto() };
      if (x instanceof ArregloVBA) {
        if (x.lim.length === 1) return { matriz: [x.datos.map(aHost)] };
        if (x.lim.length === 2) { var nc = x.lim[1][1] - x.lim[1][0] + 1, filas = []; for (var i = 0; i < x.datos.length; i += nc) filas.push(x.datos.slice(i, i + nc).map(aHost)); return { matriz: filas }; }
        throw err(13);
      }
      return aHost(x);
    });
    var r = this.host.funcionHoja(n, args);
    if (r && r.matriz) {
      var m = r.matriz;
      return arreglo2D(m.map(function (f) { return f.map(deHost); }));
    }
    var v = deHost(r);
    if (v instanceof ErrorCelda && lanzar) throw err(1004, 'No se puede obtener la propiedad ' + n.toUpperCase() + ' de la clase WorksheetFunction (' + CODIGOS_ERROR_CELDA[v.codigo] + ')');
    return v;
  },
  interseccion: function (rangos) {
    if (!rangos.length) return null;
    var hoja = rangos[0].hoja, acc = rangos[0].areas.map(function (x) { return x; });
    for (var i = 1; i < rangos.length; i++) {
      var nuevas = [];
      acc.forEach(function (a) {
        rangos[i].areas.forEach(function (b) {
          var r1 = Math.max(a.r1, b.r1), c1 = Math.max(a.c1, b.c1), r2 = Math.min(a.r2, b.r2), c2 = Math.min(a.c2, b.c2);
          if (r1 <= r2 && c1 <= c2) nuevas.push({ r1: r1, c1: c1, r2: r2, c2: c2 });
        });
      });
      acc = nuevas;
    }
    return acc.length ? new Rango(this, hoja, acc) : null;
  },
  union: function (rangos) {
    var areas = [];
    rangos.forEach(function (r) { if (r) areas = areas.concat(r.areas); });
    if (!areas.length) throw err(5);
    return new Rango(this, rangos[0].hoja, areas);
  },
  ejecutarMacro: function (a, nm, f) {
    var nombre = aTexto(v_(argReq(a, nm, 0, 'macro'))).replace(/^.*!/, '').replace(/^'+|'+$/g, '');
    var partes = nombre.split('.'), proc = partes.pop().toLowerCase(), modulo = partes.length ? partes.pop().toLowerCase() : null;
    var ref = this.proy.buscarMacro(proc, modulo);
    if (!ref) throw err(1004, 'No se encuentra la macro "' + nombre + '"');
    var interp = this.proy.interprete, args = a.slice(1).map(function (v) { return { v: v }; });
    var gen = interp.llamarProc(ref, args, f, {});
    return new Espera(correrAsincrono(gen), undefined);
  },
  alHora: function (a, nm) {
    // Application.OnTime EarliestTime, Procedure, [LatestTime], [Schedule]
    var cuando = aFecha(v_(argReq(a, nm, 0, 'earliesttime'))), macro = aTexto(v_(argReq(a, nm, 1, 'procedure'))).replace(/^'|'$/g, '');
    var ult = arg(a, nm, 2, 'latesttime'), programar = arg(a, nm, 3, 'schedule', true);
    var ahora = ahoraFecha().s, aMs = function (s) { return (s < 1 ? (s - (ahora - Math.floor(ahora))) : (s - ahora)) * MS_DIA; };
    var clave = macro.toLowerCase().replace(/^.*!/, '') + '|' + Math.round(cuando.s * 86400);
    var T = ModeloExcel.programadas || (ModeloExcel.programadas = {});
    if (!aBooleano(v_(programar))) {
      if (!T[clave]) throw err(1004, 'No hay ninguna macro "' + macro + '" programada a esa hora');
      clearTimeout(T[clave].id); delete T[clave]; return VACIO;
    }
    var ms = Math.max(0, aMs(cuando.s)), limite = ult === undefined || ult === null || ult === VACIO ? null : Date.now() + Math.max(0, aMs(aFecha(v_(ult)).s));
    if (ms > 2147483000) throw err(1004, 'OnTime: la hora está demasiado lejos (más de 24 días)');
    var self = this, host = this.host;
    var correr = function () {
      // Si hay una macro corriendo, se espera (como Excel); con LatestTime, se descarta si ya pasó
      if (host.ocupado && host.ocupado()) {
        if (limite !== null && Date.now() > limite) { delete T[clave]; return; }
        T[clave].id = setTimeout(correr, 250); return;
      }
      delete T[clave];
      var nombre = macro.replace(/^.*!/, '');
      if (host.correrProgramada) host.correrProgramada(nombre); else self.proy.ejecutar(nombre).catch(function () {});
    };
    if (T[clave]) clearTimeout(T[clave].id);
    T[clave] = { id: setTimeout(correr, ms), macro: macro };
    return VACIO;
  },
  cuadroEntrada: function (a, nm, h) {
    var texto = aTexto(v_(argReq(a, nm, 0, 'prompt'))), titulo = aTexto(v_(arg(a, nm, 1, 'title', 'Entrada'))), def = arg(a, nm, 2, 'default', '');
    var tipo = aNumero(v_(arg(a, nm, 7, 'type', 2)));
    var self = this;
    var defTxt = def instanceof Rango ? def.direccion(false) : aTexto(v_(def));
    var p = Promise.resolve(this.host.inputbox ? this.host.inputbox(texto, titulo, defTxt, tipo) : defTxt).then(function (r) {
      if (r === null || r === false || r === undefined) return false;
      if (tipo & 8) { try { return self.rangoDeTexto(h, String(r)); } catch (e) { return false; } }
      if (tipo & 1) { var nn = numeroDeTexto(r, true); return isNaN(nn) ? 0 : nn; }
      if (tipo & 4) return /^(verdadero|true|s[ií]|1)$/i.test(String(r).trim());
      return String(r);
    });
    return new Espera(p, defTxt);
  }
};
// ── Hoja (Worksheet) ──
function Hoja(modelo, nombre) { this.modelo = modelo; this.nombre = nombre; this.tipoNombre = 'Worksheet'; }
Hoja.prototype = {
  clave: function () { return 'hoja:' + this.nombre; },
  moduloDocumento: function () { return this.modelo.proy.documentoDeHoja(this.nombre); },
  obtener: function (n, a, nm) {
    var M = this.modelo, H = M.host, h = this.nombre;
    switch (n) {
      case 'name': return h;
      case 'codename': return this.modelo.proy.codigoDeHoja(h) || h;
      case 'index': return H.hojas().indexOf(h) + 1;
      case 'range': return M.rangoDeArgs(h, a, nm);
      case 'cells': return M.celdas(h, a, nm);
      case 'rows': return M.filasDe(h, a);
      case 'columns': return M.columnasDe(h, a);
      case 'usedrange': { var u = H.ultimaCelda(h), p = H.primeraCelda ? H.primeraCelda(h) : { fila: 0, col: 0 }; return M.rango(h, Math.min(p.fila, Math.max(0, u.fila)), Math.min(p.col, Math.max(0, u.col)), Math.max(0, u.fila), Math.max(0, u.col)); }
      case 'activate': case 'select': H.activarHoja(h); return VACIO;
      case 'delete': {
        if (H.hojas().length <= 1) throw err(1004, 'Un libro debe tener al menos una hoja');
        H.eliminarHoja(h); return VACIO;
      }
      case 'copy': case 'move': {
        var antes = arg(a, nm, 0, 'before'), despues = arg(a, nm, 1, 'after');
        var ref = despues instanceof Hoja ? { despues: despues.nombre } : antes instanceof Hoja ? { antes: antes.nombre } : { despues: H.hojas()[H.hojas().length - 1] };
        if (n === 'copy') { var nueva = H.duplicarHoja(h, ref); H.activarHoja(nueva); return VACIO; }
        if (H.moverHoja) H.moverHoja(h, ref);
        return VACIO;
      }
      case 'visible': return H.hojaVisible ? (H.hojaVisible(h) ? -1 : 0) : -1;
      case 'protect': H.proteger && H.proteger(h, true, arg(a, nm, 0, 'password') !== undefined ? aTexto(v_(arg(a, nm, 0, 'password'))) : ''); return VACIO;
      case 'unprotect': H.proteger && H.proteger(h, false, arg(a, nm, 0, 'password') !== undefined ? aTexto(v_(arg(a, nm, 0, 'password'))) : ''); return VACIO;
      case 'protectcontents': return !!(H.estaProtegida && H.estaProtegida(h));
      case 'calculate': H.calcular && H.calcular(); return VACIO;
      case 'paste': {
        var dest = arg(a, nm, 0, 'destination'), s = H.seleccion();
        var dd = dest instanceof Rango ? dest : M.rango(h, s.r, s.c);
        if (!M.portapapeles) throw err(1004, 'No hay nada copiado para pegar');
        M.portapapeles.pegarEn(dd, 'todo'); return VACIO;
      }
      case 'evaluate': return M.evaluar(aTexto(v_(argReq(a, nm, 0, 'name'))), h);
      case 'parent': return M.libro;
      case 'application': return M.app;
      case 'next': { var hs = H.hojas(), i = hs.indexOf(h); return i + 1 < hs.length ? new Hoja(M, hs[i + 1]) : null; }
      case 'previous': { var hs2 = H.hojas(), i2 = hs2.indexOf(h); return i2 > 0 ? new Hoja(M, hs2[i2 - 1]) : null; }
      case 'autofiltermode': return !!(H.tieneAutoFiltro && H.tieneAutoFiltro(h));
      case 'filtermode': return !!(H.tieneAutoFiltro && H.tieneAutoFiltro(h));
      case 'showalldata': H.mostrarTodo && H.mostrarTodo(h); return VACIO;
      case 'autofilter': return autoFiltroObj(M, h);
      case 'sort': return this.objetoOrden();
      case 'resetallpagebreaks': if (H.ponerPagina) { var cpR = H.leerPagina(h) || {}; cpR.saltosF = []; cpR.saltosC = []; H.ponerPagina(h, cpR); } return VACIO;
      case 'printout': case 'printpreview': case 'setbackgroundpicture': return VACIO;
      case 'tab': return new ObjExcel('Tab', M, { obtener: function (k) { return k === 'color' || k === 'colorindex' ? -4142 : NO_ENCONTRADO; }, asignar: function () {} });
      case 'pagesetup': return pageSetupObj(M, h);
      case 'hpagebreaks': case 'vpagebreaks': { var colS = saltosObj(M, h, n === 'hpagebreaks' ? 'f' : 'c'); return a.length ? colS.obtener('', a, nm) : colS; }
      case 'outline': return new ObjExcel('Outline', M, { obtener: function () { return VACIO; }, asignar: function () {} });
      case 'standardwidth': return 8.43;
      case 'shapes': case 'chartobjects': case 'oleobjects': case 'pictures': case 'buttons': case 'checkboxes': case 'dropdowns': case 'optionbuttons': case 'spinners': case 'scrollbars': case 'listboxes': case 'textboxes': case 'labels': case 'groupboxes': case 'editboxes': case 'groupobjects':
        if (H.objetos) {
          var col = M.coleccionFormas(this, n);
          return a.length ? col.obtener('', a, nm) : col;
        }
        return coleccionNoSoportada(M, n, this);
      case 'listobjects': case 'pivottables': case 'comments': case 'hyperlinks':
        return coleccionNoSoportada(M, n, this);
      case 'names': return M.coleccionNombres();
      case 'circleinvalid': case 'clearcircles': return VACIO;
    }
    if (!a.length) { var ax = M.controlPorNombre(this, n); if (ax) return ax; }
    return NO_ENCONTRADO;
  },
  asignar: function (n, a, v) {
    var H = this.modelo.host;
    switch (n) {
      case 'name': {
        var nuevo = aTexto(v);
        if (!nuevo || /[\\\/?*\[\]:]/.test(nuevo) || nuevo.length > 31) throw err(1004, 'Nombre de hoja no válido: ' + nuevo);
        if (H.hojas().some(function (x) { return x.toLowerCase() === nuevo.toLowerCase() && x !== this.nombre; }, this)) throw err(1004, 'Ya existe una hoja llamada "' + nuevo + '"');
        H.renombrarHoja(this.nombre, nuevo); this.modelo.proy.renombrarHoja(this.nombre, nuevo); this.nombre = nuevo; return;
      }
      case 'visible': if (H.ponerVisible) H.ponerVisible(this.nombre, aNumero(v) !== 0); return;
      case 'autofiltermode': if (!aBooleano(v) && H.quitarAutoFiltro) H.quitarAutoFiltro(this.nombre); return;
      case 'enableselection': case 'scrollarea': case 'displaypagebreaks': case 'enablecalculation': case 'enableautofilter': case 'enableoutlining': case 'displayrighttoleft': case 'standardwidth': return;
    }
    return NO_ENCONTRADO;
  },
  elementos: undefined,
  objetoOrden: function () {
    var M = this.modelo, h = this.nombre, estado = M.ordenes[h] || (M.ordenes[h] = { campos: [], rango: null, encabezado: 2, mayus: false });
    var campos = new ObjExcel('SortFields', M, {
      obtener: function (n, a, nm) {
        if (n === 'clear') { estado.campos = []; return VACIO; }
        if (n === 'count') return estado.campos.length;
        if (n === 'add' || n === 'add2') {
          var clave = argReq(a, nm, 0, 'key'), orden = aNumero(v_(arg(a, nm, 2, 'order', 1)));
          if (!(clave instanceof Rango)) throw err(13);
          estado.campos.push({ col: clave.limites().c1, desc: orden === 2 });
          return VACIO;
        }
        return NO_ENCONTRADO;
      },
      asignar: function () { return NO_ENCONTRADO; }
    });
    return new ObjExcel('Sort', M, {
      obtener: function (n, a, nm) {
        switch (n) {
          case 'sortfields': return campos;
          case 'setrange': estado.rango = argReq(a, nm, 0, 'rng'); return VACIO;
          case 'header': return estado.encabezado;
          case 'apply': {
            if (!estado.rango) throw err(1004, 'Falta indicar el rango a ordenar (SetRange)');
            var b = estado.rango.limites();
            var enc = estado.encabezado === 1;
            M.host.ordenar(estado.rango.hoja, enc ? b.r1 + 1 : b.r1, b.c1, b.r2, b.c2, estado.campos.length ? estado.campos : [{ col: b.c1, desc: false }]);
            return VACIO;
          }
          case 'matchcase': return estado.mayus;
          case 'orientation': return 1;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        if (n === 'header') { estado.encabezado = aNumero(v); return; }
        if (n === 'matchcase') { estado.mayus = aBooleano(v); return; }
        if (n === 'orientation' || n === 'sortmethod') return;
        return NO_ENCONTRADO;
      }
    });
  }
};
function coleccionNoSoportada(M, n, hoja) {
  return new ObjExcel(n, M, {
    obtener: function (k) {
      if (k === 'count') return 0;
      if (k === 'add' || k === '' || k === 'item' || k === 'addchart' || k === 'addchart2' || k === 'addpicture' || k === 'addshape' || k === 'addformcontrol')
        throw err(32809, hoja.nombre + '.' + n + ' (formas, gráficos, tablas e imágenes desde VBA) todavía no está disponible en la matriz.');
      if (k === 'selectall' || k === 'delete') return VACIO;
      return NO_ENCONTRADO;
    },
    asignar: function () { return NO_ENCONTRADO; },
    elementos: function () { return []; }
  });
}
function autoFiltroObj(M, h) {
  return new ObjExcel('AutoFilter', M, {
    obtener: function (n) {
      if (n === 'showalldata') { M.host.mostrarTodo && M.host.mostrarTodo(h); return VACIO; }
      if (n === 'range') { var r = M.host.rangoAutoFiltro && M.host.rangoAutoFiltro(h); return r ? M.rango(h, r.r1, r.c1, r.r2, r.c2) : null; }
      if (n === 'filtermode') return true;
      return NO_ENCONTRADO;
    },
    asignar: function () { return NO_ENCONTRADO; }
  });
}

// ── 08-rango.js ──
// ════════════════════════════════════════════════════════════════
// 8) RANGE
// Un rango es una hoja + una o más áreas {r1, c1, r2, c2} (0-based).
// modo 'filas'/'columnas' = lo que devuelven .Rows/.Columns (Count, Item
// y For Each van por fila/columna en lugar de por celda).
// ════════════════════════════════════════════════════════════════
function Rango(modelo, hoja, areas) {
  this.modelo = modelo; this.hoja = hoja; this.areas = areas; this.modo = 'celdas'; this.tipoNombre = 'Range';
}
var ALINEACIONES_H = { '-4108': 'center', '-4131': 'left', '-4152': 'right', '1': '', '-4130': 'justify', '7': 'center', '5': 'left', '-4117': 'justify' };
var ALINEACIONES_V = { '-4108': 'middle', '-4160': 'top', '-4107': 'bottom', '-4130': 'middle', '-4117': 'middle' };
Rango.prototype = {
  clave: function () { return this.hoja + '!' + this.areas.map(function (a) { return [a.r1, a.c1, a.r2, a.c2].join(','); }).join(';'); },
  limites: function () { return this.areas[0]; },
  H: function () { return this.modelo.host; },
  // Intersección con la zona usada (para no recorrer un millón de filas en "Columns(1).ClearContents")
  areasUsadas: function () {
    var u = this.H().ultimaCelda(this.hoja), fr = Math.max(u.fila, 0), fc = Math.max(u.col, 0);
    return this.areas.map(function (a) { return { r1: a.r1, c1: a.c1, r2: Math.min(a.r2, Math.max(fr, a.r1 + (a.r2 - a.r1 < 5000 ? a.r2 - a.r1 : 0))), c2: Math.min(a.c2, Math.max(fc, a.c1 + (a.c2 - a.c1 < 500 ? a.c2 - a.c1 : 0))) }; })
      .filter(function (a) { return a.r1 <= a.r2 && a.c1 <= a.c2; });
  },
  cadaCelda: function (fn, usadas) {
    var areas = usadas ? this.areasUsadas() : this.areas;
    var total = 0;
    areas.forEach(function (a) { total += (a.r2 - a.r1 + 1) * (a.c2 - a.c1 + 1); });
    if (total > 3000000) throw err(7, 'El rango es demasiado grande (' + total + ' celdas)');
    for (var k = 0; k < areas.length; k++) {
      var a = areas[k];
      for (var r = a.r1; r <= a.r2; r++) for (var c = a.c1; c <= a.c2; c++) fn(r, c);
    }
  },
  totalCeldas: function () { var t = 0; this.areas.forEach(function (a) { t += (a.r2 - a.r1 + 1) * (a.c2 - a.c1 + 1); }); return t; },
  esFilaEntera: function () { return this.areas.every(function (a) { return a.c1 === 0 && a.c2 === MAX_COLS - 1; }); },
  esColumnaEntera: function () { return this.areas.every(function (a) { return a.r1 === 0 && a.r2 === MAX_FILAS - 1; }); },
  direccion: function (absF, absC, externa) {
    if (absF === undefined) absF = true; if (absC === undefined) absC = true;
    var self = this;
    var txt = this.areas.map(function (a) {
      if (a.c1 === 0 && a.c2 === MAX_COLS - 1) return (absF ? '$' : '') + (a.r1 + 1) + ':' + (absF ? '$' : '') + (a.r2 + 1);
      if (a.r1 === 0 && a.r2 === MAX_FILAS - 1) return (absC ? '$' : '') + letraCol(a.c1) + ':' + (absC ? '$' : '') + letraCol(a.c2);
      var t = textoRef(a.r1, a.c1, absF, absC);
      if (a.r2 !== a.r1 || a.c2 !== a.c1) t += ':' + textoRef(a.r2, a.c2, absF, absC);
      return t;
    }).join(',');
    return externa ? '[' + (this.H().nombreLibro ? this.H().nombreLibro() : 'Libro1') + ']' + citarHoja(this.hoja) + '!' + txt : txt;
  },
  refTexto: function () { return citarHoja(this.hoja) + '!' + this.direccion(false, false); },
  refHost: function () { var a = this.areas[0]; return { hoja: this.hoja, r1: a.r1, c1: a.c1, r2: a.r2, c2: a.c2 }; },
  celda: function (r, c) { return this.modelo.rango(this.hoja, r, c); },
  // ── Valores ──
  valorCelda: function (r, c) { return deHost(this.H().leerValor(this.hoja, r, c)); },
  porDefecto: function () { return this.leerValor(); },
  leerValor: function () {
    var a = this.areas[0];
    if (a.r1 === a.r2 && a.c1 === a.c2) return this.valorCelda(a.r1, a.c1);
    var nf = a.r2 - a.r1 + 1, nc = a.c2 - a.c1 + 1;
    if (nf * nc > 3000000) throw err(7);
    var arr = new ArregloVBA([[1, nf], [1, nc]]);
    var u = this.H().ultimaCelda(this.hoja);
    for (var r = 0; r < nf; r++) for (var c = 0; c < nc; c++) {
      arr.datos[r * nc + c] = (a.r1 + r > u.fila || a.c1 + c > u.col) ? VACIO : this.valorCelda(a.r1 + r, a.c1 + c);
    }
    return arr;
  },
  leerFormula: function (estilo) {
    var a = this.areas[0], H = this.H(), self = this;
    var una = function (r, c) {
      var raw = H.leerCrudo(self.hoja, r, c);
      if (estilo === 'r1c1' && typeof raw === 'string' && raw.charAt(0) === '=') return a1AR1C1(raw, r, c);
      if (raw === '' || raw === null || raw === undefined) return '';
      return raw;
    };
    if (a.r1 === a.r2 && a.c1 === a.c2) return una(a.r1, a.c1);
    var nf = a.r2 - a.r1 + 1, nc = a.c2 - a.c1 + 1, arr = new ArregloVBA([[1, nf], [1, nc]]);
    for (var r = 0; r < nf; r++) for (var c = 0; c < nc; c++) arr.datos[r * nc + c] = una(a.r1 + r, a.c1 + c);
    return arr;
  },
  // Escribe un valor (o una matriz de valores) en el rango
  escribirValores: function (v, comoFormula) {
    var H = this.H(), hoja = this.hoja, self = this;
    if (H.estaProtegida && H.estaProtegida(hoja)) throw err(1004, 'La hoja "' + hoja + '" está protegida');
    var escribir = function (r, c, x) {
      if (comoFormula === 'r1c1') { var t = aTexto(v_(x)); H.escribir(hoja, r, c, t.charAt(0) === '=' ? r1c1AA1(t, r, c) : aHost(x)); return; }
      if (comoFormula) { var tf = v_(x); H.escribir(hoja, r, c, typeof tf === 'string' ? tf : aHost(tf)); return; }
      var val = v_(x);
      // .Value = "=SUMA(A1:A3)" también deja una fórmula, como en Excel
      H.escribir(hoja, r, c, aHost(val));
    };
    if (v instanceof ArregloVBA) {
      var lim = v.lim;
      this.areas.forEach(function (a) {
        var nf = a.r2 - a.r1 + 1, nc = a.c2 - a.c1 + 1;
        for (var r = 0; r < nf; r++) for (var c = 0; c < nc; c++) {
          var x;
          if (lim.length === 1) { var n1 = lim[0][1] - lim[0][0] + 1; x = c < n1 ? v.datos[c] : new ErrorCelda(2042); }
          else if (lim.length === 2) {
            var f2 = lim[0][1] - lim[0][0] + 1, c2 = lim[1][1] - lim[1][0] + 1;
            if (f2 === 1 && nf > 1 && r >= 1 && c < c2) x = v.datos[c];
            else if (c2 === 1 && nc > 1 && c >= 1 && r < f2) x = v.datos[r];
            else x = r < f2 && c < c2 ? v.datos[r * c2 + c] : new ErrorCelda(2042);
          } else throw err(13);
          escribir(a.r1 + r, a.c1 + c, x);
        }
      });
      return;
    }
    if (this.totalCeldas() > 2000000) throw err(7, 'El rango es demasiado grande para escribir en todas sus celdas');
    this.cadaCelda(function (r, c) { escribir(r, c, v); });
  },
  // ── Formato ──
  formato: function () { var a = this.areas[0]; return this.H().leerFormato(this.hoja, a.r1, a.c1) || {}; },
  ponerFormato: function (cambios) {
    var H = this.H(), hoja = this.hoja;
    this.cadaCelda(function (r, c) { H.ponerFormato(hoja, r, c, cambios); }, true);
  },
  fuente: function () {
    var self = this;
    return new ObjExcel('Font', this.modelo, {
      obtener: function (n) {
        var f = self.formato();
        switch (n) {
          case 'bold': return !!f.negrita; case 'italic': return !!f.cursiva; case 'strikethrough': return !!f.tachado;
          case 'underline': return f.subrayado ? 2 : -4142;
          case 'color': return f.colorLetra ? hexAColorVBA(f.colorLetra) : 0;
          case 'colorindex': return f.colorLetra ? colorIndexDeHex(f.colorLetra) : -4105;
          case 'size': return f.tamano || 11; case 'name': return f.fuente || 'Calibri';
          case 'superscript': return !!f.superindice; case 'subscript': return !!f.subindice;
          case 'themecolor': case 'tintandshade': case 'themefont': return 0;
          case 'fontstyle': return (f.negrita ? 'Negrita' : '') + (f.cursiva ? (f.negrita ? ' ' : '') + 'Cursiva' : '') || 'Normal';
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        switch (n) {
          case 'bold': self.ponerFormato({ negrita: aBooleano(v) }); return;
          case 'italic': self.ponerFormato({ cursiva: aBooleano(v) }); return;
          case 'strikethrough': self.ponerFormato({ tachado: aBooleano(v) }); return;
          case 'underline': self.ponerFormato({ subrayado: typeof v === 'boolean' ? v : aNumero(v) !== -4142 && aNumero(v) !== 0 }); return;
          case 'color': self.ponerFormato({ colorLetra: colorVBAaHex(v) }); return;
          case 'colorindex': { var i = aNumero(v); self.ponerFormato({ colorLetra: i > 0 && PALETA_COLORINDEX[i] ? '#' + PALETA_COLORINDEX[i] : null }); return; }
          case 'size': self.ponerFormato({ tamano: aNumero(v) }); return;
          case 'name': self.ponerFormato({ fuente: aTexto(v) }); return;
          case 'superscript': self.ponerFormato({ superindice: aBooleano(v) }); return;
          case 'subscript': self.ponerFormato({ subindice: aBooleano(v) }); return;
          case 'fontstyle': { var t = aTexto(v).toLowerCase(); self.ponerFormato({ negrita: /negrita|bold/.test(t), cursiva: /cursiva|italic/.test(t) }); return; }
          case 'themecolor': case 'tintandshade': case 'themefont': case 'outlinefont': case 'shadow': return;
        }
        return NO_ENCONTRADO;
      }
    });
  },
  interior: function () {
    var self = this;
    return new ObjExcel('Interior', this.modelo, {
      obtener: function (n) {
        var f = self.formato();
        switch (n) {
          case 'color': return f.relleno ? hexAColorVBA(f.relleno) : 16777215;
          case 'colorindex': return f.relleno ? colorIndexDeHex(f.relleno) : -4142;
          case 'pattern': return f.relleno ? 1 : -4142;
          case 'themecolor': case 'tintandshade': case 'patterncolorindex': case 'patterncolor': case 'patterntintandshade': case 'patternthemecolor': return 0;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        switch (n) {
          case 'color': self.ponerFormato({ relleno: colorVBAaHex(v) }); return;
          case 'colorindex': { var i = aNumero(v); self.ponerFormato({ relleno: i > 0 && PALETA_COLORINDEX[i] ? '#' + PALETA_COLORINDEX[i] : null }); return; }
          case 'pattern': if (aNumero(v) === -4142) self.ponerFormato({ relleno: null }); return;
          case 'themecolor': case 'tintandshade': case 'patterncolorindex': case 'patterncolor': case 'patterntintandshade': case 'patternthemecolor': return;
        }
        return NO_ENCONTRADO;
      }
    });
  },
  bordes: function (indice) {
    var self = this;
    var lados = indice === undefined ? ['arriba', 'abajo', 'izq', 'der'] : ({ 7: ['izq'], 8: ['arriba'], 9: ['abajo'], 10: ['der'], 11: ['interiorV'], 12: ['interiorH'], 5: [], 6: [] })[indice] || [];
    var aplicar = function (activo) {
      var b = self.limites();
      self.cadaCelda(function (r, c) {
        var cambio = {};
        lados.forEach(function (l) {
          if (l === 'interiorV') { if (c < b.c2) cambio.der = activo; return; }
          if (l === 'interiorH') { if (r < b.r2) cambio.abajo = activo; return; }
          if (indice === undefined) { cambio[l] = activo; return; }
          if (l === 'arriba' && r === b.r1) cambio.arriba = activo;
          if (l === 'abajo' && r === b.r2) cambio.abajo = activo;
          if (l === 'izq' && c === b.c1) cambio.izq = activo;
          if (l === 'der' && c === b.c2) cambio.der = activo;
        });
        if (Object.keys(cambio).length) self.H().ponerFormato(self.hoja, r, c, { bordes: cambio });
      }, true);
    };
    return new ObjExcel('Borders', this.modelo, {
      obtener: function (n, a) {
        if ((n === '' || n === 'item') && indice === undefined) return self.bordes(aNumero(v_(a[0])));
        var f = self.formato().bordes || {};
        if (n === 'linestyle') return lados.some(function (l) { return f[l]; }) ? 1 : -4142;
        if (n === 'weight') return 2;
        if (n === 'color' || n === 'colorindex' || n === 'themecolor' || n === 'tintandshade') return 0;
        if (n === 'count') return 6;
        return NO_ENCONTRADO;
      },
      asignaConArgs: function () { return false; },
      asignar: function (n, a, v) {
        if (n === 'linestyle') { aplicar(aNumero(v) !== -4142); return; }
        if (n === 'weight' || n === 'color' || n === 'colorindex' || n === 'themecolor' || n === 'tintandshade') { aplicar(true); return; }
        return NO_ENCONTRADO;
      }
    });
  },
  // ── Navegación ──
  offset: function (df, dc) {
    df = Math.round(df || 0); dc = Math.round(dc || 0);
    var areas = this.areas.map(function (a) { return { r1: a.r1 + df, c1: a.c1 + dc, r2: a.r2 + df, c2: a.c2 + dc }; });
    if (areas.some(function (a) { return a.r1 < 0 || a.c1 < 0 || a.r2 >= MAX_FILAS || a.c2 >= MAX_COLS; })) throw err(1004, 'Offset se sale de la hoja');
    return new Rango(this.modelo, this.hoja, areas);
  },
  vacia: function (r, c) { var x = this.H().leerCrudo(this.hoja, r, c); return x === '' || x === null || x === undefined; },
  fin: function (dir) {
    var a = this.areas[0], r = a.r1, c = a.c1, u = this.H().ultimaCelda(this.hoja), self = this;
    var dr = dir === -4162 ? -1 : dir === -4121 ? 1 : 0, dc = dir === -4159 ? -1 : dir === -4161 ? 1 : 0;
    if (!dr && !dc) throw err(5);
    var limiteF = dr > 0 ? MAX_FILAS - 1 : 0, limiteC = dc > 0 ? MAX_COLS - 1 : 0;
    var dentro = function (rr, cc) { return rr >= 0 && cc >= 0 && rr < MAX_FILAS && cc < MAX_COLS; };
    var fueraUsado = function (rr, cc) { return rr > u.fila || cc > u.col; };
    var sr = r + dr, sc = c + dc;
    if (!dentro(sr, sc)) return this.celda(r, c);
    var actualLlena = !this.vacia(r, c), siguienteLlena = !fueraUsado(sr, sc) && !this.vacia(sr, sc);
    if (actualLlena && siguienteLlena) {
      // Avanza hasta la última celda llena del bloque
      while (dentro(sr + dr, sc + dc) && !fueraUsado(sr + dr, sc + dc) && !this.vacia(sr + dr, sc + dc)) { sr += dr; sc += dc; }
      return this.celda(sr, sc);
    }
    // Busca la siguiente celda llena
    while (dentro(sr, sc)) {
      if (fueraUsado(sr, sc) && (dr > 0 || dc > 0)) return this.celda(dr ? limiteF : r, dc ? limiteC : c);
      if (!this.vacia(sr, sc)) return this.celda(sr, sc);
      sr += dr; sc += dc;
    }
    return this.celda(dr ? limiteF : r, dc ? limiteC : c);
  },
  regionActual: function () {
    var a = this.areas[0], b = { r1: a.r1, c1: a.c1, r2: a.r2, c2: a.c2 }, self = this, u = this.H().ultimaCelda(this.hoja);
    var lleno = function (r, c) { return r >= 0 && c >= 0 && r <= u.fila && c <= u.col && !self.vacia(r, c); };
    var cambio = true, vueltas = 0;
    while (cambio && vueltas++ < 10000) {
      cambio = false;
      var r, c;
      for (c = b.c1 - 1; c <= b.c2 + 1; c++) { if (lleno(b.r1 - 1, c)) { b.r1--; cambio = true; break; } }
      for (c = b.c1 - 1; c <= b.c2 + 1; c++) { if (lleno(b.r2 + 1, c)) { b.r2++; cambio = true; break; } }
      for (r = b.r1 - 1; r <= b.r2 + 1; r++) { if (lleno(r, b.c1 - 1)) { b.c1--; cambio = true; break; } }
      for (r = b.r1 - 1; r <= b.r2 + 1; r++) { if (lleno(r, b.c2 + 1)) { b.c2++; cambio = true; break; } }
    }
    // Recorta filas/columnas vacías en los bordes (si la celda inicial estaba vacía y sola)
    return new Rango(this.modelo, this.hoja, [b]);
  },
  // Elementos para For Each (celdas, filas o columnas)
  elementos: function () {
    var self = this, out = [];
    if (this.modo === 'filas') { this.areasUsadasSiEnteras().forEach(function (a) { for (var r = a.r1; r <= a.r2; r++) out.push(new Rango(self.modelo, self.hoja, [{ r1: r, c1: a.c1, r2: r, c2: a.c2 }])); }); return out; }
    if (this.modo === 'columnas') { this.areasUsadasSiEnteras().forEach(function (a) { for (var c = a.c1; c <= a.c2; c++) out.push(new Rango(self.modelo, self.hoja, [{ r1: a.r1, c1: c, r2: a.r2, c2: c }])); }); return out; }
    var enteras = this.esFilaEntera() || this.esColumnaEntera();
    this.cadaCelda(function (r, c) { out.push(self.celda(r, c)); }, enteras);
    return out;
  },
  areasUsadasSiEnteras: function () { return this.esFilaEntera() || this.esColumnaEntera() ? this.areasUsadas() : this.areas; },
  item: function (i, j) {
    var a = this.areas[0];
    if (this.modo === 'filas' && j === undefined) { var f = a.r1 + Math.round(aNumero(i)) - 1; var rf = new Rango(this.modelo, this.hoja, [{ r1: f, c1: a.c1, r2: f, c2: a.c2 }]); return rf; }
    if (this.modo === 'columnas' && j === undefined) {
      var ci = typeof i === 'string' ? indiceCol(i) - a.c1 : Math.round(aNumero(i)) - 1;
      return new Rango(this.modelo, this.hoja, [{ r1: a.r1, c1: a.c1 + ci, r2: a.r2, c2: a.c1 + ci }]);
    }
    if (j === undefined) {
      var k = Math.round(aNumero(i)) - 1, ancho = a.c2 - a.c1 + 1;
      return this.celda(a.r1 + Math.floor(k / ancho), a.c1 + (k % ancho + ancho) % ancho);
    }
    var cc = typeof j === 'string' && !/^\d+$/.test(j) ? indiceCol(j) - a.c1 : Math.round(aNumero(j)) - 1;
    return this.celda(a.r1 + Math.round(aNumero(i)) - 1, a.c1 + cc);
  },
  seleccionar: function () {
    var a = this.areas[0], H = this.H();
    if (H.hojaActiva() !== this.hoja) H.activarHoja(this.hoja);
    H.seleccionar(this.hoja, a.r1, a.c1, Math.min(a.r2, MAX_FILAS - 1), Math.min(a.c2, MAX_COLS - 1));
  },
  // ── Copiar / pegar ──
  pegarEn: function (destino, que, operacion, saltarVacias, transponer) {
    var H = this.H(), o = this.areas[0], d = destino.areas[0];
    var nf = o.r2 - o.r1 + 1, nc = o.c2 - o.c1 + 1;
    if (this.esFilaEntera() || this.esColumnaEntera()) { var u = H.ultimaCelda(this.hoja); nf = Math.min(nf, u.fila - o.r1 + 1); nc = Math.min(nc, u.col - o.c1 + 1); }
    // Si el destino es más grande y múltiplo del origen, se repite (como en Excel)
    var df = d.r2 - d.r1 + 1, dc = d.c2 - d.c1 + 1;
    var repF = df > nf && df % nf === 0 ? df / nf : 1, repC = dc > nc && dc % nc === 0 ? dc / nc : 1;
    var cel = [];
    for (var r = 0; r < nf; r++) for (var c = 0; c < nc; c++) cel.push({ r: r, c: c, crudo: H.leerCrudo(this.hoja, o.r1 + r, o.c1 + c), valor: H.leerValor(this.hoja, o.r1 + r, o.c1 + c), fmt: H.leerFormato(this.hoja, o.r1 + r, o.c1 + c) });
    for (var ir = 0; ir < repF; ir++) for (var ic = 0; ic < repC; ic++) {
      cel.forEach(function (x) {
        var tr = transponer ? x.c : x.r, tc = transponer ? x.r : x.c;
        var fr = d.r1 + ir * nf + tr, fc = d.c1 + ic * nc + tc;
        var vacia = x.crudo === '' || x.crudo === null || x.crudo === undefined;
        if (saltarVacias && vacia) return;
        if (que === 'todo' || que === 'formulas' || que === 'valores' || que === 'valoresyformato') {
          var nuevo;
          if (que === 'valores' || que === 'valoresyformato') nuevo = x.valor;
          else if (typeof x.crudo === 'string' && x.crudo.charAt(0) === '=') nuevo = H.moverFormula ? H.moverFormula(x.crudo, fr - (o.r1 + x.r), fc - (o.c1 + x.c)) : x.crudo;
          else nuevo = x.crudo === undefined || x.crudo === null ? '' : x.crudo;
          if (operacion && operacion !== -4142) {
            var actual = deHost(H.leerValor(destino.hoja, fr, fc)), nv = deHost(x.valor);
            var a1 = actual === VACIO ? 0 : aNumero(actual), b1 = nv === VACIO ? 0 : aNumero(nv);
            nuevo = operacion === 2 ? a1 + b1 : operacion === 3 ? a1 - b1 : operacion === 4 ? a1 * b1 : (b1 === 0 ? { error: '#DIV/0!' } : a1 / b1);
          }
          H.escribir(destino.hoja, fr, fc, nuevo);
        }
        if (que === 'todo' || que === 'formatos' || que === 'valoresyformato') H.ponerFormato(destino.hoja, fr, fc, null, x.fmt);
      });
    }
    if (que === 'todo' && H.copiarAnchos && !transponer) {}
  },
  // ── Eliminar / insertar ──
  eliminar: function (shift) {
    var H = this.H(), a = this.areas[0];
    if (this.esFilaEntera()) { H.eliminarFilas(this.hoja, a.r1, a.r2 - a.r1 + 1); return; }
    if (this.esColumnaEntera()) { H.eliminarColumnas(this.hoja, a.c1, a.c2 - a.c1 + 1); return; }
    var u = H.ultimaCelda(this.hoja), n, r, c;
    var izquierda = shift === -4159 || (shift === undefined && (a.c2 - a.c1) > (a.r2 - a.r1) && false);
    if (izquierda) {
      n = a.c2 - a.c1 + 1;
      for (r = a.r1; r <= a.r2; r++) for (c = a.c1; c <= u.col; c++) this.moverCelda(r, c + n, r, c);
    } else {
      n = a.r2 - a.r1 + 1;
      for (c = a.c1; c <= a.c2; c++) for (r = a.r1; r <= u.fila; r++) this.moverCelda(r + n, c, r, c);
    }
  },
  insertar: function (shift) {
    var H = this.H(), a = this.areas[0];
    if (this.esFilaEntera()) { H.insertarFilas(this.hoja, a.r1, a.r2 - a.r1 + 1); return; }
    if (this.esColumnaEntera()) { H.insertarColumnas(this.hoja, a.c1, a.c2 - a.c1 + 1); return; }
    var u = H.ultimaCelda(this.hoja), n, r, c;
    if (shift === -4161) {
      n = a.c2 - a.c1 + 1;
      for (r = a.r1; r <= a.r2; r++) for (c = u.col; c >= a.c1; c--) this.moverCelda(r, c, r, c + n);
    } else {
      n = a.r2 - a.r1 + 1;
      for (c = a.c1; c <= a.c2; c++) for (r = u.fila; r >= a.r1; r--) this.moverCelda(r, c, r + n, c);
    }
  },
  moverCelda: function (r0, c0, r1, c1) {
    var H = this.H();
    H.escribir(this.hoja, r1, c1, H.leerCrudo(this.hoja, r0, c0) || '');
    H.ponerFormato(this.hoja, r1, c1, null, H.leerFormato(this.hoja, r0, c0));
    if (r0 !== r1 || c0 !== c1) { H.escribir(this.hoja, r0, c0, ''); H.ponerFormato(this.hoja, r0, c0, null, null); }
  },
  // ── Buscar ──
  buscar: function (que, despues, enFormulas, entera, porColumnas, haciaAtras, mayus) {
    var H = this.H(), hoja = this.hoja, areas = this.esFilaEntera() || this.esColumnaEntera() ? this.areasUsadas() : this.areas;
    var buscado = aTexto(v_(que));
    var re = patronLike(buscado.replace(/[\[\]#]/g, function (c) { return '[' + c + ']'; }).replace(/~\*/g, '[*]').replace(/~\?/g, '[?]'), !mayus);
    var reParcial = new RegExp(re.source.replace(/^\^/, '').replace(/\$$/, ''), mayus ? '' : 'i');
    var celdas = [];
    areas.forEach(function (a) {
      if (porColumnas) { for (var c = a.c1; c <= a.c2; c++) for (var r = a.r1; r <= a.r2; r++) celdas.push([r, c]); }
      else { for (var r2 = a.r1; r2 <= a.r2; r2++) for (var c2 = a.c1; c2 <= a.c2; c2++) celdas.push([r2, c2]); }
    });
    if (!celdas.length) return null;
    var inicio = 0;
    if (despues instanceof Rango) {
      var d = despues.limites();
      for (var i = 0; i < celdas.length; i++) if (celdas[i][0] === d.r1 && celdas[i][1] === d.c1) { inicio = i + 1; break; }
    }
    for (var k = 0; k < celdas.length; k++) {
      var idx = haciaAtras ? ((inicio - 2 - k) % celdas.length + celdas.length) % celdas.length : (inicio + k) % celdas.length;
      var rr = celdas[idx][0], cc = celdas[idx][1];
      var txt = enFormulas ? H.leerCrudo(hoja, rr, cc) : H.leerTexto(hoja, rr, cc);
      if (txt === '' || txt === null || txt === undefined) continue;
      txt = String(txt);
      if (entera ? re.test(txt) : reParcial.test(txt)) return this.celda(rr, cc);
    }
    return null;
  },
  // ── obtener / asignar ──
  obtener: function (n, a, nm, f) {
    var M = this.modelo, H = this.H(), lim = this.areas[0], self = this;
    switch (n) {
      case '': if (!a.length) return this.leerValor(); return this.item(v_(a[0]), a.length > 1 ? v_(a[1]) : undefined);
      case 'item': return this.item(v_(argReq(a, nm, 0, 'rowindex')), arg(a, nm, 1, 'columnindex') !== undefined ? v_(arg(a, nm, 1, 'columnindex')) : undefined);
      case 'value': case 'value2': return this.leerValor();
      case 'formula': case 'formulalocal': case 'formula2': case 'formulaarray': return this.leerFormula('a1');
      case 'formular1c1': case 'formular1c1local': case 'formula2r1c1': return this.leerFormula('r1c1');
      case 'text': return H.leerTexto(this.hoja, lim.r1, lim.c1);
      case 'hasformula': { var raw = H.leerCrudo(this.hoja, lim.r1, lim.c1); return typeof raw === 'string' && raw.charAt(0) === '='; }
      case 'address': {
        var absF = aBooleano(v_(arg(a, nm, 0, 'rowabsolute', true))), absC = aBooleano(v_(arg(a, nm, 1, 'columnabsolute', true)));
        var estilo = aNumero(v_(arg(a, nm, 2, 'referencestyle', 1))), ext = aBooleano(v_(arg(a, nm, 3, 'external', false)));
        if (estilo === -4150) return 'R' + (lim.r1 + 1) + 'C' + (lim.c1 + 1) + (lim.r2 !== lim.r1 || lim.c2 !== lim.c1 ? ':R' + (lim.r2 + 1) + 'C' + (lim.c2 + 1) : '');
        return this.direccion(absF, absC, ext);
      }
      case 'addresslocal': return this.direccion(true, true);
      case 'row': return lim.r1 + 1;
      case 'column': return lim.c1 + 1;
      case 'rows': { if (a.length) { var rr = new Rango(M, this.hoja, this.areas); rr.modo = 'filas'; return rr.item(v_(a[0])); } var r = new Rango(M, this.hoja, this.areas); r.modo = 'filas'; return r; }
      case 'columns': { if (a.length) { var cc = new Rango(M, this.hoja, this.areas); cc.modo = 'columnas'; return cc.item(v_(a[0])); } var c = new Rango(M, this.hoja, this.areas); c.modo = 'columnas'; return c; }
      case 'count': case 'countlarge':
        if (this.modo === 'filas') return this.areas.reduce(function (s, x) { return s + x.r2 - x.r1 + 1; }, 0);
        if (this.modo === 'columnas') return this.areas.reduce(function (s, x) { return s + x.c2 - x.c1 + 1; }, 0);
        return this.totalCeldas();
      case 'cells': if (!a.length) { var rc = new Rango(M, this.hoja, this.areas); return rc; } return this.item(v_(a[0]), a.length > 1 ? v_(a[1]) : undefined);
      case 'offset': return this.offset(aNumero(v_(arg(a, nm, 0, 'rowoffset', 0))), aNumero(v_(arg(a, nm, 1, 'columnoffset', 0))));
      case 'resize': {
        var nfr = arg(a, nm, 0, 'rowsize'), ncr = arg(a, nm, 1, 'columnsize');
        var hf = nfr === undefined ? lim.r2 - lim.r1 + 1 : aNumero(v_(nfr)), hc = ncr === undefined ? lim.c2 - lim.c1 + 1 : aNumero(v_(ncr));
        if (hf < 1 || hc < 1) throw err(1004, 'Resize necesita un tamaño de al menos 1');
        return new Rango(M, this.hoja, [{ r1: lim.r1, c1: lim.c1, r2: lim.r1 + hf - 1, c2: lim.c1 + hc - 1 }]);
      }
      case 'end': return this.fin(aNumero(v_(argReq(a, nm, 0, 'direction'))));
      case 'currentregion': return this.regionActual();
      case 'entirerow': { var er = new Rango(M, this.hoja, this.areas.map(function (x) { return { r1: x.r1, c1: 0, r2: x.r2, c2: MAX_COLS - 1 }; })); er.modo = 'filas'; return er; }
      case 'entirecolumn': { var ec = new Rango(M, this.hoja, this.areas.map(function (x) { return { r1: 0, c1: x.c1, r2: MAX_FILAS - 1, c2: x.c2 }; })); ec.modo = 'columnas'; return ec; }
      case 'mergearea': { var mc = H.combinada && H.combinada(this.hoja, lim.r1, lim.c1); return mc ? M.rango(this.hoja, mc.r1, mc.c1, mc.r2, mc.c2) : this.celda(lim.r1, lim.c1); }
      case 'mergecells': return !!(H.combinada && H.combinada(this.hoja, lim.r1, lim.c1));
      case 'areas': return new ListaSoloLectura(this.areas.map(function (x) { return new Rango(M, self.hoja, [x]); }), 'Areas', 1);
      case 'worksheet': case 'parent': return new Hoja(M, this.hoja);
      case 'application': return M.app;
      case 'font': return this.fuente();
      case 'interior': return this.interior();
      case 'borders': return a.length ? this.bordes(aNumero(v_(a[0]))) : this.bordes();
      case 'numberformat': case 'numberformatlocal': return this.formato().formatoNumero || 'General';
      case 'style': { var bE = this.limites(), nE = H.leerEstiloCelda ? H.leerEstiloCelda(this.hoja, bE.r1, bE.c1) : 'Normal'; return new ObjExcel('Style', M, { obtener: function (k) { return k === 'name' || k === 'namelocal' || k === '' ? nE : (k === 'builtin' ? true : NO_ENCONTRADO); }, asignar: function () {}, porDefecto: function () { return nE; } }); }
      case 'horizontalalignment': { var al = this.formato().alinH; return al === 'center' ? -4108 : al === 'right' ? -4152 : al === 'left' ? -4131 : 1; }
      case 'verticalalignment': { var av = this.formato().alinV; return av === 'top' ? -4160 : av === 'middle' ? -4108 : -4107; }
      case 'wraptext': return !!this.formato().ajustar;
      case 'indentlevel': return this.formato().sangria || 0;
      case 'orientation': return this.formato().rotacion || 0;
      case 'shrinktofit': return false;
      case 'locked': return true;
      case 'columnwidth': return H.anchoColumna ? H.anchoColumna(this.hoja, lim.c1) : 8.43;
      case 'rowheight': return H.altoFila ? H.altoFila(this.hoja, lim.r1) : 15;
      case 'height': case 'width': case 'left': case 'top': {
        if (H.rectCelda) {
          var p1 = H.rectCelda(this.hoja, lim.r1, lim.c1), p2 = H.rectCelda(this.hoja, Math.min(lim.r2, 1048575), Math.min(lim.c2, 16383));
          if (n === 'left') return p1.left;
          if (n === 'top') return p1.top;
          if (n === 'width') return Math.round((p2.left + p2.width - p1.left) * 100) / 100;
          return Math.round((p2.top + p2.height - p1.top) * 100) / 100;
        }
        if (n === 'height') return H.altoFila ? H.altoFila(this.hoja, lim.r1) : 15;
        if (n === 'width') return (H.anchoColumna ? H.anchoColumna(this.hoja, lim.c1) : 8.43) * 7;
        return 0;
      }
      case 'hidden': return this.esColumnaEntera() || this.modo === 'columnas' ? !!(H.columnaOculta && H.columnaOculta(this.hoja, lim.c1)) : !!(H.filaOculta && H.filaOculta(this.hoja, lim.r1));
      case 'select': case 'activate': this.seleccionar(); return VACIO;
      case 'show': return VACIO;
      case 'clear': this.borrar(true, true); return VACIO;
      case 'clearcontents': this.borrar(true, false); return VACIO;
      case 'clearformats': this.borrar(false, true); return VACIO;
      case 'clearcomments': case 'clearnotes': { var Hh = H; this.cadaCelda(function (r, c) { Hh.ponerComentario && Hh.ponerComentario(self.hoja, r, c, ''); }, true); return VACIO; }
      case 'clearhyperlinks': case 'clearoutline': return VACIO;
      case 'delete': this.eliminar(arg(a, nm, 0, 'shift') !== undefined ? aNumero(v_(arg(a, nm, 0, 'shift'))) : undefined); return VACIO;
      case 'insert': this.insertar(arg(a, nm, 0, 'shift') !== undefined ? aNumero(v_(arg(a, nm, 0, 'shift'))) : undefined); return VACIO;
      case 'copy': {
        var destino = arg(a, nm, 0, 'destination');
        if (destino instanceof Rango) { this.pegarEn(destino, 'todo'); return VACIO; }
        M.portapapeles = this; return VACIO;
      }
      case 'cut': {
        var dest = arg(a, nm, 0, 'destination');
        if (dest instanceof Rango) {
          var foto = new Rango(M, this.hoja, this.areas);
          this.pegarEn(dest, 'todo');
          var d0 = dest.limites(), o0 = this.limites();
          this.cadaCelda(function (r, c) {
            var rd = r - o0.r1 + d0.r1, cd = c - o0.c1 + d0.c1;
            if (dest.hoja === self.hoja && rd === r && cd === c) return;
            if (dest.hoja === self.hoja && rd >= d0.r1 && rd <= d0.r1 + (o0.r2 - o0.r1) && r >= d0.r1 && r <= d0.r1 + (o0.r2 - o0.r1) && c >= d0.c1 && c <= d0.c1 + (o0.c2 - o0.c1)) return;
            H.escribir(self.hoja, r, c, ''); H.ponerFormato(self.hoja, r, c, null, null);
          });
          return VACIO;
        }
        M.portapapeles = this; M.cortar = true; return VACIO;
      }
      case 'pastespecial': {
        if (!M.portapapeles) throw err(1004, 'No hay nada copiado para pegar (PasteSpecial)');
        var tipo = aNumero(v_(arg(a, nm, 0, 'paste', -4104))), op = aNumero(v_(arg(a, nm, 1, 'operation', -4142)));
        var saltar = aBooleano(v_(arg(a, nm, 2, 'skipblanks', false))), trans = aBooleano(v_(arg(a, nm, 3, 'transpose', false)));
        var que = tipo === -4163 ? 'valores' : tipo === -4122 ? 'formatos' : tipo === -4123 ? 'formulas' : tipo === 12 ? 'valoresyformato' : tipo === 8 ? 'anchos' : 'todo';
        if (que === 'anchos') return VACIO;
        M.portapapeles.pegarEn(this, que, op, saltar, trans);
        return VACIO;
      }
      case 'find': {
        var que2 = argReq(a, nm, 0, 'what'), despues = arg(a, nm, 1, 'after'), lookin = aNumero(v_(arg(a, nm, 2, 'lookin', -4163)));
        var lookat = aNumero(v_(arg(a, nm, 3, 'lookat', 2))), orden = aNumero(v_(arg(a, nm, 4, 'searchorder', 1)));
        var direccion = aNumero(v_(arg(a, nm, 5, 'searchdirection', 1))), mayus = aBooleano(v_(arg(a, nm, 6, 'matchcase', false)));
        M.ultimaBusqueda = { rango: this, que: que2, formulas: lookin === -4123, entera: lookat === 1, columnas: orden === 2, mayus: mayus };
        return this.buscar(que2, despues, lookin === -4123, lookat === 1, orden === 2, direccion === 2, mayus);
      }
      case 'findnext': case 'findprevious': {
        var ub = M.ultimaBusqueda;
        if (!ub) return null;
        return ub.rango.buscar(ub.que, arg(a, nm, 0, 'after'), ub.formulas, ub.entera, ub.columnas, n === 'findprevious', ub.mayus);
      }
      case 'replace': {
        var de = aTexto(v_(argReq(a, nm, 0, 'what'))), por = aTexto(v_(argReq(a, nm, 1, 'replacement'))), entera = aNumero(v_(arg(a, nm, 2, 'lookat', 2))) === 1, may = aBooleano(v_(arg(a, nm, 4, 'matchcase', false)));
        var reB = new RegExp(patronLike(de, !may).source.replace(/^\^/, '').replace(/\$$/, ''), may ? 'g' : 'gi'), hubo = false;
        this.cadaCelda(function (r, c) {
          var crudo = H.leerCrudo(self.hoja, r, c);
          if (crudo === '' || crudo === null || crudo === undefined) return;
          var t = String(crudo), nuevo;
          if (entera) { if (patronLike(de, !may).test(t)) nuevo = por; }
          else if (reB.test(t)) { reB.lastIndex = 0; nuevo = t.replace(reB, por.replace(/\$/g, '$$$$')); }
          reB.lastIndex = 0;
          if (nuevo !== undefined && nuevo !== t) { var nn = numeroDeTexto(nuevo, true); H.escribir(self.hoja, r, c, nuevo.charAt(0) !== '=' && !isNaN(nn) && nuevo.trim() !== '' ? nn : nuevo); hubo = true; }
        }, true);
        return hubo;
      }
      case 'specialcells': {
        var tipoSC = aNumero(v_(argReq(a, nm, 0, 'type'))), areasSC = [], base = this.totalCeldas() === 1 ? new Rango(M, this.hoja, this.areasUsadasHoja()) : this;
        if (tipoSC === 11) { var u2 = H.ultimaCelda(this.hoja); return this.celda(Math.max(0, u2.fila), Math.max(0, u2.col)); }
        base.cadaCelda(function (r, c) {
          var crudo = H.leerCrudo(self.hoja, r, c), vacia = crudo === '' || crudo === null || crudo === undefined;
          var esF = typeof crudo === 'string' && crudo.charAt(0) === '=';
          var ok = tipoSC === 4 ? vacia : tipoSC === 2 ? !vacia && !esF : tipoSC === -4123 ? esF : tipoSC === 12 ? !(H.filaOculta && H.filaOculta(self.hoja, r)) && !(H.columnaOculta && H.columnaOculta(self.hoja, c)) : tipoSC === -4144 ? !!(H.comentario && H.comentario(self.hoja, r, c)) : false;
          if (ok) areasSC.push({ r1: r, c1: c, r2: r, c2: c });
        }, true);
        if (!areasSC.length) throw err(1004, 'No se encontraron celdas');
        return new Rango(M, this.hoja, unirAreas(areasSC));
      }
      case 'sort': {
        var claves = [];
        [['key1', 'order1', 0, 1], ['key2', 'order2', 3, 4], ['key3', 'order3', 5, 6]].forEach(function (k) {
          var key = arg(a, nm, k[2], k[0]);
          if (key === undefined) return;
          var col = key instanceof Rango ? key.limites().c1 : indiceCol(String(v_(key)).replace(/\d+/g, ''));
          claves.push({ col: col, desc: aNumero(v_(arg(a, nm, k[3], k[1], 1))) === 2 });
        });
        var encabezado = aNumero(v_(arg(a, nm, 7, 'header', 2)));
        var b = this.esColumnaEntera() ? this.areasUsadas()[0] : lim;
        if (encabezado === 0) { var primera = H.leerValor(this.hoja, b.r1, claves.length ? claves[0].col : b.c1); encabezado = typeof primera === 'string' && primera !== '' && typeof H.leerValor(this.hoja, b.r1 + 1, claves.length ? claves[0].col : b.c1) === 'number' ? 1 : 2; }
        H.ordenar(this.hoja, encabezado === 1 ? b.r1 + 1 : b.r1, b.c1, b.r2, b.c2, claves.length ? claves : [{ col: b.c1, desc: false }]);
        return VACIO;
      }
      case 'autofilter': {
        var campo = arg(a, nm, 0, 'field'), c1 = arg(a, nm, 1, 'criteria1'), oper = arg(a, nm, 2, 'operator'), c2v = arg(a, nm, 3, 'criteria2');
        var bb = this.totalCeldas() === 1 ? this.regionActual().limites() : (this.esColumnaEntera() ? this.areasUsadas()[0] : lim);
        if (campo === undefined) { if (H.tieneAutoFiltro && H.tieneAutoFiltro(this.hoja)) H.quitarAutoFiltro(this.hoja); else H.autoFiltro(this.hoja, bb, null, null); return VACIO; }
        var crit = [];
        if (c1 !== undefined) { var v1 = v_(c1); if (v1 instanceof ArregloVBA) crit = v1.datos.map(aTexto); else crit.push(aTexto(v1)); }
        if (c2v !== undefined) crit.push(aTexto(v_(c2v)));
        H.autoFiltro(this.hoja, bb, bb.c1 + aNumero(v_(campo)) - 1, crit, oper !== undefined ? aNumero(v_(oper)) : 1);
        return VACIO;
      }
      case 'merge': this.combinar(true); return VACIO;
      case 'unmerge': this.combinar(false); return VACIO;
      case 'autofit': return VACIO;
      case 'calculate': H.calcular && H.calcular(); return VACIO;
      case 'filldown': case 'fillright': case 'fillup': case 'fillleft': {
        var o = lim, origen;
        if (n === 'filldown') origen = new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1, r2: o.r1, c2: o.c2 }]), origen.pegarEn(new Rango(M, this.hoja, [{ r1: o.r1 + 1, c1: o.c1, r2: o.r2, c2: o.c2 }]), 'todo');
        else if (n === 'fillright') origen = new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1, r2: o.r2, c2: o.c1 }]), origen.pegarEn(new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1 + 1, r2: o.r2, c2: o.c2 }]), 'todo');
        else if (n === 'fillup') origen = new Rango(M, this.hoja, [{ r1: o.r2, c1: o.c1, r2: o.r2, c2: o.c2 }]), origen.pegarEn(new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1, r2: o.r2 - 1, c2: o.c2 }]), 'todo');
        else origen = new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c2, r2: o.r2, c2: o.c2 }]), origen.pegarEn(new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1, r2: o.r2, c2: o.c2 - 1 }]), 'todo');
        return VACIO;
      }
      case 'autofill': {
        var destA = argReq(a, nm, 0, 'destination'), tipoA = aNumero(v_(arg(a, nm, 1, 'type', 0)));
        if (!(destA instanceof Rango)) throw err(13);
        this.autoRellenar(destA, tipoA);
        return VACIO;
      }
      case 'addcomment': { H.ponerComentario && H.ponerComentario(this.hoja, lim.r1, lim.c1, aTexto(v_(arg(a, nm, 0, 'text', '')))); return comentarioObj(this); }
      case 'addcommentthreaded': { H.ponerComentario && H.ponerComentario(this.hoja, lim.r1, lim.c1, aTexto(v_(arg(a, nm, 0, 'text', '')))); return comentarioObj(this); }
      case 'comment': return H.comentario && H.comentario(this.hoja, lim.r1, lim.c1) ? comentarioObj(this) : null;
      case 'name': { var lista = H.listaNombres ? H.listaNombres() : []; for (var i = 0; i < lista.length; i++) { var rn = H.rangoNombrado(lista[i]); if (rn && rn.hoja === this.hoja && rn.r1 === lim.r1 && rn.c1 === lim.c1 && rn.r2 === lim.r2 && rn.c2 === lim.c2) return M.coleccionNombres().obtener('', [lista[i]], {}); } throw err(1004); }
      case 'next': return this.celda(lim.r1, lim.c1 + 1);
      case 'previous': return lim.c1 > 0 ? this.celda(lim.r1, lim.c1 - 1) : null;
      case 'printout': case 'printpreview': case 'speak': case 'dirty': case 'group': case 'ungroup': case 'removeduplicates':
        if (n === 'removeduplicates') { this.quitarDuplicados(arg(a, nm, 0, 'columns'), aNumero(v_(arg(a, nm, 1, 'header', 2)))); }
        return VACIO;
      case 'hyperlinks': return coleccionNoSoportada(M, 'Hyperlinks', { nombre: this.hoja });
      case 'characters': return new ObjExcel('Characters', M, { obtener: function (k) { if (k === 'font') return self.fuente(); if (k === 'text') return H.leerTexto(self.hoja, lim.r1, lim.c1); return NO_ENCONTRADO; }, asignar: function () { return NO_ENCONTRADO; } });
      case 'dependents': case 'precedents': case 'directdependents': case 'directprecedents': throw err(1004, 'No se encontraron celdas');
      case 'listobject': return null;
      case 'validation': return validacionObj(this);
      case 'formatconditions': return coleccionNoSoportada(M, 'FormatConditions', { nombre: this.hoja });
      case 'copyfromrecordset': case 'copypicture': case 'texttocolumns': case 'consolidate': case 'subtotal': case 'advancedfilter': case 'goalseek': case 'table': case 'pivottable': case 'tablestyle':
        throw err(32809, 'Range.' + n + ' todavía no está disponible en la matriz.');
    }
    return NO_ENCONTRADO;
  },
  areasUsadasHoja: function () { var u = this.H().ultimaCelda(this.hoja); return [{ r1: 0, c1: 0, r2: Math.max(0, u.fila), c2: Math.max(0, u.col) }]; },
  asignaConArgs: function (n) { return n === 'value' || n === 'item' || n === 'cells'; },
  asignar: function (n, a, v) {
    var H = this.H(), self = this;
    switch (n) {
      case '': case 'value': case 'value2':
        if (a.length && n === '') { var it = this.item(v_(a[0]), a.length > 1 ? v_(a[1]) : undefined); it.escribirValores(v, false); return; }
        this.escribirValores(v, false); return;
      case 'item': case 'cells': { var it2 = this.item(v_(a[0]), a.length > 1 ? v_(a[1]) : undefined); it2.escribirValores(v, false); return; }
      case 'formula': case 'formulalocal': case 'formula2': case 'formulaarray': this.escribirValores(v, true); return;
      case 'formular1c1': case 'formular1c1local': case 'formula2r1c1': this.escribirValores(v, 'r1c1'); return;
      case 'numberformat': case 'numberformatlocal': this.ponerFormato({ formatoNumero: aTexto(v) }); return;
      case 'horizontalalignment': this.ponerFormato({ alinH: ALINEACIONES_H[String(aNumero(v))] || '' }); return;
      case 'verticalalignment': this.ponerFormato({ alinV: ALINEACIONES_V[String(aNumero(v))] || 'bottom' }); return;
      case 'wraptext': this.ponerFormato({ ajustar: aBooleano(v) }); return;
      case 'indentlevel': this.ponerFormato({ sangria: aNumero(v) }); return;
      case 'orientation': this.ponerFormato({ rotacion: aNumero(v) }); return;
      case 'columnwidth': { if (!H.ponerAnchoColumna) return; var b = this.limites(); for (var c = b.c1; c <= Math.min(b.c2, b.c1 + 200); c++) H.ponerAnchoColumna(this.hoja, c, aNumero(v)); return; }
      case 'rowheight': { if (!H.ponerAltoFila) return; var b2 = this.limites(), u = H.ultimaCelda(this.hoja); for (var r = b2.r1; r <= Math.min(b2.r2, Math.max(u.fila, b2.r1)); r++) H.ponerAltoFila(this.hoja, r, aNumero(v)); return; }
      case 'hidden': {
        var oc = aBooleano(v), b3 = this.limites();
        if (this.esColumnaEntera() || this.modo === 'columnas') { for (var c3 = b3.c1; c3 <= b3.c2; c3++) H.ocultarColumna && H.ocultarColumna(this.hoja, c3, oc); }
        else { var u3 = H.ultimaCelda(this.hoja); for (var r3 = b3.r1; r3 <= Math.min(b3.r2, Math.max(u3.fila, b3.r1) + 100); r3++) H.ocultarFila && H.ocultarFila(this.hoja, r3, oc); }
        return;
      }
      case 'mergecells': this.combinar(aBooleano(v)); return;
      case 'name': H.ponerRangoNombrado && H.ponerRangoNombrado(aTexto(v), this.refHost()); return;
      case 'style': { var nomE = v instanceof ObjExcel && v.tipoNombre === 'Style' ? v.obtener('name') : aTexto(v), selfE = this; if (!H.ponerEstiloCelda) return; this.cadaCelda(function (r, c) { H.ponerEstiloCelda(selfE.hoja, r, c, nomE); }, true); return; }
      case 'locked': case 'formulahidden': case 'shrinktofit': case 'addindent': case 'readingorder': case 'showdetail': case 'useStandardHeight': case 'usestandardheight': case 'usestandardwidth': return;
    }
    return NO_ENCONTRADO;
  },
  borrar: function (contenido, formato) {
    var H = this.H(), hoja = this.hoja;
    if (contenido && H.estaProtegida && H.estaProtegida(hoja)) throw err(1004, 'La hoja "' + hoja + '" está protegida');
    this.cadaCelda(function (r, c) {
      if (contenido) H.escribir(hoja, r, c, '');
      if (formato) H.ponerFormato(hoja, r, c, null, null);
    }, true);
  },
  combinar: function (si) {
    var H = this.H();
    if (!H.combinar) return;
    var self = this;
    this.areas.forEach(function (a) { H.combinar(self.hoja, a.r1, a.c1, a.r2, a.c2, si); });
  },
  autoRellenar: function (destino, tipo) {
    var H = this.H(), o = this.limites(), d = destino.limites();
    var vertical = d.c1 === o.c1 && d.c2 === o.c2;
    var nOrig = vertical ? o.r2 - o.r1 + 1 : o.c2 - o.c1 + 1;
    var largo = vertical ? d.r2 - d.r1 + 1 : d.c2 - d.c1 + 1, ancho = vertical ? o.c2 - o.c1 + 1 : o.r2 - o.r1 + 1;
    for (var k = 0; k < ancho; k++) {
      var serie = [];
      for (var i = 0; i < nOrig; i++) serie.push(vertical ? [o.r1 + i, o.c1 + k] : [o.r1 + k, o.c1 + i]);
      var crudos = serie.map(function (p) { return H.leerCrudo(this.hoja, p[0], p[1]); }, this);
      var nums = crudos.map(function (x) { return typeof x === 'number' ? x : (typeof x === 'string' && x !== '' && x.charAt(0) !== '=' && !isNaN(numeroDeTexto(x, true)) ? numeroDeTexto(x, true) : null); });
      var esSerie = tipo !== 1 && nums.every(function (x) { return x !== null; }) && (nOrig > 1 || tipo === 2);
      var paso = esSerie ? (nOrig > 1 ? (nums[nOrig - 1] - nums[0]) / (nOrig - 1) : 1) : 0;
      for (var j = nOrig; j < largo; j++) {
        var rr = vertical ? d.r1 + j : o.r1 + k, cc = vertical ? o.c1 + k : d.c1 + j;
        var src = serie[j % nOrig];
        if (esSerie) H.escribir(this.hoja, rr, cc, nums[0] + paso * j);
        else {
          var crudo = crudos[j % nOrig];
          H.escribir(this.hoja, rr, cc, typeof crudo === 'string' && crudo.charAt(0) === '=' && H.moverFormula ? H.moverFormula(crudo, rr - src[0], cc - src[1]) : (crudo === undefined || crudo === null ? '' : crudo));
        }
        H.ponerFormato(this.hoja, rr, cc, null, H.leerFormato(this.hoja, src[0], src[1]));
      }
    }
  },
  quitarDuplicados: function (columnas, encabezado) {
    var H = this.H(), b = this.esColumnaEntera() ? this.areasUsadas()[0] : this.limites(), hoja = this.hoja;
    var cols = [];
    if (columnas === undefined) for (var c = b.c1; c <= b.c2; c++) cols.push(c);
    else { var cv = v_(columnas); if (cv instanceof ArregloVBA) cols = cv.datos.map(function (x) { return b.c1 + aNumero(x) - 1; }); else cols = [b.c1 + aNumero(cv) - 1]; }
    var inicio = encabezado === 1 ? b.r1 + 1 : b.r1, vistas = {}, filas = [];
    for (var r = inicio; r <= b.r2; r++) {
      var k = cols.map(function (c) { return String(H.leerValor(hoja, r, c)).toLowerCase(); }).join('\u0001');
      if (vistas[k]) continue;
      vistas[k] = true;
      var fila = [];
      for (var c2 = b.c1; c2 <= b.c2; c2++) fila.push({ crudo: H.leerCrudo(hoja, r, c2), fmt: H.leerFormato(hoja, r, c2) });
      filas.push(fila);
    }
    for (var r2 = inicio; r2 <= b.r2; r2++) {
      var f2 = filas[r2 - inicio];
      for (var c3 = b.c1; c3 <= b.c2; c3++) {
        if (f2) { H.escribir(hoja, r2, c3, f2[c3 - b.c1].crudo || ''); H.ponerFormato(hoja, r2, c3, null, f2[c3 - b.c1].fmt); }
        else { H.escribir(hoja, r2, c3, ''); H.ponerFormato(hoja, r2, c3, null, null); }
      }
    }
  }
};
function unirAreas(celdas) {
  // Junta celdas sueltas en franjas horizontales contiguas (para que SpecialCells no devuelva miles de áreas)
  celdas.sort(function (a, b) { return a.r1 - b.r1 || a.c1 - b.c1; });
  var out = [];
  celdas.forEach(function (x) {
    var u = out[out.length - 1];
    if (u && u.r1 === x.r1 && u.r2 === x.r2 && u.c2 + 1 === x.c1) u.c2 = x.c2;
    else out.push({ r1: x.r1, c1: x.c1, r2: x.r2, c2: x.c2 });
  });
  // y franjas iguales de filas seguidas en bloques
  var bloques = [];
  out.forEach(function (x) {
    var hecho = bloques.some(function (b) { if (b.c1 === x.c1 && b.c2 === x.c2 && b.r2 + 1 === x.r1) { b.r2 = x.r2; return true; } return false; });
    if (!hecho) bloques.push(x);
  });
  return bloques;
}
function comentarioObj(rango) {
  var H = rango.H(), b = rango.limites();
  return new ObjExcel('Comment', rango.modelo, {
    obtener: function (n, a, nm) {
      if (n === 'text') { var t = arg(a, nm, 0, 'text'); if (t !== undefined) { H.ponerComentario(rango.hoja, b.r1, b.c1, aTexto(v_(t))); return aTexto(v_(t)); } return H.comentario(rango.hoja, b.r1, b.c1) || ''; }
      if (n === 'delete') { H.ponerComentario(rango.hoja, b.r1, b.c1, ''); return VACIO; }
      if (n === 'visible' || n === 'shape') return false;
      if (n === 'author') return '';
      return NO_ENCONTRADO;
    },
    asignar: function (n) { if (n === 'visible') return; return NO_ENCONTRADO; }
  });
}
function validacionObj(rango) {
  var H = rango.H();
  return new ObjExcel('Validation', rango.modelo, {
    obtener: function (n, a, nm) {
      if (n === 'delete') { H.ponerValidacionLista && H.ponerValidacionLista(rango.hoja, rango.limites(), null); return VACIO; }
      if (n === 'add') {
        var tipo = aNumero(v_(arg(a, nm, 0, 'type', 3))), f1 = arg(a, nm, 3, 'formula1');
        if (tipo !== 3) throw err(32809, 'Solo se pueden crear validaciones de tipo lista desde VBA.');
        var t = aTexto(v_(f1));
        H.ponerValidacionLista && H.ponerValidacionLista(rango.hoja, rango.limites(), t.charAt(0) === '=' ? [t] : t.split(/[,;]/).map(function (x) { return x.trim(); }));
        return VACIO;
      }
      if (n === 'modify') return VACIO;
      if (n === 'type') return 3;
      return NO_ENCONTRADO;
    },
    asignar: function () { return; }
  });
}

// ── 09-proyecto.js ──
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

// ── 10-escribir.js ──
// ════════════════════════════════════════════════════════════════
// 10) ESCRIBIR un vbaProject.bin (MS-OVBA) a partir del código fuente,
// para exportar el libro como .xlsm con las macros adentro.
// _VBA_PROJECT va con versión 0xFFFF: Excel no usa caché de p-code y
// compila el código fuente al abrir el archivo.
// ════════════════════════════════════════════════════════════════
// Compresión MS-OVBA 2.4.1 (LZ77 por bloques de 4096 bytes)
function comprimirOVBA(datos) {
  var out = [1], n = datos.length, pos = 0;
  while (pos < n) {
    var inicioBloque = out.length, ini = pos, fin = Math.min(pos + 4096, n);
    out.push(0, 0);
    var cadenas = {}; // clave de 3 bytes → posiciones dentro del bloque
    var registrar = function (p) {
      if (p + 2 >= fin) return;
      var k = datos[p] | (datos[p + 1] << 8) | (datos[p + 2] << 16);
      (cadenas[k] || (cadenas[k] = [])).push(p);
    };
    while (pos < fin) {
      var iBand = out.length, band = 0;
      out.push(0);
      for (var bit = 0; bit < 8 && pos < fin; bit++) {
        var d = pos - ini, mejor = 0, mejorDesp = 0;
        if (d > 0 && pos + 2 < fin) {
          var bits = Math.max(Math.ceil(Math.log2(d)), 4), maxLargo = (0xFFFF >> bits) + 3;
          var k = datos[pos] | (datos[pos + 1] << 8) | (datos[pos + 2] << 16), lista = cadenas[k];
          if (lista) for (var j = lista.length - 1, prob = 0; j >= 0 && prob < 64; j--, prob++) {
            var c = lista[j], l = 0;
            while (pos + l < fin && l < maxLargo && datos[c + l] === datos[pos + l]) l++;
            if (l > mejor) { mejor = l; mejorDesp = pos - c; if (l === maxLargo) break; }
          }
        }
        if (mejor >= 3) {
          var tok = ((mejorDesp - 1) << (16 - bits)) | (mejor - 3);
          out.push(tok & 255, (tok >> 8) & 255);
          band |= 1 << bit;
          for (var q = 0; q < mejor; q++) registrar(pos + q);
          pos += mejor;
        } else { registrar(pos); out.push(datos[pos++]); }
      }
      out[iBand] = band;
    }
    var tam = out.length - inicioBloque;
    if (tam > 4098) { // no comprime: bloque sin comprimir de 4096 bytes (relleno con ceros)
      out.length = inicioBloque;
      out.push(0xFF, 0x3F);
      for (var r = ini; r < ini + 4096; r++) out.push(r < fin ? datos[r] : 0);
    } else {
      var cab = (tam - 3) | 0x3000 | 0x8000;
      out[inicioBloque] = cab & 255; out[inicioBloque + 1] = (cab >> 8) & 255;
    }
  }
  return Uint8Array.from(out);
}
// Texto → bytes Windows-1252 (los caracteres que no entran se cambian por "?")
var CP1252_EXTRA = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E,
  0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
function bytes1252(s) {
  var o = new Array(s.length);
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o[i] = c < 0x80 || (c >= 0xA0 && c <= 0xFF) ? c : (CP1252_EXTRA[c] || 0x3F); }
  return o;
}
function bytesUTF16(s) { var o = []; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o.push(c & 255, c >> 8); } return o; }
function u16(v) { return [v & 255, (v >> 8) & 255]; }
function u32(v) { return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]; }
function registro(id, datos) { return u16(id).concat(u32(datos.length), datos); }
var VB_BASE_LIBRO = '0{00020819-0000-0000-C000-000000000046}', VB_BASE_HOJA = '0{00020820-0000-0000-C000-000000000046}';
// Quita la cabecera "VERSION … / Attribute VB_…" que el archivo traiga y pone la correcta
function guidAzar() {
  var h = '0123456789ABCDEF', s = '';
  for (var i = 0; i < 32; i++) s += h[i === 12 ? 4 : i === 16 ? 8 + Math.floor(Math.random() * 4) : Math.floor(Math.random() * 16)];
  return s.slice(0, 8) + '-' + s.slice(8, 12) + '-' + s.slice(12, 16) + '-' + s.slice(16, 20) + '-' + s.slice(20);
}
function cabeceraModulo(m) {
  var cuerpo = String(m.codigo || '').replace(/\r\n?/g, '\n');
  cuerpo = cuerpo.replace(/^\s*VERSION\s+[\d.]+\s+CLASS\s*\nBEGIN\n[\s\S]*?\nEND\n/i, '');
  var lineas = cuerpo.split('\n'), i = 0;
  while (i < lineas.length && /^\s*Attribute\s+VB_\w+\s*=/i.test(lineas[i])) i++;
  cuerpo = lineas.slice(i).join('\n');
  var a = ['Attribute VB_Name = "' + m.nombre + '"'];
  if (m.tipo === 'libro' || m.tipo === 'hoja') a.push('Attribute VB_Base = "' + (m.tipo === 'libro' ? VB_BASE_LIBRO : VB_BASE_HOJA) + '"', 'Attribute VB_GlobalNameSpace = False', 'Attribute VB_Creatable = False',
    'Attribute VB_PredeclaredId = True', 'Attribute VB_Exposed = True', 'Attribute VB_TemplateDerived = False', 'Attribute VB_Customizable = True');
  else if (m.tipo === 'formulario') {
    var vbBase = /Attribute\s+VB_Base\s*=\s*"(0\{[0-9A-F-]{36}\}\{[0-9A-F-]{36}\})"/i.exec(String(m.codigo || ''));
    a.push('Attribute VB_Base = "' + (vbBase ? vbBase[1] : '0{' + guidAzar() + '}{' + guidAzar() + '}') + '"', 'Attribute VB_GlobalNameSpace = False', 'Attribute VB_Creatable = False',
      'Attribute VB_PredeclaredId = True', 'Attribute VB_Exposed = False', 'Attribute VB_TemplateDerived = False', 'Attribute VB_Customizable = False');
  }
  else if (m.tipo === 'clase') a.push('Attribute VB_GlobalNameSpace = False', 'Attribute VB_Creatable = False', 'Attribute VB_PredeclaredId = False', 'Attribute VB_Exposed = False');
  var texto = a.join('\n') + '\n' + cuerpo;
  if (!/\n$/.test(texto)) texto += '\n';
  return texto.replace(/\n/g, '\r\n');
}
// modulos: [{ nombre, tipo: 'modulo' | 'clase' | 'libro' | 'hoja', codigo }]  →  bytes del vbaProject.bin
function crearVbaProjectBin(opciones, CFB) {
  var modulos = opciones.modulos, nombre = opciones.proyecto || 'VBAProject';
  if (!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(nombre)) nombre = 'VBAProject';
  modulos.forEach(function (m) { if (!/^[A-Za-z\u00C0-\u024F][\w\u00C0-\u024F]{0,30}$/.test(m.nombre)) throw new Error('Nombre de módulo no válido para Excel: ' + m.nombre); });
  // dir
  var d = [];
  d = d.concat(registro(0x0001, u32(1)), registro(0x0002, u32(0x0409)), registro(0x0014, u32(0x0409)), registro(0x0003, u16(1252)),
    registro(0x0004, bytes1252(nombre)), registro(0x0005, []), registro(0x0040, []), registro(0x0006, []), registro(0x003D, []),
    registro(0x0007, u32(0)), registro(0x0008, u32(0)));
  d = d.concat(u16(0x0009), u32(4), u32(0x52671F51), u16(0x20));          // PROJECTVERSION
  d = d.concat(registro(0x000C, []), registro(0x003C, []));
  var libid = '*\\G{00020430-0000-0000-C000-000000000046}#2.0#0#C:\\Windows\\System32\\stdole2.tlb#OLE Automation';
  d = d.concat(registro(0x0016, bytes1252('stdole')), registro(0x003E, bytesUTF16('stdole')),
    registro(0x000D, u32(libid.length).concat(bytes1252(libid), u32(0), u16(0))));
  var hayFormularios = modulos.some(function (m) { return m.tipo === 'formulario'; });
  var refs = (opciones.referencias || []).slice();
  if (hayFormularios && !refs.some(function (r) { return /0D452EE1-E08F-101A-852E-02608C4D0BB4/i.test(r.libid); }))
    refs.push({ nombre: 'MSForms', libid: '*\\G{0D452EE1-E08F-101A-852E-02608C4D0BB4}#2.0#0#C:\\Windows\\system32\\FM20.DLL#Microsoft Forms 2.0 Object Library' });
  refs.forEach(function (r) {
    d = d.concat(registro(0x0016, bytes1252(r.nombre)), registro(0x003E, bytesUTF16(r.nombre)),
      registro(0x000D, u32(r.libid.length).concat(bytes1252(r.libid), u32(0), u16(0))));
  });
  d = d.concat(registro(0x000F, u16(modulos.length)), registro(0x0013, u16(0xFFFF)));
  modulos.forEach(function (m) {
    d = d.concat(registro(0x0019, bytes1252(m.nombre)), registro(0x0047, bytesUTF16(m.nombre)),
      registro(0x001A, bytes1252(m.nombre)), registro(0x0032, bytesUTF16(m.nombre)),
      registro(0x001C, []), registro(0x0048, []), registro(0x0031, u32(0)), registro(0x001E, u32(0)), registro(0x002C, u16(0xFFFF)),
      registro(m.tipo === 'modulo' ? 0x0021 : 0x0022, []), registro(0x002B, []));
  });
  d = d.concat(u16(0x0010), u32(0));
  // PROJECT (texto). ID y CMG/DPB/GC = proyecto sin contraseña ni bloqueo (cifrados con la clave de ese ID)
  var p = ['ID="{8D807122-0657-42C8-BC6F-4B5FD08031C9}"'];
  modulos.forEach(function (m) { p.push(m.tipo === 'modulo' ? 'Module=' + m.nombre : m.tipo === 'clase' ? 'Class=' + m.nombre : m.tipo === 'formulario' ? 'BaseClass=' + m.nombre : 'Document=' + m.nombre + '/&H00000000'); });
  if (hayFormularios) p.push('Package={AC9F2F90-E877-11CE-9F68-00AA00574A4F}');
  p.push('Name="' + nombre + '"', 'HelpContextID="0"', 'VersionCompatible32="393222000"', 'CMG="DBD966ECE4F0E4F0E4F0E4F0"', 'DPB="5557E86E18E919E919E9"', 'GC="CFCD72F0961011111111EE"', '',
    '[Host Extender Info]', '&H00000001={3832D640-CF90-11CF-8E43-00A0C911005A};VBE;&H00000000', '', '[Workspace]');
  modulos.forEach(function (m) { p.push(m.nombre + '=0, 0, 0, 0, C'); });
  var textoProyecto = p.join('\r\n') + '\r\n';
  // PROJECTwm: nombres de módulo en MBCS y Unicode
  var wm = [];
  modulos.forEach(function (m) { wm = wm.concat(bytes1252(m.nombre), [0], bytesUTF16(m.nombre), [0, 0]); });
  wm.push(0, 0);
  var cfb = CFB.utils.cfb_new();
  var agregar = function (ruta, bytes) { CFB.utils.cfb_add(cfb, ruta, bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)); };
  agregar('/PROJECT', bytes1252(textoProyecto));
  agregar('/PROJECTwm', wm);
  agregar('/VBA/_VBA_PROJECT', [0xCC, 0x61, 0xFF, 0xFF, 0x00, 0x00, 0x00]);
  agregar('/VBA/dir', comprimirOVBA(Uint8Array.from(d)));
  modulos.forEach(function (m) { agregar('/VBA/' + m.nombre, comprimirOVBA(Uint8Array.from(bytes1252(cabeceraModulo(m))))); });
  // Diseño de cada formulario: un almacenamiento con el nombre del módulo
  modulos.forEach(function (m) {
    if (m.tipo !== 'formulario') return;
    var arch = escribirFormulario(m.nombre, m.formulario, opciones.avisos);
    Object.keys(arch).forEach(function (rel) { agregar('/' + m.nombre + '/' + rel, arch[rel]); });
  });
  try { CFB.utils.cfb_del(cfb, '/\u0001Sh33tJ5'); } catch (e) {}
  var salida = CFB.write(cfb, { type: 'array', fileType: 'cfb' });
  return salida instanceof Uint8Array ? salida : Uint8Array.from(salida);
}

// ── 11-formas.js ──
// ════════════════════════════════════════════════════════════════
// FORMAS, CONTROLES DE FORMULARIO Y GRÁFICOS DESDE VBA
// Worksheet.Shapes, CheckBoxes, Buttons, DropDowns, OptionButtons, Spinners,
// ScrollBars, ListBoxes, ChartObjects, OLEObjects, Pictures, TextBoxes.
// El host describe cada objeto con medidas en puntos (como Excel):
//   objetos(h) → [{ ref, nombre, clase, forma, ctl, … }]
//   objeto(h, ref) / cambiarObjeto(h, ref, prop, v) → ref / borrarObjeto / agregarObjeto(h, spec) → ref
// ════════════════════════════════════════════════════════════════
var COLECCIONES_FORMAS = {
  shapes: { tipo: 'Shapes', filtro: null },
  chartobjects: { tipo: 'ChartObjects', filtro: function (d) { return d.clase === 'grafico'; } },
  buttons: { tipo: 'Buttons', filtro: function (d) { return d.ctl === 'boton' && !d.activeX; }, ctl: 'boton' },
  checkboxes: { tipo: 'CheckBoxes', filtro: function (d) { return d.ctl === 'checkbox' && !d.activeX; }, ctl: 'checkbox' },
  dropdowns: { tipo: 'DropDowns', filtro: function (d) { return d.ctl === 'combo' && !d.activeX; }, ctl: 'combo' },
  optionbuttons: { tipo: 'OptionButtons', filtro: function (d) { return d.ctl === 'radio' && !d.activeX; }, ctl: 'radio' },
  spinners: { tipo: 'Spinners', filtro: function (d) { return d.ctl === 'numero' && !d.activeX; }, ctl: 'numero' },
  scrollbars: { tipo: 'ScrollBars', filtro: function (d) { return d.ctl === 'deslizante' && !d.activeX; }, ctl: 'deslizante' },
  listboxes: { tipo: 'ListBoxes', filtro: function (d) { return d.ctl === 'lista' && !d.activeX; }, ctl: 'lista' },
  oleobjects: { tipo: 'OLEObjects', filtro: function (d) { return d.activeX || d.forma === 'objeto'; } },
  pictures: { tipo: 'Pictures', filtro: function (d) { return d.forma === 'imagen' || d.forma === 'camara'; } },
  textboxes: { tipo: 'TextBoxes', filtro: function (d) { return d.forma === 'text'; } },
  labels: { tipo: 'Labels', filtro: function (d) { return d.ctl === 'etiqueta' && !d.activeX; }, ctl: 'etiqueta' },
  groupboxes: { tipo: 'GroupBoxes', filtro: function (d) { return d.ctl === 'grupo'; }, ctl: 'grupo' },
  editboxes: { tipo: 'EditBoxes', filtro: function (d) { return d.ctl === 'edit'; }, ctl: 'edit' },
  groupobjects: { tipo: 'GroupObjects', filtro: function (d) { return d.clase === 'grupo'; } }
};
// Tipo de control de formulario (xlFormControl) ↔ control de la matriz
var CTL_DE_TIPO = { 0: 'boton', 1: 'checkbox', 2: 'combo', 3: 'edit', 4: 'grupo', 5: 'etiqueta', 6: 'lista', 7: 'radio', 8: 'deslizante', 9: 'numero' };
var TIPO_DE_CTL = { boton: 0, checkbox: 1, combo: 2, edit: 3, grupo: 4, etiqueta: 5, lista: 6, radio: 7, deslizante: 8, numero: 9, estrellas: 9 };
var TIPO_SERIE_DE_VBA = function (t) { return t === 4 || t === 65 || t === 63 || t === 64 || t === 66 ? 'linea' : t === 1 || t === 76 || t === 77 ? 'area' : 'barra'; };
var VBA_DE_TIPO_SERIE = { linea: 4, area: 1, barra: 51 };
function rangoAPosicion(r) { var b = r.limites(); return { hoja: r.hoja, r1: b.r1, c1: b.c1, r2: b.r2, c2: b.c2 }; }
// Valor para una serie: un rango, un texto "=Hoja1!$B$2:$B$9" o "{1,2,3}", o un arreglo
function valorDeSerie(M, h, v) {
  v = v_(v);
  if (v instanceof Rango) return { rango: rangoAPosicion(v) };
  if (v instanceof ArregloVBA) return { arreglo: v.datos.map(function (x) { return v_(x); }) };
  var t = aTexto(v).trim();
  if (/^=?\{/.test(t)) return { arreglo: t.replace(/^=?\{|\}$/g, '').split(/[,;]/).map(function (x) { x = x.trim().replace(/^"|"$/g, ''); var n = Number(x); return x !== '' && isFinite(n) ? n : x; }) };
  if (/^=/.test(t)) return { rango: rangoAPosicion(M.rangoDeTexto(h, t.slice(1))) };
  return { arreglo: [v] };
}
function objColor(M, leer, poner) {
  return new ObjExcel('ColorFormat', M, {
    obtener: function (n) { if (n === 'rgb') { var x = leer(); return x ? hexAColorVBA(x) : 16777215; } if (n === 'type') return 1; if (n === 'schemecolor' || n === 'objectthemecolor' || n === 'tintandshade' || n === 'brightness') return 0; return NO_ENCONTRADO; },
    asignar: function (n, a, v) { if (n === 'rgb') { poner(colorVBAaHex(aNumero(v))); return; } if (n === 'schemecolor' || n === 'objectthemecolor' || n === 'tintandshade' || n === 'brightness') return; return NO_ENCONTRADO; }
  });
}
// Format / Interior / Border de una serie o de un punto: todos cambian el mismo color
function objFormatoColor(M, leer, poner) {
  var relleno = new ObjExcel('FillFormat', M, {
    obtener: function (n) { if (n === 'forecolor' || n === 'backcolor') return objColor(M, leer, poner); if (n === 'visible') return -1; if (n === 'solid') return VACIO; if (n === 'transparency') return 0; return NO_ENCONTRADO; },
    asignar: function (n) { if (n === 'visible' || n === 'transparency') return; return NO_ENCONTRADO; }
  });
  var simple = function (tipo) {
    return new ObjExcel(tipo, M, {
      obtener: function (n) { if (n === 'color') return hexAColorVBA(leer() || '#000000'); if (n === 'colorindex') return -4105; if (n === 'forecolor') return objColor(M, leer, poner); if (n === 'visible') return -1; if (n === 'weight') return 2; return NO_ENCONTRADO; },
      asignar: function (n, a, v) { if (n === 'color') { poner(colorVBAaHex(aNumero(v))); return; } if (n === 'colorindex' || n === 'pattern' || n === 'visible' || n === 'weight' || n === 'linestyle' || n === 'dashstyle') return; return NO_ENCONTRADO; }
    });
  };
  return {
    format: new ObjExcel('ChartFormat', M, { obtener: function (n) { if (n === 'fill') return relleno; if (n === 'line') return simple('LineFormat'); return NO_ENCONTRADO; }, asignar: function () { return NO_ENCONTRADO; } }),
    interior: simple('Interior'), border: simple('Border')
  };
}
// XlChartType ↔ tipo de gráfico de la matriz
var TIPOS_GRAFICO_VBA = { 51: 'bar', 52: 'bar_stacked', 53: 'bar_stacked100', 57: 'bar_h', 58: 'bar_h_stacked', 4: 'line', 65: 'line', 1: 'area', 76: 'area_stacked', 5: 'pie', '-4102': 'pie', '-4120': 'donut', '-4169': 'scatter', 74: 'scatter_lines', 75: 'scatter_lines', '-4151': 'radar', 15: 'bubble', 54: 'bar3d', 119: 'waterfall', 123: 'funnel' };
var VBA_DE_TIPO_GRAFICO = { bar: 51, bar_grouped: 51, bar3d: 54, bar_stacked: 52, bar_stacked100: 53, bar_h: 57, bar_h_stacked: 58, line: 4, line_double: 4, area: 1, area_stacked: 76, pie: 5, donut: -4120, scatter: -4169, scatter_lines: 74, radar: -4151, bubble: 15, waterfall: 119, funnel: 123 };

function hostFormas(M) {
  if (!M.host.objetos) throw err(32809, 'Las formas y controles desde VBA no están disponibles en este entorno.');
  return M.host;
}
ModeloExcel.prototype.coleccionFormas = function (hoja, clave) {
  var M = this, def = COLECCIONES_FORMAS[clave], H = hostFormas(M), h = hoja.nombre;
  var lista = function () { return H.objetos(h).filter(function (d) { return !def.filtro || def.filtro(d); }); };
  var buscar = function (x) {
    var l = lista();
    if (x instanceof ArregloVBA) return M.rangoFormas(hoja, x.datos.map(function (y) { return buscarUno(l, v_(y)); }));
    return M.forma(hoja, buscarUno(l, x).ref, def.tipo);
  };
  var buscarUno = function (l, x) {
    if (typeof x === 'string') {
      var t = x.toLowerCase(), d = l.filter(function (o) { return String(o.nombre).toLowerCase() === t; })[0];
      if (!d) throw err(1004, 'No se encontró el elemento con el nombre "' + x + '" en ' + def.tipo + '.');
      return d;
    }
    var i = Math.round(aNumero(x));
    if (i < 1 || i > l.length) throw err(1004, 'El índice ' + i + ' está fuera del intervalo de ' + def.tipo + ' (hay ' + l.length + ').');
    return l[i - 1];
  };
  var punto = function (a, nm, i0) { return { left: N(a, nm, i0, 'left'), top: N(a, nm, i0 + 1, 'top'), width: N(a, nm, i0 + 2, 'width'), height: N(a, nm, i0 + 3, 'height') }; };
  var agregar = function (spec) { var ref = H.agregarObjeto(h, spec); return M.forma(hoja, ref, def.tipo === 'ChartObjects' ? 'ChartObjects' : 'Shapes'); };
  return new ObjExcel(def.tipo, M, {
    obtener: function (n, a, nm) {
      switch (n) {
        case 'count': return lista().length;
        case '': case 'item': return buscar(v_(argReq(a, nm, 0, 'index')));
        case 'range': { var ix = v_(argReq(a, nm, 0, 'index')); return ix instanceof ArregloVBA ? buscar(ix) : M.rangoFormas(hoja, [buscarUno(lista(), ix)]); }
        case 'parent': return hoja;
        case 'application': return M.app;
        case 'selectall': case 'select': case 'bringtofront': case 'sendtoback': return VACIO;
        case 'delete': lista().forEach(function (d) { H.borrarObjeto(h, d.ref); }); return VACIO;
        case 'addshape': {
          var tipoF = N(a, nm, 0, 'type'), p = punto(a, nm, 1);
          var forma = tipoF === 9 ? 'ellipse' : tipoF === 33 || tipoF === 34 || tipoF === 35 || tipoF === 36 ? 'arrow' : 'rect';
          return agregar({ clase: 'forma', forma: forma, redondeo: tipoF === 5 ? 12 : tipoF === 1 ? 0 : undefined, flip: tipoF === 34 ? 2 : 0, left: p.left, top: p.top, width: p.width, height: p.height });
        }
        case 'addtextbox': case 'addlabel': { var p2 = punto(a, nm, 1); return agregar({ clase: 'forma', forma: 'text', left: p2.left, top: p2.top, width: p2.width, height: p2.height }); }
        case 'addline': case 'addconnector': {
          var i0 = n === 'addconnector' ? 1 : 0;
          var x1 = N(a, nm, i0, 'beginx'), y1 = N(a, nm, i0 + 1, 'beginy'), x2 = N(a, nm, i0 + 2, 'endx'), y2 = N(a, nm, i0 + 3, 'endy');
          var flip = (x2 >= x1) === (y2 >= y1) ? (x2 >= x1 ? 0 : 2) : (y2 < y1 ? 1 : 3);
          return agregar({ clase: 'forma', forma: 'line', flip: flip, left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) });
        }
        case 'addformcontrol': {
          var t = N(a, nm, 0, 'type'), ctl = CTL_DE_TIPO[t];
          if (!ctl) throw err(1004, 'Tipo de control de formulario desconocido: ' + t + '.');
          var p3 = punto(a, nm, 1);
          return agregar({ clase: 'control', ctl: ctl, left: p3.left, top: p3.top, width: p3.width, height: p3.height });
        }
        case 'add': {
          if (def.ctl) { var p4 = punto(a, nm, 0); return agregar({ clase: 'control', ctl: def.ctl, left: p4.left, top: p4.top, width: p4.width, height: p4.height }); }
          if (def.tipo === 'ChartObjects') { var p5 = punto(a, nm, 0); return agregar({ clase: 'grafico', left: p5.left, top: p5.top, width: p5.width, height: p5.height }); }
          break;
        }
        case 'addchart': case 'addchart2': {
          var off = n === 'addchart2' ? 1 : 0, tipoG = arg(a, nm, off, 'xlcharttype');
          var sel = M.host.seleccion();
          var spec = { clase: 'grafico', left: aNumero(v_(arg(a, nm, off + 1, 'left', 100))), top: aNumero(v_(arg(a, nm, off + 2, 'top', 50))), width: aNumero(v_(arg(a, nm, off + 3, 'width', 360))), height: aNumero(v_(arg(a, nm, off + 4, 'height', 216))) };
          if (tipoG !== undefined && tipoG !== FALTANTE) spec.tipo = TIPOS_GRAFICO_VBA[aNumero(v_(tipoG))] || 'bar';
          if (sel && sel.hoja === h && (sel.r1 !== sel.r2 || sel.c1 !== sel.c2)) spec.fuente = { r1: sel.r1, c1: sel.c1, r2: sel.r2, c2: sel.c2, hoja: h };
          return agregar(spec);
        }
        case 'addpicture': case 'addpicture2': {
          var arch = aTexto(v_(argReq(a, nm, 0, 'filename')));
          var esp = { left: aNumero(v_(arg(a, nm, 3, 'left', 0))), top: aNumero(v_(arg(a, nm, 4, 'top', 0))), width: aNumero(v_(arg(a, nm, 5, 'width', -1))), height: aNumero(v_(arg(a, nm, 6, 'height', -1))) };
          return new Espera(H.agregarImagen(h, arch, esp).then(function (ref) { return M.forma(hoja, ref, 'Shapes'); }), undefined);
        }
        case 'insert': {
          if (def.tipo !== 'Pictures') break;
          var arch2 = aTexto(v_(argReq(a, nm, 0, 'filename'))), sel = M.host.seleccion(), pos = H.rectCelda(h, sel && sel.hoja === h ? sel.r : 0, sel && sel.hoja === h ? sel.c : 0);
          return new Espera(H.agregarImagen(h, arch2, { left: pos.left, top: pos.top, width: -1, height: -1 }).then(function (ref) { return M.forma(hoja, ref, 'Pictures'); }), undefined);
        }
        case 'addole': case 'addoleobject': case 'addsmartart': case 'addcurve': case 'addpolyline': case 'buildfreeform': case 'addtextEffect': case 'addtexteffect':
          throw err(32809, def.tipo + '.' + n + ' todavía no está disponible en la matriz (sí: AddShape, AddTextbox, AddLine, AddPicture, AddFormControl, AddChart2).');
      }
      // Propiedades leídas sobre la colección (CheckBoxes.Value…): las del primero
      if (def.ctl) { var l2 = lista(); if (l2.length) return M.forma(hoja, l2[0].ref, def.tipo).obtener(n, a, nm); }
      return NO_ENCONTRADO;
    },
    asignar: function (n, a, v) {
      // CheckBoxes.Value = xlOff, Shapes… : se aplica a todos (como Excel con las colecciones heredadas)
      var l = lista(), r = null;
      if (!l.length) return;
      l.forEach(function (d) { r = M.forma(hoja, d.ref, def.tipo).asignar(n, a, v); });
      return r;
    },
    elementos: function () { return lista().map(function (d) { return M.forma(hoja, d.ref, def.tipo); }); }
  });
};
// ShapeRange: varias formas a la vez (Shapes.Range(Array(…)))
ModeloExcel.prototype.rangoFormas = function (hoja, descs) {
  var M = this, objs = descs.map(function (d) { return M.forma(hoja, d.ref, 'Shapes'); });
  return new ObjExcel('ShapeRange', M, {
    obtener: function (n, a, nm) {
      if (n === 'count') return objs.length;
      if (n === '' || n === 'item') { var x = v_(argReq(a, nm, 0, 'index')); if (typeof x === 'string') { var o = objs.filter(function (s) { return String(s.obtener('name', [], {})).toLowerCase() === x.toLowerCase(); })[0]; if (!o) throw err(1004); return o; } return objs[Math.round(aNumero(x)) - 1] || (function () { throw err(1004); })(); }
      if (n === 'group' || n === 'regroup') { var H = hostFormas(M); return M.forma(hoja, H.agruparObjetos(hoja.nombre, objs.map(function (s) { return s.referencia(); })), 'Shapes'); }
      if (n === 'ungroup') { var H2 = hostFormas(M), refs = []; objs.forEach(function (s) { var r = s.referencia(); if (/^grp:/.test(r)) refs = refs.concat(H2.desagrupar(hoja.nombre, r)); else refs.push(r); }); return M.rangoFormas(hoja, refs.map(function (r) { return { ref: r }; })); }
      if (n === 'select' || n === 'align' || n === 'distribute') return VACIO;
      var r = VACIO; objs.forEach(function (s) { r = s.obtener(n, a, nm); }); return objs.length === 1 ? r : VACIO;
    },
    asignar: function (n, a, v) { objs.forEach(function (s) { s.asignar(n, a, v); }); },
    elementos: function () { return objs.slice(); }
  });
};
// ── Un objeto (Shape, control de formulario o ChartObject) ──
ModeloExcel.prototype.forma = function (hoja, ref, coleccion) {
  var M = this, H = hostFormas(M), h = hoja.nombre, est = { ref: ref };
  var d = function () { var x = H.objeto(h, est.ref); if (!x) throw err(-2147024809, 'El objeto ya no existe (se eliminó).'); return x; };
  var poner = function (prop, v) { var nuevo = H.cambiarObjeto(h, est.ref, prop, v); if (nuevo) est.ref = nuevo; };
  var esControl = function (x) { return !!x.ctl; };
  var tipoNombre = coleccion === 'ChartObjects' ? 'ChartObject' : ({ CheckBoxes: 'CheckBox', Buttons: 'Button', DropDowns: 'DropDown', OptionButtons: 'OptionButton', Spinners: 'Spinner', ScrollBars: 'ScrollBar', ListBoxes: 'ListBox', OLEObjects: 'OLEObject', Pictures: 'Picture', TextBoxes: 'TextBox', Labels: 'Label', GroupBoxes: 'GroupBox', EditBoxes: 'EditBox', GroupObjects: 'GroupObject' })[coleccion] || 'Shape';
  var self;
  var celdaDe = function (x, cual) { var c = H.celdaEnPunto(h, cual === 'br' ? x.left + x.width : x.left, cual === 'br' ? x.top + x.height : x.top); return M.rango(h, c.r, c.c); };
  var color = function (prop, visibleProp) {
    return new ObjExcel('ColorFormat', M, {
      obtener: function (n) {
        var x = d();
        if (n === 'rgb') { var hx = x[prop]; return hx ? hexAColorVBA(hx) : 16777215; }
        if (n === 'schemecolor' || n === 'objectthemecolor' || n === 'tintandshade' || n === 'brightness') return 0;
        if (n === 'type') return 1;
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        if (n === 'rgb') { poner(prop, colorVBAaHex(aNumero(v))); if (visibleProp) poner(visibleProp, true); return; }
        if (n === 'schemecolor' || n === 'objectthemecolor' || n === 'tintandshade' || n === 'brightness') return;
        return NO_ENCONTRADO;
      }
    });
  };
  var fuente = function () {
    return new ObjExcel('Font', M, {
      obtener: function (n) {
        var x = d();
        switch (n) {
          case 'bold': return !!x.negrita;
          case 'size': return x.tam;
          case 'color': return x.colorTexto ? hexAColorVBA(x.colorTexto) : 0;
          case 'name': return 'Calibri';
          case 'italic': case 'underline': return false;
          case 'fill': return new ObjExcel('FillFormat', M, { obtener: function (k) { if (k === 'forecolor') return color('colorTexto'); if (k === 'visible') return -1; return NO_ENCONTRADO; }, asignar: function () {} });
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        switch (n) {
          case 'bold': poner('negrita', aBooleano(v)); return;
          case 'size': poner('tam', aNumero(v)); return;
          case 'color': poner('colorTexto', colorVBAaHex(aNumero(v))); return;
          case 'name': case 'italic': case 'underline': case 'fontstyle': return;
        }
        return NO_ENCONTRADO;
      }
    });
  };
  var textoObj = function (tipo) {
    // TextFrame.Characters / TextFrame2.TextRange
    return new ObjExcel(tipo, M, {
      obtener: function (n, a, nm) {
        switch (n) {
          case 'text': case 'caption': return d().texto;
          case 'font': return fuente();
          case 'count': case 'length': return String(d().texto).length;
          case 'characters': return textoObj(tipo);
          case 'paragraphformat': return new ObjExcel('ParagraphFormat', M, { obtener: function (k) { if (k === 'alignment') { var al = d().alinear; return al === 'left' ? 1 : al === 'right' ? 3 : 2; } return NO_ENCONTRADO; }, asignar: function (k, b, v) { if (k === 'alignment') { var x = aNumero(v); poner('alinear', x === 1 ? 'left' : x === 3 ? 'right' : 'center'); return; } return NO_ENCONTRADO; } });
          case 'insertafter': poner('texto', d().texto + aTexto(v_(argReq(a, nm, 0, 'newtext')))); return textoObj(tipo);
          case 'insertbefore': poner('texto', aTexto(v_(argReq(a, nm, 0, 'newtext'))) + d().texto); return textoObj(tipo);
          case 'delete': poner('texto', ''); return VACIO;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) { if (n === 'text' || n === 'caption') { poner('texto', aTexto(v)); return; } return NO_ENCONTRADO; },
      porDefecto: function () { return d().texto; }
    });
  };
  var marco = function (tipo) {
    return new ObjExcel(tipo, M, {
      obtener: function (n, a, nm) {
        switch (n) {
          case 'characters': return textoObj('Characters');
          case 'textrange': return textoObj('TextRange2');
          case 'hastext': return d().texto !== '';
          case 'horizontalalignment': { var al = d().alinear; return al === 'left' ? -4131 : al === 'right' ? -4152 : -4108; }
          case 'verticalalignment': case 'verticalanchor': { var av = d().alinearV; return av === 'flex-start' ? (tipo === 'TextFrame' ? -4160 : 1) : av === 'flex-end' ? (tipo === 'TextFrame' ? -4107 : 4) : (tipo === 'TextFrame' ? -4108 : 3); }
          case 'autosize': case 'wordwrap': case 'orientation': case 'marginleft': case 'marginright': case 'margintop': case 'marginbottom': return 0;
          case 'deletetext': poner('texto', ''); return VACIO;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        switch (n) {
          case 'horizontalalignment': { var x = aNumero(v); poner('alinear', x === -4131 || x === 1 && tipo === 'TextFrame2' ? 'left' : x === -4152 || x === 3 && tipo === 'TextFrame2' ? 'right' : 'center'); return; }
          case 'verticalalignment': case 'verticalanchor': { var y = aNumero(v); poner('alinearV', y === -4160 || y === 1 ? 'flex-start' : y === -4107 || y === 4 ? 'flex-end' : 'center'); return; }
          case 'autosize': case 'wordwrap': case 'orientation': case 'marginleft': case 'marginright': case 'margintop': case 'marginbottom': return;
        }
        return NO_ENCONTRADO;
      }
    });
  };
  var relleno = function () {
    return new ObjExcel('FillFormat', M, {
      obtener: function (n) {
        switch (n) {
          case 'forecolor': return color('relleno', 'rellenoVisible');
          case 'backcolor': return color('relleno');
          case 'visible': return d().relleno ? -1 : 0;
          case 'transparency': return 0;
          case 'solid': poner('rellenoVisible', true); return VACIO;
          case 'type': return 1;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        if (n === 'visible') { poner('rellenoVisible', aNumero(v) !== 0); return; }
        if (n === 'transparency' || n === 'type') return;
        return NO_ENCONTRADO;
      }
    });
  };
  var linea = function () {
    return new ObjExcel('LineFormat', M, {
      obtener: function (n) {
        switch (n) {
          case 'forecolor': return color('linea', 'lineaVisible');
          case 'visible': return d().sinBorde ? 0 : -1;
          case 'weight': return d().grosor;
          case 'dashstyle': case 'style': return 1;
          case 'transparency': return 0;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        if (n === 'visible') { poner('lineaVisible', aNumero(v) !== 0); return; }
        if (n === 'weight') { poner('grosor', aNumero(v)); return; }
        if (n === 'dashstyle' || n === 'style' || n === 'transparency' || n === 'beginarrowheadstyle' || n === 'endarrowheadstyle') return;
        return NO_ENCONTRADO;
      }
    });
  };
  var controlFormat = function () {
    return new ObjExcel('ControlFormat', M, {
      obtener: function (n, a, nm) { return miembroControl(n, a, nm, true); },
      asignar: function (n, a, v) { return asignarControl(n, a, v, true); }
    });
  };
  var listaItems = function () { var it = d().items || [], arr = new ArregloVBA([[1, Math.max(1, it.length)]]); it.forEach(function (x, i) { arr.datos[i] = x; }); return arr; };
  var miembroControl = function (n, a, nm, desdeCF) {
    var x = d();
    if (!esControl(x) && desdeCF) throw err(1004, '"' + x.nombre + '" no es un control de formulario.');
    switch (n) {
      case 'value': return x.valor;
      case 'listindex': return x.listIndex;
      case 'linkedcell': return x.celda ? '$' + x.celda.replace(/^([A-Z]+)(\d+)$/, '$1$$$2') : '';
      case 'listfillrange': return x.rangoLista || '';
      case 'listcount': return (x.items || []).length;
      case 'list': {
        var i = arg(a, nm, 0, 'index');
        if (i !== undefined && i !== FALTANTE) { var k = Math.round(aNumero(v_(i))); return (x.items || [])[k - 1] !== undefined ? x.items[k - 1] : (function () { throw err(1004); })(); }
        return listaItems();
      }
      case 'additem': {
        var t = aTexto(v_(argReq(a, nm, 0, 'text'))), pos = arg(a, nm, 1, 'index'), it = (x.items || []).slice();
        if (pos !== undefined && pos !== FALTANTE) it.splice(Math.max(0, Math.round(aNumero(v_(pos))) - 1), 0, t); else it.push(t);
        poner('items', it); return VACIO;
      }
      case 'removeitem': { var it2 = (x.items || []).slice(), ix = Math.round(N(a, nm, 0, 'index')), cnt = Math.round(aNumero(v_(arg(a, nm, 1, 'count', 1)))); it2.splice(ix - 1, cnt); poner('items', it2); return VACIO; }
      case 'removeallitems': poner('items', []); return VACIO;
      case 'min': return x.min !== undefined ? x.min : 0;
      case 'max': return x.max !== undefined ? x.max : 100;
      case 'smallchange': return x.paso !== undefined ? x.paso : 1;
      case 'largechange': return x.pasoGrande !== undefined ? x.pasoGrande : 10;
      case 'dropdownlines': return 8;
      case 'multiselect': return -4142;
      case 'enabled': return true;
      case 'printobject': return true;
      case 'locked': return true;
      case 'linkedobject': return x.celda || '';
    }
    return NO_ENCONTRADO;
  };
  var asignarControl = function (n, a, v, desdeCF) {
    var x = d();
    if (!esControl(x) && desdeCF) throw err(1004, '"' + x.nombre + '" no es un control de formulario.');
    switch (n) {
      case 'value': poner('valor', v_(v)); return;
      case 'listindex': poner('listIndex', aNumero(v)); return;
      case 'linkedcell': {
        var t = aTexto(v).replace(/^=/, '').replace(/\$/g, '');
        if (!t) return; // sin vínculo: la matriz siempre guarda el valor en una celda
        var mm = /^(?:'?(.+?)'?!)?([A-Z]+\d+)$/i.exec(t);
        if (!mm) throw err(1004, 'LinkedCell debe ser una celda (por ejemplo "$B$2").');
        if (mm[1] && M.nombreHojaReal(mm[1]) !== h) throw err(1004, 'En la matriz el control solo puede vincularse a una celda de su misma hoja.');
        poner('celda', mm[2].toUpperCase()); return;
      }
      case 'listfillrange': {
        var r = aTexto(v).replace(/^=/, '').replace(/\$/g, '');
        poner('rangoLista', r); return;
      }
      case 'list': {
        var arr = v_(v), it = [];
        if (arr instanceof ArregloVBA) it = arr.datos.map(function (y) { return aTexto(y); });
        else if (arr instanceof Rango) { var vals = arr.obtener('value', [], {}); it = vals instanceof ArregloVBA ? vals.datos.map(aTexto) : [aTexto(vals)]; }
        else it = [aTexto(arr)];
        poner('items', it); return;
      }
      case 'min': poner('min', aNumero(v)); return;
      case 'max': poner('max', aNumero(v)); return;
      case 'smallchange': poner('paso', aNumero(v)); return;
      case 'largechange': poner('pasoGrande', aNumero(v)); return;
      case 'enabled': case 'printobject': case 'locked': case 'dropdownlines': case 'multiselect': case 'display3dshading': return;
    }
    return NO_ENCONTRADO;
  };
  // ── SeriesCollection / Series / Points ──
  var leerSeries = function () { return H.series(h, est.ref); };
  var objSerie = function (i) {
    var s = function () { var l = leerSeries(); if (!l[i]) throw err(1004, 'La serie ' + (i + 1) + ' ya no existe.'); return l[i]; };
    var cambiar = function (prop, v) { H.cambiarSerie(h, est.ref, i, prop, v); };
    var colorSerie = objFormatoColor(M, function () { return s().color; }, function (c) { cambiar('color', c); });
    var arreglo1 = function (lista) { var arr = new ArregloVBA([[1, Math.max(1, lista.length)]]); lista.forEach(function (x, k) { arr.datos[k] = x; }); return arr; };
    var objPunto = function (k) {
      var col = objFormatoColor(M, function () { return H.colorPunto(h, est.ref, i, k, null); }, function (c) { H.colorPunto(h, est.ref, i, k, c); });
      return new ObjExcel('Point', M, {
        obtener: function (n) {
          if (n === 'format') return col.format; if (n === 'interior') return col.interior; if (n === 'border') return col.border;
          if (n === 'hasdatalabel') return s().etiquetas2; if (n === 'select' || n === 'applydatalabels') return VACIO;
          if (n === 'value') return s().valores[k]; if (n === 'name') return s().etiquetas[k];
          return NO_ENCONTRADO;
        },
        asignar: function (n) { if (n === 'hasdatalabel' || n === 'explosion' || n === 'markerstyle' || n === 'markersize') return; return NO_ENCONTRADO; }
      });
    };
    return new ObjExcel('Series', M, {
      obtener: function (n, a, nm) {
        var x = s();
        switch (n) {
          case 'name': return x.nombre;
          case 'values': case 'xvalues': {
            var lv = n === 'values' ? x.valores : x.etiquetas;
            if (a.length) { var q = Math.round(N(a, nm, 0, 'index')); if (q < 1 || q > lv.length) throw err(9, 'El subíndice está fuera del intervalo'); return lv[q - 1]; }
            return arreglo1(lv);
          }
          case 'formula': case 'formulalocal': return '=SERIES(' + (/^".*"$/.test(x.nombre) ? x.nombre : '"' + x.nombre + '"') + ',' + (x.rangoX || '') + ',' + (x.rango || '{' + x.valores.join(',') + '}') + ',' + (i + 1) + ')';
          case 'plotorder': return i + 1;
          case 'charttype': return x.tipo ? VBA_DE_TIPO_SERIE[x.tipo] : (VBA_DE_TIPO_GRAFICO[d().tipoGrafico] || 51);
          case 'axisgroup': return x.eje === 2 ? 2 : 1;
          case 'format': return colorSerie.format;
          case 'interior': return colorSerie.interior;
          case 'border': return colorSerie.border;
          case 'markerbackgroundcolor': case 'markerforegroundcolor': return hexAColorVBA(x.color);
          case 'hasdatalabels': return x.etiquetas2;
          case 'applydatalabels': cambiar('etiquetas', true); return VACIO;
          case 'datalabels': return new ObjExcel('DataLabels', M, { obtener: function (k) { if (k === 'delete') { cambiar('etiquetas', false); return VACIO; } if (k === 'showvalue') return x.etiquetas2; return VACIO; }, asignar: function (k, b, v) { if (k === 'showvalue') cambiar('etiquetas', aBooleano(v)); } });
          case 'points': {
            var nP = x.valores.length;
            if (a.length) { var k = Math.round(N(a, nm, 0, 'index')); if (k < 1 || k > nP) throw err(1004, 'No existe el punto ' + k + ' (la serie tiene ' + nP + ').'); return objPunto(k - 1); }
            return new ObjExcel('Points', M, { obtener: function (q, b, nb) { if (q === 'count') return nP; if (q === '' || q === 'item') return objPunto(Math.round(N(b, nb, 0, 'index')) - 1); return NO_ENCONTRADO; }, asignar: function () { return NO_ENCONTRADO; },
              elementos: function () { var out = []; for (var z = 0; z < nP; z++) out.push(objPunto(z)); return out; } });
          }
          case 'delete': H.borrarSerie(h, est.ref, i); return VACIO;
          case 'select': case 'clearformats': return VACIO;
          case 'parent': return objGrafico();
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        switch (n) {
          case 'name': { var vv = v_(v); cambiar('nombre', vv instanceof Rango ? { rango: rangoAPosicion(vv) } : aTexto(vv)); return; }
          case 'values': cambiar('valores', valorDeSerie(M, h, v)); return;
          case 'xvalues': cambiar('valoresX', valorDeSerie(M, h, v)); return;
          case 'charttype': cambiar('tipo', TIPO_SERIE_DE_VBA(aNumero(v))); return;
          case 'axisgroup': cambiar('eje', aNumero(v)); return;
          case 'hasdatalabels': cambiar('etiquetas', aBooleano(v)); return;
          case 'markerbackgroundcolor': case 'markerforegroundcolor': cambiar('color', colorVBAaHex(aNumero(v))); return;
          case 'plotorder': case 'markerstyle': case 'markersize': case 'smooth': case 'explosion': case 'barshape': case 'haslegendkey': return;
        }
        return NO_ENCONTRADO;
      }
    });
  };
  var coleccionSeries = function () {
    return new ObjExcel('SeriesCollection', M, {
      obtener: function (n, a, nm) {
        switch (n) {
          case 'count': return leerSeries().length;
          case '': case 'item': {
            var ix = v_(argReq(a, nm, 0, 'index')), l = leerSeries();
            if (typeof ix === 'string') { var k = -1; l.forEach(function (x, z) { if (k < 0 && String(x.nombre).toLowerCase() === ix.toLowerCase()) k = z; }); if (k < 0) throw err(1004, 'No hay ninguna serie llamada "' + ix + '".'); return objSerie(k); }
            var i = Math.round(aNumero(ix)); if (i < 1 || i > l.length) throw err(1004, 'No existe la serie ' + i + ' (el gráfico tiene ' + l.length + ').'); return objSerie(i - 1);
          }
          case 'newseries': return objSerie(H.agregarSerie(h, est.ref, {}) - 1);
          case 'add': {
            var src = argReq(a, nm, 0, 'source'), rc = arg(a, nm, 1, 'rowcol');
            var r = src instanceof Rango ? src : M.rangoDeTexto(h, aTexto(v_(src)).replace(/^=/, ''));
            var spec = { rango: rangoAPosicion(r) }; if (rc !== undefined && rc !== FALTANTE) spec.porFilas = aNumero(v_(rc)) === 1;
            H.agregarSerie(h, est.ref, spec); return objSerie(leerSeries().length - 1);
          }
          case 'extend': case 'paste': return VACIO;
          case 'parent': return objGrafico();
        }
        return NO_ENCONTRADO;
      },
      asignar: function () { return NO_ENCONTRADO; },
      elementos: function () { return leerSeries().map(function (x, i) { return objSerie(i); }); }
    });
  };
  var objGrafico = function () {
    var titulo = new ObjExcel('ChartTitle', M, {
      obtener: function (n) {
        if (n === 'text' || n === 'caption') return d().titulo || '';
        if (n === 'characters') return new ObjExcel('Characters', M, { obtener: function (k) { return k === 'text' || k === 'caption' ? d().titulo || '' : NO_ENCONTRADO; }, asignar: function (k, b, v) { if (k === 'text' || k === 'caption') { poner('titulo', aTexto(v)); return; } return NO_ENCONTRADO; } });
        if (n === 'font' || n === 'format') return new ObjExcel('Font', M, { obtener: function () { return VACIO; }, asignar: function () {} });
        if (n === 'delete') { poner('titulo', ''); return VACIO; }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) { if (n === 'text' || n === 'caption') { poner('titulo', aTexto(v)); return; } if (n === 'left' || n === 'top' || n === 'includeinlayout' || n === 'position') return; return NO_ENCONTRADO; },
      porDefecto: function () { return d().titulo || ''; }
    });
    var desconocido = function (k) { return new ObjExcel(k, M, { obtener: function () { return VACIO; }, asignar: function () {} }); };
    return new ObjExcel('Chart', M, {
      obtener: function (n, a, nm) {
        var x = d();
        switch (n) {
          case 'charttitle': return titulo;
          case 'hastitle': return !!x.titulo;
          case 'charttype': return VBA_DE_TIPO_GRAFICO[x.tipoGrafico] !== undefined ? VBA_DE_TIPO_GRAFICO[x.tipoGrafico] : 51;
          case 'name': return h + ' ' + x.nombre;
          case 'parent': return self;
          case 'application': return M.app;
          case 'setsourcedata': {
            var src = argReq(a, nm, 0, 'source');
            if (!(src instanceof Rango)) throw err(13, 'SetSourceData necesita un rango.');
            var b = src.limites(), pb = arg(a, nm, 1, 'plotby'), fz = { hoja: src.hoja, r1: b.r1, c1: b.c1, r2: b.r2, c2: b.c2 };
            if (pb !== undefined && pb !== FALTANTE) fz.porFilas = aNumero(v_(pb)) === 1;
            poner('fuente', fz); return VACIO;
          }
          case 'seriescollection': { var col = coleccionSeries(); return a.length ? col.obtener('', a, nm) : col; }
          case 'fulleriescollection': case 'fullseriescollection': return coleccionSeries();
          case 'plotby': return x.porFilas ? 1 : 2;
          case 'hasdatalabels': return !!x.etiquetas;
          case 'refresh': case 'select': case 'activate': case 'applylayout': case 'cleartomatchstyle': return VACIO;
          case 'haslegend': return x.leyenda !== false;
          case 'legend': case 'axes': case 'plotarea': case 'chartarea': case 'chartstyle': return desconocido(n);
          case 'export': return H.exportarGrafico(h, est.ref, aTexto(v_(argReq(a, nm, 0, 'filename'))));
          case 'copypicture': case 'copy': return VACIO;
          case 'location': return VACIO;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        switch (n) {
          case 'hastitle': if (!aBooleano(v)) poner('titulo', ''); else if (!d().titulo) poner('titulo', 'Título del gráfico'); return;
          case 'charttype': { var t = TIPOS_GRAFICO_VBA[aNumero(v)]; if (!t) throw err(1004, 'Ese tipo de gráfico (' + aNumero(v) + ') no está disponible en la matriz.'); poner('tipoGrafico', t); return; }
          case 'haslegend': poner('leyenda', aBooleano(v)); return;
          case 'plotby': poner('porFilas', aNumero(v) === 1); return;
          case 'hasdatalabels': poner('etiquetas', aBooleano(v)); return;
          case 'chartstyle': case 'hasaxis': case 'hasdatatable': case 'displayblanksas': return;
        }
        return NO_ENCONTRADO;
      }
    });
  };
  self = new ObjExcel(tipoNombre, M, {
    obtener: function (n, a, nm) {
      var x = d();
      switch (n) {
        case 'name': return x.nombre;
        case 'left': return x.left;
        case 'top': return x.top;
        case 'width': return x.width;
        case 'height': return x.height;
        case 'visible': return tipoNombre === 'Shape' ? (x.visible ? -1 : 0) : x.visible;
        case 'type': return x.tipoMso;
        case 'autoshapetype': return x.autoShape;
        case 'formcontroltype':
          if (!esControl(x)) throw err(1004, '"' + x.nombre + '" no es un control de formulario.');
          return TIPO_DE_CTL[x.ctl];
        case 'controlformat': return controlFormat();
        case 'drawingobject': return M.forma(hoja, est.ref, x.ctl === 'checkbox' ? 'CheckBoxes' : x.ctl === 'combo' ? 'DropDowns' : x.ctl === 'boton' ? 'Buttons' : x.ctl === 'radio' ? 'OptionButtons' : x.ctl === 'numero' ? 'Spinners' : x.ctl === 'deslizante' ? 'ScrollBars' : x.ctl === 'lista' ? 'ListBoxes' : x.ctl === 'etiqueta' ? 'Labels' : x.ctl === 'grupo' ? 'GroupBoxes' : x.ctl === 'edit' ? 'EditBoxes' : x.clase === 'grafico' ? 'ChartObjects' : 'Shapes');
        case 'textframe': return marco('TextFrame');
        case 'textframe2': return marco('TextFrame2');
        case 'characters': return textoObj('Characters');
        case 'text': case 'caption': return x.texto;
        case 'font': return fuente();
        case 'fill': return relleno();
        case 'line': return linea();
        case 'interior': return new ObjExcel('Interior', M, { obtener: function (k) { if (k === 'color') return x.relleno ? hexAColorVBA(x.relleno) : 16777215; return NO_ENCONTRADO; }, asignar: function (k, b, v) { if (k === 'color') { poner('relleno', colorVBAaHex(aNumero(v))); poner('rellenoVisible', true); return; } if (k === 'pattern' || k === 'colorindex') return; return NO_ENCONTRADO; } });
        case 'onaction': return x.macro || '';
        case 'alternativetext': return x.alt || '';
        case 'title': return '';
        case 'id': return x.id;
        case 'zorderposition': case 'index': return x.orden;
        case 'topleftcell': return celdaDe(x, 'tl');
        case 'bottomrightcell': return celdaDe(x, 'br');
        case 'rotation': return 0;
        case 'lockaspectratio': return 0;
        case 'placement': return 2;
        case 'locked': return true;
        case 'enabled': return true;
        case 'printobject': return true;
        case 'hastextframe': return x.clase === 'forma' && x.forma !== 'imagen' && x.forma !== 'line' && x.forma !== 'arrow' ? -1 : 0;
        case 'haschart': return x.clase === 'grafico' ? -1 : 0;
        case 'chart': if (x.clase !== 'grafico') throw err(1004, '"' + x.nombre + '" no es un gráfico.'); return objGrafico();
        case 'parent': return hoja;
        case 'application': return M.app;
        case 'object': return self; // OLEObject.Object: el mismo control
        case 'progid': return x.progId || '';
        case 'oletype': return x.forma === 'objeto' ? 1 : 2;
        case 'delete': case 'cut': H.borrarObjeto(h, est.ref); return VACIO;
        case 'select': case 'activate': case 'bringtofront': case 'sendtoback': case 'copy': case 'copypicture': case 'verb': return VACIO;
        case 'zorder': { var z = aNumero(v_(arg(a, nm, 0, 'zordercmd', 0))); poner('orden', z === 0 || z === 2 ? 'frente' : z === 1 || z === 3 ? 'atras' : 'frente'); return VACIO; }
        case 'incrementleft': poner('left', x.left + N(a, nm, 0, 'increment')); return VACIO;
        case 'incrementtop': poner('top', x.top + N(a, nm, 0, 'increment')); return VACIO;
        case 'scalewidth': poner('width', x.width * N(a, nm, 0, 'factor')); return VACIO;
        case 'scaleheight': poner('height', x.height * N(a, nm, 0, 'factor')); return VACIO;
        case 'duplicate': { var nuevo = H.duplicarObjeto(h, est.ref); return M.forma(hoja, nuevo, coleccion); }
        case 'shaperange': return M.rangoFormas(hoja, [x]);
        case 'groupitems': {
          var refsG = H.miembrosGrupo(h, est.ref);
          var colG = M.rangoFormas(hoja, refsG.map(function (r) { return { ref: r }; }));
          return a.length ? colG.obtener('', a, nm) : colG;
        }
        case 'ungroup': return M.rangoFormas(hoja, H.desagrupar(h, est.ref).map(function (r) { return { ref: r }; }));
        case 'parentgroup': { var pg = H.grupoDe(h, est.ref); if (!pg) throw err(1004, 'La forma "' + x.nombre + '" no está en un grupo.'); return M.forma(hoja, pg, 'Shapes'); }
        case 'child': return x.enGrupo ? -1 : 0;
      }
      if (esControl(x) || tipoNombre !== 'Shape') { var r = miembroControl(n, a, nm, false); if (r !== NO_ENCONTRADO) return r; }
      return NO_ENCONTRADO;
    },
    asignar: function (n, a, v) {
      switch (n) {
        case 'name': {
          var nuevo = aTexto(v);
          if (!nuevo) throw err(1004, 'El nombre no puede quedar vacío.');
          var choca = H.objetos(h).some(function (o) { return o.ref !== est.ref && String(o.nombre).toLowerCase() === nuevo.toLowerCase(); });
          if (choca) throw err(70, 'Ya hay otro objeto llamado "' + nuevo + '" en la hoja.');
          poner('nombre', nuevo); return;
        }
        case 'left': poner('left', aNumero(v)); return;
        case 'top': poner('top', aNumero(v)); return;
        case 'width': poner('width', aNumero(v)); return;
        case 'height': poner('height', aNumero(v)); return;
        case 'visible': poner('visible', typeof v === 'number' ? v !== 0 : aBooleano(v)); return;
        case 'text': case 'caption': poner('texto', aTexto(v)); return;
        case 'onaction': poner('macro', aTexto(v).replace(/^'[^']*'!/, '').replace(/^[^!]*!/, '')); return;
        case 'alternativetext': poner('alt', aTexto(v)); return;
        case 'rotation': case 'lockaspectratio': case 'placement': case 'locked': case 'printobject': case 'title': case 'shadow': case 'autosize': case 'horizontalalignment': case 'verticalalignment': return;
        case 'enabled': return;
      }
      var x = d();
      if (esControl(x) || tipoNombre !== 'Shape') { var r = asignarControl(n, a, v, false); if (r !== NO_ENCONTRADO) return; }
      return NO_ENCONTRADO;
    },
    porDefecto: function () { var x = d(); return esControl(x) && tipoNombre !== 'Shape' ? x.valor : x.nombre; },
    clave: function () { return 'forma:' + h + ':' + est.ref; }
  });
  self.referencia = function () { return est.ref; };
  return self;
};
// Me.CommandButton1 / Hoja1.CheckBox1: los controles ActiveX se usan por su nombre
ModeloExcel.prototype.controlPorNombre = function (hoja, n) {
  var H = this.host;
  if (!H.objetos) return null;
  var d = H.objetos(hoja.nombre).filter(function (o) { return o.activeX && String(o.nombre).toLowerCase() === n; })[0];
  return d ? this.forma(hoja, d.ref, 'OLEObjects') : null;
};

// ── 12-formularios.js ──
// ════════════════════════════════════════════════════════════════
// 12) FORMULARIOS DE USUARIO (UserForm)
// Diseño: el almacenamiento del formulario dentro de vbaProject.bin
// ([MS-OFORMS]: flujos "f", "o", "x", \x03VBFrame y subalmacenes "iNN").
// Se lee a un modelo simple (en puntos) y se vuelve a escribir igual.
// ════════════════════════════════════════════════════════════════

// ── Tablas de propiedades: [bit, clave, tipo] ──
// Tipos: u8 u16 i16 u32 i32 bool str par pic font strarr
var OF_FORM = [[1, 'back', 'u32'], [2, 'fore', 'u32'], [3, 'nextId', 'u32'], [6, 'flags', 'u32'], [7, 'borderStyle', 'u8'], [8, 'mousePointer', 'u8'],
  [9, 'scrollBars', 'u8'], [10, 'size', 'par'], [11, 'logicalSize', 'par'], [12, 'scrollPos', 'par'], [13, 'groupCnt', 'u32'], [15, 'mouseIcon', 'pic'],
  [16, 'cycle', 'u8'], [17, 'effect', 'u8'], [18, 'borderColor', 'u32'], [19, 'caption', 'str'], [20, 'font', 'font'], [21, 'picture', 'pic'], [22, 'zoom', 'u32'],
  [23, 'picAlign', 'u8'], [24, 'picTiling', 'bool'], [25, 'picSizeMode', 'u8'], [26, 'shapeCookie', 'u32'], [27, 'drawBuffer', 'u32']];
var OF_SITIO = [[0, 'name', 'str'], [1, 'tag', 'str'], [2, 'id', 'i32'], [3, 'helpId', 'i32'], [4, 'bits', 'u32'], [5, 'streamSize', 'u32'], [6, 'tabIndex', 'i16'],
  [7, 'clsid', 'u16'], [8, 'pos', 'par'], [9, 'groupId', 'u16'], [11, 'tip', 'str'], [12, 'licKey', 'str'], [13, 'controlSource', 'str'], [14, 'rowSource', 'str']];
var OF_BOTON = [[0, 'fore', 'u32'], [1, 'back', 'u32'], [2, 'flags', 'u32'], [3, 'caption', 'str'], [4, 'picPos', 'u32'], [5, 'size', 'par'], [6, 'mousePointer', 'u8'],
  [7, 'picture', 'pic'], [8, 'accel', 'u16'], [9, 'noTakeFocus', 'bool'], [10, 'mouseIcon', 'pic']];
var OF_ETIQUETA = [[0, 'fore', 'u32'], [1, 'back', 'u32'], [2, 'flags', 'u32'], [3, 'caption', 'str'], [4, 'picPos', 'u32'], [5, 'size', 'par'], [6, 'mousePointer', 'u8'],
  [7, 'borderColor', 'u32'], [8, 'borderStyle', 'u16'], [9, 'effect', 'u16'], [10, 'picture', 'pic'], [11, 'accel', 'u16'], [12, 'mouseIcon', 'pic']];
var OF_GIRO = [[0, 'fore', 'u32'], [1, 'back', 'u32'], [2, 'flags', 'u32'], [3, 'size', 'par'], [5, 'min', 'i32'], [6, 'max', 'i32'], [7, 'pos', 'i32'], [8, 'prevEnabled', 'u32'],
  [9, 'nextEnabled', 'u32'], [10, 'small', 'i32'], [11, 'orientation', 'i32'], [12, 'delay', 'i32'], [13, 'mouseIcon', 'pic'], [14, 'mousePointer', 'u8']];
var OF_BARRA = [[0, 'fore', 'u32'], [1, 'back', 'u32'], [2, 'flags', 'u32'], [3, 'size', 'par'], [4, 'mousePointer', 'u8'], [5, 'min', 'i32'], [6, 'max', 'i32'], [7, 'pos', 'i32'],
  [9, 'prevEnabled', 'u32'], [10, 'nextEnabled', 'u32'], [11, 'small', 'i32'], [12, 'large', 'i32'], [13, 'orientation', 'i32'], [14, 'proportional', 'u16'], [15, 'delay', 'i32'], [16, 'mouseIcon', 'pic']];
var OF_IMAGEN = [[2, 'autoSize', 'bool'], [3, 'borderColor', 'u32'], [4, 'back', 'u32'], [5, 'borderStyle', 'u8'], [6, 'mousePointer', 'u8'], [7, 'picSizeMode', 'u8'], [8, 'effect', 'u8'],
  [9, 'size', 'par'], [10, 'picture', 'pic'], [11, 'picAlign', 'u8'], [12, 'picTiling', 'bool'], [13, 'flags', 'u32'], [14, 'mouseIcon', 'pic']];
var OF_MORPH = [[0, 'flags', 'u32'], [1, 'back', 'u32'], [2, 'fore', 'u32'], [3, 'maxLength', 'u32'], [4, 'borderStyle', 'u8'], [5, 'scrollBars', 'u8'], [6, 'display', 'u8'],
  [7, 'mousePointer', 'u8'], [8, 'size', 'par'], [9, 'passwordChar', 'u16'], [10, 'listWidth', 'u32'], [11, 'boundColumn', 'u16'], [12, 'textColumn', 'u16'], [13, 'columnCount', 'i16'],
  [14, 'listRows', 'u16'], [15, 'columnInfo', 'u16'], [16, 'matchEntry', 'u8'], [17, 'listStyle', 'u8'], [18, 'showDrop', 'u8'], [20, 'dropStyle', 'u8'], [21, 'multiSelect', 'u8'],
  [22, 'value', 'str'], [23, 'caption', 'str'], [24, 'picPos', 'u32'], [25, 'borderColor', 'u32'], [26, 'effect', 'u32'], [27, 'mouseIcon', 'pic'], [28, 'picture', 'pic'],
  [29, 'accel', 'u16'], [31, 'reservado', 'bool'], [32, 'groupName', 'str']];
var OF_PESTANAS = [[0, 'listIndex', 'i32'], [1, 'back', 'u32'], [2, 'fore', 'u32'], [4, 'size', 'par'], [5, 'items', 'strarr'], [6, 'mousePointer', 'u8'], [8, 'orientation', 'u32'],
  [9, 'style', 'u32'], [10, 'multiRow', 'bool'], [11, 'fixedWidth', 'u32'], [12, 'fixedHeight', 'u32'], [13, 'tooltips', 'bool'], [15, 'tips', 'strarr'], [17, 'names', 'strarr'],
  [18, 'flags', 'u32'], [19, 'newVersion', 'bool'], [20, 'tabsAllocated', 'u32'], [21, 'tags', 'strarr'], [22, 'tabData', 'u32'], [23, 'accels', 'strarr'], [24, 'mouseIcon', 'pic']];
var OF_TEXTO = [[0, 'name', 'str'], [1, 'effects', 'u32'], [2, 'height', 'u32'], [4, 'charset', 'u8'], [5, 'pitch', 'u8'], [6, 'align', 'u8'], [8, 'weight', 'u16']];
var OF_PAGINAS = [[1, 'pageCount', 'u32'], [2, 'id', 'u32']];

// ClsidCacheIndex → clase
var OF_CLASES = { 7: 'Page', 12: 'Image', 14: 'Frame', 16: 'SpinButton', 17: 'CommandButton', 18: 'TabStrip', 21: 'Label', 23: 'TextBox', 24: 'ListBox', 25: 'ComboBox',
  26: 'CheckBox', 27: 'OptionButton', 28: 'ToggleButton', 47: 'ScrollBar', 57: 'MultiPage' };
var OF_CLSID_DE = {}; Object.keys(OF_CLASES).forEach(function (k) { OF_CLSID_DE[OF_CLASES[k]] = +k; });
var OF_MORPH_ESTILO = { TextBox: 1, ListBox: 2, ComboBox: 3, CheckBox: 4, OptionButton: 5, ToggleButton: 6 };
var OF_GUID_STDFONT = '0352e30b918fce119de300aa004bb851', OF_GUID_TEXTPROPS = '2009c2af4edace11b94300aa006887b4', OF_GUID_STDPIC = '0452e30b918fce119de300aa004bb851';
var HIMETRIC_PT = 72 / 2540;

function ofHex(b, i, n) { var s = ''; for (var k = 0; k < n; k++) s += ('0' + b[i + k].toString(16)).slice(-2); return s; }
function ofTexto(bytes, comprimido) {
  if (comprimido) return decodificarTexto(bytes, 1252);
  var s = ''; for (var i = 0; i + 1 < bytes.length; i += 2) s += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8)); return s;
}
// Lee un bloque [MS-OFORMS] (cabecera + máscara + DataBlock + ExtraDataBlock) y lo que le sigue en el flujo (fotos y fuentes)
function ofLeerBloque(b, pos, defs, mascara64) {
  var dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  var cb = dv.getUint16(pos + 2, true), fin = pos + 4 + cb;
  var m0 = dv.getUint32(pos + 4, true), m1 = mascara64 ? dv.getUint32(pos + 8, true) : 0;
  var bit = function (n) { return n < 32 ? (m0 >>> n) & 1 : (m1 >>> (n - 32)) & 1; };
  var ini = pos + (mascara64 ? 12 : 8), p = ini, props = {}, extra = [], flujo = [];
  var alinear = function (n) { var r = (p - ini) % n; if (r) p += n - r; };
  defs.forEach(function (d) {
    if (!bit(d[0])) return;
    var t = d[2];
    if (t === 'bool') { props[d[1]] = true; return; }
    if (t === 'par' || t === 'guid') { extra.push([d[1], t]); return; }
    if (t === 'u8') { props[d[1]] = b[p]; p += 1; return; }
    if (t === 'u16' || t === 'i16' || t === 'pic' || t === 'font') {
      alinear(2); var v16 = t === 'i16' ? dv.getInt16(p, true) : dv.getUint16(p, true); p += 2;
      if (t === 'pic' || t === 'font') flujo.push([d[1], t]); else props[d[1]] = v16; return;
    }
    alinear(4);
    var v = t === 'i32' ? dv.getInt32(p, true) : dv.getUint32(p, true); p += 4;
    if (t === 'str') extra.push([d[1], 'str', v]);
    else if (t === 'strarr') extra.push([d[1], 'strarr', v]);
    else props[d[1]] = v;
  });
  alinear(4);
  extra.forEach(function (e) {
    if (e[1] === 'par') { props[e[0]] = [dv.getInt32(p, true), dv.getInt32(p + 4, true)]; p += 8; return; }
    if (e[1] === 'guid') { props[e[0]] = ofGuidTexto(b, p); p += 16; return; }
    var leerCadena = function (largo) {
      var n = largo & 0x7FFFFFFF, s = ofTexto(b.subarray(p, p + n), !!(largo & 0x80000000)); p += n;
      var r = (p - ini) % 4; if (r) p += 4 - r; return s;
    };
    if (e[1] === 'str') { props[e[0]] = leerCadena(e[2]); return; }
    var hasta = p + e[2], lista = [];
    while (p < hasta) { var l = dv.getUint32(p, true); p += 4; lista.push(leerCadena(l)); }
    p = hasta; props[e[0]] = lista;
  });
  p = fin;
  flujo.forEach(function (s) {
    if (p + 16 > b.length) return;
    var guid = ofHex(b, p, 16); p += 16;
    if (s[1] === 'pic' || guid === OF_GUID_STDPIC) {
      var tam = dv.getUint32(p + 4, true); props[s[0]] = { bytes: b.slice(p + 8, p + 8 + tam) }; p += 8 + tam; return;
    }
    if (guid === OF_GUID_STDFONT) {
      var charset = dv.getUint16(p + 1, true), fl = b[p + 3], peso = dv.getUint16(p + 4, true), alto = dv.getUint32(p + 6, true), lf = b[p + 10];
      props[s[0]] = { nombre: decodificarTexto(b.subarray(p + 11, p + 11 + lf), 1252), tam: alto / 10000, negrita: peso >= 600, cursiva: !!(fl & 2), subrayado: !!(fl & 4), tachado: !!(fl & 8), charset: charset };
      p += 11 + lf; return;
    }
    if (guid === OF_GUID_TEXTPROPS) { var tp = ofLeerBloque(b, p, OF_TEXTO); props[s[0]] = ofFuenteDeTexto(tp.props); p = tp.fin; }
  });
  return { props: props, fin: p };
}
function ofFuenteDeTexto(t) {
  if (!t) return null;
  var ef = t.effects || 0;
  return { nombre: t.name || 'Tahoma', tam: t.height ? t.height / 20 : 8.25, negrita: (ef & 1) === 1 || (t.weight || 400) >= 600, cursiva: !!(ef & 2), subrayado: !!(ef & 4), tachado: !!(ef & 8),
    charset: t.charset || 0, alinear: t.align || 0 };
}
// Datos de imagen → data: URL (BMP, GIF, JPG, PNG; los metarchivos se dejan sin vista)
function ofBase64(bytes) {
  var T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', s = '', i;
  for (i = 0; i + 2 < bytes.length; i += 3) { var n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]; s += T[n >> 18] + T[(n >> 12) & 63] + T[(n >> 6) & 63] + T[n & 63]; }
  var r = bytes.length - i;
  if (r === 1) { var a = bytes[i] << 16; s += T[a >> 18] + T[(a >> 12) & 63] + '=='; }
  else if (r === 2) { var c = (bytes[i] << 16) | (bytes[i + 1] << 8); s += T[c >> 18] + T[(c >> 12) & 63] + T[(c >> 6) & 63] + '='; }
  return s;
}
function ofDeBase64(s) {
  var T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', m = {}, o = [], i;
  for (i = 0; i < 64; i++) m[T[i]] = i;
  s = String(s || '').replace(/[^A-Za-z0-9+\/]/g, '');
  for (i = 0; i + 1 < s.length; i += 4) {
    var n = (m[s[i]] << 18) | (m[s[i + 1]] << 12) | ((m[s[i + 2]] || 0) << 6) | (m[s[i + 3]] || 0);
    o.push((n >> 16) & 255); if (i + 2 < s.length) o.push((n >> 8) & 255); if (i + 3 < s.length) o.push(n & 255);
  }
  return Uint8Array.from(o);
}
function ofUrlImagen(pic) {
  if (!pic || !pic.bytes || pic.bytes.length < 4) return '';
  var b = pic.bytes, mime = b[0] === 0x42 && b[1] === 0x4D ? 'image/bmp' : b[0] === 0x47 && b[1] === 0x49 ? 'image/gif' : b[0] === 0xFF && b[1] === 0xD8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : '';
  return mime ? 'data:' + mime + ';base64,' + ofBase64(b) : '';
}

// ── Colores OLE ──
var OF_SISTEMA = { 0: '#c8c8c8', 1: '#000000', 2: '#99b4d1', 3: '#bfcddb', 4: '#f0f0f0', 5: '#ffffff', 6: '#646464', 7: '#000000', 8: '#000000', 9: '#000000', 10: '#b4b4b4',
  11: '#f4f7fc', 12: '#ababab', 13: '#0078d7', 14: '#ffffff', 15: '#f0f0f0', 16: '#a0a0a0', 17: '#6d6d6d', 18: '#000000', 19: '#000000', 20: '#ffffff', 21: '#696969',
  22: '#e3e3e3', 23: '#000000', 24: '#ffffe1' };
function ofColor(c) {
  if (c === undefined || c === null) return '';
  c = c >>> 0;
  if (c & 0x80000000) return OF_SISTEMA[c & 0xFF] || '#f0f0f0';
  return '#' + ('0' + (c & 255).toString(16)).slice(-2) + ('0' + ((c >> 8) & 255).toString(16)).slice(-2) + ('0' + ((c >> 16) & 255).toString(16)).slice(-2);
}
function ofColorDeHex(h) {
  var m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return null;
  var n = parseInt(m[1], 16); return ((n & 255) << 16 | (n & 0xFF00) | (n >> 16)) >>> 0;
}
// Colores por defecto de cada clase (los que Excel no guarda cuando no cambian)
function ofColoresPorDefecto(tipo) {
  if (/^(TextBox|ListBox|ComboBox)$/.test(tipo)) return { back: 0x80000005, fore: 0x80000008 };
  if (/^(CheckBox|OptionButton)$/.test(tipo)) return { back: 0x80000005, fore: 0x80000008 };
  if (tipo === 'ToggleButton') return { back: 0x8000000F, fore: 0x80000012 };
  return { back: 0x8000000F, fore: 0x80000012 };
}

// ════════════ Lectura del diseño ════════════
// arch(ruta) → Uint8Array del flujo dentro del almacenamiento del formulario (o null)
function ofLeerContenedor(arch, base, fuenteBase) {
  var f = arch(base + 'f');
  if (!f || f.length < 8) return null;
  var bl = ofLeerBloque(f, 0, OF_FORM), fp = bl.props, p = bl.fin;
  var dv = new DataView(f.buffer, f.byteOffset, f.byteLength);
  var flags = fp.flags === undefined ? 0x4 : fp.flags;
  if (!(flags & 0x8000)) { // tabla de clases (controles que no son de MSForms)
    var nCl = dv.getUint16(p, true); p += 2;
    fp.clases = [];
    for (var i = 0; i < nCl; i++) { var ci = ofLeerClase(f, p); fp.clases.push(ci.guid); p = ci.fin; }
  }
  var nSitios = dv.getUint32(p, true), nBytes = dv.getUint32(p + 4, true); p += 8;
  var finSitios = p + nBytes, anc = p, cuenta = 0;
  while (cuenta < nSitios && p < finSitios) { var tc = f[p + 1]; if (tc & 0x80) { cuenta += tc & 0x7F; p += 3; } else { cuenta++; p += 2; } }
  if ((p - anc) % 4) p += 4 - (p - anc) % 4;
  var sitios = [];
  for (var s = 0; s < nSitios && p < finSitios; s++) {
    var sb = ofLeerBloque(f, p, OF_SITIO), sp = sb.props;
    if (sp.bits === undefined) sp.bits = 0x33;
    if (sp.tabIndex === undefined) sp.tabIndex = -1;
    if (sp.clsid === undefined) sp.clsid = 0x7FFF;
    sitios.push(sp); p = sb.fin;
  }
  var o = arch(base + 'o') || new Uint8Array(0), po = 0;
  var fuente = fp.font || fuenteBase || { nombre: 'Tahoma', tam: 8.25 };
  var controles = sitios.map(function (sp) {
    var clsid = sp.clsid & 0x8000 ? null : sp.clsid, tipo = clsid !== null ? OF_CLASES[clsid] || 'Desconocido' : 'Desconocido';
    var c = { tipo: tipo, nombre: sp.name || '', tag: sp.tag || '', id: sp.id || 0, x: (sp.pos ? sp.pos[0] : 0) * HIMETRIC_PT, y: (sp.pos ? sp.pos[1] : 0) * HIMETRIC_PT,
      visible: !!(sp.bits & 2), tabStop: !!(sp.bits & 1), esDefault: !!(sp.bits & 4), esCancel: !!(sp.bits & 8), tabIndex: sp.tabIndex, tip: sp.tip || '',
      controlSource: sp.controlSource || '', rowSource: sp.rowSource || '', groupId: sp.groupId || 0, sitio: sp };
    if (tipo === 'Desconocido' && sp.clsid & 0x8000 && fp.clases) c.guid = fp.clases[sp.clsid & 0x7FFF] || '';
    if (sp.bits & 0x10) { // datos en el flujo "o"
      var tam = sp.streamSize || 0, datos = o.subarray(po, po + tam); po += tam;
      try { ofLeerControl(c, datos, fuente); } catch (e) { c.error = e.message; }
      c.crudo = datos.slice();
    } else if (tipo === 'Frame' || tipo === 'MultiPage' || tipo === 'Page') {
      var sub = base + 'i' + (c.id < 10 ? '0' : '') + c.id + '/';
      var cont = ofLeerContenedor(arch, sub, fuente);
      if (cont) {
        c.caption = cont.caption; c.w = cont.ancho; c.h = cont.alto; c.fondo = cont.fondo; c.tinta = cont.tinta; c.fuente = cont.fuente; c.contenedor = cont.props;
        c.controles = cont.controles; c.efecto = cont.props.effect; c.borde = cont.props.borderStyle; c.colorBorde = ofColor(cont.props.borderColor); c.imagen = cont.imagen;
        c.enabled = !!((cont.props.flags === undefined ? 4 : cont.props.flags) & 4);
      }
      if (tipo === 'MultiPage') ofLeerPaginas(c, arch, sub, fuente);
    }
    if (c.w === undefined) { c.w = 72; c.h = 18; }
    return c;
  });
  var ancho = fp.size ? fp.size[0] * HIMETRIC_PT : 300, alto = fp.size ? fp.size[1] * HIMETRIC_PT : 200;
  return { caption: fp.caption || '', ancho: ancho, alto: alto, fondo: ofColor(fp.back === undefined ? 0x8000000F : fp.back), tinta: ofColor(fp.fore === undefined ? 0x80000012 : fp.fore),
    fuente: fuente, imagen: ofUrlImagen(fp.picture), props: fp, controles: controles };
}
var OF_CLASE_INFO = [[0, 'clsid', 'guid'], [1, 'dispEvent', 'guid'], [3, 'defaultProg', 'guid'], [4, 'flags', 'u32'], [5, 'methods', 'u32'], [6, 'dispLink', 'i32'],
  [7, 'getLink', 'u16'], [8, 'putLink', 'u16'], [9, 'linkType', 'u16'], [10, 'getValue', 'u16'], [11, 'putValue', 'u16'], [12, 'valueType', 'u16'], [13, 'dispRange', 'i32'], [14, 'getRange', 'u16']];
function ofLeerClase(f, p) { var b = ofLeerBloque(f, p, OF_CLASE_INFO); return { guid: b.props.clsid || '', fin: p + 4 + (f[p + 2] | (f[p + 3] << 8)) }; }
function ofGuidTexto(b, i) {
  if (i + 16 > b.length) return '';
  var h = function (j, n, inv) { var s = ''; for (var k = 0; k < n; k++) s += ('0' + b[i + j + (inv ? n - 1 - k : k)].toString(16)).slice(-2); return s; };
  return '{' + (h(0, 4, 1) + '-' + h(4, 2, 1) + '-' + h(6, 2, 1) + '-' + h(8, 2) + '-' + h(10, 6)).toUpperCase() + '}';
}
// Páginas de un MultiPage: títulos y valor desde el TabStrip guardado en su flujo "o"
function ofLeerPaginas(c, arch, sub, fuente) {
  var o = arch(sub + 'o'), tit = [], sel = 0;
  if (o && o.length > 8) { try { var t = ofLeerBloque(o, 0, OF_PESTANAS); tit = t.props.items || []; sel = t.props.listIndex || 0; c.pestanas = t.props; } catch (e) {} }
  c.paginas = (c.controles || []).filter(function (x) { return x.tipo === 'Page'; }).map(function (pg, i) {
    return { nombre: pg.nombre, caption: tit[i] !== undefined ? tit[i] : pg.caption || pg.nombre, controles: pg.controles || [], tag: pg.tag, tip: pg.tip, id: pg.id, contenedor: pg.contenedor, fondo: pg.fondo, tinta: pg.tinta };
  });
  c.valor = sel; c.controles = [];
}
function ofLeerControl(c, d, fuenteForm) {
  var t = c.tipo, defs = { CommandButton: OF_BOTON, ToggleButton: OF_MORPH, Label: OF_ETIQUETA, SpinButton: OF_GIRO, ScrollBar: OF_BARRA, Image: OF_IMAGEN, TabStrip: OF_PESTANAS }[t] || OF_MORPH;
  var esMorph = defs === OF_MORPH, bl = ofLeerBloque(d, 0, defs, esMorph), p = bl.props;
  c.props = p;
  var conTexto = esMorph || t === 'CommandButton' || t === 'Label' || t === 'TabStrip';
  if (conTexto && bl.fin + 4 <= d.length) { try { var tx = ofLeerBloque(d, bl.fin, OF_TEXTO); c.textProps = tx.props; c.fuente = ofFuenteDeTexto(tx.props); } catch (e) {} }
  if (!c.fuente) c.fuente = fuenteForm;
  if (esMorph && p.display) { var est = { 1: 'TextBox', 2: 'ListBox', 3: 'ComboBox', 4: 'CheckBox', 5: 'OptionButton', 6: 'ToggleButton', 7: 'ComboBox' }[p.display]; if (est) c.tipo = t = est; if (p.display === 7) c.estilo = 2; }
  var def = ofColoresPorDefecto(t);
  c.fondo = ofColor(p.back === undefined ? def.back : p.back); c.tinta = ofColor(p.fore === undefined ? def.fore : p.fore);
  var fl = p.flags === undefined ? (t === 'Label' ? 0x0080001B : esMorph ? 0x2C80081B : 0x1B) : p.flags;
  c.flags = fl; c.enabled = !!(fl & 2); c.locked = !!(fl & 4); c.opaco = !!(fl & 8); c.wordWrap = !!(fl & 0x800000); c.autoSize = !!(fl & 0x10000000); c.multiLinea = !!(fl & 0x80000000);
  if (p.size) { c.w = p.size[0] * HIMETRIC_PT; c.h = p.size[1] * HIMETRIC_PT; }
  if (p.caption !== undefined) c.caption = p.caption;
  else if (t === 'CommandButton' || t === 'Label' || t === 'CheckBox' || t === 'OptionButton' || t === 'ToggleButton') c.caption = '';
  if (p.value !== undefined) c.valor = p.value;
  if (p.picture) c.imagen = ofUrlImagen(p.picture);
  c.efecto = p.effect; c.borde = p.borderStyle; c.colorBorde = p.borderColor !== undefined ? ofColor(p.borderColor) : '';
  if (c.textProps && c.textProps.align) c.alinear = c.textProps.align;
  if (t === 'SpinButton' || t === 'ScrollBar') {
    c.min = p.min === undefined ? 0 : p.min; c.max = p.max === undefined ? 100 : p.max; c.valor = p.pos === undefined ? 0 : p.pos;
    c.pequeno = p.small === undefined ? 1 : p.small; c.grande = p.large === undefined ? 1 : p.large; c.orientacion = p.orientation === undefined ? -1 : p.orientation;
  }
  if (t === 'TabStrip') { c.pestanasTitulos = p.items || []; c.valor = p.listIndex || 0; }
  if (esMorph) {
    c.maxLength = p.maxLength || 0; c.passwordChar = p.passwordChar ? String.fromCharCode(p.passwordChar) : ''; c.listRows = p.listRows || 8; c.columnCount = p.columnCount === undefined ? 1 : p.columnCount;
    c.multiSelect = p.multiSelect || 0; c.groupName = p.groupName || ''; c.boundColumn = p.boundColumn === undefined ? 1 : p.boundColumn; c.matchEntry = p.matchEntry;
    if (c.estilo === undefined) c.estilo = 0;
    if (t === 'CheckBox' || t === 'OptionButton' || t === 'ToggleButton') c.valor = c.valor === undefined ? '0' : c.valor;
  }
  if (t === 'Image') c.picSizeMode = p.picSizeMode || 0;
}
// Lee un formulario completo. arch(ruta relativa) → bytes. vbframe: texto del flujo \x03VBFrame
function leerDisenoFormulario(arch, vbframe) {
  var cont = ofLeerContenedor(arch, '', null);
  if (!cont) return null;
  var vb = {};
  String(vbframe || '').split(/\r?\n/).forEach(function (l) { var m = /^\s+(\w+)\s*=\s*(.*?)\s*$/.exec(l); if (!m) return; var q = /^"((?:[^"]|"")*)"/.exec(m[2]); vb[m[1].toLowerCase()] = q ? q[1].replace(/""/g, '"') : m[2].replace(/\s*'.*$/, ''); });
  if (!cont.caption && vb.caption !== undefined) cont.caption = vb.caption;
  if (vb.clientwidth && !cont.props.size) { cont.ancho = +vb.clientwidth / 20; cont.alto = +vb.clientheight / 20; }
  return { caption: cont.caption, ancho: cont.ancho, alto: cont.alto, fondo: cont.fondo, tinta: cont.tinta, fuente: cont.fuente, imagen: cont.imagen,
    inicio: vb.startupposition !== undefined ? +vb.startupposition : 1, controles: cont.controles, props: cont.props };
}
// Toma el almacenamiento del formulario de un CFB (XLSX.CFB) y lo devuelve como { ruta relativa: base64 } + diseño
function formularioDeCFB(cfb, raizStorage) {
  var crudo = {}, pref = raizStorage.toLowerCase();
  for (var i = 0; i < cfb.FullPaths.length; i++) {
    var fp = String(cfb.FullPaths[i]);
    if (fp.toLowerCase().indexOf(pref) !== 0 || fp.length === pref.length) continue;
    var e = cfb.FileIndex[i]; if (!e || e.type !== 2) continue;
    crudo[fp.slice(pref.length)] = ofBase64(aBytes(e.content || []));
  }
  if (!crudo.f) return null;
  var arch = function (r) { var x = crudo[r]; return x === undefined ? null : ofDeBase64(x); };
  var vbf = crudo['\u0003VBFrame'] ? decodificarTexto(ofDeBase64(crudo['\u0003VBFrame']), 1252) : '';
  var diseno = null;
  try { diseno = leerDisenoFormulario(arch, vbf); } catch (e) { diseno = null; }
  // Se guarda solo el modelo (los bytes originales ya van en "crudo"): así el libro no crece de más al guardarse
  if (diseno) diseno = JSON.parse(JSON.stringify(diseno, function (k, v) { return k === 'crudo' || k === 'sitio' || k === 'props' || k === 'contenedor' || k === 'textProps' || k === 'pestanas' ? undefined : v; }));
  return { diseno: diseno, crudo: crudo };
}

// ════════════ Ejecución: UserForm y controles de MSForms ════════════
function Diferido(gen) { this.gen = gen; }
// Propiedades y métodos del formulario que el código del formulario usa sin "Me."
var OF_IMPLICITOS = { hide: 1, show: 1, caption: 1, controls: 1, activecontrol: 1, insidewidth: 1, insideheight: 1, backcolor: 1, forecolor: 1, enabled: 1, tag: 1, repaint: 1,
  startupposition: 1, width: 1, height: 1, left: 1, top: 1, move: 1, zoom: 1, font: 1, printform: 1 };
var OF_SOLO_SIN_ARGS = { left: 1, top: 1, width: 1, height: 1 };                    // un trozo de ejecución VBA que el intérprete corre en el acto
// MSForms.ReturnBoolean / ReturnInteger / ReturnString (argumentos Cancel, KeyAscii…)
function ObjRetorno(v, tipo) { this.v = v; this.tipoNombre = tipo; this.retorno = true; }
ObjRetorno.prototype.obtener = function (n) { return n === '' || n === 'value' ? this.v : NO_ENCONTRADO; };
ObjRetorno.prototype.asignar = function (n, a, v) {
  if (n !== '' && n !== 'value') return NO_ENCONTRADO;
  this.v = this.tipoNombre === 'ReturnBoolean' ? aBooleano(v) : this.tipoNombre === 'ReturnInteger' ? aEntero(v) : aTexto(v);
};
ObjRetorno.prototype.porDefecto = function () { return this.v; };

var OF_PROGID = { 'forms.commandbutton.1': 'CommandButton', 'forms.textbox.1': 'TextBox', 'forms.label.1': 'Label', 'forms.checkbox.1': 'CheckBox', 'forms.optionbutton.1': 'OptionButton',
  'forms.togglebutton.1': 'ToggleButton', 'forms.listbox.1': 'ListBox', 'forms.combobox.1': 'ComboBox', 'forms.frame.1': 'Frame', 'forms.multipage.1': 'MultiPage',
  'forms.spinbutton.1': 'SpinButton', 'forms.scrollbar.1': 'ScrollBar', 'forms.image.1': 'Image', 'forms.tabstrip.1': 'TabStrip' };
var OF_TAM_INICIAL = { CommandButton: [72, 24], TextBox: [72, 18], Label: [72, 18], CheckBox: [108, 18], OptionButton: [108, 18], ToggleButton: [72, 24], ListBox: [72, 72],
  ComboBox: [72, 18], Frame: [72, 72], MultiPage: [150, 105], SpinButton: [12.75, 25.5], ScrollBar: [12.75, 63.75], Image: [72, 72], TabStrip: [150, 105] };
var ofSiguienteId = 1;
function ofCopiaDiseno(x) {
  if (Array.isArray(x)) return x.map(ofCopiaDiseno);
  if (!x || typeof x !== 'object') return x;
  var o = {}; Object.keys(x).forEach(function (k) { if (k === 'crudo' || k === 'sitio' || k === 'props' || k === 'contenedor' || k === 'textProps' || k === 'pestanas') return; o[k] = ofCopiaDiseno(x[k]); });
  return o;
}
function ofBool(v) { return v === NULO ? NULO : aBooleano(v); }
function ofFuenteObj(dueno) {
  var F = function () { if (!dueno.fuente) dueno.fuente = { nombre: 'Tahoma', tam: 8.25 }; return dueno.fuente; };
  return {
    tipoNombre: 'Font',
    obtener: function (n) {
      var f = F();
      switch (n) { case 'name': return f.nombre; case 'size': return f.tam; case 'bold': return !!f.negrita; case 'italic': return !!f.cursiva; case 'underline': return !!f.subrayado;
        case 'strikethrough': return !!f.tachado; case 'weight': return f.negrita ? 700 : 400; case 'charset': return f.charset || 0; }
      return NO_ENCONTRADO;
    },
    asignar: function (n, a, v) {
      var f = F();
      switch (n) { case 'name': f.nombre = aTexto(v); break; case 'size': f.tam = aNumero(v); break; case 'bold': f.negrita = aBooleano(v); break; case 'italic': f.cursiva = aBooleano(v); break;
        case 'underline': f.subrayado = aBooleano(v); break; case 'strikethrough': f.tachado = aBooleano(v); break; case 'weight': f.negrita = aNumero(v) >= 600; break; case 'charset': break;
        default: return NO_ENCONTRADO; }
      dueno.refrescar();
    }
  };
}
// Colección genérica de solo lectura (Controls, Pages, Tabs)
function ofColeccion(tipoNombre, lista, extra) {
  var buscar = function (k) {
    var L = lista();
    if (typeof k === 'number' || (typeof k === 'string' && /^\d+$/.test(k) && !L.some(function (x) { return String(x.nombre).toLowerCase() === k.toLowerCase(); }))) { var i = aNumero(k); if (i < 0 || i >= L.length) throw err(-2147024809, 'Índice fuera de rango: ' + i); return L[i]; }
    var n = aTexto(k).toLowerCase(), r = L.filter(function (x) { return String(x.nombre).toLowerCase() === n; })[0];
    if (!r) throw err(-2147024809, 'No se encontró "' + k + '"');
    return r;
  };
  return {
    tipoNombre: tipoNombre,
    obtener: function (n, a, nm, f) {
      if (n === '' || n === 'item') return buscar(v_(a[0]));
      if (n === 'count') return lista().length;
      if (extra) { var r = extra(n, a, nm, f); if (r !== NO_ENCONTRADO) return r; }
      return NO_ENCONTRADO;
    },
    asignar: function () { return NO_ENCONTRADO; },
    elementos: function () { return lista().slice(); }
  };
}

// ── El formulario ──
function ObjFormulario(proy, inst, diseno) {
  this.proy = proy; this.inst = inst; this.__inst = inst; this.tipoNombre = inst.info.nombre; this.esFormulario = true; this.uid = 'uf' + (ofSiguienteId++);
  inst.me = this; inst.form = this;
  var d = ofCopiaDiseno(diseno || { caption: inst.info.nombre, ancho: 228, alto: 150, controles: [] });
  this.nombre = inst.info.nombre; this.caption = d.caption === undefined ? this.nombre : d.caption;
  this.anchoIn = d.ancho || 228; this.altoIn = d.alto || 150; this.left = null; this.top = null; this.inicio = d.inicio === undefined ? 1 : d.inicio;
  this.fondo = d.fondo || '#f0f0f0'; this.tinta = d.tinta || '#000000'; this.fuente = d.fuente || { nombre: 'Tahoma', tam: 8.25 }; this.imagen = d.imagen || '';
  this.enabled = true; this.tag = ''; this.visible = false; this.cargado = true; this.modal = false; this.extra = {}; this.alCerrar = []; this.activo = null; this.zoom = 100;
  var self = this;
  this.hijos = (d.controles || []).map(function (c) { return new ObjControl(self, self, c); });
  this.reindexar();
}
ObjFormulario.prototype = {
  refrescar: function (ctl) { var h = this.proy.host; if (this.visible && h.formularioRefrescar) h.formularioRefrescar(this, ctl || null); },
  todos: function () { var out = []; var rec = function (l) { l.forEach(function (c) { out.push(c); if (c.paginas) c.paginas.forEach(function (p) { rec(p.hijos); }); if (c.hijos) rec(c.hijos); }); }; rec(this.hijos); return out; },
  reindexar: function () { var m = {}; this.todos().forEach(function (c) { m[String(c.nombre).toLowerCase()] = c; if (c.paginas) c.paginas.forEach(function (p) { m[String(p.nombre).toLowerCase()] = p; }); }); this.indice = m; },
  control: function (n) { return this.indice[String(n).toLowerCase()] || null; },
  // Eventos: <objeto>_<Evento> en el módulo del formulario y en las variables WithEvents que apuntan al control
  tieneEvento: function (obj, ev) {
    var n = (obj === this ? 'userform' : String(obj.nombre).toLowerCase()) + '_' + ev.toLowerCase();
    if (this.inst.info.ast && this.inst.info.ast.procs[n]) return true;
    return !!(obj.oyentes && obj.oyentes.some(function (o) { return o.inst.info.ast && o.inst.info.ast.procs[o.nombre + '_' + ev.toLowerCase()]; }));
  },
  disparar: function* (obj, ev, args) {
    var interp = this.proy.interprete, destinos = [], self = this;
    var n = (obj === this ? 'userform' : String(obj.nombre).toLowerCase()) + '_' + ev.toLowerCase();
    if (this.cargado && this.inst.info.ast && this.inst.info.ast.procs[n]) destinos.push({ proc: this.inst.info.ast.procs[n], inst: this.inst });
    (obj.oyentes || []).forEach(function (o) { var p = o.inst.info.ast && o.inst.info.ast.procs[o.nombre + '_' + ev.toLowerCase()]; if (p) destinos.push({ proc: p, inst: o.inst }); });
    for (var i = 0; i < destinos.length; i++) {
      var ref = destinos[i], lista = [];
      for (var k = 0; k < Math.min(args.length, ref.proc.params.length); k++) {
        var a = args[k], pr = ref.proc.params[k];
        if (a && a.porRef) { var tp = pr.tipo && TIPOS_SIMPLES[pr.tipo.nombre] && pr.tipo.nombre !== 'variant' ? pr.tipo.nombre : null; a.slot = new Slot(tp ? convertirATipo(a.v, tp) : a.v, tp); lista.push({ v: a.slot.v, slot: a.slot }); }
        else lista.push({ v: a.v });
      }
      yield* interp.llamarProc(ref, lista, interp.nuevoFrame(ref.inst, null), {});
      args.forEach(function (a) { if (a && a.porRef && a.slot) a.v = a.slot.v; });
    }
    return self;
  },
  cargar: function* () {
    if (this.cargado && this.inicializado) return;
    this.cargado = true; this.inicializado = true;
    this.todos().forEach(function (c) { c.alCargar(); });
    yield* this.disparar(this, 'Initialize', []);
  },
  mostrar: function* (modo) {
    if (!this.cargado) { this.proy.iniciarVariablesModulo(this.inst, false); this.inicializado = false; }
    yield* this.cargar();
    var modal = modo === undefined || modo === FALTANTE ? true : aNumero(v_(modo)) !== 0;
    if (this.visible) { if (modal && !this.modal) throw err(400, 'El formulario ya está a la vista; no se puede mostrar como modal'); return VACIO; }
    if (!this.cargado) return VACIO; // se descargó en Initialize
    this.visible = true; this.modal = modal;
    var h = this.proy.host; if (h.formularioMostrar) h.formularioMostrar(this);
    yield* this.disparar(this, 'Activate', []);
    if (modal && this.visible) {
      var self = this;
      var pr = new Promise(function (r) { self.alCerrar.push(r); });
      if (!h.formularioMostrar) throw err(32809, 'Este entorno no puede mostrar formularios (UserForm).');
      yield new Espera(pr);
    }
    return VACIO;
  },
  ocultar: function () {
    this.todos().forEach(function (c) { if (c.fuentePendiente) { c.fuentePendiente = false; c.escribirControlSource(); } });
    if (!this.visible) return;
    this.visible = false; this.modal = false;
    var h = this.proy.host; if (h.formularioOcultar) h.formularioOcultar(this);
    var l = this.alCerrar; this.alCerrar = []; l.forEach(function (r) { r(); });
  },
  // Unload: QueryClose (se puede cancelar) → Terminate → fuera
  descargar: function* (modo) {
    if (!this.cargado || this.descargando) return false;
    var cancelar = { v: 0, porRef: true };
    yield* this.disparar(this, 'QueryClose', [cancelar, { v: modo === undefined ? 1 : modo }]);
    if (aNumero(v_(cancelar.v))) return false;
    this.descargando = true;
    try { yield* this.disparar(this, 'Terminate', []); }
    finally {
      this.ocultar(); this.cargado = false; this.inicializado = false; this.descargando = false;
      var h = this.proy.host; if (h.formularioDescargar) h.formularioDescargar(this);
      this.proy.olvidarFormulario(this);
    }
    return true;
  },
  // ── Miembros ──
  obtener: function (n, a, nm, f) {
    var self = this;
    switch (n) {
      case 'show': return new Diferido(this.mostrar(a[0]));
      case 'hide': this.ocultar(); return VACIO;
      case 'repaint': case 'printform': case 'setfocus': case 'undoaction': case 'redoaction': case 'whatsthismode': case 'scroll': return VACIO;
      case 'move':
        if (a[0] !== undefined && a[0] !== FALTANTE) this.left = aNumero(v_(a[0]));
        if (a[1] !== undefined && a[1] !== FALTANTE) this.top = aNumero(v_(a[1]));
        if (a[2] !== undefined && a[2] !== FALTANTE) this.anchoIn = Math.max(0, aNumero(v_(a[2])) - 12);
        if (a[3] !== undefined && a[3] !== FALTANTE) this.altoIn = Math.max(0, aNumero(v_(a[3])) - 29.25);
        this.inicio = 0; this.refrescar(); return VACIO;
      case 'caption': return this.caption;
      case 'name': return this.nombre;
      case 'width': return this.anchoIn + 12;
      case 'height': return this.altoIn + 29.25;
      case 'insidewidth': return this.anchoIn;
      case 'insideheight': return this.altoIn;
      case 'left': return this.left === null ? 0 : this.left;
      case 'top': return this.top === null ? 0 : this.top;
      case 'backcolor': return ofColorDeHex(this.fondo);
      case 'forecolor': return ofColorDeHex(this.tinta);
      case 'enabled': return this.enabled;
      case 'visible': return this.visible;
      case 'tag': return this.tag;
      case 'startupposition': return this.inicio;
      case 'zoom': return this.zoom;
      case 'font': return ofFuenteObj(this);
      case 'controls': var cl = this.coleccionControles(this); return a.length ? cl.obtener('', a, nm, f) : cl;
      case 'activecontrol': return this.activo || null;
      case 'parent': return this.proy.excel ? this.proy.excel.global('application', [], {}, f) : NO_ENCONTRADO;
    }
    var c = this.control(n);
    if (c) return a.length ? new Diferido(this.proy.interprete.obtenerMiembro(c, '', a, nm || {}, f)) : c;
    if (n in this.extra) return this.extra[n];
    return NO_ENCONTRADO;
  },
  asignar: function (n, a, v) {
    switch (n) {
      case 'caption': this.caption = aTexto(v); break;
      case 'width': this.anchoIn = Math.max(0, aNumero(v) - 12); break;
      case 'height': this.altoIn = Math.max(0, aNumero(v) - 29.25); break;
      case 'left': this.left = aNumero(v); this.inicio = 0; break;
      case 'top': this.top = aNumero(v); this.inicio = 0; break;
      case 'backcolor': this.fondo = colorVBAaHex(aNumero(v)); break;
      case 'forecolor': this.tinta = colorVBAaHex(aNumero(v)); break;
      case 'enabled': this.enabled = aBooleano(v); break;
      case 'tag': this.tag = aTexto(v); break;
      case 'startupposition': this.inicio = aNumero(v); break;
      case 'zoom': this.zoom = aNumero(v); break;
      case 'visible': if (aBooleano(v)) return new Diferido(this.mostrar(0)); this.ocultar(); return;
      default:
        var c = this.control(n);
        if (c) return c.asignar('', a, v);
        if (/^(picture|picturesizemode|picturealignment|picturetiling|scrollbars|scrollheight|scrollwidth|scrolltop|scrollleft|keepscrollbarsvisible|borderstyle|bordercolor|specialeffect|mousepointer|mouseicon|cycle|drawbuffer|helpcontextid|whatsthisbutton|whatsthishelp|righttoleft|showmodal)$/.test(n)) { this.extra[n] = v; return; }
        return NO_ENCONTRADO;
    }
    this.refrescar();
  },
  // Controls de un contenedor (el formulario incluye todos, también los de marcos y páginas)
  coleccionControles: function (cont) {
    var self = this;
    var lista = function () {
      if (cont === self) return self.todos();
      var out = []; var rec = function (l) { l.forEach(function (c) { out.push(c); if (c.hijos) rec(c.hijos); if (c.paginas) c.paginas.forEach(function (p) { rec(p.hijos); }); }); };
      rec(cont.hijos || []); return out;
    };
    return ofColeccion('Controls', lista, function (n, a) {
      if (n === 'add') {
        var prog = aTexto(v_(a[0])).toLowerCase().replace(/^msforms\./, 'forms.'), tipo = OF_PROGID[prog] || OF_PROGID['forms.' + prog + '.1'];
        if (!tipo) throw err(-2147221005, 'Clase de control no válida: ' + a[0]);
        var nombre = a[1] !== undefined && a[1] !== FALTANTE ? aTexto(v_(a[1])) : '';
        if (!nombre) { var i = 1; while (self.control(tipo + i)) i++; nombre = tipo + i; }
        if (self.control(nombre)) throw err(-2147024809, 'Ya hay un control llamado "' + nombre + '"');
        var t0 = OF_TAM_INICIAL[tipo] || [72, 18];
        var c = new ObjControl(self, cont, { tipo: tipo, nombre: nombre, x: 0, y: 0, w: t0[0], h: t0[1], visible: a[2] === undefined || a[2] === FALTANTE ? true : aBooleano(v_(a[2])), enabled: true, tabStop: true,
          caption: /^(CommandButton|Label|CheckBox|OptionButton|ToggleButton|Frame)$/.test(tipo) ? nombre : undefined, paginas: tipo === 'MultiPage' ? [{ nombre: 'Page1', caption: 'Page1', controles: [] }, { nombre: 'Page2', caption: 'Page2', controles: [] }] : undefined,
          pestanasTitulos: tipo === 'TabStrip' ? ['Tab1', 'Tab2'] : undefined, controles: tipo === 'Frame' ? [] : undefined });
        c.dinamico = true; c.alCargar();
        (cont.hijos || (cont.hijos = [])).push(c);
        self.reindexar(); self.refrescar();
        return c;
      }
      if (n === 'remove') {
        var x = self.control(aTexto(v_(a[0]))) || lista()[aNumero(v_(a[0]))];
        if (!x) throw err(-2147024809);
        var quitar = function (l) { var i = l.indexOf(x); if (i !== -1) { l.splice(i, 1); return true; } return l.some(function (c) { return (c.hijos && quitar(c.hijos)) || (c.paginas && c.paginas.some(function (p) { return quitar(p.hijos); })); }); };
        quitar(self.hijos); self.reindexar(); self.refrescar(); return VACIO;
      }
      if (n === 'clear') { (cont.hijos || []).splice(0); self.reindexar(); self.refrescar(); return VACIO; }
      return NO_ENCONTRADO;
    });
  },
  porDefecto: function () { return this.caption; },
  // ── Lo que hace el usuario en la ventana (generadores; se corren con ui()) ──
  uiValor: function* (c, v) {
    // Al escribir en un cuadro de texto, la celda vinculada (ControlSource) se actualiza al salir del control
    c.diferirFuente = c.tipo === 'TextBox' || c.tipo === 'ComboBox';
    try { var d = c.cambiarDesdeCodigo(v); } finally { c.diferirFuente = false; }
    if (d instanceof Diferido) yield* d.gen;
  },
  uiClic: function* (c) {
    if (!c || c === this) { yield* this.disparar(this, 'Click', []); return; }
    if (!c.enabled || c.locked) return;
    if (c.tipo === 'CheckBox' || c.tipo === 'ToggleButton') { yield* this.uiValor(c, c.estado === true ? false : c.tripleState && c.estado === false ? NULO : true); return; }
    if (c.tipo === 'OptionButton') { if (c.estado !== true) yield* this.uiValor(c, true); return; }
    yield* this.disparar(c, 'Click', []);
  },
  uiDobleClic: function* (c) { var cancelar = { v: new ObjRetorno(false, 'ReturnBoolean') }; yield* this.disparar(c || this, 'DblClick', [cancelar]); return cancelar.v.v; },
  uiIndice: function* (c, i) { var d = c.asignar('listindex', [], i); if (d instanceof Diferido) yield* d.gen; },
  uiMarcar: function* (c, i, si) { var d = c.asignar('selected', [i], si); if (d instanceof Diferido) yield* d.gen; },
  uiGiro: function* (c, arriba) {
    var paso = c.pequeno || 1, lo = Math.min(c.min, c.max), hi = Math.max(c.min, c.max), dir = c.min <= c.max ? 1 : -1;
    var n = Math.max(lo, Math.min(hi, c.numero + (arriba ? paso : -paso) * dir));
    if (c.tipo === 'SpinButton') yield* this.disparar(c, arriba ? 'SpinUp' : 'SpinDown', []);
    if (n !== c.numero) yield* this.uiValor(c, n);
  },
  uiDesplazar: function* (c, n) { if (c.tipo === 'ScrollBar' && this.tieneEvento(c, 'Scroll')) yield* this.disparar(c, 'Scroll', []); if (n !== c.numero) yield* this.uiValor(c, n); },
  // Teclas: KeyDown(KeyCode, Shift) y KeyPress(KeyAscii); devuelven el código que quedó (0 = anulada)
  uiTecla: function* (c, evento, codigo, shift) {
    var r = { v: new ObjRetorno(codigo, 'ReturnInteger') }, args = evento === 'KeyPress' ? [r] : [r, { v: shift || 0 }];
    yield* this.disparar(c || this, evento, args);
    return r.v.v;
  },
  // Foco: Enter al entrar; al salir BeforeUpdate/AfterUpdate (si cambió) y Exit; devuelve true si se canceló la salida
  uiEntrar: function* (c) { this.activo = c; c.valorAlEntrar = c.valor(); yield* this.disparar(c, 'Enter', []); },
  uiSalir: function* (c) {
    var cambio = c.valorAlEntrar !== undefined && !mismoValorForm(c.valorAlEntrar, c.valor());
    if (cambio) {
      var cb = { v: new ObjRetorno(false, 'ReturnBoolean') };
      yield* this.disparar(c, 'BeforeUpdate', [cb]);
      if (cb.v.v) return true;
      if (c.fuentePendiente) { c.fuentePendiente = false; c.escribirControlSource(); }
      yield* this.disparar(c, 'AfterUpdate', []);
    }
    var ce = { v: new ObjRetorno(false, 'ReturnBoolean') };
    yield* this.disparar(c, 'Exit', [ce]);
    if (ce.v.v) return true;
    c.valorAlEntrar = undefined;
    return false;
  },
  uiRaton: function* (c, evento, boton, shift, x, y) { yield* this.disparar(c || this, evento, [{ v: boton }, { v: shift }, { v: x }, { v: y }]); },
  // La X de la ventana: QueryClose con CloseMode = vbFormControlMenu (0)
  uiCerrar: function* () { return yield* this.descargar(0); },
  // Enter y Esc: botón por defecto y botón Cancelar
  uiBotonDe: function (que) { return this.todos().filter(function (c) { return c.tipo === 'CommandButton' && c.visible && c.enabled && (que === 'default' ? c.esDefault : c.esCancel); })[0] || null; },
  // ── Interacción desde la ventana (la llama el puente) ──
  // Corre la acción en el motor y devuelve { promesa, datos } (datos: lo que devolvieron los argumentos de retorno)
  ui: function (accion) {
    var self = this, gen = (function* () { return yield* accion.call(self); })();
    return this.proy.correrEvento(gen);
  },
  // Atajo: f.uiCorrer('uiClic', control, …)
  uiCorrer: function (metodo) { var self = this, args = Array.prototype.slice.call(arguments, 1); return this.ui(function* () { return yield* self[metodo].apply(self, args); }); }
};

// ── Un control ──
function ObjControl(form, padre, c) {
  this.form = form; this.padre = padre; this.tipoNombre = c.tipo === 'Desconocido' ? 'Control' : c.tipo; this.tipo = c.tipo; this.esControlMSForms = true;
  this.nombre = c.nombre || c.tipo; this.tag = c.tag || ''; this.x = c.x || 0; this.y = c.y || 0; this.w = c.w || 72; this.h = c.h || 18;
  this.visible = c.visible !== false; this.enabled = c.enabled !== false; this.locked = !!c.locked; this.tabStop = c.tabStop !== false; this.tabIndex = c.tabIndex === undefined ? -1 : c.tabIndex;
  this.tip = c.tip || ''; this.controlSource = c.controlSource || ''; this.rowSource = c.rowSource || ''; this.esDefault = !!c.esDefault; this.esCancel = !!c.esCancel;
  this.caption = c.caption === undefined ? '' : c.caption; this.fondo = c.fondo || (/^(CheckBox|OptionButton)$/.test(c.tipo) ? '#f0f0f0' : ofColor(ofColoresPorDefecto(c.tipo).back)); this.tinta = c.tinta || ofColor(ofColoresPorDefecto(c.tipo).fore);
  this.fuente = c.fuente ? ofCopiaDiseno(c.fuente) : ofCopiaDiseno(form.fuente); this.opaco = c.opaco !== false; this.wordWrap = c.wordWrap === undefined ? this.tipo === 'Label' : !!c.wordWrap;
  this.autoSize = !!c.autoSize; this.multiLinea = !!c.multiLinea; this.alinear = c.alinear || (this.tipo === 'CommandButton' || this.tipo === 'ToggleButton' ? 2 : 1);
  this.efecto = c.efecto; this.borde = c.borde || 0; this.colorBorde = c.colorBorde || '#000000'; this.imagen = c.imagen || ''; this.picSizeMode = c.picSizeMode || 0;
  this.maxLength = c.maxLength || 0; this.passwordChar = c.passwordChar || ''; this.listRows = c.listRows || 8; this.columnCount = c.columnCount === undefined ? 1 : c.columnCount;
  this.columnWidths = c.columnWidths || ''; this.columnHeads = !!c.columnHeads; this.boundColumn = c.boundColumn === undefined ? 1 : c.boundColumn; this.textColumn = -1;
  this.multiSelect = c.multiSelect || 0; this.estilo = c.estilo || 0; this.groupName = c.groupName || ''; this.matchRequired = false; this.tripleState = false;
  this.min = c.min === undefined ? 0 : c.min; this.max = c.max === undefined ? 100 : c.max; this.pequeno = c.pequeno === undefined ? 1 : c.pequeno; this.grande = c.grande === undefined ? 1 : c.grande;
  this.orientacion = c.orientacion === undefined ? -1 : c.orientacion; this.extra = {}; this.oyentes = []; this.items = []; this.seleccion = []; this.indice = -1; this.selStart = 0; this.selLength = 0;
  this.valorInicial = c.valor; this.texto = ''; this.estado = false; this.numero = 0; this.uid = form.uid + '_' + (ofSiguienteId++);
  var self = this;
  if (c.controles && this.tipo === 'Frame') this.hijos = c.controles.map(function (x) { return new ObjControl(form, self, x); });
  if (this.tipo === 'MultiPage') this.paginas = (c.paginas || []).map(function (p, i) { return new ObjPagina(form, self, p, i); });
  if (this.tipo === 'TabStrip') this.pestanas = (c.pestanasTitulos || []).map(function (t, i) { return { nombre: 'Tab' + (i + 1), caption: t }; });
  this.ponerInicial();
}
ObjControl.prototype = {
  esLista: function () { return this.tipo === 'ListBox' || this.tipo === 'ComboBox'; },
  ponerInicial: function () {
    var v = this.valorInicial, t = this.tipo;
    if (t === 'TextBox' || t === 'ComboBox') this.texto = v === undefined ? '' : String(v);
    if (t === 'CheckBox' || t === 'OptionButton' || t === 'ToggleButton') this.estado = v === '1' ? true : v === '' && this.tripleState ? NULO : false;
    if (t === 'SpinButton' || t === 'ScrollBar') this.numero = v === undefined ? this.min : +v;
    if (t === 'MultiPage' || t === 'TabStrip') this.indice = v === undefined ? 0 : +v;
    if (t === 'ListBox') this.valorLista = v;
  },
  // Al cargar el formulario: listas desde RowSource y valores desde ControlSource
  alCargar: function () {
    if (this.esLista() && this.rowSource) this.leerRowSource();
    if (this.tipo === 'ListBox' && this.valorLista) { var i = this.buscarItem(this.valorLista); if (i !== -1) this.indice = i; }
    if (this.tipo === 'ComboBox') this.indice = this.buscarItem(this.texto);
    if (this.controlSource) this.leerControlSource();
    if (this.hijos) this.hijos.forEach(function (c) { c.alCargar(); });
  },
  rango: function (dir) {
    var M = this.form.proy.excel; if (!M) return null;
    try { return M.global('range', [dir], {}, null); } catch (e) { return null; }
  },
  leerRowSource: function () {
    var r = this.rango(this.rowSource); if (!r) return;
    var v = r.obtener('value', [], {}), filas = [];
    if (v instanceof ArregloVBA) { var nc = v.lim.length === 2 ? v.lim[1][1] - v.lim[1][0] + 1 : v.datos.length; for (var i = 0; i < v.datos.length; i += nc) filas.push(v.datos.slice(i, i + nc)); }
    else filas.push([v]);
    this.items = filas.map(function (f) { return f.map(function (x) { return x === VACIO ? '' : x; }); });
    if (this.columnCount < 1 && filas.length) this.columnCount = filas[0].length;
    this.seleccion = this.items.map(function () { return false; });
  },
  leerControlSource: function () {
    var r = this.rango(this.controlSource); if (!r) return;
    var v = r.obtener('value', [], {});
    try { this.ponerValor(v === VACIO ? '' : v, true); } catch (e) {}
  },
  escribirControlSource: function () {
    if (!this.controlSource) return;
    var r = this.rango(this.controlSource); if (!r) return;
    var v = this.valor(); r.asignar('value', [], v === NULO ? VACIO : v);
  },
  buscarItem: function (t) {
    var col = Math.max(0, (this.textColumn > 0 ? this.textColumn : this.boundColumn) - 1), s = aTexto(t);
    for (var i = 0; i < this.items.length; i++) if (aTexto(this.items[i][col] === undefined ? this.items[i][0] : this.items[i][col]) === s) return i;
    return -1;
  },
  textoItem: function (i, col) { var f = this.items[i]; if (!f) return ''; var x = f[col === undefined ? Math.max(0, (this.textColumn > 0 ? this.textColumn : 1) - 1) : col]; return x === undefined || x === null || x === VACIO ? '' : x; },
  valor: function () {
    var t = this.tipo;
    if (t === 'TextBox') return this.texto;
    if (t === 'ComboBox') { if (this.indice >= 0 && this.boundColumn > 0) { var b = this.items[this.indice] && this.items[this.indice][this.boundColumn - 1]; return b === undefined ? this.texto : b; } return this.texto; }
    if (t === 'ListBox') { if (this.multiSelect) return NULO; if (this.indice < 0) return NULO; var x = this.items[this.indice]; return x ? (x[Math.max(0, this.boundColumn - 1)] === undefined ? '' : x[Math.max(0, this.boundColumn - 1)]) : NULO; }
    if (t === 'CheckBox' || t === 'OptionButton' || t === 'ToggleButton') return this.estado;
    if (t === 'SpinButton' || t === 'ScrollBar') return this.numero;
    if (t === 'MultiPage' || t === 'TabStrip') return this.indice;
    if (t === 'Label' || t === 'CommandButton' || t === 'Frame') return this.caption;
    return VACIO;
  },
  // Cambia el valor sin disparar eventos; devuelve true si cambió
  ponerValor: function (v, sinEscribir) {
    var t = this.tipo, antes = this.valor(), self = this;
    if (t === 'TextBox') { var s = v === NULO ? '' : aTexto(v); if (this.maxLength && s.length > this.maxLength) s = s.slice(0, this.maxLength); this.texto = s; }
    else if (t === 'ComboBox') { this.texto = v === NULO ? '' : aTexto(v); this.indice = this.buscarItem(this.texto); if (this.indice === -1 && this.boundColumn > 1) { var bi = this.items.findIndex(function (f) { return aTexto(f[self.boundColumn - 1]) === self.texto; }); if (bi !== -1) { this.indice = bi; this.texto = aTexto(this.textoItem(bi)); } } }
    else if (t === 'ListBox') {
      if (v === NULO || v === '' || v === VACIO) this.indice = -1;
      else { var col = Math.max(0, this.boundColumn - 1), s2 = aTexto(v), j = -1; for (var i = 0; i < this.items.length; i++) if (aTexto(this.items[i][col]) === s2) { j = i; break; } if (j === -1) throw err(380, 'Valor de propiedad no válido'); this.indice = j; }
    }
    else if (t === 'CheckBox' || t === 'OptionButton' || t === 'ToggleButton') this.estado = v === NULO ? NULO : aBooleano(v);
    else if (t === 'SpinButton' || t === 'ScrollBar') { var n = Math.round(aNumero(v)), lo = Math.min(this.min, this.max), hi = Math.max(this.min, this.max); if (n < lo || n > hi) throw err(380, 'Valor fuera de rango (' + this.min + ' a ' + this.max + ')'); this.numero = n; }
    else if (t === 'MultiPage' || t === 'TabStrip') { var k = aNumero(v), cant = t === 'MultiPage' ? this.paginas.length : this.pestanas.length; if (k < 0 || k >= cant) throw err(380); this.indice = k; }
    else if (t === 'Label' || t === 'CommandButton' || t === 'Frame') this.caption = aTexto(v);
    var cambio = !mismoValorForm(antes, this.valor());
    if (cambio && !sinEscribir) { if (this.diferirFuente && this.controlSource) this.fuentePendiente = true; else this.escribirControlSource(); }
    if (cambio && t === 'OptionButton' && this.estado === true) this.apagarGrupo();
    return cambio;
  },
  // Botones de opción del mismo grupo: GroupName, o mismo contenedor si no tiene
  grupo: function () {
    var self = this, lista = this.groupName ? this.form.todos() : (this.padre.hijos || []);
    return lista.filter(function (c) { return c !== self && c.tipo === 'OptionButton' && (self.groupName ? c.groupName === self.groupName : !c.groupName); });
  },
  apagarGrupo: function () { this.apagados = this.grupo().filter(function (c) { if (c.estado === true) { c.estado = false; c.escribirControlSource(); c.refrescar(); return true; } return false; }); },
  // Asignación desde VBA con sus eventos (Change, Click…)
  cambiarDesdeCodigo: function (v) {
    var cambio = this.ponerValor(v), self = this;
    this.refrescar();
    if (!cambio) return;
    var eventos = this.eventosDeCambio(), apagados = this.apagados || []; this.apagados = null;
    if (!eventos.length && !apagados.length) return;
    return new Diferido((function* () {
      for (var i = 0; i < apagados.length; i++) { yield* self.form.disparar(apagados[i], 'Change', []); }
      for (var k = 0; k < eventos.length; k++) yield* self.form.disparar(self, eventos[k], []);
    })());
  },
  eventosDeCambio: function () {
    var t = this.tipo, f = this.form, self = this, l = [];
    var si = function (e) { if (f.tieneEvento(self, e)) l.push(e); };
    if (t === 'CheckBox' || t === 'OptionButton' || t === 'ToggleButton') { si('Change'); si('Click'); }
    else if (t === 'ListBox') { si('Change'); if (!this.multiSelect) si('Click'); }
    else if (t === 'ComboBox') { si('Change'); if (this.indice >= 0) si('Click'); }
    else if (t === 'TextBox' || t === 'SpinButton' || t === 'ScrollBar' || t === 'MultiPage' || t === 'TabStrip') si('Change');
    return l;
  },
  refrescar: function () { this.form.refrescar(this); },
  agregarOyente: function (inst, nombre) { if (!this.oyentes.some(function (o) { return o.inst === inst && o.nombre === nombre; })) this.oyentes.push({ inst: inst, nombre: nombre }); },
  quitarOyente: function (inst, nombre) { this.oyentes = this.oyentes.filter(function (o) { return !(o.inst === inst && o.nombre === nombre); }); },
  porDefecto: function () { return this.valor(); },
  listaComoArreglo: function () {
    var nc = Math.max(1, this.columnCount > 0 ? this.columnCount : 1), self = this;
    nc = Math.max(nc, this.items.reduce(function (m, f) { return Math.max(m, f.length); }, 0));
    if (!this.items.length) return NULO;
    var a = new ArregloVBA([[0, this.items.length - 1], [0, nc - 1]], VACIO);
    this.items.forEach(function (f, i) { for (var j = 0; j < nc; j++) a.poner([i, j], f[j] === undefined ? NULO : f[j]); });
    return a;
  },
  obtener: function (n, a, nm, f) {
    var t = this.tipo, self = this;
    switch (n) {
      case '': case 'value': return this.valor();
      case 'name': return this.nombre;
      case 'caption': return this.caption;
      case 'text': return t === 'ListBox' ? (this.indice >= 0 ? aTexto(this.textoItem(this.indice)) : '') : t === 'TextBox' || t === 'ComboBox' ? this.texto : aTexto(this.valor());
      case 'left': return this.x; case 'top': return this.y; case 'width': return this.w; case 'height': return this.h;
      case 'visible': return this.visible; case 'enabled': return this.enabled; case 'locked': return this.locked;
      case 'tag': return this.tag; case 'tabindex': return this.tabIndex; case 'tabstop': return this.tabStop; case 'controltiptext': return this.tip;
      case 'controlsource': return this.controlSource; case 'rowsource': return this.rowSource;
      case 'backcolor': return ofColorDeHex(this.fondo); case 'forecolor': return ofColorDeHex(this.tinta); case 'bordercolor': return ofColorDeHex(this.colorBorde);
      case 'backstyle': return this.opaco ? 1 : 0; case 'borderstyle': return this.borde; case 'specialeffect': return this.efecto === undefined ? 0 : this.efecto;
      case 'font': return ofFuenteObj(this);
      case 'fontname': return this.fuente.nombre; case 'fontsize': return this.fuente.tam; case 'fontbold': return !!this.fuente.negrita; case 'fontitalic': return !!this.fuente.cursiva;
      case 'textalign': return this.alinear; case 'wordwrap': return this.wordWrap; case 'autosize': return this.autoSize; case 'multiline': return this.multiLinea;
      case 'maxlength': return this.maxLength; case 'passwordchar': return this.passwordChar;
      case 'selstart': return this.selStart; case 'sellength': return this.selLength; case 'seltext': return this.texto.substr(this.selStart, this.selLength);
      case 'textlength': return this.texto.length; case 'linecount': return this.texto.split(/\r\n|\r|\n/).length; case 'curline': return 0;
      case 'parent': return this.padre;
      case 'object': return this;
      case 'default': return this.esDefault; case 'cancel': return this.esCancel;
      case 'min': return this.min; case 'max': return this.max; case 'smallchange': return this.pequeno; case 'largechange': return this.grande; case 'orientation': return this.orientacion;
      case 'groupname': return this.groupName; case 'triplestate': return this.tripleState;
      case 'listcount': return this.items.length; case 'listindex': return t === 'MultiPage' || t === 'TabStrip' ? this.indice : this.indice;
      case 'listrows': return this.listRows; case 'columncount': return this.columnCount; case 'columnwidths': return this.columnWidths; case 'columnheads': return this.columnHeads;
      case 'boundcolumn': return this.boundColumn; case 'textcolumn': return this.textColumn; case 'multiselect': return this.multiSelect; case 'style': return this.estilo;
      case 'matchrequired': return this.matchRequired; case 'topindex': return 0; case 'matchfound': return this.indice >= 0;
      case 'list':
        if (!a.length) return this.listaComoArreglo();
        var fi = aNumero(v_(a[0])), co = a.length > 1 && a[1] !== FALTANTE ? aNumero(v_(a[1])) : 0;
        if (fi < 0 || fi >= this.items.length) throw err(381, 'No se pudo obtener la propiedad List: índice de matriz no válido');
        var cel = this.items[fi][co]; return cel === undefined ? NULO : cel;
      case 'column':
        if (!a.length) { var arr = this.listaComoArreglo(); if (arr === NULO) return NULO; var tr = new ArregloVBA([[0, arr.lim[1][1]], [0, arr.lim[0][1]]], VACIO); this.items.forEach(function (fl, i) { for (var j = 0; j <= arr.lim[1][1]; j++) tr.poner([j, i], fl[j] === undefined ? NULO : fl[j]); }); return tr; }
        var cc = aNumero(v_(a[0])), ff = a.length > 1 && a[1] !== FALTANTE ? aNumero(v_(a[1])) : this.indice;
        if (ff < 0 || ff >= this.items.length) return NULO;
        var ce = this.items[ff][cc]; return ce === undefined ? NULO : ce;
      case 'selected':
        var si = aNumero(v_(a[0])); if (si < 0 || si >= this.items.length) throw err(381);
        return this.multiSelect ? !!this.seleccion[si] : si === this.indice;
      case 'additem':
        var txt = a[0] === undefined || a[0] === FALTANTE ? '' : v_(a[0]), pos = a.length > 1 && a[1] !== FALTANTE ? aNumero(v_(a[1])) : this.items.length;
        if (this.rowSource) throw err(70, 'No se puede usar AddItem en una lista con RowSource');
        if (pos < 0 || pos > this.items.length) throw err(-2147024809, 'Índice no válido');
        this.items.splice(pos, 0, [txt]); this.seleccion.splice(pos, 0, false);
        if (this.indice >= pos) this.indice++;
        this.refrescar(); return VACIO;
      case 'removeitem':
        var ri = aNumero(v_(a[0])); if (ri < 0 || ri >= this.items.length) throw err(-2147024809, 'Índice no válido');
        this.items.splice(ri, 1); this.seleccion.splice(ri, 1);
        if (this.indice === ri) { this.indice = -1; if (t === 'ComboBox') this.texto = ''; } else if (this.indice > ri) this.indice--;
        this.refrescar(); return VACIO;
      case 'clear':
        if (this.rowSource) throw err(70, 'No se puede usar Clear en una lista con RowSource');
        if (!this.esLista()) return NO_ENCONTRADO;
        var habia = this.indice >= 0 || (t === 'ComboBox' && this.texto);
        this.items = []; this.seleccion = []; this.indice = -1; if (t === 'ComboBox') this.texto = '';
        this.refrescar(); return VACIO;
      case 'setfocus': this.form.activo = this; var h = this.form.proy.host; if (h.formularioFoco && this.form.visible) h.formularioFoco(this.form, this); return VACIO;
      case 'move':
        var nums = [0, 1, 2, 3].map(function (i) { return a[i] === undefined || a[i] === FALTANTE ? null : aNumero(v_(a[i])); });
        if (nums[0] !== null) this.x = nums[0]; if (nums[1] !== null) this.y = nums[1]; if (nums[2] !== null) this.w = nums[2]; if (nums[3] !== null) this.h = nums[3];
        this.refrescar(); return VACIO;
      case 'zorder': return VACIO;
      case 'dropdown': var hd = this.form.proy.host; if (hd.formularioDesplegar && this.form.visible) hd.formularioDesplegar(this.form, this); return VACIO;
      case 'copy': case 'cut': case 'paste': case 'redraw': case 'repaint': return VACIO;
      case 'controls': if (!this.hijos) return NO_ENCONTRADO; var clc = this.form.coleccionControles(this); return a.length ? clc.obtener('', a, nm, f) : clc;
      case 'pages': if (this.paginas && a.length) return this.paginas[aNumero(v_(a[0]))] || this.form.control(aTexto(v_(a[0]))) || NO_ENCONTRADO;
        return this.paginas ? ofColeccion('Pages', function () { return self.paginas; }, function (n2, a2) {
        if (n2 === 'add') { var nom = a2[0] !== undefined && a2[0] !== FALTANTE ? aTexto(v_(a2[0])) : 'Page' + (self.paginas.length + 1); var cap = a2[1] !== undefined && a2[1] !== FALTANTE ? aTexto(v_(a2[1])) : nom;
          var idx = a2[2] !== undefined && a2[2] !== FALTANTE ? aNumero(v_(a2[2])) : self.paginas.length; var pg = new ObjPagina(self.form, self, { nombre: nom, caption: cap, controles: [] }, idx);
          self.paginas.splice(idx, 0, pg); self.form.reindexar(); self.refrescar(); return pg; }
        if (n2 === 'remove') { var ix = typeof v_(a2[0]) === 'number' ? v_(a2[0]) : self.paginas.findIndex(function (p) { return p.nombre.toLowerCase() === aTexto(v_(a2[0])).toLowerCase(); }); self.paginas.splice(ix, 1); if (self.indice >= self.paginas.length) self.indice = self.paginas.length - 1; self.form.reindexar(); self.refrescar(); return VACIO; }
        if (n2 === 'clear') { self.paginas = []; self.indice = -1; self.form.reindexar(); self.refrescar(); return VACIO; }
        return NO_ENCONTRADO; }) : NO_ENCONTRADO;
      case 'selecteditem': return this.paginas ? this.paginas[this.indice] || null : this.pestanas ? this.objPestana(this.indice) : NO_ENCONTRADO;
      case 'tabs': if (this.pestanas && a.length) return this.objPestana(typeof v_(a[0]) === 'number' ? v_(a[0]) : this.pestanas.findIndex(function (p) { return p.nombre.toLowerCase() === aTexto(v_(a[0])).toLowerCase(); }));
        return this.pestanas ? ofColeccion('Tabs', function () { return self.pestanas.map(function (p, i) { return self.objPestana(i); }); }, function (n2, a2) {
        if (n2 === 'add') { var nom = a2[0] !== undefined && a2[0] !== FALTANTE ? aTexto(v_(a2[0])) : 'Tab' + (self.pestanas.length + 1); self.pestanas.push({ nombre: nom, caption: a2[1] !== undefined && a2[1] !== FALTANTE ? aTexto(v_(a2[1])) : nom }); self.refrescar(); return self.objPestana(self.pestanas.length - 1); }
        if (n2 === 'remove') { self.pestanas.splice(aNumero(v_(a2[0])), 1); self.refrescar(); return VACIO; }
        if (n2 === 'clear') { self.pestanas = []; self.refrescar(); return VACIO; }
        return NO_ENCONTRADO; }) : NO_ENCONTRADO;
      case 'picture': return this.imagen ? { tipoNombre: 'IPictureDisp', handle: 1, obtener: function () { return NO_ENCONTRADO; }, asignar: function () { return NO_ENCONTRADO; } } : null;
      case 'picturesizemode': return this.picSizeMode;
    }
    if (this.hijos || this.paginas) { var hc = this.form.control(n); if (hc) return hc; }
    if (n in this.extra) return this.extra[n];
    return NO_ENCONTRADO;
  },
  objPestana: function (i) {
    var self = this, p = this.pestanas[i]; if (!p) return null;
    return { tipoNombre: 'Tab', obtener: function (n) { return n === 'caption' ? p.caption : n === 'name' ? p.nombre : n === 'index' ? self.pestanas.indexOf(p) : n === 'visible' || n === 'enabled' ? true : NO_ENCONTRADO; },
      asignar: function (n, a, v) { if (n === 'caption') { p.caption = aTexto(v); self.refrescar(); return; } if (n === 'name') { p.nombre = aTexto(v); return; } if (n === 'visible' || n === 'enabled') return; return NO_ENCONTRADO; } };
  },
  asignaConArgs: function (n) { return n === 'list' || n === 'column' || n === 'selected'; },
  asignar: function (n, a, v) {
    var t = this.tipo;
    switch (n) {
      case '': case 'value': return this.cambiarDesdeCodigo(v);
      case 'text':
        if (t === 'ListBox') { var i = this.buscarItem(v); if (i === -1) throw err(380, 'Valor de propiedad no válido'); var antes = this.indice; this.indice = i; this.refrescar(); if (antes !== i) { this.escribirControlSource(); var ev = this.eventosDeCambio(), self = this; if (ev.length) return new Diferido((function* () { for (var k = 0; k < ev.length; k++) yield* self.form.disparar(self, ev[k], []); })()); } return; }
        return this.cambiarDesdeCodigo(v);
      case 'caption': this.caption = aTexto(v); break;
      case 'name': var nuevo = aTexto(v); if (this.dinamico || !this.form.visible) { this.nombre = nuevo; this.form.reindexar(); } return;
      case 'left': this.x = aNumero(v); break; case 'top': this.y = aNumero(v); break;
      case 'width': this.w = Math.max(0, aNumero(v)); break; case 'height': this.h = Math.max(0, aNumero(v)); break;
      case 'visible': this.visible = aBooleano(v); break; case 'enabled': this.enabled = aBooleano(v); break; case 'locked': this.locked = aBooleano(v); break;
      case 'tag': this.tag = aTexto(v); return; case 'tabindex': this.tabIndex = aNumero(v); return; case 'tabstop': this.tabStop = aBooleano(v); return; case 'controltiptext': this.tip = aTexto(v); break;
      case 'controlsource': this.controlSource = aTexto(v); if (this.controlSource) this.leerControlSource(); break;
      case 'rowsource': this.rowSource = aTexto(v); if (this.rowSource) this.leerRowSource(); else { this.items = []; this.seleccion = []; } this.indice = t === 'ComboBox' ? this.buscarItem(this.texto) : -1; break;
      case 'backcolor': this.fondo = colorVBAaHex(aNumero(v)); break; case 'forecolor': this.tinta = colorVBAaHex(aNumero(v)); break; case 'bordercolor': this.colorBorde = colorVBAaHex(aNumero(v)); break;
      case 'backstyle': this.opaco = aNumero(v) !== 0; break; case 'borderstyle': this.borde = aNumero(v); break; case 'specialeffect': this.efecto = aNumero(v); break;
      case 'fontname': this.fuente.nombre = aTexto(v); break; case 'fontsize': this.fuente.tam = aNumero(v); break; case 'fontbold': this.fuente.negrita = aBooleano(v); break; case 'fontitalic': this.fuente.cursiva = aBooleano(v); break;
      case 'textalign': this.alinear = aNumero(v); break; case 'wordwrap': this.wordWrap = aBooleano(v); break; case 'autosize': this.autoSize = aBooleano(v); break; case 'multiline': this.multiLinea = aBooleano(v); break;
      case 'maxlength': this.maxLength = aNumero(v); break; case 'passwordchar': this.passwordChar = aTexto(v).slice(0, 1); break;
      case 'selstart': this.selStart = Math.max(0, Math.min(this.texto.length, aNumero(v))); this.selLength = 0; this.selCambio = true; this.refrescar(); return; case 'sellength': this.selLength = Math.max(0, Math.min(this.texto.length - this.selStart, aNumero(v))); this.selCambio = true; this.refrescar(); return;
      case 'seltext': var s = aTexto(v); return this.cambiarDesdeCodigo(this.texto.slice(0, this.selStart) + s + this.texto.slice(this.selStart + this.selLength));
      case 'default': this.esDefault = aBooleano(v); if (this.esDefault) { var me = this; this.form.todos().forEach(function (c) { if (c !== me) c.esDefault = false; }); } return;
      case 'cancel': this.esCancel = aBooleano(v); return;
      case 'min': this.min = aNumero(v); if (this.numero < Math.min(this.min, this.max)) this.numero = Math.min(this.min, this.max); break;
      case 'max': this.max = aNumero(v); if (this.numero > Math.max(this.min, this.max)) this.numero = Math.max(this.min, this.max); break;
      case 'smallchange': this.pequeno = aNumero(v); return; case 'largechange': this.grande = aNumero(v); return; case 'orientation': this.orientacion = aNumero(v); break;
      case 'groupname': this.groupName = aTexto(v); return; case 'triplestate': this.tripleState = aBooleano(v); return;
      case 'listindex':
        var li = aNumero(v);
        if (t === 'MultiPage' || t === 'TabStrip') return this.cambiarDesdeCodigo(li);
        if (li < -1 || li >= this.items.length) throw err(380, 'No se pudo establecer ListIndex: valor no válido');
        if (li === this.indice) return;
        this.indice = li; if (t === 'ComboBox') this.texto = li >= 0 ? aTexto(this.textoItem(li)) : '';
        this.escribirControlSource(); this.refrescar();
        var evs = this.eventosDeCambio(), yo = this; if (t === 'ListBox' && li >= 0 && evs.indexOf('Click') === -1 && this.form.tieneEvento(this, 'Click')) evs.push('Click');
        if (evs.length) return new Diferido((function* () { for (var k = 0; k < evs.length; k++) yield* yo.form.disparar(yo, evs[k], []); })());
        return;
      case 'listrows': this.listRows = aNumero(v); return; case 'columncount': this.columnCount = aNumero(v); break; case 'columnwidths': this.columnWidths = aTexto(v); break;
      case 'columnheads': this.columnHeads = aBooleano(v); break; case 'boundcolumn': this.boundColumn = aNumero(v); return; case 'textcolumn': this.textColumn = aNumero(v); return;
      case 'multiselect': this.multiSelect = aNumero(v); this.seleccion = this.items.map(function () { return false; }); break;
      case 'style': this.estilo = aNumero(v); break; case 'matchrequired': this.matchRequired = aBooleano(v); return; case 'topindex': return;
      case 'list':
        if (!a.length) {
          var val = v, filas = [];
          if (val instanceof ArregloVBA) { if (val.lim.length === 1) val.datos.forEach(function (x) { filas.push([x]); }); else { var nc = val.lim[1][1] - val.lim[1][0] + 1; for (var q = 0; q < val.datos.length; q += nc) filas.push(val.datos.slice(q, q + nc)); } }
          else if (val !== VACIO && val !== NULO) filas.push([val]);
          if (this.rowSource) this.rowSource = '';
          this.items = filas; this.seleccion = filas.map(function () { return false; }); this.indice = t === 'ComboBox' ? this.buscarItem(this.texto) : -1;
          if (filas.length && filas[0].length > this.columnCount && this.columnCount >= 1) {}
          break;
        }
        var fi = aNumero(v_(a[0])), co = a.length > 1 && a[1] !== FALTANTE ? aNumero(v_(a[1])) : 0;
        if (fi < 0 || fi >= this.items.length) throw err(381, 'No se pudo establecer la propiedad List: índice de matriz no válido');
        this.items[fi][co] = v; break;
      case 'column':
        var cc = aNumero(v_(a[0])), ff = a.length > 1 ? aNumero(v_(a[1])) : this.indice;
        if (ff < 0 || ff >= this.items.length) throw err(381); this.items[ff][cc] = v; break;
      case 'selected':
        var si = aNumero(v_(a[0])); if (si < 0 || si >= this.items.length) throw err(381);
        if (this.multiSelect) { var nv = aBooleano(v); if (!!this.seleccion[si] === nv) return; this.seleccion[si] = nv; this.refrescar(); if (this.form.tieneEvento(this, 'Change')) { var y2 = this; return new Diferido(y2.form.disparar(y2, 'Change', [])); } return; }
        return this.asignar('listindex', [], aBooleano(v) ? si : (si === this.indice ? -1 : this.indice));
      case 'picture': if (v === null || v === VACIO) this.imagen = ''; break;
      case 'picturesizemode': this.picSizeMode = aNumero(v); break;
      default:
        if (this.hijos || this.paginas) { var hc = this.form.control(n); if (hc) return hc.asignar('', a, v); }
        if (/^(accelerator|mousepointer|mouseicon|picturealignment|pictureposition|picturetiling|takefocusonclick|enterkeybehavior|tabkeybehavior|enterfieldbehavior|autotab|autowordselect|selectionmargin|hideselection|integralheight|liststyle|listwidth|matchentry|showdropbuttonwhen|dropbuttonstyle|scrollbars|delay|proportionalthumb|helpcontextid|imemode|dragbehavior|righttoleft|tabstyle|taborientation|multirow|tabfixedwidth|tabfixedheight|scrollheight|scrollwidth|scrolltop|scrollleft|keepscrollbarsvisible|zoom|cycle)$/.test(n)) { this.extra[n] = v; return; }
        return NO_ENCONTRADO;
    }
    this.refrescar();
  }
};
function mismoValorForm(a, b) { if (a === b) return true; if (typeof a === 'number' && typeof b === 'number') return a === b; return aTexto(a === NULO ? '' : a) === aTexto(b === NULO ? '' : b) && (a === NULO) === (b === NULO) && typeof a === typeof b; }

// Una página de un MultiPage
function ObjPagina(form, mp, p, i) {
  this.form = form; this.padre = mp; this.tipoNombre = 'Page'; this.tipo = 'Page'; this.nombre = p.nombre || 'Page' + (i + 1); this.caption = p.caption === undefined ? this.nombre : p.caption;
  this.tag = p.tag || ''; this.tip = p.tip || ''; this.visible = true; this.enabled = true; this.fondo = p.fondo || ''; this.oyentes = []; this.extra = {};
  var self = this; this.hijos = (p.controles || []).map(function (c) { return new ObjControl(form, self, c); });
}
ObjPagina.prototype = {
  refrescar: function () { this.form.refrescar(this.padre); },
  obtener: function (n, a) {
    switch (n) {
      case 'caption': case '': return this.caption; case 'name': return this.nombre; case 'tag': return this.tag; case 'visible': return this.visible; case 'enabled': return this.enabled;
      case 'index': return this.padre.paginas.indexOf(this); case 'controltiptext': return this.tip; case 'parent': return this.padre;
      case 'controls': var clp = this.form.coleccionControles(this); return a && a.length ? clp.obtener('', a) : clp;
      case 'setfocus': return VACIO;
    }
    var c = this.form.control(n); if (c) return c;
    return n in this.extra ? this.extra[n] : NO_ENCONTRADO;
  },
  asignar: function (n, a, v) {
    switch (n) {
      case 'caption': case '': this.caption = aTexto(v); break; case 'name': this.nombre = aTexto(v); this.form.reindexar(); return; case 'tag': this.tag = aTexto(v); return;
      case 'visible': this.visible = aBooleano(v); break; case 'enabled': this.enabled = aBooleano(v); break; case 'controltiptext': this.tip = aTexto(v); return;
      case 'index': var l = this.padre.paginas, i = l.indexOf(this); l.splice(i, 1); l.splice(Math.max(0, Math.min(l.length, aNumero(v))), 0, this); break;
      default: if (/^(picture|picturesizemode|scrollbars|scrollheight|scrollwidth|transitioneffect|transitionperiod|accelerator|zoom)$/.test(n)) { this.extra[n] = v; return; } return NO_ENCONTRADO;
    }
    this.refrescar();
  },
  porDefecto: function () { return this.caption; }
};

// ── Proyecto: instancias de formularios ──
Proyecto.prototype.crearFormulario = function* (clase) {
  var inst = this.crearInstancia(clase.info), obj = new ObjFormulario(this, inst, clase.info.formulario);
  this.iniciarVariablesModulo(inst, false);
  this.formulariosVivos.push(obj);
  yield* obj.cargar();
  return obj;
};
// La instancia por defecto (UserForm1.Show sin New) se crea al primer uso y se olvida al descargarse
Proyecto.prototype.formularioPredeterminado = function* (n) {
  var c = this.clases[n];
  if (!this.predeterminados[n] || !this.predeterminados[n].cargado) {
    this.predeterminados[n] = null;
    var obj = yield* this.crearFormulario(c);
    if (obj.cargado) this.predeterminados[n] = obj;
    return obj;
  }
  return this.predeterminados[n];
};
Proyecto.prototype.olvidarFormulario = function (obj) {
  for (var k in this.predeterminados) if (this.predeterminados[k] === obj) this.predeterminados[k] = null;
  this.formulariosVivos = this.formulariosVivos.filter(function (x) { return x !== obj; });
};
Proyecto.prototype.formulariosAbiertos = function () { return this.formulariosVivos.filter(function (f) { return f.visible; }); };
Proyecto.prototype.cerrarFormularios = function () {
  this.formulariosVivos.slice().forEach(function (f) { f.ocultar(); f.cargado = false; var h = f.proy.host; if (h.formularioDescargar) h.formularioDescargar(f); });
  this.formulariosVivos = []; for (var k in this.predeterminados) this.predeterminados[k] = null;
};
// Corre un evento que llega desde la ventana (clic, tecla…) aunque otra macro esté esperando en un Show modal
Proyecto.prototype.correrEvento = function (gen) {
  var interp = this.interprete, self = this, guardado = { prof: interp.profundidad, pasos: interp.pasos };
  interp.profundidad = 0; interp.cancelado = false;
  if (this.host.inicioMacro) this.host.inicioMacro('evento');
  var envuelto = (function* () {
    try { return yield* gen; }
    catch (e) { if (e instanceof FinPrograma) { self.cerrarFormularios(); return VACIO; } throw e; }
  })();
  var p = correrHibrido(envuelto), sinc = p.sincrono;
  interp.profundidad = guardado.prof;
  var fin = function () { if (interp.bufferDebug) { if (self.host.imprimir) self.host.imprimir(interp.bufferDebug.replace(/\s+$/, '')); interp.bufferDebug = ''; } };
  var q = p.then(function (r) { fin(); if (self.host.finMacro) self.host.finMacro(null); return r; }, function (e) {
    fin(); var ev = e instanceof Cancelado ? e : aErrorVBA(e);
    if (self.host.finMacro) self.host.finMacro(ev);
    if (self.host.errorEvento) self.host.errorEvento(ev);
    throw ev;
  });
  q.sincrono = sinc; // { listo, valor, error }: si el evento terminó sin esperar (sirve para anular teclas al instante)
  return q;
};
// Como correrAsincrono, pero anota si el generador terminó de una vez, sin pausas ni esperas
function correrHibrido(gen) {
  var estado = { listo: false, valor: undefined, error: undefined }, sincrono = true;
  var promesa = new Promise(function (resolver, rechazar) {
    function paso(entrada, esError) {
      var r;
      try {
        while (true) {
          r = esError ? gen.throw(entrada) : gen.next(entrada);
          esError = false; entrada = undefined;
          if (r.done) { if (sincrono) { estado.listo = true; estado.valor = r.value; } resolver(r.value); return; }
          if (r.value === PAUSA) { setTimeout(function () { paso(undefined); }, 0); return; }
          if (r.value instanceof Espera) { Promise.resolve(r.value.promesa).then(function (x) { paso(x); }, function (e) { paso(e, true); }); return; }
        }
      } catch (e) { if (sincrono) { estado.listo = true; estado.error = e; } rechazar(e); }
    }
    paso(undefined);
  });
  sincrono = false;
  promesa.sincrono = estado;
  return promesa;
}

// ── 13-formularios-escribir.js ──
// ════════════════════════════════════════════════════════════════
// 13) ESCRIBIR EL DISEÑO DE UN FORMULARIO (UserForm) PARA EXCEL
// Lo contrario de la lectura de 12-formularios.js: del modelo en puntos a
// los flujos de [MS-OFORMS] (\x01CompObj, \x03VBFrame, f, o, x, iNN/…).
// Un formulario importado que no se tocó se guarda con sus bytes originales.
// ════════════════════════════════════════════════════════════════
var OF_COMPOBJ = {
  form: '0100feff030a0000ffffffff00000000000000000000000000000000190000004d6963726f736f667420466f726d7320322e3020466f726d0010000000456d626564646564204f626a6563740000000000f439b271000000000000000000000000',
  frame: '0100feff030a0000ffffffff2020186e60f4ce119bcd00aa00608e011a0000004d6963726f736f667420466f726d7320322e30204672616d650010000000456d626564646564204f626a656374000e000000466f726d732e4672616d652e3100f439b271000000000000000000000000',
  multipage: '0100feff030a0000ffffffff7013e3467a3fce11bed600aa00611080190000004d6963726f736f667420466f726d7320322e3020466f726d0010000000456d626564646564204f626a6563740012000000466f726d732e4d756c7469506167652e3100f439b271000000000000000000000000',
  page: '0100feff030a0000fffffffff0692ac6dc16ce119e9800aa00574a4f190000004d6963726f736f667420466f726d7320322e3020466f726d0010000000456d626564646564204f626a656374000d000000466f726d732e466f726d2e3100f439b271000000000000000000000000'
};
function ofDeHex(h) { var o = new Uint8Array(h.length / 2); for (var i = 0; i < o.length; i++) o[i] = parseInt(h.substr(i * 2, 2), 16); return o; }
function ofHexABytes(h) { return Array.prototype.slice.call(ofDeHex(h)); }
var PT_HIMETRIC = 2540 / 72;
function ofHim(pt) { return Math.round((+pt || 0) * PT_HIMETRIC); }
// Texto: 1 byte por carácter si entra en Windows-1252; si no, UTF-16
function ofCodificar(s) {
  s = String(s == null ? '' : s);
  var b = bytes1252(s), vuelta = decodificarTexto(Uint8Array.from(b), 1252);
  if (vuelta === s) return { bytes: b, comprimido: true };
  return { bytes: bytesUTF16(s), comprimido: false };
}
// Bloque [MS-OFORMS]: cabecera, máscara, DataBlock, ExtraDataBlock y lo que va en el flujo (fuentes y fotos)
function ofEscribirBloque(defs, props, opciones) {
  opciones = opciones || {};
  var m0 = 0, m1 = 0, datos = [], extra = [], flujo = [];
  var alinear = function (n) { while (datos.length % n) datos.push(0); };
  defs.forEach(function (d) {
    var v = props[d[1]], t = d[2];
    if (v === undefined || v === null || v === false) return;
    if ((t === 'str') && v === '' && !opciones.vacios) return;
    if (d[0] < 32) m0 |= (1 << d[0]); else m1 |= (1 << (d[0] - 32));
    if (t === 'bool') return;
    if (t === 'par' || t === 'guid') { extra.push([t, v]); return; }
    if (t === 'u8') { datos.push(v & 255); return; }
    if (t === 'u16' || t === 'i16') { alinear(2); datos.push.apply(datos, u16(v & 0xFFFF)); return; }
    if (t === 'pic' || t === 'font') { alinear(2); datos.push(0xFF, 0xFF); flujo.push([t, v]); return; }
    alinear(4);
    if (t === 'str') { var c = ofCodificar(v); datos.push.apply(datos, u32((c.bytes.length | (c.comprimido ? 0x80000000 : 0)) >>> 0)); extra.push(['str', c.bytes]); return; }
    if (t === 'strarr') {
      var lista = (v || []).map(ofCodificar), total = 0;
      lista.forEach(function (c) { total += 4 + c.bytes.length + ((4 - c.bytes.length % 4) % 4); });
      datos.push.apply(datos, u32(total)); extra.push(['strarr', lista]); return;
    }
    datos.push.apply(datos, u32(v >>> 0));
  });
  alinear(4);
  var mascara = u32(m0 >>> 0).concat(opciones.mascara64 ? u32(m1 >>> 0) : []);
  var cuerpo = datos;
  var rellenar = function () { while ((cuerpo.length) % 4) cuerpo.push(0); };
  extra.forEach(function (e) {
    if (e[0] === 'par') { cuerpo.push.apply(cuerpo, u32(e[1][0] | 0).concat(u32(e[1][1] | 0))); return; }
    if (e[0] === 'guid') { cuerpo.push.apply(cuerpo, ofHexABytes(e[1])); return; }
    if (e[0] === 'str') { cuerpo.push.apply(cuerpo, e[1]); rellenar(); return; }
    e[1].forEach(function (c) { cuerpo.push.apply(cuerpo, u32((c.bytes.length | (c.comprimido ? 0x80000000 : 0)) >>> 0)); cuerpo.push.apply(cuerpo, c.bytes); rellenar(); });
  });
  var cb = mascara.length + cuerpo.length;
  var out = [0, opciones.mayor === undefined ? 2 : opciones.mayor].concat(u16(cb), mascara, cuerpo);
  flujo.forEach(function (f) {
    if (f[0] === 'font') {
      var fu = f[1], nom = bytes1252(fu.nombre || 'Tahoma').slice(0, 255), fl = (fu.cursiva ? 2 : 0) | (fu.subrayado ? 4 : 0) | (fu.tachado ? 8 : 0);
      out = out.concat(ofHexABytes(OF_GUID_STDFONT), [1], u16(fu.charset || 0), [fl], u16(fu.negrita ? 700 : 400), u32(Math.round((fu.tam || 8.25) * 10000)), [nom.length], nom);
    } else {
      var pb = f[1];
      out = out.concat(ofHexABytes(OF_GUID_STDPIC), [0x6C, 0x74, 0, 0], u32(pb.length), Array.prototype.slice.call(pb));
    }
  });
  return out;
}
// Foto: solo formatos que MSForms sabe abrir (BMP, GIF, JPG)
function ofBytesDeImagen(url) {
  var m = /^data:image\/(bmp|gif|jpe?g|x-ms-bmp);base64,(.*)$/i.exec(String(url || ''));
  return m ? ofDeBase64(m[2]) : null;
}
// Color del modelo (#rrggbb) → OLE_COLOR. Si coincide con el color del sistema que corresponde, se guarda como tal
// (así sigue el tema de Windows); si es el valor por defecto del control, no se guarda.
function ofColorNum(hex, porDefecto, alternativas) {
  if (!hex) return undefined;
  var h = String(hex).toLowerCase(), n = ofColorDeHex(h); if (n === null) return undefined;
  if (porDefecto !== undefined && ofColor(porDefecto) === h) return undefined;
  var sis = (alternativas || []).concat([0x8000000F, 0x80000012, 0x80000005, 0x80000008]);
  for (var i = 0; i < sis.length; i++) if (ofColor(sis[i]) === h) return sis[i] >>> 0;
  return n;
}
function ofTextProps(c, porDefectoAlinear) {
  var fu = c.fuente || { nombre: 'Tahoma', tam: 8.25 }, ef = (fu.negrita ? 1 : 0) | (fu.cursiva ? 2 : 0) | (fu.subrayado ? 4 : 0) | (fu.tachado ? 8 : 0);
  var p = { name: fu.nombre || 'Tahoma', effects: ef || undefined, height: Math.round((fu.tam || 8.25) * 20), charset: fu.charset || 0, pitch: 2 };
  if (c.alinear && c.alinear !== porDefectoAlinear) p.align = c.alinear;
  if (fu.negrita) p.weight = 700;
  return ofEscribirBloque(OF_TEXTO, p, { mayor: 2 });
}
// Lo que va en el flujo "o" para un control (sin contenedor propio)
function ofDatosControl(c) {
  var t = c.tipo, def = ofColoresPorDefecto(t), base = {};
  var size = [ofHim(c.w), ofHim(c.h)];
  var flagsBase = function (porDefecto) {
    var fl = c.flags !== undefined ? c.flags : porDefecto;
    fl = c.enabled === false ? fl & ~2 : fl | 2; fl = c.locked ? fl | 4 : fl & ~4; fl = c.opaco === false ? fl & ~8 : fl | 8;
    fl = c.wordWrap ? fl | 0x800000 : fl & ~0x800000; fl = c.autoSize ? fl | 0x10000000 : fl & ~0x10000000;
    return fl >>> 0;
  };
  var pic = ofBytesDeImagen(c.imagen);
  if (t === 'CommandButton') {
    var fb = flagsBase(0x1B);
    base = { fore: ofColorNum(c.tinta, def.fore), back: ofColorNum(c.fondo, def.back), flags: fb === 0x1B ? undefined : fb, caption: c.caption || undefined, size: size, picture: pic };
    return ofEscribirBloque(OF_BOTON, base).concat(ofTextProps(c, 2));
  }
  if (t === 'Label') {
    var fl = flagsBase(0x0080001B);
    base = { fore: ofColorNum(c.tinta, def.fore), back: ofColorNum(c.fondo, def.back), flags: fl === 0x0080001B ? undefined : fl, caption: c.caption || undefined, size: size,
      borderColor: c.colorBorde && c.colorBorde !== '#000000' ? ofColorDeHex(c.colorBorde) : undefined, borderStyle: c.borde || undefined, effect: c.efecto || undefined, picture: pic };
    return ofEscribirBloque(OF_ETIQUETA, base).concat(ofTextProps(c, 1));
  }
  if (t === 'SpinButton' || t === 'ScrollBar') {
    base = { fore: ofColorNum(c.tinta, def.fore), back: ofColorNum(c.fondo, def.back), size: size, min: c.min ? c.min : undefined, max: c.max === undefined || c.max === 100 ? undefined : c.max,
      pos: c.valor ? +c.valor : undefined, small: c.pequeno && c.pequeno !== 1 ? c.pequeno : undefined, orientation: c.orientacion !== undefined && c.orientacion !== -1 ? c.orientacion : undefined };
    if (c.enabled === false) base.flags = 0x19;
    if (t === 'ScrollBar') { base.large = c.grande && c.grande !== 1 ? c.grande : undefined; return ofEscribirBloque(OF_BARRA, base); }
    return ofEscribirBloque(OF_GIRO, base);
  }
  if (t === 'Image') {
    base = { size: size, picture: pic, picSizeMode: c.picSizeMode || undefined, back: ofColorNum(c.fondo, 0x8000000F), borderStyle: c.borde === 0 ? 0 : undefined, effect: c.efecto || undefined };
    if (base.borderStyle === 0) base.borderStyle = undefined;
    return ofEscribirBloque(OF_IMAGEN, base);
  }
  if (t === 'TabStrip') return ofDatosPestanas(c.pestanasTitulos || [], +c.valor || 0, size).concat(ofTextProps(c, 1));
  if (OF_MORPH_ESTILO[t]) {
    var flm = flagsBase(0x2C80081B);
    if (t === 'TextBox') flm = c.multiLinea ? flm | 0x80000000 : flm & ~0x80000000;
    var estilo = t === 'ComboBox' && c.estilo === 2 ? 7 : OF_MORPH_ESTILO[t];
    var boton = /^(CheckBox|OptionButton|ToggleButton)$/.test(t) ? [0x8000000F, 0x80000012] : [0x80000005, 0x80000008];
    base = { flags: flm >>> 0 === 0x2C80081B ? undefined : flm >>> 0, back: ofColorNum(c.fondo, def.back, boton.slice(0, 1)), fore: ofColorNum(c.tinta, def.fore, boton.slice(1)), maxLength: c.maxLength || undefined,
      borderStyle: c.borde || undefined, display: t === 'TextBox' ? undefined : estilo, size: size, passwordChar: c.passwordChar ? c.passwordChar.charCodeAt(0) : undefined,
      boundColumn: c.boundColumn !== undefined && c.boundColumn !== 1 ? c.boundColumn : undefined, columnCount: c.columnCount !== undefined && c.columnCount !== 1 ? c.columnCount : undefined,
      listRows: c.listRows && c.listRows !== 8 ? c.listRows : undefined, matchEntry: c.matchEntry, multiSelect: c.multiSelect || undefined,
      value: c.valor !== undefined && c.valor !== '' ? String(c.valor) : undefined, caption: /^(CheckBox|OptionButton|ToggleButton)$/.test(t) && c.caption ? c.caption : undefined,
      borderColor: c.colorBorde && c.colorBorde !== '#000000' ? ofColorDeHex(c.colorBorde) : undefined, effect: c.efecto !== undefined && c.efecto !== 2 ? c.efecto : undefined,
      showDrop: t === 'ComboBox' ? 2 : undefined, picture: pic, reservado: true, groupName: c.groupName || undefined };
    return ofEscribirBloque(OF_MORPH, base, { mascara64: true }).concat(ofTextProps(c, 1));
  }
  return null;
}
function ofDatosPestanas(titulos, indice, size) {
  var n = titulos.length, vacios = titulos.map(function () { return ''; });
  return ofEscribirBloque(OF_PESTANAS, { listIndex: indice || undefined, size: size, items: titulos, tips: vacios, names: titulos.map(function (x, i) { return 'Tab' + (i + 1); }),
    newVersion: true, tabsAllocated: n, tags: vacios, tabData: n, accels: vacios }, { vacios: true });
}
// Escribe un contenedor (formulario, marco o página) y sus hijos. Devuelve { f, o } y agrega subalmacenes en "archivos"
function ofEscribirContenedor(cont, ruta, archivos, ids, avisos) {
  var sitios = [], o = [];
  (cont.controles || []).forEach(function (c, i) {
    var id = ids.n++, t = c.tipo, clsid = OF_CLSID_DE[t];
    if (clsid === undefined) { avisos.push('El control «' + c.nombre + '» no se pudo guardar (tipo desconocido).'); return; }
    var bits = (c.tabStop === false ? 0 : 1) | (c.visible === false ? 0 : 2) | (c.esDefault ? 4 : 0) | (c.esCancel ? 8 : 0) | 0x20;
    var sitio = { name: c.nombre, tag: c.tag || undefined, id: id, tabIndex: c.tabIndex >= 0 ? c.tabIndex : i, clsid: clsid, pos: [ofHim(c.x), ofHim(c.y)],
      groupId: c.groupId || undefined, tip: c.tip || undefined, controlSource: c.controlSource || undefined, rowSource: c.rowSource || undefined };
    if (t === 'Frame' || t === 'MultiPage') {
      bits |= 0x40000;
      var sub = ruta + 'i' + (id < 10 ? '0' : '') + id + '/';
      if (t === 'Frame') {
        archivos[sub + '\u0001CompObj'] = ofDeHex(OF_COMPOBJ.frame);
        var fr = ofEscribirContenedor({ controles: c.controles || [] }, sub, archivos, ids, avisos);
        archivos[sub + 'f'] = Uint8Array.from(ofFormControl(c, fr, { caption: c.caption, effect: c.efecto === undefined ? 3 : c.efecto, borderStyle: c.borde || undefined,
          borderColor: c.colorBorde && c.colorBorde !== '#000000' ? ofColorDeHex(c.colorBorde) : undefined }));
        archivos[sub + 'o'] = Uint8Array.from(fr.o);
      } else ofEscribirMultiPage(c, sub, archivos, ids, avisos);
    } else {
      var d = ofDatosControl(c);
      if (!d) { avisos.push('El control «' + c.nombre + '» no se pudo guardar.'); return; }
      bits |= 0x10; sitio.streamSize = d.length; o = o.concat(d);
    }
    sitio.bits = bits === 0x33 ? undefined : bits;
    sitios.push(sitio);
  });
  return { sitios: sitios, o: o };
}
// FormControl (flujo "f"): propiedades del contenedor + lista de sitios
function ofFormControl(c, r, extra) {
  var props = { back: ofColorNum(c.fondo, 0x8000000F), fore: ofColorNum(c.tinta, 0x80000012), nextId: undefined, flags: (c.enabled === false ? 0x8000 : 0x8004),
    size: [ofHim(c.w !== undefined ? c.w : c.ancho), ofHim(c.h !== undefined ? c.h : c.alto)], logicalSize: [0, 0], font: c.fuente || { nombre: 'Tahoma', tam: 8.25 },
    picture: ofBytesDeImagen(c.imagen), zoom: c.zoom && c.zoom !== 100 ? c.zoom : undefined, drawBuffer: 32000 };
  Object.keys(extra || {}).forEach(function (k) { props[k] = extra[k]; });
  props.nextId = (r.maxId || 0) + 1;
  var cab = ofEscribirBloque(OF_FORM, props, { mayor: 4 });
  var tipos = [], n = r.sitios.length;
  while (n > 0) { var k = Math.min(n, 127); if (k === 1) tipos.push(0, 1); else tipos.push(0, 0x80 | k, 1); n -= k; }
  while (tipos.length % 4) tipos.push(0);
  var cuerpo = tipos.slice();
  r.sitios.forEach(function (s) { cuerpo = cuerpo.concat(ofEscribirBloque(OF_SITIO, s, { mayor: 0 })); });
  return cab.concat(u32(r.sitios.length), u32(cuerpo.length), cuerpo);
}
function ofEscribirMultiPage(c, sub, archivos, ids, avisos) {
  archivos[sub + '\u0001CompObj'] = ofDeHex(OF_COMPOBJ.multipage);
  var paginas = c.paginas || [], idTabs = ids.n++, sitios = [], idsPag = [];
  var hTabs = ((c.fuente && c.fuente.tam) || 8.25) * 1.25 + 8;
  sitios.push({ id: idTabs, tabIndex: paginas.length, clsid: 18, pos: [0, 0], streamSize: 0 });
  paginas.forEach(function (p, i) {
    var id = ids.n++, ps = sub + 'i' + (id < 10 ? '0' : '') + id + '/';
    idsPag.push(id);
    archivos[ps + '\u0001CompObj'] = ofDeHex(OF_COMPOBJ.page);
    var r = ofEscribirContenedor({ controles: p.controles || [] }, ps, archivos, ids, avisos);
    archivos[ps + 'f'] = Uint8Array.from(ofFormControl({ fondo: p.fondo, tinta: p.tinta, fuente: c.fuente, w: Math.max(0, c.w - 4), h: Math.max(0, c.h - hTabs - 4) }, r));
    archivos[ps + 'o'] = Uint8Array.from(r.o);
    sitios.push({ name: p.nombre, tag: p.tag || undefined, id: id, tabIndex: i, clsid: 7, pos: [ofHim(1.5), ofHim(hTabs)], tip: p.tip || undefined, bits: 0x40023 });
  });
  var tabs = ofDatosPestanas(paginas.map(function (p) { return p.caption; }), +c.valor || 0, [ofHim(c.w), ofHim(c.h)]).concat(ofTextProps(c, 1));
  sitios[0].streamSize = tabs.length;
  archivos[sub + 'f'] = Uint8Array.from(ofFormControl(c, { sitios: sitios, maxId: ids.n }, {}));
  archivos[sub + 'o'] = Uint8Array.from(tabs);
  var x = [];
  paginas.forEach(function () { x = x.concat([0, 2], u16(4), u32(0)); });
  x = x.concat([0, 2], u16(12), u32(6), u32(paginas.length), u32(idTabs));
  idsPag.forEach(function (id) { x = x.concat(u32(id)); });
  archivos[sub + 'x'] = Uint8Array.from(x);
}
function ofTextoVBFrame(nombre, d) {
  var cap = String(d.caption == null ? nombre : d.caption).replace(/"/g, '""');
  var pos = d.inicio === undefined ? 1 : d.inicio, nombres = { 0: 'Manual', 1: 'CenterOwner', 2: 'CenterScreen', 3: 'Windows Default' };
  return 'VERSION 5.00\r\nBegin {C62A69F0-16DC-11CE-9E98-00AA00574A4F} ' + nombre + ' \r\n   Caption         =   "' + cap + '"\r\n' +
    '   ClientHeight    =   ' + Math.round((d.alto || 150) * 20) + '\r\n   ClientLeft      =   120\r\n   ClientTop       =   465\r\n' +
    '   ClientWidth     =   ' + Math.round((d.ancho || 228) * 20) + '\r\n   StartUpPosition =   ' + pos + "  '" + (nombres[pos] || 'CenterOwner') + '\r\n   TypeInfoVer     =   1\r\nEnd\r\n';
}
// formulario: { diseno, crudo?, editado? } → { 'ruta relativa': Uint8Array }
function escribirFormulario(nombre, formulario, avisos) {
  avisos = avisos || [];
  if (formulario && formulario.crudo && formulario.crudo.f && !formulario.editado) {
    var out0 = {}; Object.keys(formulario.crudo).forEach(function (k) { out0[k] = ofDeBase64(formulario.crudo[k]); });
    return out0;
  }
  var d = (formulario && formulario.diseno) || { caption: nombre, ancho: 228, alto: 150, controles: [] };
  var archivos = {}, ids = { n: 1 };
  archivos['\u0001CompObj'] = ofDeHex(OF_COMPOBJ.form);
  archivos['\u0003VBFrame'] = Uint8Array.from(bytes1252(ofTextoVBFrame(nombre, d)));
  var r = ofEscribirContenedor(d, '', archivos, ids, avisos);
  r.maxId = ids.n;
  archivos['f'] = Uint8Array.from(ofFormControl({ fondo: d.fondo, tinta: d.tinta, fuente: d.fuente, imagen: d.imagen, ancho: d.ancho || 228, alto: d.alto || 150, zoom: d.zoom }, r));
  archivos['o'] = Uint8Array.from(r.o);
  return archivos;
}

// ── 14-eventos.js ──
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

return {
  version: '1.0.0',
  CONFIG: CONFIG,
  extraerVBAdeCFB: extraerVBAdeCFB,
  descomprimirOVBA: descomprimirOVBA,
  comprimirOVBA: comprimirOVBA,
  crearVbaProjectBin: crearVbaProjectBin,
  crearProyecto: function (opciones) { return new Proyecto(opciones); },
  // Vista sin código de un formulario (para el diseñador): mismo modelo que en ejecución
  escribirFormulario: escribirFormulario,
  leerDisenoFormulario: leerDisenoFormulario,
  vistaFormulario: function (nombre, diseno) { return new ObjFormulario({ host: {} }, { info: { nombre: nombre } }, diseno); },
  parsearModulo: parsearModulo,
  ErrorVBA: ErrorVBA,
  valores: { VACIO: VACIO, NULO: NULO, FALTANTE: FALTANTE, Fecha: Fecha, ArregloVBA: ArregloVBA, ErrorCelda: ErrorCelda, arreglo2D: arreglo2D,
    filasDeArreglo: function (x) { if (x.lim.length === 1) return [x.datos.slice()]; if (x.lim.length !== 2) return [[]]; var nc = x.lim[1][1] - x.lim[1][0] + 1, f = []; for (var i = 0; i < x.datos.length; i += nc) f.push(x.datos.slice(i, i + nc)); return f; }, aTexto: aTexto, aNumero: aNumero, deHost: deHost, aHost: aHost, esObjeto: esObjeto, v_: v_ },
  Rango: Rango,
  r1c1AA1: r1c1AA1,
  a1AR1C1: a1AR1C1,
  formatVBA: formatVBA
};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = MotorVBA;

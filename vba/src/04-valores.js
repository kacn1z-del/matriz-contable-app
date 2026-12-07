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

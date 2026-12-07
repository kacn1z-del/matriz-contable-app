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

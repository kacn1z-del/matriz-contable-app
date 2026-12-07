// Host de prueba en memoria: imita la interfaz que el puente da sobre la hoja real.
function crearHostMemoria(hojasIniciales) {
  var hojas = (hojasIniciales || ['Hoja1', 'Hoja2']).map(function (n) { return { nombre: n, celdas: {}, fmt: {} }; });
  var activa = hojas[0].nombre, sel = { hoja: activa, r1: 0, c1: 0, r2: 0, c2: 0, r: 0, c: 0 };
  var nombres = {}, salida = [], mensajes = [], respuestasInput = [];
  function H(n) { var h = hojas.find(function (x) { return x.nombre === n; }); if (!h) throw new Error('No existe hoja ' + n); return h; }
  function k(r, c) { return r + ',' + c; }
  function col(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n - 1; }
  function valorDe(hoja, r, c, prof) {
    var raw = H(hoja).celdas[k(r, c)];
    if (raw === undefined || raw === '') return '';
    if (typeof raw === 'string' && raw.charAt(0) === '=') return evaluar(raw.slice(1), hoja, (prof || 0) + 1);
    return raw;
  }
  function rangoVals(ref, hoja) {
    var m = /^(?:'?([^'!]+)'?!)?([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/i.exec(ref.replace(/\$/g, ''));
    if (!m) return null;
    var h = m[1] || hoja, r1 = +m[3] - 1, c1 = col(m[2].toUpperCase()), r2 = m[4] ? +m[5] - 1 : r1, c2 = m[4] ? col(m[4].toUpperCase()) : c1;
    var out = [];
    for (var r = r1; r <= r2; r++) { var f = []; for (var c = c1; c <= c2; c++) f.push(valorDe(h, r, c)); out.push(f); }
    return out;
  }
  function plano(m) { return Array.isArray(m) ? m.reduce(function (a, x) { return a.concat(plano(x)); }, []) : [m]; }
  var FN = {
    sum: function (a) { return plano(a).filter(function (x) { return typeof x === 'number'; }).reduce(function (s, x) { return s + x; }, 0); },
    max: function (a) { return Math.max.apply(null, plano(a).filter(function (x) { return typeof x === 'number'; })); },
    min: function (a) { return Math.min.apply(null, plano(a).filter(function (x) { return typeof x === 'number'; })); },
    counta: function (a) { return plano(a).filter(function (x) { return x !== ''; }).length; },
    average: function (a) { var n = plano(a).filter(function (x) { return typeof x === 'number'; }); return n.reduce(function (s, x) { return s + x; }, 0) / n.length; }
  };
  function evaluar(expr, hoja, prof) {
    if (prof > 50) return { error: '#REF!' };
    var m = /^(SUM|SUMA|MAX|MIN|COUNTA|AVERAGE)\((.*)\)$/i.exec(expr.trim());
    if (m) { var nombre = { suma: 'sum' }[m[1].toLowerCase()] || m[1].toLowerCase(); return FN[nombre](m[2].split(/[,;]/).map(function (x) { return rangoVals(x.trim(), hoja) || [[Number(x)]]; })); }
    var t = expr.replace(/(?:'?([A-Za-z0-9 ]+)'?!)?\$?([A-Z]+)\$?(\d+)/g, function (all, h, l, n) { var v = valorDe(h || hoja, +n - 1, col(l)); return typeof v === 'number' ? '(' + v + ')' : JSON.stringify(v); });
    try { return Function('return (' + t + ')')(); } catch (e) { return { error: '#VALUE!' }; }
  }
  var host = {
    salida: salida, mensajes: mensajes, respuestasInput: respuestasInput, nombres: nombres,
    hojas: function () { return hojas.map(function (h) { return h.nombre; }); },
    hojaActiva: function () { return activa; },
    activarHoja: function (n) { H(n); activa = n; sel.hoja = n; },
    agregarHoja: function (nombre, ref) {
      var n = nombre, i = hojas.length + 1;
      if (!n) { do { n = 'Hoja' + i++; } while (hojas.some(function (h) { return h.nombre === n; })); }
      var pos = hojas.length;
      if (ref && ref.antes) pos = hojas.findIndex(function (h) { return h.nombre === ref.antes; });
      if (ref && ref.despues) pos = hojas.findIndex(function (h) { return h.nombre === ref.despues; }) + 1;
      hojas.splice(pos, 0, { nombre: n, celdas: {}, fmt: {} });
      return n;
    },
    duplicarHoja: function (n, ref) { var nueva = host.agregarHoja(n + ' (2)', ref); H(nueva).celdas = JSON.parse(JSON.stringify(H(n).celdas)); return nueva; },
    eliminarHoja: function (n) { hojas = hojas.filter(function (h) { return h.nombre !== n; }); if (activa === n) activa = hojas[0].nombre; },
    renombrarHoja: function (a, b) { H(a).nombre = b; if (activa === a) activa = b; },
    leerCrudo: function (h, r, c) { var v = H(h).celdas[k(r, c)]; return v === undefined ? '' : v; },
    leerValor: function (h, r, c) { return valorDe(h, r, c); },
    leerTexto: function (h, r, c) { var v = valorDe(h, r, c); return v && v.fecha !== undefined ? 'fecha' : v && v.error ? v.error : String(v === true ? 'VERDADERO' : v === false ? 'FALSO' : v); },
    escribir: function (h, r, c, v) { if (v === '' || v === null) delete H(h).celdas[k(r, c)]; else H(h).celdas[k(r, c)] = v; },
    leerFormato: function (h, r, c) { var f = H(h).fmt[k(r, c)]; return f ? JSON.parse(JSON.stringify(f)) : null; },
    ponerFormato: function (h, r, c, cambios, completo) {
      var hh = H(h);
      if (cambios === null) { if (completo) hh.fmt[k(r, c)] = JSON.parse(JSON.stringify(completo)); else delete hh.fmt[k(r, c)]; return; }
      var f = hh.fmt[k(r, c)] || (hh.fmt[k(r, c)] = {});
      Object.keys(cambios).forEach(function (x) { if (x === 'bordes') f.bordes = Object.assign(f.bordes || {}, cambios.bordes); else f[x] = cambios[x]; });
    },
    ultimaCelda: function (h) { var fr = -1, fc = -1; Object.keys(H(h).celdas).forEach(function (x) { var p = x.split(','); fr = Math.max(fr, +p[0]); fc = Math.max(fc, +p[1]); }); return { fila: fr, col: fc }; },
    insertarFilas: function (h, fila, n) { var hh = H(h), nuevas = {}; Object.keys(hh.celdas).forEach(function (x) { var p = x.split(','); var r = +p[0]; nuevas[(r >= fila ? r + n : r) + ',' + p[1]] = hh.celdas[x]; }); hh.celdas = nuevas; },
    eliminarFilas: function (h, fila, n) { var hh = H(h), nuevas = {}; Object.keys(hh.celdas).forEach(function (x) { var p = x.split(','); var r = +p[0]; if (r >= fila && r < fila + n) return; nuevas[(r >= fila + n ? r - n : r) + ',' + p[1]] = hh.celdas[x]; }); hh.celdas = nuevas; },
    insertarColumnas: function (h, col_, n) { var hh = H(h), nuevas = {}; Object.keys(hh.celdas).forEach(function (x) { var p = x.split(','); var c = +p[1]; nuevas[p[0] + ',' + (c >= col_ ? c + n : c)] = hh.celdas[x]; }); hh.celdas = nuevas; },
    eliminarColumnas: function (h, col_, n) { var hh = H(h), nuevas = {}; Object.keys(hh.celdas).forEach(function (x) { var p = x.split(','); var c = +p[1]; if (c >= col_ && c < col_ + n) return; nuevas[p[0] + ',' + (c >= col_ + n ? c - n : c)] = hh.celdas[x]; }); hh.celdas = nuevas; },
    seleccion: function () { return sel; },
    seleccionar: function (h, r1, c1, r2, c2) { sel = { hoja: h, r1: r1, c1: c1, r2: r2, c2: c2, r: r1, c: c1 }; },
    funcionHoja: function (n, args) {
      var vals = args.map(function (a) { return a.rango ? rangoVals(a.rango, activa) : a.matriz ? a.matriz : [[a]]; });
      if (n === 'vlookup') {
        var buscado = args[0], tabla = vals[1], colN = args[2];
        for (var i = 0; i < tabla.length; i++) if (tabla[i][0] === buscado) return tabla[i][colN - 1];
        return { error: '#N/A' };
      }
      if (n === 'match') { var lista = plano(vals[1]); var i2 = lista.indexOf(args[0]); return i2 === -1 ? { error: '#N/A' } : i2 + 1; }
      if (n === 'transpose') { var m = vals[0]; return { matriz: m[0].map(function (_, c) { return m.map(function (f) { return f[c]; }); }) }; }
      if (!FN[n]) return { error: '#NAME?' };
      return FN[n](vals);
    },
    evaluar: function (e, h) { return evaluar(e, h, 0); },
    ordenar: function (h, r1, c1, r2, c2, claves) {
      var hh = H(h), filas = [];
      for (var r = r1; r <= r2; r++) { var f = []; for (var c = c1; c <= c2; c++) f.push(hh.celdas[k(r, c)]); filas.push(f); }
      filas.sort(function (a, b) { for (var i = 0; i < claves.length; i++) { var x = a[claves[i].col - c1], y = b[claves[i].col - c1]; if (x === y) continue; var s = (x === undefined ? 1 : y === undefined ? -1 : x < y ? -1 : 1); return claves[i].desc ? -s : s; } return 0; });
      filas.forEach(function (f, i) { f.forEach(function (v, j) { if (v === undefined) delete hh.celdas[k(r1 + i, c1 + j)]; else hh.celdas[k(r1 + i, c1 + j)] = v; }); });
    },
    rangoNombrado: function (n) { return nombres[n.toLowerCase()] || null; },
    ponerRangoNombrado: function (n, ref) { if (ref) nombres[n.toLowerCase()] = ref; else delete nombres[n.toLowerCase()]; },
    listaNombres: function () { return Object.keys(nombres); },
    msgbox: function (t, b, titulo) { mensajes.push(t); return Promise.resolve((b & 7) === 4 ? 6 : 1); },
    inputbox: function (t, titulo, def) { return Promise.resolve(respuestasInput.length ? respuestasInput.shift() : def); },
    imprimir: function (t) { salida.push(t); },
    moverFormula: function (f, dr, dc) { return f.replace(/(\$?)([A-Z]+)(\$?)(\d+)/g, function (m, a, l, b, n) { var cc = a ? col(l) : col(l) + dc, rr = b ? +n : +n + dr; var s = ''; cc++; while (cc > 0) { var x = (cc - 1) % 26; s = String.fromCharCode(65 + x) + s; cc = Math.floor((cc - 1) / 26); } return a + s + b + rr; }); },
    nombreLibro: function () { return 'Prueba.xlsm'; },
    _H: H
  };
  return host;
}
module.exports = crearHostMemoria;

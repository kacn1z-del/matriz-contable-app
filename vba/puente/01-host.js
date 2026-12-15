// ════════════════════════════════════════════════════════════════
// PUENTE VBA ↔ MATRIZ CONTABLE: el "host" que el motor usa para leer
// y escribir la hoja real (sheetData, sheetFormats, colWidths, …).
// Filas y columnas llegan desde 0. Los valores del motor son números,
// textos, booleanos, { fecha: serial } o { error: '#N/A' }; '' = vacía.
// ════════════════════════════════════════════════════════════════
var VBA_ALMACENES_HOJA = ['sheetData', 'sheetFormats', 'sheetNotes', 'sheetAttachments', 'colWidths', 'sheetMerges', 'sheetFreeze',
  'sheetCondFormats', 'sheetValidations', 'sheetHiddenRows', 'sheetHiddenCols', 'sheetGroupsRow', 'sheetGroupsCol', 'sheetProtegida',
  'sheetProtegidaHash', 'sheetPivoteConfig', 'sheetSparklines', 'sheetGraficos', 'sheetSlicers', 'sheetEscenarios',
  'sheetCondFormatsAvanzado', 'sheetControles', 'sheetValidacionNativa', 'sheetAutoFiltro', 'sheetCeldasDesbloqueadas'];
function vbaAlmacen(n) { try { return window[n]; } catch (e) { return null; } }

var vbaRun = {
  corriendo: 0, pantalla: true, enUDF: 0, maxFila: -1, maxCol: -1, hojasCambiadas: false,
  seleccion: null, consola: [], estructura: false
};

function vbaMotorDeValor(mv) {
  if (!mv) return '';
  switch (mv.k) {
    case 'n': return mv.f ? { fecha: mv.v } : mv.v;
    case 's': return mv.v;
    case 'b': return mv.v;
    case 'e': return { error: mv.v };
    case 'z': return '';
    case 'a': return { matriz: mv.filas.map(function (f) { return f.map(vbaMotorDeValor); }) };
  }
  if (mv.v !== undefined) return mv.v;
  return '';
}
function vbaTextoDeValorHost(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (typeof v === 'number') return isFinite(v) ? String(v) : '#NUM!';
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
  if (typeof v === 'string') return v;
  if (v.fecha !== undefined) return textoDeSerialFecha(v.fecha);
  if (v.error) return ({ '#VALUE!': '#VALOR!', '#NAME?': '#NOMBRE?', '#NULL!': '#NULO!' })[v.error] || v.error;
  return String(v);
}
function vbaHojaOk(h) {
  if (sheets.indexOf(h) === -1) throw new MotorVBA.ErrorVBA(9, 'No existe la hoja "' + h + '"');
  return h;
}
function vbaFormatoNumeroAExcel(nf) {
  if (!nf) return 'General';
  if (nf.type === 'custom') return nf.codigo || 'General';
  var d = nf.decimals > 0 ? '.' + new Array(nf.decimals + 1).join('0') : '';
  var base = (nf.thousands || /currency/.test(nf.type) ? '#,##0' : '0') + d;
  if (nf.type === 'percent') return '0' + d + '%';
  if (nf.type === 'currency') return '"₡"' + base;
  if (nf.type === 'currency_usd') return '"$"' + base;
  if (nf.type === 'currency_eur') return '"€"' + base;
  return base;
}
function vbaFormatoNumeroDeExcel(z) {
  if (!z || /^general$/i.test(z)) return null;
  var f = null;
  try { f = formatoDesdeExcelZ(z); } catch (e) { f = null; }
  // formatoDesdeExcelZ reconoce "#,##0.00" pero no "0.00" sin miles ni fechas: el resto va como personalizado
  if (f && f.type === 'number' && !/#,##0|^0(\.0+)?$/.test(String(z).split(';')[0])) f = null;
  return f || { type: 'custom', codigo: String(z) };
}
// Formato de la app → claves abstractas del motor
function vbaFormatoAbstracto(f) {
  if (!f) return null;
  var o = {};
  if (f.bold) o.negrita = true;
  if (f.italic) o.cursiva = true;
  if (f.underline) o.subrayado = true;
  if (f.strike) o.tachado = true;
  if (f.fontColor) o.colorLetra = f.fontColor;
  if (f.bgColor) o.relleno = f.bgColor;
  if (f.fontSize) o.tamano = Math.round(f.fontSize * 11 / 12 * 2) / 2;
  if (f.fontFamily) o.fuente = f.fontFamily;
  if (f.esTexto) o.formatoNumero = '@';
  else if (f.numFormat) o.formatoNumero = vbaFormatoNumeroAExcel(f.numFormat);
  if (f.align) o.alinH = f.align === 'csel' ? 'center' : f.align;
  if (f.valign) o.alinV = f.valign;
  if (f.wrap) o.ajustar = true;
  if (f.indent) o.sangria = f.indent;
  if (f.rot) o.rotacion = f.rot;
  if (f.sup) o.superindice = true;
  if (f.sub) o.subindice = true;
  if (f.borders) o.bordes = { arriba: !!f.borders.top, abajo: !!f.borders.bottom, izq: !!f.borders.left, der: !!f.borders.right };
  return o;
}
// Claves abstractas → formato de la app (se mezclan sobre el formato existente)
function vbaAplicarCambiosFormato(f, cambios) {
  Object.keys(cambios).forEach(function (k) {
    var v = cambios[k];
    switch (k) {
      case 'negrita': if (v) f.bold = true; else delete f.bold; break;
      case 'cursiva': if (v) f.italic = true; else delete f.italic; break;
      case 'subrayado': if (v) f.underline = true; else delete f.underline; break;
      case 'tachado': if (v) f.strike = true; else delete f.strike; break;
      case 'colorLetra': if (v) f.fontColor = v; else delete f.fontColor; break;
      case 'relleno': if (v) f.bgColor = v; else delete f.bgColor; break;
      case 'tamano': if (v > 0) f.fontSize = Math.round(v * 12 / 11); else delete f.fontSize; break;
      case 'fuente': if (v) f.fontFamily = v; else delete f.fontFamily; break;
      case 'formatoNumero':
        if (v === '@') { f.esTexto = true; delete f.numFormat; }
        else { delete f.esTexto; var nf = vbaFormatoNumeroDeExcel(v); if (nf) f.numFormat = nf; else delete f.numFormat; }
        break;
      case 'alinH': if (v) f.align = v === 'justify' ? 'left' : v; else delete f.align; break;
      case 'alinV': if (v && v !== 'bottom') f.valign = v; else delete f.valign; break;
      case 'ajustar': if (v) f.wrap = true; else delete f.wrap; break;
      case 'sangria': if (v > 0) f.indent = v; else delete f.indent; break;
      case 'rotacion': if (v) f.rot = v; else delete f.rot; break;
      case 'superindice': if (v) { f.sup = true; delete f.sub; } else delete f.sup; break;
      case 'subindice': if (v) { f.sub = true; delete f.sup; } else delete f.sub; break;
      case 'bordes': {
        var b = f.borders ? Object.assign({}, f.borders) : { top: false, bottom: false, left: false, right: false, width: 1, color: '#000000' };
        if ('arriba' in v) b.top = !!v.arriba;
        if ('abajo' in v) b.bottom = !!v.abajo;
        if ('izq' in v) b.left = !!v.izq;
        if ('der' in v) b.right = !!v.der;
        if (!b.width) b.width = 1;
        if (!b.color) b.color = '#000000';
        if (b.top || b.bottom || b.left || b.right) f.borders = b; else delete f.borders;
        break;
      }
    }
  });
  return f;
}
function vbaCeldaEditable(h, id) {
  if (vbaRun.enUDF) throw new MotorVBA.ErrorVBA(1004, 'Una función usada en una celda no puede cambiar otras celdas');
  if (sheetProtegida[h] && !(typeof celdaDesbloqueada === 'function' && celdaDesbloqueada(h, id)))
    throw new MotorVBA.ErrorVBA(1004, 'La celda o el gráfico que intenta cambiar está en una hoja protegida ("' + h + '")');
  vbaCopiaDeshacerPendiente();
}
function vbaAnotarCelda(r, c) {
  if (r > vbaRun.maxFila) vbaRun.maxFila = r;
  if (c > vbaRun.maxCol) vbaRun.maxCol = c;
}
function vbaHojaNueva(nombre, pos) {
  vbaCopiaDeshacerPendiente();
  if (pos === undefined || pos < 0 || pos > sheets.length) pos = sheets.length;
  sheets.splice(pos, 0, nombre);
  sheetData[nombre] = {}; sheetFormats[nombre] = {}; sheetNotes[nombre] = {}; sheetAttachments[nombre] = {}; sheetProtegida[nombre] = false; sheetProtegidaHash[nombre] = null;
  colWidths[nombre] = {}; sheetMerges[nombre] = []; sheetFreeze[nombre] = { row: 0, col: 0 }; sheetCondFormats[nombre] = []; sheetValidations[nombre] = {};
  sheetHiddenRows[nombre] = []; sheetHiddenCols[nombre] = []; sheetGroupsRow[nombre] = []; sheetGroupsCol[nombre] = []; sheetSparklines[nombre] = {};
  sheetSlicers[nombre] = []; sheetEscenarios[nombre] = []; sheetCondFormatsAvanzado[nombre] = []; sheetControles[nombre] = {}; sheetValidacionNativa[nombre] = {};
  sheetPivoteConfig[nombre] = null; sheetAutoFiltro[nombre] = null; sheetCeldasDesbloqueadas[nombre] = [];
  vbaRun.hojasCambiadas = true;
}
function vbaPosicionHoja(ref) {
  if (ref && ref.antes) { var i = sheets.indexOf(ref.antes); if (i !== -1) return i; }
  if (ref && ref.despues) { var j = sheets.indexOf(ref.despues); if (j !== -1) return j + 1; }
  return sheets.length;
}
function vbaNombreLibreHoja(base) {
  var n = base, i = 2;
  while (sheets.indexOf(n) !== -1) n = base + ' (' + i++ + ')';
  return n;
}
// Criterio de Autofiltro de Excel ("=x", ">100", "<>*abc*", "=") → función que dice si el valor pasa
function vbaCriterioFiltro(crit) {
  var m = /^(<>|>=|<=|=|>|<)?([\s\S]*)$/.exec(String(crit));
  var op = m[1] || '=', val = m[2];
  var num = val.trim() !== '' && !isNaN(Number(val.replace(',', '.'))) ? Number(val.replace(',', '.')) : NaN;
  var re = /[*?]/.test(val) ? new RegExp('^' + val.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i') : null;
  return function (texto, numero) {
    var igual;
    if (val === '') igual = texto === '';
    else if (re) igual = re.test(texto);
    else if (!isNaN(num) && !isNaN(numero)) igual = Math.abs(numero - num) < 1e-9;
    else igual = texto.toLowerCase() === val.toLowerCase();
    if (op === '=') return igual;
    if (op === '<>') return !igual;
    if (isNaN(num) || isNaN(numero)) {
      var a = texto.toLowerCase(), b = val.toLowerCase();
      return op === '>' ? a > b : op === '<' ? a < b : op === '>=' ? a >= b : a <= b;
    }
    return op === '>' ? numero > num : op === '<' ? numero < num : op === '>=' ? numero >= num : numero <= num;
  };
}
function vbaEvaluarEnHoja(expr, hoja) {
  var antesHoja = hojaFormulaActual, antesModo = modoNumeroCrudo;
  hojaFormulaActual = hoja || activeSheet; modoNumeroCrudo = true;
  try {
    var e = String(expr).replace(/^=/, '');
    var r = null;
    try { r = evaluarMotor(prepararExprMotor(e)); } catch (eM) { r = eM && eM.k ? eM : null; }
    if (r !== null && r !== undefined && r.k) {
      if (r.k === 'r' && r.hoja !== undefined) r = null; // referencia: mejor por la vía clásica
      else return vbaMotorDeValor(r);
    }
    var s = computeExpr(e);
    return vbaMotorDeValor(valorMotorDeTexto(s));
  } finally { hojaFormulaActual = antesHoja; modoNumeroCrudo = antesModo; }
}
function vbaLiteralFormula(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (typeof v === 'number') { var s = String(v); if (/e/i.test(s)) s = v.toFixed(20).replace(/0+$/, '').replace(/\.$/, ''); return v < 0 ? '(' + s + ')' : s; }
  if (typeof v === 'boolean') return v ? '(1=1)' : '(1=0)';
  if (typeof v === 'string') return '"' + v.replace(/"/g, '""') + '"';
  if (v.fecha !== undefined) return String(v.fecha);
  if (v.error) return v.error === '#N/A' ? 'NOD()' : '(1/0)';
  if (v.matriz) return '{' + v.matriz.map(function (f) { return f.map(function (x) { var l = vbaLiteralFormula(x); return l === '' ? '0' : l; }).join(','); }).join(';') + '}';
  return '""';
}

function crearHostMatriz() {
  function id(r, c) { return cellId(r, c); }
  var host = {
    // ── Hojas ──
    hojas: function () { return sheets.slice(); },
    hojaActiva: function () { return activeSheet; },
    activarHoja: function (h) {
      vbaHojaOk(h);
      if (h === activeSheet) return;
      if (typeof hojaOculta === 'function' && hojaOculta(h)) throw new MotorVBA.ErrorVBA(1004, 'No se puede activar una hoja oculta ("' + h + '")');
      activeSheet = h; vbaRun.seleccion = null; vbaRun.hojasCambiadas = true;
      vbaRefrescarSiHaceFalta(true);
    },
    agregarHoja: function (nombre, ref) {
      var n = nombre;
      if (n && sheets.indexOf(n) !== -1) throw new MotorVBA.ErrorVBA(1004, 'Ya existe una hoja llamada "' + n + '"');
      if (!n) { var i = sheets.length + 1; do { n = 'Hoja' + i++; } while (sheets.indexOf(n) !== -1); }
      vbaHojaNueva(n, vbaPosicionHoja(ref));
      return n;
    },
    duplicarHoja: function (h, ref) {
      vbaHojaOk(h);
      var n = vbaNombreLibreHoja(h);
      sheets.splice(vbaPosicionHoja(ref), 0, n);
      VBA_ALMACENES_HOJA.forEach(function (a) { var o = vbaAlmacen(a); if (o && o[h] !== undefined) o[n] = o[h] === null ? null : JSON.parse(JSON.stringify(o[h])); });
      if (sheetGraficos[n] && sheetGraficos[n].forEach && typeof nuevoIdGrafico === 'function') sheetGraficos[n].forEach(function (g) { g.id = nuevoIdGrafico(); });
      vbaRun.hojasCambiadas = true;
      return n;
    },
    moverHoja: function (h, ref) {
      vbaHojaOk(h);
      sheets.splice(sheets.indexOf(h), 1);
      sheets.splice(vbaPosicionHoja(ref), 0, h);
      vbaRun.hojasCambiadas = true;
    },
    eliminarHoja: function (h) {
      vbaHojaOk(h);
      if (sheets.length <= 1) throw new MotorVBA.ErrorVBA(1004, 'Un libro debe tener al menos una hoja visible');
      sheets.splice(sheets.indexOf(h), 1);
      VBA_ALMACENES_HOJA.forEach(function (a) { var o = vbaAlmacen(a); if (o) try { delete o[h]; } catch (e) {} });
      if (activeSheet === h) activeSheet = sheets[0];
      vbaRun.hojasCambiadas = true;
    },
    renombrarHoja: function (a, b) {
      vbaHojaOk(a);
      b = String(b);
      if (!b || b.length > 31 || /[\\\/?*\[\]:]/.test(b)) throw new MotorVBA.ErrorVBA(1004, 'Nombre de hoja no válido: "' + b + '"');
      if (sheets.indexOf(b) !== -1 && b !== a) throw new MotorVBA.ErrorVBA(1004, 'Ya existe una hoja llamada "' + b + '"');
      sheets[sheets.indexOf(a)] = b;
      VBA_ALMACENES_HOJA.forEach(function (n) { var o = vbaAlmacen(n); if (o && a in o) { o[b] = o[a]; delete o[a]; } });
      if (typeof vistasGuardadas !== 'undefined') vistasGuardadas.forEach(function (v) { if (v.hoja === a) v.hoja = b; });
      Object.keys(rangosNombrados || {}).forEach(function (k) { if (rangosNombrados[k].hoja === a) rangosNombrados[k].hoja = b; });
      if (activeSheet === a) activeSheet = b;
      vbaRun.hojasCambiadas = true;
    },
    hojaVisible: function (h) { return !(typeof hojaOculta === 'function' && hojaOculta(h)); },
    ponerVisible: function (h, si) {
      vbaHojaOk(h); colWidths[h] = colWidths[h] || {};
      if (si) { delete colWidths[h].oculta; delete colWidths[h].muyOculta; }
      else { colWidths[h].oculta = true; if (activeSheet === h) { var vis = sheets.filter(function (x) { return x !== h && !(colWidths[x] && colWidths[x].oculta); }); if (vis.length) activeSheet = vis[0]; } }
      vbaRun.hojasCambiadas = true;
    },
    estaProtegida: function (h) { return !!sheetProtegida[h]; },
    proteger: function (h, si, pwd) {
      vbaHojaOk(h);
      if (si) { sheetProtegida[h] = true; sheetProtegidaHash[h] = pwd ? hashSimple(pwd) : null; }
      else {
        if (sheetProtegidaHash[h] && hashSimple(pwd || '') !== sheetProtegidaHash[h]) throw new MotorVBA.ErrorVBA(1004, 'La contraseña no es correcta');
        sheetProtegida[h] = false; sheetProtegidaHash[h] = null;
      }
    },
    // ── Celdas ──
    leerCrudo: function (h, r, c) {
      var raw = (sheetData[h] || {})[id(r, c)];
      if (raw === undefined || raw === null || raw === '') return '';
      if (typeof raw === 'string' && raw.charAt(0) === '=') return raw;
      var f = (sheetFormats[h] || {})[id(r, c)];
      if (f && f.esTexto) return String(raw);
      return vbaMotorDeValor(valorMotorDeTexto(raw));
    },
    leerValor: function (h, r, c) {
      var cid = id(r, c), raw = (sheetData[h] || {})[cid];
      if (raw === undefined || raw === null || raw === '') return '';
      var f = (sheetFormats[h] || {})[cid];
      if (f && f.esTexto && !(typeof raw === 'string' && raw.charAt(0) === '=')) return String(raw);
      return vbaMotorDeValor(valorDeCeldaMotor(h, cid));
    },
    leerTexto: function (h, r, c) {
      var cid = id(r, c), antes = hojaFormulaActual;
      hojaFormulaActual = h;
      try { var t = textoCeldaMostrado(cid, sheetData[h] || {}, (sheetFormats[h] || {})[cid] || {}); return t && t.texto !== undefined ? String(t.texto) : ''; }
      finally { hojaFormulaActual = antes; }
    },
    escribir: function (h, r, c, v) {
      vbaHojaOk(h);
      var cid = id(r, c);
      vbaCeldaEditable(h, cid);
      var d = sheetData[h] || (sheetData[h] = {});
      var t = vbaTextoDeValorHost(v);
      if (typeof v === 'number' || typeof v === 'boolean') {
        var f = (sheetFormats[h] || {})[cid]; if (f && f.esTexto) delete f.esTexto;
      }
      if (t === '') delete d[cid]; else d[cid] = t;
      if (typeof marcarCeldaSucia === 'function') marcarCeldaSucia(h, cid);
      vbaAnotarCelda(r, c);
    },
    leerFormato: function (h, r, c) { return vbaFormatoAbstracto((sheetFormats[h] || {})[id(r, c)]); },
    ponerFormato: function (h, r, c, cambios, completo) {
      vbaHojaOk(h);
      var cid = id(r, c);
      if (vbaRun.enUDF) throw new MotorVBA.ErrorVBA(1004);
      var F = sheetFormats[h] || (sheetFormats[h] = {});
      if (cambios === null) {
        if (completo) F[cid] = vbaAplicarCambiosFormato({}, completo); else delete F[cid];
      } else {
        F[cid] = vbaAplicarCambiosFormato(F[cid] || {}, cambios);
        if (!Object.keys(F[cid]).length) delete F[cid];
      }
      vbaAnotarCelda(r, c);
    },
    ultimaCelda: function (h) {
      var d = sheetData[h] || {}, maxR = -1, maxC = -1;
      var rec21 = typeof x21Rec === 'function' ? x21Rec(h) : null;
      if (rec21) return { fila: rec21.maxFila, col: rec21.maxCol };
      for (var k in d) {
        var m = /^([A-Z]+)(\d+)$/.exec(k); if (!m) continue;
        if (d[k] === '' || d[k] === null || d[k] === undefined) continue;
        var rr = +m[2] - 1, cc = colIndex(m[1]);
        if (rr > maxR) maxR = rr; if (cc > maxC) maxC = cc;
      }
      return { fila: maxR, col: maxC };
    },
    primeraCelda: function (h) {
      var d = sheetData[h] || {}, minR = Infinity, minC = Infinity;
      for (var k in d) {
        var m = /^([A-Z]+)(\d+)$/.exec(k); if (!m) continue;
        var rr = +m[2] - 1, cc = colIndex(m[1]);
        if (rr < minR) minR = rr; if (cc < minC) minC = cc;
      }
      return minR === Infinity ? { fila: 0, col: 0 } : { fila: minR, col: minC };
    },
    // ── Estructura (filas/columnas enteras): mueve datos, formatos y fórmulas de todo el libro ──
    insertarFilas: function (h, fila, n) { vbaHojaOk(h); if (sheetProtegida[h]) throw new MotorVBA.ErrorVBA(1004, 'La hoja está protegida'); ROWS = Math.min(MAX_FILAS_HOJA, ROWS + n); aplicarMovimientoEstructura(h, crearMapaEstructura('f', fila, n, null)); vbaRun.estructura = true; },
    eliminarFilas: function (h, fila, n) { vbaHojaOk(h); if (sheetProtegida[h]) throw new MotorVBA.ErrorVBA(1004, 'La hoja está protegida'); aplicarMovimientoEstructura(h, crearMapaEstructura('f', fila, -n, null)); vbaRun.estructura = true; },
    insertarColumnas: function (h, col, n) { vbaHojaOk(h); if (sheetProtegida[h]) throw new MotorVBA.ErrorVBA(1004, 'La hoja está protegida'); COLS = Math.min(MAX_COLUMNAS, COLS + n); aplicarMovimientoEstructura(h, crearMapaEstructura('c', col, n, null)); vbaRun.estructura = true; },
    eliminarColumnas: function (h, col, n) { vbaHojaOk(h); if (sheetProtegida[h]) throw new MotorVBA.ErrorVBA(1004, 'La hoja está protegida'); aplicarMovimientoEstructura(h, crearMapaEstructura('c', col, -n, null)); vbaRun.estructura = true; },
    // ── Selección ──
    seleccion: function () {
      if (vbaRun.seleccion && vbaRun.seleccion.hoja === activeSheet) return vbaRun.seleccion;
      var b = typeof currentRangeBounds === 'function' ? currentRangeBounds() : null;
      var ref = (document.getElementById('cellRef') || {}).textContent || 'A1';
      var m = /^([A-Z]+)(\d+)$/.exec(ref), r = m ? +m[2] - 1 : 0, c = m ? colIndex(m[1]) : 0;
      if (b) return { hoja: activeSheet, r1: b.minR, c1: b.minC, r2: b.maxR, c2: b.maxC, r: Math.min(Math.max(r, b.minR), b.maxR), c: Math.min(Math.max(c, b.minC), b.maxC) };
      return { hoja: activeSheet, r1: r, c1: c, r2: r, c2: c, r: r, c: c };
    },
    seleccionar: function (h, r1, c1, r2, c2, r, c) {
      if (h !== activeSheet) host.activarHoja(h);
      vbaRun.seleccion = { hoja: h, r1: r1, c1: c1, r2: r2, c2: c2, r: r === undefined ? r1 : r, c: c === undefined ? c1 : c };
      vbaAnotarCelda(Math.min(r2, r1 + 5000), Math.min(c2, c1 + 500));
    },
    // ── Fórmulas ──
    funcionHoja: function (nombre, args) {
      var partes = args.map(function (a) {
        if (a && a.omitido) return '';
        if (a && a.rango) return a.rango;
        return vbaLiteralFormula(a);
      });
      while (partes.length && partes[partes.length - 1] === '' && args[partes.length - 1] && args[partes.length - 1].omitido) partes.pop();
      return vbaEvaluarEnHoja(String(nombre).toUpperCase() + '(' + partes.join(';') + ')', activeSheet);
    },
    evaluar: function (expr, hoja) { return vbaEvaluarEnHoja(expr, hoja); },
    moverFormula: function (f, dr, dc) { return ajustarFormulaRelativa(f, dr, dc); },
    celdaLlamadora: function () {
      var c = typeof celdaFormulaEnCurso === 'function' ? celdaFormulaEnCurso() : null;
      return c ? { hoja: c.hoja, r: filaDe(c.id), c: colDe(c.id) } : null;
    },
    // ── Ordenar y filtrar ──
    ordenar: function (h, r1, c1, r2, c2, claves) {
      vbaHojaOk(h);
      var antes = activeSheet, s = window.snapshot, bt = window.buildTable, as = window.autoSave;
      activeSheet = h; window.snapshot = function () {}; window.buildTable = function () {}; window.autoSave = function () {};
      try { ordenarFilasRango({ minR: r1, maxR: r2, minC: c1, maxC: c2 }, claves.map(function (k) { return { col: k.col, modo: 'valor', desc: !!k.desc }; }), false); }
      finally { activeSheet = antes; window.snapshot = s; window.buildTable = bt; window.autoSave = as; }
    },
    autoFiltro: function (h, b, col, criterios, op) {
      vbaHojaOk(h);
      var af = sheetAutoFiltro[h];
      if (!af || af.fila !== b.r1 || af.colIni !== b.c1) af = sheetAutoFiltro[h] = { fila: b.r1, colIni: b.c1, colFin: b.c2, filtros: {} };
      if (b.c2 > af.colFin) af.colFin = b.c2;
      af.filtros = af.filtros || {};
      if (col === null || col === undefined) return;
      if (!criterios || !criterios.length) { delete af.filtros[col]; return; }
      var pruebas = criterios.map(function (cr) { return op === 7 ? vbaCriterioFiltro('=' + cr) : vbaCriterioFiltro(cr); });
      var ult = typeof ultimaFilaConDatos === 'function' ? ultimaFilaConDatos(h) : host.ultimaCelda(h).fila;
      var excluir = {}, vistos = {};
      for (var r = af.fila + 1; r <= ult; r++) {
        var t = String(computeValueEnHoja(h, cellId(r, col)));
        if (vistos[t]) continue; vistos[t] = 1;
        var mv = valorMotorDeTexto(t), num = mv.k === 'n' ? mv.v : NaN;
        var pasa = (op === 2 || op === 7) ? pruebas.some(function (p) { return p(t, num); }) : pruebas.every(function (p) { return p(t, num); });
        if (!pasa) excluir[t] = 1;
      }
      var lista = Object.keys(excluir);
      if (lista.length) af.filtros[col] = lista; else delete af.filtros[col];
    },
    quitarAutoFiltro: function (h) { sheetAutoFiltro[h] = null; },
    tieneAutoFiltro: function (h) { return !!sheetAutoFiltro[h]; },
    ocupado: function () { return vbaRun.corriendo > 0; },
    correrProgramada: function (nombre) { vbaEjecutarMacro(nombre, { programada: true }); },
    leerEstiloCelda: function (h, r, c) { var f = (sheetFormats[h] || {})[id(r, c)]; return (f && f.estilo) || 'Normal'; },
    ponerEstiloCelda: function (h, r, c, nombre) {
      vbaHojaOk(h); if (vbaRun.enUDF) throw new MotorVBA.ErrorVBA(1004);
      var en = { 'good': 'Bueno', 'bad': 'Malo', 'neutral': 'Neutral', 'title': 'Título', 'heading 1': 'Título 1', 'heading 2': 'Título 2', 'heading 3': 'Título 3', 'heading 4': 'Título 4', 'total': 'Total', 'note': 'Nota', 'warning text': 'Advertencia', 'input': 'Entrada', 'output': 'Salida', 'calculation': 'Cálculo', 'currency': 'Moneda ₡', 'percent': 'Porcentaje', 'normal': 'Normal' };
      var n = String(nombre || 'Normal'), lista = typeof estilosCeldaDisponibles === 'function' ? estilosCeldaDisponibles() : [];
      n = en[n.toLowerCase()] || n;
      var est = lista.filter(function (e) { return e.n.toLowerCase() === n.toLowerCase(); })[0];
      if (!est) throw new MotorVBA.ErrorVBA(450, 'No existe el estilo "' + nombre + '"');
      var F = sheetFormats[h] || (sheetFormats[h] = {}), cid = id(r, c), f = F[cid] || (F[cid] = {});
      if (est.n !== 'Moneda ₡' && est.n !== 'Porcentaje') CLAVES_ESTILO.forEach(function (k) { delete f[k]; });
      Object.keys(est.f).forEach(function (k) { f[k] = JSON.parse(JSON.stringify(est.f[k])); });
      if (est.n === 'Normal') { delete f.currency; delete f.percent; delete f.estilo; } else if (est.n !== 'Moneda ₡' && est.n !== 'Porcentaje') f.estilo = est.n;
      if (!Object.keys(f).length) delete F[cid];
      vbaAnotarCelda(r, c);
    },
    leerPagina: function (h) { var g = colWidths[h] && colWidths[h].pagina; return g ? JSON.parse(JSON.stringify(g)) : {}; },
    ponerPagina: function (h, c) { colWidths[h] = colWidths[h] || {}; colWidths[h].pagina = c; if (typeof actualizarDisenoPagina === 'function' && h === activeSheet) try { actualizarDisenoPagina(); } catch (e) {} },
    encabezadoPie: function (tipo, valor) {
      if (valor === undefined) return typeof encPieAExcel === 'function' ? encPieAExcel(tipo === 'enc' ? pdfEncabezadoTexto : pdfPiePaginaTexto).replace(/^&C/, '') : '';
      var t = typeof encPieDeExcel === 'function' ? encPieDeExcel(valor) : String(valor);
      if (tipo === 'enc') pdfEncabezadoTexto = t; else pdfPiePaginaTexto = t;
    },
    mostrarTodo: function (h) { if (sheetAutoFiltro[h]) { sheetAutoFiltro[h].filtros = {}; sheetAutoFiltro[h].colores = {}; } },
    rangoAutoFiltro: function (h) {
      var af = sheetAutoFiltro[h]; if (!af) return null;
      var ult = typeof ultimaFilaConDatos === 'function' ? ultimaFilaConDatos(h) : host.ultimaCelda(h).fila;
      return { r1: af.fila, c1: af.colIni, r2: Math.max(af.fila, ult), c2: af.colFin };
    },
    // ── Nombres ──
    rangoNombrado: function (n) {
      var k = Object.keys(rangosNombrados || {}).filter(function (x) { return x.toLowerCase() === String(n).toLowerCase(); })[0];
      if (!k) return null;
      var rn = rangosNombrados[k], a = String(rn.from || '').replace(/\$/g, ''), b = String(rn.to || rn.from || '').replace(/\$/g, '');
      if (!/^[A-Z]+\d+$/i.test(a)) return null;
      return { hoja: rn.hoja || activeSheet, r1: filaDe(a.toUpperCase()), c1: colDe(a.toUpperCase()), r2: filaDe(b.toUpperCase()), c2: colDe(b.toUpperCase()) };
    },
    ponerRangoNombrado: function (n, ref) {
      var k = Object.keys(rangosNombrados || {}).filter(function (x) { return x.toLowerCase() === String(n).toLowerCase(); })[0] || n;
      if (!ref) { delete rangosNombrados[k]; return; }
      rangosNombrados[k] = { hoja: ref.hoja, from: cellId(ref.r1, ref.c1), to: cellId(ref.r2, ref.c2), esTabla: false };
    },
    listaNombres: function () { return Object.keys(rangosNombrados || {}); },
    // ── Diseño de hoja ──
    anchoColumna: function (h, c) { var w = colWidths[h] || {}, px = w[c] || w.anchoEstandar || 78; return Math.round((px - 5) / 7 * 100) / 100; },
    ponerAnchoColumna: function (h, c, ch) { colWidths[h] = colWidths[h] || {}; if (ch > 0) colWidths[h][c] = Math.round(ch * 7 + 5); else if (!sheetHiddenCols[h] || sheetHiddenCols[h].indexOf(c) === -1) (sheetHiddenCols[h] = sheetHiddenCols[h] || []).push(c); vbaRun.estructura = true; },
    altoFila: function (h, r) { var px = (colWidths[h] || {})['r' + r] || 24; return Math.round(px * 0.75 * 100) / 100; },
    ponerAltoFila: function (h, r, pt) { colWidths[h] = colWidths[h] || {}; if (pt > 0) colWidths[h]['r' + r] = Math.round(pt / 0.75); else delete colWidths[h]['r' + r]; vbaRun.estructura = true; },
    ocultarFila: function (h, r, si) { var a = sheetHiddenRows[h] || (sheetHiddenRows[h] = []), i = a.indexOf(r); if (si && i === -1) a.push(r); if (!si && i !== -1) a.splice(i, 1); vbaRun.estructura = true; },
    filaOculta: function (h, r) { return (sheetHiddenRows[h] || []).indexOf(r) !== -1; },
    ocultarColumna: function (h, c, si) { var a = sheetHiddenCols[h] || (sheetHiddenCols[h] = []), i = a.indexOf(c); if (si && i === -1) a.push(c); if (!si && i !== -1) a.splice(i, 1); vbaRun.estructura = true; },
    columnaOculta: function (h, c) { return (sheetHiddenCols[h] || []).indexOf(c) !== -1; },
    combinar: function (h, r1, c1, r2, c2, si) {
      var a = (sheetMerges[h] || (sheetMerges[h] = [])).filter(function (m) { return m.r2 < r1 || m.r1 > r2 || m.c2 < c1 || m.c1 > c2; });
      if (si && (r1 !== r2 || c1 !== c2)) a.push({ r1: r1, c1: c1, r2: r2, c2: c2 });
      sheetMerges[h] = a; vbaRun.estructura = true;
    },
    combinada: function (h, r, c) {
      var m = (sheetMerges[h] || []).filter(function (x) { return r >= x.r1 && r <= x.r2 && c >= x.c1 && c <= x.c2; })[0];
      return m ? { r1: m.r1, c1: m.c1, r2: m.r2, c2: m.c2 } : null;
    },
    congelar: function (h, fila, col) { sheetFreeze[h] = { row: Math.max(0, fila | 0), col: Math.max(0, col | 0) }; vbaRun.estructura = true; },
    congelado: function () { var f = sheetFreeze[activeSheet]; return !!(f && (f.row || f.col)); },
    zoom: function () { return typeof zoomLevel !== 'undefined' ? Math.round(zoomLevel) : 100; },
    ponerZoom: function () {},
    // ── Comentarios y validación ──
    comentario: function (h, r, c) {
      var n = (sheetNotes[h] || {})[id(r, c)];
      if (!n) return '';
      if (typeof n === 'string') return n;
      if (Array.isArray(n)) return n.map(function (x) { return x && x.texto || ''; }).join('\n');
      return n.texto || '';
    },
    ponerComentario: function (h, r, c, texto) {
      var N = sheetNotes[h] || (sheetNotes[h] = {}), cid = id(r, c);
      if (texto === null || texto === '') { delete N[cid]; return; }
      var autor = 'VBA';
      try { autor = typeof autorActual === 'function' ? autorActual() : autor; } catch (e) {}
      N[cid] = [{ texto: String(texto), autor: autor, fecha: new Date().toISOString() }];
    },
    ponerValidacionLista: function (h, b, lista) {
      var V = sheetValidations[h] || (sheetValidations[h] = {}), clave = cellId(b.r1, b.c1) + ':' + cellId(b.r2, b.c2);
      if (!lista) { Object.keys(V).forEach(function (k) { var p = k.split(':'); var a = p[0], z = p[1] || p[0]; if (filaDe(a) <= b.r2 && filaDe(z) >= b.r1 && colDe(a) <= b.c2 && colDe(z) >= b.c1) delete V[k]; }); return; }
      if (lista.length === 1 && String(lista[0]).charAt(0) === '=') {
        var ref = String(lista[0]).slice(1).replace(/\$/g, ''), mm = /^(?:'?([^'!]+)'?!)?([A-Z]+\d+)(?::([A-Z]+\d+))?$/i.exec(ref), ops = [];
        if (mm) { var hh = mm[1] || h, a1 = mm[2].toUpperCase(), z1 = (mm[3] || mm[2]).toUpperCase(); for (var r = filaDe(a1); r <= filaDe(z1); r++) for (var c = colDe(a1); c <= colDe(z1); c++) { var v = String(computeValueEnHoja(hh, cellId(r, c))); if (v !== '') ops.push(v); } }
        V[clave] = ops; return;
      }
      V[clave] = lista.map(String);
    },
    // ── Interfaz ──
    msgbox: function (texto, botones, titulo) { return vbaMsgBox(texto, botones, titulo); },
    inputbox: function (texto, titulo, def, tipo) { return vbaInputBox(texto, titulo, def, tipo); },
    imprimir: function (t) { vbaConsolaAgregar(t); },
    estado: function (t) { var s = document.getElementById('saveStatus'); if (s) s.textContent = t ? '📜 ' + t : ''; },
    pantalla: function (si) { vbaRun.pantalla = !!si; if (si) vbaRefrescarSiHaceFalta(false); },
    calcular: function () { if (typeof invalidarCalculoTodo === 'function') invalidarCalculoTodo(); },
    solver: function (op, a) { if (typeof slvVBA === 'undefined') return 13; var r = slvVBA[op].apply(null, a || []); vbaRefrescarSiHaceFalta(false); return r === undefined ? 0 : r; },
    calculoManual: function () { return typeof calculoManual !== 'undefined' && !!calculoManual; },
    ponerCalculoManual: function (si) { if (typeof calculoManual !== 'undefined') calculoManual = !!si; },
    guardar: function () { autoSave(); },
    nombreLibro: function () { var v = vbaDatos(); return (v && v.archivo) || 'Matriz Contable.xlsm'; },
    usuario: function () { try { return (currentUser && (currentUser.displayName || currentUser.email)) || 'Usuario'; } catch (e) { return 'Usuario'; } },
    exportarPdf: function () { var b = document.getElementById('btnPdf') || document.getElementById('btnPDF'); if (b) b.click(); },
    inicioMacro: function (modo) { vbaInicioMacro(modo); },
    finMacro: function (err) { vbaFinMacro(err); }
  };
  if (typeof vbaAgregarHostFormas === 'function') vbaAgregarHostFormas(host);
  if (typeof vbaAgregarHostFormularios === 'function') vbaAgregarHostFormularios(host);
  return host;
}

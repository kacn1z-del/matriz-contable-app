// ════════════════════════════════════════════════════════════════
// PUENTE: formas, controles y gráficos de la hoja para VBA (Shapes, CheckBoxes, ChartObjects…)
// Cada objeto tiene una referencia estable:
//   'g:<id>'       forma, imagen, botón o gráfico flotante (sheetGraficos)
//   'c:<celda>'    control de celda (sheetControles)
//   'c:<celda>#i'  un botón de opción dentro de un grupo de opciones (control de celda)
//   'grp:<id>'     un grupo de formas (Shapes.Range(…).Group)
// Las medidas que ve VBA están en puntos, contadas desde la esquina de A1 (como Excel).
// ════════════════════════════════════════════════════════════════
var VBA_BASE_NOMBRE_FORMA = { rect: 'Rectangle', ellipse: 'Oval', arrow: 'Straight Arrow Connector', line: 'Straight Connector', text: 'TextBox', imagen: 'Picture', camara: 'Picture',
  boton: 'Button', objeto: 'Object', smartart: 'Diagram', ecuacion: 'TextBox' };
var VBA_BASE_NOMBRE_CONTROL = { checkbox: 'Check Box', combo: 'Drop Down', lista: 'List Box', numero: 'Spinner', deslizante: 'Scroll Bar', radio: 'Option Button', boton: 'Button', estrellas: 'Spinner', etiqueta: 'Label', grupo: 'Group Box', edit: 'Edit Box' };
function vbaPt(px) { return Math.round(px * 0.75 * 100) / 100; }

// ── Geometría de la hoja: columnas y filas en px, relativas a la esquina de A1 ──
function vbaGeometriaBase() {
  var r = { ox: 40, oy: 30, fila: 27, col: 78 };
  var tbl = typeof document !== 'undefined' ? document.getElementById('sheetTable') : null;
  var th0 = tbl && tbl.querySelector('thead th[data-col="0"]'), td0 = tbl && document.getElementById('cell_A1'), tr0 = td0 && td0.closest('tr');
  if (!(th0 && th0.offsetWidth && tr0 && tr0.offsetHeight)) return r;
  r.ox = tbl.offsetLeft + th0.offsetLeft; r.oy = tbl.offsetTop + tr0.offsetTop;
  // Alto de una fila sin alto propio en la hoja dibujada
  var cwA = colWidths[activeSheet] || {};
  for (var f = 0; f < 60; f++) {
    if (typeof cwA['r' + f] === 'number' || (sheetHiddenRows[activeSheet] || []).indexOf(f) !== -1) continue;
    var td = document.getElementById('cell_' + cellId(f, 0)), tr = td && td.closest('tr');
    if (tr && tr.offsetHeight) { r.fila = tr.offsetHeight; break; }
  }
  for (var c = 0; c < 40 && !cwA.anchoEstandar; c++) {
    if (typeof cwA[c] === 'number' || (sheetHiddenCols[activeSheet] || []).indexOf(c) !== -1) continue;
    var th = tbl.querySelector('thead th[data-col="' + c + '"]');
    if (th && th.offsetWidth) { r.col = th.offsetWidth; break; }
  }
  return r;
}
function vbaGeometria(h) {
  var cw = colWidths[h] || {}, ocC = sheetHiddenCols[h] || [], ocR = sheetHiddenRows[h] || [];
  // Hoja que no está en pantalla: el origen y el alto estándar de fila se toman de la hoja que sí está dibujada
  var base = vbaGeometriaBase();
  var ancho = function (c) { return ocC.indexOf(c) !== -1 ? 0 : typeof cw[c] === 'number' ? cw[c] : (cw.anchoEstandar || base.col); };
  var alto = function (r) { return ocR.indexOf(r) !== -1 ? 0 : typeof cw['r' + r] === 'number' ? cw['r' + r] : base.fila; };
  var tbl = h === activeSheet && typeof document !== 'undefined' ? document.getElementById('sheetTable') : null;
  var th0 = tbl && tbl.querySelector('thead th[data-col="0"]'), td0 = tbl && document.getElementById('cell_A1'), tr0 = td0 && td0.closest('tr');
  var dom = !!(th0 && th0.offsetWidth && tr0 && tr0.offsetHeight);
  var ox = dom ? tbl.offsetLeft + th0.offsetLeft : base.ox, oy = dom ? tbl.offsetTop + tr0.offsetTop : base.oy;
  var cacheC = {}, cacheR = {};
  var thDe = function (c) { var th = tbl.querySelector('thead th[data-col="' + c + '"]'); return th && th.offsetWidth ? { x: tbl.offsetLeft + th.offsetLeft - ox, w: th.offsetWidth } : null; };
  var trDe = function (r) { var td = document.getElementById('cell_' + cellId(r, 0)), tr = td && td.closest('tr'); return tr && tr.offsetHeight ? { y: tbl.offsetTop + tr.offsetTop - oy, h: tr.offsetHeight } : null; };
  var col = function (c) {
    if (cacheC[c]) return cacheC[c];
    var r = dom ? thDe(c) : null;
    if (!r) {
      // Sin celda dibujada: se sigue desde la anterior con los anchos guardados
      if (c === 0) r = { x: 0, w: ancho(0) };
      else { var p = col(c - 1); r = { x: p.x + p.w, w: ancho(c) }; }
    }
    return (cacheC[c] = r);
  };
  var fila = function (f) {
    if (cacheR[f]) return cacheR[f];
    var r = dom ? trDe(f) : null;
    if (!r) {
      if (f === 0) r = { y: 0, h: alto(0) };
      else { var p = fila(f - 1); r = { y: p.y + p.h, h: alto(f) }; }
    }
    return (cacheR[f] = r);
  };
  // Para filas o columnas lejanas no se recorre una por una desde el DOM
  var colLejos = function (c) { if (c < 400) return col(c); var b = col(399), x = b.x + b.w; for (var i = 400; i < c; i++) x += ancho(i); return { x: x, w: ancho(c) }; };
  var filaLejos = function (f) { if (f < 2000) return fila(f); var b = fila(1999), y = b.y + b.h; for (var i = 2000; i < f; i++) y += alto(i); return { y: y, h: alto(f) }; };
  return {
    ox: ox, oy: oy,
    rect: function (r, c) { var a = colLejos(c), b = filaLejos(r); return { x: a.x, y: b.y, w: a.w, h: b.h }; },
    celdaEn: function (x, y) {
      var c = 0, r = 0, ac = 0, af = 0, a, b;
      while (c < 16383) { a = c < 400 ? col(c) : { x: ac, w: ancho(c) }; if (x < a.x + a.w) break; ac = a.x + a.w; c++; }
      while (r < 1048575) { b = r < 2000 ? fila(r) : { y: af, h: alto(r) }; if (y < b.y + b.h) break; af = b.y + b.h; r++; }
      return { r: r, c: c };
    }
  };
}


// ── Lista de objetos de una hoja (con nombres al estilo de Excel) ──
// Las formas agrupadas cuentan como un solo objeto (el grupo), como en Excel.
function vbaEntradasObjetos(h) {
  var out = [], todas = [], vistos = {}, lista = sheetGraficos[h] || [];
  lista.forEach(function (g) {
    if (!g || g.id === undefined) return;
    if (g.grupo) {
      var miembros = lista.filter(function (x) { return x.grupo === g.grupo; });
      if (miembros.length > 1) {
        if (!vistos[g.grupo]) { vistos[g.grupo] = 1; var eg = { ref: 'grp:' + g.grupo, grupo: g.grupo, miembros: miembros }; out.push(eg); todas.push(eg); }
        todas.push({ ref: 'g:' + g.id, g: g });
        return;
      }
    }
    var e = { ref: 'g:' + g.id, g: g }; out.push(e); todas.push(e);
  });
  var C = sheetControles[h] || {};
  Object.keys(C).filter(function (k) { return C[k] && C[k].tipo && /^[A-Z]+\d+$/.test(k); })
    .sort(function (a, b) { return filaDe(a) - filaDe(b) || colDe(a) - colDe(b); })
    .forEach(function (cid) {
      var c = C[cid];
      if (c.tipo === 'combo' && c.estilo === 'opciones') (c.items || []).forEach(function (t, i) { var e = { ref: 'c:' + cid + '#' + i, ctrl: c, celda: cid, item: i }; out.push(e); todas.push(e); });
      else { var e = { ref: 'c:' + cid, ctrl: c, celda: cid }; out.push(e); todas.push(e); }
    });
  vbaAsegurarNombres(todas);
  return out;
}
function vbaNombreDeEntrada(e) {
  if (e.miembros) return e.miembros[0].nombreGrupo || '';
  if (e.g) return e.g.nombre || '';
  if (e.item !== undefined) return (e.ctrl.nombresItems || [])[e.item] || '';
  return e.ctrl.nombre || '';
}
function vbaBaseNombre(e) {
  if (e.miembros) return 'Group';
  if (e.g) {
    if (e.g.kind !== 'forma') return 'Chart';
    if (e.g.forma === 'control') return VBA_BASE_NOMBRE_CONTROL[e.g.ctl] || 'Control';
    if (e.g.esCuadroTexto) return 'TextBox';
    if (e.g.forma === 'boton' && e.g.activeX) return 'CommandButton';
    if (e.g.forma === 'rect' && e.g.redondeo > 0) return 'Rounded Rectangle';
    return VBA_BASE_NOMBRE_FORMA[e.g.forma] || 'Shape';
  }
  if (e.item !== undefined) return 'Option Button';
  return VBA_BASE_NOMBRE_CONTROL[e.ctrl.tipo] || 'Control';
}
// Excel numera todos los objetos de la hoja con un mismo contador ("Rectangle 1", "Check Box 2"…)
function vbaAsegurarNombres(entradas) {
  var max = 0;
  entradas.forEach(function (e) { var m = /\s(\d+)$/.exec(vbaNombreDeEntrada(e)); if (m) max = Math.max(max, +m[1]); });
  entradas.forEach(function (e) {
    if (vbaNombreDeEntrada(e)) return;
    var n = vbaBaseNombre(e) + ' ' + (++max);
    if (e.miembros) e.miembros.forEach(function (m) { m.nombreGrupo = n; });
    else if (e.g) e.g.nombre = n;
    else if (e.item !== undefined) { var arr = e.ctrl.nombresItems || (e.ctrl.nombresItems = []); arr[e.item] = n; }
    else e.ctrl.nombre = n;
  });
}
function vbaEntrada(h, ref) {
  var m = /^grp:(.*)$/.exec(ref);
  if (m) { var mi = (sheetGraficos[h] || []).filter(function (x) { return String(x.grupo) === m[1]; }); return mi.length ? { ref: ref, grupo: mi[0].grupo, miembros: mi } : null; }
  m = /^g:(.*)$/.exec(ref);
  if (m) { var g = (sheetGraficos[h] || []).filter(function (x) { return String(x.id) === m[1]; })[0]; return g ? { ref: ref, g: g } : null; }
  m = /^c:([A-Z]+\d+)(?:#(\d+))?$/.exec(ref);
  if (!m) return null;
  var c = (sheetControles[h] || {})[m[1]];
  if (!c) return null;
  if (m[2] !== undefined) { if (!(c.tipo === 'combo' && c.estilo === 'opciones') || +m[2] >= (c.items || []).length) return null; return { ref: ref, ctrl: c, celda: m[1], item: +m[2] }; }
  return { ref: ref, ctrl: c, celda: m[1] };
}
function vbaItemsControl(h, c) {
  if (c.items && c.items.length) return c.items.map(String);
  var r = String(c.rango || '').trim(); if (!r) return [];
  if (!/!/.test(r) && h !== activeSheet) r = ctlRefHoja(h) + '!' + r;
  try { return rangeVals(r).map(function (v) { return String(v === undefined || v === null ? '' : v); }).filter(function (v) { return v !== ''; }); } catch (e) { return []; }
}
function vbaEsVerdadero(v) { return v === true || /^(verdadero|true|1)$/i.test(String(v)); }
function vbaCajaDe(lista) {
  var x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  lista.forEach(function (g) { x1 = Math.min(x1, g.x); y1 = Math.min(y1, g.y); x2 = Math.max(x2, g.x + g.w); y2 = Math.max(y2, g.y + g.h); });
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

// ── Describe un objeto como lo ve VBA ──
function vbaDescribirObjeto(h, e, geo, host, orden) {
  var d = { ref: e.ref, nombre: vbaNombreDeEntrada(e), orden: orden, id: orden };
  if (e.miembros) {
    var B = vbaCajaDe(e.miembros);
    d.clase = 'grupo'; d.forma = ''; d.tipoMso = 6; d.autoShape = -2;
    d.left = vbaPt(B.x - geo.ox); d.top = vbaPt(B.y - geo.oy); d.width = vbaPt(B.w); d.height = vbaPt(B.h);
    d.visible = e.miembros.some(function (m) { return !m.oculto; });
    d.texto = ''; d.relleno = ''; d.linea = ''; d.tam = 11; d.alinear = 'center'; d.macro = e.miembros[0].macro || ''; d.alt = '';
    d.miembros = e.miembros.map(function (m) { return 'g:' + m.id; });
    return d;
  }
  if (e.g) {
    var g = e.g, esG = g.kind !== 'forma';
    d.left = vbaPt(g.x - geo.ox); d.top = vbaPt(g.y - geo.oy); d.width = vbaPt(g.w); d.height = vbaPt(g.h);
    d.visible = !g.oculto;
    d.macro = g.macro || ''; d.alt = g.alt || '';
    d.enGrupo = !!g.grupo && (sheetGraficos[h] || []).filter(function (x) { return x.grupo === g.grupo; }).length > 1;
    if (g.forma === 'control') {
      d.clase = 'control'; d.forma = 'control'; d.ctl = g.ctl; d.activeX = !!g.activeX;
      d.tipoMso = g.activeX ? 12 : 8; d.autoShape = -2;
      d.texto = String(g.texto == null ? '' : g.texto); d.celda = g.vinculo || '';
      d.relleno = ''; d.linea = ''; d.sinBorde = true; d.grosor = 0.75; d.colorTexto = '#000000'; d.negrita = false; d.tam = 10; d.alinear = 'left'; d.alinearV = '';
      if (g.ctl === 'checkbox') { var si = ctlEsSi(ctlValor(g, h)); d.valor = g.activeX ? si : si ? 1 : -4146; }
      else if (g.ctl === 'radio') { var on = ctlOpcionMarcada(g, h); d.valor = g.activeX ? on : on ? 1 : -4146; }
      else if (g.ctl === 'combo' || g.ctl === 'lista') {
        d.items = ctlItems(g, h); d.rangoLista = g.items && g.items.length ? '' : String(g.rango || '');
        d.listIndex = ctlIndice(g, h); d.valor = g.activeX && g.modo === 'texto' ? ctlValor(g, h) : d.listIndex;
        d.texto = d.listIndex > 0 ? (d.items[d.listIndex - 1] || '') : '';
      } else if (g.ctl === 'numero' || g.ctl === 'deslizante') { var l = ctlLimites(g); d.valor = ctlNumero(g, h); d.min = l.min; d.max = l.max; d.paso = l.paso; }
      else d.valor = 0;
      return d;
    }
    d.clase = esG ? 'grafico' : 'forma';
    d.forma = esG ? '' : (g.esCuadroTexto ? 'text' : g.forma);
    if (!esG && g.forma === 'boton') { d.ctl = 'boton'; d.valor = 0; }
    d.activeX = !!g.activeX;
    d.texto = esG ? '' : String(g.texto == null ? '' : g.texto);
    d.relleno = g.relleno || ''; d.linea = g.color || ''; d.sinBorde = !!g.sinBorde;
    d.grosor = vbaPt(g.anchoBorde || (g.forma === 'line' || g.forma === 'arrow' ? 3 : 2.5));
    d.colorTexto = g.colorTexto || (g.forma === 'boton' ? '#000000' : ''); d.negrita = !!g.negrita; d.tam = vbaPt(g.tam || 14);
    d.alinear = g.alinear || 'center'; d.alinearV = g.alinearV || '';
    d.progId = g.progId || '';
    if (esG) {
      d.tipoMso = 3; d.autoShape = -2;
      d.titulo = typeof tituloVisibleGrafico === 'function' ? tituloVisibleGrafico(g) : String(g.titulo || '');
      d.tipoGrafico = g.tipo; d.leyenda = g.leyenda !== 'no';
      d.etiquetas = !!g.etiquetas && g.etiquetas !== 'no' && g.etiquetas !== 'auto';
    } else {
      var f = d.forma;
      d.tipoMso = f === 'boton' ? (g.activeX ? 12 : 8) : f === 'imagen' || f === 'camara' ? 13 : f === 'text' || f === 'ecuacion' ? 17 : f === 'line' || f === 'arrow' ? 9 : f === 'objeto' ? 7 : f === 'smartart' ? 24 : 1;
      d.autoShape = f === 'rect' ? (g.redondeo > 0 ? 5 : 1) : f === 'ellipse' ? 9 : f === 'text' ? 1 : -2;
    }
    return d;
  }
  var c = e.ctrl, cid = e.celda, r = filaDe(cid), col = colDe(cid), R = geo.rect(r, col);
  d.clase = 'control'; d.ctl = e.item !== undefined ? 'radio' : c.tipo; d.activeX = !!c.activeX; d.enCelda = true;
  d.left = vbaPt(R.x); d.top = vbaPt(R.y); d.width = vbaPt(R.w); d.height = vbaPt(R.h);
  d.visible = true; d.relleno = c.color || ''; d.linea = ''; d.sinBorde = false; d.grosor = 0.75; d.colorTexto = '#000000'; d.negrita = false; d.tam = 11; d.alinear = 'left'; d.alinearV = '';
  d.tipoMso = c.activeX ? 12 : 8; d.autoShape = -2;
  d.macro = c.tipo === 'boton' ? String(c.accion || '').replace(/^(vba|macro):/, '') : (c.macro || '');
  d.alt = '';
  d.celda = c.tipo === 'boton' ? '' : cid;
  var crudo = host.leerValor(h, r, col);
  if (e.item !== undefined) {
    d.texto = String((c.items || [])[e.item] || '');
    d.valor = Number(crudo) === e.item + 1 ? 1 : -4146;
  } else if (c.tipo === 'checkbox' || c.tipo === 'radio') {
    var siC = typeof esCasillaMarcada === 'function' && c.tipo === 'checkbox' ? esCasillaMarcada(c, computeValueEnHoja(h, cid)) : vbaEsVerdadero(crudo);
    d.texto = c.texto || (c.tipo === 'checkbox' ? d.nombre : '');
    d.valor = c.activeX ? !!siC : siC ? 1 : -4146;
  } else if (c.tipo === 'combo' || c.tipo === 'lista') {
    d.items = vbaItemsControl(h, c);
    d.rangoLista = c.items && c.items.length ? '' : String(c.rango || '');
    var idx = c.modo === 'texto' ? d.items.indexOf(String(crudo)) + 1 : (parseInt(crudo, 10) || 0);
    d.listIndex = idx; d.valor = idx; d.texto = idx > 0 ? (d.items[idx - 1] || '') : '';
  } else if (c.tipo === 'numero' || c.tipo === 'deslizante' || c.tipo === 'estrellas') {
    d.valor = Number(crudo) || 0; d.min = c.min !== undefined ? +c.min : 0; d.max = c.max !== undefined ? +c.max : (c.tipo === 'estrellas' ? 5 : 100); d.paso = c.paso !== undefined ? +c.paso : 1; d.texto = '';
  } else if (c.tipo === 'boton') {
    d.texto = c.texto || 'Botón'; d.valor = 0;
  } else { d.texto = ''; d.valor = crudo; }
  return d;
}

// ── Gráfico: datos desde un rango (SetSourceData / AddChart con selección) ──
function vbaRefRango(hGraf, hoja, r1, c1, r2, c2) {
  var pref = hoja === hGraf ? '' : ctlRefHoja(hoja) + '!';
  return pref + colLetter(c1) + (r1 + 1) + (r1 === r2 && c1 === c2 ? '' : ':' + colLetter(c2) + (r2 + 1));
}
function vbaFuenteGrafico(hGraf, f, host) {
  var v = function (r, c) { return host.leerValor(f.hoja, r, c); };
  var esTxt = function (r, c) { var x = v(r, c); return typeof x === 'string' && x !== ''; };
  var esquinaVacia = v(f.r1, f.c1) === '';
  var porFilas = f.porFilas !== undefined ? f.porFilas : (f.c2 - f.c1 > f.r2 - f.r1 && f.r2 > f.r1);
  if (porFilas) {
    var conEncF = f.c2 > f.c1 && (function () { for (var r = f.r1 + (f.r2 > f.r1 ? 1 : 0); r <= f.r2; r++) if (esTxt(r, f.c1)) return true; return false; })();
    var c0f = conEncF ? f.c1 + 1 : f.c1, conEtqF = f.r2 > f.r1 && (esTxt(f.r1, c0f) || (conEncF && esquinaVacia)), r0f = conEtqF ? f.r1 + 1 : f.r1;
    var sf = [];
    for (var rr = r0f; rr <= f.r2; rr++) { var s1 = { rango: vbaRefRango(hGraf, f.hoja, rr, c0f, rr, f.c2) }; if (conEncF) s1.nombreRango = vbaRefRango(hGraf, f.hoja, rr, f.c1, rr, f.c1); sf.push(s1); }
    if (!sf.length) throw new MotorVBA.ErrorVBA(1004, 'El rango no tiene filas con datos para el gráfico.');
    return { rango: sf[0].rango, rango2: '', rangoEtiquetas: conEtqF ? vbaRefRango(hGraf, f.hoja, f.r1, c0f, f.r1, f.c2) : '', series: sf };
  }
  var conEnc = f.r2 > f.r1 && (function () { for (var c = f.c1 + (f.c2 > f.c1 ? 1 : 0); c <= f.c2; c++) if (esTxt(f.r1, c)) return true; return false; })();
  var r0 = conEnc ? f.r1 + 1 : f.r1;
  var conEtq = f.c2 > f.c1 && (esTxt(r0, f.c1) || (conEnc && esquinaVacia));
  var c0 = conEtq ? f.c1 + 1 : f.c1;
  var series = [];
  for (var c = c0; c <= f.c2; c++) { var s = { rango: vbaRefRango(hGraf, f.hoja, r0, c, f.r2, c) }; if (conEnc) s.nombreRango = vbaRefRango(hGraf, f.hoja, f.r1, c, f.r1, c); series.push(s); }
  if (!series.length) throw new MotorVBA.ErrorVBA(1004, 'El rango no tiene columnas con datos para el gráfico.');
  return { rango: series[0].rango, rango2: '', rangoEtiquetas: conEtq ? vbaRefRango(hGraf, f.hoja, r0, f.c1, f.r2, f.c1) : '', series: series };
}
// Lee los datos del gráfico como si su hoja estuviera activa (los rangos sin hoja son de la hoja del gráfico)
function vbaEnHoja(h, fn) { var antes = activeSheet; activeSheet = h; try { return fn(); } finally { activeSheet = antes; } }
// Para cambiar series hace falta la forma "explícita": una lista con el rango de cada serie
function vbaSeriesExplicitas(h, g) {
  var f = g.fuente;
  if (f && f.series && f.series.length) return f.series;
  if (g.pivote || ['prevision', 'velas', 'gantt', 'treemap', 'sunburst', 'boxplot', 'heat', 'mapa_cr', 'mapa_mundo', 'mapa_ca'].indexOf(g.tipo) !== -1)
    throw new MotorVBA.ErrorVBA(1004, 'Las series de este tipo de gráfico no se pueden cambiar desde VBA.');
  var d = vbaEnHoja(h, function () { return datosDeGrafico(g); });
  var nueva = { rangoEtiquetas: '', series: [] };
  if (f && (esRangoMultiColumna(f.rango) || g.porFilas)) {
    var p = String(f.rango).split(':'), pref = /!/.test(p[0]) ? p[0].replace(/!.*$/, '') : '', hojaR = pref ? pref.replace(/^'(.*)'$/, '$1').replace(/''/g, "'") : h;
    var a = p[0].replace(/^.*!/, ''), z = (p[1] || p[0]).replace(/^.*!/, '');
    var b = { hoja: hojaR, r1: filaDe(a), c1: colDe(a), r2: filaDe(z), c2: colDe(z), porFilas: !!g.porFilas };
    var fx = vbaFuenteGrafico(h, b, vbaHostActivo());
    nueva = { rangoEtiquetas: f.rangoEtiquetas || fx.rangoEtiquetas, series: fx.series };
    if (f.rango2) nueva.series.push({ rango: f.rango2 });
  } else if (f) {
    var nombres = typeof nombresSeriesGrafico === 'function' ? nombresSeriesGrafico(g) : [];
    ['rango', 'rango2', 'rango3', 'rango4'].forEach(function (k, i) { if (f[k]) { var s = { rango: f[k] }; if (nombres[i]) s.nombre = nombres[i]; nueva.series.push(s); } });
    nueva.rangoEtiquetas = f.rangoEtiquetas || '';
  } else {
    (d.series || []).forEach(function (s, i) { nueva.series.push({ valoresFijos: (s.valores || []).slice(), nombre: s.nombre || ('Serie ' + (i + 1)) }); });
    nueva.etiquetasFijas = (d.labels || []).slice();
  }
  if (!nueva.series.length) nueva.series.push({ valoresFijos: [], nombre: 'Serie 1' });
  g.fuente = { rango: nueva.series[0].rango || '', rango2: '', rangoEtiquetas: nueva.rangoEtiquetas, series: nueva.series };
  if (nueva.etiquetasFijas) g.fuente.etiquetasFijas = nueva.etiquetasFijas;
  delete g.estatico;
  return g.fuente.series;
}
var vbaHostGuardado = null;
function vbaHostActivo() { return vbaHostGuardado; }
function vbaRefDeValor(hGraf, v) {
  // v: { rango: {hoja,r1,c1,r2,c2} } o { arreglo: [...] }
  if (v && v.rango) return vbaRefRango(hGraf, v.rango.hoja, v.rango.r1, v.rango.c1, v.rango.r2, v.rango.c2);
  return null;
}

function vbaSoltarDibujo(g) {
  try { var el = typeof elementoDeObjeto === 'function' ? elementoDeObjeto(g) : null; if (el) el.remove(); } catch (e) {}
}
// Carga una imagen (URL, data: o elegida por la persona) → { src, w, h } en px
function vbaCargarImagen(archivo) {
  var leerBlob = function (blob) {
    return new Promise(function (ok, mal) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { mal(new Error('No se pudo leer la imagen')); }; fr.readAsDataURL(blob); });
  };
  var medir = function (src) {
    return new Promise(function (ok, mal) { var im = new Image(); im.onload = function () { ok({ src: src, w: im.naturalWidth, h: im.naturalHeight }); }; im.onerror = function () { mal(new MotorVBA.ErrorVBA(1004, 'El archivo no es una imagen que se pueda mostrar.')); }; im.src = src; });
  };
  var t = String(archivo || '').trim();
  if (/^data:image\//i.test(t)) return medir(t);
  var elegir = function (motivo) {
    var nombre = t.split(/[\\\/]/).pop();
    if (vbaRun.corriendo) vbaPintar(false);
    return vbaDialogo({ titulo: 'Insertar imagen', icono: '🖼', texto: motivo + (nombre ? '\n\nArchivo pedido: «' + nombre + '»' : '') + '\n\nElegila desde tu dispositivo para continuar.',
      botones: [{ texto: 'Cancelar', valor: 0, cancelar: true }, { texto: 'Elegir imagen…', valor: 1, ok: true }] }).then(function (r) {
      if (r.valor !== 1) throw new MotorVBA.ErrorVBA(1004, 'No se insertó la imagen «' + (nombre || t) + '»: no se eligió el archivo.');
      return new Promise(function (ok, mal) {
        var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
        var listo = false;
        inp.addEventListener('change', function () { listo = true; var f = inp.files && inp.files[0]; inp.remove(); if (!f) { mal(new MotorVBA.ErrorVBA(1004, 'No se eligió ninguna imagen.')); return; } leerBlob(f).then(medir).then(ok, mal); });
        inp.addEventListener('cancel', function () { if (listo) return; listo = true; inp.remove(); mal(new MotorVBA.ErrorVBA(1004, 'No se eligió ninguna imagen.')); });
        document.body.appendChild(inp); inp.click();
      });
    });
  };
  if (/^https?:\/\//i.test(t)) {
    return fetch(t).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(leerBlob).then(medir)
      .catch(function () { return elegir('No se pudo descargar la imagen de internet (el sitio no lo permite o no hay conexión).'); });
  }
  return elegir('La macro quiere insertar una imagen de la computadora donde se escribió. La matriz no puede abrir rutas de archivos por su cuenta.');
}

function vbaAgregarHostFormas(host) {
  vbaHostGuardado = host;
  var leerSiNo = function (h, cid) { return host.leerValor(h, filaDe(cid), colDe(cid)); };
  var escribirCelda = function (h, cid, v) { host.escribir(h, filaDe(cid), colDe(cid), v); };
  var error = function (n, t) { return new MotorVBA.ErrorVBA(n, t); };
  host.objetos = function (h) {
    vbaHojaOk(h);
    var geo = vbaGeometria(h);
    return vbaEntradasObjetos(h).map(function (e, i) { return vbaDescribirObjeto(h, e, geo, host, i + 1); });
  };
  host.objeto = function (h, ref) {
    var todas = vbaEntradasObjetos(h), i = -1;
    for (var k = 0; k < todas.length; k++) if (todas[k].ref === ref) { i = k; break; }
    if (i === -1) { var e = vbaEntrada(h, ref); return e ? vbaDescribirObjeto(h, e, vbaGeometria(h), host, 0) : null; }
    return vbaDescribirObjeto(h, todas[i], vbaGeometria(h), host, i + 1);
  };
  host.rectCelda = function (h, r, c) { var R = vbaGeometria(h).rect(r, c); return { left: vbaPt(R.x), top: vbaPt(R.y), width: vbaPt(R.w), height: vbaPt(R.h) }; };
  host.celdaEnPunto = function (h, x, y) { return vbaGeometria(h).celdaEn(x / 0.75, y / 0.75); };
  host.cambiarObjeto = function (h, ref, prop, v) {
    var e = vbaEntrada(h, ref);
    if (!e) throw error(-2147024809, 'El objeto ya no existe (se eliminó).');
    vbaRun.estructura = true;
    if (e.miembros) return cambiarGrupo(h, e, prop, v);
    if (e.g) return cambiarFlotante(h, e, prop, v);
    return cambiarControl(h, e, prop, v);
  };
  function cambiarGrupo(h, e, prop, v) {
    var geo = vbaGeometria(h), B = vbaCajaDe(e.miembros);
    e.miembros.forEach(vbaSoltarDibujo);
    switch (prop) {
      case 'nombre': e.miembros.forEach(function (m) { m.nombreGrupo = String(v); }); return;
      case 'left': case 'top': {
        var d = prop === 'left' ? geo.ox + v / 0.75 - B.x : geo.oy + v / 0.75 - B.y;
        e.miembros.forEach(function (m) { if (prop === 'left') m.x = Math.round(m.x + d); else m.y = Math.round(m.y + d); delete m.anclaExcel; });
        return;
      }
      case 'width': case 'height': {
        var nuevo = Math.max(4, v / 0.75), f = nuevo / Math.max(1, prop === 'width' ? B.w : B.h);
        e.miembros.forEach(function (m) {
          if (prop === 'width') { m.x = Math.round(B.x + (m.x - B.x) * f); m.w = Math.max(2, Math.round(m.w * f)); }
          else { m.y = Math.round(B.y + (m.y - B.y) * f); m.h = Math.max(2, Math.round(m.h * f)); }
          delete m.anclaExcel;
        });
        return;
      }
      case 'visible': e.miembros.forEach(function (m) { if (v) delete m.oculto; else m.oculto = true; }); return;
      case 'orden': {
        var arr = sheetGraficos[h]; e.miembros.forEach(function (m) { arr.splice(arr.indexOf(m), 1); });
        if (v === 'atras') Array.prototype.unshift.apply(arr, e.miembros); else Array.prototype.push.apply(arr, e.miembros);
        return;
      }
    }
    // Relleno, línea, texto, macro…: se aplica a cada forma del grupo (como Excel)
    e.miembros.forEach(function (m) { try { cambiarFlotante(h, { ref: 'g:' + m.id, g: m }, prop, v); } catch (x) {} });
  }
  function cambiarFlotante(h, e, prop, v) {
    var g = e.g, geo = vbaGeometria(h), esG = g.kind !== 'forma', esCtl = g.forma === 'control';
    vbaSoltarDibujo(g);
    switch (prop) {
      case 'nombre': g.nombre = String(v); return;
      case 'left': g.x = Math.round(geo.ox + v / 0.75); delete g.anclaExcel; return;
      case 'top': g.y = Math.round(geo.oy + v / 0.75); delete g.anclaExcel; return;
      case 'width': g.w = Math.max(esG ? 120 : 2, Math.round(v / 0.75)); delete g.anclaExcel; if (g.forma === 'imagen') g.ratio = g.w / Math.max(1, g.h); return;
      case 'height': g.h = Math.max(esG ? 90 : 2, Math.round(v / 0.75)); delete g.anclaExcel; if (g.forma === 'imagen') g.ratio = g.w / Math.max(1, g.h); return;
      case 'visible': if (v) delete g.oculto; else g.oculto = true; return;
      case 'macro': if (v) g.macro = String(v); else delete g.macro; return;
      case 'alt': g.alt = String(v); return;
      case 'orden': {
        var arr = sheetGraficos[h], i = arr.indexOf(g); arr.splice(i, 1);
        if (v === 'atras') arr.unshift(g); else arr.push(g);
        return;
      }
    }
    if (esCtl) return cambiarControlFlotante(h, g, prop, v);
    switch (prop) {
      case 'texto': if (!esG) g.texto = String(v); return;
      case 'relleno': g.relleno = v; return;
      case 'rellenoVisible':
        if (v) { if (!g.relleno) g.relleno = g._rellenoAntes || (g.esCuadroTexto ? '#ffffff' : '#4472c4'); }
        else { if (g.relleno) g._rellenoAntes = g.relleno; g.relleno = ''; }
        return;
      case 'linea': g.color = v; return;
      case 'lineaVisible': if (v) delete g.sinBorde; else g.sinBorde = true; return;
      case 'grosor': g.anchoBorde = Math.max(0.5, Math.round(v / 0.75 * 10) / 10); return;
      case 'colorTexto': g.colorTexto = v; return;
      case 'negrita': if (v) g.negrita = true; else delete g.negrita; return;
      case 'tam': g.tam = Math.max(4, Math.round(v / 0.75)); return;
      case 'alinear': g.alinear = v; return;
      case 'alinearV': g.alinearV = v; return;
      case 'titulo': if (esG) g.titulo = String(v); return;
      case 'tipoGrafico': if (esG) { g.tipo = v; delete g.cacheDatos; } return;
      case 'leyenda': if (esG) { if (v) { if (g.leyenda === 'no') delete g.leyenda; } else g.leyenda = 'no'; } return;
      case 'etiquetas': if (esG) g.etiquetas = v ? 'valor' : 'no'; return;
      case 'fuente': if (esG) { g.fuente = vbaFuenteGrafico(h, v, host); delete g.estatico; delete g.seriesCfg; delete g.coloresPunto; } return;
      case 'porFilas': if (esG) { if (g.fuente && g.fuente.series) throw error(1004, 'Para cambiar filas por columnas volvé a indicar el rango con SetSourceData … PlotBy.'); g.porFilas = !!v; } return;
    }
    if (g.forma === 'boton' && (prop === 'valor' || prop === 'listIndex')) return;
    throw error(438, 'Esta forma no admite esa propiedad.');
  }
  function cambiarControlFlotante(h, g, prop, v) {
    switch (prop) {
      case 'texto': if (g.ctl === 'combo' || g.ctl === 'lista') return; g.texto = String(v); return;
      case 'valor': case 'listIndex': {
        if (g.ctl === 'checkbox') { ctlEscribir(g, h, typeof v === 'boolean' ? v : typeof v === 'number' ? v === 1 : vbaEsVerdadero(v)); return; }
        if (g.ctl === 'radio') { ctlElegirOpcion(g, h, typeof v === 'boolean' ? v : typeof v === 'number' ? v === 1 : vbaEsVerdadero(v)); return; }
        if (g.ctl === 'combo' || g.ctl === 'lista') {
          var it = ctlItems(g, h), n = typeof v === 'string' && !/^\d+$/.test(v) ? it.indexOf(v) + 1 : Math.round(Number(v) || 0);
          if (n < 0 || n > it.length) throw error(1004, 'El índice ' + n + ' está fuera de la lista (tiene ' + it.length + ' elementos).');
          ctlPonerIndice(g, h, n); return;
        }
        if (g.ctl === 'numero' || g.ctl === 'deslizante') { ctlPonerNumero(g, h, Number(v) || 0); return; }
        if (g.ctl === 'edit') { g.texto = String(v); return; }
        return;
      }
      case 'celda': {
        var nueva = String(v || '').replace(/\$/g, '');
        if (!nueva) { var actual = ctlValor(g, h); delete g.vinculo; g.valor = actual; return; }
        if (!ctlCeldaDe({ vinculo: nueva }, h)) throw error(1004, 'La celda vinculada no es válida: ' + v);
        var val = g.ctl === 'radio' ? null : ctlValor(g, h);
        if (g.ctl === 'radio') {
          // Todo el grupo comparte la celda
          var gr = ctlGrupoDe(g, h), marc = -1; gr.forEach(function (x, k) { if (ctlOpcionMarcada(x, h)) marc = k; });
          gr.forEach(function (x) { x.vinculo = nueva; });
          ctlEscribir(g, h, marc >= 0 ? marc + 1 : '');
          return;
        }
        g.vinculo = nueva;
        if (val !== '' && val !== undefined) ctlEscribir(g, h, val);
        return;
      }
      case 'rangoLista': if (g.ctl === 'combo' || g.ctl === 'lista') { if (v) { g.rango = String(v); delete g.items; } else { delete g.rango; g.items = []; } } return;
      case 'items': if (g.ctl === 'combo' || g.ctl === 'lista') { g.items = v.map(String); delete g.rango; } return;
      case 'min': g.min = v; return;
      case 'max': g.max = v; return;
      case 'paso': g.paso = v; return;
      case 'pasoGrande': g.pasoGrande = v; return;
      case 'relleno': case 'rellenoVisible': case 'linea': case 'lineaVisible': case 'grosor': case 'colorTexto': case 'negrita': case 'tam': case 'alinear': case 'alinearV': return;
    }
    throw error(438, 'Este control no admite esa propiedad.');
  }
  // Control que vive en una celda → control flotante encima de la hoja (para moverlo, cambiarle el tamaño u ocultarlo)
  function sacarDeCelda(h, e) {
    var c = e.ctrl, cid = e.celda, C = sheetControles[h], geo = vbaGeometria(h), R = geo.rect(filaDe(cid), colDe(cid));
    var lista = sheetGraficos[h] || (sheetGraficos[h] = []);
    var base = { kind: 'forma', x: Math.round(geo.ox + R.x), y: Math.round(geo.oy + R.y), w: Math.max(16, R.w), h: Math.max(14, R.h), color: '#6b7280', relleno: '', tam: 13, flip: 0 };
    var nuevo = function (o) { var g = Object.assign({ id: nuevoIdGrafico() + lista.length }, base, o); lista.push(g); return g; };
    var res;
    if (c.tipo === 'boton') {
      res = nuevo({ forma: 'boton', texto: c.texto || 'Botón', relleno: c.color || '#e5e7eb', nombre: c.nombre, macro: String(c.accion || '').replace(/^(vba|macro):/, '') || undefined });
    } else if (c.tipo === 'combo' && c.estilo === 'opciones') {
      var alto = Math.max(16, Math.min(22, R.h));
      (c.items || []).forEach(function (t, i) {
        var g = nuevo({ forma: 'control', ctl: 'radio', texto: t, vinculo: cid, y: base.y + i * alto, h: alto, nombre: (c.nombresItems || [])[i] || undefined, macro: c.macro });
        if (i === e.item) res = g;
      });
    } else {
      var ctl = { checkbox: 'checkbox', combo: 'combo', lista: 'lista', numero: 'numero', deslizante: 'deslizante' }[c.tipo];
      if (!ctl) throw error(1004, 'Este control de celda (' + c.tipo + ') no se puede mover ni ocultar.');
      var o = { forma: 'control', ctl: ctl, vinculo: cid, nombre: c.nombre, macro: c.macro, texto: c.texto || '' };
      if (c.items) o.items = c.items.slice(); if (c.rango) o.rango = c.rango; if (c.modo) o.modo = c.modo;
      if (c.min !== undefined) o.min = c.min; if (c.max !== undefined) o.max = c.max; if (c.paso !== undefined) o.paso = c.paso;
      if (ctl === 'checkbox' && (c.valorSi || c.valorNo)) { var vv = computeValueEnHoja(h, cid); escribirCelda(h, cid, typeof esCasillaMarcada === 'function' ? esCasillaMarcada(c, vv) : vbaEsVerdadero(vv)); }
      res = nuevo(o);
    }
    Object.keys(res).forEach(function (k) { if (res[k] === undefined) delete res[k]; });
    delete C[cid];
    return res;
  }
  function cambiarControl(h, e, prop, v) {
    var c = e.ctrl, cid = e.celda, C = sheetControles[h];
    if (/^(left|top|width|height|visible)$/.test(prop)) {
      var g = sacarDeCelda(h, e);
      cambiarFlotante(h, { ref: 'g:' + g.id, g: g }, prop, v);
      return 'g:' + g.id;
    }
    switch (prop) {
      case 'nombre':
        if (e.item !== undefined) { var arr = c.nombresItems || (c.nombresItems = []); arr[e.item] = String(v); }
        else c.nombre = String(v);
        return;
      case 'texto':
        if (e.item !== undefined) { c.items = c.items.slice(); c.items[e.item] = String(v); }
        else if (c.tipo === 'checkbox' || c.tipo === 'radio' || c.tipo === 'boton') c.texto = String(v);
        return;
      case 'macro':
        if (c.tipo === 'boton') c.accion = v ? 'vba:' + v : '';
        else if (v) c.macro = String(v); else delete c.macro;
        return;
      case 'relleno': if (c.tipo === 'boton') c.color = v; return;
      case 'valor': case 'listIndex': {
        if (e.item !== undefined) {
          var on = v === true || (typeof v === 'number' && v === 1) || (typeof v === 'string' && vbaEsVerdadero(v));
          var actual = Number(leerSiNo(h, cid));
          if (on) escribirCelda(h, cid, e.item + 1); else if (actual === e.item + 1) escribirCelda(h, cid, '');
          return;
        }
        if (c.tipo === 'checkbox') {
          var marcar = typeof v === 'boolean' ? v : typeof v === 'number' ? v === 1 : vbaEsVerdadero(v);
          if (c.valorSi || c.valorNo) escribirCelda(h, cid, marcar ? (c.valorSi || 'VERDADERO') : (c.valorNo || 'FALSO'));
          else escribirCelda(h, cid, marcar);
          return;
        }
        if (c.tipo === 'radio') {
          var si = typeof v === 'boolean' ? v : typeof v === 'number' ? v === 1 : vbaEsVerdadero(v);
          if (si && c.grupo) Object.keys(C).forEach(function (k) { if (k !== cid && C[k].tipo === 'radio' && C[k].grupo === c.grupo) escribirCelda(h, k, false); });
          escribirCelda(h, cid, si);
          return;
        }
        if (c.tipo === 'combo' || c.tipo === 'lista') {
          var items = vbaItemsControl(h, c), n;
          if (typeof v === 'string' && c.modo === 'texto' && !/^\d+$/.test(v)) n = items.indexOf(v) + 1;
          else n = Math.round(Number(v) || 0);
          if (n < 0 || n > items.length) throw error(1004, 'El índice ' + n + ' está fuera de la lista (tiene ' + items.length + ' elementos).');
          escribirCelda(h, cid, n === 0 ? '' : c.modo === 'texto' ? items[n - 1] : n);
          return;
        }
        if (c.tipo === 'numero' || c.tipo === 'deslizante' || c.tipo === 'estrellas') {
          var x = Number(v) || 0, mn = c.min !== undefined ? +c.min : 0, mx = c.max !== undefined ? +c.max : (c.tipo === 'estrellas' ? 5 : 100);
          escribirCelda(h, cid, Math.min(mx, Math.max(mn, x)));
          return;
        }
        return;
      }
      case 'celda': {
        if (c.tipo === 'boton') return;
        var nueva = String(v).toUpperCase();
        if (/!/.test(nueva) || !/^[A-Z]+\d+$/.test(nueva)) { var g2 = sacarDeCelda(h, e); cambiarControlFlotante(h, g2, 'celda', v); return 'g:' + g2.id; }
        if (nueva === cid) return;
        if (C[nueva]) { var g3 = sacarDeCelda(h, e); cambiarControlFlotante(h, g3, 'celda', nueva); return 'g:' + g3.id; }
        var val = leerSiNo(h, cid);
        C[nueva] = c; delete C[cid];
        if (val !== '') escribirCelda(h, nueva, val);
        return 'c:' + nueva + (e.item !== undefined ? '#' + e.item : '');
      }
      case 'rangoLista': if (c.tipo === 'combo' || c.tipo === 'lista') { if (v) { c.rango = String(v); delete c.items; } else { delete c.rango; c.items = []; } } return;
      case 'items':
        if (e.item !== undefined) return;
        if (c.tipo === 'combo' || c.tipo === 'lista') { c.items = v.map(String); delete c.rango; if (!c.modo) c.modo = 'numero'; }
        return;
      case 'min': c.min = v; return;
      case 'max': c.max = v; return;
      case 'paso': c.paso = v; return;
      case 'pasoGrande': case 'alt': case 'orden':
      case 'linea': case 'lineaVisible': case 'rellenoVisible': case 'grosor': case 'colorTexto': case 'negrita': case 'tam': case 'alinear': case 'alinearV':
        return;
    }
    throw error(438, 'Este control no admite esa propiedad.');
  }
  host.borrarObjeto = function (h, ref) {
    var e = vbaEntrada(h, ref); if (!e) return;
    vbaRun.estructura = true;
    var quitar = function (g) { vbaSoltarDibujo(g); var arr = sheetGraficos[h], i = arr.indexOf(g); if (i !== -1) arr.splice(i, 1); };
    if (e.miembros) { e.miembros.forEach(quitar); if (!sheetGraficos[h].length) delete sheetGraficos[h]; return; }
    if (e.g) { quitar(e.g); if (!sheetGraficos[h].length) delete sheetGraficos[h]; return; }
    var C = sheetControles[h];
    if (e.item !== undefined) {
      var c = e.ctrl; c.items = c.items.slice(); c.items.splice(e.item, 1);
      if (c.nombresItems) { c.nombresItems = c.nombresItems.slice(); c.nombresItems.splice(e.item, 1); }
      if (!c.items.length) delete C[e.celda];
      return;
    }
    delete C[e.celda];
  };
  host.duplicarObjeto = function (h, ref) {
    var e = vbaEntrada(h, ref);
    if (e && !e.g && !e.miembros) { var g0 = sacarDeCelda(h, e); e = { ref: 'g:' + g0.id, g: g0 }; }
    if (!e) throw error(1004, 'El objeto ya no existe.');
    var origen = e.miembros || [e.g], nuevoGrupo = e.miembros ? 'grp' + nuevoIdGrafico() : null, primero = null;
    origen.forEach(function (o) {
      var g = JSON.parse(JSON.stringify(o));
      g.id = nuevoIdGrafico() + sheetGraficos[h].length; g.x += 14; g.y += 14; delete g.nombre; delete g.nombreGrupo; delete g.anclaExcel;
      if (nuevoGrupo) g.grupo = nuevoGrupo; else delete g.grupo;
      sheetGraficos[h].push(g); if (!primero) primero = g;
    });
    vbaRun.estructura = true;
    return nuevoGrupo ? 'grp:' + nuevoGrupo : 'g:' + primero.id;
  };
  // ── Grupos ──
  host.agruparObjetos = function (h, refs) {
    var miembros = [];
    refs.forEach(function (r) {
      var e = vbaEntrada(h, r);
      if (!e) return;
      if (!e.g && !e.miembros) { var g0 = sacarDeCelda(h, e); e = { g: g0 }; }
      (e.miembros || [e.g]).forEach(function (m) { if (miembros.indexOf(m) === -1) miembros.push(m); });
    });
    if (miembros.length < 2) throw error(1004, 'Para agrupar hacen falta por lo menos dos formas.');
    var id = 'grp' + nuevoIdGrafico();
    miembros.forEach(function (m) { m.grupo = id; delete m.nombreGrupo; });
    vbaRun.estructura = true;
    vbaEntradasObjetos(h);
    return 'grp:' + id;
  };
  host.desagrupar = function (h, ref) {
    var e = vbaEntrada(h, ref);
    if (!e || !e.miembros) throw error(1004, 'Esta forma no es un grupo.');
    e.miembros.forEach(function (m) { delete m.grupo; delete m.nombreGrupo; });
    vbaRun.estructura = true;
    return e.miembros.map(function (m) { return 'g:' + m.id; });
  };
  host.miembrosGrupo = function (h, ref) {
    var e = vbaEntrada(h, ref);
    if (!e || !e.miembros) throw error(1004, 'Esta forma no es un grupo.');
    return e.miembros.map(function (m) { return 'g:' + m.id; });
  };
  host.grupoDe = function (h, ref) {
    var e = vbaEntrada(h, ref);
    if (!e || !e.g || !e.g.grupo) return null;
    var mi = (sheetGraficos[h] || []).filter(function (x) { return x.grupo === e.g.grupo; });
    return mi.length > 1 ? 'grp:' + e.g.grupo : null;
  };
  // ── Crear objetos ──
  host.agregarObjeto = function (h, s) {
    vbaHojaOk(h);
    var geo = vbaGeometria(h), lista = sheetGraficos[h] || (sheetGraficos[h] = []);
    var x = Math.round(geo.ox + (s.left || 0) / 0.75), y = Math.round(geo.oy + (s.top || 0) / 0.75), w = Math.max(2, Math.round((s.width || 72) / 0.75)), hh = Math.max(2, Math.round((s.height || 72) / 0.75));
    var id = nuevoIdGrafico() + lista.length, g;
    vbaRun.estructura = true;
    if (s.clase === 'forma') {
      if (s.forma === 'text') g = { id: id, kind: 'forma', forma: 'rect', esCuadroTexto: true, x: x, y: y, w: w, h: hh, color: '#000000', relleno: '#ffffff', texto: '', tam: 15, flip: 0, redondeo: 0, anchoBorde: 1, colorTexto: '#000000', alinear: 'left', alinearV: 'flex-start' };
      else if (s.forma === 'line' || s.forma === 'arrow') { g = { id: id, kind: 'forma', forma: s.forma, x: x - 8, y: y - 8, w: w + 16, h: hh + 16, color: '#4472c4', relleno: '', texto: '', tam: 14, flip: s.flip || 0 }; }
      else {
        g = { id: id, kind: 'forma', forma: s.forma, x: x, y: y, w: w, h: hh, color: '#2f528f', relleno: '#4472c4', texto: '', tam: 15, flip: s.flip || 0, colorTexto: '#ffffff', anchoBorde: 1.3 };
        if (s.redondeo !== undefined) g.redondeo = s.redondeo;
      }
      lista.push(g); vbaEntradasObjetos(h);
      return 'g:' + id;
    }
    if (s.clase === 'grafico') {
      g = { id: id, tipo: s.tipo || 'bar', titulo: '', x: x, y: y, w: Math.max(200, w), h: Math.max(150, hh) };
      if (s.fuente) g.fuente = vbaFuenteGrafico(h, s.fuente, host); else g.estatico = { labels: [], values: [] };
      lista.push(g); vbaEntradasObjetos(h);
      return 'g:' + id;
    }
    if (s.clase === 'control' && s.ctl === 'boton') {
      g = { id: id, kind: 'forma', forma: 'boton', x: x, y: y, w: Math.max(30, w), h: Math.max(18, hh), color: '#6b7280', relleno: '#e5e7eb', texto: '', tam: 13, flip: 0 };
      lista.push(g); vbaEntradasObjetos(h);
      g.texto = g.nombre;
      return 'g:' + id;
    }
    if (s.clase === 'control') {
      if (!CTL_NOMBRES[s.ctl]) throw error(1004, 'Ese control no se puede crear en la matriz.');
      g = { id: id, kind: 'forma', forma: 'control', ctl: s.ctl, x: x, y: y, w: Math.max(10, w), h: Math.max(10, hh), color: '#6b7280', relleno: '', texto: '', tam: 13, flip: 0 };
      if (s.ctl === 'combo' || s.ctl === 'lista') { g.items = []; g.modo = 'numero'; }
      if (s.ctl === 'numero' || s.ctl === 'deslizante') { g.min = 0; g.max = 100; g.paso = 1; g.valor = 0; }
      if (s.ctl === 'checkbox') g.valor = false;
      if (s.ctl === 'grupo') lista.unshift(g); else lista.push(g);
      vbaEntradasObjetos(h);
      if (/^(checkbox|radio|etiqueta|grupo)$/.test(s.ctl)) g.texto = g.nombre;
      // Como en Excel: el primer botón de opción de un grupo queda marcado
      if (s.ctl === 'radio' && !ctlGrupoDe(g, h).some(function (o) { return o !== g && ctlOpcionMarcada(o, h); })) g.marcado = true;
      return 'g:' + id;
    }
    throw error(1004, 'No se puede crear ese objeto.');
  };
  host.agregarImagen = function (h, archivo, s) {
    vbaHojaOk(h);
    return vbaCargarImagen(archivo).then(function (im) {
      var geo = vbaGeometria(h), lista = sheetGraficos[h] || (sheetGraficos[h] = []);
      var w = s.width > 0 ? s.width / 0.75 : im.w, hh = s.height > 0 ? s.height / 0.75 : im.h;
      if (s.width > 0 && !(s.height > 0)) hh = w * im.h / Math.max(1, im.w);
      if (s.height > 0 && !(s.width > 0)) w = hh * im.w / Math.max(1, im.h);
      var g = { id: nuevoIdGrafico() + lista.length, kind: 'forma', forma: 'imagen', src: im.src, x: Math.round(geo.ox + (s.left || 0) / 0.75), y: Math.round(geo.oy + (s.top || 0) / 0.75),
        w: Math.max(4, Math.round(w)), h: Math.max(4, Math.round(hh)), color: '#000000', relleno: '', texto: '', tam: 13, flip: 0, alt: String(archivo || '').split(/[\\\/]/).pop() };
      g.ratio = g.w / Math.max(1, g.h);
      lista.push(g); vbaEntradasObjetos(h); vbaRun.estructura = true;
      if (typeof xlAchicarImagen === 'function') xlAchicarImagen(g);
      return 'g:' + g.id;
    });
  };
  // ── Series de un gráfico ──
  var graficoDe = function (h, ref) { var e = vbaEntrada(h, ref); if (!e || !e.g || e.g.kind === 'forma') throw error(1004, 'El objeto no es un gráfico.'); return e.g; };
  host.series = function (h, ref) {
    var g = graficoDe(h, ref), cfg = cfgGrafico(g);
    var d = vbaEnHoja(h, function () { return datosDeGrafico(g); });
    var exp = g.fuente && g.fuente.series;
    var lista = d.series || [{ nombre: '', valores: d.values || [] }];
    if (['scatter', 'scatter_lines', 'bubble'].indexOf(g.tipo) !== -1 && exp) lista = lista.slice(1).filter(function (s, i) { return g.tipo !== 'bubble' || i % 2 === 0; });
    return lista.map(function (s, i) {
      var sc = (g.seriesCfg || [])[i] || {}, se = exp ? exp[i] || {} : null;
      var rango = se ? (se.rango || '') : (g.fuente ? [g.fuente.rango, g.fuente.rango2, g.fuente.rango3, g.fuente.rango4][i] || '' : '');
      return { nombre: s.nombre || ('Serie' + (i + 1)), valores: (s.valores || []).slice(), etiquetas: (d.labels || []).map(String), rango: rango,
        rangoX: (se && se.x) || (g.fuente && g.fuente.rangoEtiquetas) || '', color: sc.color || colorSerieGrafico(cfg, i), tipo: sc.tipo || '', eje: sc.eje || 1,
        etiquetas2: !!g.etiquetas && g.etiquetas !== 'no' && g.etiquetas !== 'auto' };
    });
  };
  host.cambiarSerie = function (h, ref, i, prop, v) {
    var g = graficoDe(h, ref); vbaSoltarDibujo(g); vbaRun.estructura = true;
    var cfgSerie = function () { var sc = g.seriesCfg || (g.seriesCfg = []); while (sc.length <= i) sc.push({}); return sc[i]; };
    switch (prop) {
      case 'color': cfgSerie().color = v; return;
      case 'tipo': cfgSerie().tipo = v; if (g.tipo !== 'mixed' && g.tipo !== 'combo') { var base = /^bar/.test(g.tipo) ? 'barra' : /^line/.test(g.tipo) ? 'linea' : /^area/.test(g.tipo) ? 'area' : 'barra'; (g.seriesCfg || []).forEach(function (o) { if (!o.tipo) o.tipo = base; }); g.tipo = 'mixed'; } return;
      case 'eje': cfgSerie().eje = v === 2 ? 2 : undefined; if (!cfgSerie().eje) delete cfgSerie().eje; return;
      case 'etiquetas': g.etiquetas = v ? 'valor' : 'no'; return;
    }
    var se = vbaSeriesExplicitas(h, g), s = se[i];
    if (!s) throw error(1004, 'No existe la serie ' + (i + 1) + '.');
    switch (prop) {
      case 'nombre':
        if (v && v.rango) { s.nombreRango = vbaRefDeValor(h, v); delete s.nombre; }
        else if (/^=/.test(String(v))) { s.nombreRango = String(v).slice(1).replace(/\$/g, ''); delete s.nombre; }
        else { s.nombre = String(v); delete s.nombreRango; }
        break;
      case 'valores':
        if (v.rango) { s.rango = vbaRefDeValor(h, v); delete s.valoresFijos; }
        else { s.valoresFijos = v.arreglo.map(function (x) { var n = Number(x); return isFinite(n) ? n : 0; }); delete s.rango; }
        break;
      case 'valoresX':
        if (['scatter', 'scatter_lines', 'bubble'].indexOf(g.tipo) !== -1) { if (v.rango) { s.x = vbaRefDeValor(h, v); delete s.xFijos; } else { s.xFijos = v.arreglo.slice(); delete s.x; } }
        else if (v.rango) { g.fuente.rangoEtiquetas = vbaRefDeValor(h, v); delete g.fuente.etiquetasFijas; }
        else { g.fuente.etiquetasFijas = v.arreglo.map(String); g.fuente.rangoEtiquetas = ''; }
        break;
      default: throw error(438, 'La serie no admite esa propiedad.');
    }
    g.fuente.rango = se[0].rango || '';
  };
  host.agregarSerie = function (h, ref, spec) {
    var g = graficoDe(h, ref); vbaSoltarDibujo(g); vbaRun.estructura = true;
    var se = vbaSeriesExplicitas(h, g);
    if (spec.rango) {
      var fx = vbaFuenteGrafico(h, Object.assign({}, spec.rango, spec.porFilas !== undefined ? { porFilas: spec.porFilas } : {}), host);
      Array.prototype.push.apply(se, fx.series);
      if (!g.fuente.rangoEtiquetas && fx.rangoEtiquetas) g.fuente.rangoEtiquetas = fx.rangoEtiquetas;
    } else se.push({ valoresFijos: [], nombre: 'Serie' + (se.length + 1) });
    g.fuente.rango = se[0].rango || '';
    return se.length;
  };
  host.borrarSerie = function (h, ref, i) {
    var g = graficoDe(h, ref); vbaSoltarDibujo(g); vbaRun.estructura = true;
    var se = vbaSeriesExplicitas(h, g);
    if (!se[i]) throw error(1004, 'No existe la serie ' + (i + 1) + '.');
    se.splice(i, 1);
    if (g.seriesCfg) g.seriesCfg.splice(i, 1);
    if (g.coloresPunto) { var cp = {}; Object.keys(g.coloresPunto).forEach(function (k) { var n = +k; if (n < i) cp[n] = g.coloresPunto[k]; else if (n > i) cp[n - 1] = g.coloresPunto[k]; }); g.coloresPunto = cp; }
    g.fuente.rango = se[0] ? se[0].rango || '' : '';
  };
  host.colorPunto = function (h, ref, i, k, color) {
    var g = graficoDe(h, ref); vbaSoltarDibujo(g); vbaRun.estructura = true;
    var d = vbaEnHoja(h, function () { return datosDeGrafico(g); }), etq = (d.labels || [])[k];
    if (etq === undefined) throw error(1004, 'No existe el punto ' + (k + 1) + '.');
    var cp = g.coloresPunto || (g.coloresPunto = {}), m = cp[i] || (cp[i] = {});
    if (color === null) { var c = (g.seriesCfg || [])[i]; return (m[String(etq)]) || (c && c.color) || colorSerieGrafico(cfgGrafico(g), (/^(pie|donut|pie3d)$/.test(g.tipo) ? k : i)); }
    m[String(etq)] = color;
  };
  host.exportarGrafico = function (h, ref, archivo) {
    var g = graficoDe(h, ref), nombre = String(archivo || 'grafico.png').split(/[\\\/]/).pop() || 'grafico.png';
    var ext = (nombre.match(/\.([a-z0-9]+)$/i) || ['', 'png'])[1].toLowerCase(), mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png';
    if (!/\.(png|jpe?g)$/i.test(nombre)) nombre = nombre.replace(/\.[^.]*$/, '') + '.png';
    var cvs = h === activeSheet ? document.querySelector('.chart-float[data-id="' + g.id + '"] canvas') : null, url = null;
    if (cvs && cvs.width) url = cvs.toDataURL(mime);
    else url = vbaEnHoja(h, function () {
      var cv = document.createElement('canvas'), W = Math.max(150, g.w - 20), H = Math.max(100, g.h - 52), d = datosVisiblesGrafico(g);
      cv.id = 'vbaExpGraf'; cv.dataset.w = W; cv.dataset.h = H; cv.style.cssText = 'position:fixed;left:-9999px;top:0;'; document.body.appendChild(cv);
      try { drawChart('vbaExpGraf', g.tipo, tituloVisibleGrafico(g), d.labels, d.values, d.values2, opcionesDibujoGrafico(g, d)); return cv.toDataURL(mime); }
      finally { document.body.removeChild(cv); }
    });
    guardarArchivoNativo(nombre, url.split(',')[1], mime);
    return true;
  };
  return host;
}
// Nombre (como en Excel) del objeto que lanza una macro, para Application.Caller.
// obj es una forma de sheetGraficos o un control de sheetControles.
function vbaNombreLlamador(hoja, obj) {
  try {
    if (!obj) return '';
    var e = vbaEntradasObjetos(hoja), C = sheetControles[hoja] || {}, celda = null, item;
    if (obj.kind === undefined && obj.tipo && !obj.fuente) {
      celda = Object.keys(C).filter(function (k) { return C[k] === obj; })[0];
      if (!celda) return '';
      if (obj.tipo === 'combo' && obj.estilo === 'opciones') item = (parseInt((sheetData[hoja] || {})[celda], 10) || 1) - 1;
    }
    if (!celda && obj.g !== undefined) obj = obj.g;
    if (!celda && obj.grupo) { var m = (sheetGraficos[hoja] || []).filter(function (x) { return x.grupo === obj.grupo; }); if (m.length > 1 && obj.nombre) return obj.nombre; }
    for (var i = 0; i < e.length; i++) {
      if (!celda && e[i].g === obj) return vbaNombreDeEntrada(e[i]);
      if (!celda && e[i].miembros && e[i].miembros.indexOf(obj) !== -1) return obj.nombre || vbaNombreDeEntrada(e[i]);
      if (celda && e[i].celda === celda && e[i].item === item) return vbaNombreDeEntrada(e[i]);
    }
  } catch (x) {}
  return '';
}

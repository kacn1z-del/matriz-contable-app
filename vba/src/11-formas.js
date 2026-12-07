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

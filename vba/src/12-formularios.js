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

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

// ════════════════════════════════════════════════════════════════
// PUENTE: exportar a .xlsm con el código VBA adentro.
// Toma el .xlsx que arma la app (en base64) y le agrega xl/vbaProject.bin,
// los nombres de código del libro y de cada hoja y el tipo "con macros".
// ════════════════════════════════════════════════════════════════
var VBA_RX_ID = /^[A-Za-zÀ-ɏ][\wÀ-ɏ]{0,30}$/;
function vbaSinCabecera(codigo) {
  return String(codigo || '').replace(/\r\n?/g, '\n').replace(/^\s*VERSION\s+[\d.]+\s+CLASS\s*\nBEGIN\n[\s\S]*?\nEND\n/i, '')
    .split('\n').filter(function (l) { return !/^\s*Attribute\s+VB_\w+\s*=/i.test(l); }).join('\n');
}
// Arma la lista de módulos para Excel: libro, una hoja de código por hoja exportada, módulos y clases
function vbaModulosParaExcel(v, hojasApp) {
  var avisos = [], usados = {}, salida = [];
  var docs = v.modulos.filter(function (m) { return m.tipo === 'documento'; });
  var codigos = v.codigos || {};
  var ocupar = function (n) { usados[n.toLowerCase()] = 1; return n; };
  var libre = function (base) { var i = 1, n = base; while (usados[n.toLowerCase()]) n = base + (++i); return n; };
  // Módulos de hoja ya conocidos
  var hojaDeDoc = {};
  docs.forEach(function (m) { if (codigos[m.nombre] && hojasApp.indexOf(codigos[m.nombre]) !== -1) hojaDeDoc[m.nombre] = codigos[m.nombre]; });
  // Módulo del libro: el que no es de una hoja y tiene base de libro (o se llama ThisWorkbook/EsteLibro)
  var libro = docs.filter(function (m) { return !hojaDeDoc[m.nombre] && /^(ThisWorkbook|EsteLibro)$/i.test(m.nombre); })[0] ||
    docs.filter(function (m) { return !hojaDeDoc[m.nombre] && /VB_Base\s*=\s*"0\{00020819-/i.test(m.codigo); })[0] || null;
  v.modulos.forEach(function (m) { if (m.tipo !== 'documento' || m === libro || hojaDeDoc[m.nombre]) ocupar(m.nombre); });
  var nombreLibro = libro ? libro.nombre : libre('ThisWorkbook');
  ocupar(nombreLibro);
  salida.push({ nombre: nombreLibro, tipo: 'libro', codigo: libro ? vbaSinCabecera(libro.codigo) : '' });
  // Una hoja de código por cada hoja exportada, en el orden del libro
  var codigoDeHoja = {};
  Object.keys(hojaDeDoc).forEach(function (k) { if (!codigoDeHoja[hojaDeDoc[k]]) codigoDeHoja[hojaDeDoc[k]] = k; });
  hojasApp.forEach(function (h, i) {
    var cn = codigoDeHoja[h];
    var mod = cn ? docs.filter(function (m) { return m.nombre === cn; })[0] : null;
    if (!cn) { var k = i + 1; while (usados[('hoja' + k)]) k++; cn = ocupar('Hoja' + k); }
    salida.push({ nombre: cn, tipo: 'hoja', codigo: mod ? vbaSinCabecera(mod.codigo) : '', hojaApp: h });
  });
  // Módulos de documento que quedaron sin hoja: si tienen código, pasan a módulo estándar
  docs.forEach(function (m) {
    if (m === libro || (hojaDeDoc[m.nombre] && codigoDeHoja[hojaDeDoc[m.nombre]] === m.nombre)) return;
    var cuerpo = vbaSinCabecera(m.codigo);
    if (!cuerpo.replace(/'.*$/gm, '').trim()) return;
    var n = usados[m.nombre.toLowerCase()] ? libre(m.nombre) : m.nombre; ocupar(n);
    salida.push({ nombre: n, tipo: 'modulo', codigo: cuerpo });
    avisos.push('«' + m.nombre + '» era el código de una hoja que ya no existe: se exportó como módulo estándar.');
  });
  v.modulos.forEach(function (m) {
    if (m.tipo === 'modulo' || m.tipo === 'clase') salida.push({ nombre: m.nombre, tipo: m.tipo, codigo: m.codigo });
    else if (m.tipo === 'formulario') {
      salida.push({ nombre: m.nombre, tipo: 'formulario', codigo: m.codigo, formulario: m.formulario || null });
      if (!m.formulario) avisos.push('El formulario «' + m.nombre + '» no tenía diseño guardado: se exportó vacío.');
    }
  });
  // Funciones con nombre de celda (IVA13, ABC1…): en Excel no se pueden usar en fórmulas
  v.modulos.forEach(function (m) {
    var re = /^\s*(?:Public\s+)?Function\s+([A-Za-z]{1,3})(\d+)\s*\(/gim, x;
    while ((x = re.exec(m.codigo))) {
      var col = 0; x[1].toUpperCase().split('').forEach(function (ch) { col = col * 26 + ch.charCodeAt(0) - 64; });
      if (col <= 16384 && +x[2] >= 1 && +x[2] <= 1048576) avisos.push('La función «' + x[1] + x[2] + '» tiene nombre de celda: en Excel no se puede usar en fórmulas (renombrala, por ejemplo ' + x[1] + '_' + x[2] + ').');
    }
  });
  salida.forEach(function (m) { if (!VBA_RX_ID.test(m.nombre)) throw new Error('El módulo «' + m.nombre + '» tiene un nombre que Excel no acepta. Renombralo en Visual Basic.'); });
  return { modulos: salida, avisos: avisos };
}
function vbaAtributoXml(etiqueta, nombre, valor) {
  var esc = String(valor).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  var re = new RegExp('(\\s' + nombre + '=")[^"]*"');
  if (re.test(etiqueta)) return etiqueta.replace(re, '$1' + esc + '"');
  return etiqueta.replace(/^(<[\w:]+)/, '$1 ' + nombre + '="' + esc + '"');
}
// base64 de un .xlsx → { base64, avisos, nModulos } del .xlsm, o null si el libro no tiene VBA
var VBA_MARCA_EVENTOS_INI = "' ==== Matriz Contable CR: eventos de controles (inicio) ====", VBA_MARCA_EVENTOS_FIN = "' ==== Matriz Contable CR: eventos de controles (fin) ====";
function vbaExportarXlsm(base64Xlsx, nombresExport, extra) {
  var v = vbaDatos(), extraMods = (extra && extra.modulos) || [];
  if (!v && extraMods.length) v = { proyecto: 'VBAProject', modulos: [], codigos: {} };
  if (!v || !window.XLSX || !XLSX.CFB) return null;
  var zip = XLSX.CFB.read(base64Xlsx, { type: 'base64' });
  var dec = new TextDecoder('utf-8'), enc = new TextEncoder();
  var pos = function (ruta) { for (var i = 0; i < zip.FullPaths.length; i++) { var fp = zip.FullPaths[i].replace(/^Root Entry\//, '').replace(/^\//, ''); if (fp === ruta) return i; } return -1; };
  var leer = function (ruta) { var i = pos(ruta); if (i < 0) return null; var c = zip.FileIndex[i].content; return dec.decode(c instanceof Uint8Array ? c : new Uint8Array(c)); };
  var escribir = function (ruta, contenido) {
    var b = typeof contenido === 'string' ? enc.encode(contenido) : contenido, i = pos(ruta);
    if (i >= 0) { zip.FileIndex[i].content = b; zip.FileIndex[i].size = b.length; } else XLSX.CFB.utils.cfb_add(zip, ruta, b);
  };
  var desesc = function (t) { return t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); };
  var wbXml = leer('xl/workbook.xml'), rels = leer('xl/_rels/workbook.xml.rels'), tipos = leer('[Content_Types].xml');
  if (!wbXml || !rels || !tipos) return null;
  // Hojas del archivo, en orden, con su parte XML
  var destinos = {};
  (rels.match(/<Relationship\b[^>]*>/g) || []).forEach(function (r) { var id = /\bId="([^"]+)"/.exec(r), t = /\bTarget="([^"]+)"/.exec(r); if (id && t) destinos[id[1]] = t[1]; });
  var appDeExcel = {}; Object.keys(nombresExport || {}).forEach(function (h) { appDeExcel[nombresExport[h]] = h; });
  var hojasXml = [];
  (wbXml.match(/<sheet\b[^>]*>/g) || []).forEach(function (t) {
    var nm = /\bname="([^"]*)"/.exec(t), rid = /\br:id="([^"]+)"/.exec(t);
    if (!nm || !rid || !destinos[rid[1]]) return;
    var excel = desesc(nm[1]);
    hojasXml.push({ excel: excel, app: appDeExcel[excel] || excel, ruta: destinos[rid[1]].replace(/^\//, '').replace(/^(?!xl\/)/, 'xl/') });
  });
  var plan = vbaModulosParaExcel(v, hojasXml.map(function (h) { return h.app; }));
  // Macros grabadas en la app (traducidas) y eventos de los controles ActiveX que corren una macro
  extraMods.forEach(function (m) { plan.modulos.push(m); });
  Object.keys((extra && extra.eventos) || {}).forEach(function (hApp) {
    var mh = plan.modulos.filter(function (x) { return x.tipo === 'hoja' && x.hojaApp === hApp; })[0]; if (!mh) return;
    mh.codigo = (mh.codigo ? mh.codigo.replace(/\s*$/, '') + '\r\n\r\n' : '') + VBA_MARCA_EVENTOS_INI + '\r\n' + extra.eventos[hApp] + VBA_MARCA_EVENTOS_FIN + '\r\n';
  });
  var refs = extra && extra.msforms ? [{ nombre: 'MSForms', libid: '*\\G{0D452EE1-E08F-101A-852E-02608C4D0BB4}#2.0#0#C:\\Windows\\system32\\FM20.DLL#Microsoft Forms 2.0 Object Library' }] : [];
  var bin = MotorVBA.crearVbaProjectBin({ modulos: plan.modulos, proyecto: v.proyecto, referencias: refs, avisos: plan.avisos }, XLSX.CFB);
  // Nombre de código del libro y de cada hoja
  var libro = plan.modulos[0].nombre;
  if (/<workbookPr\b[^>]*>/.test(wbXml)) wbXml = wbXml.replace(/<workbookPr\b[^>]*>/, function (t) { return vbaAtributoXml(t, 'codeName', libro); });
  else {
    var trasDe = /<fileSharing\b[^>]*\/>|<fileSharing\b[\s\S]*?<\/fileSharing>/.exec(wbXml) || /<fileVersion\b[^>]*\/>/.exec(wbXml) || /<workbook\b[^>]*>/.exec(wbXml);
    wbXml = wbXml.slice(0, trasDe.index + trasDe[0].length) + '<workbookPr codeName="' + libro + '"/>' + wbXml.slice(trasDe.index + trasDe[0].length);
  }
  escribir('xl/workbook.xml', wbXml);
  hojasXml.forEach(function (h) {
    var m = plan.modulos.filter(function (x) { return x.tipo === 'hoja' && x.hojaApp === h.app; })[0];
    var xml = leer(h.ruta); if (!m || !xml) return;
    if (/<sheetPr\b[^>]*>/.test(xml)) xml = xml.replace(/<sheetPr\b[^>]*>/, function (t) { return vbaAtributoXml(t, 'codeName', m.nombre); });
    else xml = xml.replace(/<worksheet\b[^>]*>/, function (t) { return t + '<sheetPr codeName="' + m.nombre + '"/>'; });
    escribir(h.ruta, xml);
  });
  // Tipo de libro con macros + la parte del proyecto VBA
  tipos = tipos.replace('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml', 'application/vnd.ms-excel.sheet.macroEnabled.main+xml');
  if (tipos.indexOf('/xl/vbaProject.bin') === -1) tipos = tipos.replace('</Types>', '<Override PartName="/xl/vbaProject.bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>');
  escribir('[Content_Types].xml', tipos);
  if (rels.indexOf('relationships/vbaProject') === -1) rels = rels.replace('</Relationships>', '<Relationship Id="rIdVbaProyecto1" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/></Relationships>');
  escribir('xl/_rels/workbook.xml.rels', rels);
  escribir('xl/vbaProject.bin', bin);
  return { base64: XLSX.CFB.write(zip, { type: 'base64', fileType: 'zip' }), avisos: plan.avisos, nModulos: plan.modulos.filter(function (m) { return m.tipo === 'modulo' || m.tipo === 'clase' || m.codigo.trim(); }).length };
}

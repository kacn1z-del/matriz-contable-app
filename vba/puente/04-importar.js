// ════════════════════════════════════════════════════════════════
// PUENTE: traer el código VBA de un archivo de Excel (.xlsm/.xlsb/.xls),
// instalar complementos (.xlam/.xla) y módulos sueltos (.bas/.cls)
// ════════════════════════════════════════════════════════════════
function vbaAbrirContenedor(binario) {
  if (!window.XLSX || !XLSX.CFB) return null;
  try { return XLSX.CFB.read(binario, { type: typeof binario === 'string' ? 'binary' : 'buffer' }); } catch (e) { return null; }
}
function vbaArchivoDeContenedor(cfb, sufijo) {
  if (!cfb) return null;
  sufijo = sufijo.toLowerCase();
  for (var i = 0; i < cfb.FullPaths.length; i++) {
    var fp = String(cfb.FullPaths[i]).toLowerCase();
    if (fp.slice(-sufijo.length) === sufijo && cfb.FileIndex[i] && cfb.FileIndex[i].content) {
      var c = cfb.FileIndex[i].content;
      return c instanceof Uint8Array ? c : new Uint8Array(c);
    }
  }
  return null;
}
// Devuelve { proyecto, modulos: [{ nombre, tipo, codigo }], nombresCodigo: { hojaOriginal: CodeName }, libroCodigo } o null
function vbaLeerDeBinario(binario) {
  var cfb = vbaAbrirContenedor(binario); if (!cfb) return null;
  var res = null;
  try { res = MotorVBA.extraerVBAdeCFB(cfb); } catch (e) { res = null; } // .xls / .xla: el archivo mismo es OLE
  var zipXml = null;
  if (!res) {
    var bin = vbaArchivoDeContenedor(cfb, 'vbaproject.bin');      // .xlsm / .xlam / .xlsb: zip con xl/vbaProject.bin
    if (!bin) return null;
    try { res = MotorVBA.extraerVBAdeCFB(XLSX.CFB.read(bin, { type: 'buffer' })); } catch (e) { console.error('VBA:', e); res = null; }
    zipXml = cfb;
  }
  if (!res || !res.modulos || !res.modulos.length) return null;
  res.nombresCodigo = {};
  if (zipXml) {
    // Nombre de código de cada hoja: <sheetPr codeName="Hoja1"> en cada xl/worksheets/sheetN.xml
    try {
      var dec = new TextDecoder('utf-8');
      var txt = function (ruta) { var b = vbaArchivoDeContenedor(zipXml, ruta); return b ? dec.decode(b) : ''; };
      var wbXml = txt('xl/workbook.xml'), rels = txt('xl/_rels/workbook.xml.rels'), destinos = {};
      var mLibro = /<workbookPr\b[^>]*\bcodeName="([^"]+)"/.exec(wbXml); if (mLibro) res.libroCodigo = mLibro[1];
      (rels.match(/<Relationship\b[^>]*>/g) || []).forEach(function (r) { var id = /\bId="([^"]+)"/.exec(r), t = /\bTarget="([^"]+)"/.exec(r); if (id && t) destinos[id[1]] = t[1]; });
      (wbXml.match(/<sheet\b[^>]*>/g) || []).forEach(function (t) {
        var nm = /\bname="([^"]*)"/.exec(t), rid = /\br:id="([^"]+)"/.exec(t) || /\bid="([^"]+)"/.exec(t);
        if (!nm || !rid || !destinos[rid[1]]) return;
        var ruta = destinos[rid[1]].replace(/^\/?(xl\/)?/, 'xl/');
        var xml = txt(ruta), cn = /<sheetPr\b[^>]*\bcodeName="([^"]+)"/.exec(xml);
        var nombre = nm[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
        if (cn) res.nombresCodigo[nombre] = cn[1];
      });
    } catch (e) {}
  }
  return res;
}
// Une los módulos de documento (ThisWorkbook, Hoja1…) con las hojas creadas al importar
function vbaCodigosDeHojas(res, wb, hojasImportadas) {
  var codigos = {}, docs = res.modulos.filter(function (m) { return m.tipo === 'documento'; });
  var esLibro = function (m) { return /VB_Base\s*=\s*"0\{00020819-/i.test(m.codigo) || (res.libroCodigo && m.nombre.toLowerCase() === res.libroCodigo.toLowerCase()); };
  var porNombre = {}; docs.forEach(function (m) { porNombre[m.nombre.toLowerCase()] = m; });
  var usados = {}, sinCodigo = [];
  hojasImportadas.forEach(function (it, i) {
    var cn = res.nombresCodigo[it.orig];
    if (!cn) { var ix = wb && wb.SheetNames ? wb.SheetNames.indexOf(it.orig) : -1; var inf = ix >= 0 && wb.Workbook && wb.Workbook.Sheets ? wb.Workbook.Sheets[ix] : null; if (inf && inf.CodeName) cn = inf.CodeName; }
    var m = cn && porNombre[cn.toLowerCase()];
    if (m && !(res.libroCodigo && m.nombre.toLowerCase() === res.libroCodigo.toLowerCase())) { codigos[m.nombre] = it.nombre; usados[m.nombre] = 1; }
    else sinCodigo.push(it);
  });
  // Sin nombre de código en el archivo: primero por nombre igual al de la hoja, después por orden
  var libres = docs.filter(function (m) { return !usados[m.nombre] && !esLibro(m) && !/VB_Base\s*=\s*"0\{00020821-/i.test(m.codigo); });
  sinCodigo = sinCodigo.filter(function (it) {
    var m = libres.filter(function (x) { return x.nombre.toLowerCase() === it.orig.toLowerCase(); })[0];
    if (!m) return true;
    codigos[m.nombre] = it.nombre; libres.splice(libres.indexOf(m), 1); return false;
  });
  sinCodigo.forEach(function (it, i) { if (libres[i]) codigos[libres[i].nombre] = it.nombre; });
  return codigos;
}
// Se llama desde la importación de Excel, después de crear las hojas
function vbaTrasImportar(res, wb, hojasImportadas, nombreArchivo) {
  if (!res) return '';
  var codigos = vbaCodigosDeHojas(res, wb, hojasImportadas);
  var mods = res.modulos.map(function (m) { var x = { nombre: m.nombre, tipo: m.tipo, codigo: m.codigo.replace(/\r\n?/g, '\n') }; if (m.formulario) x.formulario = m.formulario; return x; });
  var actual = vbaDatos();
  if (!actual) opcionesLibro.vba = { proyecto: res.proyecto || 'VBAProject', archivo: nombreArchivo || '', modulos: mods, codigos: codigos };
  else {
    // El libro ya tenía VBA: se agregan los módulos nuevos (renombrando los que chocan)
    var usados = {}; actual.modulos.forEach(function (m) { usados[m.nombre.toLowerCase()] = 1; });
    mods.forEach(function (m) {
      var n = m.nombre, i = 2;
      if (m.tipo === 'documento' && /VB_Base\s*=\s*"0\{00020819-/i.test(m.codigo) && actual.modulos.some(function (x) { return x.tipo === 'documento' && /VB_Base\s*=\s*"0\{00020819-/i.test(x.codigo); })) return;
      while (usados[n.toLowerCase()]) n = m.nombre + '_' + i++;
      usados[n.toLowerCase()] = 1;
      if (n !== m.nombre && codigos[m.nombre]) { codigos[n] = codigos[m.nombre]; delete codigos[m.nombre]; }
      m.nombre = n; actual.modulos.push(m);
    });
    actual.codigos = Object.assign(actual.codigos || {}, codigos);
  }
  vbaEstado.version++; vbaEstado.barraCerrada = null;
  autoSave();
  vbaActualizarBarra();
  if (vbaConfiable()) vbaAlAbrirLibro();
  var n = mods.filter(function (m) { return m.tipo !== 'documento' || /\b(Sub|Function)\b/i.test(m.codigo.replace(/^Attribute.*$/gim, '')); }).length;
  return n + ' módulo' + (n === 1 ? '' : 's') + ' VBA';
}
function vbaInstalarComplemento(res, nombreArchivo) {
  var mods = (res.modulos || []).filter(function (m) { return m.tipo === 'modulo' || m.tipo === 'clase'; });
  if (!mods.length) { aviso('Ese archivo no tiene módulos con funciones o macros.'); return false; }
  var nombre = String(nombreArchivo || 'Complemento').replace(/\.[^.]+$/, '');
  var l = vbaComplementos().slice().filter(function (c) { return c.archivo !== nombreArchivo; });
  var copia = mods.map(function (m) { return { nombre: m.nombre, tipo: m.tipo, codigo: m.codigo.replace(/\r\n?/g, '\n') }; });
  l.push({ id: 'c' + Date.now().toString(36), nombre: nombre, archivo: nombreArchivo || '', modulos: copia, activo: true, firma: hashSimple(JSON.stringify(copia)), fecha: new Date().toISOString() });
  if (!vbaGuardarComplementos(l)) return false;
  if (typeof renderAllCells === 'function') renderAllCells();
  var p = vbaAsegurarProyecto(), fns = p ? p.funciones().filter(function (f) { return f.deComplemento; }).length : 0;
  var st = document.getElementById('saveStatus'); if (st) st.textContent = '🧩 Complemento «' + nombre + '» instalado' + (fns ? ': ' + fns + ' funciones nuevas' : '');
  return true;
}
function vbaLeerArchivo(file, alTerminar) {
  var r = new FileReader();
  if (/\.(bas|cls|frm|txt)$/i.test(file.name)) { r.onload = function () { alTerminar(null, String(r.result)); }; r.readAsText(file); }
  else { r.onload = function () { alTerminar(String(r.result), null); }; r.readAsBinaryString(file); }
}
function vbaModuloDeTexto(nombreArchivo, texto) {
  var t = String(texto).replace(/\r\n?/g, '\n');
  var nm = /Attribute\s+VB_Name\s*=\s*"([^"]+)"/i.exec(t);
  var tipo = /\.cls$/i.test(nombreArchivo) || /^VERSION\s+[\d.]+\s+CLASS/im.test(t) ? 'clase' : 'modulo';
  t = t.replace(/^VERSION\s+[\d.]+\s+CLASS\s*\nBEGIN\n[\s\S]*?\nEND\n/i, '');
  return { nombre: nm ? nm[1] : String(nombreArchivo).replace(/\.[^.]+$/, '').replace(/[^\wÀ-ɏ]/g, '_'), tipo: tipo, codigo: t };
}
function vbaAlElegirComplemento(e) {
  var f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (/\.(xll|dll)$/i.test(f.name)) { aviso('Los complementos .xll y COM son programas compilados para Windows: solo funcionan dentro de Excel de escritorio.'); return; }
  vbaLeerArchivo(f, function (bin, texto) {
    var res = texto !== null ? { modulos: [vbaModuloDeTexto(f.name, texto)] } : vbaLeerDeBinario(bin);
    if (!res) { aviso('No se encontró código VBA en «' + f.name + '».'); return; }
    if (vbaInstalarComplemento(res, f.name)) vbaAbrir('complementos');
  });
}
function vbaAlImportarModulo(e) {
  var f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  vbaLeerArchivo(f, function (bin, texto) {
    var nuevos = texto !== null ? [vbaModuloDeTexto(f.name, texto)] : ((vbaLeerDeBinario(bin) || {}).modulos || []).filter(function (m) { return m.tipo === 'modulo' || m.tipo === 'clase'; });
    if (!nuevos.length) { aviso('No se encontraron módulos en «' + f.name + '».'); return; }
    var v = vbaAsegurarDatos(), conf = vbaConfiable() || v.modulos.length === 0, usados = {};
    v.modulos.forEach(function (m) { usados[m.nombre.toLowerCase()] = 1; });
    nuevos.forEach(function (m) {
      var n = m.nombre, i = 2;
      while (usados[n.toLowerCase()]) n = m.nombre + '_' + i++;
      usados[n.toLowerCase()] = 1;
      v.modulos.push({ nombre: n, tipo: m.tipo, codigo: m.codigo.replace(/\r\n?/g, '\n') });
    });
    vbaModSel = v.modulos.length - 1;
    vbaGuardarCodigoEditado(conf);
    vbaAbrir('codigo');
  });
}
// Al abrir la página: si el libro guardado tiene macros de confianza, corre Workbook_Open (como Excel al abrir el archivo)
function vbaAlCargarPagina() {
  vbaUI();
  vbaActualizarBarra();
  if (vbaDatos() && vbaConfiable()) vbaAlAbrirLibro();
}
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('load', function () { setTimeout(function () { try { vbaAlCargarPagina(); } catch (e) { console.error('VBA:', e); } }, 800); });
}

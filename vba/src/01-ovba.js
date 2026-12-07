// ════════════════════════════════════════════════════════════════
// 1) EXTRAER EL CÓDIGO VBA DE UN ARCHIVO DE EXCEL
// Un .xlsm/.xlam guarda las macros en xl/vbaProject.bin (un archivo OLE,
// como los .xls viejos). Dentro, cada módulo es un "stream" comprimido con
// el algoritmo de MS-OVBA; el stream VBA/dir (también comprimido) dice cómo
// se llama cada módulo y desde qué byte empieza su código fuente.
// ════════════════════════════════════════════════════════════════
var PAGINAS_CODIGO = {
  874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5',
  1250: 'windows-1250', 1251: 'windows-1251', 1252: 'windows-1252', 1253: 'windows-1253', 1254: 'windows-1254',
  1255: 'windows-1255', 1256: 'windows-1256', 1257: 'windows-1257', 1258: 'windows-1258', 10000: 'macintosh', 65001: 'utf-8'
};
function aBytes(x) {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  if (Array.isArray(x)) return Uint8Array.from(x);
  if (typeof x === 'string') { var u = new Uint8Array(x.length); for (var i = 0; i < x.length; i++) u[i] = x.charCodeAt(i) & 255; return u; }
  if (x && x.buffer) return new Uint8Array(x.buffer, x.byteOffset || 0, x.byteLength);
  return new Uint8Array(0);
}
function decodificarTexto(bytes, pagina) {
  var etiqueta = PAGINAS_CODIGO[pagina] || 'windows-1252';
  try { return new TextDecoder(etiqueta).decode(bytes); }
  catch (e) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return s; }
}
// MS-OVBA 2.4.1: descompresión por "chunks" de 4096 bytes
function descomprimirOVBA(buf, inicio) {
  inicio = inicio || 0;
  if (buf[inicio] !== 1) throw new Error('El código VBA no tiene el formato comprimido esperado');
  var out = [], pos = inicio + 1;
  while (pos < buf.length - 1) {
    var cab = buf[pos] | (buf[pos + 1] << 8);
    var tam = (cab & 0x0FFF) + 3, comprimido = (cab >> 15) & 1;
    var finChunk = Math.min(buf.length, pos + tam);
    pos += 2;
    var inicioSalida = out.length;
    if (!comprimido) {
      for (var k = 0; k < 4096 && pos < buf.length; k++) out.push(buf[pos++]);
      continue;
    }
    while (pos < finChunk) {
      var banderas = buf[pos++];
      for (var bit = 0; bit < 8 && pos < finChunk; bit++) {
        if (((banderas >> bit) & 1) === 0) { out.push(buf[pos++]); continue; }
        var token = buf[pos] | (buf[pos + 1] << 8); pos += 2;
        var d = out.length - inicioSalida;
        var bits = Math.max(Math.ceil(Math.log2(d)), 4);
        var mascaraLargo = 0xFFFF >> bits;
        var largo = (token & mascaraLargo) + 3;
        var desplaz = ((token & (~mascaraLargo & 0xFFFF)) >> (16 - bits)) + 1;
        var desde = out.length - desplaz;
        for (var j = 0; j < largo; j++) out.push(out[desde + j]);
      }
    }
  }
  return Uint8Array.from(out);
}
// Recorre los registros del stream "dir" (MS-OVBA 2.3.4.2)
function leerDirVBA(dir) {
  var p = 0, pagina = 1252, modulos = [], actual = null, nombreProyecto = '';
  function u16(i) { return dir[i] | (dir[i + 1] << 8); }
  function u32(i) { return (dir[i] | (dir[i + 1] << 8) | (dir[i + 2] << 16) | (dir[i + 3] << 24)) >>> 0; }
  while (p + 6 <= dir.length) {
    var id = u16(p), tam = u32(p + 2), dato = p + 6;
    if (id === 0x0009) { p = dato + 6; continue; }       // PROJECTVERSION: el tamaño dice 4 pero son 6
    var bytes = dir.subarray(dato, dato + tam);
    if (id === 0x0003) pagina = u16(dato);
    else if (id === 0x0004) nombreProyecto = decodificarTexto(bytes, pagina);
    else if (id === 0x0019) { actual = { nombre: decodificarTexto(bytes, pagina), stream: '', desplazamiento: 0, tipo: 'modulo' }; modulos.push(actual); }
    else if (id === 0x0047 && actual) { try { var n = new TextDecoder('utf-16le').decode(bytes); if (n) actual.nombre = n; } catch (e) {} }
    else if (id === 0x001A && actual) actual.stream = decodificarTexto(bytes, pagina);
    else if (id === 0x0031 && actual) actual.desplazamiento = u32(dato);
    else if (id === 0x0021 && actual) actual.tipo = 'modulo';
    else if (id === 0x0022 && actual) actual.tipo = 'clase';
    else if (id === 0x0025 && actual) actual.soloLectura = true;
    else if (id === 0x0028 && actual) actual.privado = true;
    p = dato + tam;
  }
  return { pagina: pagina, nombreProyecto: nombreProyecto, modulos: modulos };
}
// El stream PROJECT (texto plano) distingue Document= (hojas/ThisWorkbook),
// Class= (módulos de clase) y BaseClass= (formularios de usuario)
function leerProyectoTexto(txt) {
  var tipos = {};
  String(txt || '').split(/\r?\n/).forEach(function (l) {
    var m = /^(Document|Module|Class|BaseClass)=([^\/\r\n]+)/.exec(l);
    if (m) tipos[m[2].trim().toLowerCase()] = { Document: 'documento', Module: 'modulo', Class: 'clase', BaseClass: 'formulario' }[m[1]];
  });
  return tipos;
}
// cfb: objeto de XLSX.CFB.read (lista FullPaths + FileIndex). Devuelve
// { proyecto, modulos: [{ nombre, tipo, codigo }] } o null si no hay VBA.
function extraerVBAdeCFB(cfb) {
  if (!cfb || !cfb.FullPaths) return null;
  function buscar(sufijo) {
    sufijo = sufijo.toLowerCase();
    for (var i = 0; i < cfb.FullPaths.length; i++) {
      var fp = String(cfb.FullPaths[i]).toLowerCase();
      if (fp.slice(-sufijo.length) === sufijo && cfb.FileIndex[i] && cfb.FileIndex[i].content) return { ruta: cfb.FullPaths[i], datos: aBytes(cfb.FileIndex[i].content) };
    }
    return null;
  }
  var dirE = buscar('/vba/dir');
  if (!dirE) return null;
  var base = dirE.ruta.slice(0, dirE.ruta.length - 'dir'.length); // ".../VBA/"
  var raiz = base.replace(/VBA\/$/i, '');
  var info = leerDirVBA(descomprimirOVBA(dirE.datos, 0));
  var tipos = {};
  for (var i = 0; i < cfb.FullPaths.length; i++) {
    if (String(cfb.FullPaths[i]).toLowerCase() === (raiz + 'PROJECT').toLowerCase() && cfb.FileIndex[i].content) {
      tipos = leerProyectoTexto(decodificarTexto(aBytes(cfb.FileIndex[i].content), info.pagina));
    }
  }
  var modulos = [];
  info.modulos.forEach(function (m) {
    var s = null;
    for (var i = 0; i < cfb.FullPaths.length; i++) {
      if (String(cfb.FullPaths[i]).toLowerCase() === (base + m.stream).toLowerCase() && cfb.FileIndex[i].content) { s = aBytes(cfb.FileIndex[i].content); break; }
    }
    if (!s) return;
    var codigo = '';
    try { codigo = decodificarTexto(descomprimirOVBA(s, m.desplazamiento), info.pagina); } catch (e) { codigo = "' (No se pudo leer el código de este módulo: " + e.message + ')'; }
    var tipo = tipos[m.nombre.toLowerCase()] || m.tipo;
    var mod = { nombre: m.nombre, tipo: tipo, codigo: codigo.replace(/\r\n?/g, '\n') };
    // Formulario: su diseño vive en un almacenamiento con el nombre del flujo del módulo
    if (tipo === 'formulario') { try { mod.formulario = formularioDeCFB(cfb, raiz + (m.stream || m.nombre) + '/'); } catch (e) { mod.formulario = null; } }
    modulos.push(mod);
  });
  return { proyecto: info.nombreProyecto, pagina: info.pagina, modulos: modulos };
}

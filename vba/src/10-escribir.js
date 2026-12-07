// ════════════════════════════════════════════════════════════════
// 10) ESCRIBIR un vbaProject.bin (MS-OVBA) a partir del código fuente,
// para exportar el libro como .xlsm con las macros adentro.
// _VBA_PROJECT va con versión 0xFFFF: Excel no usa caché de p-code y
// compila el código fuente al abrir el archivo.
// ════════════════════════════════════════════════════════════════
// Compresión MS-OVBA 2.4.1 (LZ77 por bloques de 4096 bytes)
function comprimirOVBA(datos) {
  var out = [1], n = datos.length, pos = 0;
  while (pos < n) {
    var inicioBloque = out.length, ini = pos, fin = Math.min(pos + 4096, n);
    out.push(0, 0);
    var cadenas = {}; // clave de 3 bytes → posiciones dentro del bloque
    var registrar = function (p) {
      if (p + 2 >= fin) return;
      var k = datos[p] | (datos[p + 1] << 8) | (datos[p + 2] << 16);
      (cadenas[k] || (cadenas[k] = [])).push(p);
    };
    while (pos < fin) {
      var iBand = out.length, band = 0;
      out.push(0);
      for (var bit = 0; bit < 8 && pos < fin; bit++) {
        var d = pos - ini, mejor = 0, mejorDesp = 0;
        if (d > 0 && pos + 2 < fin) {
          var bits = Math.max(Math.ceil(Math.log2(d)), 4), maxLargo = (0xFFFF >> bits) + 3;
          var k = datos[pos] | (datos[pos + 1] << 8) | (datos[pos + 2] << 16), lista = cadenas[k];
          if (lista) for (var j = lista.length - 1, prob = 0; j >= 0 && prob < 64; j--, prob++) {
            var c = lista[j], l = 0;
            while (pos + l < fin && l < maxLargo && datos[c + l] === datos[pos + l]) l++;
            if (l > mejor) { mejor = l; mejorDesp = pos - c; if (l === maxLargo) break; }
          }
        }
        if (mejor >= 3) {
          var tok = ((mejorDesp - 1) << (16 - bits)) | (mejor - 3);
          out.push(tok & 255, (tok >> 8) & 255);
          band |= 1 << bit;
          for (var q = 0; q < mejor; q++) registrar(pos + q);
          pos += mejor;
        } else { registrar(pos); out.push(datos[pos++]); }
      }
      out[iBand] = band;
    }
    var tam = out.length - inicioBloque;
    if (tam > 4098) { // no comprime: bloque sin comprimir de 4096 bytes (relleno con ceros)
      out.length = inicioBloque;
      out.push(0xFF, 0x3F);
      for (var r = ini; r < ini + 4096; r++) out.push(r < fin ? datos[r] : 0);
    } else {
      var cab = (tam - 3) | 0x3000 | 0x8000;
      out[inicioBloque] = cab & 255; out[inicioBloque + 1] = (cab >> 8) & 255;
    }
  }
  return Uint8Array.from(out);
}
// Texto → bytes Windows-1252 (los caracteres que no entran se cambian por "?")
var CP1252_EXTRA = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E,
  0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
function bytes1252(s) {
  var o = new Array(s.length);
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o[i] = c < 0x80 || (c >= 0xA0 && c <= 0xFF) ? c : (CP1252_EXTRA[c] || 0x3F); }
  return o;
}
function bytesUTF16(s) { var o = []; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o.push(c & 255, c >> 8); } return o; }
function u16(v) { return [v & 255, (v >> 8) & 255]; }
function u32(v) { return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]; }
function registro(id, datos) { return u16(id).concat(u32(datos.length), datos); }
var VB_BASE_LIBRO = '0{00020819-0000-0000-C000-000000000046}', VB_BASE_HOJA = '0{00020820-0000-0000-C000-000000000046}';
// Quita la cabecera "VERSION … / Attribute VB_…" que el archivo traiga y pone la correcta
function guidAzar() {
  var h = '0123456789ABCDEF', s = '';
  for (var i = 0; i < 32; i++) s += h[i === 12 ? 4 : i === 16 ? 8 + Math.floor(Math.random() * 4) : Math.floor(Math.random() * 16)];
  return s.slice(0, 8) + '-' + s.slice(8, 12) + '-' + s.slice(12, 16) + '-' + s.slice(16, 20) + '-' + s.slice(20);
}
function cabeceraModulo(m) {
  var cuerpo = String(m.codigo || '').replace(/\r\n?/g, '\n');
  cuerpo = cuerpo.replace(/^\s*VERSION\s+[\d.]+\s+CLASS\s*\nBEGIN\n[\s\S]*?\nEND\n/i, '');
  var lineas = cuerpo.split('\n'), i = 0;
  while (i < lineas.length && /^\s*Attribute\s+VB_\w+\s*=/i.test(lineas[i])) i++;
  cuerpo = lineas.slice(i).join('\n');
  var a = ['Attribute VB_Name = "' + m.nombre + '"'];
  if (m.tipo === 'libro' || m.tipo === 'hoja') a.push('Attribute VB_Base = "' + (m.tipo === 'libro' ? VB_BASE_LIBRO : VB_BASE_HOJA) + '"', 'Attribute VB_GlobalNameSpace = False', 'Attribute VB_Creatable = False',
    'Attribute VB_PredeclaredId = True', 'Attribute VB_Exposed = True', 'Attribute VB_TemplateDerived = False', 'Attribute VB_Customizable = True');
  else if (m.tipo === 'formulario') {
    var vbBase = /Attribute\s+VB_Base\s*=\s*"(0\{[0-9A-F-]{36}\}\{[0-9A-F-]{36}\})"/i.exec(String(m.codigo || ''));
    a.push('Attribute VB_Base = "' + (vbBase ? vbBase[1] : '0{' + guidAzar() + '}{' + guidAzar() + '}') + '"', 'Attribute VB_GlobalNameSpace = False', 'Attribute VB_Creatable = False',
      'Attribute VB_PredeclaredId = True', 'Attribute VB_Exposed = False', 'Attribute VB_TemplateDerived = False', 'Attribute VB_Customizable = False');
  }
  else if (m.tipo === 'clase') a.push('Attribute VB_GlobalNameSpace = False', 'Attribute VB_Creatable = False', 'Attribute VB_PredeclaredId = False', 'Attribute VB_Exposed = False');
  var texto = a.join('\n') + '\n' + cuerpo;
  if (!/\n$/.test(texto)) texto += '\n';
  return texto.replace(/\n/g, '\r\n');
}
// modulos: [{ nombre, tipo: 'modulo' | 'clase' | 'libro' | 'hoja', codigo }]  →  bytes del vbaProject.bin
function crearVbaProjectBin(opciones, CFB) {
  var modulos = opciones.modulos, nombre = opciones.proyecto || 'VBAProject';
  if (!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(nombre)) nombre = 'VBAProject';
  modulos.forEach(function (m) { if (!/^[A-Za-z\u00C0-\u024F][\w\u00C0-\u024F]{0,30}$/.test(m.nombre)) throw new Error('Nombre de módulo no válido para Excel: ' + m.nombre); });
  // dir
  var d = [];
  d = d.concat(registro(0x0001, u32(1)), registro(0x0002, u32(0x0409)), registro(0x0014, u32(0x0409)), registro(0x0003, u16(1252)),
    registro(0x0004, bytes1252(nombre)), registro(0x0005, []), registro(0x0040, []), registro(0x0006, []), registro(0x003D, []),
    registro(0x0007, u32(0)), registro(0x0008, u32(0)));
  d = d.concat(u16(0x0009), u32(4), u32(0x52671F51), u16(0x20));          // PROJECTVERSION
  d = d.concat(registro(0x000C, []), registro(0x003C, []));
  var libid = '*\\G{00020430-0000-0000-C000-000000000046}#2.0#0#C:\\Windows\\System32\\stdole2.tlb#OLE Automation';
  d = d.concat(registro(0x0016, bytes1252('stdole')), registro(0x003E, bytesUTF16('stdole')),
    registro(0x000D, u32(libid.length).concat(bytes1252(libid), u32(0), u16(0))));
  var hayFormularios = modulos.some(function (m) { return m.tipo === 'formulario'; });
  var refs = (opciones.referencias || []).slice();
  if (hayFormularios && !refs.some(function (r) { return /0D452EE1-E08F-101A-852E-02608C4D0BB4/i.test(r.libid); }))
    refs.push({ nombre: 'MSForms', libid: '*\\G{0D452EE1-E08F-101A-852E-02608C4D0BB4}#2.0#0#C:\\Windows\\system32\\FM20.DLL#Microsoft Forms 2.0 Object Library' });
  refs.forEach(function (r) {
    d = d.concat(registro(0x0016, bytes1252(r.nombre)), registro(0x003E, bytesUTF16(r.nombre)),
      registro(0x000D, u32(r.libid.length).concat(bytes1252(r.libid), u32(0), u16(0))));
  });
  d = d.concat(registro(0x000F, u16(modulos.length)), registro(0x0013, u16(0xFFFF)));
  modulos.forEach(function (m) {
    d = d.concat(registro(0x0019, bytes1252(m.nombre)), registro(0x0047, bytesUTF16(m.nombre)),
      registro(0x001A, bytes1252(m.nombre)), registro(0x0032, bytesUTF16(m.nombre)),
      registro(0x001C, []), registro(0x0048, []), registro(0x0031, u32(0)), registro(0x001E, u32(0)), registro(0x002C, u16(0xFFFF)),
      registro(m.tipo === 'modulo' ? 0x0021 : 0x0022, []), registro(0x002B, []));
  });
  d = d.concat(u16(0x0010), u32(0));
  // PROJECT (texto). ID y CMG/DPB/GC = proyecto sin contraseña ni bloqueo (cifrados con la clave de ese ID)
  var p = ['ID="{8D807122-0657-42C8-BC6F-4B5FD08031C9}"'];
  modulos.forEach(function (m) { p.push(m.tipo === 'modulo' ? 'Module=' + m.nombre : m.tipo === 'clase' ? 'Class=' + m.nombre : m.tipo === 'formulario' ? 'BaseClass=' + m.nombre : 'Document=' + m.nombre + '/&H00000000'); });
  if (hayFormularios) p.push('Package={AC9F2F90-E877-11CE-9F68-00AA00574A4F}');
  p.push('Name="' + nombre + '"', 'HelpContextID="0"', 'VersionCompatible32="393222000"', 'CMG="DBD966ECE4F0E4F0E4F0E4F0"', 'DPB="5557E86E18E919E919E9"', 'GC="CFCD72F0961011111111EE"', '',
    '[Host Extender Info]', '&H00000001={3832D640-CF90-11CF-8E43-00A0C911005A};VBE;&H00000000', '', '[Workspace]');
  modulos.forEach(function (m) { p.push(m.nombre + '=0, 0, 0, 0, C'); });
  var textoProyecto = p.join('\r\n') + '\r\n';
  // PROJECTwm: nombres de módulo en MBCS y Unicode
  var wm = [];
  modulos.forEach(function (m) { wm = wm.concat(bytes1252(m.nombre), [0], bytesUTF16(m.nombre), [0, 0]); });
  wm.push(0, 0);
  var cfb = CFB.utils.cfb_new();
  var agregar = function (ruta, bytes) { CFB.utils.cfb_add(cfb, ruta, bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)); };
  agregar('/PROJECT', bytes1252(textoProyecto));
  agregar('/PROJECTwm', wm);
  agregar('/VBA/_VBA_PROJECT', [0xCC, 0x61, 0xFF, 0xFF, 0x00, 0x00, 0x00]);
  agregar('/VBA/dir', comprimirOVBA(Uint8Array.from(d)));
  modulos.forEach(function (m) { agregar('/VBA/' + m.nombre, comprimirOVBA(Uint8Array.from(bytes1252(cabeceraModulo(m))))); });
  // Diseño de cada formulario: un almacenamiento con el nombre del módulo
  modulos.forEach(function (m) {
    if (m.tipo !== 'formulario') return;
    var arch = escribirFormulario(m.nombre, m.formulario, opciones.avisos);
    Object.keys(arch).forEach(function (rel) { agregar('/' + m.nombre + '/' + rel, arch[rel]); });
  });
  try { CFB.utils.cfb_del(cfb, '/\u0001Sh33tJ5'); } catch (e) {}
  var salida = CFB.write(cfb, { type: 'array', fileType: 'cfb' });
  return salida instanceof Uint8Array ? salida : Uint8Array.from(salida);
}

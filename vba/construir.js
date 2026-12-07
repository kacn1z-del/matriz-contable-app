// Arma vba/motor-vba.js juntando vba/src/*.js y, con --incrustar, lo copia
// dentro de assets/hoja-matriz-contable.html (entre las marcas MOTOR-VBA).
// Uso:  node vba/construir.js            → solo arma motor-vba.js
//       node vba/construir.js --incrustar → además actualiza el HTML
const fs = require('fs'), path = require('path');
const dir = __dirname, src = path.join(dir, 'src');
const partes = fs.readdirSync(src).filter(f => f.endsWith('.js')).sort();
const cuerpo = partes.map(f => '// ── ' + f + ' ──\n' + fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
const dirPuente = path.join(dir, 'puente');
const puente = fs.existsSync(dirPuente) ? '\n/* Puente con la Matriz Contable (solo en el navegador) */\n' + fs.readdirSync(dirPuente).filter(f => f.endsWith('.js')).sort().map(f => '// ── puente/' + f + ' ──\n' + fs.readFileSync(path.join(dirPuente, f), 'utf8')).join('\n') : '';
const salida = `/* Motor VBA de Matriz Contable CR — generado por vba/construir.js desde vba/src. No editar a mano. */
var MotorVBA = (function () {
${cuerpo}
return {
  version: '1.0.0',
  CONFIG: CONFIG,
  extraerVBAdeCFB: extraerVBAdeCFB,
  descomprimirOVBA: descomprimirOVBA,
  comprimirOVBA: comprimirOVBA,
  crearVbaProjectBin: crearVbaProjectBin,
  crearProyecto: function (opciones) { return new Proyecto(opciones); },
  // Vista sin código de un formulario (para el diseñador): mismo modelo que en ejecución
  escribirFormulario: escribirFormulario,
  leerDisenoFormulario: leerDisenoFormulario,
  vistaFormulario: function (nombre, diseno) { return new ObjFormulario({ host: {} }, { info: { nombre: nombre } }, diseno); },
  parsearModulo: parsearModulo,
  ErrorVBA: ErrorVBA,
  valores: { VACIO: VACIO, NULO: NULO, FALTANTE: FALTANTE, Fecha: Fecha, ArregloVBA: ArregloVBA, ErrorCelda: ErrorCelda, arreglo2D: arreglo2D,
    filasDeArreglo: function (x) { if (x.lim.length === 1) return [x.datos.slice()]; if (x.lim.length !== 2) return [[]]; var nc = x.lim[1][1] - x.lim[1][0] + 1, f = []; for (var i = 0; i < x.datos.length; i += nc) f.push(x.datos.slice(i, i + nc)); return f; }, aTexto: aTexto, aNumero: aNumero, deHost: deHost, aHost: aHost, esObjeto: esObjeto, v_: v_ },
  Rango: Rango,
  r1c1AA1: r1c1AA1,
  a1AR1C1: a1AR1C1,
  formatVBA: formatVBA
};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = MotorVBA;
`;
fs.writeFileSync(path.join(dir, 'motor-vba.js'), salida);
console.log('motor-vba.js: ' + salida.length + ' bytes, ' + partes.length + ' partes');
if (process.argv.includes('--incrustar')) {
  const html = path.join(dir, '..', 'assets', 'hoja-matriz-contable.html');
  let t = fs.readFileSync(html, 'utf8');
  const ini = '<!-- MOTOR-VBA:INICIO -->', fin = '<!-- MOTOR-VBA:FIN -->';
  const bloque = ini + '\n<script>\n' + (salida + puente).replace(/<\/script/gi, '<\\/script') + '</script>\n' + fin;
  const a = t.indexOf(ini), b = t.indexOf(fin);
  if (a === -1 || b === -1) { console.error('No se encontraron las marcas MOTOR-VBA en el HTML'); process.exit(1); }
  t = t.slice(0, a) + bloque + t.slice(b + fin.length);
  fs.writeFileSync(html, t);
  console.log('Incrustado en ' + path.relative(process.cwd(), html));
}

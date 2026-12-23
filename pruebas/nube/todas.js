// Corre todas las pruebas con dos personas, una tras otra.
//   node todas.js        → con el simulador de Firestore (sin emulador)
//   node todas.js real   → con los emuladores oficiales (usar "npm run vivo")
const { spawnSync, execSync } = require('child_process');
const fs = require('fs');
const real = process.argv[2] === 'real';
const env = Object.assign({}, process.env, real ? { REAL: '1' } : {});
const lista = ['p1.js', 'p2.js', 'p3.js', 'p6-estructura.js', 'p7-principal.js', 'p8-deshacer.js', 'p9-deshacer-vivo.js', 'p10-hojas-grandes.js', 'p11-cuadro-nombres.js', 'p12-excel-ida-vuelta.js', 'p13-contrasena.js', 'p20-solver.js', 'p21-menciones.js', 'p22-vista-hoja.js', 'p23-sugerencias-teclado.js', 'p24-teclas-indigenas.js', 'p25-guia.js', 'p26-lectura-bribri.js', 'p27-practica-audio-excel.js', 'p28-cerrar-libros.js', 'p29-libros-mejoras.js', 'p30-respaldo.js', 'p31-papelera.js', 'p32-abrir-compartido.js', 'p33-compartir-pdf.js', 'p34-plantillas.js', 'p35-carpetas.js', 'p36-comparar.js', 'p37-pdf-clave.js', 'p38-firma.js', 'p39-constancia.js', 'p44-honorarios.js', 'p46-abrir-con.js', 'p47-redondeo-fechas.js', 'p48-texto-formatos.js', 'p49-python-bibliotecas.js', 'p50-python-nube.js', 'p51-indices.js', 'p52-columnas-grandes.js', 'p53-varios-nucleos.js', 'p54-recalcular-cambios.js', 'p55-sheets-sexta.js', 'p57-plantilla-fondo.js', 'p58-plantillas-macros.js', 'p59-graficos-plantillas.js', 'p60-exportar-formato-graficos.js', 'p61-embudo-vision.js', 'p62-caja-bigotes.js', 'p63-plantillas-rapido.js', 'p64-estados-cuenta.js', 'p65-reglas-conciliacion.js', 'p66-tarjeta-credito.js', 'p67-activos-fijos.js', 'p68-flujo-proyectado.js', 'p69-balance-comparativo.js', 'p70-vencimientos-cliente.js', 'p71-bitacora.js', 'p72-scripts-office.js', 'p73-office-js.js', 'p74-tareas-automaticas.js', 'p75-pro-para-siempre.js', 'p76-resumen-planes.js', 'p77-mis-pagos.js', 'p78-invitar.js', 'p79-sinpe.js', 'p80-planes-disponibles.js', 'p81-razones.js', 'p82-cobro-clientes.js', 'p83-libro-gigante.js', '../api/prueba-enviar-aviso.mjs', '../api/prueba-paypal-repetidas.mjs', '../api/prueba-avisos-pagos.mjs', '../api/prueba-avisos-prueba.mjs', '../api/prueba-mi-cuenta.mjs', '../api/prueba-invitaciones.mjs', '../api/prueba-sinpe.mjs'].concat(real ? ['p4-roles.js', 'p40-recepcion.js', 'p41-pedir-facturas.js', 'p42-leer-facturas.js', 'p43-proveedor-hacienda.js', 'p45-correo.js', 'p56-acceso-vence.js'] : []);
// La versión que está hoy en main, para ver que también funciona con las reglas
if (real) {
  try {
    fs.writeFileSync(__dirname + '/produccion.html', execSync('git show origin/main:assets/hoja-matriz-contable.html', { cwd: __dirname, maxBuffer: 1 << 28 }));
    lista.push('p5-produccion.js');
  } catch (e) { console.log('(sin origin/main: me salto la prueba de la versión de producción)'); }
}
let malas = 0;
for (const p of lista) {
  console.log('\n== ' + p);
  const e = p === 'p5-produccion.js' ? Object.assign({}, env, { HTML: __dirname + '/produccion.html' }) : env;
  const r = spawnSync(process.execPath, [__dirname + '/' + p], { env: e, encoding: 'utf8', maxBuffer: 1 << 26 });
  const salida = (r.stdout || '') + (r.stderr || '');
  process.stdout.write(salida.split('\n').filter(l => !/GrpcConnection|PERMISSION_DENIED:|^\s*$/.test(l)).join('\n') + '\n');
  const m = salida.match(/FALLOS (\d+)/);
  if (!m || +m[1] > 0 || r.status !== 0) malas++;
}
console.log('\n' + (malas ? malas + ' archivo(s) con fallas' : 'Todo bien: ' + lista.length + ' archivos'));
process.exit(malas ? 1 : 0);

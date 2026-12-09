// La versión que está hoy en producción (main), con las reglas nuevas: ¿algún permiso negado?
const U = require('./util.js');
const estado = P => P.page.evaluate(() => (document.getElementById('syncStatusDot').className + ' · ' + document.getElementById('syncStatusText').textContent).trim());
(async () => {
  const { b, A, B, server, id } = await U.preparar();
  const barras = [];
  const mirar = async () => { barras.push('A: ' + await estado(A), 'B: ' + await estado(B)); };
  await U.escribir(A, 'A1', 'ana'); await U.espera(3000); await mirar();
  await U.escribir(B, 'B1', 'beto'); await U.espera(3000); await mirar();
  await A.page.evaluate(() => { snapshot(); for (var i = 1; i <= 30; i++) sheetData.Hoja1['F' + i] = 'f' + i; sheetFormats.Hoja1.A1 = { bold: true }; buildTable(); autoSave(); });
  await U.espera(3500); await mirar();
  await B.page.evaluate(() => { sheetNotes.Hoja1 = { A1: 'nota' }; colWidths.Hoja1 = { A: 120 }; autoSave(); }); await U.espera(3000); await mirar();
  U.ver('B1 de Beto llega a la nube', U.nube(server, id, 'Hoja1', 'B1'), 'beto');
  U.ver('F30 de Ana llega a la nube', U.nube(server, id, 'Hoja1', 'F30'), 'f30');
  U.ver('nota de Beto llega', (server['matrices/' + id].sheetNotes || {}).Hoja1, { A1: 'nota' });
  const negados = barras.filter(x => /permis|denied|error/i.test(x));
  U.ver('ningún permiso negado', negados, []);
  console.log('   barras:', [...new Set(barras)]);
  console.log('errores A', A.errores.slice(0, 5), 'B', B.errores.slice(0, 5));
  console.log('FALLOS', U.fallos());
  await b.close();
})();

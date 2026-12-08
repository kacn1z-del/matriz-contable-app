const U = require('./util.js');
(async () => {
  const { b, A, B, server, id } = await U.preparar();
  await U.escribir(A, 'A1', 'uno'); await U.espera(2000);
  await B.page.evaluate(() => { activeSheet = 'Hoja2'; buildTable(); });
  await U.escribir(B, 'B2', 'en hoja2'); await U.espera(2500);
  // Ana agrega una hoja y escribe
  await A.page.click('#addTabBtn'); await U.espera(300);
  const nueva = await A.page.evaluate(() => activeSheet);
  await U.escribir(A, 'A1', 'en la nueva'); await U.espera(3500);
  U.ver('hoja nueva: Beto la tiene', await B.page.evaluate(h => sheets.indexOf(h) !== -1, nueva), true);
  U.ver('hoja nueva: Beto ve A1', await U.valor(B, nueva, 'A1'), 'en la nueva');
  U.ver('hoja nueva: Beto sigue en Hoja2', await B.page.evaluate(() => activeSheet), 'Hoja2');
  // Ana renombra Hoja2 → Ventas (Beto está en ella)
  await A.page.evaluate(() => { openTabMenu('Hoja2'); document.getElementById('renameInput').value = 'Ventas'; });
  await A.page.evaluate(() => { const b = Array.from(document.querySelectorAll('#tabMenuOverlay button')).find(x => /renombr/i.test(x.textContent)); if (b) b.click(); else console.log('sin boton'); });
  await U.espera(4000);
  U.ver('renombrar: Ana tiene Ventas', await A.page.evaluate(() => sheets.indexOf('Ventas') !== -1), true);
  U.ver('renombrar: Beto tiene Ventas', await B.page.evaluate(() => sheets.indexOf('Ventas') !== -1 && sheets.indexOf('Hoja2') === -1), true);
  U.ver('renombrar: Beto ve B2 en Ventas', await U.valor(B, 'Ventas', 'B2'), 'en hoja2');
  U.ver('renombrar: nube sin Hoja2', Object.keys(server).filter(p => p.indexOf('/hojas/') > 0 && server[p].hoja === 'Hoja2').length, 0);
  // Beto escribe en Ventas
  await B.page.evaluate(() => { activeSheet = 'Ventas'; buildTable(); });
  await U.escribir(B, 'C3', 'beto ventas'); await U.espera(3000);
  U.ver('renombrar: Ana ve C3', await U.valor(A, 'Ventas', 'C3'), 'beto ventas');
  U.ver('todos iguales', await U.iguales(A, B, server, id), true);
  console.log('errores A', A.errores.slice(0, 5), 'B', B.errores.slice(0, 5));
  console.log('FALLOS', U.fallos());
  await b.close();
})();

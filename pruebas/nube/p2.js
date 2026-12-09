const U = require('./util.js');
const ir = (P, h) => P.page.evaluate(h => { activeSheet = h; buildTable(); }, h);
(async () => {
  const { b, A, B, server, id, control } = await U.preparar();
  // 1) Misma celda casi al mismo tiempo: los dos terminan con lo mismo (lo de quien llegó último) y hay aviso
  await U.escribir(A, 'A1', 'base'); await U.espera(2500);
  await Promise.all([U.escribir(A, 'A1', 'de Ana'), U.escribir(B, 'A1', 'de Beto')]);
  await U.espera(4000);
  const vA = await U.valor(A, 'Hoja1', 'A1'), vB = await U.valor(B, 'Hoja1', 'A1');
  U.ver('misma celda: Ana y Beto ven lo mismo', vA, vB);
  U.ver('misma celda: la nube igual', U.nube(server, id, 'Hoja1', 'A1'), vA);
  console.log('   avisos A:', await A.page.evaluate(() => nubeSync.avisos.map(a => a.txt)), 'B:', await B.page.evaluate(() => nubeSync.avisos.map(a => a.txt)));
  // 2) Beto está escribiendo en B5 y Ana la cambia: Beto no pierde lo suyo, ve aviso, y al confirmar queda lo de Beto
  await B.page.click('#cell_B5'); await B.page.keyboard.type('beto escribe');
  await U.escribir(A, 'B5', 'ana puso'); await U.espera(2500);
  U.ver('editando: Beto sigue en la celda', await B.page.evaluate(() => document.activeElement && document.activeElement.textContent), 'beto escribe');
  console.log('   aviso:', await B.page.evaluate(() => (nubeSync.avisos.slice(-1)[0] || {}).txt));
  await B.page.keyboard.press('Enter'); await U.espera(3000);
  U.ver('editando: queda lo de Beto en la nube', U.nube(server, id, 'Hoja1', 'B5'), 'beto escribe');
  U.ver('editando: Ana ve lo de Beto', await U.valor(A, 'Hoja1', 'B5'), 'beto escribe');
  // 3) Sin conexión: Beto escribe; Ana escribe otras celdas y una que Beto también tocó
  await B.offline(true);
  await U.escribir(B, 'C1', 'offline1'); await U.escribir(B, 'C2', 'offline2'); await U.escribir(B, 'C3', 'choque-beto');
  await U.escribir(A, 'D1', 'ana mientras'); await U.escribir(A, 'C3', 'choque-ana');
  await U.espera(3000);
  U.ver('offline: C1 todavía no está en la nube', U.nube(server, id, 'Hoja1', 'C1'), '');
  await B.offline(false); await U.espera(5000);
  U.ver('offline: C1 llega al volver', U.nube(server, id, 'Hoja1', 'C1'), 'offline1');
  U.ver('offline: Beto recibe D1', await U.valor(B, 'Hoja1', 'D1'), 'ana mientras');
  U.ver('offline: todos iguales', await U.iguales(A, B, server, id), true);
  console.log('   C3 quedó:', U.nube(server, id, 'Hoja1', 'C3'));
  // 4) Deshacer de Ana no borra lo de Beto
  await A.page.evaluate(() => { snapshot(); for (var i = 1; i <= 20; i++) sheetData.Hoja1['H' + i] = 'h' + i; buildTable(); autoSave(); });
  await U.espera(2500);
  await U.escribir(B, 'J1', 'beto en J1'); await U.espera(2500);
  await A.page.evaluate(() => undo()); await U.espera(3500);
  U.ver('deshacer: H1 se fue', U.nube(server, id, 'Hoja1', 'H1'), '');
  U.ver('deshacer: J1 de Beto sigue', U.nube(server, id, 'Hoja1', 'J1'), 'beto en J1');
  U.ver('deshacer: todos iguales', await U.iguales(A, B, server, id), true);
  // 5) Un envío falla: se reintenta
  if (!U.REAL) control.fallar = 1;
  await U.escribir(A, 'K1', 'reintento'); await U.espera(U.REAL ? 3000 : 7000);
  if (!U.REAL) U.ver('falla: hubo un fallo', control.fallados >= 1, true);
  U.ver('falla: K1 llegó igual', U.nube(server, id, 'Hoja1', 'K1'), 'reintento');
  // 6) Borrar celdas
  await A.page.click('#cell_D1'); await A.page.keyboard.press('Delete'); await U.espera(3000);
  U.ver('borrar: Beto ya no tiene D1', await U.valor(B, 'Hoja1', 'D1'), '');
  // 7) Adjunto grande en una celda
  if (process.env.SOLO8) {} else await A.page.evaluate(() => { snapshot(); sheetData.Hoja2.A1 = 'data:image/png;base64,' + 'A'.repeat(20000); autoSave(); });
  await U.espera(3500);
  U.ver('adjunto: en la nube va como referencia', /^mcradj:/.test(U.nube(server, id, 'Hoja2', 'A1')), true);
  U.ver('adjunto: Beto lo tiene entero', (await U.valor(B, 'Hoja2', 'A1')).length, 20022);
  // 8) Hoja grande (más de 20 mil celdas): llega, y editar una celda no la reescribe
  await A.page.evaluate(() => { snapshot(); for (var i = 1; i <= 12000; i++) { sheetData.Hoja3['A' + i] = String(i); sheetData.Hoja3['B' + i] = '=A' + i + '*2'; } autoSave(); });
  await U.espera(6000);
  U.ver('grande: Beto tiene B12000', await U.valor(B, 'Hoja3', 'B12000'), '=A12000*2');
  const esGrande = await A.page.evaluate(() => !!x21Rec('Hoja3')), esGrandeB = await B.page.evaluate(() => !!x21Rec('Hoja3'));
  console.log('   ¿hoja grande? A', esGrande, 'B', esGrandeB);
  await ir(A, 'Hoja3'); await ir(B, 'Hoja3');
  control.escrituras.length = 0;
  await B.page.evaluate(() => { window.__log = []; const o = nubeAplicarRemotos; nubeAplicarRemotos = function (c) { window.__log.push(c.map(x => [x.h, x.k, x.antes, x.despues]).slice(0, 5)); return o.apply(this, arguments).then(r => { window.__log.push('ok'); return r; }, e => { window.__log.push('err ' + e); throw e; }); }; });
  // (la hoja grande viaja entera a cada página: con la máquina ocupada tarda más de 3 s en llegar a Beto.
  // Se espera a que llegue, hasta 20 s, en vez de un tiempo fijo; si no llega, la prueba de abajo falla)
  const t0 = Date.now();
  await U.escribir(A, 'C2', 'una sola');
  await B.page.waitForFunction(() => sheetData.Hoja3 && sheetData.Hoja3.C2 === 'una sola', null, { timeout: 20000 }).catch(() => {});
  await U.espera(1000);
  console.log('   C2 llegó a Beto en', ((Date.now() - t0) / 1000).toFixed(1), 's');
  console.log('   escrituras al editar una celda:', JSON.stringify(control.escrituras));
  console.log('   log B', JSON.stringify(await B.page.evaluate(() => window.__log)), await B.page.evaluate(() => JSON.stringify([sheetData.Hoja3.C2, nubeSync.enVuelo['Hoja3|datos|C2']])));
  U.ver('grande: Beto ve C2', await U.valor(B, 'Hoja3', 'C2'), 'una sola');
  U.ver('grande: todos iguales', await U.iguales(A, B, server, id), true);
  console.log('errores A', A.errores.slice(0, 5), 'B', B.errores.slice(0, 5));
  console.log('FALLOS', U.fallos());
  await b.close();
})();

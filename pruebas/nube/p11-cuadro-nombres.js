// Cuadro de nombres: ir a celdas, rangos, filas, columnas, otras hojas y nombres; nombrar lo elegido
//   node p11-cuadro-nombres.js        HTML=/ruta/app.html node p11-cuadro-nombres.js
const { chromium } = require('playwright');
const HTML = process.env.HTML || require('path').resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → obtuve ' + JSON.stringify(obtenido).slice(0, 300) + ', esperaba ' + JSON.stringify(esperado).slice(0, 300)));
}
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = [], avisos = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => { avisos.push(d.message()); d.accept(); });
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));
  await page.evaluate(() => {
    sheetData.Hoja1 = { B2: '10', C2: '20', D2: '30', B3: '1', C3: '2', D3: '3' };
    if (sheets.indexOf('Hoja2') === -1) { sheets.push('Hoja2'); sheetData.Hoja2 = { B7: 'aquí' }; sheetFormats.Hoja2 = {}; sheetMerges.Hoja2 = []; }
    activeSheet = 'Hoja1'; buildTable();
  });
  const estado = () => page.evaluate(() => ({ hoja: activeSheet, celda: document.getElementById('cellRef').textContent, caja: document.getElementById('nameBox').value, sel: [selRangeStart, selRangeEnd], foco: (document.activeElement || {}).id || '' }));
  const escribir = async (t, tecla) => { await page.click('#nameBox'); await page.keyboard.press('Control+A'); await page.keyboard.type(t); await page.keyboard.press(tecla || 'Enter'); await page.waitForTimeout(150); };

  await page.click('#cell_B3');
  ver('al tocar B3 el cuadro dice B3', (await estado()).caja, 'B3');

  await escribir('c7');
  let e = await estado();
  ver('escribir c7: va a C7', [e.celda, e.foco, e.caja], ['C7', 'cell_C7', 'C7']);
  ver('escribir c7: no se escribió nada en la celda', await page.evaluate(() => [sheetData.Hoja1.B3, sheetData.Hoja1.C7 || '']), ['1', '']);

  await escribir('B2:D3');
  e = await estado();
  ver('escribir B2:D3: queda elegido', e.sel, ['B2', 'D3']);
  ver('escribir B2:D3: se marcan las celdas', await page.evaluate(() => document.querySelectorAll('#sheetTable .in-range').length), 6);

  await escribir('Ventas');
  ver('nombre nuevo: se crea con lo elegido', await page.evaluate(() => rangosNombrados.VENTAS && [rangosNombrados.VENTAS.hoja, rangosNombrados.VENTAS.from, rangosNombrados.VENTAS.to]), ['Hoja1', 'B2', 'D3']);
  ver('nombre nuevo: el cuadro lo muestra', (await estado()).caja, 'VENTAS');
  ver('nombre nuevo: sirve en fórmulas', await page.evaluate(() => { sheetData.Hoja1.F1 = '=SUMA(Ventas)'; cacheCalculo = null; return String(computeValue('F1')); }), '66');

  await page.click('#cell_A1');
  ver('al volver a A1 el cuadro dice A1', (await estado()).caja, 'A1');
  await escribir('ventas');
  e = await estado();
  ver('escribir el nombre: elige su rango', e.sel, ['B2', 'D3']);
  ver('escribir el nombre: el cuadro muestra el nombre', e.caja, 'VENTAS');

  await escribir('C:C');
  e = await estado();
  ver('columna entera C:C', e.sel, ['C1', await page.evaluate(() => 'C' + ROWS)]);
  await escribir('5:5');
  e = await estado();
  ver('fila entera 5:5', e.sel, ['A5', await page.evaluate(() => colLetter(COLS - 1) + '5')]);

  await escribir('Hoja2!B7');
  e = await estado();
  ver('otra hoja: Hoja2!B7', [e.hoja, e.celda], ['Hoja2', 'B7']);
  await escribir('hoja1');
  e = await estado();
  ver('el nombre de una hoja lleva a esa hoja', [e.hoja, e.celda], ['Hoja1', 'A1']);

  await page.click('#nameBox'); await page.keyboard.press('Control+A'); await page.keyboard.type('Z99');
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  e = await estado();
  ver('Escape: no se mueve y vuelve a la hoja', [e.celda, e.caja, e.foco], ['A1', 'A1', 'cell_A1']);

  const nAvisos = avisos.length;
  await escribir('1A$');
  ver('algo inválido: avisa y no se mueve', [avisos.length - nAvisos, (await estado()).celda], [1, 'A1']);

  await page.click('#nameBox');
  ver('la lista muestra los nombres', await page.evaluate(() => [document.getElementById('nameBoxLista').classList.contains('show'), Array.from(document.querySelectorAll('#nameBoxLista .nbItem')).map(x => x.getAttribute('data-v'))]), [true, ['VENTAS']]);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  ver('elegir de la lista con flechas', (await estado()).sel, ['B2', 'D3']);
  await page.click('#nameBox'); await page.waitForTimeout(100);
  await page.click('#nameBoxLista .nbItem'); await page.waitForTimeout(150);
  ver('elegir de la lista con el mouse', (await estado()).sel, ['B2', 'D3']);

  // Hoja grande (se dibuja por partes): ir lejos
  await page.evaluate(() => { var d = sheetData.Hoja1; for (var i = 10; i <= 5000; i++) d['A' + i] = 'x' + i; ROWS = 5000; buildTable(); });
  await escribir('D4800');
  e = await estado();
  ver('hoja grande: ir a D4800', [e.celda, e.foco], ['D4800', 'cell_D4800']);
  await escribir('B12000');
  e = await estado();
  ver('más allá de lo usado: la hoja crece como en Excel', [e.celda, await page.evaluate(() => ROWS >= 12000)], ['B12000', true]);

  // Teléfono: el cuadro se ve y cabe
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  ver('teléfono: el cuadro se ve', await page.evaluate(() => { var r = document.getElementById('nameBox').getBoundingClientRect(); return r.width > 40 && r.height > 20 && r.right < 200; }), true);

  ver('errores de la página', errores.slice(0, 5), []);
  console.log('FALLOS', fallos);
  await b.close();
})();

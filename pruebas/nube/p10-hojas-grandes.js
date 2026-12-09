// Hojas grandes con celdas combinadas hacia abajo: se dibujan por partes
//   node p10-hojas-grandes.js        HTML=/ruta/app.html node p10-hojas-grandes.js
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
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));
  // Libro contable de 3000 filas con encabezado combinado y combinadas en medio
  const r = await page.evaluate(() => {
    var d = sheetData.Hoja1 = {};
    for (var i = 3; i <= 3000; i++) { d['A' + i] = 'Cuenta ' + i; d['B' + i] = String(i * 3); d['C' + i] = String(i); d['E' + i] = '=B' + i + '-C' + i; }
    d.A1 = 'Cuenta'; d.B1 = 'Debe'; d.C1 = 'Haber';
    sheetMerges.Hoja1 = [{ r1: 0, c1: 0, r2: 1, c2: 0 }, { r1: 0, c1: 1, r2: 1, c2: 1 }, { r1: 999, c1: 1, r2: 1002, c2: 1 }, { r1: 1999, c1: 2, r2: 2004, c2: 3 }];
    ROWS = 3000;
    var t0 = performance.now(); buildTable(); var ms = performance.now() - t0;
    return { ms: Math.round(ms), filas: document.querySelectorAll('#sheetTable tbody tr[data-r]').length };
  });
  console.log('   armar la hoja:', r.ms, 'ms,', r.filas, 'filas dibujadas');
  ver('combinadas: se dibuja solo una parte de las filas', r.filas < 400, true);
  ver('combinadas: el encabezado combinado está', await page.evaluate(() => { var el = document.getElementById('cell_A1'); return el ? el.parentElement.rowSpan : 0; }), 2);

  // Bajar hasta la combinada de la fila 1000 y ponerla justo en el borde de lo dibujado
  const alineado = async (fila) => page.evaluate((fila) => {
    var th = document.querySelector('#sheetTable thead th[data-col="4"]'), el = document.getElementById('cell_E' + fila);
    if (!th || !el) return 'no está E' + fila;
    return Math.abs(th.getBoundingClientRect().left - el.parentElement.getBoundingClientRect().left) < 2;
  }, fila);
  for (const destino of [1001, 1003, 1060, 2002, 2006, 2950, 10]) {
    await page.evaluate((f) => { ventanaAsegurarFila(f); var el = document.getElementById('cell_A' + f); if (el) el.scrollIntoView({ block: 'center' }); }, destino);
    await page.waitForTimeout(250);
    await page.evaluate(() => ventanaActualizar());
    await page.waitForTimeout(150);
    const est = await page.evaluate(() => ({ ini: ventana.ini, fin: ventana.fin, n: document.querySelectorAll('#sheetTable tbody tr[data-r]').length }));
    const enteras = await page.evaluate(() => (sheetMerges.Hoja1 || []).every(function (m) {
      var dentro = 0; for (var r = m.r1; r <= m.r2; r++) if (document.querySelector('#sheetTable tr[data-r="' + r + '"]')) dentro++;
      return dentro === 0 || dentro === m.r2 - m.r1 + 1;
    }));
    ver('ir a la fila ' + destino + ': ninguna combinada quedó cortada', enteras, true);
    ver('ir a la fila ' + destino + ': las columnas siguen alineadas', await alineado(destino), true);
    ver('ir a la fila ' + destino + ': pocas filas dibujadas', est.n < 400, true);
  }
  ver('combinada del medio: B1000 ocupa 4 filas', await page.evaluate(() => { ventanaAsegurarFila(1000); var el = document.getElementById('cell_B1000'); return el ? el.parentElement.rowSpan : 0; }), 4);
  // Escribir en una celda de la zona y que se guarde bien
  await page.evaluate(() => { ventanaAsegurarFila(1500); var el = document.getElementById('cell_D1500'); el.scrollIntoView({ block: 'center' }); });
  await page.click('#cell_D1500'); await page.keyboard.type('ok'); await page.keyboard.press('Enter');
  ver('escribir en la fila 1500', await page.evaluate(() => sheetData.Hoja1.D1500), 'ok');
  ver('errores de la página', errores.slice(0, 5), []);
  console.log('FALLOS', fallos);
  await b.close();
})();

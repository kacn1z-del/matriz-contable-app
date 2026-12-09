// Deshacer por cambios (EXCEL 26), una sola persona, sin nube.
//   node p8-deshacer.js            (usa la app de assets/)
//   HTML=/ruta/app.html node p8-deshacer.js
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
  await page.waitForFunction(() => typeof snapshot === 'function' && typeof x26 === 'object', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  // Se cierran las pantallas de bienvenida
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));
  // El libro (lo que se puede deshacer), con las claves ordenadas
  await page.evaluate(() => {
    window.__foto = function () {
      function orden(v) { if (v && typeof v === 'object') { if (Array.isArray(v)) return v.map(orden); var o = {}; Object.keys(v).sort().forEach(function (k) { if (v[k] !== undefined) o[k] = orden(v[k]); }); return o; } return v; }
      var o = {}; X26_CLAVES.forEach(function (K) { o[K] = K === 'sheetData' ? (function () { var d = {}; Object.keys(sheetData).forEach(function (h) { d[h] = x21PlanoReal(sheetData[h]); }); return d; })() : window[K]; });
      return JSON.stringify(orden(o));
    };
    window.__paso = function (f) { snapshot(); f(); buildTable(); autoSave(); };
  });
  const foto = () => page.evaluate(() => __foto());
  const valor = (h, c) => page.evaluate(([h, c]) => { var v = (sheetData[h] || {})[c]; return v === undefined ? '' : v; }, [h, c]);
  const esperarOcio = () => page.waitForTimeout(450);

  // 1) Escribir con el teclado, deshacer y rehacer
  for (const [c, t] of [['A1', 'uno'], ['A2', 'dos'], ['A3', 'tres']]) { await page.click('#cell_' + c); await page.keyboard.type(t); await page.keyboard.press('Enter'); await esperarOcio(); }
  await page.evaluate(() => undo());
  ver('teclado: deshacer borra A3', await valor('Hoja1', 'A3'), '');
  ver('teclado: A2 sigue', await valor('Hoja1', 'A2'), 'dos');
  await page.evaluate(() => undo());
  ver('teclado: deshacer otra vez borra A2', await valor('Hoja1', 'A2'), '');
  await page.evaluate(() => redo());
  ver('teclado: rehacer vuelve A2', await valor('Hoja1', 'A2'), 'dos');
  await page.evaluate(() => redo());
  ver('teclado: rehacer vuelve A3', await valor('Hoja1', 'A3'), 'tres');

  // 2) Cien pasos (antes eran 25)
  await page.evaluate(() => { for (var i = 1; i <= 110; i++) __paso(function () { sheetData.Hoja1['C' + i] = 'v' + i; }); });
  await page.evaluate(() => { for (var i = 0; i < 100; i++) undo(); });
  ver('100 pasos: se deshicieron los últimos 100', [await valor('Hoja1', 'C10'), await valor('Hoja1', 'C11'), await valor('Hoja1', 'C110')], ['v10', '', '']);
  await page.evaluate(() => { for (var i = 0; i < 100; i++) redo(); });
  ver('100 pasos: y se rehacen', [await valor('Hoja1', 'C11'), await valor('Hoja1', 'C110')], ['v11', 'v110']);

  // 3) Muchos tipos de cambio: deshacer todo vuelve exacto al principio y rehacer todo, al final
  await page.evaluate(() => { var h = sheetData.Hoja1; for (var r = 1; r <= 30; r++) { h['D' + r] = String(r * 10); h['E' + r] = '=D' + r + '*2'; } h.F1 = '=SUMA(D1:D30)'; snapshot(); autoSave(); });
  await esperarOcio();
  const inicio = await foto();
  await page.evaluate(() => {
    __paso(function () { sheetFormats.Hoja1.D1 = { bold: true, bg: '#ffee00' }; });
    __paso(function () { sheetFormats.Hoja1.D1.italic = true; });                       // cambio adentro del objeto
    __paso(function () { sheetNotes.Hoja1 = sheetNotes.Hoja1 || {}; sheetNotes.Hoja1.D5 = 'nota'; });
    __paso(function () { colWidths.Hoja1 = colWidths.Hoja1 || {}; colWidths.Hoja1['3'] = 180; });
    __paso(function () { (sheetMerges.Hoja1 = sheetMerges.Hoja1 || []).push({ r1: 9, c1: 3, r2: 10, c2: 4 }); });
    __paso(function () { rangosNombrados.ventas = { ref: 'Hoja1!$D$1:$D$30' }; });
    insertarFilaEn(4);                                                                  // fila nueva antes de la 5
    insertarColumnaEn(1);                                                               // columna nueva antes de la B
    ejecutarEstructura('del_fila', 14, 1);                                              // borra una fila con datos
    __paso(function () { crearHojaDestino('Resumen'); sheetData.Resumen.A1 = '=Hoja1!F1'; });
    __paso(function () { delete sheetData.Hoja1.E7; delete sheetFormats.Hoja1.D1; });
    __paso(function () { sheetData.Hoja1.D2 = '999'; sheetData.Hoja1.D3 = '888'; });
  });
  await esperarOcio();
  const fin = await foto();
  await page.evaluate(() => { for (var i = 0; i < 12; i++) undo(); });
  const deshecho = await foto();
  ver('varios: deshacer todo deja el libro igual que al principio', deshecho === inicio, true);
  if (deshecho !== inicio) { const a = JSON.parse(inicio), d = JSON.parse(deshecho); Object.keys(a).forEach(k => { if (JSON.stringify(a[k]) !== JSON.stringify(d[k])) console.log('   difiere', k, JSON.stringify(a[k]).slice(0, 200), '→', JSON.stringify(d[k]).slice(0, 200)); }); }
  await page.evaluate(() => { for (var i = 0; i < 12; i++) redo(); });
  ver('varios: rehacer todo deja el libro igual que al final', await foto() === fin, true);
  ver('varios: la hoja Resumen volvió', await page.evaluate(() => sheets.indexOf('Resumen') !== -1), true);

  // 4) Un paso sin cambios no cuenta: deshacer va al cambio anterior
  await page.evaluate(() => { __paso(function () { sheetData.Hoja1.Z50 = 'real'; }); snapshot(); });
  await page.evaluate(() => undo());
  ver('paso vacío: deshacer quita el cambio real', await valor('Hoja1', 'Z50'), '');

  // 5) Historial de deshacer: describe los cambios y deshace hasta ahí
  await page.evaluate(() => { __paso(function () { sheetData.Hoja1.H1 = 'hola'; }); __paso(function () { sheetData.Hoja1.H1 = 'chao'; }); __paso(function () { sheetData.Hoja2 = sheetData.Hoja2 || {}; sheetData.Hoja2.A1 = 'x'; }); });
  await page.evaluate(() => abrirHistorialDeshacer());
  const items = await page.evaluate(() => Array.from(document.querySelectorAll('.hdItem .hdTxt')).slice(0, 3).map(x => x.textContent));
  ver('historial: describe los últimos cambios', items, ['Escribió "x" en Hoja2!A1', 'Cambió H1: "hola" → "chao"', 'Escribió "hola" en H1']);
  await page.evaluate(() => document.querySelectorAll('.hdItem')[1].click());
  ver('historial: tocar el 2.º deshace dos cambios', [await valor('Hoja1', 'H1'), await valor('Hoja2', 'A1')], ['hola', '']);

  // 6) Hoja grande (más de 20 000 celdas, vigilada por EXCEL 21)
  await page.evaluate(() => { __paso(function () { crearHojaDestino('Grande'); var g = sheetData.Grande; for (var r = 1; r <= 5000; r++) { g['A' + r] = 'c' + r; g['B' + r] = String(r); g['C' + r] = String(r * 2); g['D' + r] = '=B' + r + '+C' + r; g['E' + r] = 'x'; } }); });
  await esperarOcio();
  await page.evaluate(() => __paso(function () {}));   // la próxima foto ya la vigila
  ver('grande: quedó vigilada', await page.evaluate(() => !!x21Rec('Grande')), true);
  const g0 = await foto();
  await page.evaluate(() => { __paso(function () { sheetData.Grande.B10 = '7777'; }); __paso(function () { delete sheetData.Grande.A20; sheetData.Grande.F1 = 'nueva'; }); });
  await page.evaluate(() => { activeSheet = 'Grande'; buildTable(); insertarFilaEn(2); });
  await esperarOcio();
  ver('grande: la fila se insertó', await valor('Grande', 'A4'), 'c3');
  await page.evaluate(() => { undo(); undo(); undo(); });
  ver('grande: deshacer todo vuelve igual', await foto() === g0, true);
  await page.evaluate(() => { redo(); redo(); });
  ver('grande: rehacer', [await valor('Grande', 'B10'), await valor('Grande', 'A20'), await valor('Grande', 'F1')], ['7777', '', 'nueva']);
  // Reemplazar la hoja grande entera (como al importar) y deshacer
  const g1 = await foto();
  await page.evaluate(() => __paso(function () { sheetData.Grande = { A1: 'otra cosa' }; }));
  await esperarOcio();
  await page.evaluate(() => undo());
  ver('grande: deshacer el reemplazo trae la hoja de vuelta', await foto() === g1, true);

  // 7) Memoria: la pila guarda solo lo que cambió
  const tam = await page.evaluate(() => { var n = 0; undoStack.forEach(function (p) { n += p.e.length; }); return { pasos: undoStack.length, anotado: n }; });
  console.log('   pila:', JSON.stringify(tam));
  ver('errores de la página', errores.slice(0, 5), []);
  console.log('FALLOS', fallos);
  await b.close();
})();

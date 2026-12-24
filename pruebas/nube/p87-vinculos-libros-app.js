// Vínculos a otros libros de la app: =[Presupuesto]Hoja1!B3 lee un libro guardado en el dispositivo
// (o en la nube) sin elegir archivo, se pone al día al abrir, Editar vínculos actualiza y cambia el
// origen con mis libros, Pegar vínculo entre libros, este mismo libro por su nombre, y exportar.
//   node p87-vinculos-libros-app.js        HTML=/ruta/app.html node p87-vinculos-libros-app.js
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const XLSX = require('xlsx-js-style');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → obtuve ' + JSON.stringify(obtenido).slice(0, 400) + ', esperaba ' + JSON.stringify(esperado).slice(0, 400)));
}
const PRESUPUESTO = (b2) => ({
  sheets: ['Hoja1', 'Datos'],
  sheetData: { Hoja1: { A1: 'Rubro', B2: String(b2), B3: '=B2*2', C1: '0,13' }, Datos: { A1: 'x', B1: '10', A2: 'y', B2: '20', A3: 'z', B3: '=B2+10' } },
  sheetFormats: {}, rangosNombrados: { TASA: { hoja: 'Hoja1', from: 'C1', to: 'C1', esTabla: false } }
});

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p87-'));
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && typeof x60ElegirOrigen === 'function', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); window.confirmarPro = () => Promise.resolve(true); });

  // Dos libros guardados en el dispositivo y un tercero (Resumen) que es el abierto
  const ids = await page.evaluate(async ([p1, p2]) => {
    const base = () => JSON.parse(JSON.stringify(estadoActualComoObjeto()));
    const a = await lbGuardarDispositivoJson(lbNuevoId(), 'Presupuesto', JSON.stringify(Object.assign(base(), p1)), 2);
    const c = await lbGuardarDispositivoJson(lbNuevoId(), 'Presupuesto 2025', JSON.stringify(Object.assign(base(), p2)), 2);
    const r = await lbGuardarDispositivoJson(lbNuevoId(), 'Resumen', JSON.stringify(Object.assign(base(), { sheets: ['Hoja1'], sheetData: { Hoja1: { D1: '7' } } })), 1);
    lbCargarEstado(Object.assign(base(), { sheets: ['Hoja1'], sheetData: { Hoja1: { D1: '7' } } }));
    lbFijar({ tipo: 'dispositivo', id: r.id, nombre: 'Resumen', firma: lbFirma() });
    activeSheet = 'Hoja1'; buildTable();
    return { pres: a.id, pres25: c.id, res: r.id };
  }, [PRESUPUESTO(1000), PRESUPUESTO(50)]);

  const celdas = (ks) => page.evaluate(ks => { cacheCalculo = null; buildTable(); return ks.map(k => document.getElementById('cell_' + k).textContent.replace(/\s/g, '')); }, ks);
  const esperar = (k, txt) => page.waitForFunction(([k, t]) => { cacheCalculo = null; buildTable(); return document.getElementById('cell_' + k).textContent.replace(/\s/g, '') === t; }, [k, txt], { timeout: 15000 }).then(() => true, () => false);

  await page.evaluate(() => {
    Object.assign(sheetData.Hoja1, {
      A1: '=[Presupuesto]Hoja1!B3', A2: '=SUMA([Presupuesto]Hoja1!B2:B3)', A3: '=[Presupuesto]!TASA*100',
      A4: '=BUSCARV("z";[presupuesto]datos!A1:B3;2;FALSO)', A5: '=[Resumen]Hoja1!D1*2', A6: '=[Presupuesto]NoExiste!A1', A7: "='[Presupuesto]Hoja1'!A1"
    });
    buildTable();
  });
  ver('una fórmula a un libro de la app trae sus valores sola', await esperar('A1', '2000'), true);
  ver('rangos, nombres, BUSCARV (mayúsculas no importan), este mismo libro y hoja que no existe', await celdas(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']), ['2000', '3000', '13', '30', '14', '#REF!', 'Rubro']);
  ver('queda guardada la fuente (libro del dispositivo) y solo las hojas usadas', await page.evaluate(() => { const b = colWidths.__librosExt.presupuesto; return [b.n, b.fuente.tipo, b.fuente.nombre, Object.keys(b.hojas).sort(), Object.keys(b.nombres)]; }),
    ['Presupuesto', 'dispositivo', 'Presupuesto', ['Datos', 'Hoja1'], ['TASA']]);
  ver('Editar vínculos: el libro sale en verde como «Tu libro»', await page.evaluate(() => x8BuscarVinculos().filter(v => v.tipo === 'libro').map(v => [v.origen, x8EstadoVinculo(v).c, /📱 Tu libro «Presupuesto»/.test(x8EstadoVinculo(v).t)])),
    [['Presupuesto', 'verde', true]]);

  // Cambia el Presupuesto guardado y se "vuelve a abrir" el Resumen: se pone al día solo
  await page.evaluate(async ([id, p, r]) => {
    await lbGuardarDispositivoJson(id, 'Presupuesto', JSON.stringify(Object.assign(JSON.parse(JSON.stringify(estadoActualComoObjeto())), p)), 2);
    const est = JSON.parse(JSON.stringify(estadoActualComoObjeto())); lbCargarEstado(est); lbFijar({ tipo: 'dispositivo', id: r, nombre: 'Resumen', firma: lbFirma() }); buildTable();
  }, [ids.pres, PRESUPUESTO(5000), ids.res]);
  ver('al abrir el libro los valores se ponen al día solos', await esperar('A1', '10000'), true);
  ver('…y todo lo demás también', await celdas(['A2', 'A4']), ['15000', '30']);

  // Editar vínculos ▸ Actualizar valores: con un libro de la app, sin preguntar nada
  await page.evaluate(async ([id, p]) => { await lbGuardarDispositivoJson(id, 'Presupuesto', JSON.stringify(Object.assign(JSON.parse(JSON.stringify(estadoActualComoObjeto())), p)), 2); }, [ids.pres, PRESUPUESTO(7000)]);
  await page.evaluate(() => { abrirEditarVinculos(); document.querySelectorAll('.x8VincChk').forEach(c => { c.checked = /Presupuesto/.test(c.closest('.x8VincFila').textContent); c.dispatchEvent(new Event('change')); }); });
  await page.click('.x8VincAcc button[data-a="act"]');
  ver('Actualizar valores lee otra vez el libro de la app', await esperar('A1', '14000'), true);

  // Cambiar origen: elegir otro de mis libros
  await page.evaluate(() => { cerrarPanel(); abrirEditarVinculos(); document.querySelectorAll('.x8VincChk').forEach(c => { c.checked = /Presupuesto/.test(c.closest('.x8VincFila').textContent); c.dispatchEvent(new Event('change')); }); });
  await page.click('.x8VincAcc button[data-a="cam"]');
  await page.waitForSelector('[data-x60i]', { timeout: 10000 });
  const lista = await page.evaluate(() => Array.from(document.querySelectorAll('[data-x60i]')).map(x => x.textContent));
  ver('Cambiar origen ofrece un archivo y mis libros de la app (sin el abierto)', [true, lista.some(t => /📱 Presupuesto 2025/.test(t)), lista.some(t => /Resumen/.test(t)), await page.evaluate(() => !!document.getElementById('x60Arch'))], [true, true, false, true]);
  await page.evaluate(() => Array.from(document.querySelectorAll('[data-x60i]')).find(x => /Presupuesto 2025/.test(x.textContent)).click());
  ver('las fórmulas pasan a nombrar «Presupuesto 2025» y traen sus valores', await esperar('A1', '100'), true);
  ver('…fórmulas reescritas', await page.evaluate(() => [sheetData.Hoja1.A1, sheetData.Hoja1.A3, Object.keys(colWidths.__librosExt)]),
    ["='[Presupuesto 2025]Hoja1'!B3", "='[Presupuesto 2025]'!TASA*100", ['presupuesto 2025']]);
  ver('…y calculan con el libro nuevo (rango, nombre, BUSCARV)', await celdas(['A1', 'A2', 'A3', 'A4']), ['100', '150', '13', '30']);

  // Exportar: el libro de la app sale como Presupuesto 2025.xlsx
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => { iniciarCacheCalculo(); try { exportarExcelInterno(); } finally { terminarCacheCalculo(); } })]);
  const salida = path.join(dir, 'salida.xlsx'); await dl.saveAs(salida);
  const z = XLSX.CFB.read(fs.readFileSync(salida), { type: 'buffer' }), parte = n => { const i = z.FullPaths.findIndex(p => p.endsWith(n)); return i < 0 ? '' : Buffer.from(z.FileIndex[i].content).toString('utf8'); };
  const hoja = parte('xl/worksheets/sheet1.xml');
  ver('exportado: [1]Hoja1!B3, nombre [1]!TASA, este mismo libro como Hoja1!D1 y destino Presupuesto 2025.xlsx', [
    /<f>\[1\]Hoja1!B3<\/f>/.test(hoja), /<f>\[1\]!TASA\*100<\/f>/.test(hoja), /<f>Hoja1!D1\*2<\/f>/.test(hoja), (parte('externalLinks/_rels/externalLink1.xml.rels').match(/Target="([^"]*)"/) || [])[1]
  ], [true, true, true, 'Presupuesto%202025.xlsx']);

  // Pegar vínculo entre libros: copiar en Presupuesto, pegar vínculo en Resumen
  await page.evaluate(async (id) => {
    const resumen = JSON.parse(JSON.stringify(estadoActualComoObjeto()));
    window.__resumen = resumen;
    lbCargarEstado(await lbLeerDispositivo(id)); lbFijar({ tipo: 'dispositivo', id: id, nombre: 'Presupuesto', firma: lbFirma() });
    activeSheet = 'Datos'; buildTable(); cacheCalculo = null;
    copiarAClipboard({ minR: 0, minC: 1, maxR: 2, maxC: 1 });
  }, ids.pres);
  await page.evaluate((id) => {
    lbCargarEstado(window.__resumen); lbFijar({ tipo: 'dispositivo', id: id, nombre: 'Resumen', firma: lbFirma() });
    activeSheet = 'Hoja1'; buildTable();
    document.getElementById('cellRef').textContent = 'E1';
    ejecutarPegado('vinculo');
  }, ids.res);
  ver('Pegar vínculo en otro libro: =[Presupuesto]Datos!B1… con el valor ya puesto', [await page.evaluate(() => [sheetData.Hoja1.E1, sheetData.Hoja1.E3, colWidths.__librosExt.presupuesto.fuente.nombre]), await celdas(['E1', 'E2', 'E3'])],
    [['=[Presupuesto]Datos!B1', '=[Presupuesto]Datos!B3', 'Presupuesto'], ['10', '20', '30']]);
  ver('Pegar vínculo en el mismo libro sigue igual (=Datos!B1)', await page.evaluate(() => { activeSheet = 'Hoja1'; copiarAClipboard({ minR: 0, minC: 3, maxR: 0, maxC: 3 }); document.getElementById('cellRef').textContent = 'F1'; ejecutarPegado('vinculo'); return [sheetData.Hoja1.F1, colWidths.__librosExt.resumen]; }), ['=D1', undefined]);

  // Un libro que no está en la app ni tiene valores: #REF! sin errores
  await page.evaluate(() => { sheetData.Hoja1.G1 = '=[NoEsta]Hoja1!A1'; });
  await page.waitForTimeout(1200);
  ver('libro que no existe en la app: #REF!', await celdas(['G1']), ['#REF!']);

  ver('sin errores en la página', errores, []);
  await b.close();

  // ── Un libro de la nube (simulador): Ana lo cierra y lo lee desde otro libro ──
  const U = require('./util.js'), espera = ms => new Promise(r => setTimeout(r, ms));
  const { b: b2, A, B } = await U.preparar();
  await U.escribir(A, 'B2', '50'); await U.escribir(A, 'C2', '=B2*3'); await espera(1500);
  await A.page.evaluate(() => new Promise(r => lbCerrar(r))); await espera(800);
  await A.page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); sheetData.Hoja1 = sheetData.Hoja1 || {}; sheetData.Hoja1.A1 = '=[Compartida]Hoja1!C2+1'; activeSheet = 'Hoja1'; buildTable(); });
  const enA = (k, t) => A.page.waitForFunction(([k, t]) => { cacheCalculo = null; buildTable(); return document.getElementById('cell_' + k).textContent.replace(/\s/g, '') === t; }, [k, t], { timeout: 15000 }).then(() => true, () => A.page.evaluate(k => document.getElementById('cell_' + k).textContent, k));
  ver('Nube: una fórmula a un libro de Mis libros trae sus valores', await enA('A1', '151'), true);
  ver('…con la fuente en la nube', await A.page.evaluate(() => { const b = colWidths.__librosExt.compartida; return [b.fuente.tipo, b.fuente.nombre]; }), ['nube', 'Compartida']);
  await U.escribir(B, 'B2', '70'); await espera(2000);
  await A.page.evaluate(() => { abrirEditarVinculos(); document.querySelectorAll('.x8VincChk').forEach(c => { c.checked = /Compartida/.test(c.closest('.x8VincFila').textContent); c.dispatchEvent(new Event('change')); }); });
  await A.page.click('.x8VincAcc button[data-a="act"]');
  ver('Nube: Beto cambia el libro y Actualizar valores lo trae', await enA('A1', '211'), true);
  const errN = A.errores.concat(B.errores).filter(x => !/Failed to load resource/.test(x));
  ver('sin errores en la página (nube)', errN, []);
  await b2.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

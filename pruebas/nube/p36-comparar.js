// Comparar libros celda por celda: con un libro del dispositivo (también lo guardado del mismo
// libro), con un libro de la nube y con un archivo de Excel; resaltado, ir a la celda y hoja de reporte.
//   node p36-comparar.js        HTML=/ruta/app.html node p36-comparar.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const U = require('./util.js');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const espera = ms => new Promise(r => setTimeout(r, ms));
const listo = () => document.readyState === 'complete' && typeof x12ListarLibrosParaComparar === 'function' && document.getElementById('cell_A1');
const opcion = (page, re) => page.evaluate(r => { const b = Array.from(document.querySelectorAll('.lbMenuOp')).find(x => new RegExp(r).test(x.textContent)); if (!b) return false; b.click(); return true; }, re);
const panel = page => page.evaluate(() => ({
  abierto: document.getElementById('mcrPanelOv').classList.contains('show'), titulo: document.getElementById('mcrPanelTitulo').textContent,
  texto: document.getElementById('mcrPanelBody').textContent.replace(/\s+/g, ' '),
  filas: Array.from(document.querySelectorAll('.x12CmpFila b')).map(b => b.textContent),
  res: Array.from(document.querySelectorAll('.x12CmpRes span')).map(s => s.textContent.replace(/\s+/g, ' ').trim()),
  libros: Array.from(document.querySelectorAll('.clLibro')).map(b => b.textContent.replace(/\s+/g, ' ').trim()),
  botones: Array.from(document.querySelectorAll('#mcrPanelFoot button')).map(b => b.textContent)
}));
const clicLibro = (page, re) => page.evaluate(r => { const b = Array.from(document.querySelectorAll('.clLibro')).find(x => new RegExp(r).test(x.textContent)); if (!b) return false; b.click(); return true; }, re);
const ENERO = { sheets: ['Hoja1', 'Hoja2'], sheetData: { Hoja1: { A1: 'Ventas', B2: '100', C3: '=B2*2', E5: 'solo enero', F6: 'igual' }, Hoja2: { A1: 'x' } }, sheetFormats: {} };
const ACTUAL = { sheets: ['Hoja1', 'Hoja3'], sheetData: { Hoja1: { A1: 'Ventas', B2: '120', C3: '=B2*3', D4: 'nuevo', F6: 'igual' }, Hoja3: { A1: 'y' } }, sheetFormats: {} };

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const ctx = await b.newContext({ viewport: { width: 420, height: 860 } });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.route(/^https?:/, r => /xlsx(-js-style)?[@\/].*\.js/.test(r.request().url())
    ? r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }) : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(listo, null, { timeout: 60000 }); await page.waitForTimeout(900);
  await page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); });
  const idEnero = await page.evaluate(async ([e, a]) => {
    const info = await lbGuardarDispositivoJson(lbNuevoId(), 'Enero', JSON.stringify(Object.assign(estadoActualComoObjeto(), e)), 2);
    lbCargarEstado(Object.assign(JSON.parse(JSON.stringify(estadoActualComoObjeto())), a)); buildTable();
    return info.id;
  }, [ENERO, ACTUAL]);
  // El botón ⚖ de Revisar y la cinta abren el mismo panel
  await page.evaluate(() => document.getElementById('btnCompararLibros').click()); await page.waitForTimeout(700);
  let p = await panel(page);
  ver('⚖ Comparar libros: sale la sección «En este dispositivo» con Enero', p.titulo === '⚖ Comparar libros' && /En este dispositivo/i.test(p.texto) && p.libros.some(x => /^📱 Enero/.test(x)), p);
  ver('…y sigue la opción de archivo y la de .csv / una sola hoja', /Un archivo \(\.json de respaldo o Excel\)/.test(p.texto) && /Otro archivo: \.csv/.test(p.texto), p.texto);
  ver('Sin sesión no sale la sección de la nube', !/Mis libros \(nube\)/.test(p.texto), p.texto);
  await clicLibro(page, '^📱 Enero'); await page.waitForTimeout(800);
  p = await panel(page);
  ver('Compara con «Enero»', /Comparando este libro con «Enero»/.test(p.texto), p.texto.slice(0, 200));
  ver('Hojas, valores, fórmulas, celdas nuevas y borradas', JSON.stringify(p.filas) === JSON.stringify(['Hoja1!B2', 'Hoja1!C3', 'Hoja1!D4', 'Hoja1!E5', 'Hoja3', 'Hoja2']), p.filas);
  ver('Resumen por tipo', JSON.stringify(p.res) === JSON.stringify(['✏️ Valor cambiado: 1', 'ƒ Fórmula cambiada: 1', '➕ Celda nueva: 1', '➖ Celda borrada: 1', '📄 Hoja: 2']), p.res);
  ver('Antes (Enero) → ahora (este libro)', /100 → 120/.test(p.texto) && /=B2\*2 → =B2\*3/.test(p.texto), p.texto);
  // Ir a la celda: cambia de hoja y resalta
  await page.evaluate(() => { activeSheet = 'Hoja3'; buildTable(); });
  await page.evaluate(() => document.querySelector('.x12CmpFila[data-i="1"]').click()); await page.waitForTimeout(500);
  ver('Tocar Hoja1!C3 va a Hoja1 y resalta las diferencias', await page.evaluate(() => activeSheet === 'Hoja1' && document.getElementById('cell_C3').classList.contains('x12Dif') && document.getElementById('cell_B2').classList.contains('x12Dif') && !document.getElementById('cell_F6').classList.contains('x12Dif')), null);
  // Hoja de reporte
  await page.evaluate(() => x12MostrarComparacion(x12Comp.difs, x12Comp.nombre)); await page.waitForTimeout(300);
  await page.evaluate(() => Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(b => /Hoja de reporte/.test(b.textContent)).click()); await page.waitForTimeout(600);
  ver('Hoja de reporte con las 6 diferencias', await page.evaluate(() => /^Comparación/.test(activeSheet) && sheetData[activeSheet].A1 === 'Comparación con: «Enero»' && sheetData[activeSheet].B6 === 'C3' && !!sheetData[activeSheet].A10 && !sheetData[activeSheet].A11), await page.evaluate(() => [activeSheet, sheetData[activeSheet]]));
  await page.evaluate(() => { undo(); x12Comp.resaltar = false; x12PintarDifs(); });
  // Desde el ⋯ del libro en el inicio
  await page.evaluate(() => ehAbrir()); await page.waitForTimeout(900);
  await page.evaluate(n => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === n); f.querySelector('[data-devmenu]').click(); }, 'Enero'); await page.waitForTimeout(200);
  ver('⋯ del libro en el inicio: «Comparar con el libro abierto»', await opcion(page, 'Comparar con el libro abierto'), null); await page.waitForTimeout(900);
  p = await panel(page);
  ver('…cierra el inicio y abre la comparación', p.filas.length === 6 && !(await page.evaluate(() => document.getElementById('excelHomeOverlay').classList.contains('show'))), p);
  await page.evaluate(() => cerrarPanel());
  // Con un archivo de Excel (sigue igual)
  const xlsx = await page.evaluate(() => {
    const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet([['Ventas'], [null, 120]]);
    XLSX.utils.book_append_sheet(wb, ws, 'Hoja1');
    return XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
  });
  const ruta = path.join(os.tmpdir(), 'p36-Febrero.xlsx'); fs.writeFileSync(ruta, Buffer.from(xlsx, 'base64'));
  await page.evaluate(() => abrirCompararLibrosX12()); await page.waitForTimeout(400);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#clArchivo')]);
  await chooser.setFiles(ruta); await page.waitForTimeout(1200);
  p = await panel(page);
  ver('Archivo de Excel: B2 igual; C3 (valor 360) y D4, F6 nuevas', /p36-Febrero\.xlsx/.test(p.texto) && JSON.stringify(p.filas) === JSON.stringify(['Hoja1!C3', 'Hoja1!D4', 'Hoja1!F6', 'Hoja3']), p);
  await page.evaluate(() => cerrarPanel()); fs.unlinkSync(ruta);
  // «Otro archivo» abre el panel de .csv / una sola hoja
  await page.evaluate(() => abrirCompararLibrosX12()); await page.waitForTimeout(400);
  await page.click('#clOtroArchivo'); await page.waitForTimeout(400);
  ver('«Otro archivo» abre el panel de .csv, respaldo con contraseña o una sola hoja', await page.evaluate(() => !!document.getElementById('cmpUnica') && document.getElementById('mcrPanelOv').classList.contains('show')), null);
  await page.evaluate(() => cerrarPanel());
  // El mismo libro: lo guardado contra lo que tiene sin guardar
  await page.evaluate(id => lbAbrirDispositivo(id, 'Enero'), idEnero); await page.waitForTimeout(500);
  await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(x => x.textContent === 'No guardar'); if (b) b.click(); }); await page.waitForTimeout(900);
  ver('Se abre Enero', await page.evaluate(() => libroAbierto.tipo === 'dispositivo' && libroAbierto.nombre === 'Enero'), await page.evaluate(() => libroAbierto));
  await page.evaluate(() => { sheetData.Hoja1.B2 = '999'; abrirCompararLibrosX12(); }); await page.waitForTimeout(700);
  p = await panel(page);
  ver('El libro abierto sale como «lo que guardaste (este libro)»', p.libros.some(x => /Enero · lo que guardaste \(este libro\)/.test(x)), p.libros);
  await clicLibro(page, '^📱 Enero'); await page.waitForTimeout(800);
  p = await panel(page);
  ver('…y muestra solo el cambio sin guardar', JSON.stringify(p.filas) === '["Hoja1!B2"]' && /lo que guardaste de «Enero»/.test(p.texto) && /100 → 999/.test(p.texto), p);
  await page.evaluate(() => cerrarPanel());
  // Nombres con < > como texto
  await page.evaluate(async () => { await lbGuardarDispositivoJson(lbNuevoId(), '<img src=x onerror="window.__xss=1">', JSON.stringify(estadoActualComoObjeto()), 1); abrirCompararLibrosX12(); });
  await page.waitForTimeout(700);
  ver('Nombres con < > se muestran como texto', await page.evaluate(() => !window.__xss && !document.querySelector('#mcrPanelBody img') && /<img src=x/.test(document.getElementById('clLibros').textContent)), null);
  await page.evaluate(() => cerrarPanel());
  // Inglés
  await page.evaluate(() => { i18nAplicarIdioma('en'); abrirCompararLibrosX12(); }); await page.waitForTimeout(800);
  p = await panel(page);
  ver('En inglés', p.titulo === '⚖ Compare workbooks' && /Versions saved on this phone/i.test(p.texto) && /On this device/i.test(p.texto), [p.titulo, p.texto.slice(0, 250)]);
  await page.evaluate(() => { cerrarPanel(); i18nAplicarIdioma('es'); });
  ver('Sin errores en la página (dispositivo)', errores.length === 0, errores);
  await b.close();

  // ── Nube ──
  const { b: b2, A, B, id } = await U.preparar();
  await U.escribir(A, 'A1', 'de la nube'); await espera(1500);
  await A.page.evaluate(() => new Promise(r => lbCerrar(r))); await espera(800);
  await A.page.evaluate(() => ehAbrir()); await espera(1500);
  await A.page.evaluate(n => { const f = Array.from(document.querySelectorAll('#excelHomeBody .ehLista .ehFila')).find(x => x.dataset.nombre === n && x.querySelector('[data-nubemenu]')); f.querySelector('[data-nubemenu]').click(); }, 'Compartida'); await espera(300);
  ver('Nube: ⋯ del libro tiene «Comparar con el libro abierto»', await opcion(A.page, 'Comparar con el libro abierto'), null); await espera(1500);
  p = await panel(A.page);
  ver('…lee el libro de la nube: A1 borrada y Hoja2 que no está', /«Compartida» \(nube\)/.test(p.texto) && p.filas.includes('Hoja1!A1') && p.filas.includes('Hoja2') && /de la nube →/.test(p.texto), p);
  await A.page.evaluate(() => { cerrarPanel(); abrirCompararLibrosX12(); }); await espera(1500);
  p = await panel(A.page);
  ver('Nube: el panel lista «Mis libros (nube)» con Compartida', /Mis libros \(nube\)/i.test(p.texto) && p.libros.includes('☁️ Compartida'), p);
  await clicLibro(A.page, '^☁️ Compartida'); await espera(1500);
  ver('…y compara con él', (await panel(A.page)).filas.includes('Hoja1!A1'), null);
  await B.page.evaluate(() => abrirCompararLibrosX12()); await espera(1500);
  ver('Beto, con Compartida abierto, no se ve a sí mismo en la lista', !(await panel(B.page)).libros.includes('☁️ Compartida'), (await panel(B.page)).libros);
  const err = A.errores.concat(B.errores).filter(x => !/Failed to load resource/.test(x));
  ver('Sin errores en la página (nube)', err.length === 0, err);
  await b2.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

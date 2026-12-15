// Carpetas en la pantalla de inicio: mover libros (dispositivo y nube) a carpetas, filtrar por
// carpeta, cambiarle el nombre y quitarla.
//   node p35-carpetas.js        HTML=/ruta/app.html node p35-carpetas.js
const { chromium } = require('playwright');
const path = require('path');
const U = require('./util.js');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const espera = ms => new Promise(r => setTimeout(r, ms));
const listo = () => document.readyState === 'complete' && typeof crpPintar === 'function' && document.getElementById('cell_A1');
const opcion = (page, re) => page.evaluate(r => { const b = Array.from(document.querySelectorAll('.lbMenuOp')).find(x => new RegExp(r).test(x.textContent)); if (!b) return false; b.click(); return true; }, re);
const chips = page => page.evaluate(() => Array.from(document.querySelectorAll('#ehCarpetas .ehChip')).filter(x => !x.hasAttribute('data-carpeta-menu')).map(x => x.textContent.replace(/^📁\s*/, '') + (x.classList.contains('on') ? '*' : '')));
const chip = (page, nombre) => page.evaluate(n => { const b = Array.from(document.querySelectorAll('#ehCarpetas .ehChip')).find(x => x.textContent.replace(/^📁\s*/, '') === n); if (b) b.click(); return !!b; }, nombre);
const visibles = (page, sel) => page.evaluate(s => Array.from(document.querySelectorAll(s + ' .ehFila[data-nombre]')).filter(f => !f.classList.contains('ehOculta')).map(f => f.dataset.nombre).sort(), sel);
const menuDev = async (page, nombre) => { await page.evaluate(n => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === n); f.querySelector('[data-devmenu]').click(); }, nombre); await page.waitForTimeout(200); };
async function escribir(page, celda, texto) {
  await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); });
  await page.click('#cell_' + celda); await page.keyboard.type(texto); await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
}

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const ctx = await b.newContext({ viewport: { width: 420, height: 860 } });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(listo, null, { timeout: 60000 }); await page.waitForTimeout(900);
  await page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); window.__respuesta = null; window.preguntarPro = () => Promise.resolve(window.__respuesta); });
  await page.evaluate(async () => {
    const j = JSON.stringify(estadoActualComoObjeto());
    for (const n of ['IVA julio', 'IVA agosto', 'Planilla julio', 'Caja chica']) await lbGuardarDispositivoJson(lbNuevoId(), n, j, 1);
    ehAbrir();
  });
  await page.waitForTimeout(900);
  ver('Sin carpetas, el inicio no muestra la fila de carpetas', (await chips(page)).length === 0, await chips(page));
  // Carpeta nueva desde el ⋯
  await menuDev(page, 'IVA julio');
  ver('El ⋯ del libro tiene «📁 Mover a carpeta»', await opcion(page, 'Mover a carpeta'), null); await page.waitForTimeout(200);
  await page.evaluate(() => { window.__respuesta = 'Impuestos'; }); await opcion(page, 'Carpeta nueva'); await page.waitForTimeout(800);
  ver('Carpeta nueva «Impuestos»: aparece la fila «Todos · Impuestos»', JSON.stringify(await chips(page)) === '["Todos*","Impuestos"]', await chips(page));
  ver('…y el libro muestra su carpeta', await page.evaluate(() => /📁 Impuestos/.test(Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === 'IVA julio').textContent)), null);
  // Otro a la misma carpeta (ya sale en la lista)
  await menuDev(page, 'IVA agosto'); await opcion(page, 'Mover a carpeta'); await page.waitForTimeout(200);
  ver('Al mover otro, la carpeta ya está en la lista', await page.evaluate(() => Array.from(document.querySelectorAll('.lbMenuOp b')).map(x => x.textContent).includes('Impuestos')), null);
  await opcion(page, '^📁\\s*Impuestos'); await page.waitForTimeout(800);
  await menuDev(page, 'Planilla julio'); await opcion(page, 'Mover a carpeta'); await page.waitForTimeout(200);
  await page.evaluate(() => { window.__respuesta = 'Planillas'; }); await opcion(page, 'Carpeta nueva'); await page.waitForTimeout(800);
  ver('Las carpetas salen en orden: Impuestos, Planillas', JSON.stringify(await chips(page)) === '["Todos*","Impuestos","Planillas"]', await chips(page));
  // Filtrar
  await chip(page, 'Impuestos'); await page.waitForTimeout(300);
  ver('Tocar «Impuestos» deja solo sus libros', JSON.stringify(await visibles(page, '#ehDispositivo')) === '["IVA agosto","IVA julio"]', await visibles(page, '#ehDispositivo'));
  ver('…y se recuerda al volver al inicio', await page.evaluate(() => { ehRender(); return new Promise(r => setTimeout(() => r(Array.from(document.querySelectorAll('#ehDispositivo .ehFila[data-nombre]')).filter(f => !f.classList.contains('ehOculta')).length), 900)); }) === 2, null);
  // Con búsqueda a la vez
  await page.evaluate(() => { const i = document.getElementById('ehBuscar'); i.value = 'agosto'; i.dispatchEvent(new Event('input')); }); await page.waitForTimeout(200);
  ver('Carpeta y buscador juntos', JSON.stringify(await visibles(page, '#ehDispositivo')) === '["IVA agosto"]', await visibles(page, '#ehDispositivo'));
  await page.evaluate(() => { const i = document.getElementById('ehBuscar'); i.value = ''; i.dispatchEvent(new Event('input')); });
  // Guardar el libro no le quita la carpeta
  const idIva = await page.evaluate(() => lbListarDispositivo().then(l => l.find(x => x.nombre === 'IVA julio').id));
  await page.evaluate(id => { ehCerrar(); lbAbrirDispositivo(id, 'IVA julio'); }, idIva); await page.waitForTimeout(800);
  await escribir(page, 'A1', 'ventas'); await page.evaluate(() => lbGuardar()); await page.waitForTimeout(600);
  ver('Guardar el libro no le quita la carpeta', await page.evaluate(id => lbLeerInfo(id).then(i => i.carpeta), idIva) === 'Impuestos', null);
  // Respaldo
  ver('El respaldo lleva la carpeta', await page.evaluate(() => lbArmarRespaldo().then(r => r.libros.filter(l => l.info.carpeta === 'Impuestos').length)) === 2, null);
  // Cambiar nombre de la carpeta
  await page.evaluate(() => ehAbrir()); await page.waitForTimeout(900);
  await page.evaluate(() => document.querySelector('#ehCarpetas [data-carpeta-menu]').click()); await page.waitForTimeout(200);
  await page.evaluate(() => { window.__respuesta = 'Hacienda'; }); await opcion(page, 'Cambiar nombre de la carpeta'); await page.waitForTimeout(1000);
  ver('⋯ de la carpeta: Cambiar nombre pasa los libros a «Hacienda» y la deja elegida', JSON.stringify(await chips(page)) === '["Todos","Hacienda*","Planillas"]' && JSON.stringify(await visibles(page, '#ehDispositivo')) === '["IVA agosto","IVA julio"]', [await chips(page), await visibles(page, '#ehDispositivo')]);
  // Quitar la carpeta
  await page.evaluate(() => document.querySelector('#ehCarpetas [data-carpeta-menu]').click()); await page.waitForTimeout(200);
  await opcion(page, 'Quitar la carpeta'); await page.waitForTimeout(1000);
  ver('Quitar la carpeta deja los libros sin carpeta (no los borra)', JSON.stringify(await chips(page)) === '["Todos*","Planillas"]' && (await visibles(page, '#ehDispositivo')).length === 4, [await chips(page), await visibles(page, '#ehDispositivo')]);
  // Sin carpeta
  await menuDev(page, 'Planilla julio'); await opcion(page, 'Mover a carpeta'); await page.waitForTimeout(200);
  await opcion(page, 'Sin carpeta'); await page.waitForTimeout(800);
  ver('«Sin carpeta» saca al libro; sin carpetas ya no sale la fila', (await chips(page)).length === 0, await chips(page));
  // Inglés
  await menuDev(page, 'Caja chica'); await page.evaluate(() => { window.__respuesta = 'Caja'; }); await opcion(page, 'Mover a carpeta'); await page.waitForTimeout(200); await opcion(page, 'Carpeta nueva'); await page.waitForTimeout(800);
  await page.evaluate(() => { i18nAplicarIdioma('en'); ehRender(); }); await page.waitForTimeout(900);
  ver('En inglés: «All»', (await chips(page))[0].replace('*', '') === 'All', await chips(page));
  await page.evaluate(() => i18nAplicarIdioma('es'));
  ver('Sin errores en la página (dispositivo)', errores.length === 0, errores);
  await b.close();

  // ── Nube: la carpeta de un libro de la nube es de cada persona ──
  const { b: b2, A, B, id } = await U.preparar();
  await A.page.evaluate(() => { window.__respuesta = 'Clientes'; window.preguntarPro = () => Promise.resolve(window.__respuesta); ehAbrir(); }); await espera(1500);
  await A.page.evaluate(n => { const f = Array.from(document.querySelectorAll('#excelHomeBody .ehLista .ehFila')).find(x => x.dataset.nombre === n && x.querySelector('[data-nubemenu]')); f.querySelector('[data-nubemenu]').click(); }, 'Compartida'); await espera(200);
  await opcion(A.page, 'Mover a carpeta'); await espera(200); await opcion(A.page, 'Carpeta nueva'); await espera(1500);
  ver('Nube: el libro de la nube va a la carpeta «Clientes»', JSON.stringify(await chips(A.page)) === '["Todos*","Clientes"]', await chips(A.page));
  await chip(A.page, 'Clientes'); await espera(300);
  ver('…y el filtro lo muestra', (await A.page.evaluate(() => Array.from(document.querySelectorAll('#excelHomeBody .ehFila[data-nombre]')).filter(f => !f.classList.contains('ehOculta') && f.querySelector('[data-nubemenu]')).map(f => f.dataset.nombre))).includes('Compartida'), null);
  await B.page.evaluate(() => ehAbrir()); await espera(1500);
  ver('…y para Beto (con quien está compartido) no cambia nada', (await chips(B.page)).length === 0, await chips(B.page));
  const err = A.errores.concat(B.errores).filter(x => !/Failed to load resource/.test(x));
  ver('Sin errores en la página (nube)', err.length === 0, err);
  await b2.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

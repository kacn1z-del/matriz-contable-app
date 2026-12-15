// Mis plantillas: "Guardar como plantilla" y usarla desde Nuevo → Mis plantillas.
//   node p34-plantillas.js        HTML=/ruta/app.html node p34-plantillas.js
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const listo = () => document.readyState === 'complete' && typeof plGuardarComoPlantilla === 'function' && document.getElementById('cell_A1');
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(x => x.textContent === t); if (!b) return false; b.click(); return true; }, texto);
async function escribir(page, celda, texto) {
  await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); });
  await page.click('#cell_' + celda); await page.keyboard.type(texto); await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
}
const pestañas = page => page.evaluate(() => Array.from(document.querySelectorAll('#templateGalleryTabs .tgTab')).map(x => x.textContent));
const mias = page => page.evaluate(() => Array.from(document.querySelectorAll('#templateGalleryGrid .tgMia .tgLabel')).map(x => x.textContent.replace(/^📑\s*/, '')));
const dispositivo = page => page.evaluate(() => lbListarDispositivo().then(l => l.map(x => x.nombre)));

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
  await page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); window.__respuesta = null; window.preguntarPro = (t, d) => Promise.resolve(window.__respuesta === undefined ? d : window.__respuesta); window.__avisos = []; window.aviso = t => window.__avisos.push(t); });

  // Sin plantillas: la galería no muestra la pestaña
  await page.evaluate(() => document.getElementById('btnTemplateGallery').click()); await page.waitForTimeout(500);
  ver('Sin plantillas propias, Nuevo no muestra «Mis plantillas»', !(await pestañas(page)).includes('Mis plantillas'), await pestañas(page));
  await page.evaluate(() => tgCerrarGaleria());

  // Un libro con formato
  await escribir(page, 'A1', 'Factura'); await escribir(page, 'A2', 'Cliente'); await escribir(page, 'B3', '1500');
  await page.evaluate(() => { lbGuardar(); }); await page.waitForTimeout(250);
  await page.fill('#lbNombre', 'Factura julio'); await boton(page, 'Guardar'); await page.waitForTimeout(600);
  ver('El menú ⋯ tiene «📑 Guardar como plantilla»', await page.evaluate(() => /Guardar como plantilla/.test(document.getElementById('tbMasPanel').textContent)), null);
  await page.evaluate(() => { window.__respuesta = 'Factura mensual'; document.getElementById('btnGuardarPlantilla').click(); }); await page.waitForTimeout(700);
  ver('Guardar como plantilla avisa dónde quedó', await page.evaluate(() => /Factura mensual» quedó en Mis plantillas/.test(window.__avisos.join())), await page.evaluate(() => window.__avisos));
  ver('…y no aparece entre los libros del dispositivo', JSON.stringify(await dispositivo(page)) === '["Factura julio"]', await dispositivo(page));

  // Nuevo → Mis plantillas
  await page.evaluate(() => ehAbrir()); await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector('[data-accion="nuevo"]').click()); await page.waitForTimeout(1200);
  ver('Nuevo muestra la pestaña «Mis plantillas»', (await pestañas(page))[1] === 'Mis plantillas', await pestañas(page));
  ver('…y en «Todo» la plantilla sale primero, con su nombre', (await mias(page))[0] === 'Factura mensual', await mias(page));
  ver('…con una miniatura de su contenido', await page.evaluate(() => /Factura/.test(document.querySelector('.tgMia .tgPrev').textContent) && /1500/.test(document.querySelector('.tgMia .tgPrev').textContent)), null);
  await page.evaluate(() => Array.from(document.querySelectorAll('#templateGalleryTabs .tgTab')).find(x => x.textContent === 'Mis plantillas').click()); await page.waitForTimeout(300);
  ver('La pestaña «Mis plantillas» muestra solo las propias', await page.evaluate(() => document.querySelectorAll('#templateGalleryGrid [data-tipo]').length === 0 && document.querySelectorAll('#templateGalleryGrid [data-mia]').length === 1), null);
  await page.evaluate(() => document.querySelector('[data-mia]').click()); await page.waitForTimeout(1000);
  let e = await page.evaluate(() => ({ tipo: libroAbierto.tipo, nombre: libroAbierto.nombre, a1: sheetData.Hoja1.A1, b3: sheetData.Hoja1.B3, cambios: lbHayCambios(), galeria: document.getElementById('templateGalleryOverlay').classList.contains('show') }));
  ver('Usar la plantilla abre un libro nuevo «Factura mensual» con su contenido', e.tipo === 'nuevo' && e.nombre === 'Factura mensual' && e.a1 === 'Factura' && String(e.b3) === '1500' && !e.galeria, e);
  ver('…sin cambios todavía (cerrarlo sin tocarlo no pregunta)', e.cambios === false, e);
  await escribir(page, 'A2', 'Cliente: Ana');
  await page.evaluate(() => { lbGuardar(); }); await page.waitForTimeout(250);
  ver('Al guardarlo propone el nombre de la plantilla', await page.evaluate(() => document.getElementById('lbNombre').value) === 'Factura mensual', await page.evaluate(() => document.getElementById('lbNombre').value));
  await page.fill('#lbNombre', 'Factura agosto'); await boton(page, 'Guardar'); await page.waitForTimeout(600);
  ver('…y la plantilla no cambia', await page.evaluate(() => plListar().then(l => lbLeerDispositivo(l[0].id)).then(o => o.sheetData.Hoja1.A2)) === 'Cliente', null);

  // Con cambios sin guardar, usar una plantilla pregunta antes
  await escribir(page, 'C1', 'sin guardar');
  await page.evaluate(() => document.getElementById('btnTemplateGallery').click()); await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('[data-mia]').click()); await page.waitForTimeout(400);
  ver('Si el libro abierto tiene cambios, primero pregunta ¿Guardar los cambios?', await page.evaluate(() => /Guardar los cambios/.test(document.getElementById('mcrPanelTitulo').textContent)), null);
  await boton(page, 'Cancelar'); await page.waitForTimeout(300);
  ver('…y Cancelar deja el libro como estaba', await page.evaluate(() => libroAbierto.nombre === 'Factura agosto' && sheetData.Hoja1.C1 === 'sin guardar'), null);

  // Desde el ⋯ de un libro del dispositivo
  await page.evaluate(() => { lbGuardar(); }); await page.waitForTimeout(400);
  await page.evaluate(() => ehAbrir()); await page.waitForTimeout(800);
  await page.evaluate(() => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === 'Factura julio'); f.querySelector('[data-devmenu]').click(); }); await page.waitForTimeout(200);
  await page.evaluate(() => { window.__respuesta = 'Otra plantilla'; Array.from(document.querySelectorAll('.lbMenuOp')).find(x => /Guardar como plantilla/.test(x.textContent)).click(); }); await page.waitForTimeout(800);
  ver('El ⋯ de un libro del inicio también guarda como plantilla', JSON.stringify(await page.evaluate(() => plListar().then(l => l.map(x => x.nombre)))) === '["Factura mensual","Otra plantilla"]', await page.evaluate(() => plListar().then(l => l.map(x => x.nombre))));
  // El respaldo las lleva
  ver('El respaldo de libros lleva las plantillas', await page.evaluate(() => lbArmarRespaldo().then(r => r.libros.filter(l => l.info.plantilla).length)) === 2, null);
  // Borrar
  await page.evaluate(() => document.getElementById('btnTemplateGallery').click()); await page.waitForTimeout(800);
  await page.evaluate(() => { const it = Array.from(document.querySelectorAll('.tgMia')).find(x => /Otra plantilla/.test(x.textContent)); it.querySelector('[data-mia-borrar]').click(); }); await page.waitForTimeout(800);
  ver('✖ borra la plantilla', JSON.stringify(await mias(page)) === '["Factura mensual"]', await mias(page));
  // Buscar
  await page.evaluate(() => { const s = document.getElementById('templateGallerySearch'); s.value = 'mensual'; s.dispatchEvent(new Event('input')); }); await page.waitForTimeout(300);
  ver('Buscar en Nuevo también encuentra las propias', JSON.stringify(await mias(page)) === '["Factura mensual"]', await mias(page));
  await page.evaluate(() => tgCerrarGaleria());
  // Inglés
  await page.evaluate(() => { i18nAplicarIdioma('en'); document.getElementById('templateGallerySearch').value = ''; document.getElementById('btnTemplateGallery').click(); }); await page.waitForTimeout(800);
  ver('En inglés: «My templates» y «Save as template»', (await pestañas(page)).includes('My templates') && await page.evaluate(() => /Save as template/.test(document.getElementById('btnGuardarPlantilla').textContent)), await pestañas(page));
  await page.evaluate(() => { tgCerrarGaleria(); i18nAplicarIdioma('es'); });
  ver('Sin errores en la página', errores.length === 0, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

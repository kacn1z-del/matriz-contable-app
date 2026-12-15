// Papelera: los libros borrados (del dispositivo y de la nube) quedan 30 días con Restaurar,
// después se borran para siempre. En la nube deja de verse para quienes lo tienen compartido.
//   node p31-papelera.js        HTML=/ruta/app.html node p31-papelera.js
const { chromium } = require('playwright');
const path = require('path');
const U = require('./util.js');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const espera = ms => new Promise(r => setTimeout(r, ms));
const listo = () => document.readyState === 'complete' && typeof papeleraAbrir === 'function' && document.getElementById('cell_A1');
const panel = page => page.evaluate(() => ({
  titulo: document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent : '',
  filas: Array.from(document.querySelectorAll('.papFila')).map(f => f.textContent),
  botones: Array.from(document.querySelectorAll('#mcrPanelFoot button')).map(x => x.textContent)
}));
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(x => x.textContent === t); if (!b) return false; b.click(); return true; }, texto);
const opcion = (page, re) => page.evaluate(r => { const b = Array.from(document.querySelectorAll('.lbMenuOp')).find(x => new RegExp(r).test(x.textContent)); if (!b) return false; b.click(); return true; }, re);
const enFila = (page, nombre, sel) => page.evaluate(([n, s]) => { const f = Array.from(document.querySelectorAll('.papFila')).find(x => x.querySelector('b').textContent === n); if (!f) return false; f.querySelector(s).click(); return true; }, [nombre, sel]);
const libros = page => page.evaluate(() => lbListarDispositivo().then(l => l.map(x => x.nombre).sort()));
const filaPapelera = page => page.evaluate(() => { const b = document.querySelector('#ehPapelera [data-papelera]'); return b ? b.textContent : ''; });
async function escribir(page, celda, texto) {
  await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); });
  await page.click('#cell_' + celda); await page.keyboard.type(texto); await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
}
async function guardarComo(page, nombre) {
  await page.evaluate(() => { lbGuardar(); }); await page.waitForTimeout(250);
  await page.fill('#lbNombre', nombre); await boton(page, 'Guardar'); await page.waitForTimeout(600);
}
const menuDe = async (page, nombre) => {
  await page.evaluate(n => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === n); f.querySelector('[data-devmenu]').click(); }, nombre);
  await page.waitForTimeout(200);
};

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
  await page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); });

  // ── Dispositivo ──
  await escribir(page, 'A1', 'caja'); await guardarComo(page, 'Caja');
  await page.evaluate(() => guardarVersionLocal('v-caja', true));
  await page.evaluate(() => document.getElementById('btnPantallaInicio').click()); await page.waitForTimeout(600);
  await escribir(page, 'A1', 'bancos'); await guardarComo(page, 'Bancos');
  await page.evaluate(() => ehAbrir()); await page.waitForTimeout(800);
  ver('Sin nada en la papelera, el inicio no la muestra', await filaPapelera(page) === '', await filaPapelera(page));
  await menuDe(page, 'Caja'); await opcion(page, 'Mover a la papelera'); await page.waitForTimeout(700);
  ver('🗑 Mover a la papelera quita «Caja» de la lista', JSON.stringify(await libros(page)) === '["Bancos"]', await libros(page));
  ver('…el inicio muestra «Papelera · 1 libro»', /Papelera · 1 libro/.test(await filaPapelera(page)), await filaPapelera(page));
  ver('…el respaldo no lo lleva', await page.evaluate(() => lbArmarRespaldo().then(r => r.libros.map(l => l.info.nombre).join())) === 'Bancos', null);
  // Mover el libro abierto: se cierra como libro nuevo sin perder lo que hay en la hoja
  await menuDe(page, 'Bancos'); await opcion(page, 'Mover a la papelera'); await page.waitForTimeout(700);
  ver('Mover el libro abierto lo deja como libro sin guardar', await page.evaluate(() => libroAbierto.tipo) === 'nuevo', await page.evaluate(() => libroAbierto));
  await page.evaluate(() => document.querySelector('#ehPapelera [data-papelera]').click()); await page.waitForTimeout(600);
  let p = await panel(page);
  ver('La papelera lista los 2, con «Dispositivo» y «quedan 30 días»', /Papelera/.test(p.titulo) && p.filas.length === 2 && p.filas.every(f => /Dispositivo/.test(f) && /quedan 30 días/.test(f)), p);
  ver('…con Vaciar papelera', p.botones.includes('🗑 Vaciar papelera'), p.botones);
  await enFila(page, 'Caja', '[data-pap-restaurar]'); await page.waitForTimeout(900);
  ver('↩️ Restaurar devuelve «Caja» a la lista', JSON.stringify(await libros(page)) === '["Caja"]', await libros(page));
  ver('…con sus versiones', await page.evaluate(() => vdbTx('readonly', st => st.getAll()).then(l => l.some(v => v.nota === 'v-caja'))), null);
  p = await panel(page);
  ver('…y la papelera queda abierta con el otro', p.filas.length === 1 && /Bancos/.test(p.filas[0]), p);
  await enFila(page, 'Bancos', '[data-pap-borrar]'); await page.waitForTimeout(900);
  ver('✖ Borrar para siempre lo saca de la papelera', (await panel(page)).filas.length === 0 && await page.evaluate(() => /La papelera está vacía/.test(document.getElementById('mcrPanelBody').textContent)), await panel(page));
  ver('…y de la base del dispositivo', await page.evaluate(() => lbLeerTodo().then(t => t.info.length)) === 1, null);
  await page.evaluate(() => cerrarPanel());
  // Vencidos: más de 30 días se borran solos, con sus versiones
  const idCaja = await page.evaluate(() => lbListarDispositivo().then(l => l[0].id));
  await page.evaluate(id => lbCambiarInfo(id, { papelera: Date.now() - 31 * 86400000 }), idCaja);
  await page.evaluate(() => ehAbrir()); await page.waitForTimeout(1200);
  ver('Pasados 30 días se borra para siempre solo', await page.evaluate(() => lbLeerTodo().then(t => t.info.length)) === 0 && await filaPapelera(page) === '', null);
  ver('…con sus versiones', await page.evaluate(() => vdbTx('readonly', st => st.getAll()).then(l => !l.some(v => v.nota === 'v-caja'))), null);
  // Vaciar papelera
  await escribir(page, 'A1', 'x'); await guardarComo(page, 'Uno');
  await page.evaluate(() => document.getElementById('btnPantallaInicio').click()); await page.waitForTimeout(600);
  await escribir(page, 'A1', 'y'); await guardarComo(page, 'Dos');
  await page.evaluate(() => lbListarDispositivo().then(l => Promise.all(l.map(x => lbCambiarInfo(x.id, { papelera: Date.now() })))));
  await page.evaluate(() => papeleraAbrir()); await page.waitForTimeout(600);
  await boton(page, '🗑 Vaciar papelera'); await page.waitForTimeout(1200);
  ver('🗑 Vaciar papelera borra todo', await page.evaluate(() => lbLeerTodo().then(t => t.info.length)) === 0, null);
  // Inglés
  await page.evaluate(() => { i18nAplicarIdioma('en'); papeleraAbrir(); }); await page.waitForTimeout(600);
  p = await panel(page);
  ver('En inglés: «Recycle bin» y «The recycle bin is empty.»', /Recycle bin/.test(p.titulo) && await page.evaluate(() => /The recycle bin is empty/.test(document.getElementById('mcrPanelBody').textContent)), p);
  await page.evaluate(() => { cerrarPanel(); i18nAplicarIdioma('es'); });
  ver('Sin errores en la página (dispositivo)', errores.length === 0, errores);
  await b.close();

  // ── Nube (simulador): Ana es la dueña de «Compartida», Beto la tiene abierta ──
  const { b: b2, A, B, server, id } = await U.preparar();
  await A.page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); });
  await U.escribir(A, 'D4', 'listo'); await espera(1500);
  await A.page.evaluate(() => ehAbrir()); await espera(1500);
  await A.page.evaluate(n => { const f = Array.from(document.querySelectorAll('#excelHomeBody .ehLista .ehFila')).find(x => x.dataset.nombre === n && x.querySelector('[data-nubemenu]')); f.querySelector('[data-nubemenu]').click(); }, 'Compartida');
  await espera(200);
  await opcion(A.page, 'Mover a la papelera'); await espera(2000);
  ver('Nube: Mover a la papelera marca el libro (no lo borra) y lo cierra', server['matrices/' + id] && server['matrices/' + id].enPapelera > 0 && await A.page.evaluate(() => libroAbierto.tipo) === 'ninguno', { doc: !!server['matrices/' + id] });
  ver('…las hojas siguen en la nube', U.nube(server, id, 'Hoja1', 'D4') === 'listo', U.nube(server, id, 'Hoja1', 'D4'));
  ver('…ya no sale en la lista de Ana', await A.page.evaluate(() => !Array.from(document.querySelectorAll('#excelHomeBody .ehFila')).some(x => x.dataset.nombre === 'Compartida')), null);
  ver('…y sale en su papelera', /Papelera · 1 libro/.test(await filaPapelera(A.page)), await filaPapelera(A.page));
  ver('Nube: a Beto se le cierra y se le avisa', await B.page.evaluate(() => libroAbierto.tipo !== 'nube' && currentMatrizId === null), await B.page.evaluate(() => ({ t: libroAbierto.tipo, id: currentMatrizId })));
  await B.page.evaluate(() => ehAbrir()); await espera(1500);
  ver('…y ya no lo ve en su lista', await B.page.evaluate(() => !Array.from(document.querySelectorAll('#excelHomeBody .ehFila')).some(x => x.dataset.nombre === 'Compartida')), null);
  ver('…ni en su papelera (solo la ve quien lo creó)', await filaPapelera(B.page) === '', await filaPapelera(B.page));
  // Restaurar
  await A.page.evaluate(() => papeleraAbrir()); await espera(600);
  const pa = await panel(A.page);
  ver('Nube: en la papelera sale con «Nube»', pa.filas.length === 1 && /Compartida/.test(pa.filas[0]) && /Nube/.test(pa.filas[0]), pa);
  await enFila(A.page, 'Compartida', '[data-pap-restaurar]'); await espera(1500);
  ver('Nube: ↩️ Restaurar lo devuelve a la lista', !server['matrices/' + id].enPapelera && await A.page.evaluate(() => Array.from(document.querySelectorAll('#excelHomeBody .ehFila')).some(x => x.dataset.nombre === 'Compartida')), null);
  await A.page.evaluate(() => cerrarPanel());
  await A.page.evaluate(id => abrirMatrizDirecto(id, 'Compartida'), id); await espera(1500);
  ver('…y se abre con su contenido', await A.page.evaluate(() => sheetData.Hoja1.D4) === 'listo', null);
  // Vencido: se borra para siempre solo
  await A.page.evaluate(id => { lbDejarEnBlanco(); return firestoreDB.collection('matrices').doc(id).update({ enPapelera: Date.now() - 31 * 86400000 }); }, id); await espera(800);
  await A.page.evaluate(() => { lbDejarEnBlanco(); ehAbrir(); }); await espera(2500);
  ver('Nube: pasados 30 días se borra para siempre solo', !server['matrices/' + id], Object.keys(server).filter(k => k.includes(id)).slice(0, 5));
  const err = A.errores.concat(B.errores).filter(x => !/Failed to load resource/.test(x));
  ver('Sin errores en la página (nube)', err.length === 0, err);
  await b2.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

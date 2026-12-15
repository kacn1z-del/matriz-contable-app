// Libros: cambiar nombre, duplicar, pasar a la nube, copia en el teléfono, autoguardado,
// compartir como Excel, buscar y ordenar en el inicio, y versiones por libro.
//   node p29-libros-mejoras.js        HTML=/ruta/app.html node p29-libros-mejoras.js
const { chromium } = require('playwright');
const path = require('path');
const U = require('./util.js');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const fs = require('fs');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const espera = ms => new Promise(r => setTimeout(r, ms));
const listo = () => document.readyState === 'complete' && typeof lbCerrar === 'function' && document.getElementById('cell_A1');

async function abrirApp(b) {
  const ctx = await b.newContext({ viewport: { width: 420, height: 860 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  // La librería de Excel sale de node_modules (sin depender de la red); lo demás de internet, no
  await page.route(/^https?:/, r => /xlsx(-js-style)?[@\/].*\.js/.test(r.request().url())
    ? r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }) : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(listo, null, { timeout: 60000 });
  await page.waitForTimeout(900);
  return { ctx, page, errores };
}
const estado = page => page.evaluate(() => ({
  tipo: libroAbierto.tipo, id: libroAbierto.id, nombre: libroAbierto.nombre, auto: !!libroAbierto.auto, titulo: document.getElementById('tbLibro').textContent,
  a1: (sheetData.Hoja1 || {}).A1 || '',
  panel: document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent : '',
  botones: Array.from(document.querySelectorAll('#mcrPanelFoot button')).map(x => x.textContent),
  inicio: document.getElementById('excelHomeOverlay').classList.contains('show'),
  estado: document.getElementById('saveStatus').textContent
}));
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(x => x.textContent === t); if (!b) return false; b.click(); return true; }, texto);
const opcion = (page, re) => page.evaluate(r => { const b = Array.from(document.querySelectorAll('.lbMenuOp')).find(x => new RegExp(r).test(x.textContent)); if (!b) return false; b.click(); return true; }, re);
const opciones = page => page.evaluate(() => Array.from(document.querySelectorAll('.lbMenuOp b')).map(x => x.textContent));
async function escribir(page, celda, texto) {
  await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); });
  await page.click('#cell_' + celda); await page.keyboard.type(texto); await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
}
const casa = page => page.evaluate(() => document.getElementById('btnPantallaInicio').click());
const dispositivo = page => page.evaluate(() => lbListarDispositivo().then(l => l.map(x => x.nombre)));
const infoDe = (page, nombre) => page.evaluate(n => lbListarDispositivo().then(l => l.find(x => x.nombre === n) || null), nombre);
// Filas visibles de la lista del dispositivo en el inicio, en orden
const filasDispositivo = page => page.evaluate(() => Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).filter(f => !f.classList.contains('ehOculta')).map(f => f.dataset.nombre));
const menuDe = async (page, nombre) => {
  await page.evaluate(n => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === n); f.querySelector('[data-devmenu]').click(); }, nombre);
  await page.waitForTimeout(200);
};
async function guardarComoDispositivo(page, nombre) {
  await page.evaluate(() => { lbGuardar(); }); await page.waitForTimeout(250);
  await page.fill('#lbNombre', nombre); await boton(page, 'Guardar'); await page.waitForTimeout(600);
}
const versiones = page => page.evaluate(() => vdbListar().then(l => l.map(v => v.nota)));

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  let { ctx, page, errores } = await abrirApp(b);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('kcn_onboarding_visto', '1'); indexedDB.deleteDatabase('mcr_libros'); indexedDB.deleteDatabase('kcn_versiones'); });
  await page.reload(); await page.waitForFunction(listo, null, { timeout: 60000 }); await page.waitForTimeout(900);
  await page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); window.__respuesta = null; window.preguntarPro = () => Promise.resolve(window.__respuesta); });

  // ── Versiones: un libro nuevo tiene su propio historial y se lo lleva al guardarlo ──
  await escribir(page, 'A1', 'caja');
  let e = await estado(page);
  ver('Un libro nuevo tiene su propia llave de versiones', e.tipo === 'nuevo' && await page.evaluate(() => /^nuevo_/.test(claveLibroVersiones())), e);
  await page.evaluate(() => guardarVersionLocal('v-nuevo', true));
  await guardarComoDispositivo(page, 'Caja');
  e = await estado(page);
  ver('Al guardarlo, su historial pasa al libro guardado', e.tipo === 'dispositivo' && JSON.stringify(await versiones(page)) === '["v-nuevo"]', await versiones(page));
  await page.evaluate(() => guardarVersionLocal('v-caja', true));
  await casa(page); await page.waitForTimeout(400);
  await escribir(page, 'A1', 'bancos');
  await guardarComoDispositivo(page, 'Bancos');
  ver('Otro libro del dispositivo arranca sin versiones (antes todos compartían una)', (await versiones(page)).length === 0, await versiones(page));
  await page.evaluate(() => guardarVersionLocal('v-bancos', true));
  await casa(page); await page.waitForTimeout(400);
  await page.evaluate(() => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === 'Caja'); f.querySelector('[data-dev]').click(); }); await page.waitForTimeout(700);
  ver('Al volver a «Caja» se ven solo sus versiones', JSON.stringify((await versiones(page)).sort()) === '["v-caja","v-nuevo"]', await versiones(page));
  ver('Con la hoja en blanco no se guardan versiones automáticas', await page.evaluate(() => { lbDejarEnBlanco(); return claveLibroVersiones(); }) === 'ninguno', null);
  await page.evaluate(() => ehAbrir()); await page.waitForTimeout(400);

  // ── Menú ⋯ de un libro del dispositivo ──
  await menuDe(page, 'Caja');
  const ops = await opciones(page);
  ver('⋯ ofrece abrir, cambiar nombre, duplicar, pasar a la nube, compartir, versiones y mover a la papelera',
    ['Abrir', 'Cambiar nombre', 'Duplicar', 'Pasar a la nube', 'Compartir como Excel', 'Versiones anteriores', 'Mover a la papelera'].every(t => ops.includes(t)), ops);
  await page.evaluate(() => { window.__respuesta = 'Caja chica'; });
  await opcion(page, 'Cambiar nombre'); await page.waitForTimeout(500);
  ver('✏️ Cambiar nombre: la lista muestra el nombre nuevo', (await dispositivo(page)).includes('Caja chica') && !(await dispositivo(page)).includes('Caja') && (await filasDispositivo(page)).includes('Caja chica'), await dispositivo(page));
  await page.evaluate(() => { window.__respuesta = '   '; });
  await menuDe(page, 'Caja chica'); await opcion(page, 'Cambiar nombre'); await page.waitForTimeout(300);
  ver('…un nombre vacío no se acepta', (await dispositivo(page)).includes('Caja chica'), await dispositivo(page));
  await menuDe(page, 'Caja chica'); await opcion(page, 'Duplicar'); await page.waitForTimeout(600);
  ver('📄 Duplicar crea «Caja chica (copia)»', (await dispositivo(page)).includes('Caja chica (copia)'), await dispositivo(page));
  await page.evaluate(() => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === 'Caja chica (copia)'); f.querySelector('[data-dev]').click(); }); await page.waitForTimeout(700);
  e = await estado(page);
  ver('…la copia abre con el mismo contenido y su nombre', e.tipo === 'dispositivo' && e.titulo === 'Caja chica (copia)' && e.a1 === 'caja', e);
  ver('…y sin las versiones del original', (await versiones(page)).length === 0, await versiones(page));
  // Cambiar el nombre del libro abierto cambia el título
  await page.evaluate(() => ehAbrir()); await page.waitForTimeout(400);
  await page.evaluate(() => { window.__respuesta = 'Caja copia'; });
  await menuDe(page, 'Caja chica (copia)'); await opcion(page, 'Cambiar nombre'); await page.waitForTimeout(500);
  e = await estado(page);
  ver('Cambiar el nombre del libro abierto cambia el título', e.nombre === 'Caja copia' && e.titulo === 'Caja copia', e);

  // ── Buscar y ordenar ──
  await page.evaluate(() => ehRender()); await page.waitForTimeout(400);
  let filas = await filasDispositivo(page);
  ver('El inicio tiene buscador y orden', await page.evaluate(() => !!document.getElementById('ehBuscar') && !!document.getElementById('ehOrden')), null);
  ver('Por defecto, los más recientes primero', filas[0] === 'Caja copia', filas);
  await page.selectOption('#ehOrden', 'nombre'); await page.waitForTimeout(200);
  filas = await filasDispositivo(page);
  ver('Ordenar por nombre (A-Z)', JSON.stringify(filas) === JSON.stringify(['Bancos', 'Caja chica', 'Caja copia']), filas);
  await page.evaluate(() => ehRender()); await page.waitForTimeout(400);
  ver('…el orden se recuerda', JSON.stringify(await filasDispositivo(page)) === JSON.stringify(['Bancos', 'Caja chica', 'Caja copia']), await filasDispositivo(page));
  await page.fill('#ehBuscar', 'CAJA'); await page.waitForTimeout(200);
  ver('Buscar «CAJA» deja solo los que se llaman así (sin importar mayúsculas)', JSON.stringify(await filasDispositivo(page)) === JSON.stringify(['Caja chica', 'Caja copia']), await filasDispositivo(page));
  await page.evaluate(() => { window.__respuesta = 'Días de pago'; });
  await menuDe(page, 'Bancos'); await opcion(page, 'Cambiar nombre'); await page.waitForTimeout(500);
  await page.fill('#ehBuscar', 'dias'); await page.waitForTimeout(200);
  ver('…también sin tildes («dias» encuentra «Días de pago»)', JSON.stringify(await filasDispositivo(page)) === JSON.stringify(['Días de pago']), await filasDispositivo(page));
  ver('…y el cuadro de búsqueda no pierde lo escrito al refrescar la lista', await page.inputValue('#ehBuscar') === 'dias', null);
  await page.fill('#ehBuscar', 'zzz'); await page.waitForTimeout(200);
  ver('Sin coincidencias, lo dice', await page.evaluate(() => /Ningún libro coincide/.test(document.getElementById('ehDispositivo').textContent)), null);
  await page.fill('#ehBuscar', ''); await page.selectOption('#ehOrden', 'fecha'); await page.waitForTimeout(200);

  // ── Autoguardado ──
  await page.evaluate(() => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === 'Caja chica'); f.querySelector('[data-dev]').click(); }); await page.waitForTimeout(700);
  ver('El menú ⋯ tiene «🔄 Autoguardado: No» y «📤 Compartir como Excel»', await page.evaluate(() => { document.getElementById('tbMas').click(); return document.getElementById('btnAutoguardado').textContent === '🔄 Autoguardado: No' && !!document.getElementById('btnCompartirExcel'); }), null);
  await page.evaluate(() => document.getElementById('btnAutoguardado').click()); await page.waitForTimeout(300);
  e = await estado(page);
  ver('Activar el autoguardado', e.auto && await page.evaluate(() => document.getElementById('btnAutoguardado').textContent) === '🔄 Autoguardado: Sí', e);
  await escribir(page, 'B2', '777');
  ver('…recién escrito todavía no se guardó', await page.evaluate(() => lbHayCambios()), null);
  await page.waitForTimeout(3300);
  e = await estado(page);
  ver('…a los pocos segundos se guarda solo', await page.evaluate(() => !lbHayCambios()) && /automáticamente/.test(e.estado), e);
  await escribir(page, 'B3', '888');
  await casa(page); await page.waitForTimeout(700);
  e = await estado(page);
  ver('…al cerrar no pregunta: guarda y cierra', !e.panel && e.tipo === 'ninguno' && e.inicio, e);
  ver('…la lista lo marca con 🔄', await page.evaluate(() => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === 'Caja chica'); return /🔄/.test(f.textContent); }), null);
  await page.evaluate(() => { const f = Array.from(document.querySelectorAll('#ehDispositivo .ehFila')).find(x => x.dataset.nombre === 'Caja chica'); f.querySelector('[data-dev]').click(); }); await page.waitForTimeout(700);
  e = await estado(page);
  ver('…al volver a abrirlo tiene todo y el autoguardado sigue activo', e.auto && await page.evaluate(() => sheetData.Hoja1.B2 + '|' + sheetData.Hoja1.B3) === '777|888', e);
  await page.evaluate(() => document.getElementById('btnAutoguardado').click()); await page.waitForTimeout(300);
  await escribir(page, 'B4', '999'); await page.waitForTimeout(3000);
  ver('Desactivado, ya no se guarda solo', await page.evaluate(() => lbHayCambios()) && !(await estado(page)).auto, null);
  await casa(page); await page.waitForTimeout(300);
  e = await estado(page);
  ver('…y al cerrar vuelve a preguntar', /Guardar los cambios/.test(e.panel), e);
  await boton(page, 'No guardar'); await page.waitForTimeout(400);
  ver('…(la ficha del libro recuerda que está desactivado)', (await infoDe(page, 'Caja chica')).auto === false, await infoDe(page, 'Caja chica'));
  // En un libro nuevo, activar el autoguardado pide guardarlo primero
  await escribir(page, 'A1', 'nuevo con auto');
  await page.evaluate(() => document.getElementById('btnAutoguardado').click()); await page.waitForTimeout(300);
  e = await estado(page);
  ver('En un libro nuevo, el autoguardado pide «Guardar como» primero', /Guardar como/.test(e.panel), e);
  await page.fill('#lbNombre', 'Con auto'); await boton(page, 'Guardar'); await page.waitForTimeout(700);
  e = await estado(page);
  ver('…y después queda guardándose solo', e.tipo === 'dispositivo' && e.nombre === 'Con auto' && e.auto && (await infoDe(page, 'Con auto')).auto === true, e);
  // Al cambiar de app (teléfono) se guarda de una vez
  await escribir(page, 'C9', 'al salir');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  ver('Con autoguardado, al pasar a otra app se guarda enseguida', await page.evaluate(() => !lbHayCambios()), null);
  await page.evaluate(() => { delete document.visibilityState; });

  // ── Compartir como Excel ──
  await page.evaluate(() => {
    window.__compartido = null;
    navigator.canShare = d => !!(d && d.files && d.files.length);
    navigator.share = d => { const f = d.files[0]; window.__compartido = f.name + '|' + f.type + '|' + (f.size > 1000); return Promise.resolve(); };
  });
  await page.evaluate(() => document.getElementById('btnCompartirExcel').click());
  await page.waitForFunction(() => /archivo de Matriz Contable está listo/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 }).catch(() => {});
  e = await estado(page);
  ver('📤 Compartir como Excel arma el archivo y ofrece Compartir o Descargar', /archivo de Matriz Contable está listo/.test(e.panel) && e.botones.includes('📤 Compartir') && e.botones.includes('⬇ Descargar'), e);
  ver('…el archivo se llama como el libro', await page.evaluate(() => /Con auto\.xlsx/.test(document.getElementById('mcrPanelBody').textContent)), null);
  await boton(page, '📤 Compartir'); await page.waitForTimeout(300);
  const comp = await page.evaluate(() => window.__compartido);
  ver('…Compartir manda el .xlsx al menú del teléfono (WhatsApp, correo…)', comp === 'Con auto.xlsx|application/vnd.openxmlformats-officedocument.spreadsheetml.sheet|true', comp);
  // Sin poder compartir archivos: se descarga
  await page.evaluate(() => { navigator.canShare = () => false; });
  await page.evaluate(() => document.getElementById('btnCompartirExcel').click());
  await page.waitForFunction(() => /archivo de Matriz Contable está listo/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 }).catch(() => {});
  e = await estado(page);
  ver('Si el navegador no deja compartir archivos, ofrece descargarlo y lo explica', !e.botones.includes('📤 Compartir') && e.botones.includes('⬇ Descargar') && await page.evaluate(() => /no deja compartir/.test(document.getElementById('mcrPanelBody').textContent)), e);
  const [descarga] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), boton(page, '⬇ Descargar')]);
  ver('…Descargar baja «Con auto.xlsx»', descarga && descarga.suggestedFilename() === 'Con auto.xlsx', descarga && descarga.suggestedFilename());
  const [descarga2] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), page.evaluate(() => document.getElementById('btnExcelExport').click())]);
  ver('Exportar a Excel normal también usa el nombre del libro (y no abre el panel de compartir)', descarga2 && descarga2.suggestedFilename() === 'Con auto.xlsx' && !(await estado(page)).panel, descarga2 && descarga2.suggestedFilename());
  // Desde el ⋯ de la lista: abre el libro y lo comparte
  await page.evaluate(() => { navigator.canShare = d => !!(d && d.files); });
  await casa(page); await page.waitForTimeout(500);
  await menuDe(page, 'Días de pago'); await opcion(page, 'Compartir como Excel');
  await page.waitForFunction(() => /archivo de Matriz Contable está listo/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 }).catch(() => {});
  e = await estado(page);
  ver('⋯ › Compartir abre el libro y lo ofrece como «Días de pago.xlsx»', e.nombre === 'Días de pago' && await page.evaluate(() => /Días de pago\.xlsx/.test(document.getElementById('mcrPanelBody').textContent)), e);
  await boton(page, 'Cerrar');
  // ⋯ › Versiones anteriores
  await casa(page); await page.waitForTimeout(500);
  await menuDe(page, 'Caja chica'); await opcion(page, 'Versiones anteriores'); await page.waitForTimeout(900);
  e = await estado(page);
  ver('⋯ › Versiones abre el libro y su historial', e.nombre === 'Caja chica' && /Historial de versiones/.test(e.panel) && await page.evaluate(() => /v-caja/.test(document.getElementById('mcrPanelBody').textContent)), e);
  await boton(page, 'Cerrar');
  // Mover un libro a la papelera
  await casa(page); await page.waitForTimeout(500);
  await menuDe(page, 'Caja chica'); await opcion(page, 'Mover a la papelera'); await page.waitForTimeout(600);
  const quedan = await page.evaluate(() => vdbTx('readonly', st => st.getAll()).then(l => l.map(v => v.nota)));
  ver('🗑 Mover a la papelera lo quita de la lista y conserva sus versiones (para restaurarlo)', !(await dispositivo(page)).includes('Caja chica') && quedan.includes('v-caja') && quedan.includes('v-bancos'), quedan);
  ver('Pasar a la nube sin sesión pide iniciarla', await page.evaluate(() => { let dijo = ''; const a = window.aviso; window.aviso = t => { dijo = t; }; lbPasarANube({ id: 'x', nombre: 'x' }); window.aviso = a; return /iniciá sesión/i.test(dijo); }), null);
  // En inglés
  await page.evaluate(() => { i18nAplicarIdioma('en'); ehAbrir(); });
  await page.waitForTimeout(900);
  const ingles = await page.evaluate(() => ({ titulo: document.getElementById('excelHomeBody').textContent, ph: document.getElementById('ehBuscar').getAttribute('placeholder'), auto: document.getElementById('btnAutoguardado').textContent }));
  ver('En inglés: «On this device», «Search workbooks» y «AutoSave»', /On this device/.test(ingles.titulo) && /Search workbooks/.test(ingles.ph) && /AutoSave: (On|Off)/.test(ingles.auto), ingles);
  await page.evaluate(() => { i18nAplicarIdioma('es'); });
  ver('Sin errores en la página (dispositivo)', errores.length === 0, errores);
  await ctx.close();
  await b.close();

  // ── Nube (simulador) ──
  const { b: b2, A, B, server, id } = await U.preparar();
  await A.page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); window.__respuesta = null; window.preguntarPro = () => Promise.resolve(window.__respuesta); });
  await U.escribir(A, 'D4', 'listo'); await espera(1500);
  await A.page.evaluate(() => ehAbrir()); await espera(1500);
  const filaNube = (page, nombre) => page.evaluate(n => { const f = Array.from(document.querySelectorAll('#excelHomeBody .ehLista .ehFila')).find(x => x.dataset.nombre === n && x.querySelector('[data-nubemenu]')); if (!f) return false; f.querySelector('[data-nubemenu]').click(); return true; }, nombre);
  ver('Nube: cada libro de la nube tiene su ⋯', await filaNube(A.page, 'Compartida'), null);
  await espera(200);
  const opsN = await opciones(A.page);
  ver('Nube: ⋯ ofrece cambiar nombre, copia en el dispositivo, compartir como Excel y con personas, y mover a la papelera',
    ['Seguir trabajando', 'Cambiar nombre', 'Guardar copia en este dispositivo', 'Compartir como Excel', 'Compartir con personas', 'Mover a la papelera'].every(t => opsN.includes(t)), opsN);
  await A.page.evaluate(() => { window.__respuesta = 'Planilla 2026'; });
  await opcion(A.page, 'Cambiar nombre'); await espera(1200);
  let ea = await estado(A.page);
  ver('Nube: ✏️ cambia el nombre en la nube y en el título', server['matrices/' + id].name === 'Planilla 2026' && ea.titulo === 'Planilla 2026', { nube: server['matrices/' + id].name, ea });
  await filaNube(A.page, 'Planilla 2026'); await espera(200);
  await opcion(A.page, 'Guardar copia en este dispositivo'); await espera(1500);
  ver('Nube: 📱 guarda una copia en el dispositivo', (await dispositivo(A.page)).includes('Planilla 2026 (en el teléfono)'), await dispositivo(A.page));
  const copia = await A.page.evaluate(() => lbListarDispositivo().then(l => l.find(x => /en el teléfono/.test(x.nombre))).then(it => lbLeerDispositivo(it.id)).then(o => ({ d4: o.sheetData.Hoja1.D4, hojas: o.sheets, dueño: 'ownerId' in o || 'sharedWith' in o })));
  const hojasNube = server['matrices/' + id].sheets;
  ver('…con todo el contenido y sin los datos de la nube (dueño, compartido)', copia.d4 === 'listo' && copia.hojas.join() === hojasNube.join() && copia.hojas.includes('Hoja2') && !copia.dueño, { copia, hojasNube });
  ver('Nube: el libro compartido conmigo no deja cambiar nombre ni borrar', await B.page.evaluate(() => {
    ehAbrir(); return new Promise(r => setTimeout(() => {
      const f = Array.from(document.querySelectorAll('#excelHomeBody .ehLista .ehFila')).find(x => x.querySelector('[data-nubemenu]'));
      if (!f) return r(false); f.querySelector('[data-nubemenu]').click();
      setTimeout(() => { const t = Array.from(document.querySelectorAll('.lbMenuOp b')).map(x => x.textContent); cerrarPanel(); r(!t.includes('Cambiar nombre') && !t.includes('Mover a la papelera') && t.includes('Guardar copia en este dispositivo')); }, 200);
    }, 1500));
  }), null);
  // Guardar como → dispositivo desde un libro de la nube: deja de estar conectado
  await A.page.evaluate(() => ehCerrar());
  await A.page.evaluate(() => { lbGuardarComo('Planilla local', true); }); await espera(300);
  await boton(A.page, 'Guardar'); await espera(1500);
  ea = await estado(A.page);
  ver('Nube: «Guardar como» en el dispositivo deja de estar conectado a la nube', ea.tipo === 'dispositivo' && ea.titulo === 'Planilla local' && await A.page.evaluate(() => currentMatrizId === null), ea);
  await U.escribir(A, 'E5', 'solo aquí'); await espera(1500);
  ver('…lo que se escribe después no llega al libro de la nube', U.nube(server, id, 'Hoja1', 'E5') === '', U.nube(server, id, 'Hoja1', 'E5'));
  // Pasar a la nube
  await A.page.evaluate(() => guardarVersionLocal('v-local', true));
  const idLocal = (await estado(A.page)).id;
  await A.page.evaluate(() => { lbGuardar(); }); await espera(500);
  await A.page.evaluate(() => ehAbrir()); await espera(1200);
  await menuDe(A.page, 'Planilla local'); await opcion(A.page, 'Pasar a la nube'); await espera(3000);
  ea = await estado(A.page);
  const subido = Object.keys(server).find(k => /^matrices\/[^/]+$/.test(k) && server[k].name === 'Planilla local');
  ver('Nube: ☁️ Pasar a la nube lo sube y queda abierto como libro de la nube', !!subido && ea.tipo === 'nube' && ea.titulo === 'Planilla local', { subido, ea });
  ver('…con su contenido', subido && U.nube(server, subido.split('/')[1], 'Hoja1', 'E5') === 'solo aquí', null);
  ver('…ya no está en el dispositivo', !(await dispositivo(A.page)).includes('Planilla local'), await dispositivo(A.page));
  ver('…y se llevó su historial de versiones', JSON.stringify(await versiones(A.page)) === '["v-local"]' && idLocal !== ea.id, await versiones(A.page));
  // Mover a la papelera desde el ⋯ (el abierto se cierra)
  await A.page.evaluate(() => ehAbrir()); await espera(1500);
  await filaNube(A.page, 'Planilla local'); await espera(200);
  await opcion(A.page, 'Mover a la papelera'); await espera(2000);
  ea = await estado(A.page);
  ver('Nube: 🗑 Mover a la papelera lo marca y cierra el libro si estaba abierto', !subido || (server[subido] && server[subido].enPapelera > 0 && ea.tipo === 'ninguno'), { existe: !!server[subido], ea });
  ver('…y la lista del inicio ya no lo muestra', await A.page.evaluate(() => !Array.from(document.querySelectorAll('#excelHomeBody .ehFila')).some(x => x.dataset.nombre === 'Planilla local')), null);
  const errNube = (A.errores || []).filter(x => !/Failed to load resource/.test(x));
  ver('Sin errores en la página (nube)', errNube.length === 0, errNube);
  await b2.close();

  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

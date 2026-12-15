// Respaldo de todos los libros del dispositivo: un archivo con todos los libros y sus
// versiones, restaurarlo en otro navegador sin pisar nada, y pedir almacenamiento persistente.
//   node p30-respaldo.js        HTML=/ruta/app.html node p30-respaldo.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const listo = () => document.readyState === 'complete' && typeof lbAbrirRespaldo === 'function' && document.getElementById('cell_A1');

async function abrirApp(b) {
  const ctx = await b.newContext({ viewport: { width: 420, height: 860 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.dialogos = []; page.on('dialog', d => { page.dialogos.push(d.message()); d.accept().catch(() => {}); });
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => {
    try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {}
    // Almacenamiento persistente simulado: cuenta los pedidos
    window.__persist = 0;
    try {
      let dado = false;
      Object.defineProperty(navigator, 'storage', { configurable: true, value: {
        persist: () => { window.__persist++; dado = true; return Promise.resolve(true); },
        persisted: () => Promise.resolve(dado),
        estimate: () => Promise.resolve({ usage: 123456, quota: 1e9 })
      } });
    } catch (e) {}
  });
  await page.goto('file://' + HTML);
  await page.waitForFunction(listo, null, { timeout: 60000 });
  await page.waitForTimeout(900);
  await page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); });
  return { ctx, page, errores };
}
const panel = page => page.evaluate(() => ({
  titulo: document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent : '',
  cuerpo: document.getElementById('mcrPanelBody').textContent,
  botones: Array.from(document.querySelectorAll('#mcrPanelFoot button')).map(x => x.textContent)
}));
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(x => x.textContent === t); if (!b) return false; b.click(); return true; }, texto);
async function escribir(page, celda, texto) {
  await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); });
  await page.click('#cell_' + celda); await page.keyboard.type(texto); await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
}
async function guardarComo(page, nombre) {
  await page.evaluate(() => { lbGuardar(); }); await page.waitForTimeout(250);
  await page.fill('#lbNombre', nombre); await boton(page, 'Guardar'); await page.waitForTimeout(600);
}
const libros = page => page.evaluate(() => lbListarDispositivo().then(l => l.map(x => x.nombre).sort()));
const filaRespaldo = page => page.evaluate(() => { const b = document.querySelector('#ehRespaldo .ehRespaldoBtn'); return b ? { texto: b.textContent, aviso: b.classList.contains('aviso') } : null; });
const inicio = async page => { await page.evaluate(() => ehAbrir()); await page.waitForTimeout(800); };
async function restaurar(page, archivo) {
  const [elegir] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), boton(page, '📥 Restaurar…')]);
  await elegir.setFiles(archivo); await page.waitForTimeout(1500);
}

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'respaldo-'));
  let { ctx, page, errores } = await abrirApp(b);

  // Un dispositivo sin libros
  await inicio(page);
  let f = await filaRespaldo(page);
  ver('Sin libros, el inicio ofrece restaurar un respaldo', f && /Restaurar un respaldo/.test(f.texto), f);
  await escribir(page, 'A1', 'caja'); await guardarComo(page, 'Caja');
  ver('Al guardar el primer libro se le pide al navegador que no borre los datos', await page.evaluate(() => window.__persist) >= 1, await page.evaluate(() => window.__persist));
  await page.evaluate(() => guardarVersionLocal('v-caja', true));
  await page.evaluate(() => document.getElementById('btnPantallaInicio').click()); await page.waitForTimeout(600);
  await escribir(page, 'A1', 'bancos'); await guardarComo(page, 'Bancos');
  await page.evaluate(() => guardarVersionLocal('v-bancos', true));
  await inicio(page);
  f = await filaRespaldo(page);
  ver('Con libros y sin respaldo, el inicio avisa «todavía no hiciste uno»', f && /todavía no hiciste uno/.test(f.texto) && f.aviso, f);

  // Panel
  await page.evaluate(() => document.querySelector('#ehRespaldo [data-respaldo]').click()); await page.waitForTimeout(500);
  let p = await panel(page);
  ver('🛟 abre «Respaldo de los libros» con 2 libros, protegidos y «nunca»', /Respaldo de los libros/.test(p.titulo) && /2 libros/.test(p.cuerpo) && /Protegidos/.test(p.cuerpo) && /nunca/.test(p.cuerpo), p);
  ver('…con Restaurar y Hacer respaldo', p.botones.includes('📥 Restaurar…') && p.botones.includes('🛟 Hacer respaldo'), p.botones);
  await boton(page, '🛟 Hacer respaldo'); await page.waitForTimeout(800);
  p = await panel(page);
  ver('Hacer respaldo ofrece el archivo para compartir o descargar', /está listo/.test(p.titulo) && p.botones.includes('⬇ Descargar') && /Libros-MatrizContable-\d{4}-\d\d-\d\d\.json/.test(p.cuerpo), p);
  const [descarga] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), boton(page, '⬇ Descargar')]);
  const archivo = path.join(tmp, 'respaldo.json');
  if (descarga) await descarga.saveAs(archivo);
  let r = null; try { r = JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch (e) {}
  ver('El archivo trae los 2 libros con su contenido', r && r.tipo === 'matriz-contable-libros' && r.libros.length === 2 && r.libros.some(l => l.info.nombre === 'Caja' && /"caja"/.test(l.json)), r && r.libros && r.libros.map(l => l.info.nombre));
  ver('…y sus versiones', r && r.versiones.map(v => v.nota).sort().join() === 'v-bancos,v-caja', r && r.versiones);
  await inicio(page);
  f = await filaRespaldo(page);
  ver('El inicio muestra la fecha del último respaldo y ya no avisa', f && /último/.test(f.texto) && !f.aviso, f);

  // Otro navegador vacío (teléfono nuevo): restaurar
  const otro = await abrirApp(b);
  await otro.page.evaluate(() => lbAbrirRespaldo()); await otro.page.waitForTimeout(500);
  await restaurar(otro.page, archivo);
  ver('En un navegador vacío, Restaurar trae los 2 libros', JSON.stringify(await libros(otro.page)) === '["Bancos","Caja"]', await libros(otro.page));
  ver('…y dice cuántos restauró', otro.page.dialogos.length === 0 && await otro.page.evaluate(() => /2 libros restaurados/.test(document.getElementById('saveStatus').textContent)), await otro.page.evaluate(() => document.getElementById('saveStatus').textContent));
  const caja = await otro.page.evaluate(() => lbListarDispositivo().then(l => l.find(x => x.nombre === 'Caja').id));
  await otro.page.evaluate(id => lbAbrirDispositivo(id, 'Caja'), caja); await otro.page.waitForTimeout(800);
  ver('…el libro restaurado se abre con su contenido', await otro.page.evaluate(() => (sheetData.Hoja1 || {}).A1) === 'caja', null);
  ver('…y con sus versiones', await otro.page.evaluate(() => vdbListar().then(l => l.map(v => v.nota).join())) === 'v-caja', await otro.page.evaluate(() => vdbListar().then(l => l.map(v => v.nota))));
  ver('…y el navegador quedó con el pedido de no borrar', await otro.page.evaluate(() => window.__persist) >= 1, null);
  // Restaurar otra vez: no duplica
  await otro.page.evaluate(() => lbAbrirRespaldo()); await otro.page.waitForTimeout(500);
  await restaurar(otro.page, archivo);
  ver('Restaurar dos veces no duplica (2 ya estaban igual)', JSON.stringify(await libros(otro.page)) === '["Bancos","Caja"]' && await otro.page.evaluate(() => /2 ya estaban igual/.test(document.getElementById('saveStatus').textContent)), await otro.page.evaluate(() => document.getElementById('saveStatus').textContent));
  ver('…ni duplica las versiones', await otro.page.evaluate(() => vdbTx('readonly', st => st.getAll()).then(l => l.filter(v => !/^sello:/.test(v.libro)).length)) === 2, null);
  // Si el libro cambió aquí, el del respaldo entra como copia
  await escribir(otro.page, 'A1', 'caja cambiada'); await otro.page.evaluate(() => lbGuardar()); await otro.page.waitForTimeout(600);
  await otro.page.evaluate(() => lbAbrirRespaldo()); await otro.page.waitForTimeout(500);
  await restaurar(otro.page, archivo);
  ver('Si aquí el libro cambió, el del respaldo entra como «Caja (restaurado)» sin pisarlo', JSON.stringify(await libros(otro.page)) === '["Bancos","Caja","Caja (restaurado)"]', await libros(otro.page));
  ver('…y el que estaba conserva sus cambios', await otro.page.evaluate(() => (sheetData.Hoja1 || {}).A1) === 'caja cambiada', null);
  // Un archivo que no es respaldo
  const malo = path.join(tmp, 'otro.json'); fs.writeFileSync(malo, '{"hola":1}');
  await otro.page.evaluate(() => lbAbrirRespaldo()); await otro.page.waitForTimeout(500);
  await restaurar(otro.page, malo);
  ver('Un archivo que no es respaldo se rechaza con un mensaje claro', otro.page.dialogos.some(d => /no es un respaldo de libros/.test(d)) && (await libros(otro.page)).length === 3, otro.page.dialogos);
  // En inglés
  await otro.page.evaluate(() => { i18nAplicarIdioma('en'); lbAbrirRespaldo(); }); await otro.page.waitForTimeout(600);
  p = await panel(otro.page);
  ver('En inglés: «Workbook backup», «Back up now» y «Restore…»', /Workbook backup/.test(p.titulo) && p.botones.includes('🛟 Back up now') && p.botones.includes('📥 Restore…') && /Last backup/.test(p.cuerpo), p);
  await otro.page.evaluate(() => { cerrarPanel(); i18nAplicarIdioma('es'); });
  // Cinta: Archivo › Libro tiene Respaldo de libros
  ver('La cinta Archivo tiene «Respaldo de libros»', await page.evaluate(() => /Respaldo de libros/.test(document.body.innerHTML)), null);

  ver('Sin errores en la página', errores.length === 0 && otro.errores.length === 0, errores.concat(otro.errores));
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

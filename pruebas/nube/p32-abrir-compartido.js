// Abrir el Excel que llega de otra app: Compartir → Matriz Contable (share_target del manifiesto,
// pasando por el service worker de verdad) y "Abrir con" (file_handlers / launchQueue).
//   node p32-abrir-compartido.js        ASSETS=/ruta/assets node p32-abrir-compartido.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const ASSETS = process.env.ASSETS || path.resolve(__dirname, '../../assets');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const XLSX = require(LIB);
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const espera = ms => new Promise(r => setTimeout(r, ms));
const listo = () => document.readyState === 'complete' && typeof abrirArchivoRecibido === 'function' && document.getElementById('cell_A1');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.json': 'application/json', '.pdf': 'application/pdf' };

function libroXlsx(valor) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[valor, 25], ['total', 50]]), 'Ventas');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

(async () => {
  // Servidor de los archivos de la app en localhost (el service worker necesita http(s) o localhost)
  const server = http.createServer((req, res) => {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    const f = path.join(ASSETS, ruta);
    if (!f.startsWith(ASSETS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://localhost:' + server.address().port + '/';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'compartido-'));

  // Manifiesto
  const man = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.webmanifest'), 'utf8'));
  const st = man.share_target || {};
  ver('Manifiesto: share_target por POST multipart con el campo «archivo»', st.method === 'POST' && st.enctype === 'multipart/form-data' && /compartido=1/.test(st.action) && st.params.files[0].name === 'archivo' && st.params.files[0].accept.includes('.xlsx'), st);
  ver('Manifiesto: file_handlers para .xlsx, .xls, .xlsm, .ods y .csv', man.file_handlers && ['.xlsx', '.xls', '.xlsm', '.ods', '.csv'].every(e => Object.values(man.file_handlers[0].accept).flat().includes(e)), man.file_handlers);

  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const ctx = await b.newContext({ viewport: { width: 420, height: 860 }, serviceWorkers: 'allow' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  // La librería de Excel (que en la web llega de un CDN) se pone antes de que arranque la página
  const libTxt = fs.readFileSync(LIB, 'utf8');
  await ctx.addInitScript({ content: libTxt });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {}
    // "Abrir con" simulado: se guarda quien consume la cola
    Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer: f => { window.__consumidor = f; } } });
  });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.avisos = []; page.on('dialog', d => { page.avisos.push(d.message()); d.accept().catch(() => {}); });
  await page.goto(BASE + 'hoja-matriz-contable.html');
  await page.waitForFunction(listo, null, { timeout: 60000 });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload(); await page.waitForFunction(listo, null, { timeout: 60000 }); await page.waitForTimeout(800);
  ver('El service worker controla la página', await page.evaluate(() => !!navigator.serviceWorker.controller), null);
  await page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); });
  ver('Al volver a abrir la app, la hoja en blanco no aparece como «Libro1» con cambios', await page.evaluate(() => { autoSave(); return libroAbierto.tipo === 'ninguno' && lbFirma() === libroAbierto.firma; }), await page.evaluate(() => libroAbierto));

  // ── Compartir desde WhatsApp: el sistema manda un POST con el archivo ──
  const archivo = path.join(tmp, 'Ventas julio.xlsx'); fs.writeFileSync(archivo, libroXlsx('desde whatsapp'));
  await page.evaluate(() => {
    const f = document.createElement('form'); f.method = 'POST'; f.enctype = 'multipart/form-data'; f.action = './hoja-matriz-contable.html?compartido=1'; f.id = 'formPrueba';
    const i = document.createElement('input'); i.type = 'file'; i.name = 'archivo'; i.id = 'archPrueba'; f.appendChild(i); document.body.appendChild(f);
  });
  await page.setInputFiles('#archPrueba', archivo);
  await Promise.all([page.waitForNavigation({ timeout: 30000 }), page.evaluate(() => document.getElementById('formPrueba').submit())]);
  await page.waitForFunction(listo, null, { timeout: 60000 });
  await page.waitForFunction(() => sheets.includes('Ventas') && sheetData.Ventas && sheetData.Ventas.A1 === 'desde whatsapp', null, { timeout: 20000 }).catch(() => {});
  let e = await page.evaluate(() => ({ url: location.href, hojas: sheets, a1: sheetData.Ventas && sheetData.Ventas.A1, b2: sheetData.Ventas && sheetData.Ventas.B2, tipo: libroAbierto.tipo, nombre: libroAbierto.nombre }));
  ver('Compartir → Matriz Contable: la app se abre con el Excel', e.a1 === 'desde whatsapp' && String(e.b2) === '50', e);
  ver('…como libro nuevo con el nombre del archivo («Ventas julio»)', e.tipo === 'nuevo' && e.nombre === 'Ventas julio', e);
  ver('…y la dirección queda limpia (sin ?compartido=1)', !/compartido=1/.test(e.url), e.url);
  ver('…y el archivo no se queda guardado en el teléfono', await page.evaluate(() => caches.open('mcr-compartido').then(c => c.keys()).then(k => k.length)) === 0, null);
  // Recargar no lo vuelve a abrir
  ver('Abrir la app otra vez no repite el archivo', page.avisos.length === 0, page.avisos);

  // ── Con cambios sin guardar pregunta antes ──
  await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); });
  await page.click('#cell_C3'); await page.keyboard.type('mío'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  const b64 = libroXlsx('abierto con').toString('base64');
  await page.evaluate(([b64]) => {
    const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const f = new File([u], 'Compras.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    window.__consumidor({ files: [{ getFile: () => Promise.resolve(f) }] });
  }, [b64]);
  await page.waitForTimeout(1200);
  e = await page.evaluate(() => ({ panel: document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent : '' }));
  ver('«Abrir con»: si hay cambios sin guardar, primero pregunta ¿Guardar los cambios?', /Guardar los cambios/.test(e.panel), e);
  await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(x => x.textContent === 'No guardar'); b.click(); });
  await page.waitForFunction(() => sheetData.Ventas && sheetData.Ventas.A1 === 'abierto con', null, { timeout: 20000 }).catch(() => {});
  e = await page.evaluate(() => ({ a1: sheetData.Ventas && sheetData.Ventas.A1, nombre: libroAbierto.nombre }));
  ver('…y después abre el archivo («Compras»)', e.a1 === 'abierto con' && e.nombre === 'Compras', e);

  // ── Un archivo que no es hoja ──
  await page.evaluate(() => { window.__aviso = ''; const a = window.aviso; window.aviso = t => { window.__aviso = t; }; abrirArchivoRecibido(new File(['x'], 'foto.jpg')); window.aviso = a; });
  ver('Una foto no se abre: avisa que solo hojas de cálculo', /no es una hoja de cálculo/.test(await page.evaluate(() => window.__aviso)), await page.evaluate(() => window.__aviso));
  // ── Sin archivo en el caché ──
  await page.goto(BASE + 'hoja-matriz-contable.html?compartido=1'); await page.waitForFunction(listo, null, { timeout: 60000 }); await page.waitForTimeout(800);
  ver('Si no llegó archivo, lo dice', await page.evaluate(() => /No llegó ningún archivo/.test(document.body.textContent)) || page.avisos.some(a => /No llegó/.test(a)), page.avisos);

  const err = errores.filter(x => !/Failed to load resource|ERR_FAILED|firebase|gstatic/i.test(x));
  ver('Sin errores en la página', err.length === 0, err);
  await b.close(); server.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

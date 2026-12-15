// Firma con el dedo: se dibuja, se recorta, queda en la celda (=IMAGEN) y sale en el PDF.
//   node p38-firma.js        HTML=/ruta/app.html node p38-firma.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const PDF = require.resolve('jspdf/dist/jspdf.umd.min.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const listo = () => document.readyState === 'complete' && typeof firmaInsertar === 'function' && document.getElementById('cell_A1') && window.jspdf;
const panel = page => page.evaluate(() => ({
  abierto: document.getElementById('mcrPanelOv').classList.contains('show'), titulo: document.getElementById('mcrPanelTitulo').textContent,
  cuerpo: document.getElementById('mcrPanelBody').textContent, botones: Array.from(document.querySelectorAll('#mcrPanelFoot button')).map(x => x.textContent)
}));
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(x => x.textContent === t); if (!b) return false; b.click(); return true; }, texto);
const opcion = (page, re) => page.evaluate(r => { const b = Array.from(document.querySelectorAll('.lbMenuOp')).find(x => new RegExp(r).test(x.textContent)); if (!b) return false; b.click(); return true; }, re);
async function firmar(page) {
  const r = await page.evaluate(() => { const b = document.getElementById('firmaLienzo').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
  await page.mouse.move(r.x + r.w * 0.15, r.y + r.h * 0.6); await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(r.x + r.w * (0.15 + i * 0.03), r.y + r.h * (0.6 - Math.sin(i / 3) * 0.25));
  await page.mouse.up();
}
async function irA(page, celda) { await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); }); await page.click('#cell_' + celda); }
function imagenesPdf(archivo) {
  const py = 'import sys,pypdf\nr=pypdf.PdfReader(sys.argv[1])\nprint(sum(len(p.images) for p in r.pages))';
  return execFileSync('python3', ['-I', '-c', py, archivo], { encoding: 'utf8' }).trim();
}

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const ctx = await b.newContext({ viewport: { width: 420, height: 860 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.route(/^https?:/, r => {
    const u = r.request().url();
    if (/xlsx(-js-style)?[@\/].*\.js/.test(u)) return r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' });
    if (/jspdf.*\.js/.test(u)) return r.fulfill({ body: fs.readFileSync(PDF, 'utf8'), contentType: 'application/javascript' });
    return r.abort();
  });
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(listo, null, { timeout: 60000 }); await page.waitForTimeout(900);
  await page.evaluate(() => { window.__avisos = []; window.aviso = t => window.__avisos.push(t); });
  await irA(page, 'A5'); await page.keyboard.type('Recibido por:'); await page.keyboard.press('Enter');
  await irA(page, 'B5');
  ver('El ⋯ tiene «✍️ Firma» y la cinta Insertar también', await page.evaluate(() => !!document.getElementById('btnFirmaDedo')) && /\{ t: 'Firma', i: '✍️', g: 1, f: function \(\) \{ firmaInsertar\(\); \} \}/.test(fs.readFileSync(HTML, 'utf8')), null);
  await page.evaluate(() => document.getElementById('btnFirmaDedo').click()); await page.waitForTimeout(300);
  let p = await panel(page);
  ver('Sin firma guardada abre el recuadro para firmar', p.titulo === '✍️ Firma' && await page.evaluate(() => !!document.getElementById('firmaLienzo')) && /no es una firma digital/.test(p.cuerpo) && /en el archivo de Excel no se ve/.test(p.cuerpo), p);
  await boton(page, '✍️ Usar firma'); await page.waitForTimeout(200);
  ver('Sin dibujar nada no sigue: «Firmá primero dentro del recuadro»', (await panel(page)).abierto && /Firmá primero/.test(await page.textContent('#firmaMsg')), null);
  await firmar(page);
  ver('Al firmar se dibuja en el recuadro', await page.evaluate(() => { const c = document.getElementById('firmaLienzo'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++; return n > 300; }), null);
  await boton(page, '🧽 Borrar'); await page.waitForTimeout(100);
  ver('«Borrar» limpia el recuadro y no lo cierra', (await panel(page)).abierto && await page.evaluate(() => firmaRecortar(document.getElementById('firmaLienzo')) === ''), null);
  await firmar(page); await boton(page, '✍️ Usar firma'); await page.waitForTimeout(600);
  const raw = await page.evaluate(() => sheetData[activeSheet].B5 || '');
  ver('La firma queda en B5 como imagen (=IMAGEN con PNG)', /^=IMAGEN\("data:image\/png;base64,[A-Za-z0-9+/=]+";"Firma"\)$/.test(raw), raw.slice(0, 80));
  ver('…se ve en la celda', await page.evaluate(() => !!document.querySelector('#cell_B5 img')), null);
  const dims = await page.evaluate(() => new Promise(r => { const im = new Image(); im.onload = () => r([im.naturalWidth, im.naturalHeight]); im.src = firmaGuardada(); }));
  ver('…recortada (sin el espacio vacío) y guardada en este dispositivo', dims[0] > 50 && dims[0] < 480 && dims[1] < 200 && raw.indexOf(await page.evaluate(() => firmaGuardada())) !== -1, dims);
  ver('…y el tamaño es chico', raw.length < 40000, raw.length);
  // Con firma guardada: menú
  await irA(page, 'D8');
  await page.evaluate(() => firmaInsertar()); await page.waitForTimeout(300);
  const ops = await page.evaluate(() => Array.from(document.querySelectorAll('.lbMenuOp b')).map(x => x.textContent));
  ver('Con firma guardada ofrece usarla, firmar de nuevo u olvidarla', JSON.stringify(ops) === JSON.stringify(['Poner mi firma guardada', 'Firmar de nuevo', 'Olvidar mi firma guardada']), ops);
  await opcion(page, 'Poner mi firma guardada'); await page.waitForTimeout(500);
  ver('«Poner mi firma guardada» la pone en D8 sin volver a firmar', await page.evaluate(() => sheetData[activeSheet].D8 === sheetData[activeSheet].B5), null);
  await page.evaluate(() => undo()); await page.waitForTimeout(300);
  ver('Deshacer (↶) la quita', await page.evaluate(() => !sheetData[activeSheet].D8), null);
  // PDF
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }).catch(() => null), page.evaluate(() => generarYCompartirPdfReporte(false))]);
  const arch = path.join(os.tmpdir(), 'p38-firma.pdf'); if (d) fs.copyFileSync(await d.path(), arch);
  let n = ''; try { n = imagenesPdf(arch); } catch (e) { n = e.message; }
  ver('El PDF lleva la firma como imagen', n === '1', n);
  // Sin firma, el PDF no tiene imágenes (la firma es lo único)
  await page.evaluate(() => { delete sheetData[activeSheet].B5; buildTable(); });
  const [d2] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }).catch(() => null), page.evaluate(() => generarYCompartirPdfReporte(false))]);
  if (d2) fs.copyFileSync(await d2.path(), arch);
  try { n = imagenesPdf(arch); } catch (e) { n = e.message; }
  ver('…y sin la firma no hay imagen', n === '0', n);
  try { fs.unlinkSync(arch); } catch (e) {}
  // Olvidar
  await page.evaluate(() => firmaInsertar()); await page.waitForTimeout(300);
  await opcion(page, 'Olvidar mi firma guardada'); await page.waitForTimeout(200);
  ver('«Olvidar mi firma guardada» la borra del dispositivo', await page.evaluate(() => firmaGuardada() === '' && !localStorage.getItem('mcr_firma')), null);
  await page.evaluate(() => firmaInsertar()); await page.waitForTimeout(300);
  ver('…y la próxima vez pide firmar', (await panel(page)).titulo === '✍️ Firma', null);
  // Sin guardar la firma
  await firmar(page); await page.uncheck('#firmaRecordar'); await boton(page, '✍️ Usar firma'); await page.waitForTimeout(500);
  ver('Con «Guardar esta firma» sin marcar, la pone pero no la guarda', await page.evaluate(() => /^=IMAGEN/.test(sheetData[activeSheet].D8 || '') && firmaGuardada() === ''), null);
  // Hoja protegida
  await page.evaluate(() => { window.__avisos = []; sheetProtegida[activeSheet] = true; firmaInsertar(); sheetProtegida[activeSheet] = false; });
  ver('En una hoja protegida no deja', await page.evaluate(() => /protegida/.test(window.__avisos.join())), null);
  // Inglés
  await page.evaluate(() => { i18nAplicarIdioma('en'); firmaDibujar(() => {}); }); await page.waitForTimeout(500);
  p = await panel(page);
  ver('En inglés', /Sign with your finger/.test(p.cuerpo) && p.botones.includes('✍️ Use signature'), p);
  await page.evaluate(() => { cerrarPanel(); i18nAplicarIdioma('es'); });
  ver('Sin errores en la página', errores.length === 0, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

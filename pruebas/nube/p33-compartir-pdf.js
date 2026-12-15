// Compartir como PDF: la hoja que se ve, con el nombre del libro, para mandarla por WhatsApp/correo.
//   node p33-compartir-pdf.js        HTML=/ruta/app.html node p33-compartir-pdf.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const PDF = require.resolve('jspdf/dist/jspdf.umd.min.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const listo = () => document.readyState === 'complete' && typeof lbCompartirPdf === 'function' && document.getElementById('cell_A1') && window.jspdf;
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
  await page.addInitScript(() => {
    try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {}
    navigator.canShare = () => true;
    navigator.share = d => { window.__compartido = d.files.map(f => f.name + '|' + f.type + '|' + f.size).join(); return Promise.resolve(); };
  });
  await page.goto('file://' + HTML);
  await page.waitForFunction(listo, null, { timeout: 60000 }); await page.waitForTimeout(900);
  await page.evaluate(() => { window.__avisos = []; window.aviso = t => window.__avisos.push(t); });

  await page.evaluate(() => lbCompartirPdf());
  ver('Sin libro abierto pide abrir uno', await page.evaluate(() => /Abrí o creá un libro primero/.test(window.__avisos.join())), await page.evaluate(() => window.__avisos));
  await escribir(page, 'A1', 'Ventas de julio'); await escribir(page, 'B2', '125000');
  await page.evaluate(() => { lbGuardar(); }); await page.waitForTimeout(250);
  await page.fill('#lbNombre', 'Ventas 2026'); await boton(page, 'Guardar'); await page.waitForTimeout(600);

  ver('El menú ⋯ tiene «📕 Compartir como PDF» junto a Excel', await page.evaluate(() => { const t = document.getElementById('tbMasPanel').textContent; return /Compartir como Excel/.test(t) && /Compartir como PDF/.test(t); }), null);
  await page.evaluate(() => document.getElementById('btnCompartirPdf').click());
  await page.waitForFunction(() => /está listo/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 }).catch(() => {});
  let p = await panel(page);
  ver('Compartir como PDF arma el PDF y ofrece Compartir o Descargar', /Matriz Contable está listo/.test(p.titulo) && p.botones.includes('📤 Compartir') && p.botones.includes('⬇ Descargar'), p);
  ver('…se llama como el libro y la hoja («Ventas 2026 - Hoja1.pdf»)', /📕\s*Ventas 2026 - Hoja1\.pdf/.test(p.cuerpo), p.cuerpo);
  await boton(page, '📤 Compartir'); await page.waitForTimeout(300);
  const comp = await page.evaluate(() => window.__compartido || '');
  ver('…Compartir manda un PDF al menú del teléfono', /^Ventas 2026 - Hoja1\.pdf\|application\/pdf\|\d{3,}$/.test(comp), comp);
  // Descargar
  await page.evaluate(() => document.getElementById('btnCompartirPdf').click());
  await page.waitForFunction(() => /está listo/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 }).catch(() => {});
  const [descarga] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), boton(page, '⬇ Descargar')]);
  let bytes = null;
  if (descarga) { const f = await descarga.path(); bytes = fs.readFileSync(f); }
  ver('…Descargar baja un PDF de verdad', descarga && descarga.suggestedFilename() === 'Ventas 2026 - Hoja1.pdf' && bytes && bytes.slice(0, 5).toString() === '%PDF-' && bytes.length > 1000, descarga && [descarga.suggestedFilename(), bytes && bytes.length]);
  // Una sola hoja: sin el nombre de la hoja
  await page.evaluate(() => { sheets.splice(1); renderTabs && renderTabs(); });
  await page.evaluate(() => document.getElementById('btnCompartirPdf').click());
  await page.waitForFunction(() => /está listo/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 }).catch(() => {});
  ver('Con una sola hoja se llama solo como el libro («Ventas 2026.pdf»)', /Ventas 2026\.pdf/.test((await panel(page)).cuerpo), (await panel(page)).cuerpo);
  await page.evaluate(() => cerrarPanel());
  // Exportar PDF de siempre: descarga directo, ya con el nombre del libro
  const [d2] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), page.evaluate(() => generarYCompartirPdfReporte(false))]);
  ver('El Exportar PDF de siempre descarga directo, con el nombre del libro', d2 && d2.suggestedFilename() === 'Ventas 2026.pdf', d2 && d2.suggestedFilename());
  // Hoja vacía
  await page.evaluate(() => { window.__avisos = []; sheetData.Vacía = {}; sheets.push('Vacía'); activeSheet = 'Vacía'; lbCompartirPdf(); });
  ver('Una hoja vacía no se comparte: lo dice', await page.evaluate(() => /está vacía/.test(window.__avisos.join())), await page.evaluate(() => window.__avisos));
  await page.evaluate(() => { activeSheet = sheets[0]; });
  // Menú ⋯ del libro en el inicio y cinta
  await page.evaluate(() => ehAbrir()); await page.waitForTimeout(900);
  await page.evaluate(() => { const f = document.querySelector('#ehDispositivo .ehFila'); f.querySelector('[data-devmenu]').click(); }); await page.waitForTimeout(200);
  ver('El ⋯ del libro en el inicio ofrece «Compartir como PDF»', await page.evaluate(() => Array.from(document.querySelectorAll('.lbMenuOp b')).some(x => x.textContent === 'Compartir como PDF')), null);
  await page.evaluate(() => cerrarPanel());
  ver('La cinta Archivo › Libro tiene «PDF»', /\{ t: 'PDF', i: '📕', f: function \(\) \{ lbCompartirPdf\(\); \} \}/.test(fs.readFileSync(HTML, 'utf8')), null);
  // Inglés
  await page.evaluate(() => i18nAplicarIdioma('en')); await page.waitForTimeout(400);
  ver('En inglés: «Share as PDF»', await page.evaluate(() => /Share as PDF/.test(document.getElementById('btnCompartirPdf').textContent)), await page.evaluate(() => document.getElementById('btnCompartirPdf').textContent));
  await page.evaluate(() => i18nAplicarIdioma('es'));
  ver('Sin errores en la página', errores.length === 0, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

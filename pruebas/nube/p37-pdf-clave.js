// PDF con contraseña: el mismo PDF de «Compartir como PDF», pero hay que escribir la clave para abrirlo.
//   node p37-pdf-clave.js        HTML=/ruta/app.html node p37-pdf-clave.js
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
const listo = () => document.readyState === 'complete' && typeof lbCompartirPdfClave === 'function' && document.getElementById('cell_A1') && window.jspdf;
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
// Abre el PDF con pypdf (como lo haría un lector de PDF): ¿pide clave?, ¿la clave mala falla?, ¿la buena muestra el texto?
function leerPdf(archivo, clave) {
  const py = 'import sys,pypdf\nr=pypdf.PdfReader(sys.argv[1])\nprint("cifrado" if r.is_encrypted else "abierto")\n' +
    'print("mala:"+str(int(r.decrypt("xxxx-mala"))) if r.is_encrypted else "mala:-")\n' +
    'r=pypdf.PdfReader(sys.argv[1])\nprint("buena:"+str(int(r.decrypt(sys.argv[2]))) if r.is_encrypted else "buena:-")\n' +
    'print("texto:"+(r.pages[0].extract_text() or "").replace("\\n"," "))';
  return execFileSync('python3', ['-I', '-c', py, archivo, clave], { encoding: 'utf8' });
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
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} navigator.canShare = () => false; });
  await page.goto('file://' + HTML);
  await page.waitForFunction(listo, null, { timeout: 60000 }); await page.waitForTimeout(900);
  await page.evaluate(() => { window.__avisos = []; window.aviso = t => window.__avisos.push(t); });
  await escribir(page, 'A1', 'Planilla diciembre'); await escribir(page, 'B2', '850000');
  await page.evaluate(() => { lbGuardar(); }); await page.waitForTimeout(250);
  await page.fill('#lbNombre', 'Salarios'); await boton(page, 'Guardar'); await page.waitForTimeout(600);

  ver('El ⋯ tiene «🔐 PDF con contraseña»', await page.evaluate(() => /PDF con contraseña/.test(document.getElementById('tbMasPanel').textContent)), null);
  await page.evaluate(() => document.getElementById('btnCompartirPdfClave').click()); await page.waitForTimeout(300);
  let p = await panel(page);
  ver('Pide la contraseña dos veces y avisa que no es cifrado fuerte', p.titulo === '🔐 PDF con contraseña' && await page.evaluate(() => document.getElementById('pdfClave1').type === 'password' && !!document.getElementById('pdfClave2')) && /no es un cifrado fuerte/.test(p.cuerpo) && /por otro medio/.test(p.cuerpo), p);
  await page.fill('#pdfClave1', 'abc'); await page.fill('#pdfClave2', 'abc'); await boton(page, '📕 Crear PDF'); await page.waitForTimeout(200);
  ver('Menos de 4 caracteres: no sigue y lo dice', (await panel(page)).titulo === '🔐 PDF con contraseña' && /al menos 4/.test(await page.textContent('#pdfClaveMsg')), null);
  await page.fill('#pdfClave1', 'Diciembre26'); await page.fill('#pdfClave2', 'Diciembre27'); await boton(page, '📕 Crear PDF'); await page.waitForTimeout(200);
  ver('Si no son iguales: no sigue y lo dice', /no son iguales/.test(await page.textContent('#pdfClaveMsg')), null);
  await page.check('#pdfClaveVer');
  ver('«Mostrar la contraseña» la deja ver', await page.evaluate(() => document.getElementById('pdfClave1').type === 'text'), null);
  await page.fill('#pdfClave2', 'Diciembre26'); await boton(page, '📕 Crear PDF');
  await page.waitForFunction(() => /está listo/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 }).catch(() => {});
  p = await panel(page);
  ver('Arma el PDF y lo ofrece («Salarios - Hoja1.pdf»)', /📕\s*Salarios - Hoja1\.pdf/.test(p.cuerpo) && p.botones.includes('⬇ Descargar'), p);
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), boton(page, '⬇ Descargar')]);
  const archivo = path.join(os.tmpdir(), 'p37-clave.pdf');
  if (d) fs.copyFileSync(await d.path(), archivo);
  const bytes = d ? fs.readFileSync(archivo) : Buffer.alloc(0);
  ver('El PDF descargado tiene protección (/Encrypt)', bytes.slice(0, 5).toString() === '%PDF-' && /\/Encrypt\s/.test(bytes.toString('latin1')), bytes.length);
  let r = '';
  try { r = leerPdf(archivo, 'Diciembre26'); } catch (e) { r = String(e.message); }
  ver('Un lector de PDF lo ve cifrado; la clave mala no abre; la buena sí y se lee la hoja', /^cifrado/m.test(r) && /mala:0/.test(r) && /buena:[12]/.test(r) && /Planilla diciembre/.test(r) && /850/.test(r), r);
  // Sin contraseña sigue igual
  await page.evaluate(() => document.getElementById('btnCompartirPdf').click());
  await page.waitForFunction(() => /está listo/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 }).catch(() => {});
  const [d2] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), boton(page, '⬇ Descargar')]);
  const b2 = d2 ? fs.readFileSync(await d2.path()).toString('latin1') : '';
  ver('«Compartir como PDF» normal sigue sin contraseña', b2.startsWith('%PDF-') && !/\/Encrypt\s/.test(b2), b2.length);
  // La clave no se queda pegada para el siguiente
  const [d3] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), page.evaluate(() => generarYCompartirPdfReporte(false))]);
  const b3 = d3 ? fs.readFileSync(await d3.path()).toString('latin1') : '';
  ver('El Exportar PDF de siempre tampoco queda con clave', b3.startsWith('%PDF-') && !/\/Encrypt\s/.test(b3), b3.length);
  // Menú ⋯ del libro en el inicio
  await page.evaluate(() => { cerrarPanel(); ehAbrir(); }); await page.waitForTimeout(900);
  await page.evaluate(() => { const f = document.querySelector('#ehDispositivo .ehFila'); f.querySelector('[data-devmenu]').click(); }); await page.waitForTimeout(200);
  ver('El ⋯ del libro en el inicio ofrece «PDF con contraseña»', await page.evaluate(() => Array.from(document.querySelectorAll('.lbMenuOp b')).some(x => x.textContent === 'PDF con contraseña')), null);
  await page.evaluate(() => { cerrarPanel(); ehCerrar(); });
  ver('La cinta Archivo › Libro tiene «PDF con contraseña»', /\{ t: 'PDF con contraseña', i: '🔐', f: function \(\) \{ lbCompartirPdfClave\(\); \} \}/.test(fs.readFileSync(HTML, 'utf8')), null);
  // Inglés
  await page.evaluate(() => { i18nAplicarIdioma('en'); lbCompartirPdfClave(); }); await page.waitForTimeout(500);
  p = await panel(page);
  ver('En inglés', /Password-protected PDF/.test(p.titulo) && /not strong encryption/.test(p.cuerpo), p);
  await page.evaluate(() => { cerrarPanel(); i18nAplicarIdioma('es'); });
  ver('Sin errores en la página', errores.length === 0, errores);
  await b.close();
  try { fs.unlinkSync(archivo); } catch (e) {}
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

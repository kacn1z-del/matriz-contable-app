// Honorarios del contador: tarifa por cliente, quién pagó, recordatorio por WhatsApp, recibo en PDF con la firma
// y llevarlo a una hoja. Todo en el dispositivo (sin nube).   node p44-honorarios.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const PDF = require.resolve('jspdf/dist/jspdf.umd.min.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 700))); }
const espera = ms => new Promise(r => setTimeout(r, ms));
const panel = page => page.evaluate(() => ({ abierto: document.getElementById('mcrPanelOv').classList.contains('show'), titulo: document.getElementById('mcrPanelTitulo').textContent, cuerpo: document.getElementById('mcrPanelBody').textContent.replace(/\s+/g, ' ') }));
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button, #mcrPanelBody button')).find(x => x.textContent.trim() === t); if (!b) return false; b.click(); return true; }, texto);
const enCliente = (page, quien, accion) => page.evaluate(([q, a]) => { const f = Array.from(document.querySelectorAll('.honCli')).find(x => x.textContent.indexOf(q) !== -1); const b = f && f.querySelector('[data-a="' + a + '"]'); if (!b) return false; b.click(); return true; }, [quien, accion]);
const filas = page => page.evaluate(() => Array.from(document.querySelectorAll('.honCli')).map(x => Array.from(x.querySelectorAll('div:first-child b, div:first-child small')).map(e => e.textContent).join(' ').replace(/[\s\u00a0\u202f]+/g, ' ')));
const esp = t => String(t).replace(/[\u00a0\u202f]/g, ' ');
function leerPdf(archivo) {
  const py = 'import sys,pypdf\nr=pypdf.PdfReader(sys.argv[1])\nprint(str(sum(len(p.images) for p in r.pages))+"|"+str(len(r.pages))+"|"+" ".join((p.extract_text() or "") for p in r.pages).replace("\\n"," "))';
  return execFileSync('python3', ['-I', '-c', py, archivo], { encoding: 'utf8' }).trim();
}
async function bajarRecibo(page) {
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#mcrPanelFoot button')).some(x => x.textContent === '⬇ Descargar'), null, { timeout: 20000 }).catch(() => null);
  // El nombre se toma del panel de la app (Chromium sin ventana baja como «download» los nombres con tilde)
  const nombre = await page.evaluate(() => (document.querySelector('#mcrPanelBody b') || {}).textContent || '');
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }).catch(() => null), boton(page, '⬇ Descargar')]);
  if (!d) return { nombre: '', texto: '' };
  const arch = path.join(os.tmpdir(), 'p44-' + Date.now() + '.pdf'); fs.copyFileSync(await d.path(), arch);
  return { nombre, texto: leerPdf(arch) };
}
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDKiCcAYAA0KAgHkG7j7AAAAAElFTkSuQmCC';

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.route(/^https?:/, r => {
    const u = r.request().url();
    if (/xlsx(-js-style)?[@\/].*\.js/.test(u)) return r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' });
    if (/jspdf.*\.js/.test(u)) return r.fulfill({ body: fs.readFileSync(PDF, 'utf8'), contentType: 'application/javascript' });
    return r.abort();
  });
  await page.clock.setFixedTime(new Date(2026, 11, 10, 9, 0, 0));
  await page.addInitScript(png => {
    try {
      localStorage.setItem('kcn_onboarding_visto', '1');
      localStorage.setItem('mcr_contador_empresas', JSON.stringify([{ id: 'lib1', nombre: 'Ferretería El Clavo', cedula: '3-101-123456', regimen: 'Tradicional' }, { id: 'lib2', nombre: 'Soda Tica', cedula: '', regimen: 'Simplificado' }]));
    } catch (e) {}
    window.__abiertos = []; window.open = u => { window.__abiertos.push(String(u)); return null; };
  }, PNG);
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => document.readyState === 'complete' && typeof abrirHonorarios === 'function' && document.getElementById('cell_A1') && window.jspdf, null, { timeout: 60000 }); await espera(900);
  await page.evaluate(() => { const cv = document.createElement('canvas'); cv.width = 240; cv.height = 90; const c = cv.getContext('2d'); c.lineWidth = 4; c.beginPath(); c.moveTo(10, 60); c.bezierCurveTo(60, 0, 120, 90, 230, 30); c.stroke(); localStorage.setItem('mcr_firma', cv.toDataURL('image/png')); });
  await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); window.__avisos = []; window.aviso = t => window.__avisos.push(t); window.confirmarPro = () => Promise.resolve(true); });
  const html = fs.readFileSync(HTML, 'utf8');
  ver('Está en el ⋯, en la cinta (Contabilidad CR → Contador) y en Mis empresas', await page.evaluate(() => !!document.getElementById('btnHonorarios')) && /\{ t: 'Honorarios', i: '💼', g: 1, f: function \(\) \{ abrirHonorarios\(\); \} \}/.test(html) && /id="ctHonorarios"/.test(html), null);

  await page.evaluate(() => abrirHonorarios());
  let f = await filas(page), p = await panel(page);
  ver('Los clientes de «Mis empresas» aparecen solos, sin tarifa', p.titulo === '💼 Honorarios' && f.length === 2 && /Ferretería El Clavo.*Sin tarifa/.test(f[0]) && /Soda Tica.*Sin tarifa/.test(f[1]), f);
  ver('Viene el mes actual (diciembre de 2026) y 13 meses para elegir', await page.evaluate(() => document.getElementById('honMes').value === '2026-12' && document.getElementById('honMes').options.length === 13), null);
  // Tarifa de la ferretería, desde octubre
  await enCliente(page, 'Ferretería', 'editar'); await espera(200);
  ver('El cliente de Mis empresas trae su cédula', await page.evaluate(() => document.getElementById('honCed').value) === '3-101-123456' && !(await page.$('#honNom')), null);
  await page.fill('#honTel', '8888-1111'); await page.fill('#honMonto', '75 000'); await page.fill('#honDia', '5'); await page.fill('#honDesde', '2026-10');
  await boton(page, 'Guardar'); await espera(300);
  // Un cliente que no está en Mis empresas
  await boton(page, '➕ Cliente'); await espera(200);
  await boton(page, 'Guardar'); await espera(100);
  ver('Pide el nombre del cliente nuevo', /Escribí el nombre del cliente/.test(await page.textContent('#honMsg')), null);
  await page.fill('#honNom', 'Taller Pura Vida'); await page.fill('#honTel', '7000 2222'); await page.fill('#honMonto', '50000'); await page.fill('#honDia', '15');
  await boton(page, 'Guardar'); await espera(300);
  f = await filas(page); p = await panel(page);
  if (process.env.CAPTURAS) await page.screenshot({ path: process.env.CAPTURAS + '/honorarios.png' });
  ver('Ferretería: atrasada (se cobra el 5 y hoy es 10) y debe 3 meses', f[0] === 'Ferretería El Clavo · ₡75 000,00 al mes ⚠ Atrasado · se cobra el 5 · debe 3 meses (₡225 000,00)', f[0]);
  ver('Taller: pendiente (se cobra el 15)', f[2] === 'Taller Pura Vida · ₡50 000,00 al mes ⏳ Pendiente · se cobra el 15', f[2]);
  ver('Resumen del mes: cobrado, esperado y quiénes faltan', /Diciembre de 2026: cobrado ₡0,00 de ₡125 000,00 · faltan 2 \(₡125 000,00\): Ferretería El Clavo, Taller Pura Vida/.test(esp(p.cuerpo)), p.cuerpo.slice(0, 300));

  // Recordar uno por uno
  await boton(page, '💬 Recordar a los que faltan, uno por uno (2)'); await espera(300);
  let ab = await page.evaluate(() => window.__abiertos.slice()), u = new URL(ab[0]);
  ver('Recordatorio al WhatsApp de la ferretería, con lo que debe', u.origin + u.pathname === 'https://wa.me/50688881111' &&
    esp(u.searchParams.get('text')) === 'Hola Ferretería El Clavo, te recuerdo los honorarios de contabilidad de diciembre: ₡75 000,00. Con octubre y noviembre, en total son ₡225 000,00. ¡Gracias!', ab[0] && u.searchParams.get('text'));
  f = await filas(page);
  ver('Queda «recordado el 10/12/2026» y el botón pasa al siguiente', /recordado el 10\/12\/2026/.test(f[0]) && /Siguiente: Taller Pura Vida \(quedan 1\)/.test((await panel(page)).cuerpo), f[0]);

  // Pago del taller con recibo, sin tus datos todavía
  await enCliente(page, 'Taller', 'pago'); await espera(200);
  ver('Pago de un mes: sin lista de meses, monto = tarifa', !(await page.$('.honMesSel')) && await page.evaluate(() => document.getElementById('honPMonto').value) === '50000' && await page.evaluate(() => document.getElementById('honPFecha').value) === '2026-12-10', null);
  await boton(page, 'Guardar pago'); await espera(500);
  ver('…abre «Mis datos de cobro» con el aviso', (await panel(page)).titulo === '⚙️ Mis datos de cobro' && await page.evaluate(() => window.__avisos.some(a => /Mis datos de cobro/.test(a))), await panel(page));
  await page.fill('#honYoNom', 'Karla Contadora'); await page.fill('#honYoCed', '1-1111-1111'); await page.fill('#honYoCarne', '12345'); await page.fill('#honYoLugar', 'San José'); await page.fill('#honYoPago', 'SINPE Móvil al 8888 0000');
  ver('Muestra que la firma guardada sale en los recibos', /Tu firma guardada sale en los recibos/.test(await page.textContent('#honFirmaEst')), null);
  await boton(page, 'Guardar'); await espera(300);
  f = await filas(page);
  ver('El taller quedó pagado con recibo N.º 1', /Taller Pura Vida.*✅ Pagó ₡50 000,00 el 10\/12\/2026 · SINPE Móvil · recibo N\.º 1/.test(f[2]), f[2]);
  await enCliente(page, 'Taller', 'recibo');
  let r = await bajarRecibo(page);
  ver('Recibo 1 en PDF: «Recibo 0001 - Taller Pura Vida.pdf»', r.nombre === 'Recibo 0001 - Taller Pura Vida.pdf', r.nombre);
  ver('…con el texto del pago, la firma y la aclaración de Hacienda', /^1\|1\|/.test(r.texto) && /Karla Contadora/.test(r.texto) && /Recibo N\.º 0001/.test(r.texto) && /RECIBO POR HONORARIOS PROFESIONALES/.test(r.texto) &&
    /Recibí de Taller Pura Vida, la suma de CRC 50[\s ]000,00 \(cincuenta mil colones con 00\/100\), por concepto de honorarios profesionales de contabilidad correspondientes a diciembre de 2026\./.test(esp(r.texto).replace(/\s+/g, ' ')) &&
    /No sustituye el comprobante electrónico/.test(r.texto) && /Cédula 1-1111-1111 · Carné 12345/.test(r.texto), r.texto.slice(0, 900));

  // La ferretería paga los tres meses juntos
  await page.evaluate(() => abrirHonorarios('2026-12')); await espera(200);
  await enCliente(page, 'Ferretería', 'pago'); await espera(200);
  ver('Debe varios meses: los muestra para marcar (diciembre ya marcado)', JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('.honMesSel')).map(x => x.value + (x.checked ? '*' : '')))) === '["2026-10","2026-11","2026-12*"]', null);
  await page.evaluate(() => document.querySelectorAll('.honMesSel').forEach(x => { x.checked = true; x.dispatchEvent(new Event('change')); }));
  ver('El monto se ajusta a los meses marcados', await page.evaluate(() => document.getElementById('honPMonto').value) === '225000', await page.evaluate(() => document.getElementById('honPMonto').value));
  await page.selectOption('#honPForma', 'Transferencia'); await page.fill('#honPNota', 'transferencia BN 998877');
  await boton(page, 'Guardar pago');
  r = await bajarRecibo(page);
  ver('Recibo 2: los tres meses, «octubre, noviembre y diciembre de 2026», con cédula del cliente y el detalle', r.nombre === 'Recibo 0002 - Ferretería El Clavo.pdf' &&
    /Recibí de Ferretería El Clavo, cédula 3-101-123456, la suma de CRC 225[\s ]000,00 \(doscientos veinticinco mil colones con 00\/100\), por concepto de honorarios profesionales de contabilidad correspondientes a octubre, noviembre y diciembre de 2026\./.test(esp(r.texto).replace(/\s+/g, ' ')) &&
    /Transferencia/.test(r.texto) && /transferencia BN 998877/.test(r.texto), [r.nombre, r.nombre.normalize('NFC') === 'Recibo 0002 - Ferretería El Clavo.pdf']);
  await page.evaluate(() => abrirHonorarios('2026-12')); await espera(200);
  p = await panel(page);
  ver('Diciembre: todos pagaron', /cobrado ₡125 000,00 de ₡125 000,00 · ¡todos pagaron!/.test(esp(p.cuerpo)) && !(await page.$('#honSig')), p.cuerpo.slice(0, 200));
  await page.selectOption('#honMes', '2026-10'); await espera(200);
  f = await filas(page);
  ver('Octubre también aparece pagado con el recibo 2; el taller todavía no se cobraba', /Ferretería.*✅ Pagó ₡75 000,00 el 10\/12\/2026 · Transferencia · recibo N\.º 2/.test(f[0]) && /Taller Pura Vida.*Se le cobra desde diciembre de 2026/.test(f[2]), f);
  ver('El número de recibo no se repite', await page.evaluate(() => honDatos().recibo) === 2, null);

  // Llevar a una hoja
  await page.evaluate(() => abrirHonorarios('2026-12')); await boton(page, '📊 Llevar a una hoja'); await espera(500);
  const hoja = await page.evaluate(() => { const h = sheetData[activeSheet], fila = r => Array.from({ length: 17 }, (_, c) => h[cellId(r, c)] || ''); return { nombre: activeSheet, f0: fila(0), f1: fila(1), f2: fila(2), f3: fila(3) }; });
  ver('Hoja «Honorarios 2026»: un renglón por cliente y un mes por columna', hoja.nombre === 'Honorarios 2026' && hoja.f0.join('|') === 'Cliente|Cédula|Tarifa|Ene|Feb|Mar|Abr|May|Jun|Jul|Ago|Set|Oct|Nov|Dic|Pagado|Pendiente', hoja.f0);
  const vac = n => Array(n).fill('');
  ver('…con lo pagado, lo pendiente y los totales', JSON.stringify(hoja.f1) === JSON.stringify(['Ferretería El Clavo', '3-101-123456', '75000'].concat(vac(9), ['75000', '75000', '75000', '225000', '0'])) &&
    JSON.stringify(hoja.f2) === JSON.stringify(['Taller Pura Vida', '', '50000'].concat(vac(11), ['50000', '50000', '0'])) && JSON.stringify(hoja.f3) === JSON.stringify(['Total'].concat(vac(11), ['75000', '75000', '125000', '275000', ''])), [hoja.f1, hoja.f2, hoja.f3]);
  // Un mes sin pagar sale como «pendiente»
  await page.evaluate(() => { const d = honDatos(); delete d.pagos.lib1['2026-11']; honGuardar(d); honAHoja(2026); });
  const h2 = await page.evaluate(() => { const h = sheetData[activeSheet]; return [activeSheet, h[cellId(1, 13)], h[cellId(1, 15)], h[cellId(1, 16)]]; });
  ver('Un mes sin pagar dice «pendiente» y suma en Pendiente (hoja nueva, no pisa la anterior)', JSON.stringify(h2) === JSON.stringify(['Honorarios 202618', 'pendiente', '150000', '75000']) || (h2[0] !== 'Honorarios 2026' && h2[1] === 'pendiente' && h2[2] === '150000' && h2[3] === '75000'), h2);
  await page.evaluate(() => { const d = honDatos(); d.pagos.lib1['2026-11'] = Object.assign({}, d.pagos.lib1['2026-10']); honGuardar(d); });

  // Anular el recibo de varios meses
  await page.evaluate(() => abrirHonorarios('2026-12')); await espera(200);
  await page.evaluate(() => { window.__preg = []; window.confirmarPro = m => { window.__preg.push(m); return Promise.resolve(true); }; });
  await enCliente(page, 'Ferretería', 'anular'); await espera(300);
  ver('Anular avisa todos los meses del recibo y los deja pendientes', /¿Anular el pago de Ferretería El Clavo de octubre, noviembre y diciembre de 2026\? El recibo N\.º 2 queda sin efecto\./.test(await page.evaluate(() => window.__preg[0])) && /debe 3 meses/.test((await filas(page))[0]), [await page.evaluate(() => window.__preg[0]), (await filas(page))[0]]);
  // El recordatorio ya con «cómo pagar»
  await enCliente(page, 'Ferretería', 'recordar'); await espera(200);
  ab = await page.evaluate(() => window.__abiertos.slice());
  ver('El recordatorio dice cómo pagar', /Podés pagar por SINPE Móvil al 8888 0000\. ¡Gracias!$/.test(new URL(ab[ab.length - 1]).searchParams.get('text')), ab[ab.length - 1]);
  // Quitar el cliente agregado
  await enCliente(page, 'Taller', 'editar'); await espera(200);
  await boton(page, '🗑 Quitar'); await espera(400);
  f = await filas(page);
  ver('Quitar un cliente agregado (los de Mis empresas no tienen 🗑)', f.length === 2 && !f.some(x => /Taller/.test(x)), f);
  // Inglés y celular
  await page.evaluate(() => i18nAplicarIdioma('en')); await page.evaluate(() => abrirHonorarios()); await espera(300);
  p = await panel(page);
  ver('En inglés', /Fees/.test(p.titulo) && /My billing details/.test(p.cuerpo), p.titulo + ' ' + p.cuerpo.slice(0, 200));
  await page.evaluate(() => i18nAplicarIdioma('es'));
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => abrirHonorarios()); await espera(300);
  if (process.env.CAPTURAS) await page.screenshot({ path: process.env.CAPTURAS + '/honorarios-cel.png' });
  ver('En el celular no se sale de la pantalla', await page.evaluate(() => document.getElementById('mcrPanelBody').scrollWidth <= document.getElementById('mcrPanelBody').clientWidth + 1), null);
  ver('Sin errores en la página', errores.length === 0, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

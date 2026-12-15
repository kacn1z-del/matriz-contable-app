// Constancia salarial: se elige un empleado de la planilla y sale la carta en PDF (bruto, deducciones, neto, firma).
//   node p39-constancia.js        HTML=/ruta/app.html node p39-constancia.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const PDF = require.resolve('jspdf/dist/jspdf.umd.min.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 600))); }
const listo = () => document.readyState === 'complete' && typeof constanciaSalarial === 'function' && document.getElementById('cell_A1') && window.jspdf;
const panel = page => page.evaluate(() => ({
  abierto: document.getElementById('mcrPanelOv').classList.contains('show'), titulo: document.getElementById('mcrPanelTitulo').textContent,
  cuerpo: document.getElementById('mcrPanelBody').textContent, botones: Array.from(document.querySelectorAll('#mcrPanelFoot button')).map(x => x.textContent)
}));
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(x => x.textContent === t); if (!b) return false; b.click(); return true; }, texto);
// Lee el PDF (con contraseña si se da): texto, cantidad de imágenes y si está cifrado
function leerPdf(archivo, clave) {
  const py = 'import sys,pypdf\nr=pypdf.PdfReader(sys.argv[1])\nenc=r.is_encrypted\nok=1\nif enc:\n  ok=r.decrypt(sys.argv[2]) if len(sys.argv)>2 else 0\nif not ok:\n  print("ENC|NOOPEN")\nelse:\n  print(("ENC" if enc else "PLANO")+"|"+str(sum(len(p.images) for p in r.pages))+"|"+str(len(r.pages))+"|"+" ".join((p.extract_text() or "") for p in r.pages).replace("\\n"," "))';
  return execFileSync('python3', ['-I', '-c', py, archivo].concat(clave ? [clave] : []), { encoding: 'utf8' }).trim();
}
// Se arma el PDF y la app lo ofrece (compartir / descargar): se descarga desde ese panel
async function bajarOfrecido(page) {
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#mcrPanelFoot button')).some(x => x.textContent === '⬇ Descargar'), null, { timeout: 20000 }).catch(() => null);
  const ofrecido = (await panel(page)).cuerpo;
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }).catch(() => null), boton(page, '⬇ Descargar')]);
  return { d, ofrecido };
}
async function crearPdf(page) {
  await boton(page, '📕 Crear constancia');
  const { d, ofrecido } = await bajarOfrecido(page);
  if (!d) return { arch: '', nombre: '', ofrecido };
  const arch = path.join(os.tmpdir(), 'p39-' + Date.now() + '.pdf'); fs.copyFileSync(await d.path(), arch);
  return { arch, nombre: d.suggestedFilename(), ofrecido };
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
  await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); window.__avisos = []; window.aviso = t => window.__avisos.push(t); });

  ver('Está en el ⋯ y en la cinta (Planilla)', await page.evaluate(() => !!document.getElementById('btnConstanciaSalarial')) && /\{ t: 'Constancia salarial', i: '📄', g: 1, f: function \(\) \{ constanciaSalarial\(\); \} \}/.test(fs.readFileSync(HTML, 'utf8')), null);
  await page.evaluate(() => constanciaSalarial());
  ver('Sin planilla avisa qué hace falta', await page.evaluate(() => /No encontré una planilla/.test(window.__avisos.join()) && !document.getElementById('mcrPanelOv').classList.contains('show')), null);

  // Planilla de sueldos de la app (columnas SEM, IVM, Banco Popular, Renta…)
  await page.evaluate(() => { crearPlanillaVacia(); const d = sheetData.Planilla; d.A2 = 'Ana Mora Solís'; d.B2 = '450000'; d.A3 = 'Luis Vargas'; d.B3 = '1500000'; d.J3 = 'Noviembre 2026'; buildTable(); });
  const esperado = await page.evaluate(() => ['C3', 'D3', 'E3', 'F3', 'H3'].map(id => parseFloat(limpiaNum(computeValueEnHoja('Planilla', id)))));
  const lp = await page.evaluate(() => { const p = constLeerPlanilla('Planilla'); return p && p.empleados.map(e => ({ n: e.nombre, b: e.bruto, neto: e.neto, ded: e.ded.map(d => d.nombre + '=' + d.monto), mes: e.mes || '' })); });
  ver('Lee la planilla: solo los empleados con sueldo (no «Empleado 3…» vacíos ni TOTALES)', lp && lp.length === 2 && lp[0].n === 'Ana Mora Solís' && lp[1].n === 'Luis Vargas', lp);
  ver('…con sus deducciones y el neto de la planilla', lp && lp[1].neto === esperado[4] && lp[1].ded.length === 4 && /^SEM/.test(lp[1].ded[0]) && /^Renta/.test(lp[1].ded[3]) && lp[1].mes === 'Noviembre 2026', { lp, esperado });

  await page.evaluate(() => { window.__avisos = []; constanciaSalarial(); }); await page.waitForTimeout(300);
  let p = await panel(page);
  ver('Abre el panel con los empleados', p.titulo === '📄 Constancia salarial' && await page.evaluate(() => Array.from(document.querySelectorAll('#constEmp option')).map(o => o.textContent).join('|')) === 'Ana Mora Solís · ₡450 000,00|Luis Vargas · ₡1 500 000,00'.replace(/ /g, ' ') || /Luis Vargas/.test(p.cuerpo), p);
  await boton(page, '📕 Crear constancia'); await page.waitForTimeout(200);
  ver('Sin empresa no sigue', (await panel(page)).abierto && /nombre de la empresa/.test(await page.textContent('#constMsg')), null);
  await page.selectOption('#constEmp', '1');
  await page.fill('#constCedula', '1-0987-0654'); await page.fill('#constPuesto', 'Contador');
  await page.fill('#constIngreso', '2021-03-01');
  await page.fill('#constEmpresa', 'Ferretería El Clavo S.A.'); await page.fill('#constCedEmp', '3-101-123456');
  await page.fill('#constLugar', 'Cartago'); await page.fill('#constFirmante', 'María Rojas'); await page.fill('#constCargo', 'Gerente');
  ver('Sin firma guardada ofrece «Firmar con el dedo» (sin marcar)', await page.evaluate(() => !document.getElementById('constFirmar').checked) && /Firmar con el dedo/.test((await panel(page)).cuerpo), null);
  let r = await crearPdf(page);
  let t = r.arch ? leerPdf(r.arch) : '';
  ver('Sale el PDF «Constancia salarial - Luis Vargas.pdf» y se ofrece para compartir', r.nombre === 'Constancia salarial - Luis Vargas.pdf' && /Constancia salarial - Luis Vargas\.pdf/.test(r.ofrecido), r);
  const fmt = n => n.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\s/g, ' ');
  const tt = t.replace(/\s+/g, ' ');
  ver('La carta tiene título, nombre, cédula, empresa, puesto, fecha de ingreso y mes', /CONSTANCIA SALARIAL/.test(tt) && /Luis Vargas, cédula 1-0987-0654, labora para Ferretería El Clavo S\.A\. desde el 1 de marzo de 2021, en el puesto de Contador/.test(tt) && /planilla de Noviembre 2026/.test(tt) && /Cédula jurídica: 3-101-123456/.test(tt), tt.slice(0, 700));
  ver('…el bruto, cada deducción, el total y el neto', /Salario bruto CRC 1.500.000,00/.test(tt.replace(/[\s ]/g, ' ').replace(/(\d) (\d)/g, '$1.$2')) && /SEM/.test(tt) && /IVM/.test(tt) && /Banco Popular/.test(tt) && /Renta/.test(tt) && /Total de deducciones/.test(tt) && tt.replace(/[\s ]/g, '').indexOf('Salarioneto' + 'CRC' + fmt(esperado[4]).replace(/[\s ]/g, '')) !== -1, { tt: tt.slice(0, 900), neto: fmt(esperado[4]) });
  ver('…el monto en letras, el lugar y quien firma', /en letras: un millón quinientos mil colones con 00\/100\./.test(tt) && /en Cartago, el \d+ de [a-z]+ de \d{4}/.test(tt) && /María Rojas Gerente Ferretería El Clavo S\.A\./.test(tt), tt.slice(-500));
  ver('…sin firma no lleva imagen, una sola página y sin contraseña', /^PLANO\|0\|1\|/.test(t), t.slice(0, 40));
  ver('Recuerda la empresa y quien firma para la próxima', await page.evaluate(() => JSON.parse(localStorage.getItem('mcr_empresa_legal')).nombre === 'Ferretería El Clavo S.A.' && JSON.parse(localStorage.getItem('mcr_constancia')).firmante === 'María Rojas'), null);
  try { fs.unlinkSync(r.arch); } catch (e) {}

  // Con firma guardada y contraseña
  await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 60; const g = c.getContext('2d'); g.lineWidth = 4; g.beginPath(); g.moveTo(10, 40); g.bezierCurveTo(60, 0, 120, 70, 190, 20); g.stroke();
    localStorage.setItem('mcr_firma', c.toDataURL('image/png')); constanciaSalarial();
  }); await page.waitForTimeout(300);
  ver('Los datos vuelven llenos y con firma guardada viene marcada «Poner mi firma guardada»', await page.evaluate(() => document.getElementById('constEmpresa').value === 'Ferretería El Clavo S.A.' && document.getElementById('constFirmante').value === 'María Rojas' && document.getElementById('constFirmar').checked) && /Poner mi firma guardada/.test((await panel(page)).cuerpo), null);
  await page.fill('#constClave', '12');
  await boton(page, '📕 Crear constancia'); await page.waitForTimeout(200);
  ver('Contraseña de menos de 4 letras no sigue', /al menos 4/.test(await page.textContent('#constMsg')), null);
  await page.fill('#constClave', 'clave2026');
  r = await crearPdf(page);
  ver('Con contraseña: sin ella no abre', r.arch && leerPdf(r.arch) === 'ENC|NOOPEN', r);
  t = r.arch ? leerPdf(r.arch, 'clave2026') : '';
  ver('…con ella abre, es de Ana y lleva la firma', /^ENC\|1\|1\|/.test(t) && /Ana Mora Solís/.test(t) && /cuatrocientos cincuenta mil colones/.test(t), t.slice(0, 300));
  try { fs.unlinkSync(r.arch); } catch (e) {}

  // Plantilla «Planilla mensual» (Cédula, CCSS Trabajador, Renta, Otras Deducciones) en otra hoja
  await page.evaluate(() => {
    const h = crearHojaDestino('Nomina dic'), d = sheetData[h];
    d.A1 = 'PLANILLA'; d.A3 = 'Empleado'; d.B3 = 'Cédula'; d.C3 = 'Salario Bruto'; d.D3 = 'CCSS Trabajador'; d.E3 = 'Renta'; d.F3 = 'Otras Deducciones'; d.G3 = 'Salario Neto';
    d.A4 = 'Pedro Brenes'; d.B4 = '2-2222-2222'; d.C4 = '600000'; d.D4 = '=C4*0.1083'; d.E4 = '0'; d.F4 = '25000'; d.G4 = '=C4-D4-E4-F4';
    d.A6 = 'TOTALES'; d.C6 = '=SUMA(C4:C5)'; activeSheet = h; buildTable(); renderTabs();
  });
  const lp2 = await page.evaluate(() => { const p = constLeerPlanilla(activeSheet); return p && p.empleados.map(e => [e.nombre, e.cedula, e.bruto, e.neto, e.ded.map(x => x.nombre).join(',')]); });
  ver('Lee también la planilla de la plantilla (con cédula y «Otras Deducciones»)', JSON.stringify(lp2) === JSON.stringify([['Pedro Brenes', '2-2222-2222', 600000, 510020, 'CCSS Trabajador,Otras Deducciones']]), lp2);
  await page.evaluate(() => constanciaSalarial()); await page.waitForTimeout(300);
  ver('Con dos planillas deja elegir y empieza por la hoja abierta', await page.evaluate(() => { const s = document.getElementById('constHoja'); return s && s.value === 'Nomina dic' && s.options.length === 2 && document.getElementById('constCedula').value === '2-2222-2222'; }), null);
  await page.selectOption('#constHoja', 'Planilla'); await page.waitForTimeout(100);
  ver('…y al cambiar de planilla cambia la lista de empleados', await page.evaluate(() => document.getElementById('constEmp').options.length === 2 && /Ana Mora/.test(document.getElementById('constEmp').options[0].textContent)), null);
  await page.evaluate(() => cerrarPanel());

  // Sin firma guardada y marcando «Firmar con el dedo»: pide la firma y luego sale el PDF con ella
  await page.evaluate(() => { localStorage.removeItem('mcr_firma'); constanciaSalarial('Nomina dic'); }); await page.waitForTimeout(300);
  await page.check('#constFirmar'); await boton(page, '📕 Crear constancia'); await page.waitForTimeout(400);
  ver('«Firmar con el dedo» abre el recuadro para firmar', (await panel(page)).titulo === '✍️ Firma', await panel(page));
  const rc = await page.evaluate(() => { const b = document.getElementById('firmaLienzo').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
  await page.mouse.move(rc.x + rc.w * 0.2, rc.y + rc.h * 0.5); await page.mouse.down();
  for (let i = 1; i <= 15; i++) await page.mouse.move(rc.x + rc.w * (0.2 + i * 0.04), rc.y + rc.h * (0.5 - Math.sin(i / 2) * 0.2));
  await page.mouse.up();
  await boton(page, '✍️ Usar firma');
  const { d: d3 } = await bajarOfrecido(page);
  let arch3 = ''; if (d3) { arch3 = path.join(os.tmpdir(), 'p39-f.pdf'); fs.copyFileSync(await d3.path(), arch3); }
  t = arch3 ? leerPdf(arch3) : '';
  ver('…y la constancia sale con esa firma (y sin «S.A..» doble punto)', /^PLANO\|1\|1\|/.test(t) && /Pedro Brenes/.test(t) && /El Clavo S\.A\. Según la planilla,/.test(t.replace(/\s+/g, ' ')) && d3 && d3.suggestedFilename() === 'Constancia salarial - Pedro Brenes.pdf', t.slice(0, 200));
  try { fs.unlinkSync(arch3); } catch (e) {}

  // Inglés
  await page.evaluate(() => { i18nAplicarIdioma('en'); constanciaSalarial(); }); await page.waitForTimeout(500);
  p = await panel(page);
  ver('En inglés', /Salary certificate/.test(p.titulo) && /Gross|gross salary/.test(p.cuerpo) && p.botones.includes('📕 Create certificate'), p);
  await page.evaluate(() => { cerrarPanel(); i18nAplicarIdioma('es'); });
  ver('Sin errores en la página', errores.length === 0, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

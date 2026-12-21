// Conciliación de la tarjeta de crédito:
// - estado con columnas de colones y de dólares, compras en positivo y "SU PAGO GRACIAS" en negativo;
// - pago de contado, pago mínimo y fecha límite de pago leídos de arriba de la tabla;
// - se concilia contra la cuenta por pagar de la tarjeta (compras = Haber, pagos = Debe);
// - lo que falta se registra contra la tarjeta (cargos a gastos, pagos desde Bancos) y se aprende la cuenta;
// - la cuenta de la tarjeta se crea si el Catálogo no la tiene.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 700) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 300) + ')'));
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p66-'));
const archivo = path.join(dir, 'tarjeta-marzo.csv');
fs.writeFileSync(archivo, [
  'BAC Credomatic', 'Tarjeta VISA **** 1234', 'Fecha de corte: 25/03/2026', 'Fecha límite de pago,10/04/2026', 'Pago de contado,"185,350.00"', 'Pago mínimo,"9,267.50"', '',
  'Fecha,Descripción,Monto colones,Monto dólares',
  '02/03/2026,AUTOMERCADO ESCAZU,"45,000.00",', '05/03/2026,AMAZON MKTPLACE,,25.99', '10/03/2026,SU PAGO GRACIAS,"-120,000.00",', '12/03/2026,GASOLINERA LA 27,"30,000.00",',
  '18/03/2026,NETFLIX,,15.49', '20/03/2026,INTERESES CORRIENTES,"2,350.00",', '22/03/2026,RESTAURANTE SODA TICA,"8,000.00",'
].join('\n'));

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  const alertas = []; page.on('dialog', d => { if (d.type() === 'alert') alertas.push(d.message()); d.accept(); });
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); crearSistemaContable(); buildTable(); });
  const panel = () => page.evaluate(() => document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent + ' | ' + document.getElementById('mcrPanelBody').innerText : null);
  const boton = async (texto) => {
    await page.waitForFunction(t => [...document.querySelectorAll('#mcrPanelFoot button')].some(x => x.textContent.indexOf(t) !== -1), texto, { timeout: 15000 });
    await page.evaluate(t => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent.indexOf(t) !== -1).click(), texto);
  };
  const abrirEstado = async () => {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => document.getElementById('btnConcTarjeta').click())]);
    await fc.setFiles(archivo);
    await page.waitForFunction(() => !!document.getElementById('tjResumen'), null, { timeout: 15000 });
  };

  // 1) Sin cuenta de tarjeta en el Catálogo: la ofrece crear
  await abrirEstado();
  const p1 = await panel();
  ver('vista previa: banco, 5 movimientos en colones, compras/pagos, pago de contado, mínimo y fecha límite',
    [/BAC Credomatic/.test(p1), /5 movimientos · del 02\/03\/2026 al 22\/03\/2026/.test(p1), /Compras y cargos ₡85[\s.]?350 · Pagos y abonos ₡120[\s.]?000/.test(p1), /Pago de contado ₡185[\s.]?350/.test(p1), /Pago mínimo ₡9[\s.]?267,5/.test(p1), /Fecha límite de pago 10\/04\/2026/.test(p1)], [true, true, true, true, true, true]);
  ver('adivina que las compras vienen en positivo (por "SU PAGO GRACIAS")', await page.evaluate(() => document.getElementById('tjInvertir').checked), true);
  ver('sin cuenta de tarjeta, ofrece crear 2.1.06', await page.evaluate(() => document.getElementById('tjCuenta').value), '__nueva');
  await page.selectOption('#tjMoneda', 'USD');
  await page.waitForFunction(() => /2 movimientos/.test(document.getElementById('tjResumen').textContent), null, { timeout: 15000 });
  ver('en dólares: Amazon y Netflix, como compras', [await page.evaluate(() => document.getElementById('tjTotales').textContent), await page.evaluate(() => document.getElementById('tjInvertir').checked)], ['Compras y cargos $41,48 · Pagos y abonos $0', true]);
  await boton('Cancelar');

  // 2) Asientos de la tarjeta en el Diario (compra, pago desde el banco, compra)
  await page.evaluate(() => {
    asegurarCuentaEnCatalogo(CUENTA_TARJETA);
    escribirAsientoEnDiario('02/03/2026', 'Súper', [{ codigo: '5.2.03', debe: 45000, haber: 0 }, { codigo: '2.1.06', debe: 0, haber: 45000 }], 't1');
    escribirAsientoEnDiario('11/03/2026', 'Pago tarjeta', [{ codigo: '2.1.06', debe: 120000, haber: 0 }, { codigo: '1.1.02', debe: 0, haber: 120000 }], 't2');
    escribirAsientoEnDiario('12/03/2026', 'Gasolina', [{ codigo: '5.2.03', debe: 30000, haber: 0 }, { codigo: '2.1.06', debe: 0, haber: 30000 }], 't3');
    buildTable();
  });
  await abrirEstado();
  ver('ahora elige la cuenta de la tarjeta del Catálogo', await page.evaluate(() => document.getElementById('tjCuenta').value), '2.1.06');
  const hojas = await page.evaluate(() => sheets.length);
  await boton('Conciliar');
  await page.waitForFunction(n => sheets.length > n && /Registrar movimientos del estado de la tarjeta/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), hojas, { timeout: 15000 });
  const hoja = await page.evaluate(() => {
    const d = sheetData[activeSheet], est = {};
    for (let r = 13; r < 40; r++) { const e = d['H' + r]; if (e) est[e] = (est[e] || 0) + 1; }
    return { hoja: activeSheet, a1: d.A1, d3: d.D3, d4: [d.D4, d.F4], d5: [d.D5, d.F5], d6: [d.D6, d.F6], est, estado: document.getElementById('saveStatus').textContent };
  });
  ver('hoja "Conciliación tarjeta": 3 conciliados (compra, pago con 1 día de diferencia, compra) y 2 solo en el estado', hoja,
    { hoja: 'Conciliación tarjeta', a1: '💳 CONCILIACIÓN DE TARJETA — BAC', d3: undefined, d4: ['Pago de contado', '185350'], d5: ['Pago mínimo', '9267.5'], d6: ['Fecha límite de pago', '10/04/2026'], est: { 'Conciliado': 3, 'Solo en banco': 2 }, estado: '✓ Conciliación de tarjeta BAC: 3 conciliados, 0 por revisar, 2 sin pareja' });
  const reg = await panel();
  ver('ofrece registrar los intereses y la soda, y deja elegir Bancos para pagos', [/2 movimiento\(s\) del estado de la tarjeta no están en tu Diario \(las compras van a gastos; los pagos de la tarjeta, a Bancos\)/.test(reg), /INTERESES CORRIENTES/.test(reg), /SODA TICA/.test(reg),
    await page.evaluate(() => [...document.getElementById('cbIngreso').options].some(o => o.value === '1.1.02') && document.getElementById('cbIngreso').value === '1.1.02'),
    await page.evaluate(() => [...document.querySelector('.cbCuenta').options].some(o => o.value === '2.1.06'))], [true, true, true, true, false]);
  await page.evaluate(() => { const s = document.querySelectorAll('#mcrPanelBody .cbCuenta'); s[0].value = '5.2.05'; s[1].value = '5.2.03'; });
  await boton('Registrar seleccionados');
  await page.waitForFunction(() => /registrados en el Diario/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  ver('quedan en el Diario contra la tarjeta (cargo a gasto, Haber a la tarjeta)', await page.evaluate(() => { const d = sheetData.Diario, out = []; for (let r = 4; r < 30; r++) if (/^Estado de la tarjeta/.test(d['E' + r] || '')) out.push([d['C' + r], d['F' + r] || '', d['G' + r] || '']); return out; }),
    [['5.2.05', '2350', ''], ['2.1.06', '', '2350'], ['5.2.03', '8000', ''], ['2.1.06', '', '8000']]);
  ver('y la cuenta queda aprendida', await page.evaluate(() => cuentaPorReglaBanco({ desc: 'INTERESES CORRIENTES', monto: -10 }).cuenta), '5.2.05');

  ver('sin alertas', alertas, []);
  ver('sin errores en la página', errores, []);
  await b.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

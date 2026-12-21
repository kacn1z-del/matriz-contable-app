// Balance comparativo a dos fechas de corte (antes buscaba "2026-03" dentro de fechas dd/mm/aaaa y salía vacío):
// - situación financiera con saldos a cada fecha, resultados sin cerrar dentro del patrimonio y cuadre en 0;
// - resultados del mes (o acumulados del año) que termina en cada fecha;
// - variación en colones y en %, con fórmulas; enero contra diciembre del año anterior.
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 900) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 400) + ')'));
}
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  const alertas = []; page.on('dialog', d => { if (d.type() === 'alert') alertas.push(d.message()); d.accept(); });
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.clock.install({ time: new Date(2026, 3, 10, 9, 0, 0) });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.clock.runFor(1500);
  const boton = async (texto) => {
    await page.waitForFunction(t => [...document.querySelectorAll('#mcrPanelFoot button')].some(x => x.textContent.indexOf(t) !== -1), texto, { timeout: 15000 });
    await page.evaluate(t => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent.indexOf(t) !== -1).click(), texto);
  };
  await page.evaluate(() => {
    document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show'));
    crearSistemaContable();
    const a = (f, d, L) => escribirAsientoEnDiario(f, d, L.map(x => ({ codigo: x[0], debe: x[1], haber: x[2] })), 'p69-' + f + d);
    a('01/12/2025', 'Capital', [['1.1.02', 1000000, 0], ['3.1.01', 0, 1000000]]);
    a('15/02/2026', 'Venta', [['1.1.02', 200000, 0], ['4.1.01', 0, 200000]]);
    a('20/02/2026', 'Alquiler', [['5.2.02', 100000, 0], ['1.1.02', 0, 100000]]);
    a('10/03/2026', 'Venta', [['1.1.02', 300000, 0], ['4.1.01', 0, 300000]]);
    a('25/03/2026', 'Alquiler', [['5.2.02', 100000, 0], ['1.1.02', 0, 100000]]);
    a('28/03/2026', 'Compra a crédito', [['1.1.05', 50000, 0], ['2.1.01', 0, 50000]]);
    buildTable();
  });
  const generar = async (cfg) => {
    await page.evaluate(() => document.getElementById('btnBalanceComp').click());
    await page.waitForFunction(() => !!document.getElementById('bcA'), null, { timeout: 15000 });
    await page.evaluate(c => { if (c.a) document.getElementById('bcA').value = c.a; if (c.modo) document.getElementById('bcModo').value = c.modo; if (c.per) document.getElementById('bcPer').value = c.per; }, cfg);
    const n = await page.evaluate(() => sheets.length);
    await boton('Generar');
    await page.waitForFunction(n => sheets.length > n, n, { timeout: 15000 });
    return page.evaluate(() => {
      const h = activeSheet, d = sheetData[h], out = [];
      for (let r = 1; r < 50; r++) { const nom = d['B' + r]; if (!nom) continue; out.push([d['A' + r] || '', nom, limpiaNum(computeValueEnHoja(h, 'C' + r)), limpiaNum(computeValueEnHoja(h, 'D' + r)), limpiaNum(computeValueEnHoja(h, 'E' + r)), String(computeValueEnHoja(h, 'F' + r))]); }
      return { h, a1: d.A1, filas: out };
    });
  };

  // 1) 31/03/2026 contra el mes anterior (28/02/2026), resultados del mes
  const R1 = await generar({});
  ver('título con las dos fechas', [R1.h, R1.a1], ['Comparativo', '📊 BALANCE COMPARATIVO — 31/03/2026 contra 28/02/2026']);
  const sin = f => f.filter(x => x[1] !== 'Cuenta').map(x => x.slice(0, 5));
  ver('saldos, resultados sin cerrar, cuadre en 0 y utilidad del mes', sin(R1.filas), [
    ['1.1.02', 'Bancos', '1300000', '1100000', '200000'], ['1.1.05', 'Inventario', '50000', '0', '50000'], ['', 'Total activos', '1350000', '1100000', '250000'],
    ['2.1.01', 'Proveedores (Cuentas por pagar)', '50000', '0', '50000'], ['', 'Total pasivos', '50000', '0', '50000'],
    ['3.1.01', 'Capital social', '1000000', '1000000', '0'], ['', 'Resultados acumulados sin cerrar', '300000', '100000', '200000'], ['', 'Total patrimonio', '1300000', '1100000', '200000'],
    ['', 'Activo − Pasivo − Patrimonio (debe dar 0)', '0', '0', '0'],
    ['4.1.01', 'Ventas', '300000', '200000', '100000'], ['', 'Total ingresos', '300000', '200000', '100000'], ['', 'Total costos', '0', '0', '0'],
    ['5.2.02', 'Alquiler', '100000', '100000', '0'], ['', 'Total gastos', '100000', '100000', '0'], ['', 'UTILIDAD (PÉRDIDA) DEL PERÍODO', '200000', '100000', '100000']]);
  ver('porcentaje de variación (bancos +18,2 %, utilidad +100 %, sin base = vacío) con formato de %', [R1.filas.find(x => x[1] === 'Bancos')[5].slice(0, 6), R1.filas.find(x => /UTILIDAD/.test(x[1]))[5], R1.filas.find(x => x[1] === 'Inventario')[5], await page.evaluate(() => sheetFormats.Comparativo.F5.numFormat)], ['0,1818', '1', '', { type: 'percent', decimals: 1 }]);

  // 2) Enero contra el cierre del año anterior, acumulado del año
  const R2 = await generar({ a: '2026-03-31', modo: 'cierre', per: 'anio' });
  ver('contra el 31/12/2025, con resultados acumulados del año', [R2.a1, R2.filas.find(x => x[1] === 'Ventas').slice(2, 5), R2.filas.find(x => /UTILIDAD/.test(x[1])).slice(2, 5), R2.filas.find(x => x[1] === 'Bancos').slice(2, 4)],
    ['📊 BALANCE COMPARATIVO — 31/03/2026 contra 31/12/2025', ['500000', '0', '500000'], ['300000', '0', '300000'], ['1300000', '1000000']]);
  const R3 = await generar({ a: '2026-01-31', modo: 'mes' });
  ver('enero contra diciembre del año anterior (antes daba "2026-00")', R3.a1, '📊 BALANCE COMPARATIVO — 31/01/2026 contra 31/12/2025');

  ver('sin alertas', alertas, []);
  ver('sin errores en la página', errores, []);
  await b.close();
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

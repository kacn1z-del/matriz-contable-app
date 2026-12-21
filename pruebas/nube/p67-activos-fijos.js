// Activos fijos: registro y asiento mensual de depreciación
// - la hoja Activos calcula la depreciación mensual con valor residual y para al terminar la vida útil;
// - el asiento del mes (Debe gasto / Haber depreciación acumulada) al último día del mes, sin duplicar;
// - los meses anteriores sin asiento se pueden registrar de una vez;
// - el último mes se ajusta para llegar justo al valor residual; opción "empieza el mes siguiente";
// - un mes cerrado no recibe el asiento; los activos dados de baja no se deprecian.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 700) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 300) + ')'));
}
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  const alertas = []; page.on('dialog', d => { if (d.type() === 'alert') alertas.push(d.message()); d.accept(); });
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.clock.install({ time: new Date(2026, 11, 21, 10, 0, 0) });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.clock.runFor(1500);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); crearSistemaContable(); buildTable(); });
  const boton = async (texto) => {
    await page.waitForFunction(t => [...document.querySelectorAll('#mcrPanelFoot button')].some(x => x.textContent.indexOf(t) !== -1), texto, { timeout: 15000 });
    await page.evaluate(t => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent.indexOf(t) !== -1).click(), texto);
  };
  const abrir = async (mes) => {
    await page.evaluate(() => document.getElementById('btnActivosFijos').click());
    await page.waitForFunction(() => !!document.getElementById('afMes'), null, { timeout: 15000 });
    if (mes) await page.evaluate(m => { const s = document.getElementById('afMes'); s.value = m; s.dispatchEvent(new Event('change')); }, mes);
  };
  const asientos = () => page.evaluate(() => { const d = sheetData.Diario, out = []; for (let r = 4; r < 80; r++) if (/^Depreciación/.test(d['E' + r] || '')) out.push([d['A' + r], d['C' + r], d['F' + r] || '', d['G' + r] || '']); return out; });

  // 1) Sin hoja: la crea
  await page.evaluate(() => document.getElementById('btnActivosFijos').click());
  await boton('Crear la hoja Activos');
  ver('crea la hoja Activos con sus columnas', await page.evaluate(() => [activeSheet, ['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1', 'I1', 'J1', 'K1'].map(k => sheetData.Activos[k])]),
    ['Activos', ['Activo', 'Cuenta del activo', 'Valor de compra', 'Fecha de compra', 'Vida útil (años)', 'Valor residual', 'Depreciación mensual', 'Meses depreciados (a hoy)', 'Depreciación acumulada', 'Valor en libros', 'Estado']]);
  await page.evaluate(() => {
    const d = sheetData.Activos;
    [['Computadora', '1.2.01', '2500000', '15/01/2026', '4', '100000'], ['Vehículo', '1.2.01', '15000000', '20/02/2026', '5', ''], ['Celular', '1.2.01', '600000', '01/01/2025', '1', ''], ['(BAJA) Impresora', '1.2.01', '300000', '01/01/2026', '3', '']]
      .forEach((f, i) => f.forEach((v, c) => { d[cellId(i + 1, c)] = v; }));
    buildTable();
  });
  const num = k => page.evaluate(k => limpiaNum(computeValueEnHoja('Activos', k)), k);
  ver('la hoja calcula mensual, meses, acumulada, valor en libros y estado (a diciembre 2026)', [await num('G2'), await num('H2'), await num('I2'), await num('J2'), await num('G3'), await num('I3'), await num('H4'), await num('I4'), await page.evaluate(() => [computeValueEnHoja('Activos', 'K2'), computeValueEnHoja('Activos', 'K4')])],
    ['50000', '12', '600000', '1900000', '250000', '2750000', '12', '600000', ['En uso', 'Totalmente depreciado']]);

  // 2) Asiento de marzo 2026
  await abrir('2026-03');
  ver('marzo: computadora 50 000 + vehículo 250 000; el celular ya terminó y la impresora está de baja', await page.evaluate(() => [[...document.querySelectorAll('#afDetalle tbody tr')].map(tr => (tr.cells[0].textContent + ':' + tr.cells[3].textContent).replace(/\s/g, ' ')), document.getElementById('afTotal').textContent.replace(/\s/g, ' ')]),
    [['Computadora:50 000', 'Vehículo:250 000', 'Celular:—'], 'Depreciación del mes: ₡300 000 · Debe 5.2.04 / Haber 1.2.02 al 31/03/2026']);
  ver('ofrece los 14 meses anteriores sin asiento (12 del celular en 2025, enero y febrero 2026)', await page.evaluate(() => document.getElementById('afPendTxt').textContent.replace(/\s/g, ' ')), 'Registrar también 14 mes(es) anterior(es) sin asiento (₡950 000)');
  await page.evaluate(() => { document.getElementById('afPend').checked = false; });
  await boton('Registrar asiento');
  await page.waitForFunction(() => /asiento\(s\) de depreciación/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  ver('registra solo marzo, al 31/03/2026', await asientos(), [['31/03/2026', '5.2.04', '300000', ''], ['31/03/2026', '1.2.02', '', '300000']]);

  // 3) Otra vez marzo: ya está; registrar los pendientes
  await abrir('2026-03');
  ver('marzo ya registrado no se duplica', await page.evaluate(() => document.getElementById('afTotal').textContent), '✅ El asiento de depreciación de este mes ya está en el Diario.');
  await boton('Registrar asiento');
  await page.waitForFunction(() => /14 asiento\(s\) de depreciación registrados/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  const todos = await asientos();
  ver('registra los 14 meses pendientes (28 líneas más) y el total cuadra', [todos.length, todos.filter(x => x[1] === '5.2.04').reduce((s, x) => s + +x[2], 0)], [30, 1250000]);
  ver('el celular: 12 meses de 50 000 en 2025', todos.filter(x => /\/2025$/.test(x[0]) && x[1] === '5.2.04').map(x => x[2]), Array(12).fill('50000'));

  // 4) Último mes ajustado, "mes siguiente" y mes cerrado
  ver('vida de 3 meses y 1 000 de base: 333,33 + 333,34 + 333,33 y nada después', await page.evaluate(() => { const a = { costo: 1000, residual: 0, vida: 0.25, compra: new Date(2026, 0, 10) }; return ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04'].map(m => depreciacionDelMes(a, m)); }), [0, 333.33, 333.34, 333.33, 0]);
  ver('"empieza el mes siguiente" corre un mes', await page.evaluate(() => { const a = { costo: 2500000, residual: 100000, vida: 4, compra: new Date(2026, 0, 15) }; return [depreciacionDelMes(a, '2026-01', true), depreciacionDelMes(a, '2026-02', true), depreciacionDelMes(a, '2029-12', false), depreciacionDelMes(a, '2029-12', true), depreciacionDelMes(a, '2030-01', true)]; }), [0, 50000, 50000, 50000, 50000]);
  await page.evaluate(() => { cerrarMes('2026-04', true); });
  await abrir('2026-04');
  await boton('Registrar asiento');
  await page.waitForFunction(() => /asiento\(s\) de depreciación/.test(document.getElementById('saveStatus').textContent) && /2026-04/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  ver('abril cerrado: no se registra y lo dice', await page.evaluate(() => document.getElementById('saveStatus').textContent), '🏗 0 asiento(s) de depreciación registrados · ⚠ no se pudo: 2026-04 (mes cerrado)');
  ver('las cuentas elegidas quedan guardadas con el libro', await page.evaluate(() => opcionesLibro.activosFijos), { gasto: '5.2.04', acumulada: '1.2.02', desdeSiguiente: false });

  ver('sin alertas', alertas, []);
  ver('sin errores en la página', errores, []);
  await b.close();
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

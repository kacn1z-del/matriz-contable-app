// Flujo de caja proyectado por semanas (hoy = lunes 20/04/2026):
// - saldo inicial de Caja y Bancos; cobros abiertos de Clientes (o la hoja CuentasPorCobrar) + plazo;
// - pagos abiertos a Proveedores + plazo, lo vencido en la primera semana;
// - lo que se repite cada mes en Bancos (alquiler el 5, planilla a fin de mes) y las facturas recurrentes;
// - hoja con fórmulas, detalle, gráfico y aviso de la primera semana en negativo.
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
  await page.clock.install({ time: new Date(2026, 3, 20, 9, 0, 0) });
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
    const a = (f, d, L) => escribirAsientoEnDiario(f, d, L.map(x => ({ codigo: x[0], debe: x[1], haber: x[2] })), 'p68-' + f + d);
    a('01/01/2026', 'Aporte de capital', [['1.1.02', 5000000, 0], ['3.1.01', 0, 5000000]]);
    a('10/04/2026', 'Factura 501 Cliente Alfa', [['1.1.03', 300000, 0], ['4.1.01', 0, 300000]]);
    a('01/02/2026', 'Factura 410 Cliente Beta', [['1.1.03', 50000, 0], ['4.1.01', 0, 50000]]);
    a('15/04/2026', 'Abono de clientes', [['1.1.02', 100000, 0], ['1.1.03', 0, 100000]]);
    a('05/03/2026', 'Compra a Distribuidora Sur', [['1.1.05', 400000, 0], ['2.1.01', 0, 400000]]);
    a('18/04/2026', 'Compra a Ferretería Norte', [['1.1.05', 150000, 0], ['2.1.01', 0, 150000]]);
    ['05/02/2026', '05/03/2026', '06/04/2026'].forEach(f => a(f, 'Alquiler local', [['5.2.02', 350000, 0], ['1.1.02', 0, 350000]]));
    ['30/01/2026', '27/02/2026', '30/03/2026'].forEach(f => a(f, 'Planilla', [['5.2.01', 600000, 0], ['1.1.02', 0, 600000]]));
    buildTable();
  });

  // 1) Proyectar 12 semanas
  await page.evaluate(() => document.getElementById('btnFlujoCajaProyectado').click());
  await page.waitForFunction(() => !!document.getElementById('fpSem'), null, { timeout: 15000 });
  await boton('Proyectar');
  await page.waitForFunction(() => /Saldo negativo a la vista/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 15000 });
  const hoja = () => page.evaluate(() => {
    const n = 'Flujo proyectado', v = k => limpiaNum(computeValueEnHoja(n, k)), out = { saldo: v('B3'), semanas: [], detalle: [] }, d = sheetData[n];
    for (let r = 6; r < 18; r++) out.semanas.push([d['A' + r], d['B' + r], v('D' + r), v('E' + r), v('F' + r), v('G' + r), v('I' + r), computeValueEnHoja(n, 'J' + r)]);
    for (let r = 20; r < 60; r++) if (/\/2026$/.test(d['A' + r] || '')) out.detalle.push([d['A' + r], d['B' + r], d['C' + r], d['D' + r]]);
    return out;
  });
  const h1 = await hoja();
  ver('saldo inicial de Caja y Bancos al 20/04/2026', h1.saldo, '2250000');
  ver('saldos por semana: pago vencido, planilla, alquiler, cobro… y negativo en la semana 11', h1.semanas.map(x => x[6]), ['1850000', '1250000', '1150000', '1150000', '1000000', '400000', '50000', '50000', '50000', '50000', '-900000', '-900000']);
  ver('semana 1: el pago vencido a la Distribuidora Sur', h1.semanas[0].slice(0, 7), ['Semana 1', '20/04/2026', '0', '400000', '0', '0', '1850000']);
  ver('la semana 11 avisa', [h1.semanas[10][7], h1.semanas[9][7]], ['⚠ Saldo negativo', '']);
  ver('detalle: cobro FIFO (250 000 de la factura 501), pagos, alquiler el 5 y planilla a fin de mes', h1.detalle, [
    ['20/04/2026', 'Pago', 'Compra a Distribuidora Sur (vencida el 04/04/2026)', '-400000'],
    ['30/04/2026', 'Salida que se repite', 'Planilla', '-600000'],
    ['05/05/2026', 'Salida que se repite', 'Alquiler local', '-350000'],
    ['10/05/2026', 'Cobro', 'Factura 501 Cliente Alfa', '250000'],
    ['18/05/2026', 'Pago', 'Compra a Ferretería Norte', '-150000'],
    ['30/05/2026', 'Salida que se repite', 'Planilla', '-600000'],
    ['05/06/2026', 'Salida que se repite', 'Alquiler local', '-350000'],
    ['30/06/2026', 'Salida que se repite', 'Planilla', '-600000'],
    ['05/07/2026', 'Salida que se repite', 'Alquiler local', '-350000']]);
  ver('aviso en la barra y en la ventana', [await page.evaluate(() => document.getElementById('saveStatus').textContent.replace(/\s/g, ' ')), /semana 11/.test(await page.evaluate(() => document.getElementById('mcrPanelBody').textContent))], ['⚠ El saldo se va a negativo en la semana 11 (del 29/06/2026): ₡-900 000', true]);
  ver('gráfico del saldo por semana', await page.evaluate(() => (sheetGraficos['Flujo proyectado'] || []).map(g => [g.tipo, g.estatico.labels.length, g.estatico.values[10]])), [['line', 12, -900000]]);
  await boton('Entendido');
  // Cambiar un monto en la hoja recalcula el saldo
  await page.evaluate(() => { sheetData['Flujo proyectado'].D15 = '1000000'; });
  ver('al escribir un cobro en la semana 10 se recalculan los saldos', await page.evaluate(() => [limpiaNum(computeValueEnHoja('Flujo proyectado', 'I16')), computeValueEnHoja('Flujo proyectado', 'J16')]), ['100000', '']);

  // 2) Con la hoja CuentasPorCobrar, facturas recurrentes, 8 semanas y sin lo vencido
  await page.evaluate(() => {
    const n = crearHojaDestino('CuentasPorCobrar'), d = sheetData[n];
    ['Cliente', 'Cédula', 'Factura', 'Emisión', 'Vence', 'Total (₡)', 'Cobrado/acreditado (₡)', 'Saldo (₡)'].forEach((h, c) => { d[cellId(11, c)] = h; });
    [['Cliente Gamma', '3101', '777', '01/04/2026', '15/05/2026', '80000', '0', '80000']].forEach((f, i) => f.forEach((v, c) => { d[cellId(12 + i, c)] = v; }));
    facturasRecurrentes = [{ id: 'r1', nombre: 'Iguala mensual', dia: 1, lineas: [{ cantidad: 1, precio: 100000, iva: 13 }] }];
  });
  await page.evaluate(() => document.getElementById('btnFlujoCajaProyectado').click());
  await page.waitForFunction(() => !!document.getElementById('fpSem'), null, { timeout: 15000 });
  await page.evaluate(() => { document.getElementById('fpSem').value = '8'; document.getElementById('fpVenc').checked = false; });
  await boton('Proyectar');
  await page.waitForFunction(() => /^💧 Flujo proyectado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  const h2 = await page.evaluate(() => { const n = 'Flujo proyectado', d = sheetData[n], out = []; for (let r = 16; r < 40; r++) if (d['A' + r] && /\/2026$/.test(d['A' + r])) out.push([d['A' + r], d['B' + r], d['C' + r], d['D' + r]]); return [d.A1, /hoja CuentasPorCobrar/.test(d.A2), out]; });
  ver('8 semanas: cobro de la hoja CuentasPorCobrar, iguala el día 1, sin el pago vencido', h2, ['💧 FLUJO DE CAJA PROYECTADO — 8 semanas desde el 20/04/2026', true, [
    ['30/04/2026', 'Salida que se repite', 'Planilla', '-600000'],
    ['01/05/2026', 'Entrada que se repite', 'Factura recurrente: Iguala mensual', '113000'],
    ['05/05/2026', 'Salida que se repite', 'Alquiler local', '-350000'],
    ['15/05/2026', 'Cobro', 'Cliente Gamma · factura 777', '80000'],
    ['18/05/2026', 'Pago', 'Compra a Ferretería Norte', '-150000'],
    ['30/05/2026', 'Salida que se repite', 'Planilla', '-600000'],
    ['01/06/2026', 'Entrada que se repite', 'Factura recurrente: Iguala mensual', '113000'],
    ['05/06/2026', 'Salida que se repite', 'Alquiler local', '-350000']]]);
  ver('las opciones quedan guardadas con el libro', await page.evaluate(() => opcionesLibro.flujoProyectado), { semanas: 8, plazoCobro: 30, plazoPago: 30, vencidas: false, recurrentes: true });

  ver('sin alertas', alertas, []);
  ver('sin errores en la página', errores, []);
  await b.close();
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

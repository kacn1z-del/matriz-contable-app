// 📊 Razones financieras con semáforo, calculadas con el Diario y el Catálogo.
// Diario de ejemplo con los resultados calculados a mano.
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(real)).slice(0, 900) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 400) + ')'));
}
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 900 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); const d = document.getElementById('dlgPro'); if (d) d.classList.remove('ver'); });

  await page.evaluate(() => abrirRatios());
  ver('sin Diario: lo dice', await page.evaluate(() => /hace falta el Diario: creá los 📚 Libros contables/.test(document.body.innerText)), true);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); const d = document.getElementById('dlgPro'); if (d) d.classList.remove('ver'); });
  await page.evaluate(() => crearSistemaContable());
  await page.evaluate(() => abrirRatios());
  ver('Diario vacío: lo dice', await page.evaluate(() => /El Diario está vacío/.test(document.getElementById('mcrPanelBody').innerText)), true);

  await page.evaluate(() => {
    const filas = [
      ['01/01/2026', 1, '1.1.01', 1000000, 0], ['01/01/2026', 1, '3.1.01', 0, 1000000],
      ['10/01/2026', 2, '1.1.05', 400000, 0], ['10/01/2026', 2, '2.1.01', 0, 400000],
      ['15/02/2026', 3, '1.1.03', 600000, 0], ['15/02/2026', 3, '4.1.01', 0, 600000],
      ['15/02/2026', 4, '5.1.01', 300000, 0], ['15/02/2026', 4, '1.1.05', 0, 300000],
      ['31/03/2026', 5, '5.2.01', 100000, 0], ['31/03/2026', 5, '1.1.01', 0, 100000],
      ['01/04/2026', 6, '1.2.01', 500000, 0], ['01/04/2026', 6, '2.2.01', 0, 500000],
      ['30/06/2026', 7, '5.2.05', 20000, 0], ['30/06/2026', 7, '1.1.01', 0, 20000],
    ];
    const d = sheetData.Diario;
    filas.forEach((f, i) => { const r = 3 + i; d[cellId(r, 0)] = f[0]; d[cellId(r, 1)] = String(f[1]); d[cellId(r, 2)] = f[2]; d[cellId(r, 5)] = f[3] ? String(f[3]) : ''; d[cellId(r, 6)] = f[4] ? String(f[4]) : ''; });
  });
  const r = await page.evaluate(() => { const x = calcularRazonesFinancieras(); const o = {}; x.grupos.forEach(g => g.items.forEach(it => { o[it.clave] = [it.valor === null ? null : Math.round(it.valor * 10000) / 10000, it.semaforo]; })); return { o, D: { activo: x.datos.activo, ac: x.datos.activoCorriente, pasivo: x.datos.pasivo, pc: x.datos.pasivoCorriente, pat: x.datos.patrimonioTotal, un: x.datos.utilidadNeta, dias: x.datos.dias } }; });
  ver('totales del Diario', r.D, { activo: 2080000, ac: 1580000, pasivo: 900000, pc: 400000, pat: 1180000, un: 180000, dias: 181 });
  ver('razón corriente 3,95 🟢', r.o.corriente, [3.95, 'verde']);
  ver('prueba ácida 3,7 🟢', r.o.acida, [3.7, 'verde']);
  ver('razón de efectivo 2,2 🟢', r.o.efectivo, [2.2, 'verde']);
  ver('capital de trabajo ₡1 180 000 🟢', r.o.capital, [1180000, 'verde']);
  ver('endeudamiento 43,27 % 🟢', r.o.endeudamiento, [0.4327, 'verde']);
  ver('pasivo/patrimonio 0,76 🟢', r.o.pasivoPatrimonio, [0.7627, 'verde']);
  ver('cobertura de intereses 10 🟢', r.o.cobertura, [10, 'verde']);
  ver('margen bruto 50 % 🟢', r.o.margenBruto, [0.5, 'verde']);
  ver('margen operativo 33,3 % 🟢', r.o.margenOperativo, [0.3333, 'verde']);
  ver('margen neto 30 % 🟢', r.o.margenNeto, [0.3, 'verde']);
  ver('ROA 8,65 % 🟢', r.o.roa, [0.0865, 'verde']);
  ver('ROE 15,25 % 🟢', r.o.roe, [0.1525, 'verde']);
  ver('días de cobro 181 🔴', r.o.diasCobro, [181, 'rojo']);
  ver('días de inventario 60,3 🟡', r.o.diasInventario, [60.3333, 'amarillo']);
  ver('días de pago 241,3 🟢 (más que los de cobro)', r.o.diasPago, [241.3333, 'verde']);

  await page.evaluate(() => abrirRatios());
  ver('panel: resumen del semáforo', await page.evaluate(() => document.querySelector('.rzResumen').innerText.replace(/\s+/g, ' ')), '🟢 13 bien 🟡 1 a vigilar 🔴 1 con problemas');
  ver('panel: 16 tarjetas en 4 grupos', await page.evaluate(() => [document.querySelectorAll('.rzTarjeta').length, document.querySelectorAll('.rzGrupo').length]), [16, 4]);
  ver('panel: la tarjeta de días de cobro está en rojo', await page.evaluate(() => document.querySelector('.rzTarjeta[data-razon="diasCobro"]').className), 'rzTarjeta rojo');
  ver('panel: formato de los valores', await page.evaluate(() => ['corriente', 'endeudamiento', 'capital', 'diasCobro'].map(k => document.querySelector('.rzTarjeta[data-razon="' + k + '"] b').textContent)), ['3,95', '43,3 %', await page.evaluate(() => '₡' + fmtNum(1180000)), '181 días']);
  ver('panel: el balance cuadra (sin aviso)', await page.evaluate(() => /no cuadra/.test(document.getElementById('mcrPanelBody').innerText)), false);
  // Cambiar los días del período
  await page.evaluate(() => { const i = document.getElementById('rzDias'); i.value = '365'; i.onchange(); });
  ver('con 365 días, los días de cobro cambian', await page.evaluate(() => document.querySelector('.rzTarjeta[data-razon="diasCobro"] b').textContent), '365 días');
  await page.evaluate(() => { const i = document.getElementById('rzDias'); i.value = ''; i.onchange(); });

  // Hoja Razones
  await page.evaluate(() => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => /Crear hoja Razones/.test(x.textContent)).click());
  const hoja = await page.evaluate(() => ({ activa: activeSheet, a1: sheetData.Razones && sheetData.Razones.A1, fila: (() => { for (let r = 4; r < 40; r++) if (sheetData.Razones[cellId(r, 0)] === 'Razón corriente') return [sheetData.Razones[cellId(r, 1)], sheetData.Razones[cellId(r, 2)]]; })() }));
  ver('crea la hoja Razones con valores y estado', hoja, { activa: 'Razones', a1: '📊 RAZONES FINANCIERAS', fila: [3.95, '🟢 Bien'] });

  // Asiento que no cuadra: avisa
  await page.evaluate(() => { sheetData.Diario[cellId(20, 0)] = '30/06/2026'; sheetData.Diario[cellId(20, 2)] = '1.1.01'; sheetData.Diario[cellId(20, 5)] = '5000'; abrirRatios(); });
  ver('si el Diario no cuadra, avisa', await page.evaluate(() => /El balance no cuadra \(diferencia ₡5/.test(document.getElementById('mcrPanelBody').innerText)), true);
  ver('el botón se llama "Razones financieras"', await page.evaluate(() => document.getElementById('btnRatios').textContent), '📊 Razones financieras');

  ver('sin errores de la página', errores, []);
  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

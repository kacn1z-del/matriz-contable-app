// Bitácora del Diario: asientos agregados, ediciones de celdas, líneas borradas, cierre y reapertura
// de un mes con motivo obligatorio; se guarda con el libro y se pasa a una hoja.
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
  await page.clock.install({ time: new Date(2026, 3, 10, 9, 30, 0) });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.clock.runFor(1500);
  const boton = async (texto) => {
    await page.waitForFunction(t => [...document.querySelectorAll('#mcrPanelFoot button')].some(x => x.textContent.indexOf(t) !== -1), texto, { timeout: 15000 });
    await page.evaluate(t => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent.indexOf(t) !== -1).click(), texto);
  };
  const bit = () => page.evaluate(() => { revisarBitacoraDiario(); return (opcionesLibro.bitacora || []).map(e => [e.tipo, e.asiento || e.mes || '', e.filas || '', (e.detalle || '').replace(/\s/g, ' '), e.motivo || '', e.quien]); });
  await page.evaluate(() => {
    document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show'));
    crearSistemaContable(); autoSave();
  });
  await page.clock.runFor(1000);
  ver('crear el sistema contable no anota nada', await bit(), []);

  // 1) Asientos agregados (por una herramienta y a mano)
  await page.evaluate(() => {
    escribirAsientoEnDiario('05/03/2026', 'Venta de contado', [{ codigo: '1.1.02', debe: 113000 }, { codigo: '4.1.01', haber: 100000 }, { codigo: '2.1.02', haber: 13000 }], 'p71-a');
    escribirAsientoEnDiario('20/03/2026', 'Alquiler marzo', [{ codigo: '5.2.02', debe: 350000 }, { codigo: '1.1.02', haber: 350000 }], 'p71-b');
    autoSave();
  });
  await page.clock.runFor(1000);
  const b1 = await bit();
  ver('dos asientos agregados', b1.map(x => x.slice(0, 4)), [
    ['asiento', '1', 'filas 4 a 6', 'Asiento agregado · 05/03/2026 · Venta de contado · 3 línea(s) · ₡113 000'],
    ['asiento', '2', 'filas 7 a 8', 'Asiento agregado · 20/03/2026 · Alquiler marzo · 2 línea(s) · ₡350 000']]);
  ver('sin sesión queda "Este dispositivo"', b1[0][5], 'Este dispositivo');

  // 2) Edición de una celda (como lo hace el usuario: commitCell)
  await page.evaluate(() => {
    activeSheet = 'Diario'; buildTable();
    const el = document.getElementById('cell_F7'); el.textContent = '360000'; el.dataset.editado = '1'; commitCell(el);
    const el2 = document.getElementById('cell_G8'); el2.textContent = '360000'; el2.dataset.editado = '1'; commitCell(el2);
  });
  await page.clock.runFor(1000);
  const b2 = (await bit()).slice(2);
  ver('la edición del asiento 2 queda con el antes y el después', b2.map(x => x.slice(0, 4)), [['edicion', '2', 'filas 7 a 8', 'F7 (debe): 350 000 → 360 000; G8 (haber): 350 000 → 360 000']]);

  // 3) Borrar las líneas del asiento 1
  await page.evaluate(() => { const d = sheetData.Diario; for (let r = 4; r <= 6; r++) 'ABCEFG'.split('').forEach(c => delete d[c + r]); autoSave(); });
  await page.clock.runFor(1000);
  ver('borrado del asiento 1', (await bit()).slice(3).map(x => x.slice(0, 4)), [['borrado', '1', 'filas 4 a 6', 'Líneas borradas · 05/03/2026 · Venta de contado · 3 línea(s) · ₡113 000']]);

  // 4) Cerrar marzo y reabrirlo con motivo
  await page.evaluate(() => abrirCierreMensual('2026-03'));
  await boton('Cerrar mes');
  await page.clock.runFor(500);
  await page.evaluate(() => abrirCierreMensual('2026-03'));
  await boton('Reabrir mes');
  await page.waitForFunction(() => !!document.getElementById('cmMotivo'), null, { timeout: 15000 });
  await boton('Reabrir mes');
  ver('sin motivo no se reabre', [alertas.splice(0).pop(), await page.evaluate(() => !!mesesCerrados()['2026-03'])], ['Escribí el motivo para reabrir el mes.', true]);
  await page.evaluate(() => { document.getElementById('cmMotivo').value = 'Corregir el alquiler de marzo'; });
  await boton('Reabrir mes');
  await page.clock.runFor(500);
  ver('con motivo se reabre', await page.evaluate(() => [!!mesesCerrados()['2026-03'], document.getElementById('saveStatus').textContent]), [false, '🔓 Mes 2026-03 reabierto: Corregir el alquiler de marzo']);
  ver('cierre y reapertura en la bitácora', (await bit()).slice(4).map(x => x.slice(0, 5)), [['cierre', '2026-03', '', '', ''], ['reapertura', '2026-03', '', '', 'Corregir el alquiler de marzo']]);

  // 5) Panel, filtro y pasar a hoja
  await page.evaluate(() => document.getElementById('btnBitacora').click());
  await page.waitForFunction(() => document.querySelectorAll('.btFila').length > 0, null, { timeout: 15000 });
  ver('el panel muestra lo más nuevo primero', await page.evaluate(() => [...document.querySelectorAll('.btFila')].map(x => x.firstChild.firstChild.textContent)), ['🔓 Reapertura de mes 2026-03', '🔒 Cierre de mes 2026-03', '🗑 Borrado #1', '✏️ Edición #2', '➕ Asiento #2', '➕ Asiento #1']);
  await page.evaluate(() => { const s = document.getElementById('btFiltro'); s.value = 'meses'; s.dispatchEvent(new Event('change')); });
  ver('filtro de cierres y reaperturas', await page.evaluate(() => document.querySelectorAll('.btFila').length), 2);
  await page.evaluate(() => { const s = document.getElementById('btFiltro'); s.value = ''; s.dispatchEvent(new Event('change')); const i = document.getElementById('btBuscar'); i.value = 'alquiler'; i.dispatchEvent(new Event('input')); });
  ver('buscar "alquiler" (asiento 2 y el motivo)', await page.evaluate(() => document.querySelectorAll('.btFila').length), 2);
  await boton('Pasar a una hoja');
  await page.waitForFunction(() => activeSheet === 'Bitácora', null, { timeout: 15000 });
  ver('hoja Bitácora', await page.evaluate(() => { const d = sheetData['Bitácora']; return [d.A3, d.C4, d.D4, d.G4, d.C5, d.A4]; }), ['Fecha y hora', 'Reapertura de mes', '2026-03', 'Corregir el alquiler de marzo', 'Asiento', '10/04/2026 09:30']);
  ver('crear la hoja no ensucia la bitácora', (await bit()).length, 6);

  // 6) Abrir otro libro: no se anota el libro entero como cambio
  await page.evaluate(() => { const o = JSON.parse(JSON.stringify(opcionesLibro)); opcionesLibro = o; sheetData.Diario.E20 = 'cargado de otro libro'; revisarBitacoraDiario(); });
  ver('al cambiar de libro se toma una foto nueva sin anotar', (await bit()).length, 6);

  ver('sin alertas', alertas, []);
  ver('sin errores en la página', errores, []);
  await b.close();
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

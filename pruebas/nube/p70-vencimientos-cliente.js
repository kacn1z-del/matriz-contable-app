// Vencimientos por cliente (hoy = jueves 13/08/2026):
// - las fechas en fin de semana o feriado pasan al siguiente día hábil (IVA del sáb 15/08 → lun 17/08, que no es feriado;
//   el 15/08 es feriado y sábado);
// - "Presentada" esconde esa fecha y muestra la siguiente; lo vencido sin presentar se ve como VENCIDA;
// - régimen simplificado cambia D-104 mensual por D-105 trimestral; fechas propias del cliente; todo se guarda con el libro;
// - los avisos no repiten lo presentado.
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
  await page.clock.install({ time: new Date(2026, 7, 13, 9, 0, 0) });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.clock.runFor(1500);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));
  const boton = async (texto) => {
    await page.waitForFunction(t => [...document.querySelectorAll('#mcrPanelFoot button')].some(x => x.textContent.indexOf(t) !== -1), texto, { timeout: 15000 });
    await page.evaluate(t => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent.indexOf(t) !== -1).click(), texto);
  };
  const lista = () => page.evaluate(() => [...document.querySelectorAll('.vnFila')].map(f => [f.firstChild.firstChild.textContent, f.children[1].firstChild.textContent, f.children[1].lastChild.textContent.replace(/ · Declaración.*| · Usá.*| · 30 jun.*| · Del trim.*| · Agregada.*/, '')]));
  const abrir = async () => { await page.evaluate(() => document.getElementById('btnVencimientos').click()); await page.waitForFunction(() => document.querySelectorAll('.vnFila').length > 0, null, { timeout: 15000 }); await page.clock.runFor(50); };

  await abrir();
  ver('sin tocar nada: el perfil no se guarda en el libro', await page.evaluate(() => opcionesLibro.vencPerfil && opcionesLibro.vencPerfil.regimen), 'tradicional');
  const l1 = await lista();
  ver('próximos vencimientos con días hábiles (el último mes sin marcar sale VENCIDA)', l1, [
    ['VENCIDA', 'IVA (D-104) mensual', 'miércoles 15/07/2026'],
    ['VENCIDA', 'Cierre del mes anterior (revisión contable)', 'lunes 03/08/2026'],
    ['VENCIDA', 'Planilla CCSS mensual', 'miércoles 05/08/2026'],
    ['4', 'IVA (D-104) mensual', 'lunes 17/08/2026 · se corrió del sábado 15/08/2026 (fin de semana)'],
    ['21', 'Cierre del mes anterior (revisión contable)', 'jueves 03/09/2026'],
    ['25', 'Planilla CCSS mensual', 'lunes 07/09/2026 · se corrió del sábado 05/09/2026 (fin de semana)'],
    ['48', 'Pago parcial de renta', 'miércoles 30/09/2026'],
    ['200', 'D-151 (Declaración informativa) anual', 'lunes 01/03/2027 · se corrió del domingo 28/02/2027 (fin de semana)'],
    ['214', 'Renta / D-101 anual', 'lunes 15/03/2027']]);
  ver('resumen con vencidas', await page.evaluate(() => document.getElementById('vnResumen').textContent), 'Régimen tradicional · 9 pendiente(s) · ⚠ 3 vencida(s) sin presentar');

  // Marcar presentadas: la planilla de agosto y el IVA de agosto
  for (const c of ['planilla|2026-08-05', 'iva|2026-08-15']) {
    await page.evaluate(c => { const x = document.querySelector('.vnPres[data-clave="' + c + '"]'); x.checked = true; x.dispatchEvent(new Event('change')); }, c);
    await page.clock.runFor(50);
  }
  const l2 = await lista();
  ver('lo presentado queda con ✅ y aparece el siguiente (el 15/09 es feriado)', l2.filter(x => /Planilla|IVA/.test(x[1])), [
    ['VENCIDA', 'IVA (D-104) mensual', 'miércoles 15/07/2026'],
    ['✅', 'Planilla CCSS mensual', 'miércoles 05/08/2026 · presentada el 13/08/2026'],
    ['✅', 'IVA (D-104) mensual', 'lunes 17/08/2026 · se corrió del sábado 15/08/2026 (fin de semana) · presentada el 13/08/2026'],
    ['25', 'Planilla CCSS mensual', 'lunes 07/09/2026 · se corrió del sábado 05/09/2026 (fin de semana)'],
    ['34', 'IVA (D-104) mensual', 'miércoles 16/09/2026 · se corrió del martes 15/09/2026 (feriado)']]);
  ver('las marcas se guardan con el libro', await page.evaluate(() => opcionesLibro.vencPerfil.presentadas), { 'planilla|2026-08-05': '2026-08-13', 'iva|2026-08-15': '2026-08-13' });
  ver('avisos: sin lo presentado, sin lo vencido y sin el cierre', await page.evaluate(() => vencimientosCR().map(v => v.id + ' ' + v.dias)), ['planilla 25', 'iva 34', 'parcial 48', 'd151 200', 'renta 214']);
  ver('modo contador usa las fechas generales (IVA de agosto pendiente)', await page.evaluate(() => vencimientosCR(null, true).slice(0, 2).map(v => v.id + ' ' + v.dias)), ['iva 4', 'planilla 25']);

  // Régimen simplificado + fecha propia
  await boton('Obligaciones');
  await page.waitForFunction(() => !!document.getElementById('obRegimen'), null, { timeout: 15000 });
  await page.evaluate(() => { const r = document.getElementById('obRegimen'); r.value = 'simplificado'; r.dispatchEvent(new Event('change')); document.getElementById('obNombre').value = 'Patente municipal'; document.getElementById('obDia').value = '10'; document.getElementById('obMes').value = '-1'; });
  ver('al pasar a simplificado se cambia IVA por D-105', await page.evaluate(() => [...document.querySelectorAll('.obSel:checked')].map(x => x.value)), ['cierre', 'planilla', 'd105', 'parcial', 'd151', 'renta']);
  await boton('Agregar fecha');
  await page.waitForFunction(() => document.querySelectorAll('.obBorrar').length === 1, null, { timeout: 15000 });
  await boton('Guardar');
  await page.waitForFunction(() => document.querySelectorAll('.vnFila').length > 0, null, { timeout: 15000 });
  await page.clock.runFor(50);
  const l3 = await lista();
  ver('simplificado: D-105 en octubre y la patente el 10 de cada mes', l3.filter(x => /D-105|Patente|IVA/.test(x[1])), [
    ['VENCIDA', 'Régimen simplificado (D-105) trimestral', 'miércoles 15/07/2026'],
    ['VENCIDA', 'Patente municipal', 'lunes 10/08/2026'],
    ['28', 'Patente municipal', 'jueves 10/09/2026'],
    ['63', 'Régimen simplificado (D-105) trimestral', 'jueves 15/10/2026']]);
  ver('el perfil queda en el libro', await page.evaluate(() => { const p = opcionesLibro.vencPerfil; return [p.regimen, p.activas.iva, p.activas.d105, p.propias.map(x => [x.nombre, x.dia, x.mes])]; }), ['simplificado', false, true, [['Patente municipal', 10, -1]]]);

  ver('sin alertas', alertas, []);
  ver('sin errores en la página', errores, []);
  await b.close();
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

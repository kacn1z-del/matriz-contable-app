// La ventana de planes solo ofrece los planes que ya están creados en PayPal (api/paypal-config).
// El servidor está simulado.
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
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  let planes = null, pedidos = 0;
  await page.route(/^https?:/, r => {
    if (r.request().url() === 'https://matriz-contable-app.vercel.app/api/paypal-config') {
      pedidos++;
      if (!planes) return r.abort();
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ clientId: 'x', planes: planes.map(c => ({ clave: c })) }) });
    }
    return r.abort();
  });
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); const d = document.getElementById('dlgPro'); if (d) d.classList.remove('ver'); });
  const opciones = () => page.evaluate(() => [...document.querySelectorAll('#mcrPanelBody .plOpcion')].map(x => x.dataset.plan));

  await page.evaluate(() => { currentUser = { email: 'c@ejemplo.test', uid: 'cuentaCliente123', getIdToken: () => Promise.resolve('t') }; planActual = { estado: 'prueba', dias: 9, hasta: new Date(Date.now() + 9 * 86400000) }; abrirPlanes(); });
  await page.waitForTimeout(500);
  ver('sin respuesta del servidor: solo el mensual', await opciones(), ['mensual']);

  planes = ['mensual'];
  await page.evaluate(() => { cerrarPanel(); abrirPlanes(); });
  await page.waitForTimeout(500);
  ver('hoy (solo mensual en PayPal): solo el mensual', await opciones(), ['mensual']);
  const n = pedidos;
  await page.evaluate(() => { cerrarPanel(); abrirPlanes(); });
  await page.waitForTimeout(300);
  ver('no vuelve a preguntar cada vez', pedidos, n);

  // Cuando se creen los otros planes en PayPal
  await page.evaluate(() => { planesPaypal = null; });
  planes = ['mensual', 'anual', 'contador', 'contadorAnual'];
  await page.evaluate(() => { cerrarPanel(); abrirPlanes(); });
  await page.waitForFunction(() => document.querySelectorAll('#mcrPanelBody .plOpcion').length === 4, null, { timeout: 5000 }).catch(() => {});
  ver('con los 4 planes creados: los 4, y se repinta solo', await opciones(), ['mensual', 'anual', 'contador', 'contadorAnual']);
  await page.evaluate(() => { planesPaypal = ['mensual', 'contador']; cerrarPanel(); abrirPlanes(); });
  ver('con mensual y contador: esos dos', await opciones(), ['mensual', 'contador']);

  ver('sin errores de la página', errores, []);
  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

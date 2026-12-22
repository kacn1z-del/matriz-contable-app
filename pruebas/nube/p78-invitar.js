// "🎁 Invitá a un colega": enlace ?invita=, ventana para invitar y mes gratis en "Mis pagos".
// El servidor está simulado (no toca Firestore ni PayPal).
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
  const pedidos = []; let responder = () => ({});
  await page.route(/^https?:/, r => {
    if (r.request().url() === 'https://matriz-contable-app.vercel.app/api/mi-cuenta') {
      const c = JSON.parse(r.request().postData() || '{}'); pedidos.push(c);
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(responder(c)) });
    }
    return r.abort();
  });
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML + '?invita=abc234');
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  ver('guarda el código del enlace', await page.evaluate(() => localStorage.getItem('kcn_invita')), 'ABC234');
  ver('y lo quita de la dirección', await page.evaluate(() => /invita=/.test(location.search)), false);
  await page.waitForTimeout(3000);
  ver('sin cuenta: no llama al servidor todavía', pedidos.length, 0);
  ver('le da la bienvenida al invitado', /^🎁 Te invitó un colega\. Creá tu cuenta gratis/.test(await page.evaluate(() => (document.getElementById('dlgPro') || {}).innerText || '')), true);
  await page.evaluate(() => { const b = [...document.querySelectorAll('#dlgPro button')].find(x => /Entendido/.test(x.textContent)); if (b) b.click(); });

  // Al tener cuenta (plan cargado sin invitadoPor) se manda el código una vez
  responder = (c) => c.accion === 'usarInvitacion' ? { ok: true } : {};
  await page.evaluate(() => { currentUser = { email: 'nuevo@ejemplo.test', uid: 'cuentaNueva1234', getIdToken: () => Promise.resolve('token-de-prueba') }; aplicarInvitacionPendiente(); aplicarInvitacionPendiente(); });
  await page.waitForFunction(() => !localStorage.getItem('kcn_invita'));
  ver('manda el código una sola vez y lo borra', [pedidos.length, pedidos[0]], [1, { idToken: 'token-de-prueba', accion: 'usarInvitacion', codigo: 'ABC234' }]);
  await page.evaluate(() => aplicarInvitacionPendiente());
  await page.waitForTimeout(300);
  ver('no lo vuelve a mandar', pedidos.length, 1);

  // Si la cuenta todavía se está creando, lo guarda para después
  await page.evaluate(() => localStorage.setItem('kcn_invita', 'XYZ789'));
  responder = () => ({ ok: false, reintentar: true });
  await page.evaluate(() => aplicarInvitacionPendiente());
  await page.waitForFunction(() => !invitacionEnCurso);
  ver('si hay que reintentar, guarda el código', await page.evaluate(() => localStorage.getItem('kcn_invita')), 'XYZ789');
  responder = () => ({ ok: false, motivo: 'Las invitaciones son para cuentas nuevas.' });
  await page.evaluate(() => aplicarInvitacionPendiente());
  await page.waitForFunction(() => !localStorage.getItem('kcn_invita'));
  ver('si no aplica (cuenta vieja), lo borra', await page.evaluate(() => localStorage.getItem('kcn_invita')), null);

  // Ventana de planes con el bloque "Invitá a un colega"
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));
  responder = (c) => c.accion === 'invitacion' ? { codigo: 'QWE456', invitados: 3, pagaron: 1, mesesGratis: 1 } : {};
  await page.evaluate(() => { planActual = { estado: 'prueba', dias: 10, hasta: new Date(Date.now() + 10 * 86400000) }; abrirPlanes(); });
  ver('la ventana de planes ofrece invitar', await page.evaluate(() => !!document.querySelector('#mcrPanelBody [data-pl="invitar"]')), true);
  await page.click('#mcrPanelBody [data-pl="invitar"]');
  await page.waitForSelector('#invEnlace');
  ver('muestra el enlace con el código', await page.inputValue('#invEnlace'), 'https://kacn1z-del.github.io/matriz-contable-app/assets/hoja-matriz-contable.html?invita=QWE456');
  ver('muestra los números', await page.evaluate(() => [...document.querySelectorAll('.invNumeros b')].map(x => x.textContent)), ['3', '1', '1']);
  const abiertos = [];
  await page.exposeFunction('__abierto', (u) => abiertos.push(u));
  await page.evaluate(() => { window.open = (u) => { window.__abierto(u); return null; }; });
  await page.click('#invWhatsapp');
  await page.waitForTimeout(200);
  ver('WhatsApp lleva el mensaje con el enlace', /^https:\/\/wa\.me\/\?text=.*invita%3DQWE456/.test(abiertos[0] || ''), true);

  // "Mis pagos" con un mes gratis guardado
  responder = (c) => c.accion === 'pagos' ? { siempre: false, pagadoHasta: new Date(Date.now() + 20 * 86400000).toISOString(), mesesGratis: 1, suscripcion: { id: 'I-AAA', estado: 'ACTIVE', nombre: 'Pro mensual', precio: '$21 al mes', proximoCobro: new Date(Date.now() + 20 * 86400000).toISOString() }, pagos: [] } : {};
  await page.evaluate(() => abrirMisPagos());
  await page.waitForSelector('.mpDatos');
  const t = await page.evaluate(() => document.getElementById('mcrPanelBody').innerText.replace(/\s+/g, ' '));
  ver('"Mis pagos" dice que el próximo cobro se devuelve', /Tenés 1 mes gratis por invitar colegas: tu próximo cobro se te devuelve solos?\./.test(t), true);
  ver('"Mis pagos" tiene el botón para invitar', await page.evaluate(() => !!document.querySelector('[data-mp="invitar"]')), true);

  ver('sin errores de la página', errores, []);
  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

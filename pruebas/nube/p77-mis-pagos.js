// "💳 Mis pagos": plan, próximo cobro, pagos y cancelar con confirmación; y el enlace ?planes=1
// que trae el correo de fin de prueba. El servidor está simulado (no toca PayPal ni Firestore).
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(real)).slice(0, 900) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 400) + ')'));
}
const DIA = 86400000;
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  let respuesta = {}, pedidos = [];
  await page.route(/^https?:/, r => {
    if (r.request().url() === 'https://matriz-contable-app.vercel.app/api/mi-cuenta') {
      const cuerpo = JSON.parse(r.request().postData() || '{}'); pedidos.push(cuerpo);
      const d = typeof respuesta === 'function' ? respuesta(cuerpo) : respuesta;
      return r.fulfill({ status: d.__status || 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(d) });
    }
    return r.abort();
  });
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML + '?planes=1');
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  // ?planes=1: abre la ventana de planes cuando se sabe el plan (sin cuenta, a los 10 s como mucho)
  await page.waitForFunction(() => document.getElementById('mcrPanelOv').classList.contains('show') && /Planes de Matriz/.test(document.getElementById('mcrPanelTitulo').textContent), null, { timeout: 15000 }).catch(() => {});
  ver('?planes=1 abre la ventana de planes', await page.evaluate(() => document.getElementById('mcrPanelOv').classList.contains('show') && document.getElementById('mcrPanelTitulo').textContent), '⭐ Planes de Matriz Contable CR');
  ver('y lo quita del enlace', await page.evaluate(() => /planes=1/.test(location.search)), false);
  await page.evaluate(() => { cerrarPanel(); document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });

  const ahora = Date.now();
  await page.evaluate(() => { currentUser = { email: 'cliente@ejemplo.test', uid: 'cuentaCliente123', getIdToken: () => Promise.resolve('token-de-prueba') }; });
  const iso = (d) => new Date(ahora + d * DIA).toISOString();
  respuesta = {
    siempre: false, pagadoHasta: iso(20), tipoPlan: 'pro',
    suscripcion: { id: 'I-AAA', estado: 'ACTIVE', plan: 'mensual', nombre: 'Pro mensual', precio: '$21 al mes', proximoCobro: iso(20), desde: iso(-60) },
    pagos: [{ fecha: iso(-30), monto: '$21.00 USD', medio: 'PayPal', estado: 'pagado', ref: 'T2' }, { fecha: iso(-60), monto: '$21.00 USD', medio: 'PayPal', estado: 'pagado', ref: 'T1' }],
  };
  await page.evaluate(() => { planActual = { estado: 'pro', dias: 20, hasta: new Date(Date.now() + 20 * 86400000), tipo: 'pro' }; abrirPlanes(); });
  const botonesPie = () => page.evaluate(() => [...document.querySelectorAll('#mcrPanelFoot button')].map(x => x.textContent));
  ver('la ventana de planes tiene "💳 Mis pagos"', (await botonesPie()).includes('💳 Mis pagos'), true);
  await page.evaluate(() => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === '💳 Mis pagos').click());
  await page.waitForSelector('#mcrPanelBody .mpTabla');
  ver('manda el token de la sesión y pide "pagos"', pedidos[0], { idToken: 'token-de-prueba', accion: 'pagos' });
  const texto = () => page.evaluate(() => document.getElementById('mcrPanelBody').innerText.replace(/\s+/g, ' '));
  let t = await texto();
  ver('dice que está activa y el próximo cobro', /Tu suscripción está activa\. El próximo cobro es el/.test(t), true);
  ver('muestra el plan', /Pro mensual · \$21 al mes/.test(t), true);
  ver('lista los dos pagos', await page.evaluate(() => [...document.querySelectorAll('.mpTabla tbody tr')].map(r => r.cells[1].textContent + ' ' + r.cells[3].textContent)), ['$21.00 USD pagado', '$21.00 USD pagado']);
  ver('botones de cambiar y cancelar (sin SINPE, porque ya paga con PayPal)', await page.evaluate(() => [...document.querySelectorAll('.mpAcciones [data-mp]')].map(x => x.dataset.mp)), ['cambiar', 'cancelar', 'invitar']);

  // Cancelar pide confirmación dentro de la ventana; "No" no cancela
  await page.click('[data-mp="cancelar"]');
  ver('pide confirmar y dice hasta cuándo sigue el Pro', /¿Cancelar la suscripción\? No se te cobra nada más\. Seguís con Pro hasta el/.test(await texto()), true);
  await page.click('#mpNoCancelar');
  ver('"No, seguir con Pro" no manda nada', [pedidos.length, await page.evaluate(() => document.getElementById('mpConfirmar').innerHTML)], [1, '']);
  await page.click('[data-mp="cancelar"]');
  await page.selectOption('#mpMotivo', 'Es muy caro');
  respuesta = (c) => c.accion === 'cancelar' ? { cancelada: true } : Object.assign({}, respuestaCancelada);
  const respuestaCancelada = { siempre: false, pagadoHasta: iso(20), suscripcion: { id: 'I-AAA', estado: 'CANCELLED', plan: 'mensual', nombre: 'Pro mensual', precio: '$21 al mes', proximoCobro: null, desde: iso(-60) }, pagos: [] };
  await page.click('#mpSiCancelar');
  await page.waitForFunction(() => /está cancelada/.test(document.getElementById('mcrPanelBody').innerText));
  ver('manda cancelar con el motivo', pedidos[1], { idToken: 'token-de-prueba', accion: 'cancelar', motivo: 'Es muy caro' });
  t = await texto();
  ver('después: cancelada, sigue con Pro hasta la fecha y ofrece suscribirse', [/Seguís con Pro hasta el .* y después no se cobra nada más/.test(t), await page.evaluate(() => [...document.querySelectorAll('.mpAcciones [data-mp]')].map(x => x.dataset.mp))], [true, ['pagar', 'sinpe', 'invitar']]);

  // Para siempre: sin cobros ni botones
  respuesta = { siempre: true, pagadoHasta: '2999-12-31T23:59:00Z', suscripcion: null, pagos: [] };
  await page.evaluate(() => abrirMisPagos());
  await page.waitForFunction(() => /para siempre/.test(document.getElementById('mcrPanelBody').innerText));
  ver('para siempre: lo dice y no ofrece pagar', [/Tenés Pro para siempre/.test(await texto()), await page.evaluate(() => document.querySelectorAll('.mpAcciones [data-mp]').length)], [true, 0]);

  // En prueba
  respuesta = { siempre: false, pagadoHasta: null, suscripcion: null, pagos: [] };
  await page.evaluate(() => { planActual = { estado: 'prueba', dias: 5, hasta: new Date(Date.now() + 5 * 86400000) }; abrirMisPagos(); });
  await page.waitForFunction(() => /prueba Pro gratis/.test(document.getElementById('mcrPanelBody').innerText));
  ver('en prueba: dice que no se ha cobrado nada', /No se te ha cobrado nada/.test(await texto()), true);

  // En pausa
  respuesta = { siempre: false, pagadoHasta: iso(2), suscripcion: { id: 'I-AAA', estado: 'SUSPENDED', nombre: 'Pro mensual', precio: '$21 al mes' }, pagos: [{ fecha: iso(-1), monto: '$21.00 USD', medio: 'PayPal', estado: 'no se cobró' }] };
  await page.evaluate(() => abrirMisPagos());
  await page.waitForFunction(() => /no pudo cobrar/.test(document.getElementById('mcrPanelBody').innerText));
  ver('en pausa: lo explica y deja suscribirse o cancelar', await page.evaluate(() => [...document.querySelectorAll('.mpAcciones [data-mp]')].map(x => x.dataset.mp)), ['pagar', 'cancelar', 'sinpe', 'invitar']);
  ver('el cobro fallido sale en rojo', await page.evaluate(() => document.querySelector('.mpTabla tbody td:last-child').className), 'mal');

  // Error del servidor
  respuesta = { __status: 401, error: 'Iniciá sesión de nuevo' };
  await page.evaluate(() => abrirMisPagos());
  await page.waitForFunction(() => /No se pudo cargar/.test(document.getElementById('mcrPanelBody').innerText));
  ver('error: lo dice claro', /No se pudo cargar: Iniciá sesión de nuevo/.test(await texto()), true);

  // No se inyecta HTML con lo que viene del servidor
  respuesta = { siempre: false, pagadoHasta: iso(20), suscripcion: { id: 'I-<img src=x onerror=window.__xss=1>', estado: 'ACTIVE', nombre: '<b id=inyectado>x</b>', precio: '' }, pagos: [] };
  await page.evaluate(() => abrirMisPagos());
  await page.waitForSelector('.mpDatos');
  ver('no se inyecta HTML', await page.evaluate(() => [!!document.getElementById('inyectado'), !!window.__xss]), [false, false]);

  // Tarjeta de Inicio con Pro pagado: botón "Mis pagos"
  await page.evaluate(() => { cerrarPanel(); planActual = { estado: 'pro', dias: 20, hasta: new Date(Date.now() + 20 * 86400000), tipo: 'pro' }; if (typeof abrirInicioExcel === 'function') abrirInicioExcel(); pintarTarjetaPlanInicio(); });
  const tarjeta = await page.evaluate(() => { const b = document.querySelector('#ehPlan .ehPlanBtn'); return b ? b.textContent : (document.getElementById('excelHomeBody') ? 'sin botón' : 'sin inicio'); });
  ver('la tarjeta de Inicio con Pro pagado ofrece "Mis pagos"', tarjeta === '💳 Mis pagos' || tarjeta === 'sin inicio', true);

  ver('sin errores de la página', errores, []);
  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

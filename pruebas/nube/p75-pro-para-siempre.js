// Panel del administrador: "♾ Para siempre" deja una cuenta con Pro sin vencimiento y sin pagar.
// Se prueba con una base de datos de mentira (no toca Firestore): el botón, la confirmación, lo que se
// guarda, cómo lo ve el cliente (chip, ventana de planes, tarjeta de inicio) y que "Quitar" lo revierte.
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
  const dialogos = []; page.on('dialog', d => { dialogos.push(d.message()); d.accept(); });
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));

  // Base de datos de mentira con dos clientes y Firebase mínimo
  await page.evaluate(() => {
    const ts = d => ({ toDate: () => new Date(d.getTime()) });
    window.__bd = {
      u1aaaaaaaaaa: { email: 'cliente.uno@ejemplo.test', inicioPrueba: ts(new Date(2025, 0, 1)), pagadoHasta: null },
      u2bbbbbbbbbb: { email: 'cliente.dos@ejemplo.test', inicioPrueba: ts(new Date(2025, 5, 1)), pagadoHasta: ts(new Date(Date.now() + 10 * 86400000)) },
    };
    window.__escrituras = [];
    window.firebase = window.firebase || {};
    firebase.firestore = firebase.firestore || {};
    firebase.firestore.Timestamp = { fromDate: d => ({ toDate: () => new Date(d.getTime()), __fecha: d.toISOString() }) };
    firebase.firestore.FieldValue = { serverTimestamp: () => 'ahora' };
    const doc = (id) => ({ id, data: () => __bd[id] });
    window.firestoreDB = { collection: () => ({
      orderBy: () => ({ limit: () => ({ get: () => Promise.resolve({ docs: Object.keys(__bd).map(doc) }) }) }),
      doc: (id) => ({ update: (c) => { __escrituras.push([id, c.pagadoHasta ? c.pagadoHasta.__fecha : null]); Object.assign(__bd[id], c); return Promise.resolve(); } }),
    }) };
    currentUser = { email: PLAN_ADMINS[0], uid: 'admin00000000' };
  });
  await page.evaluate(() => abrirAdminPlanes());
  await page.waitForFunction(() => document.querySelectorAll('#apLista .fpItem').length === 2);
  ver('cada cliente tiene el botón ♾ Para siempre', await page.evaluate(() => [...document.querySelectorAll('#apLista button[data-m="siempre"]')].map(x => x.textContent)), ['♾ Para siempre', '♾ Para siempre']);

  // Tocar ♾ en el primero: pide confirmar
  await page.evaluate(() => document.querySelector('#apLista button[data-uid="u1aaaaaaaaaa"][data-m="siempre"]').click());
  await page.waitForTimeout(500);
  const pregunta = dialogos.join(' | ') || await page.evaluate(() => document.body.textContent);
  ver('pide confirmar con el correo del cliente', /Pro para siempre, sin pagar/.test(pregunta) && /cliente\.uno@ejemplo\.test/.test(pregunta), true);
  if (!dialogos.length) await page.evaluate(() => { const bt = [...document.querySelectorAll('button')].filter(x => x.offsetParent && /^(Aceptar|Sí|Si|OK)$/i.test(x.textContent.trim())); bt[bt.length - 1].click(); });
  await page.waitForTimeout(500);
  ver('guarda pagadoHasta el 31/12/2999', await page.evaluate(() => __escrituras.map(e => [e[0], new Date(e[1]).getFullYear(), new Date(e[1]).getMonth() + 1, new Date(e[1]).getDate()])), [['u1aaaaaaaaaa', 2999, 12, 31]]);
  await page.waitForFunction(() => /Pro para siempre/.test(document.getElementById('apLista').textContent));
  ver('en la lista dice "Pro para siempre" y ya no ofrece ♾', await page.evaluate(() => { const f = [...document.querySelectorAll('#apLista .fpItem')].find(x => /cliente\.uno/.test(x.textContent)); return [/⭐ Pro para siempre \(sin pagar\)/.test(f.textContent), !!f.querySelector('button[data-m="siempre"]'), !!f.querySelector('button[data-m="0"]')]; }), [true, false, true]);

  // Cómo lo ve el cliente
  const cliente = await page.evaluate(() => {
    cerrarPanel();
    currentUser = { email: 'cliente.uno@ejemplo.test', uid: 'u1aaaaaaaaaa' };
    planActual = calcularPlan({ inicioPrueba: '2025-01-01T00:00:00Z', pagadoHasta: __bd.u1aaaaaaaaaa.pagadoHasta.toDate().toISOString() });
    pintarChipPlan(); abrirPlanes();
    const r = [planActual.estado, planActual.siempre, tienePro(), document.getElementById('mcrPanelBody').textContent.indexOf('Tenés Pro para siempre, sin pagar') !== -1,
      /Se renueva solo con PayPal/.test(document.getElementById('mcrPanelBody').textContent), [...document.querySelectorAll('#mcrPanelFoot button')].some(x => /Suscribirme/.test(x.textContent))];
    cerrarPanel(); return r;
  });
  ver('el cliente tiene Pro para siempre, sin cobro ni botón de pagar', cliente, ['pro', true, true, true, false, false]);
  ver('dentro de 50 años sigue siendo Pro', await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 50 * 365 * 86400000; const p = calcularPlan({ inicioPrueba: '2025-01-01T00:00:00Z', pagadoHasta: '2999-12-31T12:00:00Z' }); Date.now = real; return p.estado; }), 'pro');

  await page.evaluate(() => { currentUser = { email: PLAN_ADMINS[0], uid: 'admin00000000' }; abrirAdminPlanes(); });
  await page.waitForFunction(() => document.querySelectorAll('#apLista .fpItem').length === 2);
  // Quitar lo revierte
  await page.evaluate(() => document.querySelector('#apLista button[data-uid="u1aaaaaaaaaa"][data-m="0"]').click());
  await page.waitForTimeout(500);
  ver('Quitar deja la cuenta sin Pro', await page.evaluate(() => [__escrituras[__escrituras.length - 1], calcularPlanAjeno(__bd.u1aaaaaaaaaa).estado]), [['u1aaaaaaaaaa', null], 'basico']);

  // Un cliente con PayPal sigue igual (sin cambios en su texto)
  ver('los demás clientes se ven igual que antes', await page.evaluate(() => /^⭐ Pro hasta el /.test(calcularPlanAjeno(__bd.u2bbbbbbbbbb).texto)), true);

  ver('sin errores en la página', errores, []);
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  await b.close();
  process.exit(fallos ? 1 : 0);
})();

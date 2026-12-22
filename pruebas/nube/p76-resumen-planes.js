// Panel del administrador: las cuentas con "Pro para siempre" no cuentan como clientes que pagan
// ni suman al ingreso estimado. Base de datos de mentira (no toca Firestore).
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
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));

  await page.evaluate(() => {
    const ts = d => ({ toDate: () => new Date(d.getTime()) });
    const dias = n => ts(new Date(Date.now() + n * 86400000));
    window.__bd = {
      admin0000000: { email: 'admin@ejemplo.test', inicioPrueba: dias(-60), pagadoHasta: ts(new Date(2999, 11, 31, 23, 59)) },
      siempre00000: { email: 'regalo@ejemplo.test', inicioPrueba: dias(-40), pagadoHasta: ts(new Date(2999, 11, 31, 23, 59)) },
      paga1aaaaaaa: { email: 'paga.uno@ejemplo.test', inicioPrueba: dias(-50), pagadoHasta: dias(20), paypalEstado: 'ACTIVE', tipoPlan: 'pro' },
      paga2bbbbbbb: { email: 'contador@ejemplo.test', inicioPrueba: dias(-50), pagadoHasta: dias(3), paypalEstado: 'ACTIVE', tipoPlan: 'contador' },
      prueba000000: { email: 'prueba@ejemplo.test', inicioPrueba: dias(-2) },
    };
    window.firebase = window.firebase || {};
    firebase.firestore = firebase.firestore || {};
    firebase.firestore.Timestamp = { fromDate: d => ({ toDate: () => new Date(d.getTime()) }) };
    firebase.firestore.FieldValue = { serverTimestamp: () => 'ahora' };
    const doc = (id) => ({ id, data: () => __bd[id] });
    window.firestoreDB = { collection: () => ({
      orderBy: () => ({ limit: () => ({ get: () => Promise.resolve({ docs: Object.keys(__bd).map(doc) }) }) }),
      doc: () => ({ update: () => Promise.resolve() }),
    }) };
    currentUser = { email: PLAN_ADMINS[0], uid: 'admin0000000' };
  });
  await page.evaluate(() => abrirAdminPlanes());
  await page.waitForFunction(() => document.querySelectorAll('#apLista .fpItem').length === 5);
  const tarjetas = () => page.evaluate(() => [...document.querySelectorAll('#apResumen .apTarjeta')].map(x => x.querySelector('span').textContent + '=' + x.querySelector('b').textContent));
  ver('las tarjetas no cuentan las cuentas "para siempre" como que pagan', await tarjetas(),
    ['Cuentas=5', 'En prueba=1', 'Pagando (Pro)=2', 'Prueba vencida=0', 'Vencen esta semana=1', 'Nuevas (7 días)=1']);
  const nota = await page.evaluate(() => document.querySelector('#apResumen .mcrNota').textContent.replace(/\s+/g, ' '));
  ver('ingreso estimado: $21 + $49 = $70, sin las cuentas regaladas', /Ingreso estimado: \$70 USD\/mes \(2 cuentas que pagan\)/.test(nota), true);
  ver('dice cuántas tienen Pro para siempre', /♾ 2 con Pro para siempre \(no pagan\)/.test(nota), true);

  const visibles = () => page.evaluate(() => [...document.querySelectorAll('#apLista .fpItem b')].map(x => x.textContent));
  await page.evaluate(() => document.querySelector('#apResumen .apTarjeta[data-f="pagando"]').click());
  ver('filtro "Pagando" muestra solo las que pagan', await visibles(), ['paga.uno@ejemplo.test', 'contador@ejemplo.test']);
  await page.evaluate(() => document.querySelector('#apResumen .apTarjeta[data-f="semana"]').click());
  ver('"Vencen esta semana" no incluye las de para siempre', await visibles(), ['contador@ejemplo.test']);
  await page.evaluate(() => document.querySelector('#apResumen .apSiempreLink').click());
  ver('el enlace ♾ muestra solo las de para siempre', await visibles(), ['admin@ejemplo.test', 'regalo@ejemplo.test']);
  await page.evaluate(() => document.querySelector('#apResumen .apSiempreLink').click());
  ver('tocarlo otra vez quita el filtro', (await visibles()).length, 5);

  // Sin cuentas regaladas no aparece el enlace
  await page.evaluate(() => { delete __bd.admin0000000; delete __bd.siempre00000; cerrarPanel(); abrirAdminPlanes(); });
  await page.waitForFunction(() => document.querySelectorAll('#apLista .fpItem').length === 3);
  ver('sin cuentas regaladas no sale el enlace', await page.evaluate(() => !!document.querySelector('#apResumen .apSiempreLink')), false);

  ver('sin errores en la página', errores, []);
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  await b.close();
  process.exit(fallos ? 1 : 0);
})();

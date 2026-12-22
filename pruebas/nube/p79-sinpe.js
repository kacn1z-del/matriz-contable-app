// "📱 Pagar por SINPE Móvil": subir comprobante (foto achicada), y el administrador lo revisa,
// ve la foto, aprueba o rechaza. El servidor está simulado (no toca Firestore).
const { chromium } = require('playwright');
const path = require('path');
const zlib = require('zlib');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(real)).slice(0, 900) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 400) + ')'));
}
// PNG grande de un solo color (3000×2000) para ver que se achica
function png(w, h) {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const trozo = (tipo, datos) => { const l = Buffer.alloc(4); l.writeUInt32BE(datos.length); const td = Buffer.concat([Buffer.from(tipo), datos]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const fila = Buffer.alloc(1 + w * 3); for (let i = 0; i < w; i++) { fila[1 + i * 3] = 30; fila[2 + i * 3] = 120; fila[3 + i * 3] = 200; }
  const crudo = Buffer.concat(Array.from({ length: h }, () => fila));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ih), trozo('IDAT', zlib.deflateSync(crudo)), trozo('IEND', Buffer.alloc(0))]);
}
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  const pedidos = []; let responder = () => ({});
  await page.route(/^https?:/, r => {
    if (r.request().url() === 'https://matriz-contable-app.vercel.app/api/mi-cuenta') {
      const c = JSON.parse(r.request().postData() || '{}'); pedidos.push(c);
      const d = responder(c);
      return r.fulfill({ status: d.__status || 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(d) });
    }
    return r.abort();
  });
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); const d = document.getElementById('dlgPro'); if (d) d.classList.remove('ver'); });
  await page.evaluate(() => { currentUser = { email: 'cliente@ejemplo.test', uid: 'cuentaCliente123', getIdToken: () => Promise.resolve('token-cliente') }; planActual = { estado: 'basico', dias: 0, hasta: new Date() }; abrirPlanes(); });
  ver('la ventana de planes ofrece SINPE', await page.evaluate(() => !!document.querySelector('#mcrPanelBody [data-pl="sinpe"]')), true);
  await page.click('#mcrPanelBody [data-pl="sinpe"]');
  await page.waitForSelector('#snPlan');
  ver('muestra el número de SINPE', await page.evaluate(() => document.querySelector('.snNumero').textContent), '8735-9034');
  const enviar = () => page.evaluate(() => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === 'Enviar comprobante').click());
  const mensaje = () => page.evaluate(() => document.getElementById('snMensaje').innerText.trim());
  await enviar();
  ver('sin comprobante: lo pide', await mensaje(), 'Escribí el número de comprobante que sale en el SINPE.');
  await page.fill('#snComprobante', '2026122200123');
  await enviar();
  ver('sin foto: la pide', await mensaje(), 'Subí la foto o captura del comprobante.');
  ver('sin pedirle nada al servidor todavía', pedidos.length, 0);
  await page.setInputFiles('#snArchivo', { name: 'comprobante.png', mimeType: 'image/png', buffer: png(3000, 2000) });
  await page.waitForFunction(() => document.getElementById('snVista').style.display === 'block');
  await page.selectOption('#snPlan', 'anio');
  await page.fill('#snMonto', '$210');
  responder = (c) => c.accion === 'sinpe' ? { id: 'pago1234567890', estado: 'pendiente' } : {};
  await enviar();
  await page.waitForFunction(() => /Recibimos tu comprobante/.test(document.getElementById('mcrPanelBody').innerText));
  const p = pedidos[0];
  const dim = await page.evaluate((u) => new Promise(ok => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.src = u; }), p.foto);
  ver('manda plan, monto y comprobante', [p.accion, p.plan, p.monto, p.comprobante, p.idToken], ['sinpe', 'anio', '$210', '2026122200123', 'token-cliente']);
  ver('la foto va achicada en JPEG (lado mayor 1400)', [/^data:image\/jpeg;base64,/.test(p.foto), dim, p.foto.length < 850000], [true, [1400, 933], true]);

  // Archivo que no es imagen
  await page.evaluate(() => abrirPagoSinpe());
  await page.setInputFiles('#snArchivo', { name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
  await page.waitForFunction(() => /foto o captura/.test(document.getElementById('snMensaje').innerText));
  ver('un archivo que no es imagen: lo dice', await mensaje(), 'Elegí una foto o captura del comprobante.');

  // Error del servidor se muestra
  await page.fill('#snComprobante', 'FT-111222');
  await page.setInputFiles('#snArchivo', { name: 'c.png', mimeType: 'image/png', buffer: png(200, 100) });
  await page.waitForFunction(() => document.getElementById('snVista').style.display === 'block');
  responder = () => ({ __status: 500, error: 'Ese comprobante ya se mandó.' });
  await enviar();
  await page.waitForFunction(() => /ya se mandó/.test(document.getElementById('snMensaje').innerText));
  ver('error del servidor: lo muestra', await mensaje(), 'Ese comprobante ya se mandó.');

  // Administrador
  pedidos.length = 0;
  await page.evaluate(() => { currentUser = { email: PLAN_ADMINS[0], uid: 'cuentaAdmin1234', getIdToken: () => Promise.resolve('token-admin') }; });
  const FOTO = 'data:image/png;base64,' + png(20, 10).toString('base64');
  let estado = { p1: 'pendiente', p2: 'pendiente' };
  responder = (c) => {
    if (c.accion === 'sinpePendientes') return { pagos: [
      { id: 'p1', email: 'luis@ejemplo.test', plan: 'mes', planNombre: 'Pro · 1 mes', precio: '$21', monto: '₡10 800', comprobante: '2026122200123', creado: new Date().toISOString(), conFoto: true },
      { id: 'p2', email: '<b id=inyectado>x</b>', plan: 'mes', planNombre: 'Pro · 1 mes', precio: '$21', monto: '', comprobante: 'FT-1', creado: new Date().toISOString(), conFoto: false }] };
    if (c.accion === 'sinpeFoto') return { foto: FOTO };
    if (c.accion === 'sinpeResolver') { estado[c.id] = c.aprobar ? 'aprobado' : 'rechazado'; return c.aprobar ? { aprobado: true, hasta: new Date(Date.now() + 30 * 86400000).toISOString(), premio: true } : { rechazado: true }; }
    return {};
  };
  await page.evaluate(() => {
    window.firebase = window.firebase || {}; firebase.firestore = firebase.firestore || {};
    firebase.firestore.Timestamp = firebase.firestore.Timestamp || { fromDate: d => ({ toDate: () => d }) };
    window.firestoreDB = { collection: () => ({ orderBy: () => ({ limit: () => ({ get: () => Promise.resolve({ docs: [] }) }) }), doc: () => ({ update: () => Promise.resolve() }) }) };
    abrirAdminPlanes();
  });
  ver('👑 Clientes tiene "📱 SINPE por revisar"', await page.evaluate(() => [...document.querySelectorAll('#mcrPanelFoot button')].map(x => x.textContent).includes('📱 SINPE por revisar')), true);
  await page.evaluate(() => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === '📱 SINPE por revisar').click());
  await page.waitForSelector('.snAdmin');
  ver('lista los dos pendientes', await page.evaluate(() => document.querySelectorAll('.snAdmin').length), 2);
  ver('no inyecta HTML del correo', await page.evaluate(() => !!document.getElementById('inyectado')), false);
  ver('solo ofrece "Ver foto" si hay foto', await page.evaluate(() => [...document.querySelectorAll('.snAdmin')].map(c => !!c.querySelector('[data-sn="foto"]'))), [true, false]);
  await page.click('.snAdmin[data-id="p1"] [data-sn="foto"]');
  await page.waitForSelector('.snAdmin[data-id="p1"] img.snFoto');
  ver('muestra la foto', await page.evaluate(() => document.querySelector('.snAdmin[data-id="p1"] img.snFoto').src.slice(0, 22)), 'data:image/png;base64,');
  await page.click('.snAdmin[data-id="p1"] [data-sn="aprobar"]');
  await page.waitForFunction(() => /Aprobado/.test(document.querySelector('.snAdmin[data-id="p1"]').innerText));
  ver('aprobar: lo dice, con el mes gratis del que invitó', /✔ Aprobado: Pro hasta el .* · también se le dio el mes gratis a quien lo invitó/.test(await page.evaluate(() => document.querySelector('.snAdmin[data-id="p1"]').innerText)), true);
  await page.click('.snAdmin[data-id="p2"] [data-sn="rechazar"]');
  await page.selectOption('.snAdmin[data-id="p2"] .snMotivo', 'El comprobante no se lee');
  await page.click('.snAdmin[data-id="p2"] [data-snr="si"]');
  await page.waitForFunction(() => /Rechazado/.test(document.querySelector('.snAdmin[data-id="p2"]').innerText));
  const res = pedidos.filter(x => x.accion === 'sinpeResolver');
  ver('manda aprobar y rechazar con el motivo', res.map(x => [x.id, x.aprobar, x.motivo]), [['p1', true, ''], ['p2', false, 'El comprobante no se lee']]);

  // Sin pendientes
  responder = () => ({ pagos: [] });
  await page.evaluate(() => abrirSinpeAdmin());
  await page.waitForFunction(() => /No hay comprobantes/.test(document.getElementById('mcrPanelBody').innerText));
  ver('sin pendientes: lo dice', true, true);

  // "Mis pagos" muestra el SINPE rechazado con el motivo
  await page.evaluate(() => { currentUser = { email: 'cliente@ejemplo.test', uid: 'cuentaCliente123', getIdToken: () => Promise.resolve('token-cliente') }; planActual = { estado: 'basico', dias: 0, hasta: new Date() }; });
  responder = () => ({ siempre: false, pagadoHasta: null, suscripcion: null, pagos: [{ fecha: new Date().toISOString(), monto: '$21', medio: 'SINPE', estado: 'rechazado', motivo: 'El comprobante no se lee' }, { fecha: new Date().toISOString(), monto: '$210', medio: 'SINPE', estado: 'en revisión' }] });
  await page.evaluate(() => abrirMisPagos());
  await page.waitForSelector('.mpTabla');
  ver('"Mis pagos": rechazado con el motivo y en revisión', await page.evaluate(() => [...document.querySelectorAll('.mpTabla tbody tr')].map(r => r.cells[3].innerText.replace(/\s+/g, ' ') + '|' + r.cells[3].className)), ['rechazado El comprobante no se lee|mal', 'en revisión|']);

  ver('sin errores de la página', errores, []);
  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

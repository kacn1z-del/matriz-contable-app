// Revisar al proveedor con Hacienda en la bandeja de Recepción de facturas, con los emuladores de Firestore y de
// inicio de sesión. Las respuestas de api.hacienda.go.cr/fe/ae son simuladas (al día, moroso, omiso, no inscrito,
// simplificado, no aparece, Hacienda caída), con la misma forma que devuelve la API pública.
//   npx firebase emulators:exec --only firestore,auth --project demo-matriz "node p43-proveedor-hacienda.js"
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const SUBIR = path.resolve(path.dirname(HTML), 'recibir-facturas.html');
const PROYECTO = 'demo-matriz';
const XLSX = fs.readFileSync(require.resolve('xlsx-js-style/dist/xlsx.bundle.js'), 'utf8');
const FB = path.dirname(require.resolve('firebase-9/package.json')) + '/';
const APP = fs.readFileSync(FB + 'firebase-app-compat.js', 'utf8');
const AUTH = fs.readFileSync(FB + 'firebase-auth-compat.js', 'utf8');
const conEmulador = conAuth => fs.readFileSync(FB + 'firebase-firestore-compat.js', 'utf8') + `
;(function(){ var ini = firebase.initializeApp;
  firebase.initializeApp = function (c, n) { var app = ini.call(firebase, Object.assign({}, c, { projectId: '${PROYECTO}' }), n);
    app.firestore().useEmulator('127.0.0.1', 8085);
    ${conAuth ? "app.auth().useEmulator('http://127.0.0.1:9099', { disableWarnings: true });" : ''}
    return app; }; })();`;
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 700))); }
const espera = ms => new Promise(r => setTimeout(r, ms));

const PADRON = {
  '3101999999': { nombre: 'DISTRIBUIDORA SOL SOCIEDAD ANONIMA', tipoIdentificacion: '02', regimen: { codigo: 1, descripcion: 'Régimen General' }, situacion: { moroso: 'NO', omiso: 'NO', estado: 'Inscrito', administracionTributaria: 'San José Oeste' }, actividades: [{ estado: 'A', codigo: '467301', descripcion: 'VENTA AL POR MAYOR DE MATERIALES' }] },
  '3102555444': { nombre: 'TALLER PURA VIDA LIMITADA', tipoIdentificacion: '02', regimen: { codigo: 1, descripcion: 'Régimen General' }, situacion: { moroso: 'SI', omiso: 'NO', estado: 'Inscrito' }, actividades: [] },
  '109870654': { nombre: 'JUAN MORA ROJAS', tipoIdentificacion: '01', regimen: { codigo: 2, descripcion: 'Régimen Simplificado' }, situacion: { moroso: 'NO', omiso: 'NO', estado: 'Inscrito' }, actividades: [{ estado: 'A', codigo: '561003', descripcion: 'SODA' }] },
  '3101222333': { nombre: 'COMERCIAL FANTASMA S.A.', tipoIdentificacion: '02', regimen: { codigo: 1, descripcion: 'Régimen General' }, situacion: { moroso: 'NO', omiso: 'SI', estado: 'No inscrito' }, actividades: [] },
  '155812345678': { nombre: 'MARIA LOPEZ', tipoIdentificacion: '03', regimen: { codigo: 2, descripcion: 'Régimen Simplificado' }, situacion: { moroso: 'NO', omiso: 'NO', estado: 'Inscrito de Oficio' }, actividades: [] }
};
const pedidos = {};
async function ruta(ctx) {
  await ctx.route('**/*', r => {
    const url = r.request().url();
    if (url.startsWith('file:') || url.startsWith('http://127.0.0.1') || url.startsWith('blob:') || url.startsWith('data:')) return r.continue();
    const h = /^https:\/\/api\.hacienda\.go\.cr\/fe\/ae\?identificacion=(\d+)$/.exec(url);
    if (h) {
      pedidos[h[1]] = (pedidos[h[1]] || 0) + 1;
      const cors = { 'Access-Control-Allow-Origin': '*' };
      if (h[1] === '3101444555') return r.fulfill({ status: 500, body: 'error', headers: cors });
      if (!PADRON[h[1]]) return r.fulfill({ status: 404, body: '', headers: cors });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PADRON[h[1]]), headers: cors });
    }
    if (/xlsx/.test(url)) return r.fulfill({ body: XLSX, contentType: 'application/javascript' });
    if (/firebase-app-compat/.test(url)) return r.fulfill({ body: APP, contentType: 'application/javascript' });
    if (/firebase-auth-compat/.test(url)) return r.fulfill({ body: AUTH, contentType: 'application/javascript' });
    if (/firebase-firestore-compat/.test(url)) return r.fulfill({ body: conEmulador(true), contentType: 'application/javascript' });
    if (/firebase|jspdf/.test(url)) return r.fulfill({ body: '', contentType: 'application/javascript' });
    return r.abort();
  });
}
const cuerpo = page => page.evaluate(() => document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent + ' | ' + document.getElementById('mcrPanelBody').textContent : '(cerrado)');
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button, #mcrPanelBody button')).find(x => x.textContent.trim() === t); if (!b) return false; b.click(); return true; }, texto);
async function bandeja(page, esperar) {
  await page.evaluate(() => abrirRecepcionFacturas());
  await page.waitForFunction(t => document.getElementById('mcrPanelBody').textContent.indexOf(t) !== -1 && !/Buscando lo que te mandaron/.test(document.getElementById('mcrPanelBody').textContent), esperar || 'Nuevo enlace', { timeout: 15000 }).catch(() => {});
  return cuerpo(page);
}
let nClave = 0;
const factura = (emisor, cedE, cedR, total, iva) => { nClave++; const clave = '5061011260' + String(cedE).padStart(12, '0').slice(-11) + String(nClave).padStart(20, '0') + '100000001'; return { clave: clave.slice(0, 50), xml: `<?xml version="1.0" encoding="utf-8"?>
<FacturaElectronica xmlns="https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/facturaElectronica"><Clave>${clave.slice(0, 50)}</Clave><FechaEmision>2026-11-10T10:00:00-06:00</FechaEmision>
<Emisor><Nombre>${emisor}</Nombre><Identificacion><Tipo>02</Tipo><Numero>${cedE}</Numero></Identificacion></Emisor><Receptor><Nombre>Ferretería El Clavo</Nombre><Identificacion><Tipo>02</Tipo><Numero>${cedR}</Numero></Identificacion></Receptor>
<CondicionVenta>01</CondicionVenta><ResumenFactura><CodigoTipoMoneda><CodigoMoneda>CRC</CodigoMoneda><TipoCambio>1</TipoCambio></CodigoTipoMoneda><TotalImpuesto>${iva}</TotalImpuesto><TotalComprobante>${total}</TotalComprobante></ResumenFactura></FacturaElectronica>` }; };
const FACTS = [
  factura('Distribuidora Sol S.A.', '3101999999', '3101123456', '113000.00', '13000.00'),
  factura('Taller Pura Vida Ltda', '3102555444', '3101123456', '56500.00', '6500.00'),
  factura('Soda La Tica', '109870654', '3101123456', '4972.00', '572.00'),
  factura('Proveedor Desconocido', '3101000111', '3101123456', '1130.00', '130.00'),
  factura('Comercial Fantasma S.A.', '3101222333', '3101123456', '2260.00', '260.00'),
  factura('Hacienda Caída S.A.', '3101444555', '3101123456', '3390.00', '390.00'),
  factura('María López', '155812345678', '3101123456', '8000.00', '0.00'),
  factura('Ferretería El Clavo', '3101123456', '109876543', '22600.00', '2600.00')
];

(async () => {
  const reglas = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
  const rr = await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: reglas }] } }) });
  if (!rr.ok) throw new Error('El emulador no aceptó las reglas: ' + await rr.text());
  await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROYECTO}/accounts`, { method: 'DELETE' });
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const errores = [];
  const ctxK = await b.newContext({ viewport: { width: 1200, height: 900 } });
  await ruta(ctxK);
  const K = await ctxK.newPage();
  K.on('pageerror', e => errores.push('app: ' + e.message));
  K.on('dialog', d => d.accept());
  await K.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await K.goto('file://' + HTML);
  await K.waitForFunction(() => typeof recRevisarProveedores === 'function' && typeof firebase !== 'undefined' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await espera(1500);
  await K.evaluate(() => { document.querySelectorAll('.show[id*=Home], .show[id*=home]').forEach(e => e.classList.remove('show')); window.__avisos = []; window.aviso = t => window.__avisos.push(String(t)); window.__preguntas = []; window.__resp = false; window.confirmarPro = m => { window.__preguntas.push(m); return Promise.resolve(window.__resp); }; });
  await K.evaluate(async () => { const c = await firebase.auth().createUserWithEmailAndPassword('karla@prueba.cr', 'clave-prueba-123'); await c.user.updateProfile({ displayName: 'Karla Contadora' }); });
  await K.waitForFunction(() => currentUser && currentUser.email === 'karla@prueba.cr', null, { timeout: 15000 });
  await K.evaluate(() => { crearSistemaContable(); buildTable(); });
  await K.evaluate(async facts => {
    const ref = await firestoreDB.collection('recepciones').add({ ownerId: currentUser.uid, contador: 'Karla', cliente: 'Ferretería El Clavo', cedula: '3-101-123456', empresaId: '', activo: true, creado: 1 });
    for (const f of facts) { const a = ref.collection('entradas').doc(); await ref.collection('datos').doc(a.id).set({ datos: btoa(unescape(encodeURIComponent(f.xml))) }); await a.set({ nombre: f.clave.slice(-6) + '.xml', tipo: 'xml', tam: 10, fecha: Date.now(), nota: '', estado: 'nueva' }); }
  }, FACTS);

  await K.evaluate(() => abrirRecepcionFacturas());
  await K.waitForFunction(() => document.querySelectorAll('.recHac').length && !Array.from(document.querySelectorAll('.recHac')).some(s => /Consultando/.test(s.textContent)), null, { timeout: 20000 }).catch(() => {});
  const estado = () => K.evaluate(() => Array.from(document.querySelectorAll('.recArch')).map(a => { const s = a.querySelector('.recHac'); return [a.querySelector('.recTx b').textContent, s ? s.textContent : null, s ? s.className.replace('recHac', '').trim() : '', s ? s.title : ''] }));
  const fila = (lista, quien) => lista.find(x => x[0].indexOf(quien) !== -1) || [];
  let L = await estado();
  if (process.env.CAPTURAS) await K.screenshot({ path: process.env.CAPTURAS + '/proveedores.png' });
  ver('Al día: «✓ inscrito y al día» en verde, con el nombre de Hacienda al pasar el dedo', fila(L, 'Distribuidora')[1] === '🏛 Hacienda: ✓ inscrito y al día' && fila(L, 'Distribuidora')[2] === 'recHacOk' && /DISTRIBUIDORA SOL SOCIEDAD ANONIMA · Régimen General · Inscrito · VENTA AL POR MAYOR/.test(fila(L, 'Distribuidora')[3]), fila(L, 'Distribuidora'));
  ver('Moroso', fila(L, 'Taller')[1] === '⚠ Hacienda: moroso' && fila(L, 'Taller')[2] === 'recHacMal', fila(L, 'Taller'));
  ver('Régimen simplificado que cobra IVA', fila(L, 'Soda')[1] === '⚠ Hacienda: régimen simplificado y la factura cobra IVA', fila(L, 'Soda'));
  ver('Simplificado sin IVA (DIMEX, inscrito de oficio): al día, solo se indica el régimen', fila(L, 'María')[1] === '🏛 Hacienda: ✓ inscrito de oficio y al día · régimen simplificado', fila(L, 'María'));
  ver('No aparece en el padrón', fila(L, 'Desconocido')[1] === '⚠ Hacienda: no aparece en el padrón' && fila(L, 'Desconocido')[2] === 'recHacMal', fila(L, 'Desconocido'));
  ver('No inscrito y omiso', fila(L, 'Fantasma')[1] === '⚠ Hacienda: no inscrito, omiso', fila(L, 'Fantasma'));
  ver('Si Hacienda no responde, lo dice sin alarmar', fila(L, 'Caída')[1] === '🏛 No se pudo consultar Hacienda' && fila(L, 'Caída')[2] === '', fila(L, 'Caída'));
  ver('Las ventas del cliente no se revisan', fila(L, 'Venta a')[1] === null, fila(L, 'Venta a'));
  ver('Una consulta por cédula', Object.keys(pedidos).length === 7 && Object.values(pedidos).every(n => n === 1), pedidos);

  // Lo consultado se guarda un día; lo que falló se vuelve a intentar
  await K.evaluate(() => abrirRecepcionFacturas());
  await K.waitForFunction(() => document.querySelectorAll('.recHac').length && !Array.from(document.querySelectorAll('.recHac')).some(s => /Consultando/.test(s.textContent)), null, { timeout: 20000 }).catch(() => {});
  ver('Al volver a abrir no consulta otra vez (solo reintenta la que falló)', pedidos['3101999999'] === 1 && pedidos['3102555444'] === 1 && pedidos['3101444555'] === 2, pedidos);
  await K.evaluate(() => { const p = JSON.parse(localStorage.getItem('mcr_rec_padron')); p['3101999999'].fecha -= 25 * 3600 * 1000; localStorage.setItem('mcr_rec_padron', JSON.stringify(p)); });
  await K.evaluate(() => abrirRecepcionFacturas());
  await K.waitForFunction(() => document.querySelectorAll('.recHac').length && !Array.from(document.querySelectorAll('.recHac')).some(s => /Consultando/.test(s.textContent)), null, { timeout: 20000 }).catch(() => {});
  ver('Pasado un día se consulta de nuevo', pedidos['3101999999'] === 2, pedidos);

  // Registrar compras con alertas: pregunta antes
  await boton(K, '🧾 Registrar compras marcadas'); await espera(500);
  const preg = await K.evaluate(() => window.__preguntas.slice());
  ver('Antes de registrar avisa cuáles tienen alertas', preg.length === 1 && /^4 de las compras marcadas son de proveedores con alertas en Hacienda \(.*\)\. Revisá si el gasto y el IVA se pueden aplicar\. ¿Registrarlas igual\?$/.test(preg[0]) &&
    ['Taller Pura Vida Ltda: moroso', 'Soda La Tica: régimen simplificado y la factura cobra IVA', 'Proveedor Desconocido: no aparece en el padrón', 'Comercial Fantasma S.A.: no inscrito, omiso'].every(t => preg[0].includes(t)) && !/Distribuidora|María|Caída/.test(preg[0]), preg);
  ver('Si decís que no, no abre el registro', /Recepción de facturas/.test(await K.textContent('#mcrPanelTitulo')), await K.textContent('#mcrPanelTitulo'));
  await K.evaluate(() => { window.__resp = true; });
  await boton(K, '🧾 Registrar compras marcadas'); await espera(500);
  ver('Si decís que sí, sigue al registro de siempre', /Facturas recibidas \(XML\)/.test(await K.textContent('#mcrPanelTitulo')) && await K.evaluate(() => document.querySelectorAll('#mcrPanelBody .xmlSel').length) === 7, await K.textContent('#mcrPanelTitulo'));
  // Solo con proveedores al día no pregunta
  await K.evaluate(() => abrirRecepcionFacturas());
  await K.waitForFunction(() => document.querySelectorAll('.recHac').length && !Array.from(document.querySelectorAll('.recHac')).some(s => /Consultando/.test(s.textContent)), null, { timeout: 20000 }).catch(() => {});
  await K.evaluate(() => { window.__preguntas = []; document.querySelectorAll('.recSel[data-tipo="compra"]').forEach(c => { c.checked = /Distribuidora|María/.test(c.closest('.recArch').textContent); }); });
  await boton(K, '🧾 Registrar compras marcadas'); await espera(500);
  ver('Con proveedores al día no pregunta nada', (await K.evaluate(() => window.__preguntas.length)) === 0 && /Facturas recibidas \(XML\)/.test(await K.textContent('#mcrPanelTitulo')), null);

  // En la revisión de una foto, según la cédula
  await K.evaluate(() => recCargar().then(en => { const e = en[0]; recRevisarLeida(e, e.entradas[0], recFacturaDeTexto('TALLER PURA VIDA LTDA\nCédula jurídica 3-102-555444\nFecha 10/11/2026\nIVA 6.500,00\nTOTAL 56.500,00'), { texto: 'x', vista: '' }); }));
  await K.waitForFunction(() => /Hacienda:/.test((document.getElementById('recFHac') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
  ver('Foto: muestra el estado del proveedor según la cédula leída', (await K.textContent('#recFHac')) === '⚠ Hacienda: moroso', await K.textContent('#recFHac'));
  await K.fill('#recFCed', '3101999999'); await K.dispatchEvent('#recFCed', 'change');
  await K.waitForFunction(() => /al día/.test(document.getElementById('recFHac').textContent), null, { timeout: 10000 }).catch(() => {});
  ver('…y se actualiza al corregir la cédula', (await K.textContent('#recFHac')) === '🏛 Hacienda: ✓ inscrito y al día', await K.textContent('#recFHac'));
  await K.selectOption('#recFTipo', 'venta'); await espera(200);
  ver('…y no se muestra si es una venta', (await K.textContent('#recFHac')) === '', await K.textContent('#recFHac'));
  ver('Sin errores en la página', errores.length === 0, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

// Pedir las facturas del mes (Recepción de facturas), con los emuladores de Firestore y de inicio de sesión:
// quién ya mandó y quién falta, un WhatsApp por cliente con su enlace y el mes, y lo que ve el cliente.
//   npx firebase emulators:exec --only firestore,auth --project demo-matriz "node p41-pedir-facturas.js"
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

const C1 = '50610112600310199999900100001010000000001100000001', C2 = '50612112600310112345600100001010000000077100000077';
const factura = (clave, emisor, cedE, receptor, cedR, total, iva, cond) => `<?xml version="1.0" encoding="utf-8"?>
<FacturaElectronica xmlns="https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/facturaElectronica">
<Clave>${clave}</Clave><FechaEmision>2026-11-10T10:00:00-06:00</FechaEmision>
<Emisor><Nombre>${emisor}</Nombre><Identificacion><Tipo>02</Tipo><Numero>${cedE}</Numero></Identificacion></Emisor>
<Receptor><Nombre>${receptor}</Nombre><Identificacion><Tipo>02</Tipo><Numero>${cedR}</Numero></Identificacion></Receptor>
<CondicionVenta>${cond}</CondicionVenta>
<DetalleServicio><LineaDetalle><Impuesto><Tarifa>13</Tarifa></Impuesto></LineaDetalle></DetalleServicio>
<ResumenFactura><CodigoTipoMoneda><CodigoMoneda>CRC</CodigoMoneda><TipoCambio>1</TipoCambio></CodigoTipoMoneda><TotalImpuesto>${iva}</TotalImpuesto><TotalComprobante>${total}</TotalComprobante></ResumenFactura>
</FacturaElectronica>`;
const COMPRA = factura(C1, 'Distribuidora Sol S.A.', '3101999999', 'Ferretería El Clavo', '3101123456', '113000.00', '13000.00', '02');
const VENTA = factura(C2, 'Ferretería El Clavo', '3101123456', 'Juan Pérez', '109870654', '56500.00', '6500.00', '01');
const HACIENDA = `<?xml version="1.0" encoding="utf-8"?><MensajeHacienda xmlns="https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/mensajeHacienda"><Clave>${C1}</Clave><NombreEmisor>Distribuidora Sol S.A.</NombreEmisor><EstadoMensaje>Aceptado</EstadoMensaje></MensajeHacienda>`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDKiCcAYAA0KAgHkG7j7AAAAAElFTkSuQmCC', 'base64');
const archivo = (name, texto, mimeType) => ({ name, mimeType, buffer: Buffer.isBuffer(texto) ? texto : Buffer.from(texto, 'utf8') });

async function ruta(page, conAuth) {
  await page.route('**/*', r => {
    const url = r.request().url();
    if (url.startsWith('file:') || url.startsWith('http://127.0.0.1')) return r.continue();
    if (/xlsx/.test(url)) return r.fulfill({ body: XLSX, contentType: 'application/javascript' });
    if (/firebase-app-compat/.test(url)) return r.fulfill({ body: APP, contentType: 'application/javascript' });
    if (/firebase-auth-compat/.test(url)) return r.fulfill({ body: AUTH, contentType: 'application/javascript' });
    if (/firebase-firestore-compat/.test(url)) return r.fulfill({ body: conEmulador(conAuth), contentType: 'application/javascript' });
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
const OCT = COMPRA.replace(C1, C2).replace('2026-11-10', '2026-10-28');

(async () => {
  const reglas = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
  const rr = await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: reglas }] } }) });
  if (!rr.ok) throw new Error('El emulador no aceptó las reglas: ' + await rr.text());
  await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROYECTO}/accounts`, { method: 'DELETE' });
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const errores = [];
  const ctxK = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const K = await ctxK.newPage();
  K.on('pageerror', e => errores.push('app: ' + e.message));
  K.on('dialog', d => d.accept());
  await ruta(K, true);
  // Hoy es 5 de diciembre de 2026: se piden las de noviembre
  await K.clock.setFixedTime(new Date(2026, 11, 5, 10, 0, 0));
  await K.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} window.__abiertos = []; window.open = u => { window.__abiertos.push(String(u)); return null; }; });
  await K.goto('file://' + HTML);
  await K.waitForFunction(() => typeof recPedirMes === 'function' && typeof firebase !== 'undefined' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await espera(1500);
  await K.evaluate(() => { document.querySelectorAll('.show[id*=Home], .show[id*=home]').forEach(e => e.classList.remove('show')); window.__avisos = []; window.aviso = t => window.__avisos.push(String(t)); window.confirmarPro = () => Promise.resolve(true); });
  await K.evaluate(async () => { const c = await firebase.auth().createUserWithEmailAndPassword('karla@prueba.cr', 'clave-prueba-123'); await c.user.updateProfile({ displayName: 'Karla Contadora' }); });
  await K.waitForFunction(() => currentUser && currentUser.email === 'karla@prueba.cr', null, { timeout: 15000 });

  ver('Funciones del mes: nombre, mes anterior y número de WhatsApp', await K.evaluate(() => recMesPorDefecto() === '2026-11' && recMesNombre('2026-11') === 'noviembre' && recMesNombre('2025-12') === 'diciembre de 2025' &&
    recTelWa('8888-1111') === '50688881111' && recTelWa('+506 8888 1111') === '50688881111' && recTelWa('') === '' && recTelWa('123') === ''), null);

  // Cuatro clientes
  const ids = await K.evaluate(async ([compra, oct]) => {
    const db = firestoreDB, uid = currentUser.uid, b64 = t => btoa(unescape(encodeURIComponent(t)));
    const nuevo = d => db.collection('recepciones').add(Object.assign({ ownerId: uid, contador: 'Karla', cedula: '', empresaId: '', activo: true, creado: Date.now() }, d)).then(r => r.id);
    const subir = async (id, nombre, tipo, datos, fecha) => { const r = db.collection('recepciones').doc(id); const a = r.collection('entradas').doc(); await r.collection('datos').doc(a.id).set({ datos }); await a.set({ nombre, tipo, tam: 10, fecha, nota: '', estado: 'nueva' }); };
    const A = await nuevo({ cliente: 'Ferretería El Clavo', cedula: '3101123456', telefono: '8888-1111', creado: 4 });
    const B = await nuevo({ cliente: 'Soda Tica', creado: 3 });
    const C = await nuevo({ cliente: 'Taller Pura Vida', telefono: '7000 2222', creado: 2 });
    const D = await nuevo({ cliente: 'Pulpería La Esquina', telefono: '6000-3333', creado: 1 });
    await subir(A, 'compra.xml', 'xml', b64(compra), new Date(2026, 11, 1).getTime());     // XML de noviembre
    await subir(B, 'foto.jpg', 'imagen', 'AAAA', new Date(2026, 11, 2).getTime());        // foto que llegó en diciembre
    await subir(D, 'octubre.xml', 'xml', b64(oct), new Date(2026, 11, 3).getTime());       // XML de octubre: no cuenta
    await db.collection('recepciones').doc(C).update({ activo: false });
    return { A, B, C, D };
  }, [COMPRA, OCT]);

  let t = await bandeja(K, 'Ferretería');
  ver('La bandeja dice cuántos ya mandaron las de noviembre', /Facturas de noviembre: 2 de 4 clientes ya mandaron/.test(t), t.slice(0, 400));
  await boton(K, '📅 Pedir las facturas del mes');
  await K.waitForFunction(() => /Pedir las facturas del mes/.test(document.getElementById('mcrPanelTitulo').textContent), null, { timeout: 5000 }).catch(() => {});
  t = (await cuerpo(K)).replace(/\s+/g, ' ');
  if (process.env.CAPTURAS) await K.screenshot({ path: process.env.CAPTURAS + '/pedir.png' });
  ver('Viene puesto noviembre de 2026', await K.evaluate(() => document.getElementById('recPedMes').value) === '2026-11', null);
  ver('Resumen: 2 de 4 y quiénes faltan', /2 de 4 clientes ya mandaron facturas de noviembre\. Faltan: Taller Pura Vida, Pulpería La Esquina\./.test(t), t);
  const filas = await K.evaluate(() => Array.from(document.querySelectorAll('.recPed')).map(x => x.textContent.replace(/\s+/g, ' ')));
  ver('Por cliente: ya mandó (XML de nov. o foto que llegó en dic.), falta, pausado', /Ferretería.*✅ Ya mandó 1 archivo.*📱 8888-1111/.test(filas[0]) && /Soda Tica.*✅ Ya mandó 1 archivo.*sin WhatsApp/.test(filas[1]) &&
    /Taller Pura Vida.*⏸ Pausado/.test(filas[2]) && /Pulpería.*⏳ Falta/.test(filas[3]), filas);
  ver('Botón para pedirle a los que faltan, uno por uno', /Pedir a los que faltan, uno por uno \(2\)/.test(t), t);
  ver('Explica que WhatsApp no manda a todos de un solo clic', /WhatsApp no deja mandarle a todos de un solo clic/.test(t), null);

  // Uno por uno
  await K.evaluate(() => document.getElementById('recPedSig').click()); await espera(1200);
  let ab = await K.evaluate(() => window.__abiertos.slice());
  const u1 = new URL(ab[0]), m1 = u1.searchParams.get('text');
  ver('Abre el chat del primero que falta, con su número', u1.origin + u1.pathname === 'https://wa.me/50670002222', ab);
  ver('El mensaje lleva su nombre, el mes y su enlace con el mes', /^Hola Taller Pura Vida, ¿me mandás las facturas de noviembre\?/.test(m1) && m1.includes('recibir-facturas.html?e=' + ids.C + '&m=2026-11'), m1);
  t = (await cuerpo(K)).replace(/\s+/g, ' ');
  ver('Queda anotado «pedido el 5/12/2026» y el botón pasa al siguiente', /Taller Pura Vida.*pedido el 5\/12\/2026/.test(t) && /Siguiente: Pulpería La Esquina \(quedan 1\)/.test(t), t);
  const enNube = await K.evaluate(id => firestoreDB.collection('recepciones').doc(id).get().then(d => d.data()), ids.C);
  ver('En la nube: el pedido con la fecha y el enlace pausado se reanuda', enNube.pedidos && enNube.pedidos['2026-11'] === new Date(2026, 11, 5, 10).getTime() && enNube.activo === true, enNube);
  // Mensaje propio
  await K.evaluate(() => { const t = document.getElementById('recPedTxt'); t.value = 'Buenas {cliente}: las de {mes} aquí {enlace}'; t.dispatchEvent(new Event('change')); });
  ver('El mensaje propio se guarda', await K.evaluate(() => localStorage.getItem('mcr_rec_pedido_msg')) === 'Buenas {cliente}: las de {mes} aquí {enlace}', null);
  await K.evaluate(() => document.getElementById('recPedSig').click()); await espera(1200);
  ab = await K.evaluate(() => window.__abiertos.slice());
  const u2 = new URL(ab[1]);
  ver('…y se usa con el siguiente', u2.pathname === '/50660003333' && u2.searchParams.get('text') === 'Buenas Pulpería La Esquina: las de noviembre aquí https://kacn1z-del.github.io/matriz-contable-app/assets/recibir-facturas.html?e=' + ids.D + '&m=2026-11', ab[1]);
  t = (await cuerpo(K)).replace(/\s+/g, ' ');
  ver('Ya no queda a quién pedirle: el botón desaparece', !/Siguiente:|uno por uno/.test(t) && await K.evaluate(() => !document.getElementById('recPedSig')), t);
  // Pedir otra vez a uno sin WhatsApp: se elige el chat
  await K.evaluate(() => { const f = Array.from(document.querySelectorAll('.recPed')).find(x => /Soda Tica/.test(x.textContent)); f.querySelector('[data-a="pedir"]').click(); }); await espera(800);
  ab = await K.evaluate(() => window.__abiertos.slice());
  ver('Sin número abre WhatsApp para elegir el chat', /^https:\/\/wa\.me\/\?text=/.test(ab[2]), ab[2]);
  // Poner el número desde aquí
  await K.evaluate(() => { window.preguntarPro = () => Promise.resolve('8777 4444'); const f = Array.from(document.querySelectorAll('.recPed')).find(x => /Soda Tica/.test(x.textContent)); f.querySelector('[data-a="tel"]').click(); }); await espera(1500);
  ver('✏️ guarda el WhatsApp del cliente', (await K.evaluate(id => firestoreDB.collection('recepciones').doc(id).get().then(d => d.data().telefono), ids.B)) === '8777 4444' && /📱 8777 4444/.test(await cuerpo(K)), null);
  // Otro mes
  await K.selectOption('#recPedMes', '2026-10'); await espera(400);
  t = (await cuerpo(K)).replace(/\s+/g, ' ');
  ver('Octubre: solo la pulpería mandó (su XML es de octubre)', /1 de 4 clientes ya mandaron facturas de octubre/.test(t) && /Pulpería.*✅ Ya mandó/.test(t), t.slice(0, 400));
  ver('Los 12 meses para elegir', await K.evaluate(() => document.querySelectorAll('#recPedMes option').length) === 12, null);
  // Volver a la bandeja
  await boton(K, '← Bandeja');
  await K.waitForFunction(() => /Nuevo enlace/.test(document.getElementById('mcrPanelBody').textContent), null, { timeout: 15000 }).catch(() => {});
  ver('← Bandeja vuelve', /Recepción de facturas/.test(await cuerpo(K)), null);

  // El cliente abre el enlace del mensaje
  const ctxC = await b.newContext({ viewport: { width: 400, height: 860 } });
  const C = await ctxC.newPage();
  C.on('pageerror', e => errores.push('cliente: ' + e.message));
  await ruta(C, false);
  await C.goto('file://' + SUBIR + '?e=' + ids.D + '&m=2026-11');
  await C.waitForSelector('#archivo', { state: 'attached', timeout: 20000 }).catch(() => {});
  ver('El cliente ve qué mes le pidieron', /Te pidió las facturas de noviembre de 2026/.test(await C.textContent('#t')) && (await C.getAttribute('#nota', 'placeholder')) === 'Ej: son las de noviembre', await C.textContent('#t'));
  await C.goto('file://' + SUBIR + '?e=' + ids.D); await C.waitForSelector('#archivo', { state: 'attached', timeout: 20000 }).catch(() => {});
  ver('Sin mes, no dice nada', !(await C.$('#mesPedido')), null);

  // Editar: teléfono
  await K.evaluate(() => { const e = Array.from(document.querySelectorAll('.recEnl')).find(x => /Ferretería/.test(x.textContent)); e.querySelector('[data-a="editar"]').click(); }); await espera(300);
  ver('✏️ del enlace tiene el WhatsApp', await K.evaluate(() => document.getElementById('recEdTel').value) === '8888-1111', null);
  await K.fill('#recEdTel', '8888 9999'); await boton(K, 'Guardar'); await espera(1500);
  ver('…y lo guarda', (await K.evaluate(id => firestoreDB.collection('recepciones').doc(id).get().then(d => d.data().telefono), ids.A)) === '8888 9999', null);
  // Nuevo enlace con teléfono
  await K.evaluate(() => abrirRecepcionFacturas()); await espera(2500);
  await boton(K, '➕ Nuevo enlace para un cliente'); await espera(300);
  await K.fill('#recCli', 'Librería Central'); await K.fill('#recTel', '8555 1212');
  await boton(K, 'Crear enlace');
  await K.waitForFunction(() => /Enlace listo/.test(document.getElementById('mcrPanelTitulo').textContent), null, { timeout: 15000 }).catch(() => {});
  await boton(K, '💬 WhatsApp'); await espera(500);
  ab = await K.evaluate(() => window.__abiertos.slice());
  ver('Enlace nuevo con WhatsApp: el mensaje va directo a su número', /^https:\/\/wa\.me\/50685551212\?text=/.test(ab[ab.length - 1]), ab[ab.length - 1]);

  // Inglés
  await K.evaluate(() => i18nAplicarIdioma('en'));
  await K.evaluate(() => recCargar().then(e => recPedirMes(e))); await espera(2500);
  ver('En inglés', /Request this month's invoices/.test(await cuerpo(K)) && /Invoices for/.test(await cuerpo(K)), (await cuerpo(K)).slice(0, 200));
  await K.evaluate(() => i18nAplicarIdioma('es'));
  ver('Sin errores en las páginas', errores.length === 0, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

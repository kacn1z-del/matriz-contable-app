// Recepción de facturas, de punta a punta con los emuladores de Firestore y de inicio de sesión
// (las reglas de firestore.rules puestas): la contadora crea un enlace, el cliente sube sin cuenta
// en recibir-facturas.html, y la contadora ve, registra, pausa y borra.
//   npx firebase emulators:exec --only firestore,auth --project demo-matriz "node p40-recepcion.js"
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
async function subir(page, files, nota) {
  await page.setInputFiles('#archivo', files);
  await page.waitForFunction(n => document.querySelectorAll('#lista li').length >= n, files.length, { timeout: 15000 });
  await espera(300);
  if (nota) await page.fill('#nota', nota);
}

(async () => {
  const reglas = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
  const rr = await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: reglas }] } }) });
  if (!rr.ok) throw new Error('El emulador no aceptó las reglas: ' + await rr.text());
  await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROYECTO}/accounts`, { method: 'DELETE' });
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const errores = [];
  // La contadora, con la app y su cuenta
  const ctxK = await b.newContext({ viewport: { width: 1200, height: 900 }, acceptDownloads: true });
  const K = await ctxK.newPage();
  K.on('pageerror', e => errores.push('app: ' + e.message));
  K.on('dialog', d => d.accept());
  await ruta(K, true);
  await K.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await K.goto('file://' + HTML);
  await K.waitForFunction(() => typeof abrirRecepcionFacturas === 'function' && typeof firebase !== 'undefined' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await espera(1500);
  await K.evaluate(() => { document.querySelectorAll('.show[id*=Home], .show[id*=home]').forEach(e => e.classList.remove('show')); window.__avisos = []; window.aviso = t => window.__avisos.push(String(t)); window.confirmarPro = () => Promise.resolve(true); });
  ver('Sin cuenta pide iniciar sesión', await K.evaluate(() => { const u = currentUser; currentUser = null; abrirRecepcionFacturas(); currentUser = u; return /Iniciá sesión/.test(window.__avisos.join()); }), null);
  await K.evaluate(async () => { const c = await firebase.auth().createUserWithEmailAndPassword('karla@prueba.cr', 'clave-prueba-123'); await c.user.updateProfile({ displayName: 'Karla Contadora' }); });
  await K.waitForFunction(() => currentUser && currentUser.email === 'karla@prueba.cr', null, { timeout: 15000 });
  ver('Está en el ⋯, en la cinta (Impuestos) y en Mis empresas', await K.evaluate(() => !!document.getElementById('btnRecepcionFacturas')) && /\['Impuestos', \['#btnResumenIVA!', \{ t: 'Recepción de facturas', i: '📥'/.test(fs.readFileSync(HTML, 'utf8')) && /id="ctRecepcion"/.test(fs.readFileSync(HTML, 'utf8')), null);

  let t = await bandeja(K);
  ver('Bandeja vacía: explica cómo empezar', /Todavía no tenés enlaces/.test(t), t);
  // Nuevo enlace desde «Mis empresas»
  await K.evaluate(() => localStorage.setItem('mcr_contador_empresas', JSON.stringify([{ id: 'libroFerreteria', nombre: 'Ferretería El Clavo', cedula: '3-101-123456' }])));
  await boton(K, '➕ Nuevo enlace para un cliente'); await espera(300);
  ver('El nombre de la contadora viene puesto', await K.evaluate(() => document.getElementById('recYo').value) === 'Karla Contadora', null);
  await K.selectOption('#recEmp', '0');
  ver('Elegir la empresa llena nombre y cédula', await K.evaluate(() => document.getElementById('recCli').value === 'Ferretería El Clavo' && document.getElementById('recCed').value === '3-101-123456'), null);
  await boton(K, 'Crear enlace');
  await K.waitForFunction(() => /Enlace listo/.test(document.getElementById('mcrPanelTitulo').textContent), null, { timeout: 15000 }).catch(() => {});
  const link = await K.evaluate(() => (document.querySelector('.fpLink') || {}).textContent || '');
  const idEnl = (/\?e=([A-Za-z0-9]+)/.exec(link) || [])[1];
  ver('Crea el enlace (página recibir-facturas.html?e=…)', /^https:\/\/kacn1z-del\.github\.io\/matriz-contable-app\/assets\/recibir-facturas\.html\?e=[A-Za-z0-9]{20}$/.test(link), link);

  // El cliente, sin cuenta
  const ctxC = await b.newContext({ viewport: { width: 400, height: 860 } });
  const C = await ctxC.newPage();
  C.on('pageerror', e => errores.push('cliente: ' + e.message));
  C.on('dialog', d => d.accept());
  await ruta(C, false);
  await C.goto('file://' + SUBIR + '?e=' + idEnl);
  await C.waitForSelector('#archivo', { state: 'attached', timeout: 20000 }).catch(() => {});
  ver('El cliente ve a quién le manda: «Para Karla Contadora · de Ferretería El Clavo»', /Para Karla Contadora · de Ferretería El Clavo/.test(await C.textContent('#t')), await C.textContent('#t'));
  await subir(C, [archivo('compra.xml', COMPRA, 'text/xml'), archivo('venta.xml', VENTA, 'text/xml'), archivo('respuesta.xml', HACIENDA, 'text/xml'), archivo('factura.pdf', '%PDF-1.4\n% prueba\n', 'application/pdf'),
    archivo('foto.png', PNG, 'image/png'), archivo('notas.txt', 'hola', 'text/plain'), archivo('enorme.pdf', Buffer.alloc(900000, 65), 'application/pdf')], 'Compras de noviembre');
  const lis = await C.$$eval('#lista li', l => l.map(x => x.textContent));
  ver('Antes de enviar muestra qué es cada XML', /Factura de Distribuidora Sol S\.A\. · ₡113.000,00/.test(lis[0].replace(/\s/g, ' ').replace(/(\d) (\d)/g, '$1.$2')) && /Respuesta de Hacienda: Aceptado/.test(lis[2]), lis);
  ver('No acepta otros tipos de archivo ni los de más de ~730 KB', /Solo se aceptan XML, PDF o fotos/.test(lis[5]) && /el máximo es/.test(lis[6]), lis.slice(5));
  if (process.env.CAPTURAS) await C.screenshot({ path: process.env.CAPTURAS + '/cliente.png', fullPage: true });
  await C.click('#enviar');
  await C.waitForFunction(() => /¡Listo!/.test(document.getElementById('t').textContent) || /problema/.test(document.getElementById('t').textContent), null, { timeout: 30000 }).catch(() => {});
  ver('Envía los 5 buenos: «¡Listo! Se enviaron 5 archivos»', /¡Listo! Se enviaron 5 archivos a Karla Contadora/.test(await C.textContent('#t')), await C.textContent('#t'));
  await C.click('#otra');
  await subir(C, [archivo('compra-otra-vez.xml', COMPRA, 'text/xml')]);
  await C.click('#enviar');
  await C.waitForFunction(() => /¡Listo!/.test(document.getElementById('t').textContent), null, { timeout: 20000 }).catch(() => {});
  ver('Puede mandar más (y la misma factura otra vez)', /Se envió 1 archivo/.test(await C.textContent('#t')), await C.textContent('#t'));
  const espia = await C.evaluate(id => firebase.firestore().collection('recepciones').doc(id).collection('entradas').get().then(() => 'leyó', e => e.code), idEnl);
  ver('El cliente NO puede ver lo que hay en la bandeja', espia === 'permission-denied', espia);

  // Aviso al entrar
  await K.evaluate(() => { cerrarPanel(); window.__avisos = []; recAvisadoUid = null; });
  await K.waitForFunction(() => window.__avisos.some(a => /Recepción de facturas/.test(a)), null, { timeout: 20000 }).catch(() => {});
  ver('Al entrar avisa: «Te llegaron 6 archivos nuevos»', await K.evaluate(() => window.__avisos.some(a => /Te llegaron 6 archivos nuevos en Recepción de facturas/.test(a))), await K.evaluate(() => window.__avisos));

  // La bandeja
  await K.evaluate(() => { crearSistemaContable(); buildTable(); });
  t = await bandeja(K, 'Distribuidora');
  const tt = t.replace(/\s+/g, ' ');
  if (process.env.CAPTURAS) await K.screenshot({ path: process.env.CAPTURAS + '/bandeja.png' });
  ver('Lista lo que llegó con 6 nuevos', /Ferretería El Clavo · 3-101-123456/.test(tt) && /🟢 recibiendo · 6 archivos · 6 nuevos/.test(tt), tt.slice(0, 400));
  ver('La compra: proveedor, fecha, total, IVA y «Aceptada por Hacienda»', /🧾Compra a Distribuidora Sol S\.A\./.test(tt) && /10\/11\/2026 · Total ₡113.000 · IVA ₡13.000 · ✅ Aceptada por Hacienda/.test(tt.replace(/(\d)[\s ](\d)/g, '$1.$2')), tt);
  ver('La venta (el cliente la emitió) a Juan Pérez, sin respuesta de Hacienda', /💰Venta a Juan Pérez/.test(tt) && /Sin la respuesta de Hacienda/.test(tt), tt);
  ver('La repetida se avisa y solo una copia queda marcada', /⚠ Llegó 2 veces/.test(tt) && await K.evaluate(() => document.querySelectorAll('.recSel[data-tipo="compra"]:checked').length === 1 && document.querySelectorAll('.recSel[data-tipo="compra"]').length === 2), null);
  ver('PDF, foto (como .jpg) y la nota del cliente', /factura\.pdf/.test(tt) && /foto\.jpg/.test(tt) && /«Compras de noviembre»/.test(tt) && /Respuesta de Hacienda: Aceptado/.test(tt), tt);
  // Descargar el PDF
  const [dl] = await Promise.all([K.waitForEvent('download', { timeout: 15000 }).catch(() => null), K.evaluate(() => { const f = Array.from(document.querySelectorAll('.recArch')).find(x => /factura\.pdf/.test(x.textContent)); f.querySelector('[data-a="bajar"]').click(); })]);
  let bajado = ''; if (dl) bajado = fs.readFileSync(await dl.path(), 'utf8');
  ver('Descarga el archivo tal como llegó', dl && dl.suggestedFilename() === 'factura.pdf' && bajado.startsWith('%PDF-1.4'), dl && dl.suggestedFilename());
  // Registrar compras (usa el mismo registro de «Leer XML de compras»)
  await boton(K, '🧾 Registrar compras marcadas');
  await K.waitForFunction(() => /Facturas recibidas \(XML\)/.test(document.getElementById('mcrPanelTitulo').textContent), null, { timeout: 8000 }).catch(() => {});
  ver('Abre el registro de compras con una sola factura', await K.evaluate(() => document.querySelectorAll('#mcrPanelBody .xmlSel').length) === 1, await cuerpo(K));
  await boton(K, 'Registrar seleccionadas'); await espera(1500);
  const asiento = clave => K.evaluate(o => { const d = sheetData.Diario, out = []; for (let r = 3; r < 3000; r++) { if (d[cellId(r, 9)] === undefined) break; if (d[cellId(r, 10)] === o) out.push([d[cellId(r, 2)], +(d[cellId(r, 5)] || 0), +(d[cellId(r, 6)] || 0)]); } return out; }, 'xml-' + clave);
  const a1 = await asiento(C1);
  ver('La compra queda en el Diario (gasto + IVA crédito / proveedores)', a1.length === 3 && /^5/.test(a1[0][0]) && a1[0][1] === 100000 && JSON.stringify(a1.slice(1)) === JSON.stringify([['1.1.04', 13000, 0], ['2.1.01', 0, 113000]]), a1);
  // Ventas
  t = await bandeja(K, 'Distribuidora');
  ver('Después: la compra dice «Ya está en este libro» y no se puede volver a marcar', /✓ Ya está en este libro/.test(t) && await K.evaluate(() => Array.from(document.querySelectorAll('.recSel[data-tipo="compra"]')).every(x => x.disabled)), t.slice(0, 300));
  await boton(K, '💰 Registrar ventas marcadas'); await espera(400);
  ver('Registrar ventas pide cuenta de ingreso y forma de cobro', /Registrar ventas/.test(await cuerpo(K)) && await K.evaluate(() => !!document.getElementById('recVtaCta') && !!document.getElementById('recVtaCobro')), await cuerpo(K));
  await boton(K, 'Registrar'); await espera(1200);
  const a2 = await asiento(C2);
  ver('La venta: Bancos (contado) / Ventas + IVA por pagar', JSON.stringify(a2) === JSON.stringify([['1.1.02', 56500, 0], ['4.1.01', 0, 50000], ['2.1.02', 0, 6500]]), a2);
  // Estado en la nube
  const estados = await K.evaluate(id => firestoreDB.collection('recepciones').doc(id).collection('entradas').get().then(s => s.docs.map(d => d.data().nombre + ':' + d.data().estado).sort()), idEnl);
  ver('En la nube: compra (las 2 copias) y venta marcadas «registrada»', estados.filter(x => /registrada/.test(x)).length === 3 && estados.includes('venta.xml:registrada') && estados.includes('compra.xml:registrada') && estados.includes('compra-otra-vez.xml:registrada'), estados);
  t = await bandeja(K, 'Distribuidora');
  ver('…y ya no cuentan como nuevos (quedan 3: respuesta, PDF y foto)', /6 archivos · 3 nuevos/.test(t.replace(/\s+/g, ' ')), t.slice(0, 200));
  await K.evaluate(() => { const f = Array.from(document.querySelectorAll('.recArch')).find(x => /factura\.pdf/.test(x.textContent)); f.querySelector('[data-a="revisado"]').click(); });
  await espera(1500); t = await cuerpo(K);
  ver('«✓» marca el PDF como revisado', /2 nuevos/.test(t) && /✓ Revisado/.test(t), t.slice(0, 300));
  await K.evaluate(() => { const f = Array.from(document.querySelectorAll('.recArch')).find(x => /foto\.jpg/.test(x.textContent)); f.querySelector('[data-a="quitar"]').click(); });
  await espera(1500); t = await cuerpo(K);
  ver('🗑 borra un archivo de la bandeja (y su contenido)', !/foto\.jpg/.test(t) && /5 archivos/.test(t) && await K.evaluate(id => firestoreDB.collection('recepciones').doc(id).collection('datos').get().then(s => s.size), idEnl) === 5, t.slice(0, 200));

  // Pausar
  await K.evaluate(() => { document.querySelector('.recEnl [data-a="pausa"]').click(); }); await espera(1500);
  ver('Pausar el enlace', /⏸ pausado/.test(await cuerpo(K)), null);
  await C.goto('file://' + SUBIR + '?e=' + idEnl); await espera(2500);
  ver('Pausado: el cliente ve que no está recibiendo', /no está recibiendo facturas por ahora/.test(await C.textContent('#t')), await C.textContent('#t'));
  const forzar = await C.evaluate(id => firebase.firestore().collection('recepciones').doc(id).collection('entradas').doc().set({ nombre: 'x.xml', tipo: 'xml', tam: 1, fecha: Date.now(), nota: '', estado: 'nueva' }).then(() => 'entró', e => e.code), idEnl);
  ver('…y aunque lo intente por su cuenta, no entra nada', forzar === 'permission-denied', forzar);

  // Sin cédula: todo es compra
  await K.evaluate(() => firestoreDB.collection('recepciones').add({ ownerId: currentUser.uid, contador: 'Karla', cliente: 'Sin cédula', cedula: '', empresaId: '', activo: true, creado: 1 }));
  t = await bandeja(K, 'Sin cédula');
  ver('Un enlace sin cédula avisa que todo se toma como compra', /Sin la cédula del cliente, todo lo que llega se toma como compra/.test(t), t.slice(0, 300));

  // Inglés
  await K.evaluate(() => i18nAplicarIdioma('en'));
  t = await bandeja(K, 'Distribuidora');
  ver('En inglés', /Invoice inbox/.test(t) && /New link for a client/.test(t), t.slice(0, 200));
  await K.evaluate(() => i18nAplicarIdioma('es'));

  // Borrar el enlace
  await K.evaluate(() => { cerrarPanel(); });
  t = await bandeja(K, 'Distribuidora');
  await K.evaluate(() => { const e = Array.from(document.querySelectorAll('.recEnl')).find(x => /Ferretería/.test(x.textContent)); e.querySelector('[data-a="borrar"]').click(); });
  await espera(2500);
  // Se revisa la base por dentro (sin reglas): sin el enlace, las reglas ya no dejan ni mirar
  const contar = async sub => { const r = await fetch(`http://127.0.0.1:8085/v1/projects/${PROYECTO}/databases/(default)/documents/recepciones/${idEnl}${sub}`, { headers: { Authorization: 'Bearer owner' } }); const j = await r.json(); return sub ? (j.documents || []).length : r.status !== 404; };
  const queda = [await contar(''), await contar('/entradas'), await contar('/datos')];
  ver('Borrar el enlace borra todo lo que llegó', JSON.stringify(queda) === '[false,0,0]', queda);
  await C.goto('file://' + SUBIR + '?e=' + idEnl); await espera(2500);
  ver('…y el enlace deja de funcionar', /ya no existe/.test(await C.textContent('#t')), await C.textContent('#t'));
  await C.goto('file://' + SUBIR); await espera(800);
  ver('Un enlace incompleto lo dice', /incompleto/.test(await C.textContent('#t')), await C.textContent('#t'));
  ver('Lo registrado en el libro se queda', (await asiento(C1)).length === 3 && (await asiento(C2)).length === 3, null);
  ver('Sin errores en las páginas', errores.length === 0, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

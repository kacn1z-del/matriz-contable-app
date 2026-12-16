// Correo de la Recepción de facturas, con el emulador de Firestore y las reglas puestas:
// la contadora activa el correo de un cliente en la app, al buzón llegan correos que procesa
// el Worker de correo/worker.js (el mismo que corre en Cloudflare) y lo que entra aparece en la bandeja.
//   npx firebase emulators:exec --only firestore,auth --project demo-matriz "node p45-correo.js"
// Necesita postal-mime en correo/ (cd correo && npm install).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const WORKER = path.resolve(__dirname, '../../correo/worker.js');
const PROYECTO = 'demo-matriz', DOMINIO = 'facturas.prueba.cr';
const DOCS = `http://127.0.0.1:8085/v1/projects/${PROYECTO}/databases/(default)/documents`;
const XLSX = fs.readFileSync(require.resolve('xlsx-js-style/dist/xlsx.bundle.js'), 'utf8');
const FB = path.dirname(require.resolve('firebase-9/package.json')) + '/';
const APP = fs.readFileSync(FB + 'firebase-app-compat.js', 'utf8');
const AUTH = fs.readFileSync(FB + 'firebase-auth-compat.js', 'utf8');
const FS = fs.readFileSync(FB + 'firebase-firestore-compat.js', 'utf8') + `
;(function(){ var ini = firebase.initializeApp;
  firebase.initializeApp = function (c, n) { var app = ini.call(firebase, Object.assign({}, c, { projectId: '${PROYECTO}' }), n);
    app.firestore().useEmulator('127.0.0.1', 8085);
    app.auth().useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
    return app; }; })();`;
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 700))); }
const espera = ms => new Promise(r => setTimeout(r, ms));
const dueno = ruta => fetch(DOCS + '/' + ruta, { headers: { Authorization: 'Bearer owner' } }).then(r => r.status === 404 ? null : r.json());
const docsDe = async ruta => ((await dueno(ruta)) || {}).documents || [];

const C1 = '50610112600310199999900100001010000000001100000001';
const COMPRA = `<?xml version="1.0" encoding="utf-8"?>
<FacturaElectronica xmlns="https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/facturaElectronica">
<Clave>${C1}</Clave><FechaEmision>2026-11-10T10:00:00-06:00</FechaEmision>
<Emisor><Nombre>Distribuidora Sol S.A.</Nombre><Identificacion><Tipo>02</Tipo><Numero>3101999999</Numero></Identificacion></Emisor>
<Receptor><Nombre>Ferretería El Clavo</Nombre><Identificacion><Tipo>02</Tipo><Numero>3101123456</Numero></Identificacion></Receptor>
<CondicionVenta>02</CondicionVenta>
<ResumenFactura><CodigoTipoMoneda><CodigoMoneda>CRC</CodigoMoneda><TipoCambio>1</TipoCambio></CodigoTipoMoneda><TotalImpuesto>13000.00</TotalImpuesto><TotalComprobante>113000.00</TotalComprobante></ResumenFactura>
</FacturaElectronica>`;
const HACIENDA = `<?xml version="1.0" encoding="utf-8"?><MensajeHacienda xmlns="https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/mensajeHacienda"><Clave>${C1}</Clave><EstadoMensaje>Aceptado</EstadoMensaje></MensajeHacienda>`;
const PDF = Buffer.from('%PDF-1.4\n% factura de prueba \xe1\n', 'latin1');
const LOGO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEJMDKiCcAYAA0KAgHkG7j7AAAAAElFTkSuQmCC', 'base64');

// Arma un correo MIME como los que mandan los sistemas de facturación
function correo({ de, para, asunto, adjuntos }) {
  const B = 'limite-' + Math.random().toString(36).slice(2);
  const partes = ['Content-Type: text/html; charset=utf-8\r\n\r\n<p>Adjuntamos su comprobante electrónico.</p><img src="cid:logo1">'];
  for (const a of adjuntos) {
    const b64 = Buffer.from(a.datos).toString('base64').replace(/.{76}/g, '$&\r\n');
    partes.push(`Content-Type: ${a.mime}; name="${a.nombre}"\r\nContent-Transfer-Encoding: base64\r\n` +
      (a.inline ? `Content-ID: <logo1>\r\nContent-Disposition: inline; filename="${a.nombre}"` : `Content-Disposition: attachment; filename="${a.nombre}"`) + '\r\n\r\n' + b64);
  }
  return `From: Sistema de Facturación <${de}>\r\nTo: ${para}\r\nSubject: ${asunto}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="${B}"\r\n\r\n` +
    partes.map(p => `--${B}\r\n${p}\r\n`).join('') + `--${B}--\r\n`;
}
async function mandar(w, para, datos) {
  let rechazo = null;
  const env = { FIREBASE_PROJECT: PROYECTO, FIRESTORE_BASE: 'http://127.0.0.1:8085/v1' };
  const msg = { from: datos.de, to: para, raw: correo(Object.assign({ para }, datos)), setReject: m => { rechazo = m; } };
  const r = await w.procesarCorreo(msg, env);
  return Object.assign({ rechazoTexto: rechazo }, r);
}

(async () => {
  const w = await import(WORKER);
  const reglas = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
  const rr = await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: reglas }] } }) });
  if (!rr.ok) throw new Error('El emulador no aceptó las reglas: ' + await rr.text());
  await fetch(DOCS, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
  await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROYECTO}/accounts`, { method: 'DELETE' });

  // Partes sueltas del Worker
  ver('Worker: saca el alias de la dirección (mayúsculas y alias+algo)', w.aliasDe('Ferre-AB12+fe@x.cr') === 'ferre-ab12' && w.aliasDe('<otro-1234@x.cr>') === 'otro-1234', null);
  ver('Worker: reconoce XML, PDF y fotos, y no los logos del cuerpo', w.tipoDe('a.XML', '') === 'xml' && w.tipoDe('x', 'application/pdf') === 'pdf' && w.tipoDe('f.jpg', 'image/jpeg') === 'imagen' && w.tipoDe('logo.png', 'image/png', true) === '' && w.tipoDe('n.txt', 'text/plain') === '', null);

  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const errores = [];
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const K = await ctx.newPage();
  K.on('pageerror', e => errores.push(e.message));
  await K.route('**/*', r => {
    const url = r.request().url();
    if (url.startsWith('file:') || url.startsWith('http://127.0.0.1')) return r.continue();
    if (/xlsx/.test(url)) return r.fulfill({ body: XLSX, contentType: 'application/javascript' });
    if (/firebase-app-compat/.test(url)) return r.fulfill({ body: APP, contentType: 'application/javascript' });
    if (/firebase-auth-compat/.test(url)) return r.fulfill({ body: AUTH, contentType: 'application/javascript' });
    if (/firebase-firestore-compat/.test(url)) return r.fulfill({ body: FS, contentType: 'application/javascript' });
    if (/firebase|jspdf/.test(url)) return r.fulfill({ body: '', contentType: 'application/javascript' });
    return r.abort();
  });
  await K.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await K.goto('file://' + HTML);
  await K.waitForFunction(() => typeof abrirRecepcionFacturas === 'function' && typeof firebase !== 'undefined' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await espera(1500);
  await K.evaluate(() => { document.querySelectorAll('.show[id*=Home], .show[id*=home]').forEach(e => e.classList.remove('show')); window.__avisos = []; window.aviso = t => window.__avisos.push(String(t)); window.confirmarPro = () => Promise.resolve(true); window.__abiertos = []; window.abrirEnlaceExterno = u => window.__abiertos.push(u); });
  await K.evaluate(async () => { const c = await firebase.auth().createUserWithEmailAndPassword('karla@prueba.cr', 'clave-prueba-123'); await c.user.updateProfile({ displayName: 'Karla Contadora' }); });
  await K.waitForFunction(() => currentUser && currentUser.email === 'karla@prueba.cr', null, { timeout: 15000 });
  const idEnl = await K.evaluate(() => firestoreDB.collection('recepciones').add({ ownerId: currentUser.uid, contador: 'Karla Contadora', cliente: 'Ferretería El Clavo', cedula: '3-101-123456', telefono: '8888 1234', empresaId: '', activo: true, creado: Date.now() }).then(r => r.id));
  const cuerpo = () => K.evaluate(() => document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent + ' | ' + document.getElementById('mcrPanelBody').textContent : '(cerrado)');
  const bandeja = async (txt) => {
    await K.evaluate(() => abrirRecepcionFacturas());
    await K.waitForFunction(t => document.getElementById('recNuevo') && document.getElementById('mcrPanelBody').textContent.indexOf(t) !== -1 && !/Buscando lo que te mandaron/.test(document.getElementById('mcrPanelBody').textContent), txt || 'Nuevo enlace', { timeout: 15000 }).catch(() => {});
    return (await cuerpo()).replace(/\s+/g, ' ');
  };
  const boton = t => K.evaluate(t => { const x = Array.from(document.querySelectorAll('#mcrPanelFoot button, #mcrPanelBody button')).find(y => y.textContent.trim() === t); if (!x) return false; x.click(); return true; }, t);

  let t = await bandeja('Ferretería');
  ver('Sin dominio configurado, la opción de correo no aparece', !/Activar correo|📧/.test(t), t);

  await K.evaluate(d => { RECEPCION_CORREO_DOMINIO = d; }, DOMINIO);
  t = await bandeja('Activar correo');
  ver('Con dominio: cada cliente tiene «📧 Activar correo»', /📧 Activar correo Una dirección para que las facturas lleguen solas/.test(t), t);
  await boton('📧 Activar correo');
  await K.waitForFunction(() => /Correo de/.test(document.getElementById('mcrPanelTitulo').textContent), null, { timeout: 15000 }).catch(() => {});
  const dir = await K.evaluate(() => (document.getElementById('recDirCorreo') || {}).textContent || '');
  ver('Crea la dirección con el nombre del cliente: ferreteria-el-clavo-xxxx@' + DOMINIO, new RegExp('^ferreteria-el-clavo-[a-z0-9]{4}@' + DOMINIO.replace(/\./g, '\\.') + '$').test(dir), dir);
  const alias = dir.split('@')[0];
  const buz = await dueno('buzones/' + alias), recep = await dueno('recepciones/' + idEnl);
  ver('Guarda el buzón (enlace y dueña) y el alias en el enlace', buz && buz.fields.enlace.stringValue === idEnl && recep.fields.correo.stringValue === alias, { buz, recep: recep && recep.fields.correo });
  await boton('💬 WhatsApp');
  const wa = await K.evaluate(() => window.__abiertos.pop() || '');
  ver('Se la manda al cliente por WhatsApp, a su número', wa.startsWith('https://wa.me/50688881234?text=') && decodeURIComponent(wa).includes('poné este correo en tu sistema de facturación') && decodeURIComponent(wa).includes(dir), wa);

  // Llega un correo como los del sistema de facturación
  let r = await mandar(w, dir.replace(alias, alias.toUpperCase() + '+fe'), {
    de: 'facturacion@sol.cr', asunto: 'Factura electrónica 00100001010000000001',
    adjuntos: [{ nombre: 'logo.png', mime: 'image/png', datos: LOGO, inline: true }, { nombre: 'FE-0001.xml', mime: 'application/xml', datos: COMPRA },
      { nombre: 'FE-0001.pdf', mime: 'application/pdf', datos: PDF }, { nombre: 'FE-0001-respuesta.xml', mime: 'text/xml', datos: HACIENDA },
      { nombre: 'leame.txt', mime: 'text/plain', datos: 'hola' }, { nombre: 'catalogo.pdf', mime: 'application/pdf', datos: Buffer.alloc(900000, 65) }]
  });
  ver('El correo entra: XML, PDF y respuesta de Hacienda (sin logo, txt ni el PDF enorme)', !r.rechazoTexto && JSON.stringify(r.guardados) === JSON.stringify(['FE-0001.xml', 'FE-0001.pdf', 'FE-0001-respuesta.xml']) && JSON.stringify(r.grandes) === '["catalogo.pdf"]', r);
  const ents = await docsDe('recepciones/' + idEnl + '/entradas');
  const pdfEnt = ents.find(d => d.fields.nombre.stringValue === 'FE-0001.pdf');
  const pdfDatos = pdfEnt && await dueno('recepciones/' + idEnl + '/datos/' + pdfEnt.name.split('/').pop());
  ver('El PDF llega idéntico', pdfDatos && Buffer.from(pdfDatos.fields.datos.stringValue, 'base64').equals(PDF), null);
  ver('Las entradas son como las del enlace (nueva, tipo, tamaño, fecha)', ents.length === 3 && ents.every(d => d.fields.estado.stringValue === 'nueva' && d.fields.tam.integerValue > 0 && Math.abs(Date.now() - d.fields.fecha.integerValue) < 120000), ents.map(d => d.fields));

  t = await bandeja('Distribuidora');
  ver('En la bandeja: la compra leída del XML, aceptada por Hacienda', /Compra a Distribuidora Sol S\.A\..*✅ Aceptada por Hacienda/.test(t), t);
  ver('La nota dice de quién y qué asunto, y qué no entró', /«Por correo de facturacion@sol\.cr: Factura electrónica 00100001010000000001 \(no entró por pesar mucho: catalogo\.pdf\)»/.test(t), t);
  ver('Muestra la dirección activa del cliente', t.includes('📧 ' + dir) && /Desactivar/.test(t), t);

  r = await mandar(w, 'nadie-zz99@' + DOMINIO, { de: 'x@y.cr', asunto: 'hola', adjuntos: [{ nombre: 'a.xml', mime: 'text/xml', datos: COMPRA }] });
  ver('Una dirección que no existe se rechaza', r.rechazo === 'alias' && /no existe/.test(r.rechazoTexto), r);
  r = await mandar(w, dir, { de: 'x@y.cr', asunto: 'Saludos', adjuntos: [{ nombre: 'leame.txt', mime: 'text/plain', datos: 'hola' }] });
  ver('Sin factura adjunta se rechaza con el motivo', r.rechazo === 'sinAdjuntos' && /No venía ninguna factura adjunta/.test(r.rechazoTexto), r);
  r = await mandar(w, dir, { de: 'x@y.cr', asunto: 'Grande', adjuntos: [{ nombre: 'escaneo.pdf', mime: 'application/pdf', datos: Buffer.alloc(900000, 66) }] });
  ver('Si todo pesa mucho se rechaza y dice que use el enlace', r.rechazo === 'grandes' && /pesan más de 732 KB: mandalos por el enlace/.test(r.rechazoTexto), r);

  // Pausado
  await K.evaluate(id => recCol(id).update({ activo: false }), idEnl);
  r = await mandar(w, dir, { de: 'facturacion@sol.cr', asunto: 'Otra', adjuntos: [{ nombre: 'FE-0002.xml', mime: 'application/xml', datos: COMPRA }] });
  ver('Con el enlace pausado, el correo se rechaza', r.rechazo === 'pausado' && /pausó/.test(r.rechazoTexto), r);
  ver('…y no entra nada', (await docsDe('recepciones/' + idEnl + '/entradas')).length === 3 && (await docsDe('recepciones/' + idEnl + '/datos')).length === 3, null);
  await K.evaluate(id => recCol(id).update({ activo: true }), idEnl);

  // Desactivar
  t = await bandeja('Desactivar');
  await boton('Desactivar');
  await K.waitForFunction(() => window.__avisos.some(a => /Correo desactivado/.test(a)), null, { timeout: 15000 }).catch(() => {});
  await K.waitForFunction(() => document.getElementById('recNuevo') && !/Buscando lo que te mandaron/.test(document.getElementById('mcrPanelBody').textContent), null, { timeout: 15000 }).catch(() => {});
  await espera(500);
  ver('Desactivar borra el buzón y lo quita del enlace', !(await dueno('buzones/' + alias)) && (await dueno('recepciones/' + idEnl)).fields.correo.stringValue === '', null);
  r = await mandar(w, dir, { de: 'facturacion@sol.cr', asunto: 'Otra', adjuntos: [{ nombre: 'FE-0003.xml', mime: 'application/xml', datos: COMPRA }] });
  ver('A la dirección vieja ya no entra nada', r.rechazo === 'alias', r);
  t = await bandeja('Activar correo');
  ver('Vuelve a ofrecer «📧 Activar correo»; lo que llegó se queda', /📧 Activar correo/.test(t) && /Distribuidora/.test(t), t);

  // Otra persona no puede usar el buzón de otro enlace ni ver nada
  await boton('📧 Activar correo');
  await K.waitForFunction(() => /Correo de/.test(document.getElementById('mcrPanelTitulo').textContent), null, { timeout: 15000 }).catch(() => {});
  const dir2 = await K.evaluate(() => (document.getElementById('recDirCorreo') || {}).textContent || '');
  ver('Una dirección nueva es distinta a la anterior', dir2 && dir2 !== dir, [dir, dir2]);

  // Borrar el enlace borra su buzón
  await K.evaluate(() => cerrarPanel());
  t = await bandeja('Ferretería');
  await K.evaluate(() => { const x = document.querySelector('.recEnl > .fpBotones [data-a="borrar"]'); x && x.click(); });
  await K.waitForFunction(() => window.__avisos.some(a => /Enlace borrado/.test(a)), null, { timeout: 15000 }).catch(() => {});
  ver('Borrar el enlace borra también su buzón', !(await dueno('recepciones/' + idEnl)) && !(await dueno('buzones/' + dir2.split('@')[0])), null);

  ver('Sin errores en la página', errores.length === 0, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

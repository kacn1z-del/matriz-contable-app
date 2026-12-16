// Leer fotos y PDF de facturas en la bandeja de Recepción de facturas, con el lector de texto de verdad
// (Tesseract.js y pdf.js desde node_modules) y los emuladores de Firestore y de inicio de sesión.
//   npm i --no-save tesseract.js@5.1.1 @tesseract.js-data/spa@1.0.0 @tesseract.js-data/eng@1.0.0 pdfjs-dist@3.11.174 jspdf@2.5.1
//   npx firebase emulators:exec --only firestore,auth --project demo-matriz "node p42-leer-facturas.js"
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

const NM = path.resolve(__dirname, 'node_modules') + '/';
const tipoDe = f => /\.wasm$/.test(f) ? 'application/wasm' : /\.gz$/.test(f) ? 'application/gzip' : 'application/javascript';
// Tesseract, su idioma y pdf.js salen de node_modules (en la app vienen de jsdelivr y cdnjs)
async function ruta(ctx) {
  await ctx.route('**/*', r => {
    const url = r.request().url();
    if (url.startsWith('file:') || url.startsWith('http://127.0.0.1') || url.startsWith('blob:') || url.startsWith('data:')) return r.continue();
    let m = /cdn\.jsdelivr\.net\/npm\/((?:@[^/]+\/)?[^@/]+)(?:@[^/]+)?\/(.+)$/.exec(url);
    if (m) { const f = NM + m[1] + '/' + m[2]; if (fs.existsSync(f)) return r.fulfill({ body: fs.readFileSync(f), contentType: tipoDe(f), headers: { 'Access-Control-Allow-Origin': '*' } }); }
    m = /cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/[^/]+\/(.+)$/.exec(url);
    if (m) return r.fulfill({ body: fs.readFileSync(NM + 'pdfjs-dist/build/' + m[1]), contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' } });
    if (/xlsx/.test(url)) return r.fulfill({ body: XLSX, contentType: 'application/javascript' });
    if (/firebase-app-compat/.test(url)) return r.fulfill({ body: APP, contentType: 'application/javascript' });
    if (/firebase-auth-compat/.test(url)) return r.fulfill({ body: AUTH, contentType: 'application/javascript' });
    if (/firebase-firestore-compat/.test(url)) return r.fulfill({ body: conEmulador(true), contentType: 'application/javascript' });
    if (/firebase|jspdf/.test(url)) return r.fulfill({ body: '', contentType: 'application/javascript' });
    // La consulta de la cédula del proveedor en Hacienda es aparte (p43); la foto no sale del equipo
    if (!/guia\/indice\.json|api\.hacienda\.go\.cr\/fe\/ae\?identificacion=\d+$/.test(url)) fuera.push(url);
    return r.abort();
  });
}
const fuera = [];
const cuerpo = page => page.evaluate(() => document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent + ' | ' + document.getElementById('mcrPanelBody').textContent : '(cerrado)');
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button, #mcrPanelBody button')).find(x => x.textContent.trim() === t); if (!b) return false; b.click(); return true; }, texto);
async function bandeja(page, esperar) {
  await page.evaluate(() => abrirRecepcionFacturas());
  await page.waitForFunction(t => document.getElementById('mcrPanelBody').textContent.indexOf(t) !== -1 && !/Buscando lo que te mandaron/.test(document.getElementById('mcrPanelBody').textContent), esperar || 'Nuevo enlace', { timeout: 15000 }).catch(() => {});
  return cuerpo(page);
}
const C1 = '50610112600310199999900100001010000000123100000001';
const FOTO = ['DISTRIBUIDORA SOL S.A.', 'Cedula Juridica: 3-101-999999', 'Tel: 2222-3333', 'San Jose, Costa Rica', 'FACTURA ELECTRONICA', 'Consecutivo: 00100001010000000123',
  'Clave: ' + C1, 'Fecha: 10/11/2026 10:32', 'Cliente: Ferreteria El Clavo', 'Ced: 3-101-123456', '', 'Cant  Descripcion          Total', '2     Cemento 50kg      10.000,00',
  '1     Varilla           90.000,00', '', 'Subtotal              100.000,00', 'IVA 13%                13.000,00', 'TOTAL                 113.000,00', 'Condicion: Contado'];
const PDF_TXT = ['SODA LA TICA', 'Juan Mora Rojas   Ced. 1-0987-0654', 'Tiquete No. 4581', 'Fecha 03-12-2026', 'Casado pollo        3.500,00', 'Refresco              900,00',
  'SUBTOTAL            4.400,00', 'I.V.A.                572,00', 'Total a pagar       4.972,00'];
function pdfDeTexto(lineas) {
  const { jsPDF } = require('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'letter' }); doc.setFont('helvetica'); doc.setFontSize(12);
  lineas.forEach((l, i) => doc.text(l, 60, 70 + i * 20));
  return Buffer.from(doc.output('arraybuffer')).toString('base64');
}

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
  await K.waitForFunction(() => typeof recLeerArchivo === 'function' && typeof firebase !== 'undefined' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await espera(1500);
  await K.evaluate(() => { document.querySelectorAll('.show[id*=Home], .show[id*=home]').forEach(e => e.classList.remove('show')); window.__avisos = []; window.aviso = t => window.__avisos.push(String(t)); window.confirmarPro = () => Promise.resolve(true); });
  await K.evaluate(async () => { const c = await firebase.auth().createUserWithEmailAndPassword('karla@prueba.cr', 'clave-prueba-123'); await c.user.updateProfile({ displayName: 'Karla Contadora' }); });
  await K.waitForFunction(() => currentUser && currentUser.email === 'karla@prueba.cr', null, { timeout: 15000 });
  await K.evaluate(() => { crearSistemaContable(); buildTable(); });

  // La foto de una factura en papel (dibujada) y un PDF con texto, subidos al enlace del cliente
  const pdf64 = pdfDeTexto(PDF_TXT);
  const ids = await K.evaluate(async ([lineas, pdf64]) => {
    const cv = document.createElement('canvas'); cv.width = 1100; cv.height = 60 + lineas.length * 46;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.fillStyle = '#111'; cx.font = '28px Arial';
    lineas.forEach((l, i) => cx.fillText(l, 40, 60 + i * 46));
    const foto64 = cv.toDataURL('image/jpeg', 0.9).split(',')[1];
    const db = firestoreDB;
    const ref = await db.collection('recepciones').add({ ownerId: currentUser.uid, contador: 'Karla', cliente: 'Ferretería El Clavo', cedula: '3-101-123456', empresaId: '', activo: true, creado: 1 });
    const subir = async (nombre, tipo, datos) => { const a = ref.collection('entradas').doc(); await ref.collection('datos').doc(a.id).set({ datos }); await a.set({ nombre, tipo, tam: datos.length, fecha: Date.now(), nota: '', estado: 'nueva' }); return a.id; };
    return { enl: ref.id, foto: await subir('factura-papel.jpg', 'imagen', foto64), pdf: await subir('tiquete.pdf', 'pdf', pdf64) };
  }, [FOTO, pdf64]);

  let t = await bandeja(K, 'factura-papel');
  ver('Fotos y PDF dicen «Tocá 🔎 para leerla» y tienen el botón 🔎', (t.match(/Tocá 🔎 para leerla y registrarla/g) || []).length === 2 && await K.evaluate(() => document.querySelectorAll('.recAcc [data-a="leer"]').length) === 2, t.slice(0, 500));

  // Cancelar a medio camino vuelve a la bandeja y no aparece nada después
  await K.evaluate(() => { const f = Array.from(document.querySelectorAll('.recArch')).find(x => /factura-papel/.test(x.textContent)); f.querySelector('[data-a="leer"]').click(); });
  await espera(300);
  ver('Muestra el avance y que se lee en el equipo', /Leyendo factura-papel\.jpg/.test(await cuerpo(K)) && /el archivo no se manda a ningún lado/.test(await cuerpo(K)), await cuerpo(K));
  await boton(K, 'Cancelar');
  await K.waitForFunction(() => /Nuevo enlace/.test(document.getElementById('mcrPanelBody').textContent), null, { timeout: 15000 }).catch(() => {});
  await espera(8000);
  ver('Cancelar vuelve a la bandeja y la lectura no la tapa', /Recepción de facturas/.test(await cuerpo(K)), (await cuerpo(K)).slice(0, 100));

  // La foto, con el lector de verdad
  const t0 = Date.now();
  await K.evaluate(() => { const f = Array.from(document.querySelectorAll('.recArch')).find(x => /factura-papel/.test(x.textContent)); f.querySelector('[data-a="leer"]').click(); });
  await K.waitForFunction(() => /Revisá la factura|⚠/.test(document.getElementById('mcrPanelTitulo').textContent + (document.getElementById('recOcrEstado') || {}).textContent), null, { timeout: 180000 }).catch(() => {});
  const seg = Math.round((Date.now() - t0) / 1000);
  const campos = () => K.evaluate(() => ['recFTipo', 'recFProv', 'recFCed', 'recFFecha', 'recFNum', 'recFTotal', 'recFIva', 'recFCuenta', 'recFPago'].reduce((o, k) => { const x = document.getElementById(k); o[k.slice(4)] = x ? x.value : null; return o; }, {}));
  let c = await campos();
  console.log('      (foto leída en ' + seg + ' s)', JSON.stringify(c));
  if (process.env.CAPTURAS) await K.screenshot({ path: process.env.CAPTURAS + '/leida-foto.png' });
  ver('Lee de la foto el proveedor y la cédula del emisor (no la del cliente)', /DISTRIBUIDORA SOL S\.?A/i.test(c.Prov) && c.Ced === '3101999999', c);
  ver('Lee la fecha, el total y el IVA', c.Fecha === '2026-11-10' && c.Total === '113000.00' && c.Iva === '13000.00', c);
  ver('Es una compra (la emitió otro) y contado → Bancos', c.Tipo === 'compra' && c.Pago === 'bancos', c);
  t = await cuerpo(K);
  ver('Avisa que la lectura de fotos no es perfecta y hay que compararla', /La lectura de fotos no es perfecta\. Compará cada dato con la factura antes de registrar/.test(t), t.slice(0, 300));
  const claveLeida = /Tiene clave de factura electrónica \(…(\d{10})\)/.exec(t);
  ver('Encuentra la clave de 50 dígitos', claveLeida && claveLeida[1] === C1.slice(-10), claveLeida);
  ver('Muestra la foto al lado y el texto leído', await K.evaluate(() => /^data:image\/jpeg;base64,/.test(document.getElementById('recFVista').src) && document.getElementById('recFTexto').textContent.length > 100), null);
  ver('La base se calcula sola: total − IVA y el % de IVA', /Base \(total − IVA\): ₡100[\s ]000 · IVA del 13 %/.test(await K.textContent('#recFBase')), await K.textContent('#recFBase'));
  await boton(K, 'Registrar'); await espera(1200);
  const asiento = o => K.evaluate(o => { const d = sheetData.Diario, out = []; for (let r = 3; r < 3000; r++) { if (d[cellId(r, 9)] === undefined) break; if (d[cellId(r, 10)] === o) out.push([d[cellId(r, 2)], +(d[cellId(r, 5)] || 0), +(d[cellId(r, 6)] || 0)]); } return out; }, o);
  const a1 = await asiento('xml-' + C1);
  ver('Registra la compra con la clave: gasto + IVA crédito / Bancos', a1.length === 3 && /^5/.test(a1[0][0]) && a1[0][1] === 100000 && JSON.stringify(a1.slice(1)) === JSON.stringify([['1.1.04', 13000, 0], ['1.1.02', 0, 113000]]), a1);
  ver('Avisa en la barra', /Compra registrada desde la foto: DISTRIBUIDORA SOL/i.test(await K.textContent('#saveStatus')), await K.textContent('#saveStatus'));

  t = await bandeja(K, 'factura-papel');
  ver('En la bandeja: «Compra a DISTRIBUIDORA SOL (de foto)» y «Ya está en este libro»', /Compra a DISTRIBUIDORA SOL S\.?A\.? \(de foto\)/i.test(t) && /Total ₡113[\s ]000 · (🏛[^·]+· )?✓ Ya está en este libro/.test(t), t.slice(0, 600));
  ver('En la nube queda «registrada»', (await K.evaluate(o => firestoreDB.collection('recepciones').doc(o.enl).collection('entradas').doc(o.foto).get().then(d => d.data().estado), ids)) === 'registrada', null);

  // El XML de la misma factura llega después: no se registra dos veces
  const XML = `<?xml version="1.0" encoding="utf-8"?><FacturaElectronica xmlns="https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/facturaElectronica"><Clave>${C1}</Clave><FechaEmision>2026-11-10T10:32:00-06:00</FechaEmision><Emisor><Nombre>Distribuidora Sol S.A.</Nombre><Identificacion><Tipo>02</Tipo><Numero>3101999999</Numero></Identificacion></Emisor><Receptor><Nombre>Ferretería El Clavo</Nombre><Identificacion><Tipo>02</Tipo><Numero>3101123456</Numero></Identificacion></Receptor><CondicionVenta>01</CondicionVenta><ResumenFactura><CodigoTipoMoneda><CodigoMoneda>CRC</CodigoMoneda><TipoCambio>1</TipoCambio></CodigoTipoMoneda><TotalImpuesto>13000.00</TotalImpuesto><TotalComprobante>113000.00</TotalComprobante></ResumenFactura></FacturaElectronica>`;
  await K.evaluate(async ([o, x]) => { const r = firestoreDB.collection('recepciones').doc(o.enl), a = r.collection('entradas').doc(); await r.collection('datos').doc(a.id).set({ datos: btoa(unescape(encodeURIComponent(x))) }); await a.set({ nombre: 'factura.xml', tipo: 'xml', tam: 10, fecha: Date.now(), nota: '', estado: 'nueva' }); }, [ids, XML]);
  t = await bandeja(K, 'factura.xml');
  ver('Si después llega el XML, sale «Ya está en este libro» y no se puede marcar', /Compra a Distribuidora Sol S\.A\..*✓ Ya está en este libro/.test(t.replace(/\s+/g, ' ')) && await K.evaluate(() => document.querySelector('.recSel[data-tipo="compra"]').disabled), t.slice(0, 600));

  // El PDF con texto
  await K.evaluate(() => { const f = Array.from(document.querySelectorAll('.recArch')).find(x => /tiquete\.pdf/.test(x.textContent)); f.querySelector('[data-a="leer"]').click(); });
  await K.waitForFunction(() => /Revisá la factura/.test(document.getElementById('mcrPanelTitulo').textContent) || /⚠/.test((document.getElementById('recOcrEstado') || {}).textContent || ''), null, { timeout: 60000 }).catch(() => {});
  c = await campos(); t = await cuerpo(K);
  ver('PDF con texto: se lee directo, sin reconocer imagen («Leída del texto del PDF»)', /Leída del texto del PDF/.test(t), t.slice(0, 300));
  ver('PDF: Soda La Tica, cédula física, fecha, total e IVA', c.Prov === 'SODA LA TICA' && c.Ced === '109870654' && c.Fecha === '2026-12-03' && c.Total === '4972.00' && c.Iva === '572.00' && c.Num === '4581', c);
  ver('PDF: se ve la primera página al lado', await K.evaluate(() => /^data:image\/jpeg/.test(document.getElementById('recFVista').src)), null);
  // Validaciones
  await K.fill('#recFIva', '9999'); await boton(K, 'Registrar'); await espera(200);
  ver('No deja un IVA mayor que el total', /El IVA tiene que ser menor que el total/.test(await K.textContent('#recFMsg')), await K.textContent('#recFMsg'));
  await K.fill('#recFIva', '572'); await K.fill('#recFProv', ''); await boton(K, 'Registrar'); await espera(200);
  ver('Pide el proveedor', /Escribí el nombre del proveedor/.test(await K.textContent('#recFMsg')), null);
  await K.fill('#recFProv', 'Soda La Tica'); await K.selectOption('#recFPago', 'caja'); await boton(K, 'Registrar'); await espera(1000);
  const a2 = await asiento('foto-' + ids.pdf);
  ver('Registra el tiquete (sin clave: queda con el número del archivo) contra Caja', a2.length === 3 && a2[0][1] === 4400 && JSON.stringify(a2.slice(1)) === JSON.stringify([['1.1.04', 572, 0], ['1.1.01', 0, 4972]]), a2);
  // Otra vez la misma
  await K.evaluate(o => recCargar().then(en => { const e = en.find(x => x.id === o.enl); recLeerArchivo(e, e.entradas.find(a => a.id === o.pdf)); }), ids);
  await K.waitForFunction(() => /Revisá la factura/.test(document.getElementById('mcrPanelTitulo').textContent), null, { timeout: 60000 }).catch(() => {});
  await boton(K, 'Registrar'); await espera(300);
  ver('La misma factura no se registra dos veces', /ya está registrada en este libro/.test(await K.textContent('#recFMsg')) && (await asiento('foto-' + ids.pdf)).length === 3, await K.textContent('#recFMsg'));

  // Una foto más difícil: torcida, con sombra, letra pequeña y mucha compresión
  const dificil = await K.evaluate(async ([lineas, o]) => {
    const cv = document.createElement('canvas'); cv.width = 900; cv.height = 40 + lineas.length * 34;
    const cx = cv.getContext('2d'), gr = cx.createLinearGradient(0, 0, cv.width, cv.height);
    gr.addColorStop(0, '#f4f1ea'); gr.addColorStop(1, '#b9b5ad'); cx.fillStyle = gr; cx.fillRect(0, 0, cv.width, cv.height);
    cx.translate(30, 20); cx.rotate(1.8 * Math.PI / 180); cx.fillStyle = '#2a2a2a'; cx.font = '21px "Courier New", monospace';
    lineas.forEach((l, i) => cx.fillText(l, 10, 30 + i * 34));
    const datos = cv.toDataURL('image/jpeg', 0.45).split(',')[1];
    const r = firestoreDB.collection('recepciones').doc(o.enl), a = r.collection('entradas').doc();
    await r.collection('datos').doc(a.id).set({ datos }); await a.set({ nombre: 'foto-dificil.jpg', tipo: 'imagen', tam: datos.length, fecha: Date.now(), nota: '', estado: 'nueva' });
    return a.id;
  }, [FOTO.map(l => l.replace('DISTRIBUIDORA SOL S.A.', 'ABASTECEDORA EL ROBLE S.A.')), ids]);
  await K.evaluate(o => recCargar().then(en => { const e = en.find(x => x.id === o.enl); recLeerArchivo(e, e.entradas.find(a => a.id === o.dif)); }), Object.assign({ dif: dificil }, ids));
  await K.waitForFunction(() => /Revisá la factura/.test(document.getElementById('mcrPanelTitulo').textContent) || /⚠/.test((document.getElementById('recOcrEstado') || {}).textContent || ''), null, { timeout: 180000 }).catch(() => {});
  c = await campos();
  console.log('      (foto difícil)', JSON.stringify(c), 'amarillos:', await K.evaluate(() => Array.from(document.querySelectorAll('.recDudoso')).map(x => x.id).join(',')));
  if (process.env.CAPTURAS) await K.screenshot({ path: process.env.CAPTURAS + '/leida-dificil.png' });
  ver('Foto difícil (torcida, con sombra, muy comprimida): proveedor, cédula, fecha, total e IVA', /^ABASTECEDORA EL ROBLE S\.?A/.test(c.Prov) && c.Ced === '3101999999' && c.Fecha === '2026-11-10' && c.Total === '113000.00' && c.Iva === '13000.00', c);

  // Una venta del cliente (la emitió él): se propone venta y va al revés
  await K.evaluate(o => recCargar().then(en => { const e = en.find(x => x.id === o.enl); recRevisarLeida(e, e.entradas.find(a => a.id === o.pdf), recFacturaDeTexto('FERRETERIA EL CLAVO S.A.\nCédula jurídica 3-101-123456\nFecha: 20/11/2026\nCliente: Juan Pérez\nCondición: Crédito\nSubtotal 20.000,00\nIVA 2.600,00\nTOTAL 22.600,00'), { texto: 'x', vista: '' }); }), ids);
  await espera(800);
  c = await campos();
  ver('Venta: lo propone solo (la cédula del emisor es la del cliente), crédito → Clientes, cuenta de ingreso', c.Tipo === 'venta' && c.Pago === 'clientes' && /^4/.test(c.Cuenta) && /Cliente/.test(await K.textContent('#recFProvL')), c);
  await K.selectOption('#recFTipo', 'compra');
  ver('Al cambiar a compra, cambian las cuentas y la forma de pago', /^5/.test((await campos()).Cuenta) && (await campos()).Pago === 'proveedores' && /Proveedor/.test(await K.textContent('#recFProvL')), await campos());

  // Inglés y celular
  await K.evaluate(() => i18nAplicarIdioma('en')); await espera(300);
  ver('En inglés', /Check the invoice/.test(await cuerpo(K)) && /Issuer ID/.test(await cuerpo(K)), (await cuerpo(K)).slice(0, 200));
  await K.evaluate(() => i18nAplicarIdioma('es'));
  await K.setViewportSize({ width: 390, height: 844 });
  await K.evaluate(o => recCargar().then(en => { const e = en.find(x => x.id === o.enl); recLeerArchivo(e, e.entradas.find(a => a.id === o.pdf)); }), ids);
  await K.waitForFunction(() => /Revisá la factura/.test(document.getElementById('mcrPanelTitulo').textContent), null, { timeout: 60000 }).catch(() => {});
  if (process.env.CAPTURAS) await K.screenshot({ path: process.env.CAPTURAS + '/leida-celular.png' });
  ver('En el celular la vista va arriba y los campos abajo', await K.evaluate(() => { const v = document.querySelector('.recVista').getBoundingClientRect(), c = document.querySelector('.recCampos').getBoundingClientRect(); return v.bottom <= c.top + 1 && c.width > 300; }), null);
  ver('Sin errores en la página', errores.length === 0, errores);
  ver('No pidió nada fuera (todo se lee en el equipo)', fuera.length === 0, fuera);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

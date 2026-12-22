// 💬 Estado de cuenta y cobro a clientes: ronda de cobro con los atrasados, cuándo se les recordó,
// envío por WhatsApp o correo con el PDF, y el correo del cliente guardado.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const PDF = require.resolve('jspdf/dist/jspdf.umd.min.js');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(real)).slice(0, 700) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 400) + ')'));
}
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 430, height: 900 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  await page.route(/^https?:/, r => /jspdf.*\.js/.test(r.request().url()) ? r.fulfill({ body: fs.readFileSync(PDF, 'utf8'), contentType: 'application/javascript' }) : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof abrirEstadoCuentaWhatsApp === 'function' && document.getElementById('cell_A1') && window.jspdf, null, { timeout: 60000 });
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show'));
    window.__enlaces = []; window.__pdfs = []; window.__avisos = []; window.__alertas = [];
    window.abrirEnlaceExterno = u => window.__enlaces.push(u);
    window.guardarArchivoNativo = (n, b64, mime) => window.__pdfs.push(n + '|' + mime + '|' + (b64.length > 1000));
    window.aviso = t => window.__avisos.push(t); window.alert = t => window.__alertas.push(t);
    document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="mailto:"]'); if (a) { e.preventDefault(); window.__enlaces.push(a.getAttribute('href')); } }, true);
    const hoy = new Date(), d = n => new Date(hoy.getTime() - n * 86400000);
    window.facturasPorCobrarDeHoja = () => [
      { cliente: 'Comercial Alfa', cedula: '3101000001', factura: '101', emision: d(75), vence: d(45), total: 500000, cobrado: 100000, saldo: 400000, dias: 45, tramo: '' },
      { cliente: 'Comercial Alfa', cedula: '3101000001', factura: '108', emision: d(20), vence: d(-10), total: 50000, cobrado: 0, saldo: 50000, dias: -10, tramo: '' },
      { cliente: 'Beta SA', cedula: '3101000002', factura: '102', emision: d(40), vence: d(10), total: 120000, cobrado: 0, saldo: 120000, dias: 10, tramo: '' },
      { cliente: 'Gamma', cedula: '3101000003', factura: '103', emision: d(10), vence: d(-20), total: 90000, cobrado: 0, saldo: 90000, dias: -20, tramo: '' },
    ];
    opcionesLibro.entidad = { nombre: 'Mi Negocio', sinpe: '8888-0000' };
    opcionesLibro.telefonosClientes = { '3101000001': '8888-1111' };
    opcionesLibro.correosClientes = { '3101000002': 'beta@ejemplo.test' };
    opcionesLibro.cobrosEnviados = [{ fecha: Date.now() - 2 * 86400000, cliente: 'Beta SA', saldo: 120000 }];
    abrirEstadoCuentaWhatsApp();
  });
  const ronda = () => page.evaluate(() => ({
    titulo: (document.querySelector('#ecRonda .plTit') || {}).textContent || '',
    filas: [...document.querySelectorAll('#ecRonda .ecFila')].map(f => [f.querySelector('b').textContent, f.querySelector('small').textContent, f.classList.contains('hecho')])
  }));
  let r = await ronda();
  ver('ronda: título con atrasados y sin recordatorio', r.titulo, '📋 Ronda de cobro: 2 cliente(s) atrasado(s), 1 sin recordatorio esta semana');
  ver('ronda: solo los atrasados, el de más vencido primero; Gamma (al día) no sale', r.filas.map(f => f[0]), ['Comercial Alfa', 'Beta SA']);
  ver('ronda: Alfa nunca recordado', [/vencido ₡400.?000,00 · 45 día\(s\) · nunca recordado/.test(r.filas[0][1]), r.filas[0][2]], [true, false]);
  ver('ronda: Beta recordado hace 2 días (registro viejo por nombre)', [/recordado hace 2 días$/.test(r.filas[1][1]), r.filas[1][2]], [true, true]);
  ver('formulario: correo y WhatsApp del primer cliente', await page.evaluate(() => [document.getElementById('ecTel').value, document.getElementById('ecMail').value]), ['8888-1111', '']);
  ver('botones sin dato marcados', await page.evaluate(() => [...document.querySelectorAll('#ecRonda .ecFila')].map(f => [...f.querySelectorAll('button.falta')].map(x => x.getAttribute('data-ronda')))), [['correo'], ['whatsapp']]);

  // 💬 de Alfa desde la ronda
  await page.evaluate(() => document.querySelector('#ecRonda .ecFila[data-i="0"] [data-ronda="whatsapp"]').click());
  let e = await page.evaluate(() => ({ enlaces: window.__enlaces.slice(), pdfs: window.__pdfs.slice() }));
  ver('💬 abre WhatsApp de Alfa con el mensaje', [e.enlaces.length, /^https:\/\/wa\.me\/50688881111\?text=Hola%20Comercial%20Alfa/.test(e.enlaces[0] || ''), /Total%20pendiente/.test(e.enlaces[0] || '')], [1, true, true]);
  ver('💬 deja el PDF del estado de cuenta', e.pdfs.length === 1 && /^Estado de cuenta - Comercial Alfa - \d{4}-\d{2}-\d{2}\.pdf\|application\/pdf\|true$/.test(e.pdfs[0]), true);
  r = await ronda();
  ver('después: Alfa recordado hoy por WhatsApp', [r.filas[0][1].endsWith('recordado hoy por WhatsApp'), r.filas[0][2]], [true, true]);
  ver('después: todos recordados esta semana', r.titulo.endsWith('todos recordados esta semana'), true);
  ver('el resumen muestra el último recordatorio', await page.evaluate(() => /último recordatorio: hoy$/.test(document.getElementById('ecResumen').textContent)), true);

  // 💬 de Beta sin número: lo elige y pide el número
  await page.evaluate(() => document.querySelector('#ecRonda .ecFila[data-i="1"] [data-ronda="whatsapp"]').click());
  ver('💬 sin número: elige a Beta, pide el número y no abre nada', await page.evaluate(() => [document.getElementById('ecCli').value, document.activeElement.id, window.__avisos.slice(-1)[0], window.__enlaces.length]), ['1', 'ecTel', 'Escribí el WhatsApp de Beta SA y tocá 💬 Abrir WhatsApp.', 1]);
  ver('Beta: su correo guardado aparece', await page.evaluate(() => document.getElementById('ecMail').value), 'beta@ejemplo.test');

  // ✉️ de Beta desde la ronda
  await page.evaluate(() => document.querySelector('#ecRonda .ecFila[data-i="1"] [data-ronda="correo"]').click());
  const mail = await page.evaluate(() => window.__enlaces.slice(-1)[0]);
  ver('✉️ abre el correo de Beta con asunto y mensaje', [mail.startsWith('mailto:beta@ejemplo.test?subject=Estado%20de%20cuenta%20%E2%80%94%20Mi%20Negocio%20al%20'), /&body=Hola%20Beta%20SA/.test(mail), /SINPE%20M%C3%B3vil%20al%208888-0000/.test(mail)], [true, true, true]);
  ver('✉️ registra canal y clave', await page.evaluate(() => { const x = opcionesLibro.cobrosEnviados.slice(-1)[0]; return [x.cliente, x.clave, x.canal, x.saldo]; }), ['Beta SA', '3101000002', 'correo', 120000]);
  ver('ronda: Beta recordado hoy por correo', (await ronda()).filas[1][1].endsWith('recordado hoy por correo'), true);

  // ✉️ del formulario para Alfa: sin correo avisa; con correo lo guarda y usa el mensaje editado
  await page.evaluate(() => { const s = document.getElementById('ecCli'); s.value = '0'; s.dispatchEvent(new Event('change')); });
  await page.evaluate(() => document.getElementById('ecCorreo').click());
  ver('✉️ sin correo: lo pide', await page.evaluate(() => [window.__alertas.slice(-1)[0], document.activeElement.id]), ['Escribí el correo del cliente.', 'ecMail']);
  await page.evaluate(() => { document.getElementById('ecMail').value = 'pagos@alfa.test'; const m = document.getElementById('ecMsg'); m.value = 'Mensaje editado'; m.dispatchEvent(new Event('input')); document.getElementById('ecCorreo').click(); });
  ver('✉️ con correo: usa el mensaje editado y lo guarda', await page.evaluate(() => [window.__enlaces.slice(-1)[0].split('&body=')[1], opcionesLibro.correosClientes['3101000001']]), ['Mensaje%20editado', 'pagos@alfa.test']);

  // Correo desde contactos / historial
  ver('correo del cliente desde el historial de facturas', await page.evaluate(() => { historialHaciendaCache = [{ receptorCedula: '3-101-000009', receptorEmail: 'no es correo' }, { receptorCedula: '3-101-000009', receptorEmail: 'g@ejemplo.test' }]; return [correoDeCliente('3101000009', historialHaciendaCache), correoDeCliente('', historialHaciendaCache), correoValido('a@b'), correoValido('x@y.cr')]; }), ['g@ejemplo.test', '', false, true]);

  ver('sin errores de la página', errores, []);
  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

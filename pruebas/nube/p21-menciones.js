// @Menciones: aviso automático (correo + notificación solo a quien tiene acceso) y "🔔 menciones nuevas".
//   node p21-menciones.js        HTML=/ruta/app.html node p21-menciones.js
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof mostrarAvisoMencion === 'function' && typeof buildTable === 'function', null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  // Sesión y nube de mentira: el servidor de correo dice que beto no tiene acceso
  await page.evaluate(() => {
    document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show'));
    window.__llamadas = [];
    autoSave = function () {};
    currentUser = { uid: 'u1', email: 'yo@a.com', displayName: 'Yo Mismo', getIdToken: function () { return Promise.resolve('tk'); } };
    currentMatrizId = 'm1'; currentMatrizName = 'Ventas';
    firestoreDB = { collection: function (c) { return { doc: function (d) { return { get: function () {
      window.__llamadas.push({ dir: c + '/' + d });
      return Promise.resolve({ exists: d === 'ana@a.com', data: function () { return { pushTokens: ['ExponentPushToken[abc]'] }; } });
    } }; } }; } };
    fetchViaXHR = function (url, op) {
      var body = JSON.parse(op.body || '{}'); window.__llamadas.push({ url: url, body: body });
      var sinAcceso = /enviar-aviso/.test(url) && body.para === 'beto@b.com';
      var d = sinAcceso ? { error: 'ese correo no tiene acceso a la matriz' } : { ok: true };
      return Promise.resolve({ ok: !sinAcceso, status: sinAcceso ? 400 : 200, json: function () { return Promise.resolve(d); } });
    };
    personasDelLibro = ['ana@a.com'];
  });
  const comentar = (celda, texto) => page.evaluate(([celda, texto]) => {
    window.__llamadas = [];
    document.getElementById('cellRef').textContent = celda;
    document.getElementById('btnNote').click();
    document.getElementById('noteText').value = texto;
    document.getElementById('noteSave').click();
  }, [celda, texto]).then(() => page.waitForTimeout(300)).then(() => page.evaluate(() => ({
    llamadas: window.__llamadas, caja: document.getElementById('noteAviso').innerText,
    visible: document.getElementById('noteAviso').classList.contains('show'),
    botones: [...document.querySelectorAll('#noteAviso button')].map(x => x.id)
  })));

  let r = await comentar('B2', '@ana@a.com @beto@b.com revisá este monto, y @carlos también');
  const correos = r.llamadas.filter(x => x.url && /enviar-aviso/.test(x.url));
  ver('Manda un correo a cada mención con correo, como mención y con la matriz', correos.length === 2 && correos.every(x => x.body.tipo === 'mencion' && x.body.matrizId === 'm1' && x.body.idToken === 'tk') && correos.map(x => x.body.para).sort().join() === 'ana@a.com,beto@b.com', r.llamadas);
  ver('El asunto dice quién mencionó y dónde', /te mencionó en Ventas \((Hoja1!)?B2\)/.test(correos[0] && correos[0].body.asunto), correos[0]);
  const push = r.llamadas.filter(x => x.url && /notificar-cambio/.test(x.url));
  ver('Notificación al teléfono solo a quien tiene acceso', push.length === 1 && push[0].body.tokens[0] === 'ExponentPushToken[abc]' && /te mencionó/.test(push[0].body.titulo) && !r.llamadas.some(x => x.dir === 'userDirectory/beto@b.com'), r.llamadas);
  ver('El cuadro dice a quién le llegó', r.visible && /ana@a\.com: le llegó un correo y una notificación/.test(r.caja), r.caja);
  ver('Avisa que beto no tiene acceso y ofrece compartir', /beto@b\.com no tiene acceso/.test(r.caja) && r.botones.includes('naCompartir'), r);
  ver('La mención sin correo (@carlos) queda para avisar a mano', /@carlos/.test(r.caja) && r.botones.includes('naWa'), r);

  r = await comentar('B3', 'Gracias @ana, ya lo vi');
  ver('@ana se resuelve al correo conocido', r.llamadas.filter(x => x.url && /enviar-aviso/.test(x.url)).map(x => x.body.para).join() === 'ana@a.com', r.llamadas);
  ver('Si todo llegó, el botón dice Listo', r.botones.join() === 'naNo' && /Listo/.test(r.caja), r);

  r = await comentar('B4', 'Me anoto yo @yo@a.com');
  ver('Mencionarse a uno mismo no manda nada', !r.llamadas.length && !r.visible, r);

  await page.evaluate(() => { var c = document.getElementById('naAutoChk'); if (c) { c.checked = false; c.dispatchEvent(new Event('change')); } });
  r = await comentar('B5', '@ana@a.com otra cosa');
  ver('Con el aviso automático apagado no sale nada solo', !r.llamadas.length && /¿Le avisás\?/.test(r.caja) && r.botones.includes('naCorreo'), r);
  await page.evaluate(() => { localStorage.removeItem('mcr_menc_auto'); currentMatrizId = null; });
  r = await comentar('B6', '@ana@a.com sin nube');
  ver('Sin nube: aviso a mano y explica cómo hacerlo automático', !r.llamadas.length && /Guardá la matriz en la nube/.test(r.caja), r);
  await page.evaluate(() => { currentMatrizId = 'm1'; });

  // 🔔 Menciones nuevas
  const campana = () => page.evaluate(() => { var c = document.getElementById('mencChip'); return { n: mencionesNuevas().length, show: !!(c && c.classList.contains('show')), txt: c ? c.innerText : '' }; });
  await page.evaluate(() => {
    document.getElementById('noteOverlay').classList.remove('show');
    revisarMencionesNuevas(false); // lo que ya estaba al abrir no se anuncia
    var h = activeSheet; sheetNotes[h] = sheetNotes[h] || {};
    sheetNotes[h].D2 = [{ texto: '@yo@a.com revisá el IVA', autor: 'ana@a.com', fecha: '2026-12-15T10:00:00Z', menciones: ['yo@a.com'] }];
    sheetNotes[h].D3 = [{ texto: '@YoMismo esto no cuadra', autor: 'beto@b.com', fecha: '2026-12-15T10:05:00Z' }];
    revisarMencionesNuevas(false);
  });
  let c = await campana();
  const toast = await page.evaluate(() => (document.getElementById('toastPro') || {}).textContent || '');
  ver('Aparece 🔔 2 menciones nuevas (por correo y por nombre)', c.n === 2 && c.show && /2 menciones nuevas/.test(c.txt), c);
  ver('Avisa cuando llega una mención con el libro abierto', /te mencionó en (Hoja1!)?D3/.test(toast), toast);
  ver('Las menciones que hice yo no cuentan', await page.evaluate(() => !mencionesNuevas().some(x => x.id === 'B4')), null);
  await page.evaluate(() => { document.getElementById('cellRef').textContent = 'D2'; document.getElementById('btnNote').click(); });
  await page.waitForTimeout(100);
  c = await campana();
  ver('Abrir la nota de la celda la marca como vista', c.n === 1 && /1 mención nueva/.test(c.txt), c);
  await page.evaluate(() => { document.getElementById('noteOverlay').classList.remove('show'); document.querySelector('#mencChip .mcAbrir').click(); });
  await page.waitForTimeout(100);
  const panel = await page.evaluate(() => ({ titulo: (document.getElementById('mcrPanelTitulo') || {}).textContent, activo: ([...document.querySelectorAll('.pcFiltro')].find(x => x.style.color === 'rgb(255, 255, 255)') || {}).textContent, filas: document.querySelectorAll('.pcFila').length }));
  c = await campana();
  ver('Tocar la campana abre 💬 Comentarios en "@ Para mí"', /Comentarios/.test(panel.titulo) && /Para mí/.test(panel.activo) && panel.filas >= 2, panel);
  ver('…y quedan vistas', c.n === 0 && !c.show, c);
  const persiste = await page.evaluate(() => { mencionesAvisadas = null; return JSON.parse(localStorage.getItem('mcr_menc_vistas_m1') || '[]').length; });
  ver('Lo visto se recuerda por libro', persiste >= 2, persiste);
  await page.evaluate(() => { sheetNotes[activeSheet].D4 = [{ texto: '@yo@a.com otra', autor: 'ana@a.com', fecha: '2026-12-15T11:00:00Z' }]; revisarMencionesNuevas(true); document.querySelector('#mencChip .mcX').click(); });
  c = await campana();
  ver('La ✕ las marca como vistas', c.n === 0 && !c.show, c);
  // 🧪 Probar aviso a mi correo (botón en 💬 Comentarios)
  const prueba = async (resp) => page.evaluate(async (resp) => {
    window.__llamadas = [];
    fetchViaXHR = function (url, op) {
      window.__llamadas.push({ url: url, body: JSON.parse(op.body || '{}') });
      var r = /enviar-aviso/.test(url) ? resp : { status: 200, d: { ok: true } };
      return Promise.resolve({ ok: r.status < 300, status: r.status, json: function () { return Promise.resolve(r.d); } });
    };
    cerrarPanel(); abrirPanelComentarios();
    var btn = [...document.querySelectorAll('#mcrPanelFoot button')].find(x => /Probar aviso/.test(x.textContent));
    if (!btn) return { sinBoton: true };
    btn.click();
    await new Promise(r => setTimeout(r, 150));
    var env = window.__llamadas.find(x => /enviar-aviso/.test(x.url));
    return { titulo: document.getElementById('mcrPanelTitulo').textContent, texto: (document.getElementById('pamEstado') || {}).textContent, body: env && env.body, push: window.__llamadas.some(x => /notificar-cambio/.test(x.url)) };
  }, resp);
  let pr = await prueba({ status: 200, d: { ok: true } });
  ver('🧪 Probar aviso: manda una prueba a mi propio correo, sin matriz', pr.body && pr.body.para === 'yo@a.com' && pr.body.prueba === true && !pr.body.matrizId && /Probar avisos/.test(pr.titulo), pr);
  ver('…dice que revise la bandeja (y spam)', /mandó el correo de prueba/.test(pr.texto) && /spam/.test(pr.texto), pr.texto);
  pr = await prueba({ status: 502, d: { ok: false, motivo: 'resend', error: 'You can only send testing emails to your own email address (x@y.com).' } });
  ver('…si Resend está en modo de prueba, explica cómo arreglarlo', /No salió el correo/.test(pr.texto) && /Verificá tu dominio en Resend/.test(pr.texto), pr.texto);
  pr = await prueba({ status: 500, d: { motivo: 'config', error: 'Falta configurar RESEND_API_KEY en Vercel.' } });
  ver('…si faltan las llaves en Vercel, lo dice', /RESEND_API_KEY/.test(pr.texto) && /Vercel/.test(pr.texto), pr.texto);
  const errAuto = await page.evaluate(async () => {
    fetchViaXHR = function (url) { return Promise.resolve({ ok: false, status: 502, json: function () { return Promise.resolve({ motivo: 'resend', error: 'The ejemplo.com domain is not verified.' }); } }); };
    cerrarPanel();
    var r = await enviarAvisoMencion('ana@a.com', { asunto: 'a', texto: 'b', tituloPush: 'c', cuerpoPush: 'd' });
    return r;
  });
  ver('Si falla una mención, se sabe por qué', errAuto.correo === 'error' && /Verificá tu dominio/.test(errAuto.detalle || ''), errAuto);
  await page.evaluate(() => { cerrarPanel(); currentUser = null; abrirPanelComentarios(); });
  ver('Sin sesión no aparece el botón de prueba', await page.evaluate(() => ![...document.querySelectorAll('#mcrPanelFoot button')].some(x => /Probar aviso/.test(x.textContent))), null);
  await page.evaluate(() => cerrarPanel());

  await page.evaluate(() => { currentUser = null; });
  c = await campana();
  ver('Sin sesión no hay menciones nuevas', c.n === 0, c);

  ver('Sin errores en la página', !errores.length, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

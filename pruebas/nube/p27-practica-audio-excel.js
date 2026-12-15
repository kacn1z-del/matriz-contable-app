// Diccionario: practicar, pronunciación con audio y descargar a Excel.
//   node p27-practica-audio-excel.js        HTML=/ruta/app.html node p27-practica-audio-excel.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx-js-style');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
(async () => {
  const b = await chromium.launch(Object.assign({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }, process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}));
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['microphone'] });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); localStorage.removeItem('mcr_practica_mejor'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof abrirPracticaDiccionario === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('btnDiccionario').click(); });
  await page.waitForTimeout(400);
  ver('El diccionario tiene los botones 🎯 Practicar y ⬇ Excel', await page.isVisible('#dictPracticarBtn') && await page.isVisible('#dictExcelBtn'), null);

  // ── Revisar respuestas sin fijarse en tildes ni artículos ──
  const rev = await page.evaluate(() => [
    dictRespuestaCorrecta('el sol', dictFormasDe('sol')), dictRespuestaCorrecta('Diwö', dictFormasDe('diwö')), dictRespuestaCorrecta('diwo', dictFormasDe('diwö (sol)')),
    dictRespuestaCorrecta('yáᵛ cún̈', dictFormasDe('cuiní, yáᵛ cún̈')), dictRespuestaCorrecta('luna', dictFormasDe('sol')), dictRespuestaCorrecta('', dictFormasDe('sol'))]);
  ver('Revisa sin fijarse en tildes, mayúsculas ni artículos, y acepta cualquiera de las formas', JSON.stringify(rev) === JSON.stringify([true, true, true, true, false, false]), rev);

  // ── Practicar: elegir ──
  await page.click('#dictOverlay button[data-lang="bribri"]'); await page.waitForTimeout(200);
  await page.click('#dictPracticarBtn'); await page.waitForTimeout(300);
  let est = await page.evaluate(() => ({ titulo: document.getElementById('mcrPanelTitulo').textContent, lengua: document.getElementById('prLengua').value, ops: document.querySelectorAll('.prOpcion').length, encima: getComputedStyle(document.getElementById('mcrPanelOv')).zIndex > getComputedStyle(document.getElementById('dictOverlay')).zIndex }));
  ver('Abre la práctica en la lengua de la pestaña, con 4 opciones, encima del diccionario', /Practicar/.test(est.titulo) && est.lengua === 'bribri' && est.ops === 4 && est.encima, est);
  const buena = await page.evaluate(() => dictPractica.opciones.indexOf(dictPractica.actual));
  await page.click('.prOpcion[data-i="' + buena + '"]'); await page.waitForTimeout(150);
  est = await page.evaluate(() => ({ m: document.getElementById('prMarcador').innerText, r: document.getElementById('prResultado').innerText }));
  ver('Elegir la buena suma un acierto', /1 de 1 bien/.test(est.m) && /Bien/.test(est.r) && /Racha 1/.test(est.m), est);
  await page.click('#prSigue'); await page.waitForTimeout(150);
  const mala = await page.evaluate(() => dictPractica.opciones.findIndex(o => o !== dictPractica.actual));
  await page.click('.prOpcion[data-i="' + mala + '"]'); await page.waitForTimeout(150);
  est = await page.evaluate(() => ({ m: document.getElementById('prMarcador').innerText, bien: document.querySelectorAll('.prOpcion.bien').length, mal: document.querySelectorAll('.prOpcion.mal').length, rep: dictPractica.repasar.length, mejor: JSON.parse(localStorage.getItem('mcr_practica_mejor') || '{}').bribri }));
  ver('Una mala marca cuál era, corta la racha y la guarda para repasar', /1 de 2 bien/.test(est.m) && /Racha 0/.test(est.m) && est.bien === 1 && est.mal === 1 && est.rep === 1, est);
  ver('Guarda la mejor racha de la lengua', est.mejor === 1, est);

  // ── Practicar: escribir (con las teclas de la lengua) ──
  await page.click('.prModos button[data-m="escribir"]'); await page.waitForTimeout(150);
  est = await page.evaluate(() => ({ teclas: [...document.querySelectorAll('.prTecla')].map(x => x.textContent), m: document.getElementById('prMarcador').innerText, foco: document.activeElement.id }));
  ver('Escribir: trae las teclas del bribri (ä, ë, ö…) y el cursor listo', est.teclas.indexOf('ä') >= 0 && est.teclas.indexOf('ö') >= 0 && /0 de 0/.test(est.m) && est.foco === 'prResp', est);
  await page.click('.prTecla:has-text("ö")'); await page.waitForTimeout(50);
  ver('Tocar una tecla la escribe en la respuesta', await page.evaluate(() => document.getElementById('prResp').value) === 'ö', null);
  const resp = await page.evaluate(() => dictNorm(dictPractica.actual.formasIn[0]));
  await page.fill('#prResp', resp); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  est = await page.evaluate(() => ({ r: document.getElementById('prResultado').innerText, m: document.getElementById('prMarcador').innerText }));
  ver('Escrita sin tildes ni marcas igual cuenta como buena', /Bien/.test(est.r) && /1 de 1/.test(est.m), [resp, est]);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  await page.fill('#prResp', 'zzzz'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  est = await page.evaluate(() => ({ r: document.getElementById('prResultado').innerText, esp: dictPractica.actual.ind }));
  ver('Una mala muestra la respuesta', /Era/.test(est.r) && est.r.indexOf(est.esp) >= 0, est);

  // ── Lengua → español ──
  await page.selectOption('#prDir', 'in'); await page.waitForTimeout(150);
  const esResp = await page.evaluate(() => dictPractica.actual.formasEs[0]);
  await page.fill('#prResp', 'el ' + esResp); await page.click('#prRevisar'); await page.waitForTimeout(150);
  ver('Lengua → español también se revisa', /Bien/.test(await page.evaluate(() => document.getElementById('prResultado').innerText)), esResp);

  // ── Tarjetas ──
  await page.click('.prModos button[data-m="tarjetas"]'); await page.waitForTimeout(150);
  await page.click('#prVer'); await page.waitForTimeout(100);
  await page.click('#prSabia'); await page.waitForTimeout(150);
  ver('Tarjetas: «Me la sabía» cuenta y pasa a otra', /1 de 1/.test(await page.evaluate(() => document.getElementById('prMarcador').innerText)) && await page.isVisible('#prVer'), null);
  // Todas las lenguas tienen con qué practicar
  const pools = await page.evaluate(() => Object.keys(DICT_NOMBRES).map(k => [k, dictPracticaPool(k).length]));
  ver('Todas las lenguas tienen palabras para practicar', pools.every(p => p[1] >= 50), pools);
  await page.evaluate(() => cerrarPanel());

  // ── Pronunciación sin sesión ──
  await page.click('#dictOverlay button[data-lang="boruca"]'); await page.fill('#dictSearchInput', 'computadora'); await page.waitForTimeout(500);
  await page.click('#dictList .dictGrabar'); await page.waitForTimeout(200);
  ver('Sin sesión, grabar pide iniciar sesión', /Iniciá sesión para grabar/.test(await page.evaluate(() => document.getElementById('mcrPanelBody').innerText)), null);
  await page.evaluate(() => cerrarPanel());

  // ── Con sesión (Firestore simulado en la página) ──
  await page.evaluate(() => {
    var db = window.__db = {};
    var snap = (pref) => { var docs = Object.keys(db).filter(k => k.indexOf(pref + '/') === 0).map(k => ({ id: k.slice(pref.length + 1), exists: true, data: () => JSON.parse(JSON.stringify(db[k])) })); return { forEach: f => docs.forEach(f), docs: docs, size: docs.length }; };
    var col = c => ({
      doc: id => ({ get: () => Promise.resolve(db[c + '/' + id] ? { id: id, exists: true, data: () => db[c + '/' + id] } : { id: id, exists: false, data: () => undefined }), set: v => { db[c + '/' + id] = v; return Promise.resolve(); }, delete: () => { delete db[c + '/' + id]; return Promise.resolve(); } }),
      get: () => Promise.resolve(snap(c)), orderBy: () => ({ get: () => Promise.resolve(snap(c)) }), add: v => { db[c + '/' + Math.random().toString(36).slice(2)] = v; return Promise.resolve(); }
    });
    window.__leidos = [];
    firestoreDB = { collection: c => { var o = col(c); var g = o.doc; o.doc = id => { var d = g(id), gg = d.get; d.get = () => { window.__leidos.push(c + '/' + id); return gg(); }; return d; }; return o; },
      batch: () => { var ops = []; return { set: (ref, v) => ops.push(() => ref.set(v)), delete: ref => ops.push(() => ref.delete()), commit: () => { ops.forEach(f => f()); return Promise.resolve(); } }; } };
    currentUser = { uid: 'uPrueba', email: 'prueba@prueba.cr', displayName: 'Ana Prueba' };
    window.__tocados = []; window.Audio = function (src) { window.__tocados.push(src); this.play = () => Promise.resolve(); };
  });
  await page.click('#dictList .dictGrabar'); await page.waitForTimeout(200);
  ver('Con sesión abre la grabadora con la palabra', await page.isVisible('#dpBtn') && /drucxún̈ huí/.test(await page.evaluate(() => document.getElementById('mcrPanelBody').innerText)), null);
  await page.click('#mcrPanelFoot button.ok'); await page.waitForTimeout(150);
  ver('Compartir sin grabar avisa y no cierra', /Primero grabá/.test(await page.evaluate(() => document.getElementById('dpEstado').textContent)) && await page.isVisible('#dpBtn'), null);
  await page.click('#dpBtn'); await page.waitForTimeout(1600); await page.click('#dpBtn');
  await page.waitForFunction(() => { var a = document.getElementById('dpNueva'); return a && a.style.display !== 'none' && a.src; }, null, { timeout: 10000 });
  await page.click('#mcrPanelFoot button.ok'); await page.waitForTimeout(400);
  est = await page.evaluate(() => {
    var k = Object.keys(window.__db), ki = k.filter(x => x.indexOf('diccionarioAudiosIndice/') === 0), ka = k.filter(x => x.indexOf('diccionarioAudios/') === 0);
    var idx = ki.length ? window.__db[ki[0]] : null, au = ka.length ? window.__db[ka[0]] : null;
    return { ki: ki, ka: ka, idx: idx, campos: au && Object.keys(au).sort(), tam: au && au.audio.length, okAudio: au && /^data:audio\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/.test(au.audio), play: document.querySelectorAll('#dictList .dictPlay').length, abierto: document.getElementById('mcrPanelOv').classList.contains('show') };
  });
  ver('Compartir guarda el índice y el audio con id de la persona', est.ki.length === 1 && est.ka.length === 1 && /^diccionarioAudiosIndice\/uPrueba_[0-9a-f]{16}$/.test(est.ki[0]) && est.ka[0].split('/')[1] === est.ki[0].split('/')[1], est);
  ver('El índice trae solo lo que piden las reglas', est.idx && est.idx.uid === 'uPrueba' && est.idx.idioma === 'boruca' && est.idx.autor === 'Ana Prueba' && est.idx.seg > 0 && est.idx.seg <= 10 && Object.keys(est.idx).sort().join() === 'autor,clave,fecha,idioma,palabraEspanol,palabraIndigena,seg,uid', est.idx);
  ver('El audio es un data:audio en base64, liviano y con los campos de las reglas', est.okAudio && est.tam < 300000 && est.campos.join() === 'audio,fecha,uid', est);
  ver('La palabra queda con 🔊', est.play === 1 && !est.abierto, est);
  // Escuchar: baja el audio de la nube solo al tocar
  await page.evaluate(() => { dictAudioDatos = {}; window.__leidos = []; });
  await page.click('#dictList .dictPlay'); await page.waitForTimeout(300);
  est = await page.evaluate(() => ({ leidos: window.__leidos, tocados: window.__tocados.map(s => s.slice(0, 16)) }));
  ver('Tocar 🔊 baja la grabación y la reproduce', est.leidos.length === 1 && /^diccionarioAudios\//.test(est.leidos[0]) && est.tocados.length === 1 && /^data:audio\//.test(est.tocados[0]), est);
  // Al recargar el diccionario se ve qué palabras tienen grabación
  await page.evaluate(() => { dictAudios = {}; dictRenderLista(); });
  ver('Sin índice no hay 🔊', await page.evaluate(() => document.querySelectorAll('#dictList .dictPlay').length) === 0, null);
  await page.evaluate(() => dictCargar()); await page.waitForTimeout(500);
  ver('dictCargar trae el índice y vuelve el 🔊', await page.evaluate(() => document.querySelectorAll('#dictList .dictPlay').length) === 1, null);
  // Borrar la propia
  await page.click('#dictList .dictGrabar'); await page.waitForTimeout(200);
  ver('Si ya grabó, ofrece borrarla', /Ya tenés una grabación/.test(await page.evaluate(() => document.getElementById('mcrPanelBody').innerText)), null);
  await page.evaluate(() => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => /Borrar/.test(x.textContent)).click()); await page.waitForTimeout(300);
  ver('Borrar quita el índice, el audio y el 🔊', await page.evaluate(() => Object.keys(window.__db).filter(k => /Audios/.test(k)).length === 0 && document.querySelectorAll('#dictList .dictPlay').length === 0), null);

  // Una grabación para que aparezca en el Excel
  await page.evaluate(() => { var w = dictVisibles[0], id = dictIdAudio(w, 'uPrueba'); dictAudios[dictClaveAudio(w)] = [{ id: id, uid: 'uPrueba', autor: 'Ana', seg: 1, fecha: 'x' }]; });

  // ── Descargar a Excel ──
  await page.waitForFunction(() => typeof XLSX !== 'undefined', null, { timeout: 20000 });
  await page.evaluate(() => { window.__archivo = null; guardarArchivoNativo = function (n, b64, mime) { window.__archivo = { n: n, b64: b64, mime: mime }; }; });
  await page.click('#dictExcelBtn'); await page.waitForTimeout(1500);
  const arch = await page.evaluate(() => window.__archivo);
  const cuentas = await page.evaluate(() => { var c = {}; dictTodas().forEach(w => { c[w.idioma] = (c[w.idioma] || 0) + 1; }); return c; });
  ver('Descarga un .xlsx con nombre y fecha', arch && /^Diccionario-indigena-\d{4}-\d{2}-\d{2}\.xlsx$/.test(arch.n) && /spreadsheetml/.test(arch.mime), arch && arch.n);
  if (arch) {
    const wb = XLSX.read(Buffer.from(arch.b64, 'base64'), { type: 'buffer', cellStyles: true });
    ver('Una hoja de resumen y una por lengua', wb.SheetNames.join() === 'Resumen,Bribri,Cabécar,Maléku,Boruca,Ngäbere,Térraba', wb.SheetNames);
    const bor = XLSX.utils.sheet_to_json(wb.Sheets.Boruca, { header: 1 });
    ver('La hoja Boruca tiene todas las palabras y sus columnas', bor.length === cuentas.boruca + 1 && bor[0].join('|') === 'Español|Boruca|Notas|Origen|Pronunciación', [bor.length, cuentas.boruca, bor[0]]);
    const comp = bor.find(r => r[0] === 'computadora');
    ver('Trae la palabra, el origen y si tiene grabación', comp && comp[1] === 'drucxún̈ huí' && comp[3] === 'Incluida en la app' && comp[4] === '1 grabación', comp);
    const res = XLSX.utils.sheet_to_json(wb.Sheets.Resumen, { header: 1 });
    const tot = res.find(r => r[0] === 'Total');
    ver('El resumen cuenta por lengua y el total', tot && tot[1] === Object.values(cuentas).reduce((a, x) => a + x, 0) && res.find(r => r[0] === 'Boruca')[1] === cuentas.boruca, [tot, res.slice(0, 3)]);
    ver('Encabezados en verde con filtro', wb.Sheets.Boruca['!autofilter'] && /A1:E/.test(wb.Sheets.Boruca['!autofilter'].ref), wb.Sheets.Boruca['!autofilter']);
  }

  ver('Sin errores en la página', errores.length === 0, errores);
  console.log('FALLOS ' + fallos);
  await b.close();
  process.exit(fallos ? 1 : 0);
})();

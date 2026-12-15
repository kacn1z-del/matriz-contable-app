// Guía dentro de la app: índice, buscador, PDF en la página justa y botón 📘 en cada panel.
//   node p25-guia.js        HTML=/ruta/app.html node p25-guia.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const INDICE = path.resolve(__dirname, '../../assets/guia/indice.json');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  let servir = true;
  await page.route(/^https?:/, r => r.abort());
  await page.route(/\/assets\/guia\/indice\.json$/, r => servir ? r.fulfill({ body: fs.readFileSync(INDICE, 'utf8'), contentType: 'application/json' }) : r.fulfill({ status: 404, body: 'no' }));
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} window.__abiertos = []; window.open = function (u) { window.__abiertos.push(String(u)); return null; }; });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof abrirGuia === 'function' && typeof buildTable === 'function', null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });
  const estado = () => page.evaluate(() => ({
    titulo: document.getElementById('mcrPanelTitulo').textContent,
    items: [...document.querySelectorAll('#guiaRes .guiaItem')].map(x => ({ t: x.innerText, p: x.dataset.p })),
    marcas: document.querySelectorAll('#guiaRes mark').length,
    nota: (document.querySelector('#guiaRes .mcrNota') || {}).textContent || '',
    tit: (document.querySelector('#guiaRes .guiaTit') || {}).textContent || '',
    guiaBtn: (function () { var g = document.getElementById('mcrPanelGuia'); return g ? { ver: g.style.display !== 'none', tema: g.dataset.tema } : null; })()
  }));
  const buscar = async (q) => { await page.fill('#guiaBuscar', q); await page.waitForTimeout(250); return estado(); };

  await page.evaluate(() => document.getElementById('btnGuia').click());
  await page.waitForTimeout(300);
  let e = await estado();
  ver('📘 Guía abre el panel con el índice de capítulos', /Guía de la matriz/.test(e.titulo) && e.tit === 'Índice' && e.items.length >= 80 && e.items.some(x => /^14\. Novedades/.test(x.t)), { n: e.items.length, t: e.tit });
  ver('En el panel de la guía no sale su propio botón 📘', e.guiaBtn && !e.guiaBtn.ver, e.guiaBtn);
  await page.click('#guiaRes .guiaItem[data-p="79"]');
  let ab = await page.evaluate(() => window.__abiertos.slice(-1)[0]);
  ver('Tocar un capítulo abre el PDF en esa página', /\/assets\/guia\/Guia_Matriz_Contable_CR\.pdf#page=79$/.test(ab || ''), ab);

  e = await buscar('power query');
  ver('Buscar "power query" encuentra páginas y la primera es de Power Query', e.items.length > 0 && /Power Query/i.test(e.items[0].t) && e.marcas > 0, e.items.slice(0, 3));
  e = await buscar('solver evolutivo');
  ver('La guía ya explica Solver (capítulo 16)', e.items.length > 0 && /^16\.1 Solver/.test(e.items[0].t), e.items.slice(0, 3));
  e = await buscar('practicar diccionario');
  ver('…y la práctica del diccionario (16.7)', e.items.some(x => /^16\.7 /.test(x.t)) && e.items.some(x => /^17\.7 /.test(x.t)), e.items.map(x => x.t));
  e = await buscar('autoguardado');
  ver('…y abrir, guardar y cerrar libros (16.10 y 17.10)', e.items.some(x => /^16\.10 Abrir, guardar y cerrar libros/.test(x.t)) && e.items.some(x => /^17\.10 Opening, saving/.test(x.t)), e.items.map(x => x.t));
  e = await buscar('Sibo');
  ver('Busca sin fijarse en tildes (Sibo → Sibö)', e.items.length > 0 && /Sibö/.test(e.items.map(x => x.t).join(' ')), e.items.slice(0, 2));
  e = await buscar('factura electrónica cabys');
  const todas = await page.evaluate((ps) => ps.every(p => ['factura', 'electronica', 'cabys'].every(w => guiaIndice._n[p - 1].indexOf(w) !== -1)), e.items.map(x => +x.p));
  ver('Varias palabras: páginas que tienen todas', e.items.length > 0 && todas, e.items.map(x => x.p));
  await page.click('#guiaRes .guiaItem');
  ab = await page.evaluate(() => window.__abiertos.slice(-1)[0]);
  ver('Tocar un resultado abre el PDF en su página', new RegExp('#page=' + e.items[0].p + '$').test(ab || ''), [ab, e.items[0].p]);
  e = await buscar('zzxxqq');
  ver('Sin resultados lo dice', e.items.length === 0 && /No encontré/.test(e.nota), e.nota);
  await page.click('#mcrPanelFoot button.ok');
  ab = await page.evaluate(() => ({ u: window.__abiertos.slice(-1)[0], abierto: document.getElementById('mcrPanelOv').classList.contains('show') }));
  ver('📄 Abrir el PDF lo abre desde la portada y el panel sigue abierto', /\.pdf#page=1$/.test(ab.u) && ab.abierto, ab);

  // Ayuda según dónde estás: cada panel trae 📘 con su tema
  await page.evaluate(() => abrirPanelVistasFiltro());
  e = await estado();
  ver('Cada panel trae el botón 📘 con su tema', e.guiaBtn && e.guiaBtn.ver && e.guiaBtn.tema === 'Vistas filtro', e.guiaBtn);
  await page.click('#mcrPanelGuia'); await page.waitForTimeout(300);
  e = await estado();
  const q = await page.evaluate(() => document.getElementById('guiaBuscar').value);
  ver('…y al tocarlo busca ese tema en la guía', q === 'Vistas filtro' && /Guía de la matriz/.test(e.titulo) && e.items.length > 0, { q, n: e.items.length });
  await page.evaluate(() => abrirPanel('🦄 Unicornios voladores', '<p>x</p>')); await page.waitForTimeout(200);
  e = await estado();
  ver('Si la guía no tiene el tema, el 📘 no aparece', e.guiaBtn && !e.guiaBtn.ver && e.guiaBtn.tema === 'Unicornios voladores', e.guiaBtn);
  ver('Tema de un panel: "🧩 Parámetros de Solver" → Solver', await page.evaluate(() => temaDePanel('🧩 Parámetros de Solver')) === 'Solver', null);

  // Sin internet
  await page.evaluate(() => { guiaIndice = null; });
  servir = false;
  await page.evaluate(() => abrirGuia()); await page.waitForTimeout(300);
  e = await estado();
  ver('Sin la guía (sin internet) lo explica y deja abrir el PDF', /No se pudo cargar/.test(e.nota), e.nota);
  ver('Está en la cinta (Ayuda → Guía)', await page.evaluate(() => document.documentElement.innerHTML.indexOf("{ t: 'Guía', i: '📘', g: 1, f: function () { abrirGuia(); } }") !== -1), null);

  ver('Sin errores en la página', !errores.length, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

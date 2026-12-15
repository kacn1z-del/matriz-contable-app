// Diccionario: lectura del Himno en bribri, tecla ä en bribri y diccionario boruca ampliado.
//   node p26-lectura-bribri.js        HTML=/ruta/app.html node p26-lectura-bribri.js
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof dictPintarLecturas === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });

  // 1) La tecla ä en el teclado bribri
  const bribri = await page.evaluate(() => TECLADOS_INDIGENAS.filter(t => t.idioma === 'bribri')[0].propias);
  ver('El teclado bribri tiene la ä', bribri.indexOf('ä') >= 0, bribri);

  // 2) La lectura del himno en la pestaña Bribri
  await page.evaluate(() => document.getElementById('btnDiccionario').click());
  await page.waitForTimeout(400);
  await page.click('#dictOverlay button[data-lang="bribri"]');
  await page.waitForTimeout(300);
  ver('En la pestaña Bribri aparece el Himno', await page.isVisible('.dictLectura .dlTitulo'), null);
  await page.click('.dictLectura .dlTitulo'); await page.waitForTimeout(200);
  const info = await page.evaluate(() => ({
    pal: document.querySelectorAll('.dictLectura .dlPal').length,
    esta: document.querySelectorAll('.dictLectura .dlPal.esta').length,
    meta: (document.querySelector('.dictLectura .meta') || {}).textContent || '',
    wats: [...document.querySelectorAll('.dictLectura .dlPal')].some(x => x.dataset.w === 'wätsemi')
  }));
  ver('Al abrirlo cada palabra es un botón y dice cuántas están', info.pal > 60 && info.esta > 0 && /\d+ de \d+ palabras están en el diccionario/.test(info.meta), info);
  ver('Se ve «wätsemi» con ä', info.wats, info);
  const esp = await page.evaluate(() => [...document.querySelectorAll('.dictLectura .dlEs')].map(x => x.innerText));
  ver('Debajo de cada estrofa va la versión en español (5 estrofas)', esp.length === 5 && /^Noble patria/.test(esp[0]) && /Salve, oh madre de amor/.test(esp[2]) && /trabajo y la paz/.test(esp[4]), esp);
  ver('Las palabras en español no cuentan como bribri', await page.evaluate(() => !document.querySelector('.dictLectura .dlEs .dlPal')), null);
  await page.click('.dictLectura .dlVerEs'); await page.waitForTimeout(200);
  ver('«Ocultar el español» deja solo el bribri', await page.evaluate(() => document.querySelectorAll('.dictLectura .dlEs').length === 0 && /Ver en español/.test(document.querySelector('.dictLectura .dlVerEs').textContent)), null);
  await page.click('.dictLectura .dlVerEs'); await page.waitForTimeout(200);

  const conocida = await page.evaluate(() => document.querySelector('.dictLectura .dlPal.esta').dataset.w);
  await page.click('.dictLectura .dlPal.esta'); await page.waitForTimeout(300);
  const tras = await page.evaluate(() => ({ q: document.getElementById('dictSearchInput').value, n: document.querySelectorAll('#dictList .dictItem:not(.dictLectura)').length, lect: !!document.querySelector('.dictLectura') }));
  ver('Tocar una palabra conocida la busca en el diccionario', tras.q === conocida && tras.n > 0 && !tras.lect, [conocida, tras]);

  await page.fill('#dictSearchInput', ''); await page.evaluate(() => dictRenderLista()); await page.waitForTimeout(200);
  const gris = await page.evaluate(() => { var x = document.querySelector('.dictLectura .dlPal:not(.esta)'); return x && x.dataset.w; });
  await page.click('.dictLectura .dlPal:not(.esta)'); await page.waitForTimeout(200);
  const form = await page.evaluate(() => ({ lang: document.getElementById('dictAddLang').value, ind: document.getElementById('dictAddIndigena').value, foco: document.activeElement.id, st: document.getElementById('dictAddStatus').textContent }));
  ver('Tocar una palabra gris abre «Agregar palabra» con esa palabra', form.lang === 'bribri' && form.ind === gris && form.foco === 'dictAddEs' && /todavía no está/.test(form.st), [gris, form]);

  // 3) En otras lenguas no sale la lectura
  await page.click('#dictOverlay button[data-lang="cabecar"]'); await page.waitForTimeout(200);
  ver('En cabécar no aparece el Himno bribri', !(await page.$('.dictLectura')), null);

  // 4) Diccionario boruca ampliado (español–brunca)
  const bor = await page.evaluate(() => {
    var t = dictTodas().filter(e => e.idioma === 'boruca');
    var busca = function (es) { return t.filter(e => dictNorm(e.palabraEspanol) === dictNorm(es)).map(e => e.palabraIndigena); };
    return {
      n: t.length,
      compu: busca('computadora'), covid: busca('covid'), hacia: busca('hacia arriba (en segundo plano)'),
      fuentes: t.filter(e => /según (H\.|B\.|D\.|Espíritu|Paulina|Josefina|manuscritos|Santa|Porfirio|Nemesio)|Pittier|Thiel/.test(e.palabraEspanol + ' ' + e.palabraIndigena)).length,
      vacias: t.filter(e => !String(e.palabraEspanol).trim() || !String(e.palabraIndigena).trim()).length
    };
  });
  ver('El boruca pasa de 5000 palabras', bor.n > 5000, bor.n);
  ver('Palabras nuevas: computadora, covid', bor.compu.some(x => /drucxún̈ huí/.test(x)) && bor.covid.length > 0, bor);
  ver('Usa la n̈ de la escritura brunca', bor.hacia.some(x => /nan̈ájt/.test(x)), bor.hacia);
  ver('Sin fuentes ni entradas vacías', bor.fuentes === 0 && bor.vacias === 0, bor);
  await page.click('#dictOverlay button[data-lang="boruca"]'); await page.waitForTimeout(200);
  await page.fill('#dictSearchInput', 'huic'); await page.waitForTimeout(600);
  const res = await page.evaluate(() => document.querySelectorAll('#dictList .dictItem').length);
  ver('Buscar «huic» en boruca da resultados', res > 0, res);

  ver('Sin errores en la página', errores.length === 0, errores);
  console.log('FALLOS ' + fallos);
  await b.close();
  process.exit(fallos ? 1 : 0);
})();

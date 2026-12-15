// Letras y marcas indígenas con el teclado de la computadora (Alt+1, Alt+2…) y la barrita de teclas.
//   node p24-teclas-indigenas.js        HTML=/ruta/app.html node p24-teclas-indigenas.js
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
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); localStorage.setItem('mcr_teclado_lengua', 'cabecar'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof alternarTeclasIndFisico === 'function' && document.getElementById('formulaInput'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });
  const barra = () => page.evaluate(() => { var b = document.getElementById('barraTeclasInd'); return b && b.classList.contains('ver') ? [...b.querySelectorAll('button')].map(x => x.textContent) : null; });

  await page.click('#formulaInput');
  ver('Apagado: no aparece la barrita', await barra() === null, await barra());
  await page.evaluate(() => { document.getElementById('formulaInput').blur(); document.getElementById('btnTeclasIndFisico').click(); });
  ver('El botón 🌐 Teclas indígenas la enciende', await page.evaluate(() => localStorage.getItem('mcr_teclas_ind') === '1'), null);
  await page.click('#cell_A1'); await page.click('#formulaInput');
  let bar = await barra();
  ver('Al escribir aparece la barrita con las teclas de cabécar numeradas', bar && /Cabécar/.test(bar[0]) && bar[1] === 'Alt+1ä' && bar.some(x => /Alt\+6◌̱/.test(x)), bar);
  await page.keyboard.type('t');
  await page.keyboard.press('Alt+1');
  await page.keyboard.type('j');
  await page.keyboard.type('a');
  await page.keyboard.press('Alt+6');
  let v = await page.evaluate(() => document.getElementById('formulaInput').value);
  ver('Alt+1 escribe ä y Alt+6 pone la rayita nasal sobre la letra', v === 'täja̱', v);
  await page.keyboard.press('Alt+7');
  v = await page.evaluate(() => document.getElementById('formulaInput').value);
  ver('Se pueden juntar marcas (nasal y tilde)', v === 'täjá̱', v);
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  ver('Queda en la celda', await page.evaluate(() => getRaw('A1')) === 'täjá̱', await page.evaluate(() => getRaw('A1')));

  await page.click('#cell_A2'); await page.click('#formulaInput');
  await page.keyboard.press('Alt+6');
  v = await page.evaluate(() => ({ v: document.getElementById('formulaInput').value, t: (document.getElementById('toastPro') || {}).textContent }));
  ver('Una marca sin letra antes no se escribe y lo explica', v.v === '' && /después de una letra/.test(v.t || ''), v);
  await page.keyboard.press('Alt+0');
  bar = await barra();
  ver('Alt+0 cambia de lengua (bribri)', bar && /Bribri/.test(bar[0]), bar);
  await page.keyboard.type('o');
  await page.click('#barraTeclasInd .btiTecla[data-i="4"]');
  v = await page.evaluate(() => ({ v: document.getElementById('formulaInput').value, foco: document.activeElement.id }));
  ver('Tocar una tecla de la barrita escribe sin perder el cursor', v.v === 'o̱' && v.foco === 'formulaInput', v);
  await page.keyboard.press('Escape');

  // También en los comentarios
  await page.evaluate(() => { document.getElementById('cellRef').textContent = 'B2'; document.getElementById('btnNote').click(); });
  await page.click('#noteText'); await page.keyboard.type('n'); await page.keyboard.press('Alt+3');
  v = await page.evaluate(() => document.getElementById('noteText').value);
  ver('Funciona en los comentarios', v === 'nñ', v);
  await page.evaluate(() => document.getElementById('noteOverlay').classList.remove('show'));

  // ✕ la apaga
  await page.click('#cell_A3'); await page.click('#formulaInput');
  await page.click('#barraTeclasInd .btiCerrar');
  ver('La ✕ apaga las teclas', await barra() === null && await page.evaluate(() => localStorage.getItem('mcr_teclas_ind') === '0'), await barra());
  await page.keyboard.type('a'); await page.keyboard.press('Alt+1');
  v = await page.evaluate(() => document.getElementById('formulaInput').value);
  ver('Apagadas, Alt+número no escribe nada', v === 'a', v);
  ver('Está en la cinta (Opciones)', await page.evaluate(() => document.documentElement.innerHTML.indexOf("'#btnTecladoPro', '#btnTeclasIndFisico'") !== -1), null);

  ver('Sin errores en la página', !errores.length, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

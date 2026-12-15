// Teclado indígena: sugerencias del diccionario mientras se escribe (en un teléfono).
//   node p23-sugerencias-teclado.js        HTML=/ruta/app.html node p23-sugerencias-teclado.js
const { chromium, devices } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const ctx = await b.newContext({ ...devices['Pixel 7'] });
  const p = await ctx.newPage();
  const errores = []; p.on('pageerror', e => errores.push(e.message));
  await p.route(/^https?:/, r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); localStorage.setItem('mcr_teclado_ind', '1'); localStorage.setItem('mcr_teclado_lengua', 'bribri'); } catch (e) {} });
  await p.goto('file://' + HTML);
  await p.waitForFunction(() => typeof pintarSugerenciasTeclado === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await p.waitForTimeout(900);
  await p.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });
  const tecla = async (k) => { await p.tap('#tecladoMCR button[data-k="' + k + '"]'); await p.waitForTimeout(40); };
  const sugs = () => p.evaluate(() => [...document.querySelectorAll('#tecladoMCR .tkSugs .tkSug')].map(x => ({ w: x.querySelector('b').textContent, es: (x.querySelector('small') || {}).textContent || '' })));
  const fila = () => p.evaluate(() => { var s = document.querySelector('#tecladoMCR .tkSugs'); return s ? s.innerText : null; });

  await p.tap('#cell_A1'); await p.waitForTimeout(400);
  await tecla('modo:ind');
  ver('Arriba de las letras está la fila de sugerencias', /Sugerencias del diccionario de Bribri/.test(await fila() || ''), await fila());
  await tecla('letra:d'); await tecla('letra:i');
  let s = await sugs();
  const okPref = await p.evaluate((s) => s.every(x => dictNorm(x.w).indexOf('di') === 0), s);
  ver('Con "di" salen hasta 3 palabras bribri que empiezan así', s.length >= 1 && s.length <= 3 && okPref, s);
  ver('Las palabras sueltas traen su significado', s.some(x => x.es), s);
  // Sin fijarse en tildes ni marcas: "tai" encuentra tá̱i̱ (mucho)
  const tai = await p.evaluate(() => sugBuscar('bribri', 'tai', 50).map(x => ({ w: x.w, marcas: /[\u0300-\u036f]/.test(x.w.normalize('NFD')), n: dictNorm(x.w) })));
  ver('Busca sin fijarse en tildes ni marcas (tai → tá̱i̱)', tai.some(x => x.n === 'tai' && x.marcas), tai.slice(0, 10));
  const primera = s[0] && s[0].w;
  await tecla('sug:0'); await p.waitForTimeout(100);
  const enCelda = await p.evaluate(() => document.getElementById('cell_A1').textContent);
  ver('Tocar la sugerencia cambia lo escrito por la palabra y deja un espacio', enCelda === primera + ' ', [enCelda, primera]);
  ver('Después del espacio la fila vuelve a estar vacía', /Sugerencias del diccionario/.test(await fila() || ''), await fila());
  await tecla('enter'); await p.waitForTimeout(250);
  ver('La celda queda con la palabra', await p.evaluate(() => getRaw('A1')) === primera + ' ' || await p.evaluate(() => getRaw('A1')) === primera, await p.evaluate(() => getRaw('A1')));

  // Mayúscula al principio: la sugerencia también sale con mayúscula
  await p.tap('#cell_A2'); await p.waitForTimeout(400);
  await tecla('mayus'); await tecla('letra:d'); await tecla('letra:i');
  s = await sugs();
  ver('Si empezaste con mayúscula, la sugerencia también', s.length && s.every(x => x.w.charAt(0) === x.w.charAt(0).toUpperCase()), s);
  // Marcas: después de una marca sigue sugiriendo
  await tecla('borrar'); await tecla('borrar');
  await tecla('letra:a'); await tecla('marca:̱');
  const conMarca = await p.evaluate(() => sugPalabraActual(tecladoMCR.objetivo));
  ver('La marca se cuenta como parte de la palabra', conMarca === 'Da̱' || conMarca === 'a̱' || /a̱$/.test(conMarca), conMarca);
  // Cambiar de lengua cambia el diccionario
  await tecla('lenguas'); await tecla('lengua:cabecar'); await p.waitForTimeout(80);
  await tecla('ins: '); await tecla('letra:k'); await tecla('letra:a');
  s = await sugs();
  const sonCabecar = await p.evaluate((s) => { var l = sugListaLengua('cabecar').map(x => x.w.toLowerCase()); return s.every(x => l.indexOf(x.w.toLowerCase()) !== -1); }, s);
  ver('En cabécar sugiere palabras del diccionario cabécar', s.length > 0 && sonCabecar, s);
  // Una palabra que no existe
  await tecla('letra:q'); await tecla('letra:q'); await tecla('letra:q');
  ver('Si no hay palabras, lo dice', /Sin sugerencias para/.test(await fila() || ''), await fila());
  // La fila de sugerencias no se sale de la pantalla
  const cabe = await p.evaluate(() => { var k = document.getElementById('tecladoMCR').getBoundingClientRect(), f = document.querySelector('#tecladoMCR .tkSugs').getBoundingClientRect(); return f.left >= k.left - 1 && f.right <= k.right + 1 && k.top >= 0; });
  ver('El teclado con sugerencias cabe en la pantalla', cabe, null);
  // En el modo 123 no hay fila de sugerencias
  await tecla('modo:123');
  ver('En el teclado de números no hay sugerencias', await p.evaluate(() => !document.querySelector('#tecladoMCR .tkSugs')), null);

  ver('Sin errores en la página', !errores.length, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

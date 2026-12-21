// Abrir plantillas más rápido (Planificador de jubilación: 2 600 fórmulas con nombres relativos de Excel):
// - las fórmulas con nombres (y con referencias absolutas $B$15) cuentan como "puras": su resultado se guarda
//   entre un trozo y otro del cálculo de fondo, así cada celda se calcula pocas veces (antes ~57 veces cada una);
// - un gráfico que necesita un cálculo largo no congela la pantalla: muestra "Calculando…" y se dibuja
//   cuando termina el cálculo de fondo, usando lo que este dejó guardado;
// - lo guardado da lo mismo que calcular todo desde cero, también después de editar una entrada
//   o de cambiar a qué celda apunta un nombre.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const DIR = path.resolve(__dirname, '../../assets/plantillas');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 700))); }

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show'));
    // Cuántas veces se calcula una fórmula y si algún gráfico tuvo que esperar
    window.__n = 0; const o = computeValueSinCache; computeValueSinCache = function () { window.__n++; return o.apply(this, arguments); };
    window.__espero = 0; const oD = dibujarUnGrafico; dibujarUnGrafico = function (g, el) { const r = oD.apply(this, arguments); if (x16GraficosEsperando) window.__espero++; return r; };
    window.__imp = 0; const el = document.getElementById('saveStatus'); new MutationObserver(() => { if (/importado/i.test(el.textContent)) window.__imp = 1; }).observe(el, { childList: true, characterData: true, subtree: true });
  });
  await page.setInputFiles('#excelFileInput', path.join(DIR, 'plantilla-jubilacion.xlsx'));
  await page.waitForFunction(() => window.__imp, null, { timeout: 120000, polling: 20 });
  const quieto = () => page.waitForFunction(() => !x16Fondo.ocupado && !x16GraficosEsperando && cacheCalculo === null, null, { timeout: 120000, polling: 100 });
  await quieto(); await page.waitForTimeout(600);

  // Lo que muestra la app (con lo guardado) contra un cálculo desde cero
  const comparar = () => page.evaluate(() => {
    const todas = () => { const o = {}; sheets.forEach(h => { const d = sheetData[h] || {}; for (const k in d) { const v = d[k]; if (typeof v === 'string' && v.charAt(0) === '=') { let x; try { x = computeValueEnHoja(h, k); } catch (e) { x = 'EXC'; } o[h + '!' + k] = String(x); } } }); return o; };
    iniciarCacheCalculo(); calcIncIniciarPasada(); let A; try { A = todas(); } finally { calcIncTerminarPasada(); terminarCacheCalculo(); }
    const ap = calcInc.apagado, val = calcInc.valores, valC = calcInc.valoresCrudos;
    calcInc.apagado = true; iniciarCacheCalculo(); let B; try { B = todas(); } finally { terminarCacheCalculo(); calcInc.apagado = ap; }
    const dif = Object.keys(B).filter(k => A[k] !== B[k]);
    return { n: Object.keys(B).length, dif: dif.length, ej: dif.slice(0, 4).map(k => [k, A[k], B[k]]), a2: B['Plan de jubilación!B2'] };
  });

  // ── 1. Al abrir ──
  const r1 = await page.evaluate(() => {
    const n = window.__n; // (antes de pedir los datos del gráfico acá abajo, que vuelve a calcular)
    const g = sheetGraficos['Plan de jubilación'].find(x => x.tipo);
    const d = datosDeGrafico(g), cv = document.querySelector('#gridWrap canvas');
    return { n, esperando: x16GraficosEsperando, series: d.series.length, conDatos: d.series.some(s => s.valores.some(v => v > 0)),
      puras: ['=$B$15+1', '=FILAS(Cálculos!$B$15:$B1)', '=Balance', '=EndBalance', '=SI(Cálculos!B20<DesiredRetirementAge,I20,NOD())'].map(f => formulaEsPura(f)),
      impuras: ['=AHORA()', '=ALEATORIO()', '=Print_Area_Reset', '=SavingsBalance_RetiredPeriod'].map(f => formulaEsPura(f)) };
  });
  ver('abrir: cada fórmula se calcula pocas veces (menos de 25 000 cálculos; antes ~170 000)', r1.n < 25000, r1.n);
  ver('abrir: el gráfico queda dibujado con sus datos al terminar el cálculo de fondo', !r1.esperando && r1.series >= 4 && r1.conDatos, r1);
  ver('abrir: fórmulas con nombres y con $ son puras', r1.puras.every(Boolean), r1.puras);
  ver('abrir: AHORA, ALEATORIO y nombres que se mueven (DESREF, A1:INDICE) no son puras', r1.impuras.every(x => !x), r1.impuras);
  const c1 = await comparar();
  ver('abrir: lo guardado da igual que calcular todo desde cero (' + c1.n + ' fórmulas)', c1.n > 2000 && c1.dif === 0, c1);
  ver('abrir: el mensaje de la plantilla está calculado', /FELICIDADES/.test(c1.a2 || ''), c1.a2);

  // ── 2. Editar una entrada (la edad actual) como el usuario ──
  await page.evaluate(() => {
    const h = 'Plan de jubilación'; if (activeSheet !== h) { activeSheet = h; buildTable(); }
    const el = document.getElementById('cell_D6'); el.focus(); el.textContent = '50'; el.dataset.editado = '1';
    commitCell(el); delete el.dataset.editado; el.blur();
  });
  await page.waitForTimeout(500); await quieto(); await page.waitForTimeout(400);
  const c2 = await comparar();
  ver('editar: con la edad en 50 todo sigue igual que desde cero', c2.dif === 0, c2);
  ver('editar: el mensaje cambió con la nueva edad', c2.a2 && c2.a2 !== c1.a2, [c1.a2, c2.a2]);

  // ── 3. Cambiar a qué celda apunta un nombre ──
  await page.evaluate(() => {
    snapshot();
    const h = 'Plan de jubilación'; sheetData[h].K30 = '35';
    rangosNombrados.YOURCURRENTAGE = Object.assign({}, rangosNombrados.YOURCURRENTAGE, { from: 'K30', to: 'K30' });
    renderAllCells(); try { renderizarGraficos(); } catch (e) {}
  });
  await page.waitForTimeout(500); await quieto(); await page.waitForTimeout(400);
  const c3 = await comparar();
  ver('nombre: al cambiar el nombre (edad en K30 = 35) nada queda viejo', c3.dif === 0, c3);
  ver('nombre: el mensaje usa la edad nueva', c3.a2 && c3.a2 !== c2.a2, [c2.a2, c3.a2]);
  ver('sin errores de página', !errores.length, errores);

  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

// Los gráficos de las plantillas (assets/plantillas): cada uno se abre con datos, como en Excel.
// Revisa lo que esas plantillas destaparon: criterios con fecha o número en CONTAR.SI, =VERDADERO,
// SI sin "si no", COINCIDIR(9.99E+307; fechas), nombres con DESREF/ELEGIR o relativos, rangos que
// terminan en INDICE, cadenas largas con nombres, lógicos como 1/0, series de etiquetas sin línea, etiquetas por punto y fondo oscuro.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const DIR = path.resolve(__dirname, '../../assets/plantillas');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 600))); }

async function pagina(b) {
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  return { page, errores };
}
async function abrir(b, archivo) {
  const r = await pagina(b);
  await r.page.setInputFiles('#excelFileInput', path.join(DIR, archivo));
  await r.page.waitForFunction(() => /importado/i.test(document.getElementById('saveStatus').textContent), null, { timeout: 120000 });
  await r.page.waitForTimeout(2000);
  return r;
}
// Gráficos de verdad (con tipo) de todas las hojas, con sus datos ya calculados
const graficos = page => page.evaluate(() => {
  const out = [], antes = activeSheet;
  Object.keys(sheetGraficos).forEach(h => (sheetGraficos[h] || []).filter(g => g.tipo).forEach(g => {
    activeSheet = h;   // los rangos sin hoja son de la hoja del gráfico
    const d = datosDeGrafico(g);
    out.push({ hoja: h, tipo: g.tipo, estilo: g.estilo, ejeOculto: !!g.ejeOculto, ejePaso: g.ejePaso, cfg: g.seriesCfg || [],
      cats: d.labels || [], fechasCat: d.fechasCat || [], series: (d.series || []).map(s => ({ nombre: s.nombre, valores: s.valores, cap: !!s.catAPunto })) });
  }));
  activeSheet = antes;
  return out;
});
const ult = a => a[a.length - 1];

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

  // ── Fórmulas que usan los gráficos, en un libro en blanco ──
  {
    const { page, errores } = await pagina(b);
    const pares = [['A1', '=VERDADERO'], ['A2', '=SI(1=2;1)'], ['A3', '05/05/2026'], ['A4', '=CONTAR.SI(A3:A3;"05/05/2026")'],
      ['A5', '=CONTAR.SI(A1:A2;FALSO)'], ['A6', '=COINCIDIR(9.99E+307;A3:A3)'], ['A7', '1500'], ['A8', '=CONTAR.SI(A7:A7;"1500")']];
    await page.evaluate(pares => pares.forEach(([id, txt]) => {
      const el = document.getElementById('cell_' + id); el.focus(); el.textContent = txt; el.dataset.editado = '1';
      commitCell(el); delete el.dataset.editado; el.blur();
    }), pares);
    await page.waitForTimeout(500);
    const v = await page.evaluate(() => ['A1', 'A2', 'A4', 'A5', 'A6', 'A8'].map(id => String(computeValueEnHoja(activeSheet, id))));
    ver('=VERDADERO da el valor lógico (antes #ERROR)', v[0] === 'VERDADERO', v);
    ver('SI sin "si no" y condición falsa da FALSO, como Excel', v[1] === 'FALSO', v);
    ver('CONTAR.SI con criterio "05/05/2026" compara la fecha por valor', v[2] === '1', v);
    ver('CONTAR.SI con criterio FALSO cuenta los lógicos falsos', v[3] === '1', v);
    ver('COINCIDIR(9.99E+307; fechas) encuentra la última fecha', v[4] === '1', v);
    ver('CONTAR.SI con criterio "1500" encuentra el número 1500', v[5] === '1', v);
    await page.evaluate(() => { const el = document.getElementById('cell_A9'); el.focus(); el.textContent = '=REPETIR("x";VERDADERO)&SUMA(VERDADERO;2)'; el.dataset.editado = '1'; commitCell(el); delete el.dataset.editado; el.blur(); });
    await page.waitForTimeout(300);
    const rep = await page.evaluate(() => String(computeValueEnHoja(activeSheet, 'A9')));
    ver('valores lógicos cuentan como 1/0 en argumentos numéricos (REPETIR)', rep === 'x2' || rep === 'x3', rep);
    ver('fórmulas: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Seguimiento de incidencias: acumulados por fecha, fondo oscuro, series de etiquetas ──
  {
    const { page, errores } = await abrir(b, 'plantilla-issuetracker.xlsx');
    const g = (await graficos(page)).find(x => x.tipo === 'mixed');
    const s = n => (g.series.find(x => x.nombre === n) || { valores: [] }).valores;
    ver('incidencias: abiertas y cerradas acumulan hasta 14 (criterios con fecha)', g && ult(s('Abiertas')) === 14 && ult(s('Cerradas')) === 14 && Math.max(...s('Abiertas')) > 0, g && g.series.map(x => x.nombre + ':' + x.valores.slice(-3)));
    ver('incidencias: fondo oscuro y eje de valores oculto como en Excel', g.estilo === 'oscuro' && g.ejeOculto, g);
    ver('incidencias: el eje de categorías usa fechas de verdad', g.fechasCat.length === g.cats.length && g.fechasCat[0] === 46143, g.fechasCat.slice(0, 3));
    ver('incidencias: las series de etiquetas no dibujan línea', g.cfg.filter(c => c.sinLinea).length >= 2, g.cfg);
    ver('incidencias: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Pérdida de peso: nombres con DESREF/ELEGIR, meta con etiqueta en un solo punto ──
  {
    const { page, errores } = await abrir(b, 'plantilla-pesoperdida.xlsx');
    const g = (await graficos(page))[0];
    const meta = g && g.series.find(x => x.nombre === 'Peso meta');
    const cMeta = g && g.cfg[2];
    ver('peso: la serie de progreso trae los pesos en kg (79.8, 79.8, 80.6…)', g && g.series[0].valores.slice(0, 3).map(v => +v.toFixed(1)).join() === '79.8,79.8,80.6', g && g.series[0].valores.slice(0, 5));
    ver('peso: la meta queda en 78 kg en todo el gráfico', meta && meta.valores.length > 3 && meta.valores.every(v => v === 78), meta);
    ver('peso: "PESO META" se escribe una sola vez (etiqueta por punto)', cMeta && cMeta.etqPuntos && cMeta.etqPuntos[0] && cMeta.etqPuntos[0].texto === 'PESO META' && cMeta.etqPuntos[1] === '', cMeta);
    ver('peso: eje de fechas de verdad y paso de 2 kg en el eje', g.fechasCat.length > 3 && g.fechasCat[1] - g.fechasCat[0] === 7 && g.ejePaso === 2, { f: g.fechasCat.slice(0, 3), p: g.ejePaso });
    const minimo = await page.evaluate(() => String(computeValueEnHoja('cálculos', 'A3')));
    ver('peso: CONTAR.SI(...; FALSE) ya no da 0', Number(minimo) > 0, minimo);
    ver('peso: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Plan de jubilación: nombres relativos y rangos que terminan en INDICE ──
  {
    const { page, errores } = await abrir(b, 'plantilla-jubilacion.xlsx');
    const g = (await graficos(page))[0];
    ver('jubilación: las edades corren 40, 41, 42… (nombre relativo movido por fila)', g && g.cats.slice(0, 3).join() === '40,41,42', g && g.cats.slice(0, 5));
    ver('jubilación: el ahorro crece año con año', g && g.series[2].valores[1] > g.series[2].valores[0] && g.series[2].valores[0] > 0, g && g.series[2].valores.slice(0, 4));
    ver('jubilación: el cono de incertidumbre es área opaca sin borde', g && g.cfg[0].opaco && g.cfg[0].sinLinea, g && g.cfg);
    const msj = await page.evaluate(() => [String(computeValueEnHoja('Plan de jubilación', 'B2')), String(computeValueEnHoja('Cálculos', 'E8')), String(computeValueEnHoja('Cálculos', 'F7'))]);
    ver('jubilación: el mensaje dice cuánto vas a tener, en colones (cadena larga con nombres)', /^¡FELICIDADES!/.test(msj[0]) && /₡/.test(msj[0]), msj);
    ver('jubilación: la edad final sale de nombres A1:INDICE(...)', msj[1] === 'VERDADERO' && msj[2] === '84', msj);
    ver('jubilación: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Metas de salud: COINCIDIR con fechas, etiqueta de un solo punto ──
  {
    const { page, errores } = await abrir(b, 'plantilla-saludmetas.xlsx');
    const gs = await graficos(page);
    const barras = gs.find(x => x.tipo === 'bar_stacked100'), mixto = gs.find(x => x.tipo === 'mixed');
    ver('salud: el gráfico de 100 % trae calorías con datos', barras && barras.series[0].valores.some(v => v > 0), barras && barras.series.map(x => x.valores.slice(0, 3)));
    ver('salud: calorías quemadas 195, 265, 290…', mixto && mixto.series[0].valores.slice(0, 3).join() === '195,265,290', mixto && mixto.series[0].valores.slice(0, 5));
    const c5 = await page.evaluate(() => [String(computeValueEnHoja('Cálculos del gráfico', 'C5')), String(computeValueEnHoja('Cálculos del gráfico', 'E5'))]);
    ver('salud: COINCIDIR con fechas da la fila de hoy (no 0 ni "DOM")', c5[0] !== '0' && c5[0] !== '' && c5[1] !== 'DOM', c5);
    ver('salud: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Rachas y Pareto ──
  {
    const { page, errores } = await abrir(b, 'plantilla-trackerhabitos.xlsx');
    const g = (await graficos(page))[0];
    ver('hábitos: etiquetas con formato 0% y eje oculto', g && g.cfg[0] && g.cfg[0].codigoEtq === '0%' && g.ejeOculto, g && { cfg: g.cfg, eje: g.ejeOculto });
    ver('hábitos: sin errores de página', !errores.length, errores);
    await page.close();
  }
  {
    const { page, errores } = await abrir(b, 'plantilla-pareto.xlsx');
    const g = (await graficos(page))[0];
    ver('pareto: se abre como Pareto con sus defectos ordenados', g && g.tipo === 'pareto' && g.cats[0] === 'Fruncido' && g.series[0].valores.length === 11, g && { t: g.tipo, c: g.cats.slice(0, 3), n: g.series[0].valores.length });
    ver('pareto: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Todas las plantillas: cada gráfico tiene al menos una serie con números ──
  {
    const archivos = fs.readdirSync(DIR).filter(f => /^plantilla-.*\.xls[xm]$/.test(f));
    let total = 0; const vacios = [];
    for (const f of archivos) {
      const { page } = await abrir(b, f);
      const gs = await graficos(page);
      total += gs.length;
      gs.forEach((g, i) => { if (!g.series.some(s => s.valores.some(v => typeof v === 'number' && v !== 0 && isFinite(v)))) vacios.push(f + '#' + (i + 1)); });
      await page.close();
    }
    ver('plantillas: todos los gráficos traen datos (' + total + ' gráficos)', total >= 29 && !vacios.length, { total, vacios });
  }

  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

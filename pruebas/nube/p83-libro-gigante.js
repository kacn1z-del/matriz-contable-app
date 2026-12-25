// Velocidad con un libro gigante: mide cuánto tarda cada cosa que hace una persona con un libro
// de muchas filas (importar, dibujar, bajar por la hoja, editar, ordenar, filtrar, buscar, guardar,
// volver a abrir y exportar) y revisa que los resultados sigan bien.
//   node p83-libro-gigante.js            FILAS=300000 node p83-libro-gigante.js
//   PERFIL=1 guarda un perfil de CPU de cada paso en la carpeta temporal.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const XLSX = require('xlsx-js-style');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 600))); }
const num = (s) => { let t = String(s).replace(/[\s\u00a0\u202f]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); return parseFloat(t); };
const LIMITE = (process.env.LIMITES || '1') !== '0';

// Libro: Movimientos (fecha, cuenta, detalle, monto, IVA =REDONDEAR(D*0,13;2), total =D+E) y Resumen por cuenta
const N = parseInt(process.env.FILAS || '200000', 10), U = N + 1, NC = 40;
let semilla = 5; const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
const ws = { A1: { t: 's', v: 'Fecha' }, B1: { t: 's', v: 'Cuenta' }, C1: { t: 's', v: 'Detalle' }, D1: { t: 's', v: 'Monto' }, E1: { t: 's', v: 'IVA' }, F1: { t: 's', v: 'Total' } };
const cent = new Array(NC + 1).fill(0);
for (let i = 0; i < N; i++) {
  const r = i + 2, cta = 1 + Math.floor(azar() * NC), m = Math.round(azar() * 1e7);
  cent[cta] += m;
  ws['A' + r] = { t: 'n', v: 44927 + Math.floor(azar() * 730), z: 'dd/mm/yyyy' };
  ws['B' + r] = { t: 's', v: 'Cta ' + cta };
  ws['C' + r] = { t: 's', v: 'Movimiento ' + r };
  ws['D' + r] = { t: 'n', v: m / 100 };
  ws['E' + r] = { t: 'n', f: `ROUND(D${r}*0.13,2)` };
  ws['F' + r] = { t: 'n', f: `D${r}+E${r}` };
}
ws['!ref'] = 'A1:F' + U;
const res = [['Cuenta', 'Monto', 'Total']];
for (let c = 1; c <= NC; c++) res.push(['Cta ' + c, { f: `SUMIFS(Movimientos!D2:D${U},Movimientos!B2:B${U},A${c + 1})` }, { f: `SUMIFS(Movimientos!F2:F${U},Movimientos!B2:B${U},A${c + 1})` }]);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Movimientos');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(res), 'Resumen');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'p83-'));
const ARCH = path.join(DIR, 'Gigante.xlsx');
XLSX.writeFile(wb, ARCH, { compression: true });

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--js-flags=--max-old-space-size=4096', '--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 850 }, acceptDownloads: true });
  const page = await ctx.newPage();
  // Cuenta las cargas de la página (sin tocar localStorage): si al volver a abrir hay una de más, la app recuperó el libro de su copia
  await page.addInitScript(() => { try { if (window.top === window) sessionStorage.setItem('__cargas', String((+sessionStorage.getItem('__cargas') || 0) + 1)); } catch (e) {} });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => {
    try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {}
    // Tareas largas (congelan la pantalla) de cada paso
    window.__largas = [];
    try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__largas.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  });
  const cdp = await ctx.newCDPSession(page);
  const PERFIL = process.env.PERFIL === '1';
  if (PERFIL) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); }
  const tiempos = {};
  // Mide un paso: tiempo total y la tarea larga más larga (cuánto se congela la pantalla)
  async function medir(nombre, fn) {
    await page.evaluate(() => { window.__largas = []; window.__t0 = performance.now(); });
    if (PERFIL) await cdp.send('Profiler.start');
    const t0 = Date.now();
    const extra = await fn();
    const ms = Date.now() - t0;
    if (PERFIL) { const { profile } = await cdp.send('Profiler.stop'); fs.writeFileSync(path.join(DIR, nombre.replace(/\W+/g, '_') + '.cpuprofile'), JSON.stringify(profile)); }
    // (después de recargar la página es otra y no tiene __t0: cuentan todas sus tareas largas)
    const l = await page.evaluate(() => { const a = window.__largas.filter(x => x[0] >= (window.__t0 || 0)); return { max: Math.round(Math.max(0, ...a.map(x => x[1]))), suma: Math.round(a.reduce((s, x) => s + x[1], 0)), mb: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0 }; });
    tiempos[nombre] = { ms, congela: l.max, bloqueado: l.suma, ...(extra || {}) };
    console.log('      ' + nombre.padEnd(34) + String(ms).padStart(7) + ' ms   pantalla congelada máx ' + String(l.max).padStart(6) + ' ms   (en total ' + l.suma + ' ms, memoria ' + l.mb + ' MB)' + (extra ? '  ' + JSON.stringify(extra) : ''));
    return tiempos[nombre];
  }
  const ocioso = () => page.evaluate(() => new Promise(res => { let n = 0; const f = () => (++n > 3 ? res() : requestAnimationFrame(() => setTimeout(f, 0))); f(); }));

  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });
  console.log('Libro de ' + N.toLocaleString('es') + ' filas × 6 columnas (' + (2 * N).toLocaleString('es') + ' fórmulas) y un Resumen con ' + (2 * NC) + ' SUMAR.SI.CONJUNTO');

  // ── 1) Importar ──
  await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; });
  await medir('importar', async () => {
    await page.setInputFiles('#excelFileInput', ARCH);
    await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 600000, polling: 200 });
    await ocioso();
  });
  const resumen = () => page.evaluate(() => { const o = []; for (let f = 2; f <= 41; f++) o.push([String(computeValueEnHoja('Resumen', 'B' + f)), String(computeValueEnHoja('Resumen', 'C' + f))]); return o; });
  const revisar = async (nombre, c) => {
    const o = await resumen(); let mal = [];
    for (let k = 1; k <= NC; k++) {
      const b = Math.round(num(o[k - 1][0]) * 100), t = Math.round(num(o[k - 1][1]) * 100);
      if (b !== c[k].b || t !== c[k].t) mal.push([k, o[k - 1], c[k]]);
    }
    ver(nombre + ': el Resumen da lo mismo que Excel al centavo', mal.length === 0, mal.slice(0, 3));
  };
  // Lo esperado: por cuenta, suma de montos y de totales (IVA redondeado por fila)
  const esperado = {};
  for (let c = 1; c <= NC; c++) esperado[c] = { b: 0, t: 0 };
  for (let i = 0; i < N; i++) { const r = i + 2, cta = +ws['B' + r].v.slice(4), m = Math.round(ws['D' + r].v * 100); esperado[cta].b += m; esperado[cta].t += m + Math.round(m * 0.13); }
  await revisar('al importar', esperado);

  // ── 2) Ir a la hoja grande y dibujarla ──
  await medir('abrir la hoja Movimientos', async () => { await page.evaluate(() => { activeSheet = 'Movimientos'; buildTable(); }); await ocioso(); });

  // ── 3) Bajar por la hoja (20 saltos) ──
  const desp = await medir('bajar por la hoja (40 pasos)', async () => {
    return page.evaluate(async (N) => {
      const w = document.getElementById('gridWrap'), pasos = [];
      for (let i = 1; i <= 40; i++) {
        const t0 = performance.now();
        w.scrollTop = Math.round((i / 40) * (w.scrollHeight - w.clientHeight));
        w.dispatchEvent(new Event('scroll'));
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        pasos.push(performance.now() - t0);
      }
      const vis = document.querySelectorAll('#sheetTable tbody tr[data-r]');
      return { pasoMax: Math.round(Math.max(...pasos)), pasoProm: Math.round(pasos.reduce((a, b) => a + b, 0) / pasos.length), filaVista: vis.length ? +vis[vis.length - 1].dataset.r : -1 };
    }, N);
  });
  ver('bajar por la hoja llega a las últimas filas', desp.filaVista >= N, desp);
  await page.evaluate(() => { const w = document.getElementById('gridWrap'); w.scrollTop = 0; w.dispatchEvent(new Event('scroll')); });
  await ocioso();

  // ── 4) Editar un monto como una persona (tocar la celda, escribir, Enter) ──
  const editar = async (celda, valor) => {
    await page.evaluate((c) => { const el = document.getElementById('cell_' + c); el.scrollIntoView({ block: 'center' }); }, celda);
    await ocioso();
    await page.click('#cell_' + celda);
    await page.keyboard.type(valor);
    await page.keyboard.press('Enter');
    await ocioso();
  };
  await medir('editar un monto (D5)', () => editar('D5', '1000000'));
  { const r = 5, cta = +ws['B' + r].v.slice(4), viejo = Math.round(ws['D' + r].v * 100); esperado[cta].b += 100000000 - viejo; esperado[cta].t += (100000000 + 13000000) - (viejo + Math.round(viejo * 0.13)); }
  ver('la celda editada quedó', await page.evaluate(() => sheetData.Movimientos.D5 || (typeof getRaw === 'function' ? getRaw('D5') : '')) === '1000000', '');
  await medir('editar otro monto (D8)', () => editar('D8', '5'));
  { const r = 8, cta = +ws['B' + r].v.slice(4), viejo = Math.round(ws['D' + r].v * 100); esperado[cta].b += 500 - viejo; esperado[cta].t += (500 + 65) - (viejo + Math.round(viejo * 0.13)); }
  await medir('recalcular el Resumen tras editar', async () => { await page.evaluate(() => { activeSheet = 'Resumen'; buildTable(); }); await ocioso(); });
  await revisar('después de editar', esperado);
  await page.evaluate(() => { activeSheet = 'Movimientos'; buildTable(); }); await ocioso();

  // ── 5) Guardar en el dispositivo ──
  await medir('autoguardado', async () => { await page.evaluate(() => { autoSave(); }); await ocioso(); });

  // ── 6) Buscar un texto cerca del final ──
  const busq = await medir('buscar «Movimiento ' + (N - 5) + '»', async () => page.evaluate((t) => {
    let hallada = null;
    // (el botón Buscar de la app: busca en la hoja activa)
    if (typeof brFindMatches === 'function') { activeSheet = 'Movimientos'; hallada = brFindMatches(t)[0] || null; }
    else if (typeof buscarCeldas === 'function') hallada = buscarCeldas(t);
    else { const d = sheetData.Movimientos; for (const k in d) { if (d[k] === t) { hallada = k; break; } } }
    return { hallada: JSON.stringify(hallada).slice(0, 40) };
  }, 'Movimiento ' + (N - 5)));
  ver('buscar encuentra la celda', busq.hallada, JSON.stringify('C' + (N - 5)));

  // ── 7) Ordenar por monto, de mayor a menor ──
  // (como el botón Ordenar: en un rango enorme, por tandas y con la ventanita de avance)
  const ord = await medir('ordenar por monto (Z→A)', async () => page.evaluate((U) => new Promise((res) => {
    const rango = { minR: 0, maxR: U - 1, minC: 0, maxC: 5 }, niveles = [{ col: 3, modo: 'valor', desc: true }];
    const listo = () => res({ d2: String(computeValue('D2')), f2: sheetData.Movimientos.F2 });
    if (typeof ordenarFilasRangoConAvance === 'function') ordenarFilasRangoConAvance(rango, niveles, true, listo);
    else { ordenarFilasRango(rango, niveles, true); listo(); }
  }), U));
  await ocioso();
  let mayor = -Infinity; for (let i = 0; i < N; i++) { const v = i === 3 ? 1000000 : i === 6 ? 5 : ws['D' + (i + 2)].v; if (v > mayor) mayor = v; }
  ver('después de ordenar, la primera fila tiene el monto mayor', Math.abs(num(ord.d2) - mayor) < 0.005, ord);
  ver('después de ordenar, la fórmula de la fila 2 apunta a su fila', /^=\s*D2\s*\+\s*E2$/i.test(ord.f2 || ''), ord);
  await medir('recalcular el Resumen tras ordenar', async () => { await page.evaluate(() => { activeSheet = 'Resumen'; buildTable(); }); await ocioso(); });
  await revisar('después de ordenar', esperado);
  await page.evaluate(() => { activeSheet = 'Movimientos'; buildTable(); }); await ocioso();
  // Deshacer el orden: cada fila vuelve a su lugar, con su fórmula y su monto
  // (un orden enorme se deshace por partes: se espera a que termine)
  await medir('deshacer el orden', async () => { await page.evaluate(() => { undo(); }); await page.waitForFunction(() => typeof ogOcupado === 'undefined' || !ogOcupado, null, { timeout: 120000, polling: 100 }); await ocioso(); });
  const des = await page.evaluate((filas) => filas.map(r => [sheetData.Movimientos['C' + r], String(sheetData.Movimientos['D' + r]), sheetData.Movimientos['F' + r]]), [2, 9, 777, N + 1]);
  const desOk = [2, 9, 777, N + 1].every((r, i) => des[i][0] === 'Movimiento ' + r && des[i][2] === '=D' + r + '+E' + r && Math.abs(+des[i][1] - (r === 5 ? 1000000 : r === 8 ? 5 : ws['D' + r].v)) < 1e-9);
  ver('deshacer el orden devuelve cada fila a su lugar', desOk, des);
  await medir('recalcular el Resumen tras deshacer', async () => { await page.evaluate(() => { activeSheet = 'Resumen'; buildTable(); }); await ocioso(); });
  await revisar('después de deshacer el orden', esperado);
  await page.evaluate(() => { activeSheet = 'Movimientos'; buildTable(); }); await ocioso();

  // ── 8) Filtrar por una cuenta ──
  const fil = await medir('filtrar por «Cta 7»', async () => page.evaluate(() => {
    if (typeof sheetAutoFiltro === 'undefined') return { no: 1 };
    sheetAutoFiltro.Movimientos = { r: 0, c1: 0, c2: 5, filtros: { 1: { valores: ['Cta 7'] } } };
    buildTable();
    return { visibles: document.querySelectorAll('#sheetTable tbody tr[data-r]:not([style*="display: none"])').length };
  }));
  await page.evaluate(() => { delete sheetAutoFiltro.Movimientos; buildTable(); }); await ocioso();

  // ── 9) Exportar a Excel ──
  const dl = page.waitForEvent('download', { timeout: 600000 });
  let archivoExp = null;
  await medir('exportar a Excel', async () => {
    await page.evaluate(() => rgExportarConProgreso());
    const d = await dl; archivoExp = path.join(DIR, 'exportado.xlsx'); await d.saveAs(archivoExp);
    await ocioso();
  });
  if (archivoExp) {
    const w2 = XLSX.readFile(archivoExp, { cellFormula: true });
    const h = w2.Sheets.Movimientos, r2 = w2.Sheets.Resumen;
    ver('el exportado tiene todas las filas', h && XLSX.utils.decode_range(h['!ref']).e.r + 1 === U, h && h['!ref']);
    ver('el exportado conserva las fórmulas', h && /D\d+\+E\d+/.test(h.F2 && h.F2.f || ''), h && h.F2);
    let mal = 0; for (let c = 1; c <= NC; c++) { if (Math.round(r2['B' + (c + 1)].v * 100) !== esperado[c].b) mal++; }
    ver('el exportado trae el Resumen calculado', mal === 0, mal);
  }

  // ── 10) Volver a abrir la app (lo guardado en el dispositivo) ──
  // Al cerrar o recargar la pestaña la app revisa si hay cambios sin guardar (antes: ~30 s y 1,4 GB con un millón de filas)
  await medir('revisar si hay cambios sin guardar', async () => { await page.evaluate(() => { try { lbHayCambios(); } catch (e) {} }); });
  await page.evaluate(() => autoSave());
  await page.waitForTimeout(1500);
  // Lo de las hojas grandes se guarda en IndexedDB al rato: se espera a que termine
  await page.waitForFunction(() => typeof x36Guardando === 'undefined' || (!x36Guardando && !x36Prog), null, { timeout: 300000, polling: 200 });
  const fmtAntes = await page.evaluate(() => JSON.stringify(((sheetFormats || {}).Movimientos || {}).A2 || null));
  await medir('volver a abrir la app', async () => {
    await page.reload({ timeout: 300000 }); // (con un millón de filas tarda más de 30 s en cargar)
    await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1') && typeof sheets !== 'undefined' && sheets.indexOf('Movimientos') >= 0, null, { timeout: 300000 });
    await page.waitForFunction(() => typeof x36Cargando === 'undefined' || !Object.keys(x36Cargando).length, null, { timeout: 300000, polling: 200 });
    await ocioso();
  });
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });
  const cargasRe = await page.evaluate(() => +sessionStorage.getItem('__cargas'));
  console.log('      cargas de la página al volver a abrir: ' + cargasRe + (cargasRe > 2 ? ' (el navegador perdió localStorage y la app recuperó el libro de su copia)' : ''));
  await revisar('al volver a abrir', esperado);
  ver('al volver a abrir, las fechas conservan su formato', await page.evaluate(() => JSON.stringify(((sheetFormats || {}).Movimientos || {}).A2 || null)), fmtAntes);
  ver('al volver a abrir sigue en la hoja Movimientos', await page.evaluate(() => activeSheet), 'Movimientos');

  ver('errores de la página', errores.length === 0, errores.slice(0, 5));
  fs.writeFileSync(path.join(DIR, 'tiempos.json'), JSON.stringify(tiempos, null, 1));
  console.log('      (tiempos en ' + path.join(DIR, 'tiempos.json') + ')');
  console.log('FALLOS', fallos);
  await b.close();
})().catch(e => { console.log('FALLA excepción', e.message); console.log('FALLOS', fallos + 1); process.exit(1); });

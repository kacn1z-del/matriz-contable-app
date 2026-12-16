// Hojas grandes: MAX, MIN y SUMAPRODUCTO leen directo los números de las columnas compactas.
// Revisa que den lo mismo que antes en casos raros (fechas, textos, comas, errores, fórmulas) y que,
// en un libro importado de 200 000 filas, den lo mismo que Excel y se recalculen al editar.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const XLSX = require('xlsx-js-style');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 600))); }
const sp = (t) => String(t == null ? '' : t).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const num = (s) => { let t = String(s).replace(/[\s\u00a0\u202f]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); return parseFloat(t); };
// Lo que daba la versión anterior (sin los atajos) en cada caso
const ESPERADO = {
 "=SUMAPRODUCTO(A1:A16;B1:B16)": "1 264,8",
 "=SUMAPRODUCTO(A1:A16)": "1 252,35",
 "=SUMAPRODUCTO(B1:B16;B1:B16)": "178",
 "=SUMAPRODUCTO(E1:E3;B1:B3)": "#DIV/0!",
 "=SUMAPRODUCTO(F1:F4;B1:B4)": "33",
 "=SUMAPRODUCTO((A1:A16>1)*B1:B16)": "28",
 "=SUMAPRODUCTO(A1:A5*2;B1:B5)": "32",
 "=MAX(A1:A16)": "1 234,5",
 "=MIN(A1:A16)": "-3",
 "=MAX(C1:C16)": "28/12/2026",
 "=MIN(C1:C16)": "01/01/2024",
 "=MAX(D1:D16)": "46 037",
 "=MIN(D1:D16)": "7",
 "=MAX(C1:C16;B1:B16)": "46 384",
 "=MIN(C1:C5;D1:D2)": "7",
 "=MAX(F1:F4)": "46 037",
 "=MIN(F1:F4)": "3",
 "=MAX(E2:E3)": "3",
 "=MAX(E1:E3)": "#DIV/0!",
 "=MAX(B1:B16;5;\"20\")": "20",
 "=MIN(A1:A3;C1)": "-3",
 "=MAX(C1;C2)": "15/01/2026",
 "=MAX(C1:C2;A1)": "46 037"
};

// Libro grande: montos, cantidades y fechas
const N = 200000, U = N + 1;
let semilla = 9; const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
const ws = { A1: { t: 's', v: 'Monto' }, B1: { t: 's', v: 'Cant' }, C1: { t: 's', v: 'Fecha' } }, M = [], K = [], F = [];
for (let i = 0; i < N; i++) {
  const r = i + 2, m = Math.round(azar() * 1e7) / 100 * (azar() < 0.1 ? -1 : 1), k = Math.floor(azar() * 50), f = 44000 + Math.floor(azar() * 1500);
  M.push(m); K.push(k); F.push(f);
  ws['A' + r] = { t: 'n', v: m }; ws['B' + r] = { t: 'n', v: k }; ws['C' + r] = { t: 'n', v: f, z: 'dd/mm/yyyy' };
}
ws['!ref'] = 'A1:C' + U;
const res = [['Que', 'Valor'], ['max', { f: `MAX(Datos!A2:A${U})` }], ['min', { f: `MIN(Datos!A2:A${U})` }], ['sp', { f: `SUMPRODUCT(Datos!A2:A${U},Datos!B2:B${U})` }],
  ['maxf', { f: `MAX(Datos!C2:C${U})` }], ['sp1', { f: `SUMPRODUCT(Datos!B2:B${U})` }]];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Datos');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(res), 'Resumen');
const ARCH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p52-')), 'Grande.xlsx');
XLSX.writeFile(wb, ARCH, { compression: true });
const esperado = (m) => {
  let mx = -Infinity, mn = Infinity, s = 0, s1 = 0, mf = -Infinity;
  for (let i = 0; i < N; i++) { if (m[i] > mx) mx = m[i]; if (m[i] < mn) mn = m[i]; s += m[i] * K[i]; s1 += K[i]; if (F[i] > mf) mf = F[i]; }
  return { mx, mn, s, s1, mf };
};
const fechaDe = (serial) => { const d = new Date(Date.UTC(1899, 11, 30 + serial)); return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear(); };

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--js-flags=--max-old-space-size=4096'] });
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });

  // ── 1) Casos raros: lo mismo que antes ──
  const r1 = await page.evaluate((formulas) => {
    const cols = {
      A: ['2', '1.5', '-3', '', ' 4 ', '1,5', '+5', '1e3', 'abc', 'VERDADERO', '0.1', '1 234,5', '₡100', '50%', '-0.25', '007'],
      B: ['1', '2', '3', '4', '5', '2', '1', '1', '9', '2', '3', '1', '1', '2', '4', '1'],
      C: ['15/01/2026', '03/02/2025', '', '28/12/2026', '01/01/2024', '', '', '', '', '', '', '', '', '', '', ''],
      D: ['15/01/2026', '7', '', 'x', '', '', '', '', '', '', '', '', '', '', '', ''],
      E: ['=1/0', '2', '3', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      F: ['=2*3', '=C1', '="5"', '=A2*2', '', '', '', '', '', '', '', '', '', '', '', '']
    };
    sheets.push('Q'); sheetData.Q = {};
    Object.keys(cols).forEach(c => cols[c].forEach((v, i) => { if (v !== '') sheetData.Q[c + (i + 1)] = v; }));
    const r = {};
    formulas.forEach((f, i) => { sheetData.Q['Z' + (i + 1)] = f; cacheCalculo = {}; try { r[f] = String(computeValueEnHoja('Q', 'Z' + (i + 1))); } finally { cacheCalculo = null; } });
    sheets.splice(sheets.indexOf('Q'), 1); delete sheetData.Q;
    return r;
  }, Object.keys(ESPERADO));
  Object.keys(ESPERADO).forEach(f => ver(f + ' = ' + ESPERADO[f], sp(r1[f]) === sp(ESPERADO[f]), { da: r1[f] }));

  // ── 2) Libro grande importado ──
  await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', ARCH);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 300000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const leer = () => page.evaluate(() => {
    const o = {}, t0 = performance.now();
    cacheCalculo = {}; calcIncIniciarPasada();
    try { for (let f = 2; f <= 6; f++) o[sheetData.Resumen['A' + f]] = String(computeValueEnHoja('Resumen', 'B' + f)); } finally { cacheCalculo = null; calcIncTerminarPasada(); }
    o.ms = Math.round(performance.now() - t0); o.vig = !!x21Rec('Datos');
    return o;
  });
  const comparar = (o, e, nombre) => {
    ver(nombre + ': MAX = ' + e.mx, Math.abs(num(o.max) - e.mx) < 0.005, o.max);
    ver(nombre + ': MIN = ' + e.mn, Math.abs(num(o.min) - e.mn) < 0.005, o.min);
    ver(nombre + ': SUMAPRODUCTO(montos; cantidades) = ' + e.s.toFixed(2), Math.abs(num(o.sp) - e.s) < 0.01, o.sp);
    ver(nombre + ': SUMAPRODUCTO(cantidades) = ' + e.s1, num(o.sp1) === e.s1, o.sp1);
    ver(nombre + ': MAX de fechas = ' + fechaDe(e.mf) + ' (como fecha)', sp(o.maxf) === fechaDe(e.mf), o.maxf);
  };
  const o1 = await leer();
  ver('la hoja Datos quedó vigilada (columnas compactas)', o1.vig, o1.vig);
  comparar(o1, esperado(M), 'al importar');
  // Forzar el cálculo de verdad (sin lo guardado) y medir
  const t = await page.evaluate(() => {
    const ap = calcInc.apagado; calcInc.apagado = true; const o = {};
    try { for (let f = 2; f <= 6; f++) { const t0 = performance.now(); cacheCalculo = {}; try { computeValueEnHoja('Resumen', 'B' + f); } finally { cacheCalculo = null; } o[sheetData.Resumen['A' + f]] = Math.round(performance.now() - t0); } }
    finally { calcInc.apagado = ap; }
    return o;
  });
  console.log('      (cálculo completo en ms: ' + JSON.stringify(t) + ')');
  ver('MAX y SUMAPRODUCTO sobre ' + N + ' filas en poco tiempo', t.max < 1500 && t.sp < 3000, t);
  // Editar: un monto que pasa a ser el mayor, otro el menor y una cantidad
  await page.evaluate(() => { sheetData.Datos.A10 = '99999999.99'; sheetData.Datos.A20 = '-99999999.99'; sheetData.Datos.B30 = '1000'; });
  const M2 = M.slice(), K2 = K; M2[8] = 99999999.99; M2[18] = -99999999.99; K2[28] = 1000;
  comparar(await leer(), esperado(M2), 'después de editar');
  ver('errores de la página', errores.slice(0, 5).length === 0, errores.slice(0, 5));
  console.log('FALLOS', fallos);
  await b.close();
})().catch(e => { console.log('FALLA excepción', e.message); console.log('FALLOS', fallos + 1); process.exit(1); });

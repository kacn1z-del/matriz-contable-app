// Hojas grandes: las columnas calculadas (=REDONDEAR(B2*C2*0,13;2) en cada fila) se reparten entre varios
// núcleos la primera vez que la pantalla las necesita (EXCEL 32), y cada fila recuerda su resultado hasta que
// cambia algo que lee (EXCEL 31). Revisa que:
//  · los totales den lo mismo que Excel al centavo (se comparan con la cuenta exacta en centavos),
//  · lo calculado en los trabajadores sea idéntico, fila por fila, a lo calculado en un solo núcleo,
//  · al editar (misma fila, celda fija $F$1, la propia fórmula, pegar muchas celdas, deshacer) se recalcule bien,
//  · si se edita mientras los trabajadores calculan, lo que devuelven se descarte.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const XLSX = require('xlsx-js-style');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 600))); }
const num = (s) => { let t = String(s).replace(/[\s  ]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); return parseFloat(t); };
// Al centavo: el resultado de la hoja, redondeado a 2 decimales, tiene que ser el exacto
const centavos = (s) => Math.round(num(s) * 100);

// Libro: A categoría, B monto, C cantidad, D =ROUND(B*C*0.13,2), E =B*$F$1, G =D+C (lee otra fórmula)
const N = 120000, U = N + 1;
let semilla = 5; const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
const B = [], C = [];
const ws = { A1: { t: 's', v: 'Cat' }, B1: { t: 's', v: 'Monto' }, C1: { t: 's', v: 'Cant' }, D1: { t: 's', v: 'IVA' }, E1: { t: 's', v: 'Tasa' }, F1: { t: 'n', v: 0.5 }, G1: { t: 's', v: 'Otra' } };
for (let i = 0; i < N; i++) {
  const r = i + 2, b = Math.round(azar() * 1e6), c = 1 + Math.floor(azar() * 9);
  B.push(b); C.push(c);
  ws['A' + r] = { t: 's', v: 'Cat ' + (i % 10) }; ws['B' + r] = { t: 'n', v: b / 100 }; ws['C' + r] = { t: 'n', v: c };
  ws['D' + r] = { t: 'n', f: `ROUND(B${r}*C${r}*0.13,2)` }; ws['E' + r] = { t: 'n', f: `B${r}*$F$1` };
  if (i < 30000) ws['G' + r] = { t: 'n', f: `D${r}+C${r}` };
}
ws['!ref'] = 'A1:G' + U;
const res = [['Que', 'Valor'], ['iva', { f: `SUM(Datos!D2:D${U})` }], ['iva3', { f: `SUMIF(Datos!A2:A${U},"Cat 3",Datos!D2:D${U})` }],
  ['tasa', { f: `SUM(Datos!E2:E${U})` }], ['otra', { f: `SUM(Datos!G2:G${U})` }], ['prom', { f: `AVERAGE(Datos!D2:D${U})` }]];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Datos');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(res), 'Resumen');
const ARCH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p53-')), 'Columnas.xlsx');
XLSX.writeFile(wb, ARCH, { compression: true });

// La cuenta exacta, en centavos (b en centavos; ROUND(b/100*c*0.13, 2) = redondeo de b*c*13/100 centavos)
const ivaFila = (b, c) => Number((BigInt(b) * BigInt(c) * 13n * 2n + 100n) / 200n);
function exacto(Bv, Cv, F1, cambiosD) {
  let iva = 0, iva3 = 0, tasa = 0, otra = 0;
  for (let i = 0; i < N; i++) {
    const d = cambiosD && cambiosD[i] !== undefined ? cambiosD[i] : ivaFila(Bv[i], Cv[i]);
    iva += d; if (i % 10 === 3) iva3 += d;
    tasa += Bv[i] * F1; // centavos (F1 = 0.5 o 2: exacto)
    if (i < 30000) otra += d + Cv[i] * 100;
  }
  return { iva, iva3, tasa: Math.round(tasa), otra, prom: iva / N };
}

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
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', ARCH);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 300000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const nucleos = await page.evaluate(() => navigator.hardwareConcurrency || 0);

  // Lee los totales de Resumen en una pasada de cálculo (incremental, como al editar)
  const leer = () => page.evaluate(() => {
    const o = {};
    cacheCalculo = {}; calcIncIniciarPasada();
    try { for (let f = 2; f <= 6; f++) o[sheetData.Resumen['A' + f]] = String(computeValueEnHoja('Resumen', 'B' + f)); } finally { cacheCalculo = null; calcIncTerminarPasada(); }
    return o;
  });
  const comparar = (o, e, nombre) => {
    ver(nombre + ': SUMA(IVA) al centavo', centavos(o.iva) === e.iva, { da: o.iva, exacto: e.iva / 100 });
    ver(nombre + ': SUMAR.SI(Cat 3; IVA) al centavo', centavos(o.iva3) === e.iva3, { da: o.iva3, exacto: e.iva3 / 100 });
    ver(nombre + ': SUMA(B*$F$1) al centavo', centavos(o.tasa) === e.tasa, { da: o.tasa, exacto: e.tasa / 100 });
    ver(nombre + ': SUMA(D+C) (lee otra fórmula) al centavo', centavos(o.otra) === e.otra, { da: o.otra, exacto: e.otra / 100 });
    ver(nombre + ': PROMEDIO(IVA)', Math.abs(num(o.prom) * 100 - e.prom) < 1e-4, { da: o.prom, exacto: e.prom / 100 });
  };

  // ── 1) Al abrir Resumen, la columna se reparte entre los núcleos y la suma se ve sin congelar la pantalla ──
  const r1 = await page.evaluate(() => new Promise((ok) => {
    const gaps = []; let ult = performance.now();
    const sonda = setInterval(() => { const a = performance.now(); gaps.push(a - ult); ult = a; }, 10);
    const t0 = performance.now(); let vioEspera = false;
    document.querySelector('.tab[data-sheet="Resumen"]').click();
    const mirar = () => {
      const t = (document.getElementById('cell_B2') || {}).textContent || '';
      if (t === '…') vioEspera = true;
      const t4 = (document.getElementById('cell_B4') || {}).textContent || '';
      if (/\d/.test(t) && /\d/.test(t4) && !x32Ocupado()) { clearInterval(sonda); ok({ t, vioEspera, ms: Math.round(performance.now() - t0), max: Math.round(Math.max.apply(null, gaps.concat([0]))), ultimo: x32.hechos.slice(), falla: x32.falla, b4: t4 }); return; }
      if (performance.now() - t0 > 120000) { clearInterval(sonda); ok({ t, vioEspera, tarde: true }); return; }
      setTimeout(mirar, 15);
    };
    setTimeout(mirar, 0);
  }));
  console.log('   (' + nucleos + ' núcleos; la suma se vio en ' + r1.ms + ' ms; pantalla trabada como máximo ' + r1.max + ' ms; trabajadores: ' + JSON.stringify(r1.ultimo) + ')');
  if (nucleos >= 3) {
    const deCol = (c) => r1.ultimo.filter(x => x.col === c);
    ver('se repartió entre varios trabajadores', r1.ultimo.length > 0 && r1.ultimo.every(x => x.trabajadores >= 2) && !r1.falla, r1);
    ver('los trabajadores calcularon las ' + N + ' filas del IVA (columna D)', deCol('D').length === 1 && deCol('D')[0].hechas === N, r1.ultimo);
    ver('y las ' + N + ' de B*$F$1 (columna E)', deCol('E').length === 1 && deCol('E')[0].hechas === N, r1.ultimo);
    ver('la columna G (lee otra columna de fórmulas) no se mandó a los trabajadores', deCol('G').length === 0, r1.ultimo);
    ver('mientras calculaban, la celda mostró "…"', r1.vioEspera, r1);
  } else console.log('   (esta máquina tiene menos de 3 núcleos: se calcula en uno solo)');
  ver('la suma en pantalla es la exacta al centavo', centavos(r1.t) === exacto(B, C, 0.5).iva, { pantalla: r1.t, exacto: exacto(B, C, 0.5).iva / 100 });
  ver('SUMA(B*$F$1) en pantalla, al centavo', centavos(r1.b4) === exacto(B, C, 0.5).tasa, r1.b4);
  const o1 = await leer();
  comparar(o1, exacto(B, C, 0.5), 'al abrir');

  // ── 2) Trabajadores vs. un solo núcleo: idéntico fila por fila y en los totales ──
  const r2 = await page.evaluate(() => {
    const rec = x21Rec('Datos'), dW = rec.rap[3], eW = rec.rap[4];
    const copia = (cc) => ({ res: Array.from(cc.res.subarray(0, rec.maxFila + 1)), ok: Array.from(cc.ok.subarray(0, rec.maxFila + 1)), cols: JSON.stringify(cc.cols) });
    const W = { d: copia(dW), e: copia(eW) };
    // Sin trabajadores y sin lo guardado: todo en este núcleo
    x32.apagado = true; delete rec.rap; calcIncReiniciar();
    const o = {};
    cacheCalculo = {}; calcIncIniciarPasada();
    try { for (let f = 2; f <= 6; f++) o[sheetData.Resumen['A' + f]] = String(computeValueEnHoja('Resumen', 'B' + f)); } finally { cacheCalculo = null; calcIncTerminarPasada(); }
    const S = { d: copia(rec.rap[3]), e: copia(rec.rap[4]) };
    let difs = 0, filasOk = 0;
    ['d', 'e'].forEach((k) => { for (let i = 0; i < W[k].res.length; i++) { if (W[k].ok[i] !== S[k].ok[i] || (S[k].ok[i] && !Object.is(W[k].res[i], S[k].res[i]))) difs++; if (S[k].ok[i]) filasOk++; } });
    x32.apagado = false;
    return { o, difs, filasOk, colsIguales: W.d.cols === S.d.cols && W.e.cols === S.e.cols, colsW: W.e.cols, colsS: S.e.cols };
  });
  ver('fila por fila, lo de los trabajadores es idéntico a lo de un solo núcleo (' + r2.filasOk + ' filas)', r2.difs === 0 && r2.filasOk === 2 * N, { difs: r2.difs, filasOk: r2.filasOk });
  ver('lo que cada columna lee (para borrar al editar) quedó igual anotado', r2.colsIguales, { w: r2.colsW, s: r2.colsS });
  ver('los totales de un solo núcleo son los mismos', JSON.stringify(r2.o) === JSON.stringify(o1), { uno: r2.o, varios: o1 });

  // ── 3) Editar: lo guardado se borra solo donde hace falta ──
  const B2 = B.slice(), C2 = C.slice();
  await page.evaluate(() => { sheetData.Datos.B6 = '1234.56'; });
  B2[4] = 123456;
  comparar(await leer(), exacto(B2, C2, 0.5), 'editar un monto (B6)');
  const nGuardadas = await page.evaluate(() => x21Rec('Datos').rap[3].n);
  ver('editar un monto solo borra su fila de lo guardado', nGuardadas === N, nGuardadas);
  await page.evaluate(() => { sheetData.Datos.F1 = '2'; });
  comparar(await leer(), exacto(B2, C2, 2), 'cambiar la celda fija $F$1');
  await page.evaluate(() => { sheetData.Datos.D8 = '=100'; });
  const cambios = { 6: 10000 };
  comparar(await leer(), exacto(B2, C2, 2, cambios), 'cambiar la fórmula de D8 por =100');
  await page.evaluate(() => { sheetData.Datos.D8 = '=ROUND(B8*C8*0.13,2)'; });
  comparar(await leer(), exacto(B2, C2, 2), 'devolver la fórmula de D8');
  // Pegar mil cantidades
  await page.evaluate(() => { for (let r = 2; r <= 1001; r++) sheetData.Datos['C' + r] = '7'; });
  for (let i = 0; i < 1000; i++) C2[i] = 7;
  comparar(await leer(), exacto(B2, C2, 2), 'pegar 1000 cantidades');
  // Deshacer
  // (lo de arriba se escribió directo, sin pasar por un cambio de la app: se cierra en el paso anterior,
  //  así deshacer solo devuelve B9, sin depender de cuándo se cerró el paso del importar)
  const r3 = await page.evaluate(() => { x26Cerrar(true); snapshot(); sheetData.Datos.B9 = '50000'; return String(sheetData.Datos.B9); });
  const B3 = B2.slice(); B3[7] = 5000000;
  comparar(await leer(), exacto(B3, C2, 2), 'escribir B9 = 50000 (' + r3 + ')');
  await page.evaluate(() => { undo(); });
  const b9 = await page.evaluate(() => String(sheetData.Datos.B9));
  ver('deshacer devuelve B9', num(b9) * 100 === B2[7], { b9, antes: B2[7] / 100 });
  comparar(await leer(), exacto(B2, C2, 2), 'después de deshacer');

  // ── 4) Si se edita mientras los trabajadores calculan, lo que devuelven no se usa ──
  const r4 = await page.evaluate(() => new Promise((ok) => {
    const rec = x21Rec('Datos'), cc = x31Columna(rec, 3, 0);
    cc.ok.fill(0); cc.n = 0; cc.x32 = null; x32.ultimo = null;
    // Se arma el reparto como lo haría la pantalla y enseguida se escribe en la hoja
    const empezo = x32Empezar(rec, 3, cc), id = cc.x32 && cc.x32.id, oR = x32Recibir, t0 = performance.now();
    let listo = false;
    // Se mira justo cuando llega la última parte (antes de que el cálculo de fondo pida otro reparto)
    x32Recibir = function (d) { oR.apply(this, arguments); if (!listo && id && !x32.trabajos[id]) { listo = true; x32Recibir = oR; ok({ empezo, ultimo: x32.ultimo, n: cc.n, job: cc.x32 && { pend: !!cc.x32.pend, hecho: !!cc.x32.hecho } }); } };
    sheetData.Datos.B11 = '777.77';
    if (!empezo) { x32Recibir = oR; ok({ empezo }); }
    setTimeout(() => { if (!listo) { listo = true; x32Recibir = oR; ok({ empezo, tarde: true }); } }, 60000);
  }));
  if (nucleos >= 3) {
    ver('el reparto empezó', r4.empezo === true, r4);
    ver('se escribió a media tarea: lo que devolvieron se descartó', r4.ultimo === null && r4.n === 0, r4);
  }
  B2[9] = 77777;
  comparar(await leer(), exacto(B2, C2, 2), 'editar B11 a media tarea');

  // ── 5) Sin trabajadores (?nucleos=no) da lo mismo ──
  const r5 = await page.evaluate(() => { const a = x32.apagado; x32.apagado = true; const rec = x21Rec('Datos'); delete rec.rap; calcIncReiniciar(); return a; });
  const o5 = await leer();
  await page.evaluate((a) => { x32.apagado = a; }, r5);
  comparar(o5, exacto(B2, C2, 2), 'en un solo núcleo, desde cero');

  ver('sin errores de la página', errores.length === 0, errores.slice(0, 3));
  console.log('FALLOS ' + fallos);
  await b.close();
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.log('ERROR', e.message); console.log('FALLOS 1'); process.exit(1); });

// Libros grandes con varias hojas: al editar se recalcula solo lo que cambió (EXCEL 33).
// Libro de 12 meses (cuenta, monto, IVA =REDONDEAR(B*0,13;2), total =B+C, 3000 filas cada uno), un Resumen
// con SUMAR.SI por cuenta y mes sobre rangos escritos (Ene!A2:A3001), otro igual sobre columnas completas
// (Ene!A:A) y un Anual. Revisa que:
//  · todo dé lo mismo que Excel al centavo (contra la cuenta exacta en centavos) al abrir y después de cada cambio,
//  · editar un monto vuelva a calcular unas pocas fórmulas, no las 120 000 lecturas de antes,
//  · cambiar la cuenta de una fila, agregar una fila al final (solo la suman las columnas completas), insertar una
//    fila en medio, pegar muchas celdas y deshacer den el resultado correcto,
//  · el historial de cambios anote la edición,
//  · al volver a abrir (las hojas medianas se guardan aparte) y con ?vigilar=no dé lo mismo.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const XLSX = require('xlsx-js-style');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 700))); }
const num = (s) => { let t = String(s).replace(/[\s  ]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); return parseFloat(t); };
const centavos = (s) => Math.round(num(s) * 100);

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'], NC = 30, N = 3000, U = N + 1;
let semilla = 11; const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
// Modelo: por mes, filas { cta, b (centavos), dentro (la abarca el rango escrito) }
const modelo = {};
const wb = XLSX.utils.book_new();
for (const m of MESES) {
  const filas = modelo[m] = [];
  const ws = { A1: { t: 's', v: 'Cuenta' }, B1: { t: 's', v: 'Monto' }, C1: { t: 's', v: 'IVA' }, D1: { t: 's', v: 'Total' } };
  for (let i = 0; i < N; i++) {
    const r = i + 2, cta = 1 + Math.floor(azar() * NC), b = Math.round(azar() * 1e6);
    filas.push({ cta, b, dentro: true });
    ws['A' + r] = { t: 's', v: 'Cta ' + cta }; ws['B' + r] = { t: 'n', v: b / 100 };
    ws['C' + r] = { t: 'n', f: `ROUND(B${r}*0.13,2)` }; ws['D' + r] = { t: 'n', f: `B${r}+C${r}` };
  }
  ws['!ref'] = 'A1:D' + U;
  XLSX.utils.book_append_sheet(wb, ws, m);
}
const COL = (j) => String.fromCharCode(66 + j); // B..M
function resumen(completas) {
  const rng = (m, c) => completas ? `${m}!${c}:${c}` : `${m}!${c}2:${c}${U}`;
  const a = [['Cuenta'].concat(MESES).concat(['Total'])];
  for (let k = 1; k <= NC; k++) { const r = k + 1; a.push(['Cta ' + k].concat(MESES.map(m => ({ f: `SUMIF(${rng(m, 'A')},$A${r},${rng(m, 'D')})` }))).concat([{ f: `SUM(B${r}:M${r})` }])); }
  a.push(['Total'].concat(MESES.map((m, j) => ({ f: `SUM(${COL(j)}2:${COL(j)}${NC + 1})` }))).concat([{ f: `SUM(N2:N${NC + 1})` }]));
  return XLSX.utils.aoa_to_sheet(a);
}
XLSX.utils.book_append_sheet(wb, resumen(false), 'Resumen');
XLSX.utils.book_append_sheet(wb, resumen(true), 'ResumenC');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Mes', 'Total', 'IVA']].concat(MESES.map(m => [m, { f: `SUM(${m}!D2:D${U})` }, { f: `SUM(${m}!C2:C${U})` }]))), 'Anual');
const ARCH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p54-')), 'Meses.xlsx');
XLSX.writeFile(wb, ARCH, { compression: true });

// La cuenta exacta en centavos: IVA = redondeo de b·13/100 (b en centavos), total = b + IVA
const iva = (b) => Number((BigInt(b) * 26n + 100n) / 200n);
function exacto() {
  const o = { Resumen: {}, ResumenC: {}, Anual: {} };
  for (const [hoja, todas] of [['Resumen', false], ['ResumenC', true]]) {
    const R = o[hoja], porMes = MESES.map(() => 0);
    let gran = 0;
    for (let k = 1; k <= NC; k++) {
      let fila = 0;
      MESES.forEach((m, j) => { let s = 0; for (const f of modelo[m]) if (f.cta === k && (todas || f.dentro)) s += f.b + iva(f.b); R[COL(j) + (k + 1)] = s; fila += s; porMes[j] += s; });
      R['N' + (k + 1)] = fila; gran += fila;
    }
    MESES.forEach((m, j) => { R[COL(j) + (NC + 2)] = porMes[j]; });
    R['N' + (NC + 2)] = gran;
  }
  MESES.forEach((m, j) => { let t = 0, c = 0; for (const f of modelo[m]) if (f.dentro) { t += f.b + iva(f.b); c += iva(f.b); } o.Anual['B' + (j + 2)] = t; o.Anual['C' + (j + 2)] = c; });
  return o;
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript((no) => { try { localStorage.setItem('kcn_onboarding_visto', '1'); if (no) localStorage.setItem('kcn_vigilar_medianas', '0'); } catch (e) {} }, !!process.env.VIGILAR_NO);
  const listo = () => page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.goto('file://' + HTML); await listo();
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', ARCH);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 300000, polling: 300 }).catch(() => {});
  // Quieto: el cálculo de fondo terminó y no volvió a empezar en un rato
  const quieto = () => page.waitForFunction(() => { const q = !x16Fondo.cola; window.__q = q ? (window.__q || 0) + 1 : 0; return window.__q > 12; }, null, { timeout: 300000, polling: 100 });
  await page.waitForTimeout(500); await quieto();

  // Lee todas las sumas en una pasada incremental (como al editar)
  const leer = () => page.evaluate(([MESES, NC]) => {
    const o = { Resumen: {}, ResumenC: {}, Anual: {} }, L = 'BCDEFGHIJKLMN';
    cacheCalculo = {}; calcIncIniciarPasada();
    try {
      for (const h of ['Resumen', 'ResumenC']) for (let r = 2; r <= NC + 2; r++) for (const c of L) o[h][c + r] = String(computeValueEnHoja(h, c + r));
      for (let r = 2; r <= MESES.length + 1; r++) for (const c of 'BC') o.Anual[c + r] = String(computeValueEnHoja('Anual', c + r));
    } finally { cacheCalculo = null; calcIncTerminarPasada(); }
    return o;
  }, [MESES, NC]);
  const comparar = (o, nombre) => {
    const e = exacto(), malas = [];
    for (const h in e) for (const c in e[h]) if (centavos(o[h][c]) !== e[h][c]) malas.push(h + '!' + c + ' da ' + o[h][c] + ' y es ' + (e[h][c] / 100).toFixed(2));
    ver(nombre + ': las ' + Object.keys(e).reduce((n, h) => n + Object.keys(e[h]).length, 0) + ' sumas (rangos escritos, columnas completas y Anual) al centavo', malas.length === 0, malas.slice(0, 5));
  };

  // ── 1) Al abrir ──
  const r1 = await page.evaluate(() => ({ vig: ['Ene', 'Dic'].map(h => !!x21Rec(h)), res: !!x21Rec('Resumen') }));
  ver('los meses (12 000 celdas cada uno, en un libro de 144 000) quedan vigilados', r1.vig.every(Boolean), r1);
  ver('el Resumen (chico) no', !r1.res, r1);
  comparar(await leer(), 'al abrir');

  // ── 2) Editar un monto como el usuario: pocas fórmulas se vuelven a calcular ──
  const editar = async (celda, valor) => {
    await page.evaluate(([celda, valor]) => {
      if (!window.__cuenta) { window.__cuenta = 1; const o = computeValueSinCache; computeValueSinCache = function () { window.__ev++; return o.apply(this, arguments); }; }
      window.__ev = 0;
      const [h, id] = celda.split('!');
      if (activeSheet !== h) { activeSheet = h; buildTable(); }
      const el = document.getElementById('cell_' + id); el.focus(); el.textContent = valor; el.dataset.editado = '1';
      commitCell(el);
      delete el.dataset.editado; el.blur();
    }, [celda, valor]);
    await page.waitForTimeout(400); await quieto();
    return page.evaluate(() => window.__ev);
  };
  await page.evaluate(() => { activeSheet = 'Ene'; buildTable(); });
  await quieto();
  const ev1 = await editar('Ene!B5', '1234.56');
  modelo.Ene[3].b = 123456;
  console.log('   (fórmulas vueltas a calcular al editar Ene!B5: ' + ev1 + ')');
  ver('editar un monto recalcula pocas fórmulas (antes eran más de 120 000)', ev1 > 0 && ev1 < 5000, ev1);
  comparar(await leer(), 'editar Ene!B5');
  // (el historial junta lo que pasa en menos de 0,6 s: se espera como entre dos ediciones de una persona)
  await page.waitForTimeout(800);
  const ev2 = await editar('Ene!B5', '99.99');
  modelo.Ene[3].b = 9999;
  ver('editar otra vez también (' + ev2 + ')', ev2 > 0 && ev2 < 5000, ev2);
  comparar(await leer(), 'editar Ene!B5 otra vez');
  // El historial anota el cambio
  await page.waitForTimeout(800);
  const hist = await page.evaluate(() => { flushHistorialLocal(); return historialCambios.filter(e => e.h === 'Ene' && e.c === 'B5').map(e => e.d); });
  ver('el historial de cambios anotó las dos ediciones de Ene!B5', hist.includes('1234.56') && hist.includes('99.99'), hist);

  // ── 3) Cambiar la cuenta de una fila (cambia qué filas suma cada SUMAR.SI) ──
  const ctaVieja = modelo.Ene[8].cta, ctaNueva = ctaVieja % NC + 1;
  await editar('Ene!A10', 'Cta ' + ctaNueva);
  modelo.Ene[8].cta = ctaNueva;
  comparar(await leer(), 'cambiar Ene!A10 de Cta ' + ctaVieja + ' a Cta ' + ctaNueva);

  // ── 4) Una fila nueva al final: la suman las columnas completas, no los rangos escritos ──
  await page.evaluate((U) => { snapshot(); const d = sheetData.Feb, r = U + 1; d['A' + r] = 'Cta 7'; d['B' + r] = '5000.25'; d['C' + r] = `=ROUND(B${r}*0.13,2)`; d['D' + r] = `=B${r}+C${r}`; autoSave(); }, U);
  modelo.Feb.push({ cta: 7, b: 500025, dentro: false });
  comparar(await leer(), 'fila nueva al final de Feb');

  // ── 5) Insertar una fila en medio de Mar (los rangos escritos se estiran) y llenarla ──
  await page.evaluate(() => { activeSheet = 'Mar'; buildTable(); insertarFilaEn(9); });
  await page.waitForTimeout(300);
  const fIns = await page.evaluate(() => ({ a11: sheetData.Mar.A11, f: sheetData.Resumen.D2 }));
  ver('insertar la fila 10 en Mar estira los rangos del Resumen', /Mar!A2:A3002/.test(fIns.f) && fIns.a11 !== undefined, fIns);
  comparar(await leer(), 'insertar fila en Mar');
  await page.evaluate(() => { snapshot(); const d = sheetData.Mar; d.A10 = 'Cta 3'; d.B10 = '777.77'; d.C10 = '=ROUND(B10*0.13,2)'; d.D10 = '=B10+C10'; autoSave(); });
  modelo.Mar.splice(8, 0, { cta: 3, b: 77777, dentro: true });
  comparar(await leer(), 'llenar la fila insertada');

  // ── 6) Pegar 500 montos en Abr y deshacer ──
  const antesPegar = modelo.Abr.map(f => f.b);
  await page.evaluate(() => { snapshot(); const d = sheetData.Abr; for (let r = 2; r <= 501; r++) d['B' + r] = String((r * 37 % 1000) + 0.5); autoSave(); });
  for (let r = 2; r <= 501; r++) modelo.Abr[r - 2].b = (r * 37 % 1000) * 100 + 50;
  comparar(await leer(), 'pegar 500 montos en Abr');
  await page.evaluate(() => { undo(); });
  await page.waitForTimeout(300);
  antesPegar.forEach((v, i) => { modelo.Abr[i].b = v; });
  comparar(await leer(), 'deshacer lo pegado');

  // ── 7) Volver a abrir: las hojas medianas vuelven de su guardado aparte ──
  await quieto();
  await page.evaluate(() => { autoSave(); });
  await page.waitForFunction(() => typeof x21GuardadoTimer !== 'undefined' && !x21GuardadoTimer && !x21Guardando, null, { timeout: 60000, polling: 200 }).catch(() => {});
  await page.waitForTimeout(1500);
  const abrir = async (url) => {
    await page.goto(url); await listo();
    await page.waitForFunction(() => sheetData.Mar && !(typeof x21Cargando === 'object' && Object.keys(x21Cargando).length) && sheetData.Mar.A3002 !== undefined, null, { timeout: 120000, polling: 300 }).catch(() => {});
    await page.waitForTimeout(800); await quieto();
  };
  await abrir('file://' + HTML);
  const r7 = await page.evaluate(() => ({ vig: !!x21Rec('Ene'), b5: sheetData.Ene.B5, a10: sheetData.Ene.A10 }));
  ver('al volver a abrir, Ene sigue vigilada y con lo editado', r7.vig && r7.b5 === '99.99' && /Cta/.test(r7.a10), r7);
  comparar(await leer(), 'al volver a abrir');
  const ev3 = await editar('Dic!B2', '10');
  modelo.Dic[0].b = 1000;
  ver('después de volver a abrir, editar también recalcula poco (' + ev3 + ')', ev3 > 0 && ev3 < 5000, ev3);
  comparar(await leer(), 'editar Dic!B2 al volver a abrir');
  await page.evaluate(() => { autoSave(); });
  await page.waitForFunction(() => !x21GuardadoTimer && !x21Guardando, null, { timeout: 60000, polling: 200 }).catch(() => {});
  await page.waitForTimeout(1500);

  // ── 8) Sin vigilar las hojas medianas (?vigilar=no) da lo mismo ──
  await abrir('file://' + HTML + '?vigilar=no');
  const r8 = await page.evaluate(() => ({ vig: !!x21Rec('Ene'), apagado: x33.apagado }));
  ver('con ?vigilar=no las hojas medianas no se vigilan', !r8.vig && r8.apagado, r8);
  comparar(await leer(), 'con ?vigilar=no');
  await editar('Ene!B3', '1');
  modelo.Ene[1].b = 100;
  comparar(await leer(), 'editar Ene!B3 con ?vigilar=no');

  ver('sin errores de la página', errores.length === 0, errores.slice(0, 3));
  console.log('FALLOS ' + fallos);
  await b.close();
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.log('ERROR', e.message); console.log('FALLOS 1'); process.exit(1); });

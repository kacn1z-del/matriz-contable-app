// Índices para buscar y para sumar o contar con criterio (EXCEL 30). Revisa que con índice den
// exactamente lo mismo que recorriendo fila por fila (BUSCARV, BUSCARX, COINCIDIR, CONTAR.SI,
// SUMAR.SI, PROMEDIO.SI y sus .CONJUNTO, con textos, mayúsculas, números escritos como texto,
// fechas, vacías, errores y comodines), que el cálculo incremental se entere cuando cambia una
// celda del rango (también una fórmula dentro del rango), y que en un libro grande importado
// (hoja vigilada) sea rápido y dé lo mismo que Excel.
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

// ── Datos variados (con semilla, siempre iguales) ──
let semilla = 11; const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
const NF = 300, U = NF + 1;
const CLAVES = ['C001', 'c001', 'ABC', 'abc', 'Abc', '5', '5.0', '05', '10', '0.1', '0,3', '15/01/2026', 'VERDADERO', 'FALSO', 'x', '', 'a*b', 'a?', 'Juan Pérez', 'ñandú'];
const CATS = ['norte', 'Norte', 'NORTE', 'sur', '1', '2', '', 'centro', '1.5', 'x'];
const datos = {};
for (let r = 2; r <= U; r++) {
  const k = CLAVES[Math.floor(azar() * CLAVES.length)];
  if (k !== '' || azar() < 0.5) datos['A' + r] = r % 37 === 0 ? 'Cod' + r : k;
  const c = CATS[Math.floor(azar() * CATS.length)]; if (c !== '') datos['B' + r] = c;
  datos['C' + r] = String(Math.round(azar() * 100000) / 100 * (azar() < 0.2 ? -1 : 1));
  if (r % 11 === 0) datos['C' + r] = String(0.1 + 0.2);       // 0.30000000000000004: la tolerancia de COINCIDIR
  if (r % 13 === 0) datos['C' + r] = '0.3';
  datos['D' + r] = '=C' + r + '*2';
  datos['E' + r] = r % 29 === 0 ? '=1/0' : '=C' + r;            // con algunos #DIV/0!
  datos['F' + r] = r === 40 ? '=$H$1' : 'f' + (r % 50);           // F40 depende de H1
}
datos.H1 = 'antes';
const PRUEBAS = ['C001', 'c001', 'abc', 'ABC', '5', '5.0', 5, '05', '10', 10, '0.1', '0,3', 0.3, '15/01/2026', 'VERDADERO', 'x', 'no-hay', 'Cod74', 'cod74', 'juan pérez', 'ÑANDÚ', 'a*b', 'nuevo', ''];
const CRITS = ['norte', 'NORTE', 'sur', '1', '2', 1, '', '1.5', '>1', '<>norte', '=norte', 'n*', '?ur', '=1', '>=1.5', '<2', 'x', '<>', '=', ' norte ', 'centro'];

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

  // ── 1) Mismos resultados con y sin índice ──
  const r1 = await page.evaluate(({ datos, PRUEBAS, CRITS, U }) => {
    sheets.push('Datos', 'Res'); sheetData.Datos = Object.assign({}, datos); sheetData.Res = {};
    const R = sheetData.Res, ids = [];
    const lit = (v) => typeof v === 'number' ? String(v) : '"' + String(v).replace(/"/g, '""') + '"';
    const A = 'Datos!$A$2:$A$' + U, Bc = 'Datos!$B$2:$B$' + U, C = 'Datos!$C$2:$C$' + U, D = 'Datos!$D$2:$D$' + U, E = 'Datos!$E$2:$E$' + U, F = 'Datos!$F$2:$F$' + U;
    let fila = 1;
    const poner = (f) => { const id = 'B' + fila; R[id] = f; ids.push(id); fila++; };
    PRUEBAS.forEach((p, i) => {
      R['A' + (100 + i)] = typeof p === 'number' ? String(p) : p;   // también desde una celda
      const L = lit(p), Lc = 'A' + (100 + i);
      poner('=BUSCARV(' + L + ';Datos!$A$2:$E$' + U + ';3;FALSO)');
      poner('=BUSCARV(' + Lc + ';Datos!$A$2:$E$' + U + ';5;FALSO)');
      poner('=SI.ERROR(BUSCARV(' + L + ';Datos!A2:C' + U + ';2;0);"nada")');
      poner('=BUSCARX(' + L + ';' + A + ';' + C + ';"no está")');
      poner('=BUSCARX(' + Lc + ';' + F + ';' + Bc + ')');
      poner('=COINCIDIR(' + L + ';' + A + ';0)');
      poner('=COINCIDIR(' + L + ';' + C + ';0)');
      poner('=COINCIDIR(' + Lc + ';' + Bc + ')');
    });
    [0.3, '0.3', 0.30000000000000004, -5, '1.5'].forEach(n => { poner('=COINCIDIR(' + lit(n) + ';' + C + ';0)'); poner('=COINCIDIR(' + lit(n) + ';' + Bc + ';0)'); });
    CRITS.forEach((k, i) => {
      R['A' + (200 + i)] = typeof k === 'number' ? String(k) : k;
      const K = lit(k), Kc = 'A' + (200 + i);
      poner('=CONTAR.SI(' + Bc + ';' + K + ')');
      poner('=CONTAR.SI(Datos!B:B;' + Kc + ')');
      poner('=CONTAR.SI(' + A + ';' + K + ')');
      poner('=SUMAR.SI(' + Bc + ';' + K + ';' + C + ')');
      poner('=SUMAR.SI(' + Bc + ';' + Kc + ';' + E + ')');
      poner('=SUMAR.SI(' + C + ';' + K + ')');
      poner('=PROMEDIO.SI(' + Bc + ';' + K + ';' + D + ')');
      poner('=CONTAR.SI.CONJUNTO(' + Bc + ';' + K + ';' + A + ';"<>x")');
      poner('=SUMAR.SI.CONJUNTO(' + C + ';' + Bc + ';' + K + ';' + D + ';">0")');
      poner('=SUMAR.SI.CONJUNTO(' + C + ';' + A + ';"5";' + Bc + ';' + Kc + ')');
      poner('=PROMEDIO.SI.CONJUNTO(' + C + ';' + Bc + ';' + K + ';' + A + ';"<>abc")');
      poner('=SUMAR.SI.CONJUNTO(' + E + ';' + Bc + ';' + K + ')');
    });
    const pasada = (sinIndice) => {
      x30.apagado = sinIndice; cacheCalculo = {}; x30.paso = null;
      try { return ids.map(id => String(computeValueEnHoja('Res', id))); } finally { cacheCalculo = null; x30.apagado = false; }
    };
    const t0 = performance.now(); const sin = pasada(true); const tSin = performance.now() - t0;
    const t1 = performance.now(); const con = pasada(false); const tCon = performance.now() - t1;
    let conIndice = 0; x30.m.forEach(e => { if (e.vals && e.mapa) conIndice++; });
    const dif = []; ids.forEach((id, i) => { if (sin[i] !== con[i]) dif.push([id, R[id], sin[i], con[i]]); });
    return { n: ids.length, dif: dif.slice(0, 8), nDif: dif.length, conIndice, guardados: x30.m.size, tSin: Math.round(tSin), tCon: Math.round(tCon),
      muestra: { b1: con[0], div: sin.filter(v => v === '#DIV/0!').length, na: sin.filter(v => v === '#N/A').length } };
  }, { datos, PRUEBAS, CRITS, U });
  ver('con índice da lo mismo que sin índice en las ' + r1.n + ' fórmulas', r1.nDif === 0, r1);
  ver('se usaron índices (' + r1.conIndice + ' rangos con índice)', r1.conIndice >= 5, r1);
  ver('hay casos de error y de no encontrado en la muestra', r1.muestra.div > 0 && r1.muestra.na > 0, r1.muestra);
  console.log('      (' + r1.n + ' fórmulas: ' + r1.tSin + ' ms sin índice, ' + r1.tCon + ' ms con índice)');

  // ── 2) Cálculo incremental: cambiar celdas del rango ──
  const r2 = await page.evaluate(() => {
    const ids = Object.keys(sheetData.Res).filter(k => /^B\d+$/.test(k));
    const pasadaInc = () => {
      cacheCalculo = {}; calcIncIniciarPasada(); const activo = calcInc.activo;
      try { return { v: ids.map(id => String(computeValueEnHoja('Res', id))), activo }; } finally { cacheCalculo = null; calcIncTerminarPasada(); }
    };
    const completa = () => {
      const ap = x30.apagado; x30.apagado = true; calcIncReiniciar(); cacheCalculo = {};
      try { return ids.map(id => String(computeValueEnHoja('Res', id))); } finally { cacheCalculo = null; x30.apagado = ap; calcIncReiniciar(); }
    };
    const casos = [
      ['clave nueva en A5', () => { sheetData.Datos.A5 = 'nuevo'; }],
      ['monto C10 cambia', () => { sheetData.Datos.C10 = '777.77'; }],
      ['categoría B12 cambia (norte ↔ sur)', () => { sheetData.Datos.B12 = sheetData.Datos.B12 === 'norte' ? 'sur' : 'norte'; }],
      ['fórmula dentro del rango (F40 = H1) cambia por H1', () => { sheetData.Datos.H1 = 'nuevo'; }],
      ['borrar A5', () => { delete sheetData.Datos.A5; }],
      ['fila nueva vacía que se llena (A300)', () => { sheetData.Datos.A300 = 'C001'; sheetData.Datos.C300 = '1'; }]
    ];
    pasadaInc(); pasadaInc();
    const out = [];
    casos.forEach(([nombre, hacer]) => {
      const antes = pasadaInc().v;
      hacer();
      const inc = pasadaInc(), full = completa();
      // la pasada completa reinició lo incremental: se vuelve a llenar como en el uso normal
      pasadaInc();
      const dif = []; ids.forEach((id, i) => { if (inc.v[i] !== full[i]) dif.push([id, sheetData.Res[id], inc.v[i], full[i]]); });
      const cambiaron = ids.filter((id, i) => antes[i] !== full[i]).length;
      out.push({ nombre, activo: inc.activo, nDif: dif.length, dif: dif.slice(0, 5), cambiaron });
    });
    return out;
  });
  r2.forEach(c => {
    ver('incremental: ' + c.nombre + ' → igual que calcular todo (' + c.cambiaron + ' fórmulas cambiaron)', c.activo && c.nDif === 0 && c.cambiaron > 0, c);
  });
  await page.evaluate(() => { sheets.splice(sheets.indexOf('Datos'), 1); sheets.splice(sheets.indexOf('Res'), 1); delete sheetData.Datos; delete sheetData.Res; calcIncReiniciar(); });

  // ── 3) Libro grande importado (hoja vigilada): rápido y como Excel ──
  const N = 20000, M = 300, UU = N + 1;
  const filas = [['Codigo', 'Cliente', 'Monto', 'Mes']], montos = [], clientes = [], meses = [];
  for (let i = 0; i < N; i++) {
    const cl = 'Cliente ' + (i % 150), m = Math.round(azar() * 1000000) / 100, mes = 1 + (i % 12);
    clientes.push(cl); montos.push(m); meses.push(mes);
    filas.push(['C' + String(i + 1).padStart(6, '0'), cl, m, mes]);
  }
  const res = [['Codigo', 'Monto', 'Pos', 'Cliente', 'Mes', 'SumaCM', 'Cuenta', 'XL']];
  const codigos = [];
  for (let r = 0; r < M; r++) {
    const k = Math.floor(azar() * N), fila = r + 2; codigos.push(k);
    res.push(['C' + String(k + 1).padStart(6, '0'), { f: 'VLOOKUP(A' + fila + ',Datos!$A$2:$D$' + UU + ',3,FALSE)' }, { f: 'MATCH(A' + fila + ',Datos!$A$2:$A$' + UU + ',0)' },
      'Cliente ' + (r % 150), 1 + (r % 12), { f: 'SUMIFS(Datos!$C$2:$C$' + UU + ',Datos!$B$2:$B$' + UU + ',D' + fila + ',Datos!$D$2:$D$' + UU + ',E' + fila + ')' },
      { f: 'COUNTIF(Datos!B:B,D' + fila + ')' }, { f: 'XLOOKUP(A' + fila + ',Datos!$A$2:$A$' + UU + ',Datos!$B$2:$B$' + UU + ')' }]);
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), 'Datos');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(res), 'Resumen');
  const ARCH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p51-')), 'Grande.xlsx');
  XLSX.writeFile(wb, ARCH);
  const esperado = (mont) => codigos.map((k, r) => {
    const cl = 'Cliente ' + (r % 150), mes = 1 + (r % 12);
    let s = 0, c = 0; for (let i = 0; i < N; i++) { if (clientes[i] === cl) { c++; if (meses[i] === mes) s += mont[i]; } }
    return [mont[k], k + 1, s, c, clientes[k]];
  });
  await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', ARCH);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 300000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const r3 = await page.evaluate((M) => {
    const leer = () => {
      const out = [];
      cacheCalculo = {}; calcIncIniciarPasada();
      try { for (let r = 2; r <= M + 1; r++) out.push(['B', 'C', 'F', 'G', 'H'].map(c => String(computeValueEnHoja('Resumen', c + r)))); }
      finally { cacheCalculo = null; calcIncTerminarPasada(); }
      return out;
    };
    const t0 = performance.now(); const a = leer(); const ms = Math.round(performance.now() - t0);
    return { vigilada: !!x21Rec('Datos'), ms, a };
  }, M);
  ver('la hoja Datos quedó vigilada (como las enormes)', r3.vigilada, r3.vigilada);
  const esp1 = esperado(montos);
  const comparar = (a, esp) => { const malas = []; esp.forEach((e, i) => { const g = a[i]; if (Math.abs(num(g[0]) - e[0]) > 0.005 || num(g[1]) !== e[1] || Math.abs(num(g[2]) - e[2]) > 0.005 || num(g[3]) !== e[3] || g[4] !== e[4]) malas.push([i + 2, g, e]); }); return malas; };
  const m1 = comparar(r3.a, esp1);
  ver(M + ' filas × 5 fórmulas sobre ' + N + ' filas dan lo mismo que Excel', m1.length === 0, m1.slice(0, 3));
  ver('y en poco tiempo (' + r3.ms + ' ms)', r3.ms < 8000, r3.ms);

  // Editar montos y un código de la hoja grande: lo incremental se entera
  const k0 = codigos[0], k1 = codigos[1];
  const r4 = await page.evaluate(({ M, k0, k1 }) => {
    sheetData.Datos['C' + (k0 + 2)] = '1234.56';
    sheetData.Datos['A' + (k1 + 2)] = 'CAMBIADO';
    const out = [];
    cacheCalculo = {}; calcIncIniciarPasada();
    try { for (let r = 2; r <= M + 1; r++) out.push(['B', 'C', 'F', 'G', 'H'].map(c => String(computeValueEnHoja('Resumen', c + r)))); }
    finally { cacheCalculo = null; calcIncTerminarPasada(); }
    return out;
  }, { M, k0, k1 });
  const montos2 = montos.slice(); montos2[k0] = 1234.56;
  const esp2 = esperado(montos2);
  // la fila del código cambiado ya no lo encuentra
  esp2.forEach((e, r) => { if (codigos[r] === k1) { e[0] = NaN; e[1] = NaN; e[4] = '#N/A'; } });
  const m2 = comparar(r4, esp2).filter(x => !(isNaN(x[2][0]) && /#N\/A/.test(x[1][0]) && /#N\/A/.test(x[1][1]) && x[1][4] === '#N/A'));
  ver('después de editar C' + (k0 + 2) + ' y A' + (k1 + 2) + ': BUSCARV, SUMAR.SI.CONJUNTO y BUSCARX al día', m2.length === 0, m2.slice(0, 3));
  ver('el código cambiado ya no se encuentra (#N/A)', /#N\/A/.test(r4[1][0]) && r4[1][4] === '#N/A', r4[1]);

  ver('errores de la página', errores.slice(0, 5).length === 0, errores.slice(0, 5));
  console.log('FALLOS', fallos);
  await b.close();
})().catch(e => { console.log('FALLA excepción', e.message); console.log('FALLOS', fallos + 1); process.exit(1); });

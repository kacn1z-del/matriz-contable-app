// REDONDEAR como Excel (mitades, decimales negativos, hacia cero), SUMAPRODUCTO(REDONDEAR(rango*0.13;2))
// elemento por elemento, hojas con el mismo nombre que una tabla (Facturas!E2), criterios con fechas
// importadas como texto, y una columna grande de fórmulas que se suma rápido y se recalcula al editar.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const XLSX = require('xlsx-js-style');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const sp = (t) => String(t == null ? '' : t).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
function igual(nombre, real, esperado) { ver(nombre + ' = ' + esperado, sp(real) === sp(esperado), { real, esperado }); }
// Número de lo que muestra la celda ("₡348 610 090,8" → 348610090.8)
const num = (t) => parseFloat(String(t || '').replace(/[^\d,\-]/g, '').replace(',', '.'));
const cerca = (a, b) => Math.abs(a - b) < 0.005;

// Redondeo de Excel hecho aparte, con texto decimal: el número con 15 cifras y la mitad lejos del cero
function redondearRef(x, d) {
  if (x === 0) return 0;
  const neg = x < 0, e = Math.abs(x).toExponential(14), m = /^(\d)\.(\d+)e([+-]\d+)$/.exec(e);
  const digitos = (m[1] + m[2]).split('').map(Number), exp = +m[3];
  const corte = exp + 1 + d; // cuántas cifras quedan
  if (corte <= 0) { const v = corte === 0 && digitos[0] >= 5 ? Math.pow(10, -d) : 0; return neg && v ? -v : v; }
  const q = digitos.slice(0, corte);
  if (corte < digitos.length && digitos[corte] >= 5) { let i = q.length - 1; while (i >= 0 && q[i] === 9) { q[i] = 0; i--; } if (i < 0) q.unshift(1); else q[i]++; }
  const r = Number(q.join('') + 'e' + (-d + (q.length - corte)));
  return neg ? -r : r;
}

// Libro grande (24 000 celdas: la hoja queda "vigilada" como las enormes)
const N = 6000;
let semilla = 7; const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
const filas = [['Fecha', 'Cliente', 'Monto', 'IVA']], montos = [];
for (let i = 2; i <= N + 1; i++) {
  const monto = i === 2 ? 633340.5 : i === 3 ? 1.005 : Math.round(azar() * 90000000) / 100;
  montos.push(monto);
  filas.push([new Date(Date.UTC(2026, (i % 12), 1 + (i % 27))), 'Cliente ' + (i % 7), monto, { f: 'ROUND(C' + i + '*0.13,2)' }]);
}
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas, { cellDates: true }), 'Movimientos');
const ARCH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p47-')), 'Movimientos.xlsx');
XLSX.writeFile(wb, ARCH);
const sumaEsperada = (ms) => Math.round(ms.reduce((s, m) => s + Math.round(redondearRef(m * 0.13, 2) * 100), 0)) / 100;

(async () => {
  // La referencia propia también tiene que estar bien
  igual('ref: 633340.5×0.13', redondearRef(633340.5 * 0.13, 2), 82334.27);
  igual('ref: 1.005', redondearRef(1.005, 2), 1.01);
  igual('ref: -3', redondearRef(1234567.891, -3), 1235000);

  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--js-flags=--max-old-space-size=4096'] });
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));

  // ── 1) REDONDEAR y compañía en una hoja chica ──
  const casos = [
    ['=REDONDEAR(633340.5*0.13;2)', '82 334,27'], ['=ROUND(633340.5*0.13,2)', '82 334,27'],
    ['=REDONDEAR(230000*1.02;-3)', '235 000'], ['=REDONDEAR(1234567.891;-2)', '1 234 600'],
    ['=REDONDEAR(-2.5;0)', '-3'], ['=REDONDEAR(2.5;0)', '3'], ['=REDONDEAR(1.005;2)', '1,01'], ['=REDONDEAR(0.285;2)', '0,29'],
    ['=REDONDEAR.MAS(3.3*3;1)', '9,9'], ['=REDONDEAR.MAS(-2.1;0)', '-3'], ['=REDONDEAR.MENOS(-2.9;0)', '-2'], ['=REDONDEAR.MENOS(-2.5;0)', '-2'],
    ['=TRUNCAR(1234567.891;1)', '1 234 567,8'], ['=TRUNCAR(-7.9)', '-7'],
    ['=REDONDEAR(A1*0.13;2)', '82 334,27'], ['=REDONDEAR(A1;-3)', '633 000'], ['=REDONDEAR(A2/4;2)', '0,83'], ['=REDONDEAR.MENOS(A3;0)', '-2'],
    ['=SUMAPRODUCTO(REDONDEAR(A1:A3*0.13;2))', '82 334,37'], ['=SUMPRODUCT(ROUND(A1:A3*0.13,2))', '82 334,37'],
    ['=SUMAPRODUCTO(ABS(A1:A3))', '633 346,3'], ['=SUMAPRODUCTO(REDONDEAR(A1:A3;0))', '633 341'], ['=SUMAPRODUCTO(TRUNCAR(A1:A3))', '633 341'],
    ['=ENTERO(A3)', '-3'], ['=ABS(A3)+1', '3,5']
  ];
  const r1 = await page.evaluate((casos) => {
    const d = sheetData[activeSheet]; d.A1 = 633340.5; d.A2 = 3.3; d.A3 = -2.5; d.A4 = '';
    return casos.map(([f], i) => { d['C' + (i + 1)] = f; return String(computeValue('C' + (i + 1))); });
  }, casos);
  casos.forEach(([f, esp], i) => igual(f, r1[i], esp));

  // ── 2) Hoja con el mismo nombre que una tabla, y fechas que quedaron como texto ──
  const r2 = await page.evaluate(() => {
    const d = { A1: 'Fecha', B1: 'Monto', C1: 'Estado' };
    const fechas = ['02/07/2026', '15/07/2026', '31/07/2026', '01/08/2026', '20/08/2026', '28/06/2026'];
    const est = ['Aceptada', 'Aceptada', 'Rechazada', 'Aceptada', 'Aceptada', 'Aceptada'];
    fechas.forEach((f, i) => { d['A' + (i + 2)] = f; d['B' + (i + 2)] = String((i + 1) * 1000); d['C' + (i + 2)] = est[i]; });
    sheets.push('Facturas'); sheetData.Facturas = d;
    rangosNombrados.FACTURAS = { hoja: 'Facturas', from: 'A1', to: 'C7', esTabla: true };
    const h = { B5: '01/07/2026', C5: '=FIN.MES(B5,0)' };
    sheets.push('Resumen'); sheetData.Resumen = h;
    const fs_ = {
      E1: '=Facturas!B2', E2: '=SUMA(Facturas!B2:B7)', E3: '=CONTAR.SI.CONJUNTO(Facturas!C2:C7,"Aceptada")',
      E4: '=SUMAR.SI.CONJUNTO(Facturas!$B$2:$B$7,Facturas!$A$2:$A$7,">="&B5,Facturas!$A$2:$A$7,"<="&C5,Facturas!$C$2:$C$7,"Aceptada")',
      E5: '=CONTAR.SI.CONJUNTO(Facturas!A2:A7;">="&B5;Facturas!A2:A7;"<="&C5)', E6: '=SUMA(Facturas[Monto])',
      E7: '=SI(Facturas!A2>=B5;"si";"no")', E8: '=Facturas!A3-Facturas!A2', E9: '=SUMAPRODUCTO((Facturas!A2:A7>=B5)*(Facturas!A2:A7<=C5)*Facturas!B2:B7)',
      E10: '=SUMAR.SI(Facturas!A2:A7;"<"&FECHA(2026;8;1);Facturas!B2:B7)', E11: '=MES(Facturas!A5)', E12: "='Facturas'!B3"
    };
    Object.assign(h, fs_);
    const o = {}; Object.keys(fs_).forEach(k => { o[k] = String(computeValueEnHoja('Resumen', k)); });
    return o;
  });
  igual('Facturas!B2 con una tabla llamada Facturas', r2.E1, '1000');
  igual('SUMA(Facturas!B2:B7)', r2.E2, '21 000');
  igual('CONTAR.SI.CONJUNTO por estado', r2.E3, '5');
  igual('SUMAR.SI.CONJUNTO por fechas de texto (julio, aceptadas)', r2.E4, '3 000');
  igual('CONTAR.SI.CONJUNTO por fechas de texto', r2.E5, '3');
  igual('la tabla sigue funcionando: SUMA(Facturas[Monto])', r2.E6, '21 000');
  igual('SI con fecha de texto', r2.E7, 'si');
  igual('resta de fechas de texto', r2.E8, '13');
  igual('SUMAPRODUCTO con fechas de texto', r2.E9, '6 000');
  igual('SUMAR.SI con "<"&FECHA', r2.E10, '12 000');
  igual('MES de una fecha de texto', r2.E11, '8');
  igual("'Facturas'!B3", r2.E12, '2000');
  await page.evaluate(() => { sheets.splice(sheets.indexOf('Facturas'), 1); sheets.splice(sheets.indexOf('Resumen'), 1); delete sheetData.Facturas; delete sheetData.Resumen; delete rangosNombrados.FACTURAS; });

  // ── 3) Libro importado con una columna de 6000 fórmulas =ROUND(C*0.13,2) ──
  await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', ARCH);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const vigilada = await page.evaluate(() => !!x21Rec(activeSheet));
  ver('la hoja importada quedó vigilada (como las enormes)', vigilada, vigilada);
  const fin = N + 1;
  const r3 = await page.evaluate((fin) => {
    const h = activeSheet, d = sheetData[h], o = {};
    let t = performance.now(); d.F1 = '=SUM(D2:D' + fin + ')'; buildTable(); o.ms = Math.round(performance.now() - t);
    o.F1 = document.getElementById('cell_F1').textContent;
    d.F2 = '=SUMPRODUCT(ROUND(C2:C' + fin + '*0.13,2))'; d.F3 = '=MAX(D2:D' + fin + ')'; d.F4 = '=COUNT(D2:D' + fin + ')'; d.F5 = '=AVERAGE(D2:D3)';
    buildTable();
    ['F2', 'F3', 'F4', 'F5', 'D2', 'D3'].forEach(k => { o[k] = (document.getElementById('cell_' + k) || {}).textContent; });
    return o;
  }, fin);
  const fmt = (x) => { const [e, dd] = x.toFixed(2).split('.'); return e.replace(/\B(?=(\d{3})+(?!\d))/g, ' ').replace(/ /g, ' ') + ',' + dd; };
  const norm = (t) => String(t || '').replace(/[\s  ₡]/g, ' ').replace(/ +/g, ' ').trim();
  const sumaIni = sumaEsperada(montos);
  ver('SUMA de la columna de fórmulas = ' + fmt(sumaIni), cerca(num(r3.F1), sumaIni), r3);
  ver('SUMAPRODUCTO(ROUND(...)) da lo mismo', cerca(num(r3.F2), sumaIni), r3.F2);
  ver('D2 = 82 334,27 (633340.5 × 0.13 como Excel)', /82\s?334,27/.test(norm(r3.D2)), r3.D2);
  ver('D3 = 0,13 (1.005 × 0.13)', /^0,13$/.test(norm(r3.D3)), r3.D3);
  ver('CONTAR de la columna = ' + N, norm(r3.F4).replace(/ /g, '') === String(N), r3.F4);
  ver('PROMEDIO(D2:D3) = 41 167,2', /41\s?167,2/.test(norm(r3.F5)), r3.F5);
  const maxEsp = Math.max(...montos.map(m => redondearRef(m * 0.13, 2)));
  ver('MAX de la columna = ' + fmt(maxEsp), cerca(num(r3.F3), maxEsp), r3.F3);
  console.log('      (primera suma con dibujo: ' + r3.ms + ' ms)');

  // Editar C2 desde la hoja: la suma tiene que cambiar (la columna C está vigilada)
  await page.evaluate(() => { ventanaAsegurarFila(1); document.getElementById('cell_C2').scrollIntoView({ block: 'center' }); });
  await page.click('#cell_C2'); await page.keyboard.type('1000'); await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  const r4 = await page.evaluate(() => ({ C2: sheetData[activeSheet].C2, D2: document.getElementById('cell_D2').textContent, F1: document.getElementById('cell_F1').textContent, F2: document.getElementById('cell_F2').textContent }));
  const montos2 = montos.slice(); montos2[0] = 1000;
  const suma2 = sumaEsperada(montos2);
  ver('C2 quedó en 1000', String(r4.C2) === '1000', r4);
  ver('D2 se recalculó (130)', norm(r4.D2).replace(/ /g, '') === '130' || norm(r4.D2).replace(/ /g, '') === '130,00', r4.D2);
  ver('la SUMA se recalculó al editar C2 = ' + fmt(suma2), cerca(num(r4.F1), suma2), r4);
  ver('el SUMAPRODUCTO también', cerca(num(r4.F2), suma2), r4.F2);

  // Cambiar una fórmula de la columna (D5 = 0): la suma también cambia
  const r5 = await page.evaluate(() => { const d = sheetData[activeSheet]; const antes = d.C5; d.D5 = '0'; if (typeof marcarCeldaSucia === 'function') marcarCeldaSucia('D5'); buildTable(); return { F1: document.getElementById('cell_F1').textContent, C5: antes }; });
  const montos3 = montos2.slice(); const sin5 = sumaEsperada(montos3) - redondearRef(montos3[3] * 0.13, 2);
  ver('cambiar D5 por 0 se nota en la SUMA = ' + fmt(sin5), cerca(num(r5.F1), sin5), r5);

  ver('errores de la página', errores.slice(0, 5).length === 0, errores.slice(0, 5));
  console.log('FALLOS', fallos);
  await b.close();
})().catch(e => { console.log('FALLA excepción', e.message); console.log('FALLOS', fallos + 1); process.exit(1); });

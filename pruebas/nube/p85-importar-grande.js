// Importar un Excel grande sin congelar la pantalla: las celdas se arman por tandas, los formatos
// iguales quedan compartidos (EXCEL 36) y deshacer no copia la hoja entera.
//   node p85-importar-grande.js            (usa la app de assets/)
//   HTML=/ruta/app.html FILAS=100000 node p85-importar-grande.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const XLSX = require('xlsx-js-style');
const N = +process.env.FILAS || 100000, U = N + 1, NC = 10;
let fallos = 0;
function ver(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → obtuve ' + JSON.stringify(obtenido).slice(0, 300) + ', esperaba ' + JSON.stringify(esperado).slice(0, 300)));
}

// El libro: fecha, cuenta, detalle, monto, IVA (fórmula), total (fórmula), un código con ceros
// adelante (texto que parece número) y un Resumen por cuenta con SUMAR.SI.CONJUNTO
const ws = { A1: { t: 's', v: 'Fecha' }, B1: { t: 's', v: 'Cuenta' }, C1: { t: 's', v: 'Detalle' }, D1: { t: 's', v: 'Monto' }, E1: { t: 's', v: 'IVA' }, F1: { t: 's', v: 'Total' }, G1: { t: 's', v: 'Código' } };
const esperado = {};
for (let c = 1; c <= NC; c++) esperado[c] = 0;
for (let i = 0; i < N; i++) {
  const r = i + 2, cta = 1 + (i % NC), m = (i * 37) % 100000;
  esperado[cta] += m;
  ws['A' + r] = { t: 'n', v: 44927 + (i % 730), z: 'dd/mm/yyyy' };
  ws['B' + r] = { t: 's', v: 'Cta ' + cta };
  ws['C' + r] = { t: 's', v: 'Movimiento ' + r };
  ws['D' + r] = { t: 'n', v: m };
  ws['E' + r] = { t: 'n', f: `ROUND(D${r}*0.13,2)` };
  ws['F' + r] = { t: 'n', f: `D${r}+E${r}` };
  if (i % 1000 === 0) ws['G' + r] = { t: 's', v: '00' + r };
}
ws['!ref'] = 'A1:G' + U;
const res = [['Cuenta', 'Monto']];
for (let c = 1; c <= NC; c++) res.push(['Cta ' + c, { f: `SUMIFS(Movimientos!D2:D${U},Movimientos!B2:B${U},A${c + 1})` }]);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Movimientos');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(res), 'Resumen');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'p85-'));
const ARCH = path.join(DIR, 'Grande.xlsx');
XLSX.writeFile(wb, ARCH, { compression: true });

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => {
    try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {}
    window.__largas = [];
    try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__largas.push(e.duration))).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  });
  async function abrir(recargar) {
    if (recargar) await page.reload(); else await page.goto('file://' + HTML);
    await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && typeof x36Rec === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show'));
      window.__paso = function (f) { snapshot(); f(); buildTable(); autoSave(); x26Cerrar(true); };
    });
  }
  const num = (s) => { let t = String(s).replace(/[\s\u00a0\u202f]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); return Math.round(parseFloat(t)); };
  const resumen = async () => (await page.evaluate((NC) => { const o = []; for (let f = 2; f <= NC + 1; f++) o.push(String(computeValueEnHoja('Resumen', 'B' + f))); return o; }, NC)).map(num);
  const esperadoL = []; for (let c = 1; c <= NC; c++) esperadoL.push(esperado[c]);
  await abrir(false);

  // 1) Importar
  await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; window.__largas = []; });
  const t0 = Date.now();
  await page.setInputFiles('#excelFileInput', ARCH);
  // Mientras se arman las celdas, la página sigue respondiendo (la barra de avance se mueve)
  let respondio = 0;
  for (let i = 0; i < 400; i++) {
    const r = await Promise.race([page.evaluate(() => ({ listo: /Excel importado/.test(document.getElementById('saveStatus').textContent), barra: (document.querySelector('#rgProgreso .rgTxt') || {}).textContent || '' })), new Promise(ok => setTimeout(() => ok(null), 3000))]);
    if (r && /Armando la hoja/.test(r.barra)) respondio++;
    if (r && r.listo) break;
    await page.waitForTimeout(150);
  }
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 300000, polling: 200 });
  await page.waitForTimeout(1500);
  const largas = await page.evaluate(() => window.__largas.slice());
  console.log('      importar ' + N + ' filas: ' + (Date.now() - t0) + ' ms, pantalla congelada máx ' + Math.round(Math.max(0, ...largas)) + ' ms');
  ver('mientras se arman las celdas la página responde y muestra el avance', respondio > 0, true);
  ver('al terminar se cierra la barra de avance', await page.evaluate(() => !(document.getElementById('rgProgreso') || { classList: { contains: () => false } }).classList.contains('show')), true);
  ver('el Resumen da lo mismo que Excel', await resumen(), esperadoL);
  const info = await page.evaluate(() => {
    var rec = x21Rec('Movimientos'), r36 = x36Rec(sheetFormats.Movimientos), t = x36Plano(sheetFormats.Movimientos);
    var orden = rec.orden; rec.orden = null; var bien = x21OrdenFormulas(rec);
    return {
      grande: !!rec, formulas: rec.formulas.size, ordenIgual: !!orden && orden.length === bien.length && orden.every((k, i) => k === bien[i]),
      d2: sheetData.Movimientos.D2, e2: sheetData.Movimientos.E2, g2: sheetData.Movimientos.G2,
      formatos: !!r36 && r36.compartido, fecha: !!(t.A2 && t.A2.numFormat), comparten: t.A50001 === t.A50002 && t.A50001 === t.A90001 && x36Compartidos.has(t.A50001),
      codigo: !!(t.G2 && t.G2.esTexto), codigoCompartido: x36Compartidos.has(t.G2),
    };
  });
  ver('la hoja quedó como hoja grande, con sus fórmulas y en orden de cálculo', [info.grande, info.formulas, info.ordenIgual], [true, 2 * N, true]);
  ver('las celdas quedaron', [info.d2, info.e2, info.g2], ['0', '=REDONDEAR(D2*0.13,2)', '002']);
  ver('las fechas comparten un solo formato (y el código con ceros es texto)', [info.formatos, info.fecha, info.comparten, info.codigo, info.codigoCompartido], [true, true, true, true, true]);
  ver('la sombra de deshacer de los formatos es una marca (no una copia)', await page.evaluate(() => { x26Cerrar(true); return x26EsMarca(x26.S.sheetFormats.Movimientos); }), true);

  // 2) Cambiar el formato de una celda no cambia las otras, y se deshace
  ver('cambiar una fecha no cambia las demás, y se deshace', await page.evaluate(() => {
    activeSheet = 'Movimientos'; buildTable();
    __paso(function () { sheetFormats.Movimientos.A5.bold = true; });
    var r = [sheetFormats.Movimientos.A5.bold, sheetFormats.Movimientos.A6.bold, undoStack[undoStack.length - 1].e.length];
    undo(); r.push(sheetFormats.Movimientos.A5.bold, !!sheetFormats.Movimientos.A5.numFormat);
    redo(); r.push(sheetFormats.Movimientos.A5.bold);
    undo();
    return r;
  }), [true, undefined, 1, undefined, true, true]);

  // 3) Deshacer el importar quita la hoja (sin copiar el millón de formatos) y rehacer la devuelve igual
  const antesFmt = await page.evaluate(() => JSON.stringify(x36Plano(sheetFormats.Movimientos).A7));
  const desh = await page.evaluate(() => {
    var a = performance.now();
    while (undoStack.length && sheets.indexOf('Movimientos') !== -1) undo();
    var ms1 = performance.now() - a, quito = sheets.indexOf('Movimientos') === -1 && !sheetFormats.Movimientos;
    a = performance.now();
    while (redoStack.length && sheets.indexOf('Movimientos') === -1) redo();
    var ms2 = performance.now() - a;
    return { quito, volvio: sheets.indexOf('Movimientos') !== -1, fmt: JSON.stringify(x36Plano(sheetFormats.Movimientos || {}).A7), anotada: !!x36Rec(sheetFormats.Movimientos), ms1: Math.round(ms1), ms2: Math.round(ms2) };
  });
  console.log('      deshacer el importar ' + desh.ms1 + ' ms, rehacerlo ' + desh.ms2 + ' ms');
  ver('deshacer el importar quita la hoja y rehacerlo la devuelve con sus formatos', [desh.quito, desh.volvio, desh.fmt, desh.anotada], [true, true, antesFmt, true]);
  ver('después de rehacer, el Resumen sigue igual', await resumen(), esperadoL);

  // 4) Volver a abrir la app: formatos y Resumen
  await page.waitForFunction(() => !x36Guardando && !x36Prog && !x21Guardando, null, { timeout: 300000, polling: 300 });
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => !x36Guardando && !x36Prog && !x21Guardando, null, { timeout: 300000, polling: 300 });
  await abrir(true);
  await page.waitForFunction(() => sheets.indexOf('Movimientos') !== -1 && !Object.keys(x36Cargando).length && typeof x21Pendientes !== 'undefined' && !x21Pendientes.length, null, { timeout: 300000, polling: 300 });
  await page.waitForTimeout(1500);
  ver('al volver a abrir están los formatos', await page.evaluate(() => { var t = x36Plano(sheetFormats.Movimientos); return [!!(t.A2 && t.A2.numFormat), !!(t[sheets.length && 'A' + 50001] || {}).numFormat, !!(t.G2 && t.G2.esTexto), t.A5 && t.A5.bold]; }), [true, true, true, undefined]);
  ver('al volver a abrir, el Resumen da lo mismo', await resumen(), esperadoL);
  const guardada = () => page.evaluate(() => x21Tx('readonly', function (s) { var o = { v3: 0, viejos: 0 }; var rq = s.openCursor(); rq.onsuccess = function () { var c = rq.result; if (!c) return; if (/\|Movimientos\||^Movimientos\|/.test(String(c.key)) && String(c.key).split('|').pop() !== 'meta') { if (c.value && c.value.v === 3) o.v3++; else o.viejos++; } c.continue(); }; return { result: o }; }));
  const esperarGuardado = async () => { for (let i = 0; i < 2; i++) { await page.waitForFunction(() => !x36Guardando && !x36Prog && !x21Guardando && !x21GuardadoTimer, null, { timeout: 300000, polling: 300 }); await page.waitForTimeout(1500); } };
  const nPedazos = Math.floor(N / 5000) + 1;
  ver('la hoja grande se guarda por columnas (un pedazo cada 5000 filas)', await guardada(), { v3: nPedazos, viejos: 0 });
  // El orden de cálculo y las fórmulas que pueden derramar quedan anotados al abrir (no se recorre la hoja otra vez)
  ver('al abrir quedan anotados el orden de cálculo y las fórmulas que derraman', await page.evaluate(() => {
    var rec = x21Rec('Movimientos'), o = rec.orden, a = rec.arr; rec.orden = null; rec.arr = null;
    var b = x21OrdenFormulas(rec), m = x21Matrices(rec);
    return [!!o && o.length === b.length && o.every((k, i) => k === b[i]), !!a && a.size === m.size, rec.formulas.size];
  }), [true, true, 2 * N]);

  // 5) Lo que se escribe mientras la hoja todavía se está abriendo no se pierde
  // (un guion que corre al cargar la página escribe en cuanto la hoja empieza a abrirse)
  await page.addInitScript(() => {
    if (sessionStorage.getItem('p85escribir') !== '1') return;
    sessionStorage.removeItem('p85escribir');
    var iv = setInterval(function () {
      if (typeof x21Cargando !== 'undefined' && x21Cargando.Movimientos && sheetData && sheetData.Movimientos) { sheetData.Movimientos.D3 = '777'; window.__escribio = true; clearInterval(iv); }
    }, 1);
    setTimeout(function () { clearInterval(iv); }, 60000);
  });
  await page.evaluate(() => sessionStorage.setItem('p85escribir', '1'));
  await abrir(true);
  await page.waitForFunction(() => !Object.keys(x21Cargando).length && !Object.keys(x36Cargando).length, null, { timeout: 300000, polling: 200 });
  await page.waitForTimeout(1500);
  const escribio = await page.evaluate(() => !!window.__escribio);
  if (escribio) {
    ver('lo escrito mientras se abría la hoja quedó', await page.evaluate(() => [String(sheetData.Movimientos.D3), String(sheetData.Movimientos.D4), x21Rec('Movimientos').formulas.size]), ['777', '74', 2 * N]);
  } else console.log('      (la hoja abrió antes de poder escribir: no se revisa lo escrito mientras se abre)');

  // 6) Un libro guardado con la versión anterior (un objeto por pedazo) se abre igual y se pasa al formato nuevo
  await page.evaluate(() => { sheetData.Movimientos.D3 = '37'; x21Rec('Movimientos').sucios[0] = 1; autoSave(); });
  await esperarGuardado();
  await page.evaluate(() => x21Tx('readwrite', function (s) {
    var rq = s.openCursor();
    rq.onsuccess = function () {
      var c = rq.result; if (!c) return;
      var v = c.value;
      if (v && v.v === 3) {
        var o = {};
        v.cols.forEach(function (cc) {
          var L = colLetter(cc[0]);
          for (var i = 0; i < cc[1].length; i++) { var tp = cc[1][i]; if (!tp) continue; o[L + (v.r1 + i + 1)] = tp === 1 ? String(cc[2][i]) : tp === 2 ? cc[2][i] : cc[3][i]; }
        });
        c.update(o);
      }
      c.continue();
    };
  }));
  ver('(la prueba dejó los pedazos en el formato anterior)', await guardada(), { v3: 0, viejos: nPedazos });
  await abrir(true);
  await page.waitForFunction(() => sheets.indexOf('Movimientos') !== -1 && !Object.keys(x21Cargando).length && !Object.keys(x36Cargando).length, null, { timeout: 300000, polling: 300 });
  await page.waitForTimeout(1500);
  ver('un libro guardado con la versión anterior abre igual', [await resumen(), await page.evaluate(() => [String(sheetData.Movimientos.D5), sheetData.Movimientos.E5, String(sheetData.Movimientos.G2), x21Rec('Movimientos').formulas.size])], [esperadoL, ['111', '=REDONDEAR(D5*0.13,2)', '002', 2 * N]]);
  await page.evaluate(() => autoSave());
  await esperarGuardado();
  ver('y queda guardado en el formato nuevo', await guardada(), { v3: nPedazos, viejos: 0 });
  ver('errores de la página', errores, []);
  console.log('FALLOS ' + fallos);
  await b.close();
  process.exit(fallos ? 1 : 0);
})();

// Solver: resolver con los tres métodos, el cuadro, el informe, VBA y el modelo de ida y vuelta con Excel.
//   node p20-solver.js        HTML=/ruta/app.html node p20-solver.js
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const XLSX = require('xlsx-js-style');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 400))); }
function leerZip(buf) {
  const z = XLSX.CFB.read(buf, { type: 'buffer' }), out = {};
  z.FullPaths.forEach((p, i) => { const e = z.FileIndex[i]; if (e.type === 2) out[p.replace(/^Root Entry\//, '').replace(/^\//, '')] = Buffer.from(e.content).toString('utf8'); });
  return out;
}
const cerca = (a, b, t) => Math.abs(a - b) <= (t || 1e-6) * Math.max(1, Math.abs(b));
async function abrir(b) {
  const page = await b.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  // Sin red; la librería de Excel sale de node_modules (la ruta que se registra último manda)
  await page.route(/^https?:/, r => r.abort());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof abrirSolver === 'function' && typeof buildTable === 'function' && window.XLSX, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  return { page, errores };
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p20-'));
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const { page, errores } = await abrir(b);
  const resolver = (celdas, M) => page.evaluate(([celdas, M]) => {
    var h = activeSheet; sheetData[h] = {}; Object.keys(celdas).forEach(function (k) { sheetData[h][k] = celdas[k]; });
    var P = slvArmar(M, h); if (P.error) return { error: P.error };
    P.metodo = M.metodo;
    var r = slvResolverSincrono(P, P.vars.map(function (c) { var v = slvLeer(c); return isFinite(v) ? v : 0; }));
    return { estado: r.estado, x: r.x, obj: r.x ? (slvEscribir(P, r.x), slvLeer(P.obj)) : null };
  }, [celdas, M]);
  const mezcla = { D1: '=20*B2+30*B3', D2: '=B2+2*B3', D3: '=3*B2+B3' };
  const M = (metodo, extra) => ({ obj: 'D1', tipo: 'max', vars: 'B2:B3', restr: [{ izq: 'D2', op: '<=', der: '40' }, { izq: 'D3', op: '<=', der: '30' }].concat(extra || []), noNeg: true, metodo });
  let r = await resolver(mezcla, M('simplex'));
  ver('Simplex LP: 620 con 4 mesas y 18 sillas', r.estado === 'opt' && cerca(r.obj, 620) && cerca(r.x[0], 4) && cerca(r.x[1], 18), r);
  r = await resolver(mezcla, M('grg'));
  ver('GRG no lineal en el mismo modelo', r.estado === 'opt' && cerca(r.obj, 620, 1e-4), r);
  r = await resolver(mezcla, M('evo', [{ izq: 'B2:B3', op: '<=', der: '50' }]));
  ver('Evolutivo se acerca al óptimo', r.estado === 'evo' && r.obj > 600 && r.obj <= 620 * (1 + 1e-5), r);
  r = await resolver({ D1: '=SUMAPRODUCTO(A2:A5;B2:B5)', D2: '=SUMAPRODUCTO(A2:A5;C2:C5)', B2: '10', B3: '13', B4: '7', B5: '8', C2: '3', C3: '4', C4: '2', C5: '3' },
    { obj: 'D1', tipo: 'max', vars: 'A2:A5', restr: [{ izq: 'D2', op: '<=', der: '7' }, { izq: 'A2:A5', op: 'bin' }], noNeg: true, metodo: 'simplex' });
  ver('Binarias (mochila): 23', r.estado === 'opt' && cerca(r.obj, 23) && r.x.join(',') === '1,1,0,0', r);
  r = await resolver({ D1: '=5*B2+4*B3', D2: '=6*B2+4*B3', D3: '=B2+2*B3' }, { obj: 'D1', tipo: 'max', vars: 'B2:B3', restr: [{ izq: 'D2', op: '<=', der: '24' }, { izq: 'D3', op: '<=', der: '6' }, { izq: 'B2:B3', op: 'int' }], noNeg: true, metodo: 'simplex' });
  ver('Enteros: 20', r.estado === 'opt' && cerca(r.obj, 20) && r.x.every(Number.isInteger), r);
  r = await resolver({ B2: '0', B3: '0', D1: '=(B2-3)^2+(B3-2)^2', D2: '=B2+B3' }, { obj: 'D1', tipo: 'min', vars: 'B2:B3', restr: [{ izq: 'D2', op: '<=', der: '4' }], noNeg: true, metodo: 'grg' });
  ver('GRG: mínimo no lineal 0,5', r.estado === 'opt' && cerca(r.obj, 0.5, 1e-4), r);
  r = await resolver({ B2: '0', B3: '0', D1: '=(B2-3)^2+(B3-2)^2' }, { obj: 'D1', tipo: 'min', vars: 'B2:B3', restr: [], noNeg: true, metodo: 'simplex' });
  ver('Simplex avisa que el modelo no es lineal', r.estado === 'nolineal', r);
  r = await resolver({ B2: '1', B3: '1', E1: '10', D1: '=B2*B3', D2: '=B2+B3' }, { obj: 'D1', tipo: 'max', vars: 'B2:B3', restr: [{ izq: 'D2', op: '=', der: 'E1' }], noNeg: true, metodo: 'grg' });
  ver('GRG con igualdad contra una celda: 25', r.estado === 'opt' && cerca(r.obj, 25, 1e-4), r);
  r = await resolver({ B2: '1', D1: '=B2*2+1' }, { obj: 'D1', tipo: 'valor', valor: '11', vars: 'B2', restr: [], noNeg: true, metodo: 'grg' });
  ver('Valor de 11', r.estado === 'opt' && cerca(r.x[0], 5, 1e-5), r);
  r = await resolver({ D1: '=B2+B3', D2: '=B2+B3' }, { obj: 'D1', tipo: 'max', vars: 'B2:B3', restr: [{ izq: 'D2', op: '>=', der: '10' }, { izq: 'B2:B3', op: '<=', der: '3' }], noNeg: true, metodo: 'simplex' });
  ver('Sin solución factible', r.estado === 'inf', r);
  r = await resolver({ D1: '=B2+B3' }, { obj: 'D1', tipo: 'max', vars: 'B2:B3', restr: [], noNeg: true, metodo: 'simplex' });
  ver('Objetivo sin límite', r.estado === 'unb', r);
  r = await resolver({ B2: '0', D1: '=SI(B2>5;10-B2;B2)' }, { obj: 'D1', tipo: 'max', vars: 'B2', restr: [{ izq: 'B2', op: '<=', der: '10' }, { izq: 'B2', op: 'int' }], noNeg: true, metodo: 'evo' });
  ver('Evolutivo con SI', r.estado === 'evo' && cerca(r.obj, 5), r);
  // Evolutivo sin límites en las variables: antes pedía límites; ahora busca igual (rango que crece solo)
  r = await resolver({ B2: '0', B3: '0', D1: '=(B2-3)^2+(B3+2)^2' }, { obj: 'D1', tipo: 'min', vars: 'B2:B3', restr: [], noNeg: false, metodo: 'evo' });
  ver('Evolutivo sin ningún límite: mínimo en (3; -2)', r.estado === 'evo' && r.obj < 1e-3 && Math.abs(r.x[0] - 3) < 0.05 && Math.abs(r.x[1] + 2) < 0.05, r);
  r = await resolver({ B2: '1', D1: '=ABS(B2-250)' }, { obj: 'D1', tipo: 'min', vars: 'B2', restr: [], noNeg: true, metodo: 'evo' });
  ver('Evolutivo sin límite superior llega lejos (250)', r.estado === 'evo' && Math.abs(r.x[0] - 250) < 0.5, r);
  r = await resolver({ B2: '0', D1: '=0-(B2+5000)^2', D2: '=B2' }, { obj: 'D1', tipo: 'max', vars: 'B2', restr: [{ izq: 'D2', op: '<=', der: '0' }], noNeg: false, metodo: 'evo' });
  ver('Evolutivo sin límite inferior llega a -5000', r.estado === 'evo' && Math.abs(r.x[0] + 5000) < 1, r);

  // ── Cuadro, informe y deshacer ──
  await page.evaluate(() => { var h = activeSheet; sheetData[h] = { A2: 'Mesas', A3: 'Sillas', B1: 'Cantidad', C1: 'Ganancia', C2: '20', C3: '30', A5: 'Ganancia total', D5: '=SUMAPRODUCTO(B2:B3;C2:C3)', D6: '=B2+2*B3', D7: '=3*B2+B3', E6: '40' }; buildTable(); abrirSolver(); });
  await page.fill('#slvObj', '$D$5'); await page.fill('#slvVars', '$B$2:$B$3');
  await page.click('#slvAgregar'); await page.fill('.slvR:nth-child(1) .slvIzq', '$D$6'); await page.fill('.slvR:nth-child(1) .slvDer', '$E$6');
  await page.click('#slvAgregar'); await page.fill('.slvR:nth-child(2) .slvIzq', '$D$7'); await page.fill('.slvR:nth-child(2) .slvDer', '30');
  await page.click('#slvAgregar'); await page.selectOption('.slvR:nth-child(3) .slvOp', 'int'); await page.fill('.slvR:nth-child(3) .slvIzq', '$B$2:$B$3');
  await page.selectOption('#slvMetodo', 'simplex');
  await page.click('#mcrPanelFoot button.ok');
  await page.waitForFunction(() => document.getElementById('mcrPanelTitulo').textContent.indexOf('Resultados') !== -1, null, { timeout: 30000 });
  let v = await page.evaluate(() => [getRaw('B2'), getRaw('B3'), /encontró una solución/.test(document.querySelector('.slvMsg').textContent)]);
  ver('El cuadro escribe la solución', v[0] === '4' && v[1] === '18' && v[2], v);
  await page.check('#slvInforme'); await page.click('#mcrPanelFoot button.ok'); await page.waitForTimeout(300);
  v = await page.evaluate(() => [activeSheet, getRaw('A1'), Object.values(sheetData[activeSheet]).filter(x => x === 'Vinculante').length, Object.values(sheetData[activeSheet]).indexOf('Mesas Cantidad') !== -1, Object.values(sheetData[activeSheet]).indexOf('Entero') !== -1]);
  ver('Informe de respuestas', /^Informe de respuestas/.test(v[0]) && v[1] === 'Informe de respuestas de Solver' && v[2] >= 4 && v[3] && v[4], v);
  v = await page.evaluate(() => { activeSheet = sheets[0]; buildTable(); renderTabs(); undo(); undo(); return [getRaw('B2'), getRaw('B3')]; });
  ver('Deshacer quita la solución', v[0] === '' && v[1] === '', v);

  // ── VBA ──
  v = await page.evaluate(async () => {
    var codigo = 'Sub Prueba()\n  SolverReset\n  SolverOk SetCell:=Range("D5"), MaxMinVal:=1, ByChange:="$B$2:$B$3", Engine:=2\n  SolverAdd CellRef:="$D$6", Relation:=1, FormulaText:="$E$6"\n  SolverAdd CellRef:="$D$7", Relation:=1, FormulaText:="30"\n  Range("F1").Value = SolverSolve(True)\n  SolverFinish KeepFinal:=1\nEnd Sub';
    var pr = MotorVBA.crearProyecto({ host: vbaHost(), modulos: [{ nombre: 'Module1', tipo: 'modulo', codigo: codigo }] });
    if (pr.errores.length) return { err: pr.errores.map(function (e) { return e.mensaje; }).join(';') };
    try { await pr.ejecutar('Prueba'); } catch (e) { return { err: e.message }; }
    return [getRaw('B2'), getRaw('B3'), String(getRaw('F1'))];
  });
  ver('VBA: SolverOk, SolverAdd y SolverSolve', v[0] === '4' && v[1] === '18' && v[2] === '0', v);

  // ── Excel de ida y vuelta ──
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => { iniciarCacheCalculo(); try { exportarExcelInterno(); } finally { terminarCacheCalculo(); } })]);
  const salida = path.join(dir, 'solver.xlsx'); await dl.saveAs(salida);
  const wbX = leerZip(fs.readFileSync(salida))['xl/workbook.xml'] || '';
  const nombre = n => (wbX.match(new RegExp('<definedName name="' + n + '" localSheetId="0" hidden="1">([^<]*)</definedName>')) || [])[1];
  ver('Exporta el modelo como los nombres solver_* de Excel', [nombre('solver_opt'), nombre('solver_adj'), nombre('solver_typ'), nombre('solver_num'), nombre('solver_rel2'), nombre('solver_rhs1'), nombre('solver_eng')].join('|') === 'Hoja1!$D$5|Hoja1!$B$2:$B$3|1|2|1|Hoja1!$E$6|2', wbX.match(/<definedNames>[\s\S]*?<\/definedNames>/));
  const otra = await abrir(b);
  await otra.page.setInputFiles('#excelFileInput', salida);
  await otra.page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 60000 });
  await otra.page.waitForTimeout(400);
  v = await otra.page.evaluate(() => { var M = slvModelo('Hoja1'); return M && [M.obj, M.vars, M.restr.length, M.restr[0].der, M.metodo]; });
  ver('Importa el modelo de Solver del .xlsx', v && v.join('|') === '$D$5|$B$2:$B$3|2|$E$6|simplex', v);
  ver('Sin errores en la página', !errores.length && !otra.errores.length, errores.concat(otra.errores));
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})();

// Código de complementos de Excel (Office.js): Excel.run(async (context) => { … load … await context.sync(); })
// corre en la matriz con propiedades (values, formulas, format.fill.color…), tablas, gráficos, hojas, nombres,
// errores como en Excel (ItemNotFound), fragmentos de Script Lab (.yaml) y Deshacer.
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(real)).slice(0, 900) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 400) + ')'));
}
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept());
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));
  const correr = (codigo) => page.evaluate(c => ejecutarScriptExcel(c).then(r => ({ salida: r.salida, resultado: r.resultado === undefined ? null : r.resultado }), e => ({ error: xsMensajeError(e), codigo: e.code || null, salida: e.salida || [] })), codigo);
  const celdas = (hoja, ids) => page.evaluate(([h, l]) => l.map(id => (sheetData[h] || {})[id] === undefined ? '' : sheetData[h][id]), [hoja, ids]);
  const nb = x => x.map(s => String(s).replace(/[\u00a0\u202f]/g, ' '));

  ver('se reconoce el código de complementos', await page.evaluate(() => [esCodigoOfficeJs('await Excel.run(async (context) => {})'), esScriptExcel('Excel.run(ctx => ctx.sync())'), esScriptExcel('hoja.activa()')]), [true, true, false]);

  // 1) El ejemplo típico de la documentación: escribir datos, formato y sync
  let r = await correr(`await Excel.run(async (context) => {
  const sheet = context.workbook.worksheets.getActiveWorksheet();
  const data = [["Producto", "Cantidad", "Precio"], ["Café", 3, 1500], ["Pan", 10, 800], ["Leche", 4, 1200]];
  const range = sheet.getRange("A1:C4");
  range.values = data;
  range.format.autofitColumns();
  const header = sheet.getRange("A1:C1");
  header.format.fill.color = "#4472C4";
  header.format.font.color = "white";
  header.format.font.bold = true;
  sheet.getRange("D1").values = [["Total"]];
  sheet.getRange("D2:D4").formulas = [["=B2*C2"], ["=B3*C3"], ["=B4*C4"]];
  sheet.getRange("C2:D4").numberFormat = [["#,##0"]];
  await context.sync();
});`);
  ver('el ejemplo corre sin errores', r, { salida: [], resultado: null });
  ver('valores y fórmulas quedan en la hoja', await celdas('Hoja1', ['A1', 'B2', 'C4', 'D1', 'D2', 'D4']), ['Producto', '3', '1200', 'Total', '=B2*C2', '=B4*C4']);
  ver('el formato del encabezado', await page.evaluate(() => { const f = sheetFormats.Hoja1; return [!!f.A1.bold, f.B1.bgColor, f.C1.fontColor, f.D3.numFormat && f.D3.numFormat.type]; }), [true, '#4472C4', '#FFFFFF', 'number']);

  // 2) load + sync para leer, como en Excel
  r = await correr(`async function run() {
  await Excel.run(async (context) => {
    const sheet = context.workbook.worksheets.getItem("Sheet1");
    const used = sheet.getUsedRange();
    used.load("address, rowCount, columnCount, values");
    const total = sheet.getRange("D2:D4");
    total.load(["values", "text"]);
    await context.sync();
    console.log(used.address, used.rowCount, used.columnCount);
    console.log(JSON.stringify(total.values), total.text[0][0]);
    console.log(JSON.stringify(used.toJSON().values[1]));
  });
}`);
  ver('load/sync y propiedades', nb(r.salida), ['Hoja1!A1:D4 4 4', '[[4500],[8000],[4800]] 4 500', '["Café",3,1500,4500]']);

  // 3) Tablas: add, nombre, rows.add, columnas, filtro, orden, totales
  r = await correr(`Excel.run(async (context) => {
  const sheet = context.workbook.worksheets.getActiveWorksheet();
  const tabla = sheet.tables.add("A1:D4", true);
  tabla.name = "Ventas";
  tabla.rows.add(null, [["Queso", 2, 2500, "=B5*C5"]]);
  tabla.getHeaderRowRange().format.font.italic = true;
  tabla.columns.getItem("Precio").getDataBodyRange().format.fill.color = "#FFF2CC";
  tabla.sort.apply([{ key: 3, ascending: false }]);
  tabla.showTotals = true;
  tabla.load("name, showTotals");
  const cuerpo = tabla.getDataBodyRange().load("values");
  const filas = tabla.rows.load("items");
  await context.sync();
  console.log(tabla.name, tabla.showTotals, filas.items.length, cuerpo.values.map(f => f[0]).join(","));
  console.log(context.workbook.tables.getItem("ventas").getRange().address, context.workbook.tables.count);
});`);
  ver('tabla con fila nueva, orden y totales', nb(r.salida), ['Ventas true 4 Pan,Queso,Leche,Café', 'Hoja1!A1:D6 1']);
  ver('la tabla existe en la matriz con su fila de totales', await page.evaluate(() => { const d = rangosNombrados.VENTAS; return [d.esTabla, d.to, !!d.totales]; }), [true, 'D5', true]);

  // 4) Hojas, gráficos, nombres, paneles y colección de hojas
  r = await correr(`Excel.run(async (context) => {
  const libro = context.workbook;
  const resumen = libro.worksheets.add("Resumen");
  resumen.getRange("A1").values = [["Ventas totales"]];
  resumen.getRange("B1").formulas = [["=SUM(Hoja1!D2:D5)"]];
  resumen.tabColor = "#00B050";
  libro.names.add("TotalVentas", resumen.getRange("B1"));
  const hoja1 = libro.worksheets.getItem("Hoja1");
  const grafico = hoja1.charts.add(Excel.ChartType.pie, hoja1.getRange("A1:A5"), Excel.ChartSeriesBy.auto);
  grafico.title.text = "Productos";
  grafico.legend.position = "Right";
  grafico.setPosition("F2", "L15");
  hoja1.freezePanes.freezeRows(1);
  const hojas = libro.worksheets.load("items/name");
  await context.sync();
  const b1 = resumen.getRange("B1").load("values");
  await context.sync();
  console.log(hojas.items.map(h => h.name).join("|"), b1.values[0][0], hoja1.charts.count, grafico.chartType, resumen.tabColor);
  resumen.activate();
});`);
  ver('hojas, nombre, gráfico y paneles', nb(r.salida), ['Hoja1|Hoja2|Hoja3|Resumen 22300 1 Pie #00B050']);
  ver('el nombre definido y el gráfico quedaron', await page.evaluate(() => [rangosNombrados.TotalVentas && rangosNombrados.TotalVentas.hoja, (sheetGraficos.Hoja1 || []).filter(g => g.tipo && !g.kind).map(g => [g.tipo, g.titulo]), sheetFreeze.Hoja1.row, activeSheet]), ['Resumen', [['pie', 'Productos']], 1, 'Resumen']);

  // 5) Errores como en Excel: ItemNotFound, getItemOrNullObject, try/catch adentro
  r = await correr(`Excel.run(async (context) => {
  const h = context.workbook.worksheets.getItemOrNullObject("NoExiste");
  await context.sync();
  console.log(h.isNullObject);
  try { context.workbook.worksheets.getItem("NoExiste"); } catch (e) { console.log(e.code); }
});`);
  ver('getItemOrNullObject y ItemNotFound', r.salida, ['true', 'ItemNotFound']);
  r = await correr(`Excel.run(async (context) => { context.workbook.worksheets.getItem("Gastos").getRange("A1").values = [[1]]; await context.sync(); });`);
  ver('un error sin atrapar sale con su código', [r.error, r.codigo], ['"Gastos" no existe.', 'ItemNotFound']);
  r = await correr(`Excel.run(async (context) => { context.workbook.getActiveCell().conditionalFormats.add("CellValue"); });`);
  ver('lo que falta lo dice claro', r.error, 'range.conditionalFormats.add() todavía no está disponible en la matriz.');
  r = await correr(`Excel.run(async (context) => { const r = context.workbook.getActiveCell(); r.load("address"); await context.sync(); r.address = "B2"; });`);
  ver('propiedad de solo lectura', r.error, 'La propiedad "address" es de solo lectura.');

  // 6) Varias Excel.run, Office.onReady y la consola
  r = await correr(`Office.onReady(() => { document.getElementById("run").onclick = run; });
async function run() {
  await Excel.run(async (context) => { context.workbook.worksheets.getActiveWorksheet().getRange("C3").values = [[1]]; await context.sync(); });
  await Excel.run(async (context) => { const r = context.workbook.worksheets.getActiveWorksheet().getRange("C3"); r.load("values"); await context.sync(); console.log("C3 =", r.values[0][0]); });
}`);
  ver('Office.onReady con botón del panel: se omite y se corre run()', [r.error || null, r.salida[r.salida.length - 1], (r.salida[0] || '').indexOf('se omitió') !== -1], [null, 'C3 = 1', true]);

  // 7) Deshacer
  await page.evaluate(() => { activeSheet = 'Hoja2'; buildTable(); });
  await correr(`Excel.run(async (c) => { c.workbook.worksheets.getActiveWorksheet().getRange("E5:E6").values = [[7], [8]]; await c.sync(); });`);
  const antes = await celdas('Hoja2', ['E5', 'E6']);
  await page.evaluate(() => undo());
  ver('Deshacer borra lo que hizo el complemento', [antes, await celdas('Hoja2', ['E5', 'E6'])], [['7', '8'], ['', '']]);

  // 8) Script Lab: fragmento .yaml desde Abrir script de Excel, y correrlo desde el panel
  const yaml = `name: Poner encabezado
description: De Script Lab
host: EXCEL
api_set: {}
script:
  content: |
    $("#run").on("click", () => tryCatch(run));

    async function run() {
      await Excel.run(async (context) => {
        const sheet = context.workbook.worksheets.getActiveWorksheet();
        const range: Excel.Range = sheet.getRange("A1");
        range.values = [["Desde Script Lab"]];
        range.format.font.bold = true;
        await context.sync();
        console.log("listo");
      });
    }

    async function tryCatch(callback) {
      try { await callback(); } catch (error) { console.error(error); }
    }
  language: typescript
template:
  content: |
    <button id="run" class="ms-Button">Run</button>
  language: html
`;
  await page.evaluate(t => { abrirScripts(); agregarScriptDeArchivo(new File([t], 'encabezado.yaml')); }, yaml);
  await page.waitForFunction(() => scriptsLibro().some(s => /Script Lab/.test(s.descripcion || '') || s.nombre === 'encabezado'));
  const s = await page.evaluate(() => { const x = scriptsLibro().filter(s => s.nombre === 'encabezado')[0]; return [x.descripcion, /^\$\("#run"\)/.test(x.codigo), /template|language/.test(x.codigo), esCodigoOfficeJs(x.codigo)]; });
  ver('el .yaml de Script Lab trae solo el código', s, ['Poner encabezado', true, false, true]);
  await page.evaluate(() => { cerrarPanel(); activeSheet = 'Hoja3'; buildTable(); correrScript(scriptsLibro().findIndex(s => s.nombre === 'encabezado')); });
  await page.waitForFunction(() => document.querySelector('#mcrPanelBody .scSalida'), null, { timeout: 10000 });
  ver('corre desde el panel y muestra la salida', await page.evaluate(() => [document.querySelector('#mcrPanelBody .scSalida').textContent, sheetData.Hoja3.A1, !!(sheetFormats.Hoja3 && sheetFormats.Hoja3.A1 && sheetFormats.Hoja3.A1.bold)]), ['listo', 'Desde Script Lab', true]);
  // los scripts de Office del punto anterior siguen igual
  r = await correr(`function main(workbook: ExcelScript.Workbook) { console.log(workbook.getActiveWorksheet().getName()); }`);
  ver('los scripts de Office siguen yendo por su camino', r.salida, ['Hoja3']);

  ver('sin errores en la página', errores, []);
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  await b.close();
  process.exit(fallos ? 1 : 0);
})();

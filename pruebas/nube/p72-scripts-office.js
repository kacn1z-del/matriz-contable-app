// Scripts de Office (ExcelScript): el código de Excel → Automatizar (TypeScript) corre igual en la matriz:
// valores, fórmulas en inglés, formato, tablas, ordenar, gráficos, hojas, console.log, async, errores claros,
// Deshacer, el panel de scripts y los archivos .osts.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(real)).slice(0, 900) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 400) + ')'));
}
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 850 }, acceptDownloads: true });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept());
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));
  // corre un script y devuelve {salida, resultado} o {error}
  const correr = (codigo) => page.evaluate(c => ejecutarScriptOffice(c).then(r => ({ salida: r.salida, resultado: r.resultado === undefined ? null : r.resultado }), e => ({ error: xsMensajeError(e), salida: e.salida || [] })), codigo);
  const celdas = (hoja, ids) => page.evaluate(([h, l]) => l.map(id => (sheetData[h] || {})[id] === undefined ? '' : sheetData[h][id]), [hoja, ids]);
  const valores = (hoja, ids) => page.evaluate(([h, l]) => l.map(id => String(computeValueEnHoja(h, id)).replace(/[\u00a0\u202f]/g, ' ')), [hoja, ids]);

  // 1) Valores y fórmulas, con tipos de TypeScript
  let r = await correr(`function main(workbook: ExcelScript.Workbook) {
  let sheet: ExcelScript.Worksheet = workbook.getActiveWorksheet();
  const datos: (string | number)[][] = [["Producto", "Monto"], ["Café", 1500], ["Pan", 800], ["Leche", 1200]];
  sheet.getRange("A1:B4").setValues(datos);
  sheet.getRange("A5").setValue("TOTAL");
  sheet.getRange("B5").setFormula("=SUM(B2:B4)");
  const total = sheet.getRange("B5").getValue() as number;
  console.log("Total: " + total);
  return total;
}`);
  ver('el script con tipos corre y devuelve el total', r, { salida: ['Total: 3500'], resultado: 3500 });
  ver('los valores quedan en la hoja (números como números)', await celdas('Hoja1', ['A1', 'B2', 'A5']), ['Producto', '1500', 'TOTAL']);
  ver('la fórmula en inglés queda en español', await celdas('Hoja1', ['B5']), ['=SUMA(B2:B4)']);
  r = await correr(`function main(workbook: ExcelScript.Workbook) {
  const s = workbook.getActiveWorksheet();
  console.log(JSON.stringify(s.getRange("A1:B2").getValues()), s.getRange("B5").getFormula(), s.getRange("B5").getFormulaLocal());
  const u = s.getUsedRange();
  console.log(u.getAddress(), u.getRowCount(), u.getColumnCount(), u.getLastRow().getAddress(), u.getCell(1, 1).getOffsetRange(1, 0).getAddress());
  console.log(s.getRange("B2").getValueType(), s.getRange("A1").getValueType(), s.getRange("D9").getValueType());
}`);
  if (r.error) console.log("ERROR", r.error);
  ver("getValues, getFormula (en inglés) y getFormulaLocal", r.salida[0], '[["Producto","Monto"],["Café",1500]] =SUM(B2:B4) =SUMA(B2:B4)');
  ver('getUsedRange, tamaño y rangos relativos', r.salida[1], 'Hoja1!A1:B5 5 2 Hoja1!A5:B5 Hoja1!B3');
  ver('tipos de valor', r.salida[2], 'Double String Empty');

  // 2) Formato con enumerados de ExcelScript
  r = await correr(`function main(workbook: ExcelScript.Workbook) {
  const s = workbook.getActiveWorksheet();
  const enc = s.getRange("A1:B1");
  enc.getFormat().getFont().setBold(true);
  enc.getFormat().getFont().setColor("white");
  enc.getFormat().getFill().setColor("#2E7D32");
  enc.getFormat().setHorizontalAlignment(ExcelScript.HorizontalAlignment.center);
  s.getRange("B2:B5").setNumberFormat("#,##0.00");
  s.getRange("A5:B5").getFormat().getRangeBorder(ExcelScript.BorderIndex.edgeTop).setStyle(ExcelScript.BorderLineStyle.continuous);
  s.getRange("A:A").getFormat().setColumnWidth(120);
  console.log(enc.getFormat().getFont().getBold(), enc.getFormat().getFill().getColor(), enc.getFormat().getFont().getColor(), enc.getFormat().getHorizontalAlignment(), s.getRange("B2").getText());
}`);
  ver('el formato se lee de vuelta', r.salida.map(x => x.replace(/[\u00a0\u202f]/g, ' ')), ['true #2E7D32 #FFFFFF Center 1 500,00']);
  ver('el formato queda en la hoja', await page.evaluate(() => { const f = sheetFormats.Hoja1; return [!!f.A1.bold, f.B1.bgColor, f.A1.align, f.B2.numFormat && f.B2.numFormat.type, !!(f.A5.borders && f.A5.borders.top), colWidths.Hoja1[0]]; }), [true, '#2E7D32', 'center', 'number', true, 160]);

  // 3) Ordenar, tablas y filas nuevas
  r = await correr(`function main(workbook: ExcelScript.Workbook) {
  const s = workbook.getActiveWorksheet();
  s.getRange("A1:B4").getSort().apply([{ key: 1, ascending: false }], false, true);
  const t = s.addTable("A1:B4", true);
  t.setName("Ventas");
  t.addRow(-1, ["Queso", 2500]);
  const montos = t.getColumnByName("Monto").getRangeBetweenHeaderAndTotal().getValues().map(f => f[0]);
  console.log(t.getName(), t.getRowCount(), montos.join(","), workbook.getTable("ventas")!.getRange().getAddress());
}`);
  ver('ordenar con encabezados, tabla con nombre y una fila nueva', r.salida, ['Ventas 4 1500,1200,800,2500 Hoja1!A1:B5']);
  ver('la fila nueva corre el total hacia abajo (como en Excel, la suma no se agranda sola)', await valores('Hoja1', ['A2', 'A5', 'B5', 'A6', 'B6']), ['Café', 'Queso', '2500', 'TOTAL', '3 500']);
  ver('la tabla existe en la matriz', await page.evaluate(() => { const d = rangosNombrados.VENTAS; return d && [d.esTabla, d.from, d.to, d.nombreXl]; }), [true, 'A1', 'B5', 'Ventas']);

  // 4) Hojas, gráfico, inmovilizar, color de pestaña y "Sheet1"
  r = await correr(`function main(workbook: ExcelScript.Workbook) {
  const s = workbook.getWorksheet("Sheet1");
  const nueva = workbook.addWorksheet("Resumen");
  nueva.getRange("A1").setValue("Hecho por script");
  nueva.setTabColor("#FF0000");
  s.getFreezePanes().freezeRows(1);
  const g = s.addChart(ExcelScript.ChartType.columnClustered, s.getRange("A1:B5"));
  g.getTitle().setText("Ventas por producto");
  g.getLegend().setVisible(false);
  console.log(s.getName(), workbook.getWorksheets().map(h => h.getName()).join("|"), s.getCharts().length, nueva.getTabColor());
  nueva.activate();
}`);
  ver('hojas, gráfico, paneles y color de pestaña', r.salida, ['Hoja1 Hoja1|Hoja2|Hoja3|Resumen 1 #FF0000']);
  ver('el gráfico quedó con su tipo, título y datos', await page.evaluate(() => { const g = (sheetGraficos.Hoja1 || []).filter(x => x.tipo && !x.kind)[0]; return g && [g.tipo, g.titulo, !!g.fuente]; }), ['bar', 'Ventas por producto', true]);
  ver('fila 1 inmovilizada y la hoja nueva activa', await page.evaluate(() => [sheetFreeze.Hoja1.row, activeSheet, sheetData.Resumen.A1]), [1, 'Resumen', 'Hecho por script']);

  // 5) async/await, errores claros y algo que la matriz todavía no tiene
  r = await correr(`async function main(workbook: ExcelScript.Workbook) {
  await new Promise(ok => setTimeout(ok, 20));
  console.log("después de esperar");
}`);
  ver('main con async/await', r, { salida: ['después de esperar'], resultado: null });
  r = await correr(`function main(workbook: ExcelScript.Workbook) { workbook.getActiveWorksheet().getRange("A1").addConditionalFormat(ExcelScript.ConditionalFormatType.cellValue); }`);
  ver('método que falta: mensaje claro', r.error, 'Range.addConditionalFormat() todavía no está disponible en la matriz.');
  r = await correr(`function main(workbook: ExcelScript.Workbook) { workbook.getActiveWorksheet().getRange("A1:B2").setValues([[1, 2, 3]]); }`);
  ver('setValues con otro tamaño: dice cuánto mide cada uno', r.error, 'setValues: el rango Resumen!A1:B2 tiene 2 × 2 celdas y los datos 1 × 3.');
  r = await correr(`function main(workbook: ExcelScript.Workbook) { console.log("antes"); throw new Error("algo salió mal"); }`);
  ver('un error del script trae lo que escribió antes', r, { error: 'algo salió mal', salida: ['antes'] });
  r = await correr(`function principal() {}`);
  ver('sin main lo explica', r.error, 'El script necesita una función main(workbook), como en Excel.');

  // 6) Deshacer deja todo como antes del script
  await page.evaluate(() => { activeSheet = 'Hoja2'; buildTable(); });
  await correr(`function main(workbook: ExcelScript.Workbook) { workbook.getActiveWorksheet().getRange("C3").setValue(99); }`);
  const antesUndo = await celdas('Hoja2', ['C3']);
  await page.evaluate(() => undo());
  ver('Deshacer borra lo que hizo el script', [antesUndo, await celdas('Hoja2', ['C3'])], [['99'], ['']]);

  // 7) Panel de scripts: script de Office guardado, resultado en pantalla, .osts de ida y vuelta
  await page.evaluate(() => { activeSheet = 'Hoja1'; buildTable(); abrirScripts(); });
  ver('el panel ofrece script de Office y abrir .osts', await page.evaluate(() => [!!document.getElementById('scNuevoOffice'), !!document.getElementById('scAbrirOsts')]), [true, true]);
  const osts = JSON.stringify({ version: '0.3.0', body: 'function main(workbook: ExcelScript.Workbook) {\n  const r = workbook.getActiveWorksheet().getRange("D1");\n  r.setValue(42);\n  console.log("D1 = " + r.getValue());\n}', description: 'De Excel', noCodeMetadata: '', parameterInfo: '{}', apiInfo: '{}' });
  await page.evaluate(t => agregarScriptDeArchivo(new File([t], 'Poner 42.osts')), osts);
  await page.waitForFunction(() => scriptsLibro().some(s => s.nombre === 'Poner 42'));
  ver('el .osts se agregó con su código', await page.evaluate(() => { const s = scriptsLibro().filter(x => x.nombre === 'Poner 42')[0]; return [esScriptDeOffice(s.codigo), s.descripcion]; }), [true, 'De Excel']);
  ver('la lista muestra ⬇ para bajarlo como .osts', await page.evaluate(() => !!document.querySelector('#mcrPanelBody button[data-a="osts"]')), true);
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('#mcrPanelBody button[data-a="osts"]').click())]);
  const bajado = JSON.parse(fs.readFileSync(await descarga.path(), 'utf8'));
  ver('el .osts bajado trae el código en "body"', [descarga.suggestedFilename(), /setValue\(42\)/.test(bajado.body), bajado.version], ['Poner 42.osts', true, '0.3.0']);
  await page.evaluate(() => { const i = scriptsLibro().findIndex(x => x.nombre === 'Poner 42'); cerrarPanel(); correrScript(i); });
  await page.waitForFunction(() => document.querySelector('#mcrPanelBody .scSalida'), null, { timeout: 10000 });
  ver('al correrlo desde el menú sale lo que escribió', await page.evaluate(() => [document.getElementById('mcrPanelTitulo').textContent, document.querySelector('#mcrPanelBody .scSalida').textContent, sheetData.Hoja1.D1]), ['▶ Poner 42', 'D1 = 42', '42']);
  // El editor: Probar muestra la salida sin cerrar el editor
  await page.evaluate(() => { cerrarPanel(); editarScript(-1, { nombre: 'Prueba', codigo: SCRIPT_EJEMPLO_OFFICE }); });
  await page.evaluate(() => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => /Probar/.test(x.textContent)).click());
  await page.waitForFunction(() => /Listo|⚠/.test(document.getElementById('scSalida').textContent));
  ver('el ejemplo de Office corre desde el editor', await page.evaluate(() => [document.getElementById('scSalida').textContent, !!document.getElementById('scCod')]), ['✅ Listo\nFilas con datos: 5', true]);
  // Un script viejo (API de la matriz) sigue funcionando igual
  await page.evaluate(() => { cerrarPanel(); ejecutarScript({ codigo: 'hoja.activa().poner("E1", 7);' }); });
  ver('los scripts de antes siguen igual', await celdas('Hoja1', ['E1']), ['7']);

  ver('sin errores en la página', errores, []);
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  await b.close();
  process.exit(fallos ? 1 : 0);
})();

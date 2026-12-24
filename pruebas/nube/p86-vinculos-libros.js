// Fórmulas que leen otro libro de Excel: =[Ventas.xlsx]Hoja1!B2
// Se arma a mano un .xlsx con vínculos a dos libros (como los guarda Excel: [1]Hoja1!B2 y
// xl/externalLinks con los valores), se importa, se escriben fórmulas nuevas, se actualizan los
// valores eligiendo el archivo, se exporta y se vuelve a importar.
//   node p86-vinculos-libros.js        HTML=/ruta/app.html node p86-vinculos-libros.js
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const XLSX = require('xlsx-js-style');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → obtuve ' + JSON.stringify(obtenido).slice(0, 400) + ', esperaba ' + JSON.stringify(esperado).slice(0, 400)));
}
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const f = (ref, fx, v, t) => '<c r="' + ref + '"' + (t ? ' t="' + t + '"' : '') + '><f>' + fx.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') + '</f><v>' + v + '</v></c>';
const partes = {
  '[Content_Types].xml': X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/externalLinks/externalLink1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.externalLink+xml"/><Override PartName="/xl/externalLinks/externalLink2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.externalLink+xml"/></Types>',
  '_rels/.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml': X + '<workbook ' + NS + '><sheets><sheet name="Resumen" sheetId="1" r:id="rId1"/></sheets><externalReferences><externalReference r:id="rId2"/><externalReference r:id="rId3"/></externalReferences></workbook>',
  'xl/_rels/workbook.xml.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="' + R + '/externalLink" Target="externalLinks/externalLink1.xml"/><Relationship Id="rId3" Type="' + R + '/externalLink" Target="externalLinks/externalLink2.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml': X + '<worksheet ' + NS + '><sheetData>' +
    '<row r="1">' + f('A1', '[1]Hoja1!B2', 100) + '</row>' +
    '<row r="2">' + f('A2', 'SUM([1]Hoja1!B2:B4)', 600) + '</row>' +
    '<row r="3">' + f('A3', 'VLOOKUP("b",[1]Hoja1!$A$2:$B$4,2,FALSE)', 200) + '</row>' +
    '<row r="4">' + f('A4', "'[2]Mi Hoja'!A1", 'hola', 'str') + '</row>' +
    '<row r="5">' + f('A5', '[1]!Tasa*10', 1.3) + '</row>' +
    '<row r="6">' + f('A6', 'SUMPRODUCT([1]Hoja1!B2:B4,[1]Hoja1!B2:B4)', 140000) + '</row>' +
    '<row r="7">' + f('A7', 'SUMIFS([1]Hoja1!B2:B4,[1]Hoja1!A2:A4,"a")', 100) + '</row>' +
    '<row r="8">' + f('A8', '[1]Hoja1!Z99', 0) + '</row>' +
    '<row r="9">' + f('A9', 'IF([1]Hoja1!B2>50,"[1]Hoja1!B2 grande","chico")', 'x', 'str') + '</row>' +
    '<row r="10">' + f('A10', 'SUM([1]Hoja1!B:B)', 600) + '</row>' +
    '</sheetData></worksheet>',
  'xl/externalLinks/externalLink1.xml': X + '<externalLink ' + NS + '><externalBook r:id="rId1"><sheetNames><sheetName val="Hoja1"/></sheetNames>' +
    '<definedNames><definedName name="Tasa" refersTo="=Hoja1!$C$1"/></definedNames><sheetDataSet><sheetData sheetId="0">' +
    '<row r="1"><cell r="C1"><v>0.13</v></cell></row>' +
    '<row r="2"><cell r="A2" t="str"><v>a</v></cell><cell r="B2"><v>100</v></cell></row>' +
    '<row r="3"><cell r="A3" t="str"><v>b</v></cell><cell r="B3"><v>200</v></cell></row>' +
    '<row r="4"><cell r="A4" t="str"><v>c</v></cell><cell r="B4"><v>300</v></cell></row>' +
    '</sheetData></sheetDataSet></externalBook></externalLink>',
  'xl/externalLinks/_rels/externalLink1.xml.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/externalLinkPath" Target="file:///C:\\Docs\\Ventas.xlsx" TargetMode="External"/></Relationships>',
  'xl/externalLinks/externalLink2.xml': X + '<externalLink ' + NS + '><externalBook r:id="rId1"><sheetNames><sheetName val="Mi Hoja"/></sheetNames><sheetDataSet><sheetData sheetId="0"><row r="1"><cell r="A1" t="str"><v>hola</v></cell></row></sheetData></sheetDataSet></externalBook></externalLink>',
  'xl/externalLinks/_rels/externalLink2.xml.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/externalLinkPath" Target="Mi%20Libro.xlsx" TargetMode="External"/></Relationships>'
};
function armarZip(archivos) {
  const z = XLSX.CFB.utils.cfb_new();
  Object.keys(archivos).forEach(k => XLSX.CFB.utils.cfb_add(z, k, Buffer.from(archivos[k], 'utf8')));
  return Buffer.from(XLSX.CFB.write(z, { fileType: 'zip', type: 'buffer' }));
}
function leerZip(buf) {
  const z = XLSX.CFB.read(buf, { type: 'buffer' }), out = {};
  z.FullPaths.forEach((p, i) => { const e = z.FileIndex[i]; if (e.type === 2) out[p.replace(/^Root Entry\//, '').replace(/^\//, '')] = Buffer.from(e.content).toString('utf8'); });
  return out;
}
// El otro libro, con valores nuevos (para Actualizar valores y Cambiar origen)
function libroVentas(b2) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[null, null, 0.15], ['a', b2], ['b', 222], ['c', 333]]);
  XLSX.utils.book_append_sheet(wb, ws, 'Hoja1');
  wb.Workbook = { Names: [{ Name: 'Tasa', Ref: 'Hoja1!$C$1' }] };
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p86-'));
  const entrada = path.join(dir, 'resumen.xlsx'), ventas = path.join(dir, 'Ventas.xlsx'), ventas2 = path.join(dir, 'Ventas2.xlsx');
  fs.writeFileSync(entrada, armarZip(partes)); fs.writeFileSync(ventas, libroVentas(111)); fs.writeFileSync(ventas2, libroVentas(999));
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', entrada);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 60000 });
  await page.waitForTimeout(500);

  const vals = () => page.evaluate(() => { activeSheet = 'Resumen'; cacheCalculo = null; return ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10'].map(k => String(computeValue(k)).replace(/[\s\u00a0\u202f]/g, '')); });
  ver('fórmulas importadas: [1] pasa a ser el nombre del otro libro', await page.evaluate(() => ['A1', 'A3', 'A4', 'A5', 'A9'].map(k => sheetData.Resumen[k])),
    ["='[Ventas.xlsx]Hoja1'!B2", "=BUSCARV(\"b\",'[Ventas.xlsx]Hoja1'!$A$2:$B$4,2,FALSE)", "='[Mi Libro.xlsx]Mi Hoja'!A1", '=Ventas.xlsx!Tasa*10', "=SI('[Ventas.xlsx]Hoja1'!B2>50,\"[1]Hoja1!B2 grande\",\"chico\")"]);
  ver('valores calculados con lo que guardó Excel', await vals(), ['100', '600', '200', 'hola', '1,3', '140000', '100', '0', '[1]Hoja1!B2grande', '600']);
  ver('los libros quedan guardados con el libro (ruta incluida)', await page.evaluate(() => { const L = colWidths.__librosExt; return Object.keys(L).map(k => [L[k].n, L[k].ruta, Object.keys(L[k].hojas)]); }), [['Ventas.xlsx', 'C:\\Docs\\', ['Hoja1']], ['Mi Libro.xlsx', '', ['Mi Hoja']]]);
  ver('no aparecen como hojas ni en lo que se guarda de las celdas', await page.evaluate(() => [sheets.slice(), Object.keys(sheetData).some(k => k.charAt(0) === '[') || /"\[Ventas\.xlsx\]Hoja1":/.test(JSON.stringify(sheetData)), /Ventas\.xlsx/.test(estadoActualComoJSON())]), [['Resumen'], false, true]);

  ver('fórmulas escritas a mano (sin comillas, con ruta, nombre, mayúsculas, libro sin valores)', await page.evaluate(() => {
    const d = sheetData.Resumen;
    Object.assign(d, { C1: '=[Ventas.xlsx]Hoja1!B3', C2: "='C:\\Docs\\[Ventas.xlsx]Hoja1'!B4+1", C3: '=Ventas.xlsx!Tasa', C4: '=[ventas.xlsx]HOJA1!b2*2', C5: '=[Otro.xlsx]Hoja1!A1', C6: '=[Ventas.xlsx]NoHay!A1', C7: '=SI.ERROR([Otro.xlsx]Hoja1!A1;"sin")', C8: '=CONTAR.SI([Ventas.xlsx]Hoja1!A2:A4;"b")', C9: '=COINCIDIR("c";[Ventas.xlsx]Hoja1!A2:A4;0)', C10: '=INDICE([Ventas.xlsx]Hoja1!B2:B4;2)' });
    cacheCalculo = null; activeSheet = 'Resumen'; buildTable(); return ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10'].map(k => document.getElementById('cell_' + k).textContent);
  }), ['200', '301', '0,13', '200', '#REF!', '#REF!', 'sin', '1', '3', '200']);

  ver('Editar vínculos muestra los dos libros', await page.evaluate(() => x8BuscarVinculos().filter(v => v.tipo === 'libro').map(v => [v.origen, v.celdas.length, x8EstadoVinculo(v).c])),
    [['Ventas.xlsx', 17, 'verde'], ['Mi Libro.xlsx', 1, 'verde'], ['Otro.xlsx', 2, 'rojo']]);

  // ── Exportar ──
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => { iniciarCacheCalculo(); try { exportarExcelInterno(); } finally { terminarCacheCalculo(); } })]);
  const salida = path.join(dir, 'salida.xlsx'); await dl.saveAs(salida);
  const z = leerZip(fs.readFileSync(salida)), hoja = z['xl/worksheets/sheet1.xml'] || '';
  const fx = id => { const m = new RegExp('<c r="' + id + '"[^>]*>(?:(?!</c>).)*?<f>([^<]*)</f>').exec(hoja); return m ? m[1].replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'") : null; };
  ver('exportado: fórmulas con [n] como las guarda Excel', ['A1', 'A3', 'A4', 'A5', 'A9', 'C2', 'C5'].map(fx),
    ['[1]Hoja1!B2', 'VLOOKUP("b",[1]Hoja1!$A$2:$B$4,2,FALSE)', "'[2]Mi Hoja'!A1", '[1]!Tasa*10', 'IF([1]Hoja1!B2>50,"[1]Hoja1!B2 grande","chico")', '[1]Hoja1!B4+1', '#REF!']);
  const wbX = z['xl/workbook.xml'] || '', el1 = z['xl/externalLinks/externalLink1.xml'] || '';
  ver('exportado: workbook, relaciones, tipos y valores del otro libro', [
    /<\/sheets><externalReferences><externalReference r:id="rIdX60L1"\/><externalReference r:id="rIdX60L2"\/><\/externalReferences>/.test(wbX),
    /externalLinks\/externalLink2\.xml/.test(z['xl/_rels/workbook.xml.rels'] || ''),
    /\/xl\/externalLinks\/externalLink1\.xml/.test(z['[Content_Types].xml'] || ''),
    /<sheetName val="Hoja1"\/>/.test(el1) && /<definedName name="Tasa" refersTo="=Hoja1!\$C\$1"\/>/.test(el1) && /<cell r="B3"><v>200<\/v><\/cell>/.test(el1) && /<cell r="A2" t="str"><v>a<\/v><\/cell>/.test(el1),
    (z['xl/externalLinks/_rels/externalLink1.xml.rels'] || '').match(/Target="([^"]*)"/)[1],
    (z['xl/externalLinks/_rels/externalLink2.xml.rels'] || '').match(/Target="([^"]*)"/)[1]
  ], [true, true, true, true, 'file:///C:\\Docs\\Ventas.xlsx', 'Mi%20Libro.xlsx']);

  // ── Actualizar valores eligiendo el archivo ──
  async function elegir(boton, archivo) {
    await page.evaluate(() => { cerrarPanel && cerrarPanel(); abrirEditarVinculos(); document.querySelectorAll('.x8VincChk').forEach(c => { c.checked = /Ventas\.xlsx/.test(c.closest('.x8VincFila').textContent); }); });
    await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; });
    await page.click('.x8VincAcc button[data-a="' + boton + '"]');
    await page.waitForSelector('#x60Arch', { timeout: 10000 }); // elegir: un archivo o uno de mis libros de la app
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.click('#x60Arch')]);
    await fc.setFiles(archivo);
    await page.waitForFunction(() => /valor(es)? traído/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  }
  await elegir('act', ventas);
  ver('Actualizar valores lee el archivo elegido', await page.evaluate(() => { cacheCalculo = null; buildTable(); return ['A1', 'A2', 'A5', 'C1', 'C3'].map(k => document.getElementById('cell_' + k).textContent); }), ['111', '666', '1,5', '222', '0,15']);
  ver('se guardan solo las celdas que usan las fórmulas (y la del nombre), ruta se conserva', await page.evaluate(() => { const b = colWidths.__librosExt['ventas.xlsx']; return [Object.keys(b.hojas.Hoja1).sort(), b.ruta, b.origen]; }),
    [['A2', 'A3', 'A4', 'B2', 'B3', 'B4', 'C1'], 'C:\\Docs\\', 'archivo']);
  await elegir('cam', ventas2);
  ver('Cambiar origen: las fórmulas pasan a nombrar el archivo nuevo', await page.evaluate(() => { cacheCalculo = null; return [sheetData.Resumen.A1, sheetData.Resumen.C1, sheetData.Resumen.A5, computeValue('A1'), computeValue('C2'), Object.keys(colWidths.__librosExt)]; }),
    ['=[Ventas2.xlsx]Hoja1!B2', '=[Ventas2.xlsx]Hoja1!B3', '=Ventas2.xlsx!Tasa*10', '999', '334', ['mi libro.xlsx', 'ventas2.xlsx']]);

  // ── Volver a importar lo exportado ──
  await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', salida);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 60000 });
  await page.waitForTimeout(500);
  ver('ida y vuelta: lo exportado se vuelve a importar con sus vínculos', await page.evaluate(() => {
    const h = sheets.filter(x => x !== 'Resumen').pop() || 'Resumen'; activeSheet = h; cacheCalculo = null;
    return [h !== 'Resumen', sheetData[h].A1, computeValue('A1'), computeValue('A4'), computeValue('A5'), computeValue('C2')];
  }), [true, "='[Ventas.xlsx]Hoja1'!B2", '100', 'hola', '1,3', '301']);

  // ── Romper vínculo ──
  ver('Romper vínculo deja los valores', await page.evaluate(() => {
    const h = activeSheet, v = x8BuscarVinculos().filter(x => x.tipo === 'libro' && x.origen === 'Mi Libro.xlsx' && x.celdas.some(c => c.hoja === h));
    v.forEach(x => { x.celdas = x.celdas.filter(c => c.hoja === h); x8RomperVinculo(x); });
    return [sheetData[h].A4, sheetData[h].A1.charAt(0)];
  }), ['hola', '=']);

  ver('funciones de matrices con el otro libro (y hojas con espacio dentro de SUMA(SI(…)))', await page.evaluate(() => {
    colWidths.__librosExt['v.xlsx'] = { n: 'V.xlsx', hojas: { H: { A2: 'a', A3: 'b', A4: 'a', B2: '100', B3: '200', B4: '300' } }, nombres: {}, fecha: 1 }; x60Cambio();
    sheets.push('Mi Hoja'); sheetData['Mi Hoja'] = { A2: 'a', A3: 'b', A4: 'a', B2: '100', B3: '200', B4: '300' };
    const h = activeSheet, d = sheetData[h];
    Object.assign(d, { M1: '=FILTRAR([V.xlsx]H!B2:B4;[V.xlsx]H!B2:B4>150)', N1: '=ORDENAR([v.xlsx]h!B2:B4;1;-1)', O1: "=UNICOS('[V.xlsx]H'!A2:A4)",
      M5: '=SUMA(SI([V.xlsx]H!A2:A4="a";[V.xlsx]H!B2:B4))', M6: "=SUMA(SI('Mi Hoja'!A2:A4=\"a\";'Mi Hoja'!B2:B4))", M7: "=SUMA(('Mi Hoja'!A2:A4=\"a\")*'Mi Hoja'!B2:B4)", M8: '=BUSCARX("b";[V.xlsx]H!A2:A4;[V.xlsx]H!B2:B4)', M9: '=MAX([V.xlsx]H!B:B)' });
    cacheCalculo = null; buildTable(); const t = id => document.getElementById('cell_' + id).textContent;
    return ['M1', 'M2', 'N1', 'N2', 'N3', 'O1', 'O2', 'M5', 'M6', 'M7', 'M8', 'M9'].map(t);
  }), ['200', '300', '300', '200', '100', 'a', 'b', '400', '400', '400', '200', '300']);
  ver('insertar una fila no mueve las referencias al otro libro (tampoco el final del rango)', await page.evaluate(() => [
    ajustarFormulaPorInsercion("=SUMA('[Ventas.xlsx]Hoja1'!B2:B4)+A5", 'fila', 2), ajustarFormulaPorInsercion('=SUMA(Hoja2!B2:B4)+SUMA(B2:B4)', 'fila', 2), ajustarFormulaRelativa("='[Ventas.xlsx]Hoja1'!B2*2", 1, 0)]),
    ["=SUMA('[Ventas.xlsx]Hoja1'!B2:B4)+A6", '=SUMA(Hoja2!B2:B4)+SUMA(B2:B5)', "='[Ventas.xlsx]Hoja1'!B3*2"]);
  ver('sin errores en la página', errores, []);
  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

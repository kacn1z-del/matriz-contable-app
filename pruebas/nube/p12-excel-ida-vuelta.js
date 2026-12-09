// Ida y vuelta con Excel: se arma un .xlsx a mano con lo que antes se perdía, se importa,
// se vuelve a exportar y se revisa el archivo que sale.
//   node p12-excel-ida-vuelta.js        HTML=/ruta/app.html node p12-excel-ida-vuelta.js
// Cada caso salió de libros reales (los de prueba de Apache POI) que perdían algo al volver.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const XLSX = require('xlsx-js-style');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → obtuve ' + JSON.stringify(obtenido).slice(0, 300) + ', esperaba ' + JSON.stringify(esperado).slice(0, 300)));
}

// ── El libro de prueba ──
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const txt = (ref, t, s) => '<c r="' + ref + '" t="inlineStr"' + (s ? ' s="' + s + '"' : '') + '><is><t>' + t + '</t></is></c>';
const partes = {
  '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/Sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/tables/table1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/></Types>',
  '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook ' + NS + '><sheets><sheet name="Datos" sheetId="1" r:id="rId1"/><sheet name="Vacia" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="EnVacia">Vacia!$B$2</definedName><definedName name="Tasa">Datos!$L$3</definedName><definedName name="Tasa" localSheetId="0">Datos!$L$2</definedName><definedName name="Doble">Datos!$L$2*2</definedName><definedName name="Roto">#REF!</definedName></definedNames></workbook>',
  'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/Sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
  // Fuente base Tahoma 10 con alineación vertical centrada (como los libros en coreano o japonés);
  // negrita escrita <b></b> (no <b/>); fuente con nombre coreano; relleno blanco; bordes distintos por lado
  'xl/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0,&quot;k&quot;"/></numFmts>' +
    '<fonts count="3"><font><sz val="10"/><name val="Tahoma"/></font><font><b></b><sz val="10"/><name val="Tahoma"/></font><font><sz val="12"/><name val="돋움"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="hair"><color rgb="FF000000"/></left><right/><top style="medium"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FFFF0000"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"><alignment vertical="center"/></xf></cellStyleXfs>' +
    '<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0" applyFill="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>',
  // La hoja se llama Sheet1.xml (con mayúscula): los nombres de las partes no distinguen mayúsculas
  'xl/worksheets/Sheet1.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet ' + NS + '><dimension ref="A1:F3"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetData>' +
    '<row r="1">' + txt('A1', 'Título', 1) + txt('B1', 'Coreano', 2) + txt('C1', 'blanco', 3) + txt('K1', 'Prod') + txt('L1', 'Valor') + '</row>' +
    '<row r="2">' + txt('A2', 'borde', 4) + '<c r="B2" s="5"><v>1500</v></c>' + txt('C2', '00123') + txt('D2', 'abajo', 6) + txt('E2', 'sin estilo') + txt('F2', '=1+1') + txt('K2', 'x') + '<c r="L2"><v>4</v></c></row>' +
    '<row r="3" hidden="1"><c r="A3"><v>5</v></c>' + txt('K3', 'y') + '<c r="L3"><v>6</v></c></row>' +
    '<row r="5"><c r="K5"><f>SUM(Ventas_Xl[Valor])</f><v>10</v></c><c r="AX5"><f>Tasa*10</f><v>40</v></c><c r="AY5"><f>Doble+1</f><v>9</v></c><c r="AZ5" t="e"><f>Roto</f><v>#REF!</v></c></row>' +
    '<row r="10" ht="30" customHeight="1"/>' +
    '</sheetData><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>',
  // Tabla de Excel (Insertar → Tabla) con estilo
  'xl/worksheets/_rels/Sheet1.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table1.xml"/></Relationships>',
  'xl/tables/table1.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="1" name="Ventas_Xl" displayName="Ventas_Xl" ref="K1:L3" totalsRowShown="0"><autoFilter ref="K1:L3"/><tableColumns count="2"><tableColumn id="1" name="Prod"/><tableColumn id="2" name="Valor"/></tableColumns><tableStyleInfo name="TableStyleMedium9" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>',
  'xl/worksheets/sheet2.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet ' + NS + '><sheetData/></worksheet>'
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

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p12-'));
  const entrada = path.join(dir, 'prueba.xlsx');
  fs.writeFileSync(entrada, armarZip(partes));
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const errores = [], avisos = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => { avisos.push(d.message()); d.accept(); });
  // La librería de Excel sale de node_modules (sin depender de la red)
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', entrada);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 60000 });
  await page.waitForTimeout(500);

  // ── En la app ──
  const app = await page.evaluate(() => {
    const f = sheetFormats.Datos || {}, a2 = (f.A2 || {}).borders || {};
    const lado = l => { const L = x27LadoBorde(a2, l); return [L.w, L.c, L.e, L.x]; };
    return {
      hojas: sheets.slice(), nombre: rangosNombrados.ENVACIA && rangosNombrados.ENVACIA.hoja,
      negrita: !!(f.A1 || {}).bold, coreana: (f.B1 || {}).fontFamily, blanco: (f.C1 || {}).bgColor,
      bordes: [lado('top'), lado('bottom'), lado('left'), a2.right], formato: ((f.B2 || {}).numFormat || {}).codigo,
      abajo: (f.D2 || {}).valign, base: colWidths.Datos.fb, alto10: colWidths.Datos.r9, sinCuad: !!vistaDeHoja('Datos').sinCuadricula,
      oculta3: (sheetHiddenRows.Datos || []).indexOf(2) !== -1, texto: sheetData.Datos.C2
    };
  });
  ver('la hoja vacía también se importa', app.hojas, ['Datos', 'Vacia']);
  ver('el nombre que apunta a la hoja vacía se importa', app.nombre, 'Vacia');
  ver('negrita escrita <b></b>', app.negrita, true);
  ver('fuente con nombre coreano', app.coreana, '돋움');
  ver('relleno blanco se conserva', app.blanco, '#ffffff');
  ver('bordes por lado (arriba medio, abajo rojo fino, izquierda hair, derecha sin borde)', app.bordes, [[2, '#000000', '', ''], [1, '#ff0000', '', ''], [1, '#000000', 'dotted', 'hair'], false]);
  ver('formato propio 0.0,"k"', app.formato, '0.0,"k"');
  ver('estilo propio sin alineación: abajo (no hereda la del estilo base)', app.abajo, 'bottom');
  ver('fuente base y alineación de la hoja', app.base, { n: 'Tahoma', pt: 10, va: 'center' });
  ver('alto de la fila 10 (debajo de los datos)', app.alto10, 40);
  ver('sin líneas de cuadrícula', app.sinCuad, true);
  ver('fila 3 oculta', app.oculta3, true);
  ver('texto que parece número sigue como texto', app.texto, '00123');
  ver('texto de Excel que empieza con = sigue como texto', await page.evaluate(() => [sheetData.Datos.F2, computeValue('F2'), document.getElementById('cell_F2').textContent]), ["'=1+1", '=1+1', '=1+1']);
  ver('número escrito con apóstrofo: se ve sin él y no se suma', await page.evaluate(() => { sheetData.Datos.G5 = "'300"; sheetData.Datos.H5 = '=SUMA(G5)+1'; cacheCalculo = null; renderAllCells(); return [document.getElementById('cell_G5').textContent, String(computeValue('H5'))]; }), ['300', '1']);
  ver('libro de Excel: =celda vacía da 0 (y =nombre a celda vacía, y no si la celda tiene "")', await page.evaluate(() => { const d = sheetData.Datos; d.H6 = '=Z99'; d.H7 = '=EnVacia'; d.Z50 = '=""'; d.H8 = '=Z50'; d.H9 = '=Z99&""'; cacheCalculo = null; return [opcionesLibro.ceroVacias, computeValue('H6'), computeValue('H7'), computeValue('H8'), computeValue('H9')]; }), [true, '0', '0', '', '']);
  ver('sin la opción, =celda vacía queda en blanco', await page.evaluate(() => { delete opcionesLibro.ceroVacias; cacheCalculo = null; const r = computeValue('H6'); opcionesLibro.ceroVacias = true; cacheCalculo = null; return r; }), '');
  // Funciones que LibreOffice mostró distintas de Excel al recalcular los exportados
  ver('funciones de fecha, hora y matrices dan lo mismo que Excel', await page.evaluate(() => {
    const d = sheetData.Datos, F = {
      M1: '=DIA.LAB("29/02/2016";6;M20:M21)', M2: '=DIAS.LAB("01/03/2016";"10/03/2016";M20:M21)',
      M3: '=HORA(M22)', M4: '=MINUTO(M22)', M5: '=SEGUNDO(M22)', M6: '=FECHA.MES("31/01/2024";1)',
      M7: '=TEXTO(1,0032134017094;"yyyy-mm-dd hh:mm:ss.000")', M8: '=NO(SI(1>2;TRUE;FALSE))', M9: '=SUBTOTALES(9;M23;M24)',
      M10: '=SI(1>2;"x";)', M11: '=DIAS360("01/01/2024";"31/01/2024")', M12: '=ISO.NUM.DE.SEMANA("31/01/2024")',
      M13: '=MDETERM({1,2;3,4})', M14: '=SUMA(MMULT({1,2;3,4};{1;1}))', M15: '=FRAC.AÑO("01/01/2024";"31/01/2024")', M16: '=FILA()'
    };
    d.M20 = '08/03/2016'; d.M21 = '09/03/2016'; d.M22 = '14:35:20'; d.M23 = '1'; d.M24 = '2';
    Object.assign(d, F); cacheCalculo = null;
    return Object.keys(F).map(k => k + '=' + computeValue(k));
  }), ['M1=10/3/2016', 'M2=6', 'M3=14', 'M4=35', 'M5=20', 'M6=29/2/2024', 'M7=1900-01-01 00:04:37.638', 'M8=VERDADERO', 'M9=3', 'M10=0', 'M11=30', 'M12=5', 'M13=-2', 'M14=10', 'M15=0,0833333333', 'M16=16']);
  ver('TEXTO con tiempo transcurrido, condiciones y sección de texto', await page.evaluate(() => { const d = sheetData.Datos; d.P1 = '3,14159'; d.P6 = '[<10]0" poco";0" mucho"'; d.P7 = ';;;"<"@">"'; d.P2 = '=TEXTO(P1;"[h]:mm:ss.000")'; d.P3 = '=TEXTO(1;P6)'; d.P4 = '=TEXTO("hola";P7)'; d.P5 = '=TEXTO(-12,3;"$0,00")'; cacheCalculo = null; return ['P2', 'P3', 'P4', 'P5'].map(k => computeValue(k)); }), ['75:23:53.376', '1 poco', '<hola>', '-$12,30']);
  ver('TRANSPONER se derrama', await page.evaluate(() => { const d = sheetData.Datos; d.N30 = '1'; d.O30 = '2'; d.N31 = '3'; d.O31 = '4'; d.Q30 = '=TRANSPONER(N30:O31)'; cacheCalculo = null; renderAllCells(); return ['Q30', 'R30', 'Q31', 'R31'].map(k => computeValue(k)); }), ['1', '3', '2', '4']);
  ver('resultados con 3 decimales y fechas en criterios', await page.evaluate(() => { const d = sheetData.Datos; d.S30 = '=1,234'; d.S31 = '=S30*2'; d.S32 = '=SUMA(S30:S31)'; d.S33 = '=PROMEDIO(S30:S31)'; d.S34 = '=SUMAPRODUCTO(S30:S31;S30:S31)'; d.T30 = '=FECHA(2024;1;5)'; d.T31 = '=FECHA(2024;3;5)'; d.T32 = '=CONTAR.SI(T30:T31;">"&FECHA(2024;2;1))'; d.T33 = '=SUMAPRODUCTO((T30:T31>FECHA(2024;2;1))*S30:S31)'; d.T34 = '=SUMAR.SI(T30:T31;"<=1/2/2024";S30:S31)'; cacheCalculo = null; renderAllCells(); return ['S32', 'S33', 'S34', 'T32', 'T33', 'T34'].map(k => computeValue(k)); }), ['3,702', '1,851', '7,61378', '1', '2,468', '1,234']);
  ver('CONTAR.SI con comodines: "*" solo cuenta texto (ni vacías ni números), ~ escapa', await page.evaluate(() => { const d = sheetData.Datos; d.U30 = 'hola'; d.U31 = '12'; d.U32 = 'a*b'; d.U33 = '=1+1'; d.U34 = 'ax'; d.V30 = '=CONTAR.SI(U30:U35;"*")'; d.V31 = '=CONTAR.SI(U30:U35;"<>*")'; d.V32 = '=CONTAR.SI(U30:U35;"a~*b")'; d.V33 = '=CONTAR.SI(U30:U35;"??")'; cacheCalculo = null; renderAllCells(); return ['V30', 'V31', 'V32', 'V33'].map(k => computeValue(k)); }), ['3', '3', '1', '1']);
  ver('argumentos entre paréntesis y funciones con número en el nombre (ATAN2, LOG10) anidadas se calculan', await page.evaluate(() => { const d = sheetData.Datos; d.W30 = '63'; d.W31 = '71'; d.X30 = '=SI(1;(2+3))'; d.X31 = '=ABS(-(2-5))'; d.X32 = '=SI.ERROR(-(W30-W31);"")'; d.X33 = '=MAX(-(1-4);2)'; d.X34 = '=REDONDEAR(-(W30/W31);2)'; d.X35 = '=REDONDEAR(GRADOS(ATAN2(-57,83;-7,6))+360;4)'; d.X36 = '=ATAN2(1;1)*4'; cacheCalculo = null; renderAllCells(); return ['X30', 'X31', 'X32', 'X33', 'X34', 'X35', 'X36'].map(k => computeValue(k)); }), ['5', '3', '8', '3', '-0,89', '187,4869', '3,1415926536']);
  ver('la tabla de Excel se importa y Tabla[Columna] se calcula', await page.evaluate(() => { const t = rangosNombrados.VENTAS_XL || {}; cacheCalculo = null; return [t.esTabla, t.from, t.to, t.estiloXl, computeValue('K5')]; }), [true, 'K1', 'L3', 'TableStyleMedium9', '10']);
  ver('tablas de la app (nombre latino y cirílico) y SI con condición entre paréntesis o " "', await page.evaluate(() => {
    const d = sheetData.Datos; d.AA1 = 'Ítem'; d.AB1 = 'Monto'; d.AA2 = 'a'; d.AB2 = '5'; d.AA3 = 'b'; d.AB3 = '7'; d.AC1 = '=SUMA(Ventas[Monto])';
    d.AE1 = 'Сумма'; d.AE2 = '2'; d.AE3 = '3'; d.AF1 = '=SUMA(Таблица1[Сумма])';
    rangosNombrados.VENTAS = { hoja: 'Datos', from: 'AA1', to: 'AB3', esTabla: true, totales: false };
    rangosNombrados['ТАБЛИЦА1'] = { hoja: 'Datos', from: 'AE1', to: 'AE3', esTabla: true, totales: false, nombreXl: 'Таблица1' };
    d.AG1 = '=SI((AA2=AA3);1;0)'; d.AG2 = '=SI((AB2<AB3);1;0)'; d.AG3 = ' '; d.AG4 = '=SI(AG3=" ";"esp";"vacía")'; d.AG5 = '=ESBLANCO(AG3)';
    cacheCalculo = null; return ['AC1', 'AF1', 'AG1', 'AG2', 'AG4', 'AG5'].map(k => computeValue(k));
  }), ['12', '5', '0', '1', 'esp', 'FALSO']);
  ver('nombres de Excel: por hoja (gana el de la hoja), con fórmula, rotos y desconocidos', await page.evaluate(() => {
    const d = sheetData.Datos; d.AH5 = '=NoExiste+1'; sheetData.Vacia.A1 = '=Tasa'; cacheCalculo = null;
    return [computeValue('AX5'), computeValue('AY5'), computeValue('AZ5'), computeValue('AH5'), computeValueEnHoja('Vacia', 'A1')];
  }), ['40', '9', '#REF!', '#NOMBRE?', '6']);
  ver('errores como Excel: un error en el rango pasa a SUMA/PROMEDIO/MAX/SUBTOTALES; CONTAR, AGREGAR y SUMAR.SI lo saltan', await page.evaluate(() => {
    const d = sheetData.Datos; d.AI1 = '5'; d.AI2 = '=1/0';
    const f = { AJ1: '=SUMA(AI1:AI2)', AJ2: '=PROMEDIO(AI1:AI2)', AJ3: '=MAX(AI1:AI2)', AJ4: '=SUBTOTALES(9;AI1:AI2)', AJ5: '=CONTAR(AI1:AI2)', AJ6: '=AGREGAR(9;6;AI1:AI2)', AJ7: '=SUMAR.SI(AI1:AI2;">1")', AJ8: '=SI.ERROR(SUMA(AI1:AI2);-1)', AJ9: '=CONTAR(AI2)' };
    Object.assign(d, f); cacheCalculo = null; return Object.keys(f).map(k => computeValue(k));
  }), ['#DIV/0!', '#DIV/0!', '#DIV/0!', '#DIV/0!', '1', '5', '5', '-1', '0']);
  ver('texto como Excel: ""+1 da #VALOR!, ESBLANCO de una fórmula "" es FALSO y PROMEDIO no la cuenta', await page.evaluate(() => {
    const d = sheetData.Datos; d.AK1 = '=""'; d.AK2 = '=AK1+1'; d.AK3 = '=ESBLANCO(AK1)'; d.AK4 = '=PROMEDIO(AK1;AI1)'; cacheCalculo = null;
    return [opcionesLibro.textoComoExcel, computeValue('AK2'), computeValue('AK3'), computeValue('AK4')];
  }), [true, '#VALOR!', 'FALSO', '5']);
  ver('INDIRECTO, DESREF e INDICE como rango', await page.evaluate(() => {
    const d = sheetData.Datos; d.AL1 = '1'; d.AL2 = '2'; d.AL3 = '3'; d.AM1 = 'AL1'; d.AM2 = 'AL3';
    const f = { AN1: '=SUMA(INDIRECTO("AL1:AL3"))', AN2: '=SUMA(INDIRECTO(AM1):INDIRECTO(AM2))', AN3: '=SUMA(DESREF(AL1;1;0;2;1))', AN4: '=SUMA(AL1:INDICE(AL1:AL3;2))', AN5: '=INDIRECTO("zz")', AN6: '=SUMA(INDIRECTO("Datos!AL1"):INDIRECTO("Datos!AL2"))' };
    Object.assign(d, f); cacheCalculo = null; return Object.keys(f).map(k => computeValue(k));
  }), ['6', '6', '5', '3', '#REF!', '3']);
  await page.evaluate(() => { const d = sheetData.Datos; d.AO1 = '=SI(AL1>0;"100";"0")'; d.AO2 = '=AL1*100'; d.AO3 = '=AL1&AL2'; });
  ver('en pantalla el borde de arriba es medio y el de abajo rojo', await page.evaluate(() => { const el = document.getElementById('cell_A2'); return [el.style.borderTopWidth, el.style.borderBottomColor]; }), ['2px', 'rgb(255, 0, 0)']);

  // ── De vuelta a Excel ──
  await page.evaluate(() => { colWidths.Datos = colWidths.Datos || {}; colWidths.Datos.tabColor = '#c00000'; });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => { iniciarCacheCalculo(); try { exportarExcelInterno(); } finally { terminarCacheCalculo(); } })]);
  const salida = path.join(dir, 'salida.xlsx');
  await dl.saveAs(salida);
  const buf = fs.readFileSync(salida), x = leerZip(buf), wb = XLSX.read(buf, { type: 'buffer', cellStyles: true });
  const est = x['xl/styles.xml'] || '';
  const xfs = (est.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) || [])[1].match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g);
  const fuentes = (est.match(/<fonts[^>]*>([\s\S]*?)<\/fonts>/) || [])[1].match(/<font\b[^>]*?(?:\/>|>[\s\S]*?<\/font>)/g);
  const bordesX = (est.match(/<borders[^>]*>([\s\S]*?)<\/borders>/) || [])[1].match(/<border\b[^>]*?(?:\/>|>[\s\S]*?<\/border>)/g);
  const fills = (est.match(/<fills[^>]*>([\s\S]*?)<\/fills>/) || [])[1].match(/<fill\b[^>]*?(?:\/>|>[\s\S]*?<\/fill>)/g);
  const hoja1 = x['xl/worksheets/sheet1.xml'] || '';
  const xfDe = ref => { const m = hoja1.match(new RegExp('<c r="' + ref + '"[^>]*?\\ss="(\\d+)"')); return m ? xfs[+m[1]] : ''; };
  const at = (t, a) => (t.match(new RegExp('\\s' + a + '="([^"]*)"')) || [])[1];
  ver('al exportar, 3 decimales no se vuelven miles', ['S32', 'S33', 'T33'].map(k => wb.Sheets.Datos[k] && wb.Sheets.Datos[k].v), [3.702, 1.851, 2.468]);
  ver('el color de la pestaña vuelve', (hoja1.match(/<sheetPr\b[^>]*>\s*<tabColor rgb="([^"]+)"/) || [])[1], 'FFC00000');
  ver('la hoja vacía vuelve', wb.SheetNames, ['Datos', 'Vacia']);
  const tablasX = Object.keys(x).filter(k => /^xl\/tables\/table\d+\.xml$/.test(k)).map(k => { const t = x[k]; return [(t.match(/displayName="([^"]*)"/) || [])[1], (t.match(/ ref="([^"]*)"/) || [])[1], (t.match(/tableStyleInfo name="([^"]*)"/) || [])[1]]; }).sort();
  ver('las tablas salen como tablas de Excel (con su estilo)', tablasX, [['Ventas', 'AA1:AB3', 'TableStyleLight1'], ['Ventas_Xl', 'K1:L3', 'TableStyleMedium9'], ['Таблица1', 'AE1:AE3', 'TableStyleLight1']]);
  ver('las fórmulas siguen usando la tabla', ['K5', 'AC1', 'AF1'].map(k => wb.Sheets.Datos[k] && wb.Sheets.Datos[k].f), ['SUM(Ventas_Xl[Valor])', 'SUM(Ventas[Monto])', 'SUM(Таблица1[Сумма])']);
  ver('la hoja enlaza sus tablas', [(hoja1.match(/<tablePart\b/g) || []).length, /tables\/table\d\.xml/.test(x['xl/worksheets/_rels/sheet1.xml.rels'] || '')], [3, true]);
  ver('los nombres vuelven (el de la hoja con su hoja, el de fórmula y el roto)', ((wb.Workbook || {}).Names || []).filter(n => !/^_xlnm/.test(n.Name)).map(n => [n.Name.toUpperCase(), n.Ref.replace(/'/g, ''), n.Sheet === undefined ? null : n.Sheet]).sort(), [['DOBLE', 'Datos!$L$2*2', null], ['ENVACIA', 'Vacia!$B$2', null], ['ROTO', '#REF!', null], ['TASA', 'Datos!$L$2', 0], ['TASA', 'Datos!$L$3', null]]);
  ver('las fórmulas con nombres siguen usando el nombre', ['AX5', 'AY5'].map(k => wb.Sheets.Datos[k] && wb.Sheets.Datos[k].f), ['Tasa*10', 'Doble+1']);
  ver('un "100" escrito como texto en la fórmula vuelve como texto; una cuenta, como número', ['AO1', 'AO2', 'AO3'].map(k => wb.Sheets.Datos[k] && [wb.Sheets.Datos[k].t, wb.Sheets.Datos[k].v]), [['s', '100'], ['n', 100], ['s', '12']]);
  ver('la fuente del libro es Tahoma 10', [/name val="Tahoma"/.test(fuentes[0]), /sz val="10"/.test(fuentes[0])], [true, true]);
  ver('A1 en negrita', /<b\b/.test(fuentes[+at(xfDe('A1'), 'fontId')]), true);
  ver('B1 con la fuente coreana', /name val="돋움"/.test(fuentes[+at(xfDe('B1'), 'fontId')]), true);
  ver('C1 con relleno blanco', /FFFFFFFF/i.test(fills[+at(xfDe('C1'), 'fillId')]), true);
  const bA2 = bordesX[+at(xfDe('A2'), 'borderId')] || '';
  ver('A2 con un borde distinto por lado', [/<top style="medium"/.test(bA2), /<bottom style="thin"><color rgb="(FF)?FF0000"/.test(bA2), /<left style="hair"/.test(bA2), /<right style=/.test(bA2)], [true, true, true, false]);
  ver('B2 con el formato 0.0,"k"', (est.match(new RegExp('numFmtId="' + at(xfDe('B2'), 'numFmtId') + '" formatCode="([^"]*)"')) || [])[1], '0.0,&quot;k&quot;');
  ver('C2 vuelve como texto pero sin forzar @', [wb.Sheets.Datos.C2.t, wb.Sheets.Datos.C2.v, at(xfDe('C2'), 'numFmtId') === '49'], ['s', '00123', false]);
  ver('D2 alineado abajo y E2 centrado (el del estilo base)', [/vertical="bottom"/.test(xfDe('D2')), /vertical="center"/.test(xfDe('E2'))], [true, true]);
  ver('alto de la fila 10 (30 pt, como el original)', [/<row r="10"[^>]*ht="30"/.test(hoja1), /<row r="10"[^>]*customHeight="1"/.test(hoja1)], [true, true]);
  ver('fila 3 oculta', /<row r="3"[^>]*hidden="1"/.test(hoja1), true);
  ver('sin líneas de cuadrícula', /<sheetView[^>]*showGridLines="0"/.test(hoja1), true);
  ver('F2 y G5 vuelven como texto sin apóstrofo y con quotePrefix', [wb.Sheets.Datos.F2 && [wb.Sheets.Datos.F2.t, wb.Sheets.Datos.F2.v, !wb.Sheets.Datos.F2.f], wb.Sheets.Datos.G5 && [wb.Sheets.Datos.G5.t, wb.Sheets.Datos.G5.v], /quotePrefix="1"/.test(xfDe('F2')), /quotePrefix="1"/.test(xfDe('G5'))], [['s', '=1+1', true], ['s', '300'], true, true]);
  ver('no se escriben celdas vacías solo por la fuente base', /<c r="(I|J)\d+"/.test(hoja1), false);

  // ── Hojas importadas antes del arreglo de altos (quedaron en puntos) ──
  ver('una hoja recién importada no pregunta por los altos', await page.evaluate(() => [colWidths.Datos.altosPx, x27HuellaAltosViejos('Datos'), document.getElementById('mcrPanelOv').classList.contains('show')]), [1, 0, false]);
  await page.evaluate(() => { sheets.push('Vieja'); sheetData.Vieja = { A1: 'x' }; sheetFormats.Vieja = {}; sheetMerges.Vieja = []; colWidths.Vieja = { r0: 15, r1: 15, r2: 12.75, r3: 30, 0: 120 }; activeSheet = 'Vieja'; buildTable(); });
  await page.waitForTimeout(900);
  ver('una hoja con altos viejos pregunta', await page.evaluate(() => [document.getElementById('mcrPanelOv').classList.contains('show'), document.getElementById('mcrPanelTitulo').textContent]), [true, '↕ Altos de fila de Excel']);
  await page.click('#mcrPanelFoot button.ok');
  await page.waitForTimeout(300);
  ver('al corregir: 15 pt = alto normal, 12,75 pt = 17 px, 30 pt = 40 px; el ancho no se toca', await page.evaluate(() => { const c = colWidths.Vieja; return [c.r0, c.r1, c.r2, c.r3, c[0], c.altosPx]; }), [undefined, undefined, 17, 40, 120, 1]);
  ver('ya no vuelve a preguntar', await page.evaluate(() => { buildTable(); return x27HuellaAltosViejos('Vieja'); }), 0);
  ver('deshacer devuelve los altos de antes', await page.evaluate(() => { undo(); const c = colWidths.Vieja; return [c.r0, c.r2, c.r3]; }), [15, 12.75, 30]);
  await page.evaluate(() => { cerrarPanel(); colWidths.Vieja.altosRevisados = 1; });

  ver('sin errores en la página', errores, []);
  ver('sin avisos', avisos, []);
  await b.close();
  if (process.env.GUARDAR) console.log('archivos en ' + dir); else fs.rmSync(dir, { recursive: true, force: true });
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

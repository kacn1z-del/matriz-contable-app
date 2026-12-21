// Plantillas de Excel que pintan el fondo con el estilo de la columna (<col style>) y de la fila
// (<row s customFormat="1">): las celdas que no traen <c> propia tienen que salir con ese color,
// sin franjas blancas (filas separadoras, logo oscuro, columnas a la derecha).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
const XLSX = require('xlsx-js-style');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }

// ── El libro, escrito a mano (como lo guarda Excel) ──
const GRIS = 'F2F2F2', OSCURO = '262626';
const estilos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="20"/><name val="Calibri"/></font></fonts>' +
  '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF' + GRIS + '"/><bgColor indexed="64"/></patternFill></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF' + OSCURO + '"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0" applyFill="1"/>' +
  '<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
// Filas 1–12 con estilo de fila gris; la 7 es una separadora bajita sin celdas.
// El logo: B2:B6 oscuro, pero solo B2, B4 y B6 traen <c> (B3 y B5 dependen de la columna B, que es oscura).
// D9 trae s="0" a propósito: en Excel una celda propia sin estilo no toma el de la fila.
const filas = [];
for (let r = 1; r <= 12; r++) {
  let celdas = '';
  if (r === 2 || r === 4 || r === 6) celdas += '<c r="B' + r + '" s="2"/>';
  if (r === 3) celdas += '<c r="C3" s="3" t="inlineStr"><is><t>Happiest Valley Farms</t></is></c>';
  if (r === 9) celdas += '<c r="B9" s="3" t="inlineStr"><is><t>To:</t></is></c><c r="C9" s="1" t="inlineStr"><is><t>Maria Sullivan</t></is></c><c r="D9" s="0"/>';
  const rowS = (r >= 2 && r <= 6) ? '' : ' s="1" customFormat="1"';
  filas.push('<row r="' + r + '"' + rowS + (r === 7 ? ' ht="6" customHeight="1"' : '') + '>' + celdas + '</row>');
}
const hoja = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
  '<dimension ref="A1:E12"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>' +
  '<cols><col min="1" max="1" width="3" style="1" customWidth="1"/><col min="2" max="2" width="14" style="2" customWidth="1"/>' +
  '<col min="3" max="5" width="20" style="1" customWidth="1"/><col min="6" max="16384" width="9" style="1"/></cols>' +
  '<sheetData>' + filas.join('') + '</sheetData><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>';
const archivos = {
  '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
  '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Factura" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
  'xl/styles.xml': estilos,
  'xl/worksheets/sheet1.xml': hoja
};
const cfb = XLSX.CFB.utils.cfb_new();
Object.keys(archivos).forEach(k => XLSX.CFB.utils.cfb_add(cfb, k, Buffer.from(archivos[k], 'utf8')));
const ARCH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p57-')), 'Factura plantilla.xlsx');
fs.writeFileSync(ARCH, XLSX.CFB.write(cfb, { fileType: 'zip', type: 'buffer', compression: true }));

// ── Segundo libro: dos tablas de Excel, una con estilo propio del libro y otra con uno de fábrica ──
function libroTablas() {
  const est = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '<dxfs count="3"><dxf><font><b/><color rgb="FFFFFFFF"/></font><fill><patternFill patternType="solid"><bgColor rgb="FF7030A0"/></patternFill></fill></dxf>' +
    '<dxf><fill><patternFill patternType="solid"><bgColor rgb="FFE4DFEC"/></patternFill></fill></dxf>' +
    '<dxf><border><top style="thin"><color rgb="FF7030A0"/></top><bottom style="thin"><color rgb="FF7030A0"/></bottom></border></dxf></dxfs>' +
    '<tableStyles count="1"><tableStyle name="Mi Estilo" pivot="0" count="3"><tableStyleElement type="wholeTable" dxfId="2"/><tableStyleElement type="headerRow" dxfId="0"/><tableStyleElement type="firstRowStripe" dxfId="1"/></tableStyle></tableStyles></styleSheet>';
  const c = (r, txt) => '<c r="' + r + '" t="inlineStr"><is><t>' + txt + '</t></is></c>', n = (r, v) => '<c r="' + r + '"><v>' + v + '</v></c>';
  const filas = ['<row r="1">' + c('A1', 'Item') + c('B1', 'Monto') + c('D1', 'Mes') + c('E1', 'Total') + '</row>'];
  for (let i = 2; i <= 5; i++) filas.push('<row r="' + i + '">' + c('A' + i, 'Cosa ' + i) + n('B' + i, i * 10) + c('D' + i, 'M' + i) + n('E' + i, i) + '</row>');
  const hoja = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:E5"/><sheetData>' + filas.join('') + '</sheetData><tableParts count="2"><tablePart r:id="rId1"/><tablePart r:id="rId2"/></tableParts></worksheet>';
  const tabla = (id, nom, ref, c1, c2, estilo) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="' + id + '" name="' + nom + '" displayName="' + nom + '" ref="' + ref + '"><autoFilter ref="' + ref + '"/><tableColumns count="2"><tableColumn id="1" name="' + c1 + '"/><tableColumn id="2" name="' + c2 + '"/></tableColumns><tableStyleInfo name="' + estilo + '" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>';
  const ar = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/tables/table1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/><Override PartName="/xl/tables/table2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/></Types>',
    '_rels/.rels': archivos['_rels/.rels'],
    'xl/workbook.xml': archivos['xl/workbook.xml'].replace('Factura', 'Gastos'),
    'xl/_rels/workbook.xml.rels': archivos['xl/_rels/workbook.xml.rels'],
    'xl/styles.xml': est,
    'xl/worksheets/sheet1.xml': hoja,
    'xl/worksheets/_rels/sheet1.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table2.xml"/></Relationships>',
    'xl/tables/table1.xml': tabla(1, 'Propia', 'A1:B5', 'Item', 'Monto', 'Mi Estilo'),
    'xl/tables/table2.xml': tabla(2, 'Fabrica', 'D1:E5', 'Mes', 'Total', 'TableStyleMedium2')
  };
  const z = XLSX.CFB.utils.cfb_new();
  Object.keys(ar).forEach(k => XLSX.CFB.utils.cfb_add(z, k, Buffer.from(ar[k], 'utf8')));
  const f = path.join(path.dirname(ARCH), 'Gastos.xlsx');
  fs.writeFileSync(f, XLSX.CFB.write(z, { fileType: 'zip', type: 'buffer', compression: true }));
  return f;
}
const ARCH2 = libroTablas();

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));

  await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', ARCH);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1200);

  const r = await page.evaluate(() => {
    const fm = sheetFormats[activeSheet] || {}, o = { hoja: activeSheet };
    ['A1', 'A7', 'C7', 'E7', 'B3', 'B5', 'B2', 'B7', 'C3', 'C9', 'D9', 'E9', 'A15', 'E20', 'G1', 'H12', 'Z12', 'C33', 'AA1'].forEach(id => { o[id] = (fm[id] && fm[id].bgColor) || null; });
    o.textoC3 = sheetData[activeSheet].C3;
    o.negritaC3 = !!(fm.C3 && fm.C3.bold);
    // Lo que se ve: el fondo pintado de la celda
    const fondo = (id) => { const c = document.getElementById('cell_' + id), td = c && c.closest('td'); return td ? getComputedStyle(td).backgroundColor : null; };
    o.verA7 = fondo('A7'); o.verB5 = fondo('B5'); o.verE15 = fondo('E15');
    // Sin cuadrícula: el borde entre dos celdas pintadas toma el color del relleno (antes quedaba una línea blanca)
    const borde = (id) => { const td = document.getElementById('cell_' + id).closest('td'); return getComputedStyle(td).borderBottomColor; };
    o.bordeB3 = borde('B3'); o.bordeC8 = borde('C8'); o.bordeD9 = borde('D9');
    return o;
  });
  const g = '#' + GRIS.toLowerCase(), os_ = '#' + OSCURO.toLowerCase();
  ver('se importó la hoja (C3 = Happiest Valley Farms)', r.textoC3 === 'Happiest Valley Farms', r);
  ver('fila separadora sin celdas (A7, C7, E7) sale gris por el estilo de la fila', r.A7 === g && r.C7 === g && r.E7 === g, r);
  ver('B7 (fila con estilo propio) gana a la columna: gris', r.B7 === g, r);
  ver('logo: B3 y B5 (sin <c>) salen oscuros por la columna B', r.B3 === os_ && r.B5 === os_ && r.B2 === os_, r);
  ver('celdas con estilo propio quedan igual (C3 gris y en negrita)', r.C3 === g && r.negritaC3, r);
  ver('celda propia con s="0" (D9) no toma el gris de la fila, como en Excel', r.D9 === null, r);
  ver('E9 (sin <c>) toma el gris de la fila', r.E9 === g, r);
  ver('debajo de lo usado (A15, E20) sale gris por la columna', r.A15 === g && r.E20 === g, r);
  ver('columnas pintadas hasta el final (F:XFD) siguen grises un poco a la derecha (G1, H12)', r.G1 === g && r.H12 === g, r);
  ver('no se pinta de más (C33, Z12 y AA1 sin color)', r.C33 === null && r.Z12 === null && r.AA1 === null, r);
  ver('en pantalla: A7 y E15 grises, B5 oscuro', /242, 242, 242/.test(r.verA7) && /242, 242, 242/.test(r.verE15) && /38, 38, 38/.test(r.verB5), r);
  ver('sin líneas blancas entre celdas pintadas (borde de B3 oscuro, de C8 gris)', /38, 38, 38/.test(r.bordeB3) && /242, 242, 242/.test(r.bordeC8), r);
  ver('celda sin relleno (D9) sigue sin línea visible', /rgba\(0, 0, 0, 0\)/.test(r.bordeD9), r);
  // Con la cuadrícula prendida: como en Excel, no se dibuja sobre las celdas con relleno, y en las vacías vuelve la línea gris
  const conCuad = await page.evaluate(() => { document.getElementById('btnCuadricula').click(); const b = id => getComputedStyle(document.getElementById('cell_' + id).closest('td')).borderBottomColor; const r = { C8: b('C8'), D9: b('D9') }; document.getElementById('btnCuadricula').click(); return r; });
  ver('con cuadrícula, la celda pintada sigue sin línea y la vacía muestra la línea gris normal', /242, 242, 242/.test(conCuad.C8) && !/242, 242, 242/.test(conCuad.D9) && !/rgba\(0, 0, 0, 0\)/.test(conCuad.D9), conCuad);
  ver('sin errores de la página', errores.length === 0, errores);
  if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO });

  // ── Tablas de Excel: se pintan con su estilo (propio del libro o de fábrica) ──
  await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', ARCH2);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1000);
  const t = await page.evaluate(() => { const fm = sheetFormats[activeSheet] || {}, o = {}; ['A1', 'A2', 'A3', 'B4', 'D1', 'D2', 'D3'].forEach(id => { const f = fm[id] || {}; o[id] = { bg: f.bgColor || null, fc: f.fontColor || null, b: !!f.bold, bt: !!(f.borders && f.borders.top), bc: f.borders && f.borders.color }; }); o.hoja = activeSheet; return o; });
  ver('tabla con estilo propio: encabezado morado con letra blanca en negrita', t.A1.bg === '#7030a0' && t.A1.fc === '#ffffff' && t.A1.b, t);
  ver('tabla con estilo propio: bandas (fila 2 lila, fila 3 sin relleno)', t.A2.bg === '#e4dfec' && !t.A3.bg && t.B4.bg === '#e4dfec', t);
  ver('tabla con estilo propio: el borde de arriba del cuadro es morado', t.A1.bt && t.A1.bc === '#7030a0', t);
  ver('tabla de fábrica (TableStyleMedium2): encabezado del color del tema, letra blanca, bandas claras', !!t.D1.bg && t.D1.fc === '#ffffff' && t.D1.b && !!t.D2.bg && t.D2.bg !== t.D1.bg && !t.D3.bg, t);

  // ── Anchos de columna: solo reglas para las columnas que se dibujan ──
  const anchos = await page.evaluate(() => {
    const cw = colWidths[activeSheet] = colWidths[activeSheet] || {};
    for (let c = 0; c < 16384; c++) cw[c] = 60;
    const t0 = performance.now(); buildTable(); const ms = performance.now() - t0;
    const est = document.getElementById('anchosAngostosStyle');
    const reglas = est && est.sheet ? est.sheet.cssRules.length : -1;
    for (let c = 0; c < 16384; c++) delete cw[c];
    buildTable();
    return { reglas, ms: Math.round(ms), cols: COLS };
  });
  ver('16 384 columnas con ancho: solo se arman reglas para las que se dibujan (< 1500)', anchos.reglas > 0 && anchos.reglas < 1500, anchos);

  // ── Cadena de fórmulas que termina en error, en una hoja que no está abierta ──
  const cadena = await page.evaluate(() => {
    const otra = 'Cadena';
    if (sheets.indexOf(otra) === -1) { sheets.push(otra); sheetData[otra] = {}; }
    const d = sheetData[otra]; d.B1 = 3; d.I1 = 1;
    for (let r = 2; r <= 70; r++) { d['H' + r] = '=SI($I' + (r - 1) + '+1>MAX($B:$B);NOD();$I' + (r - 1) + '+1)'; d['I' + r] = '=$H' + r; }
    const h = activeSheet; sheetData[h].Z1 = '=SI.ERROR(Cadena!I70;"fin")';
    const t0 = performance.now(); const v = computeValue('Z1'); const ms = performance.now() - t0;
    delete sheetData[h].Z1;
    return { v: String(v), ms: Math.round(ms) };
  });
  ver('cadena de 70 filas que termina en NOD() en otra hoja se calcula al toque (< 2 s)', cadena.v === 'fin' && cadena.ms < 2000, cadena);

  // ── Formato condicional con fórmula sobre celdas que dependen de otras: cada celda se calcula una vez por pasada ──
  const reglas = await page.evaluate(() => {
    const h = 'Reglas', ant = activeSheet;
    if (sheets.indexOf(h) === -1) { sheets.push(h); sheetData[h] = {}; sheetFormats[h] = {}; }
    const d = sheetData[h];
    for (let r = 1; r <= 40; r++) { d['A' + r] = String(r); d['B' + r] = '=SUMAPRODUCTO(($A$1:$A$40<=A' + r + ')*1)'; d['C' + r] = '=B' + r + '*2'; }
    sheetCondFormats[h] = [{ range: 'C1:F40', type: 'formula', value: '=$C1>40', bgColor: '#ff0000', textColor: '#000000' }, { range: 'C1:F40', type: 'formula', value: '=$B1=3', bgColor: '#00ff00', textColor: '#000000' }];
    activeSheet = h; buildTable();
    const orig = window.computeValueSinCache; let n = 0;
    window.computeValueSinCache = function () { n++; return orig.apply(this, arguments); };
    const t0 = performance.now();
    try { renderAllCells(); } finally { window.computeValueSinCache = orig; }
    const ms = performance.now() - t0;
    const fondo = id => getComputedStyle(document.getElementById('cell_' + id)).backgroundColor;
    const r = { n, ms: Math.round(ms), c25: fondo('C25'), d25: fondo('D25'), c3: fondo('C3'), c10: fondo('C10') };
    activeSheet = ant; buildTable(); renderAllCells();
    return r;
  });
  ver('formato condicional con fórmula: cada celda se calcula una sola vez en la pasada (< 600 cálculos)', reglas.n < 600, reglas);
  // ── Combinada de varias filas con letra grande, cuadrícula visible sobre relleno, imágenes si el lienzo falla (iPhone) ──
  const varios = await page.evaluate(async () => {
    const h = 'Titulo', ant = activeSheet;
    if (sheets.indexOf(h) === -1) { sheets.push(h); sheetData[h] = {}; sheetFormats[h] = {}; }
    activeSheet = h; sheetMerges[h] = [{ r1: 2, c1: 2, r2: 4, c2: 6 }];
    sheetData[h].C3 = 'FAMILY TREE'; sheetFormats[h].C3 = { fontSize: 60, bgColor: '#fdf5e7' };
    sheetFormats[h].A1 = { bgColor: '#fdf5e7' };
    const sinCuad = document.getElementById('sheetTable').classList.contains('sinCuadricula');
    buildTable(); renderAllCells();
    const c = document.getElementById('cell_C3'), td = c.parentElement, tdA1 = document.getElementById('cell_A1').parentElement, tdB1 = document.getElementById('cell_B1').parentElement;
    const r = { altoCelda: c.getBoundingClientRect().height, altoTd: td.getBoundingClientRect().height, bordeA1: getComputedStyle(tdA1).borderRightColor, bordeB1: getComputedStyle(tdB1).borderRightColor, sinCuad };
    // Lienzo que falla como en Safari cuando se pasa del tope de memoria
    const orig = HTMLCanvasElement.prototype.toDataURL;
    const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200; const cx = cv.getContext('2d'); for (let i = 0; i < 3000; i++) { cx.fillStyle = 'rgb(' + (i * 7 % 255) + ',' + (i * 13 % 255) + ',' + (i % 255) + ')'; cx.fillRect(i % 300, (i * 3) % 200, 3, 3); }
    const src = orig.call(cv, 'image/png');
    HTMLCanvasElement.prototype.toDataURL = function () { return 'data:,'; };
    const g1 = { id: 'pruebaEf', src }, g2 = { id: 'pruebaAch', src: src + 'A'.repeat(310000 - src.length) };
    try {
      xlAplicarEfectosImagen(g1, { flipH: true });
      xlAchicarImagen(g2);
      await new Promise(res => setTimeout(res, 800));
    } finally { HTMLCanvasElement.prototype.toDataURL = orig; }
    r.efectoQueda = g1.src === src; r.achicarQueda = g2.src.length >= 310000;
    activeSheet = ant; buildTable(); renderAllCells();
    return r;
  });
  ver('combinada de 3 filas: la celda usa el alto de las 3 (el título grande no se corta)', Math.abs(varios.altoCelda - varios.altoTd) <= 3, varios);
  ver('con cuadrícula visible, la celda con relleno no muestra la cuadrícula (como Excel); la vacía sí', !varios.sinCuad && varios.bordeA1 === 'rgb(253, 245, 231)' && varios.bordeB1 !== 'rgb(253, 245, 231)', varios);
  ver('si el lienzo falla (iPhone), la imagen volteada o achicada queda como venía y no en blanco', varios.efectoQueda && varios.achicarQueda, varios);
  ver('formato condicional con fórmula: colores correctos', reglas.c25 === 'rgb(255, 0, 0)' && reglas.d25 === 'rgb(255, 0, 0)' && reglas.c3 === 'rgb(0, 255, 0)' && reglas.c10 !== 'rgb(255, 0, 0)' && reglas.c10 !== 'rgb(0, 255, 0)', reglas);
  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

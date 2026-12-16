// Lo bueno de Google Sheets, sexta tanda:
//  1) Colores alternos (encabezado, dos colores que se alternan y pie), que se mueven al insertar filas,
//     viajan a Excel como reglas condicionales y vuelven al abrir el archivo.
//  2) Relleno inteligente: con dos ejemplos escritos a mano ofrece completar la columna (Aceptar o Ctrl+Enter).
//  3) Al seleccionar datos con títulos que no son tabla, ofrece "Convertir en tabla".
//  4) Al pegar texto separado por comas o punto y coma en una columna, ofrece dividirlo en columnas.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const XLSX = require('xlsx-js-style');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(info)).slice(0, 600))); }
function leerZip(buf) {
  const z = XLSX.CFB.read(buf, { type: 'buffer' }), out = {};
  z.FullPaths.forEach((p, i) => { const e = z.FileIndex[i]; if (e.type === 2) out[p.replace(/^Root Entry\//, '').replace(/^\//, '')] = Buffer.from(e.content).toString('utf8'); });
  return out;
}
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return 'rgb(' + (n >> 16) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ')'; };

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p55-'));
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 900 }, acceptDownloads: true });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });
  const fondo = (ids) => page.evaluate((ids) => ids.map(id => { const e = document.getElementById('cell_' + id); return e ? getComputedStyle(e).backgroundColor : '(no)'; }), ids);

  // ════════ 1) Colores alternos ════════
  await page.evaluate(() => {
    const d = sheetData[activeSheet]; d.A1 = 'Cliente'; d.B1 = 'Monto'; d.C1 = 'IVA'; d.D1 = 'Total';
    for (let r = 2; r <= 11; r++) { d['A' + r] = 'Cliente ' + r; d['B' + r] = String(r * 100); d['C' + r] = '=B' + r + '*0,13'; d['D' + r] = '=B' + r + '+C' + r; }
    buildTable();
  });
  await page.click('#cell_B4');
  await page.evaluate(() => document.getElementById('btnColoresAlternos').click());
  await page.waitForSelector('#x34Rango');
  const rango0 = await page.inputValue('#x34Rango');
  ver('toma solo la tabla de la celda actual (A1:D11)', rango0 === 'A1:D11', rango0);
  await page.click('.x34Estilo[data-i="2"]'); // Azul
  await page.evaluate(() => { [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === 'Listo').click(); });
  await page.waitForTimeout(300);
  const AZ = { enc: '#4285f4', a: '#ffffff', b: '#e8f0fe' };
  let f = await fondo(['A1', 'D1', 'A2', 'B3', 'C4', 'D11', 'A12']);
  ver('encabezado azul, filas blanco y celeste alternadas', JSON.stringify(f) === JSON.stringify([rgb(AZ.enc), rgb(AZ.enc), rgb(AZ.a), rgb(AZ.b), rgb(AZ.a), rgb(AZ.b), 'rgb(255, 255, 255)']), f);
  const neg = await page.evaluate(() => [getComputedStyle(document.getElementById('cell_A1')).fontWeight, getComputedStyle(document.getElementById('cell_A1')).color]);
  ver('el encabezado va en negrita y letra blanca', +neg[0] >= 700 && neg[1] === 'rgb(255, 255, 255)', neg);
  const reglas = await page.evaluate(() => (sheetCondFormats[activeSheet] || []).filter(r => r.type === 'alterno').map(r => r.parte + '@' + r.range).sort());
  ver('se guardó como 3 reglas (encabezado y dos colores)', JSON.stringify(reglas) === JSON.stringify(['a@A1:D11', 'b@A1:D11', 'enc@A1:D11']), reglas);

  // Insertar una fila en medio: el rango crece y los colores siguen alternando
  await page.evaluate(() => { activeSheet = activeSheet; insertarFilaEn(4); });
  await page.waitForTimeout(300);
  const r2 = await page.evaluate(() => (sheetCondFormats[activeSheet] || []).filter(r => r.type === 'alterno').map(r => r.range));
  ver('al insertar una fila el rango pasa a A1:D12', r2.length === 3 && r2.every(x => x === 'A1:D12'), r2);
  f = await fondo(['A4', 'A5', 'A6', 'A12']);
  ver('y siguen alternando (la fila nueva toma su color)', JSON.stringify(f) === JSON.stringify([rgb(AZ.a), rgb(AZ.b), rgb(AZ.a), rgb(AZ.a)]), f);

  // Con pie y colores propios
  await page.click('#cell_B6');
  await page.evaluate(() => document.getElementById('btnColoresAlternos').click());
  await page.waitForSelector('#x34Rango');
  const ya = await page.evaluate(() => [document.getElementById('x34Rango').value, document.getElementById('x34Enc').checked, document.getElementById('x34CB').value]);
  ver('al volver a abrir muestra lo que ya tenía', ya[0] === 'A1:D12' && ya[1] === true && ya[2] === AZ.b, ya);
  await page.evaluate(() => {
    document.getElementById('x34Pie').checked = true;
    const s = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input')); };
    s('x34CA', '#fff2cc'); s('x34CB', '#ffe599'); s('x34CPie', '#ffd966');
    [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === 'Listo').click();
  });
  await page.waitForTimeout(300);
  f = await fondo(['A1', 'A2', 'A3', 'A11', 'A12']);
  ver('con pie: la última fila toma el color del pie', JSON.stringify(f) === JSON.stringify([rgb(AZ.enc), rgb('#fff2cc'), rgb('#ffe599'), rgb('#ffe599'), rgb('#ffd966')]), f);
  const nReglas = await page.evaluate(() => (sheetCondFormats[activeSheet] || []).filter(r => r.type === 'alterno').length);
  ver('cambiar los colores reemplaza las reglas (no se acumulan)', nReglas === 4, nReglas);

  // Deshacer vuelve a los colores de antes
  await page.evaluate(() => undo());
  await page.waitForTimeout(300);
  f = await fondo(['A2', 'A12']);
  ver('deshacer vuelve a los colores de antes', JSON.stringify(f) === JSON.stringify([rgb(AZ.a), rgb(AZ.a)]), f);
  await page.evaluate(() => redo());
  await page.waitForTimeout(300);

  // A Excel y de vuelta
  const hoja = await page.evaluate(() => activeSheet);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => { iniciarCacheCalculo(); try { exportarExcelInterno(); } finally { terminarCacheCalculo(); } })]);
  const salida = path.join(dir, 'alternos.xlsx'); await dl.saveAs(salida);
  const x = leerZip(fs.readFileSync(salida)), xmlHoja = x['xl/worksheets/sheet1.xml'] || '';
  const forms = (xmlHoja.match(/<formula>[^<]*ROW\(\)[^<]*<\/formula>/g) || []).map(s => s.replace(/<\/?formula>/g, '').replace(/&gt;/g, '>').replace(/&lt;/g, '<'));
  ver('en Excel quedan 4 reglas con FILA()', forms.length === 4 && forms.includes('ROW()=ROW($A$1)') && forms.includes('ROW()=ROW($A$12)') && forms.includes('AND(ROW()>=ROW($A$2),ROW()<=ROW($A$11),MOD(ROW()-ROW($A$2),2)=0)'), forms);
  await page.evaluate(() => { document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', salida);
  await page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(800);
  const vuelta = await page.evaluate((h) => { const L = sheetCondFormats[h] || sheetCondFormats[activeSheet] || []; return L.map(r => r.type + ':' + (r.parte || '') + ':' + r.range + ':' + r.bgColor).sort(); }, hoja);
  ver('al abrir el Excel vuelven a ser colores alternos', JSON.stringify(vuelta) === JSON.stringify(['alterno:a:A1:D12:#fff2cc', 'alterno:b:A1:D12:#ffe599', 'alterno:enc:A1:D12:#4285f4', 'alterno:pie:A1:D12:#ffd966']), vuelta);
  f = await fondo(['A1', 'A2', 'A3', 'A12']);
  ver('y se ven igual', JSON.stringify(f) === JSON.stringify([rgb(AZ.enc), rgb('#fff2cc'), rgb('#ffe599'), rgb('#ffd966')]), f);

  // Quitar
  await page.click('#cell_B6');
  await page.evaluate(() => document.getElementById('btnColoresAlternos').click());
  await page.waitForSelector('#x34Rango');
  await page.evaluate(() => { [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === 'Quitar colores alternos').click(); });
  await page.waitForTimeout(300);
  const quedan = await page.evaluate(() => (sheetCondFormats[activeSheet] || []).filter(r => r.type === 'alterno').length);
  f = await fondo(['A1', 'A3']);
  ver('quitar los borra y la hoja queda sin color', quedan === 0 && f.every(c => c === 'rgba(0, 0, 0, 0)' || c === 'rgb(255, 255, 255)'), { quedan, f });

  // ════════ 2) Relleno inteligente ════════
  const NOMBRES = ['Juan Pérez', 'María Rodríguez', 'Pedro Mora', 'Ana Solís', 'Luis Vargas', 'Sofía Jiménez', 'Carlos Rojas', 'Elena Castro'];
  await page.evaluate((N) => {
    const d = sheetData[activeSheet]; d.H20 = 'Nombre completo'; d.I20 = 'Nombre'; d.J20 = 'Apellido';
    N.forEach((n, i) => { d['H' + (21 + i)] = n; });
    buildTable();
  }, NOMBRES);
  const escribir = async (celda, texto) => { await page.click('#cell_' + celda); await page.keyboard.type(texto); await page.keyboard.press('Enter'); await page.waitForTimeout(150); };
  const tarjeta = () => page.evaluate(() => { const t = document.getElementById('x35Tarjeta'); return t && t.classList.contains('show') ? t.textContent : ''; });
  await escribir('I21', 'Juan');
  ver('con un solo ejemplo no sugiere nada', (await tarjeta()) === '', await tarjeta());
  await escribir('I22', 'María');
  await page.waitForSelector('#x35Tarjeta.show', { timeout: 3000 }).catch(() => {});
  const t2 = await tarjeta();
  ver('con dos ejemplos ofrece completar las 6 filas de abajo', /Completar 6 filas de la columna I/.test(t2) && /Pedro/.test(t2), t2);
  await page.click('#x35Tarjeta button[data-a="si"]');
  await page.waitForTimeout(300);
  const colI = await page.evaluate(() => [23, 24, 25, 26, 27, 28, 29].map(r => sheetData[activeSheet]['I' + r] || ''));
  ver('Aceptar llena los nombres', JSON.stringify(colI) === JSON.stringify(['Pedro', 'Ana', 'Luis', 'Sofía', 'Carlos', 'Elena', '']), colI);
  ver('y la tarjeta se cierra', (await tarjeta()) === '');
  await page.evaluate(() => undo()); await page.waitForTimeout(300);
  const trasDeshacer = await page.evaluate(() => [sheetData[activeSheet].I22, sheetData[activeSheet].I23 || '']);
  ver('deshacer quita lo completado y deja los ejemplos', trasDeshacer[0] === 'María' && trasDeshacer[1] === '', trasDeshacer);
  await escribir('J21', 'Pérez');
  await escribir('J22', 'Rodríguez');
  await page.waitForSelector('#x35Tarjeta.show', { timeout: 3000 }).catch(() => {});
  await page.keyboard.press('Control+Enter');
  await page.waitForTimeout(300);
  const colJ = await page.evaluate(() => [23, 28].map(r => sheetData[activeSheet]['J' + r] || ''));
  ver('Ctrl+Enter también acepta (apellidos)', JSON.stringify(colJ) === JSON.stringify(['Mora', 'Castro']), colJ);
  await escribir('K21', 'xx');
  await escribir('K22', 'yy');
  ver('si no hay patrón no aparece nada', (await tarjeta()) === '', await tarjeta());
  await escribir('L21', 'JUAN PÉREZ');
  await escribir('L22', 'MARÍA RODRÍGUEZ');
  await page.waitForSelector('#x35Tarjeta.show', { timeout: 3000 }).catch(() => {});
  await page.keyboard.press('Escape');
  ver('Esc cierra la tarjeta sin llenar', (await tarjeta()) === '' && !(await page.evaluate(() => sheetData[activeSheet].L23)), await tarjeta());

  // ════════ 3) Sugerencia "Convertir en tabla" ════════
  await page.evaluate(() => {
    const d = sheetData[activeSheet]; d.N20 = 'Fecha'; d.O20 = 'Cliente'; d.P20 = 'Monto';
    for (let r = 21; r <= 24; r++) { d['N' + r] = '0' + (r - 20) + '/12/2026'; d['O' + r] = 'Cliente ' + r; d['P' + r] = String(r * 10); }
    d.R20 = '1'; d.S20 = '2'; d.R21 = '3'; d.S21 = '4'; d.R22 = '5'; d.S22 = '6';
    buildTable();
  });
  const sugTabla = () => page.evaluate(() => { const t = document.getElementById('x36Tarjeta'); return t && t.classList.contains('show') ? t.textContent : ''; });
  const seleccionar = async (a, z) => { await page.click('#cell_' + a); await page.click('#cell_' + z, { modifiers: ['Shift'] }); await page.waitForTimeout(800); };
  await page.click('#cell_O22'); await page.waitForTimeout(800);
  ver('con una sola celda no sugiere nada', (await sugTabla()) === '');
  await seleccionar('N20', 'P24');
  const s3 = await sugTabla();
  ver('al seleccionar N20:P24 ofrece convertir en tabla', /Convertir en tabla/.test(s3) && /N20:P24/.test(s3), s3);
  await page.click('#x36Tarjeta button[data-a="si"]');
  await page.waitForTimeout(300);
  const panel = await page.evaluate(() => [document.getElementById('mcrPanelTitulo').textContent, document.getElementById('mcrPanelBody').textContent]);
  ver('abre "Dar formato como tabla" con ese rango', /Dar formato como tabla/.test(panel[0]) && /N20:P24/.test(panel[1]), panel);
  await page.evaluate(() => { [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === 'Crear tabla').click(); });
  await page.waitForTimeout(300);
  const tabla = await page.evaluate(() => { const k = Object.keys(rangosNombrados).find(k => rangosNombrados[k].esTabla && rangosNombrados[k].from === 'N20'); return k ? rangosNombrados[k].from + ':' + rangosNombrados[k].to : ''; });
  ver('se creó la tabla N20:P24', tabla === 'N20:P24', tabla);
  await seleccionar('N20', 'P24');
  ver('si ya es tabla no lo vuelve a ofrecer', (await sugTabla()) === '', await sugTabla());
  await seleccionar('R20', 'S22');
  ver('con números en vez de títulos no lo ofrece', (await sugTabla()) === '', await sugTabla());
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); const d = sheetData[activeSheet]; d.R20 = 'Debe'; d.S20 = 'Haber'; buildTable(); });
  await seleccionar('R20', 'S22');
  ver('con títulos sí', /Convertir en tabla/.test(await sugTabla()));
  await page.click('#x36Tarjeta button[data-a="no"]');
  await seleccionar('R20', 'S22');
  ver('después de ✕ no insiste con ese rango', (await sugTabla()) === '', await sugTabla());

  // ════════ 4) Dividir en columnas al pegar ════════
  const pegar = (id, texto) => page.evaluate(([id, texto]) => {
    if (document.activeElement) document.activeElement.blur();
    const el = document.getElementById('cell_' + id); el.focus();
    const dt = new DataTransfer(); dt.setData('text/plain', texto);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, [id, texto]);
  const sugDiv = () => page.evaluate(() => { const t = document.getElementById('x37Tarjeta'); return t && t.classList.contains('show') ? t.textContent + ' sep=' + document.getElementById('x37Sep').value : ''; });
  const val = (ids) => page.evaluate((ids) => ids.map(id => sheetData[activeSheet][id] || ''), ids);
  await pegar('A40', 'Nombre,Cédula,Monto\nAna,1-1111-1111,5000\n"Pérez, Luis",2-2222-2222,7500\n');
  await page.waitForTimeout(200);
  let s4 = await sugDiv();
  ver('al pegar CSV en una columna ofrece dividir (coma)', /Dividir en columnas/.test(s4) && /A40:A42/.test(s4) && /sep=,$/.test(s4), s4);
  ver('la vista previa muestra las partes', /Ana  │  1-1111-1111  │  5000/.test(s4), s4);
  ver('mientras tanto quedó pegado tal cual', (await val(['A41']))[0] === 'Ana,1-1111-1111,5000');
  await page.click('#x37Tarjeta button[data-a="si"]');
  await page.waitForTimeout(300);
  let v4 = await val(['A40', 'B40', 'C40', 'A41', 'C41', 'A42', 'B42', 'C42']);
  ver('Dividir reparte en columnas (respeta comillas)', JSON.stringify(v4) === JSON.stringify(['Nombre', 'Cédula', 'Monto', 'Ana', '5000', 'Pérez, Luis', '2-2222-2222', '7500']), v4);
  ver('la tarjeta se cierra', (await sugDiv()) === '');
  await page.evaluate(() => undo()); await page.waitForTimeout(300);
  v4 = await val(['A42', 'B42']);
  ver('Deshacer vuelve a la columna pegada', v4[0] === '"Pérez, Luis",2-2222-2222,7500' && v4[1] === '', v4);
  // Pegado de verdad con Ctrl+V: la primera línea no se pierde al redibujar (antes se borraba)
  await page.evaluate(() => { const t = document.createElement('textarea'); t.id = 'p55tt'; t.value = 'Uno,1\nDos,2\nTres,3'; t.style.cssText = 'position:fixed;top:0;left:0;z-index:99999'; document.body.appendChild(t); });
  await page.click('#p55tt'); await page.keyboard.press('Control+A'); await page.keyboard.press('Control+C');
  await page.evaluate(() => document.getElementById('p55tt').remove());
  await page.click('#cell_A80'); await page.keyboard.press('Control+V'); await page.waitForTimeout(300);
  v4 = await val(['A80', 'A81', 'A82']);
  ver('Ctrl+V pega todas las líneas (también la primera)', JSON.stringify(v4) === JSON.stringify(['Uno,1', 'Dos,2', 'Tres,3']), v4);
  ver('y ofrece dividirlas', /A80:A82/.test(await sugDiv()), await sugDiv());
  await page.click('#x37Tarjeta button[data-a="si"]'); await page.waitForTimeout(300);
  v4 = await val(['A80', 'B80', 'A82', 'B82']);
  ver('quedan divididas', JSON.stringify(v4) === JSON.stringify(['Uno', '1', 'Tres', '3']), v4);
  await page.click('#cell_D90'); await page.waitForTimeout(200);
  v4 = await val(['A80']);
  ver('al moverse a otra celda no se pierde nada', v4[0] === 'Uno', v4);
  await pegar('E40', '1,50\n2,75');
  await page.waitForTimeout(200);
  ver('números con coma decimal no se ofrecen', (await sugDiv()) === '', await sugDiv());
  await pegar('E45', 'Hola, mundo');
  await page.waitForTimeout(200);
  ver('una frase con una coma no se ofrece', (await sugDiv()) === '', await sugDiv());
  await pegar('E46', 'a\tb\nc\td');
  await page.waitForTimeout(200);
  ver('lo que ya viene en columnas (tabulador) no se ofrece', (await sugDiv()) === '' && (await val(['F46']))[0] === 'b', await sugDiv());
  await page.evaluate(() => { sheetData[activeSheet].I50 = 'viejo'; buildTable(); });
  await pegar('H50', 'x;y;z\nu;v;w');
  await page.waitForTimeout(200);
  ver('detecta punto y coma', /sep=;$/.test(await sugDiv()), await sugDiv());
  await page.click('#x37Tarjeta button[data-a="si"]'); // pide confirmar (se acepta) porque I50 tenía datos
  await page.waitForTimeout(300);
  v4 = await val(['H50', 'I50', 'J50', 'J51']);
  ver('reemplaza lo de la derecha después de confirmar', JSON.stringify(v4) === JSON.stringify(['x', 'y', 'z', 'w']), v4);
  await pegar('H55', 'uno|dos\ntres|cuatro');
  await page.waitForTimeout(200);
  ver('detecta barra', /sep=\|$/.test(await sugDiv()), await sugDiv());
  await page.keyboard.press('Escape');
  ver('Esc la cierra sin dividir', (await sugDiv()) === '' && (await val(['I55']))[0] === '', await sugDiv());
  await pegar('H60', 'p;q\nr;s');
  await page.waitForTimeout(200);
  await page.click('#x37Tarjeta [data-a="mas"]');
  await page.waitForTimeout(300);
  const tc = await page.evaluate(() => [document.getElementById('mcrPanelTitulo').textContent, document.getElementById('mcrPanelBody').textContent, (document.getElementById('tcDelim') || {}).value]);
  ver('"Más opciones…" abre Texto en columnas con ese rango y separador', /Texto en columnas/.test(tc[0]) && /H60:H61/.test(tc[1]) && tc[2] === ';', tc);
  await page.evaluate(() => cerrarPanel());
  await pegar('H65', 'g;h\ni;j');
  await page.waitForTimeout(200);
  await page.click('#x37Tarjeta [data-a="nunca"]');
  await pegar('H70', 'k;l\nm;n');
  await page.waitForTimeout(200);
  ver('"No sugerir más" la apaga y se recuerda', (await sugDiv()) === '' && await page.evaluate(() => localStorage.getItem('kcn_dividir_pegar')) === '0', await sugDiv());

  ver('sin errores de la página', errores.length === 0, errores.slice(0, 3));
  console.log('FALLOS ' + fallos);
  await b.close();
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.log('ERROR', e.message); console.log('FALLOS 1'); process.exit(1); });

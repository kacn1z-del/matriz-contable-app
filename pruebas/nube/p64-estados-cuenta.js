// Estados de cuenta de bancos de Costa Rica en la conciliación:
// - BAC en CSV con datos de la cuenta arriba, tildes en Windows-1252, Referencia antes de la Descripción
//   y columna "Balance" (desde el botón "Importar extracto": vista previa, conciliar con el Diario y
//   registrar lo que solo está en el banco);
// - BN en Excel con fechas de Excel, del más nuevo al más viejo y en dólares (pasarlo a una hoja y
//   la conciliación rápida con las columnas ya elegidas);
// - BCR como ".xls" que en realidad es una tabla HTML, con fecha contable y de movimiento
//   ("02-MAR-2026") y el saldo final escrito arriba (ventana de conciliación contra el Diario);
// - texto Unicode (UTF-16) con punto y coma, Monto + Tipo D/C y fechas dd/mm/aa.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const XLSX = require('xlsx-js-style');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 700) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 300) + ')'));
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p64-'));
// BAC: CSV con coma, montos 1,234.56, tildes en Windows-1252
const bac = [
  'BAC Credomatic',
  'Estado de cuenta',
  'Número de cuenta,CR05010200009012345678',
  'Moneda,Colones',
  'Saldo inicial,"500,000.00"',
  '',
  'Fecha de Transacción,Referencia de Transacción,Código de Transacción,Descripción de Transacción,Débito de Transacción,Crédito de Transacción,Balance',
  '02/03/2026,123456,TF,DEPOSITO CLIENTE ALFA,,"150,000.00","650,000.00"',
  '05/03/2026,123457,CK,PAGO PROVEEDOR BETA,"80,000.00",,"570,000.00"',
  '09/03/2026,123458,TF,DEPOSITO CLIENTE GAMMA,,"45,250.50","615,250.50"',
  '15/03/2026,123459,CO,COMISIÓN MANEJO DE CUENTA,"1,500.00",,"613,750.50"',
  '31/03/2026,123460,IN,INTERESES GANADOS,,325.75,"614,076.25"',
  'Total,,,,"81,500.00","195,576.25",'
].join('\r\n');
fs.writeFileSync(path.join(dir, 'movimientos.csv'), Buffer.from(bac, 'latin1'));
// BN: Excel con fechas de verdad, del más nuevo al más viejo, en dólares
const bn = [
  ['Banco Nacional de Costa Rica'],
  ['Cuenta', 'CR15015100010012345678'],
  ['Moneda', 'Dólares'],
  ['Fecha de corte: 31/03/2026'],
  [],
  ['Fecha', 'Documento', 'Descripción', 'Débitos', 'Créditos', 'Saldo'],
  [new Date(2026, 2, 28), 9003, 'PAGO TARJETA', 200.5, '', 1049.5],
  [new Date(2026, 2, 10), 9002, 'TRANSFERENCIA RECIBIDA', '', 750, 1250],
  [new Date(2026, 2, 1), 9001, 'COMPRA SUPERMERCADO', 100, '', 500]
];
const wbBn = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wbBn, XLSX.utils.aoa_to_sheet(bn, { cellDates: true }), 'Movimientos');
XLSX.writeFile(wbBn, path.join(dir, 'estado.xlsx'));
// BCR: ".xls" que es una tabla HTML (así lo bajan varios bancos)
const bcr = '<html><head><meta charset="utf-8"></head><body><table>' +
  '<tr><td>Banco de Costa Rica</td></tr><tr><td>Cuenta corriente colones 001-0123456-7</td></tr>' +
  '<tr><td>Saldo final:</td><td>₡ 1.180.000,00</td></tr>' +
  '<tr><th>Fecha contable</th><th>Fecha movimiento</th><th>Número documento</th><th>Descripción</th><th>Débito</th><th>Crédito</th></tr>' +
  '<tr><td>03/03/2026</td><td>02-MAR-2026</td><td>5551</td><td>DEP CLIENTE ALFA</td><td></td><td>150.000,00</td></tr>' +
  '<tr><td>05/03/2026</td><td>05-MAR-2026</td><td>5552</td><td>CHEQUE PROVEEDOR BETA</td><td>80.000,00</td><td></td></tr>' +
  '<tr><td>09/03/2026</td><td>09-MAR-2026</td><td>5553</td><td>DEP CLIENTE GAMMA</td><td></td><td>45.250,50</td></tr>' +
  '<tr><td>12/03/2026</td><td>12-MAR-2026</td><td>5554</td><td>COMISIÓN TRANSFERENCIA</td><td>2.000,00</td><td></td></tr>' +
  '</table></body></html>';
fs.writeFileSync(path.join(dir, 'Estado de cuenta.xls'), bcr, 'utf8');
// Texto Unicode con punto y coma, Monto + Tipo, fechas dd/mm/aa
const pop = 'Movimientos de la cuenta\r\nFecha;Detalle;Monto;Tipo\r\n01/04/26;Salario;"350.000,00";C\r\n02/04/26;Pago luz;"25.400,50";D\r\n';
fs.writeFileSync(path.join(dir, 'estado-banco-popular.txt'), Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(pop, 'utf16le')]));

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  const alertas = []; page.on('dialog', d => { if (d.type() === 'alert') alertas.push(d.message()); d.accept(); });
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  const panel = () => page.evaluate(() => document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent + ' | ' + document.getElementById('mcrPanelBody').innerText : null);
  const boton = async (texto) => {
    await page.waitForFunction(t => [...document.querySelectorAll('#mcrPanelFoot button')].some(x => x.textContent.indexOf(t) !== -1), texto, { timeout: 15000 });
    await page.evaluate(t => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent.indexOf(t) !== -1).click(), texto);
  };
  const leer = (nombre) => page.evaluate(async ([b64, nom]) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const l = await new Promise((res, rej) => leerEstadoCuentaArchivo(new File([bytes], nom), res, () => rej(new Error('cancelado'))));
    return { banco: l.banco && l.banco.codigo, moneda: l.moneda, saldoFinal: l.saldoFinal, saldoInicial: l.saldoInicial, desde: l.desde && formatearFechaCR(new Date(l.desde)), hasta: l.hasta && formatearFechaCR(new Date(l.hasta)), movs: l.movs.map(m => [m.fechaTxt, m.desc, m.monto, m.ref]) };
  }, [fs.readFileSync(path.join(dir, nombre)).toString('base64'), nombre]);

  // 1) Fechas y separadores como los ponen los bancos
  ver('fechas de banco (dd/mm/aaaa, d/m/aa, ISO, 02-MAR-2026, 2 mar. 2026, 02SET2026, aaaammdd, con hora)', await page.evaluate(() =>
    ['02/03/2026', '2/3/26', '2026-03-02', '02-MAR-2026', '2 mar. 2026', '02SET2026', '20260302', '2026-03-02T10:00:00', '02/03/2026 10:15', '2 de marzo de 2026', '31/02/2026', 'Pago'].map(t => { const v = parsearFechaTextoBanco(t); return v === null ? null : formatearFechaCR(new Date(v)); })),
    ['02/03/2026', '02/03/2026', '02/03/2026', '02/03/2026', '02/03/2026', '02/09/2026', '02/03/2026', '02/03/2026', '02/03/2026', '02/03/2026', null, null]);
  ver('separador: punto y coma aunque arriba haya líneas sin separador y montos con coma decimal', await page.evaluate(() =>
    [separadorCSVBanco('Banco X\nCuenta 123\nFecha;Detalle;Monto\n01/04/2026;Pago;1.234,50\n02/04/2026;Cobro, varios;2.000,00'), separadorCSVBanco('Banco\nFecha,Detalle,Monto\n01/04/2026,Pago,"1,234.50"'), separadorCSVBanco('Fecha\tDetalle\tMonto\n1/4/2026\tPago\t5')]), [';', ',', '\t']);

  // 2) Lectura de cada banco
  ver('BAC (CSV Windows-1252): banco, moneda, saldos y movimientos con la Descripción (no la Referencia)', await leer('movimientos.csv'), {
    banco: 'BAC', moneda: 'CRC', saldoFinal: 614076.25, saldoInicial: 500000, desde: '02/03/2026', hasta: '31/03/2026',
    movs: [['02/03/2026', 'DEPOSITO CLIENTE ALFA', 150000, '123456'], ['05/03/2026', 'PAGO PROVEEDOR BETA', -80000, '123457'], ['09/03/2026', 'DEPOSITO CLIENTE GAMMA', 45250.5, '123458'], ['15/03/2026', 'COMISIÓN MANEJO DE CUENTA', -1500, '123459'], ['31/03/2026', 'INTERESES GANADOS', 325.75, '123460']]
  });
  ver('BN (Excel, del más nuevo al más viejo, dólares): el saldo final es el del movimiento más reciente', await leer('estado.xlsx'), {
    banco: 'BN', moneda: 'USD', saldoFinal: 1049.5, saldoInicial: null, desde: '01/03/2026', hasta: '28/03/2026',
    movs: [['28/03/2026', 'PAGO TARJETA', -200.5, '9003'], ['10/03/2026', 'TRANSFERENCIA RECIBIDA', 750, '9002'], ['01/03/2026', 'COMPRA SUPERMERCADO', -100, '9001']]
  });
  ver('BCR (.xls que es HTML): fecha del movimiento, montos 1.234,50 y saldo final escrito arriba', await leer('Estado de cuenta.xls'), {
    banco: 'BCR', moneda: 'CRC', saldoFinal: 1180000, saldoInicial: null, desde: '02/03/2026', hasta: '12/03/2026',
    movs: [['02/03/2026', 'DEP CLIENTE ALFA', 150000, '5551'], ['05/03/2026', 'CHEQUE PROVEEDOR BETA', -80000, '5552'], ['09/03/2026', 'DEP CLIENTE GAMMA', 45250.5, '5553'], ['12/03/2026', 'COMISIÓN TRANSFERENCIA', -2000, '5554']]
  });
  ver('texto Unicode con punto y coma, Monto + Tipo D/C y fechas dd/mm/aa (banco por el nombre del archivo)', await leer('estado-banco-popular.txt'), {
    banco: 'Popular', moneda: '', saldoFinal: null, saldoInicial: null, desde: '01/04/2026', hasta: '02/04/2026',
    movs: [['01/04/2026', 'Salario', 350000, ''], ['02/04/2026', 'Pago luz', -25400.5, '']]
  });

  // 3) Diario con movimientos de Bancos (1.1.02)
  await page.evaluate(() => {
    crearSistemaContable();
    const a = (f, d, m) => escribirAsientoEnDiario(f, d, m > 0 ? [{ codigo: '1.1.02', debe: m, haber: 0 }, { codigo: '4.1.01', debe: 0, haber: m }] : [{ codigo: '5.1.01', debe: -m, haber: 0 }, { codigo: '1.1.02', debe: 0, haber: -m }], 'prueba-' + d);
    a('03/03/2026', 'Depósito Alfa', 150000); a('05/03/2026', 'Pago a Beta', -80000); a('09/03/2026', 'Depósito Gamma', 45250.5); a('20/03/2026', 'Cheque 101 en tránsito', -30000); a('11/03/2026', 'Transferencia', 750);
    buildTable();
  });
  ver('el Diario tiene 5 movimientos de Bancos', await page.evaluate(() => movimientosBancoDelDiario().map(m => m.monto)), [150000, -80000, 45250.5, -30000, 750]);

  // 4) "Importar extracto" con el CSV del BAC → vista previa → conciliar con el Diario → registrar lo que falta
  let [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => importarExtractoBancario())]);
  ver('el selector acepta CSV, TXT y Excel', await page.evaluate(() => ['.csv', '.txt', '.xlsx', '.xls'].every(x => ACEPTA_ESTADO_CUENTA.split(',').indexOf(x) !== -1)), true);
  await fc.setFiles(path.join(dir, 'movimientos.csv'));
  await page.waitForFunction(() => !!document.getElementById('extResumen'), null, { timeout: 15000 });
  const vista = await panel();
  ver('vista previa: banco, cantidad, período, entradas/salidas y saldo final', [/BAC Credomatic/.test(vista), /5 movimientos/.test(vista), /del 02\/03\/2026 al 31\/03\/2026/.test(vista), /Entradas ₡195.576,25|Entradas ₡195,576\.25/.test(vista), /Salidas ₡81.500|Salidas ₡81,500/.test(vista), /Saldo final ₡614.076,25|Saldo final ₡614,076\.25/.test(vista), /COMISIÓN MANEJO/.test(vista)], [true, true, true, true, true, true, true]);
  const hojasAntes = await page.evaluate(() => sheets.length);
  await boton('Conciliar con el Diario');
  await page.waitForFunction(n => sheets.length > n && /Registrar movimientos del banco/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), hojasAntes, { timeout: 15000 });
  const hojaBac = await page.evaluate(() => {
    const d = sheetData[activeSheet], est = {};
    for (let r = 13; r < 40; r++) { const e = d['H' + r]; if (e) est[e] = (est[e] || 0) + 1; }
    return { hoja: activeSheet, a1: d.A1, a2: d.A2, saldo: d.F3, est, estado: document.getElementById('saveStatus').textContent };
  });
  ver('hoja de conciliación: banco y período arriba, 3 conciliados, 2 solo en banco, 2 solo en libros', [hojaBac.hoja, hojaBac.a1, /movimientos\.csv.*BAC Credomatic · en colones · del 02\/03\/2026 al 31\/03\/2026/.test(hojaBac.a2), hojaBac.saldo, hojaBac.est, /Conciliación BAC: 3 conciliados, 0 por revisar, 4 sin pareja/.test(hojaBac.estado)],
    ['Conciliación', '🏦 CONCILIACIÓN BANCARIA — BAC', true, '614076.25', { 'Conciliado': 3, 'Solo en banco': 2, 'Solo en libros': 2 }, true]);
  const registrar = await panel();
  ver('ofrece registrar la comisión y los intereses', [/2 movimiento\(s\) del banco no están/.test(registrar), /COMISIÓN MANEJO/.test(registrar), /INTERESES GANADOS/.test(registrar)], [true, true, true]);
  await boton('Registrar seleccionados');
  await page.waitForFunction(() => /registrados en el Diario/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  ver('quedan registrados en el Diario', [await page.evaluate(() => document.getElementById('saveStatus').textContent), await page.evaluate(() => movimientosBancoDelDiario().map(m => m.monto).slice(-2))], ['✓ 2 movimiento(s) del banco registrados en el Diario', [-1500, 325.75]]);

  // 5) BN en Excel: "Solo pasarlo a una hoja"
  [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => importarExtractoBancario())]);
  await fc.setFiles(path.join(dir, 'estado.xlsx'));
  await page.waitForFunction(() => !!document.getElementById('extResumen'), null, { timeout: 15000 });
  const vistaBn = await panel();
  ver('vista previa del BN en dólares', [/Banco Nacional/.test(vistaBn), /3 movimientos/.test(vistaBn), /Saldo final \$1[\s.,]?049[.,]5/.test(vistaBn)], [true, true, true]);
  await boton('Solo pasarlo a una hoja');
  await page.waitForFunction(() => /pasados a la hoja/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  ver('los movimientos quedan en una hoja nueva', await page.evaluate(() => { const d = sheetData[activeSheet]; return [[d.A1, d.B1, d.C1, d.D1, d.E1], [d.A2, d.B2, d.C2, d.D2, d.E2], [d.A4, d.B4, d.D4]]; }),
    [['Fecha', 'Descripción', 'Referencia', 'Monto', 'Saldo'], ['28/03/2026', 'PAGO TARJETA', '9003', '-200.5', '1049.5'], ['01/03/2026', 'COMPRA SUPERMERCADO', '-100']]);

  // 6) Conciliación rápida (botón "Conciliación bancaria") con el Excel del BN: columnas ya elegidas
  await page.evaluate(() => { activeSheet = 'Diario'; buildTable(); abrirConciliacion(); });
  await page.setInputFiles('#cnInput', path.join(dir, 'estado.xlsx'));
  await page.waitForFunction(() => document.getElementById('cnCfg').style.display === '' && /movimientos leídos/.test(document.getElementById('cnPrev').textContent), null, { timeout: 15000 });
  ver('conciliación rápida: columnas, débito/crédito, saldo y banco detectados', await page.evaluate(() => ['cnFecha', 'cnDesc', 'cnModo', 'cnDeb', 'cnCred', 'cnSaldo'].map(id => document.getElementById(id).value).concat([document.getElementById('cnEnc').checked, document.getElementById('cnPrev').textContent])),
    ['0', '2', 'dc', '3', '4', '1049.5', true, '🏦 Banco Nacional. 3 movimientos leídos de estado.xlsx (del 01/03/2026 al 28/03/2026). Revisá que las columnas estén bien elegidas.']);
  await boton('Conciliar');
  await page.waitForFunction(() => /^🏦 \d+ conciliados/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  ver('y concilia la transferencia de 750 (1 día de diferencia)', await page.evaluate(() => document.getElementById('saveStatus').textContent), '🏦 1 conciliados · 2 solo banco · 6 solo libros');

  // 7) Ventana de conciliación (contra el Diario) con el BCR en .xls/HTML
  await page.evaluate(() => { conciliarContraDiario = true; });
  const hojasAntes2 = await page.evaluate(() => sheets.length);
  await page.setInputFiles('#bankFileInput', path.join(dir, 'Estado de cuenta.xls'));
  await page.waitForFunction(n => sheets.length > n && document.getElementById('mcrPanelOv').classList.contains('show'), hojasAntes2, { timeout: 15000 });
  const hojaBcr = await page.evaluate(() => {
    const d = sheetData[activeSheet], est = {};
    for (let r = 13; r < 40; r++) { const e = d['H' + r]; if (e) est[e] = (est[e] || 0) + 1; }
    return { a1: d.A1, a2: /Banco de Costa Rica · en colones · del 02\/03\/2026 al 12\/03\/2026/.test(d.A2), saldo: d.F3, est };
  });
  ver('BCR: conciliado contra el Diario (solo asientos del período), con el saldo final escrito arriba del estado', hojaBcr,
    { a1: '🏦 CONCILIACIÓN BANCARIA — BCR', a2: true, saldo: '1180000', est: { 'Conciliado': 3, 'Solo en banco': 1, 'Solo en libros': 2 } });
  ver('ofrece registrar la comisión de 2.000', /COMISIÓN TRANSFERENCIA/.test(await panel()), true);
  await boton('Ahora no');

  ver('sin alertas', alertas, []);
  ver('sin errores en la página', errores, []);
  await b.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

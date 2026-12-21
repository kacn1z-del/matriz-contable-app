// Reglas que aprende la conciliación bancaria:
// - al registrar lo que solo está en el banco, cada movimiento lleva su cuenta y la app la recuerda;
// - el mes siguiente la misma descripción (con otro número o mes) trae la cuenta aprendida (🧠);
// - reglas escritas a mano "si contiene…", que ganan sobre una parecida aprendida;
// - borrar una regla; las reglas quedan guardadas con el libro.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, real, esperado) {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 700) + '  (esperaba ' + JSON.stringify(esperado).slice(0, 300) + ')'));
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p65-'));
const csv = (nombre, filas) => { fs.writeFileSync(path.join(dir, nombre), 'Fecha;Descripción;Débito;Crédito\n' + filas.map(f => f.join(';')).join('\n')); return path.join(dir, nombre); };
const marzo = csv('marzo.csv', [['15/03/2026', 'COMISION MANEJO DE CUENTA 0001234', '1500', ''], ['31/03/2026', 'INTERESES GANADOS', '', '325,75'], ['20/03/2026', 'SINPE MOVIL JUAN PEREZ', '', '20000']]);
const abril = csv('abril.csv', [['15/04/2026', 'COMISION MANEJO DE CUENTA 0005678', '1500', ''], ['30/04/2026', 'INTERESES GANADOS ABR', '', '410'], ['21/04/2026', 'SINPE MOVIL MARIA SOTO', '', '5000'], ['22/04/2026', 'DEPOSITO VARIOS', '', '100']]);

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
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); crearSistemaContable(); buildTable(); });
  const boton = async (texto) => {
    await page.waitForFunction(t => [...document.querySelectorAll('#mcrPanelFoot button')].some(x => x.textContent.indexOf(t) !== -1), texto, { timeout: 15000 });
    await page.evaluate(t => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent.indexOf(t) !== -1).click(), texto);
  };
  const conciliar = async (archivo) => {
    await page.evaluate(() => { conciliarContraDiario = true; document.getElementById('saveStatus').textContent = ''; });
    await page.setInputFiles('#bankFileInput', archivo);
    await page.waitForFunction(() => /Registrar movimientos/.test(document.getElementById('mcrPanelTitulo').textContent) && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 15000 });
  };
  const filasPanel = () => page.evaluate(() => [...document.querySelectorAll('#mcrPanelBody .cbCuenta')].map(s => [s.closest('div[style*="border"]').querySelector('label').textContent.split(' · ')[1].replace(/\s*[+−][\d\s.,]+$/, ''), s.value, s.parentNode.querySelector('.cbIcono').textContent]));
  const elegir = (i, cuenta) => page.evaluate(([i, c]) => { const s = document.querySelectorAll('#mcrPanelBody .cbCuenta')[i]; s.value = c; s.dispatchEvent(new Event('change')); }, [i, cuenta]);

  // 1) Marzo: nada aprendido todavía; se elige la cuenta de cada uno
  await conciliar(marzo);
  ver('marzo: sin reglas, cada movimiento con la cuenta por defecto de salidas/entradas', await filasPanel(),
    [['COMISION MANEJO DE CUENTA 0001234', '5.1.01', ''], ['INTERESES GANADOS', '4.1.01', ''], ['SINPE MOVIL JUAN PEREZ', '4.1.01', '']]);
  ver('las cuentas de Bancos no se ofrecen como contrapartida', await page.evaluate(() => [...document.querySelector('#mcrPanelBody .cbCuenta').options].some(o => o.value === '1.1.02')), false);
  await elegir(0, '5.2.05'); await elegir(1, '4.1.02');
  // cambiar "Entradas sin regla" mueve solo las filas que no tocaste
  await page.evaluate(() => { const s = document.getElementById('cbIngreso'); s.value = '1.1.03'; s.dispatchEvent(new Event('change')); });
  ver('cambiar la cuenta por defecto de entradas solo mueve las filas no tocadas', (await filasPanel()).map(f => f[1]), ['5.2.05', '4.1.02', '1.1.03']);
  await boton('Registrar seleccionados');
  await page.waitForFunction(() => /registrados en el Diario/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  ver('se registran con la cuenta elegida de cada uno', await page.evaluate(() => { const d = sheetData.Diario, out = []; for (let r = 3; r < 20; r++) if (d['C' + (r + 1)]) out.push([d['C' + (r + 1)], d['F' + (r + 1)] || '', d['G' + (r + 1)] || '']); return out; }),
    [['5.2.05', '1500', ''], ['1.1.02', '', '1500'], ['1.1.02', '325.75', ''], ['4.1.02', '', '325.75'], ['1.1.02', '20000', ''], ['1.1.03', '', '20000']]);
  ver('quedan 3 reglas aprendidas', await page.evaluate(() => reglasBanco().map(r => [r.patron, r.signo, r.cuenta, r.tipo])),
    [['comision manejo de cuenta', 'S', '5.2.05', 'igual'], ['intereses ganados', 'E', '4.1.02', 'igual'], ['sinpe movil juan perez', 'E', '1.1.03', 'igual']]);

  // 2) Regla a mano: "SINPE MOVIL" (entrada) → 4.1.01
  await page.evaluate(() => { document.getElementById('concReglasBtn').click(); });
  await page.waitForFunction(() => !!document.getElementById('rbTexto'), null, { timeout: 15000 });
  await page.fill('#rbTexto', 'Sinpe Móvil');
  await page.selectOption('#rbSigno', 'E');
  await page.selectOption('#rbCuenta', '4.1.01');
  await boton('Agregar regla');
  await page.waitForFunction(() => document.querySelectorAll('#mcrPanelBody .rbBorrar').length === 4, null, { timeout: 15000 });
  ver('la regla escrita a mano aparece primero', await page.evaluate(() => document.querySelector('#mcrPanelBody b').textContent), 'Contiene “sinpe movil”');
  await boton('Cerrar');

  // 3) Abril: la app propone las cuentas aprendidas
  await conciliar(abril);
  ver('abril: comisión e intereses con la cuenta aprendida, SINPE por la regla escrita, depósito sin regla', await filasPanel(),
    [['COMISION MANEJO DE CUENTA 0005678', '5.2.05', '🧠'], ['INTERESES GANADOS ABR', '4.1.02', '🧠'], ['SINPE MOVIL MARIA SOTO', '4.1.01', '🧠'], ['DEPOSITO VARIOS', '4.1.01', '']]);
  ver('el aviso cuenta las cuentas aprendidas', await page.evaluate(() => document.getElementById('saveStatus').textContent), '🧠 3 movimiento(s) con la cuenta aprendida');
  await page.evaluate(() => { const s = document.getElementById('cbIngreso'); s.value = '1.1.03'; s.dispatchEvent(new Event('change')); });
  ver('la cuenta por defecto no pisa las aprendidas', (await filasPanel()).map(f => f[1]), ['5.2.05', '4.1.02', '4.1.01', '1.1.03']);
  await boton('Registrar seleccionados');
  await page.waitForFunction(() => /4 movimiento\(s\) del banco registrados/.test(document.getElementById('saveStatus').textContent), null, { timeout: 15000 });
  ver('las reglas cuentan los usos', await page.evaluate(() => reglasBanco().map(r => r.patron + ':' + r.usos)), ['sinpe movil:0', 'comision manejo de cuenta:2', 'intereses ganados:1', 'sinpe movil juan perez:1', 'intereses ganados abr:1', 'sinpe movil maria soto:1', 'deposito varios:1']);

  // 4) Borrar una regla y que quede guardada con el libro
  await page.evaluate(() => abrirReglasBanco());
  await page.waitForFunction(() => document.querySelectorAll('#mcrPanelBody .rbBorrar').length === 7, null, { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll('#mcrPanelBody .rbBorrar')[0].click());
  await page.waitForFunction(() => document.querySelectorAll('#mcrPanelBody .rbBorrar').length === 6, null, { timeout: 15000 });
  await boton('Cerrar');
  ver('borrada la regla escrita a mano', await page.evaluate(() => reglasBanco().some(r => r.tipo === 'contiene')), false);
  ver('las reglas van en las opciones del libro (se guardan con él)', await page.evaluate(() => JSON.parse(JSON.stringify(opcionesLibro)).reglasBanco.length), 6);

  ver('solo avisa que el Diario no tenía movimientos de Bancos la primera vez', alertas, ['El archivo del banco se leyó, pero el Diario no tiene movimientos en cuentas de Bancos todavía.']);
  ver('sin errores en la página', errores, []);
  await b.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

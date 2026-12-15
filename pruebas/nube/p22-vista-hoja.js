// Vistas de hoja: ordenar solo para vos dentro de una vista de filtro, sin mover los datos de nadie.
//   node p22-vista-hoja.js        HTML=/ruta/app.html node p22-vista-hoja.js
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof ordenarEnVista === 'function' && typeof buildTable === 'function', null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show'));
    var h = activeSheet, d = sheetData[h] = {};
    [['Nombre', 'Monto', 'Estado'], ['Ana', '300', 'Pagado'], ['Beto', '1200', 'Pendiente'], ['Carla', '50', 'Pagado'], ['Dani', '800', 'Pendiente'], ['Eva', '', 'Pendiente'], ['Fabi', '75,5', 'Pagado'], ['Gabo', '1000', 'Pendiente']]
      .forEach(function (f, r) { f.forEach(function (v, c) { if (v !== '') d[cellId(r, c)] = v; }); });
    sheetAutoFiltro[h] = { fila: 0, colIni: 0, colFin: 2, filtros: {} };
    buildTable();
    window.__antes = JSON.stringify(estadoActualComoObjeto().sheetData);
    crearVistaFiltro('Mía');
  });
  const orden = () => page.evaluate(() => [...document.querySelectorAll('#sheetTable tbody > tr[data-r]')].map(tr => +tr.dataset.r).filter(r => r >= 1 && r <= 7));
  const nombres = () => page.evaluate(() => [...document.querySelectorAll('#sheetTable tbody > tr[data-r]')].filter(tr => +tr.dataset.r >= 1 && +tr.dataset.r <= 7 && tr.style.display !== 'none').map(tr => String(computeValue(cellId(+tr.dataset.r, 0)))));
  const igual = () => page.evaluate(() => JSON.stringify(estadoActualComoObjeto().sheetData) === window.__antes);

  await page.evaluate(() => { autofiltroColEditando = 1; afOrdenar({ modo: 'valor', desc: true }); });
  ver('Z→A desde la flechita ordena solo en pantalla (vacías al final)', JSON.stringify(await nombres()) === JSON.stringify(['Beto', 'Gabo', 'Dani', 'Ana', 'Fabi', 'Carla', 'Eva']), await nombres());
  ver('Los datos de todos no se movieron', await igual(), null);
  const v = await page.evaluate(() => ({ orden: vistaFiltroObj(activeSheet).orden, guardado: JSON.stringify(estadoActualComoObjeto().colWidths[activeSheet].vistasFiltro[0].orden || null), banda: document.getElementById('bandaVistaFiltro').innerText, toast: (document.getElementById('toastPro') || {}).textContent }));
  ver('El orden queda guardado en la vista', v.orden && v.orden.col === 1 && v.orden.desc === true && /"col":1/.test(v.guardado), v);
  ver('La banda dice el orden y deja quitarlo o pasarlo a todos', /Monto Z→A/.test(v.banda) && /Para todos/.test(v.banda), v.banda);
  ver('Avisa que es solo para vos', /solo para vos/.test(v.toast || ''), v.toast);

  await page.evaluate(() => { sheetAutoFiltro[activeSheet].filtros = { 2: ['Pagado'] }; buildTable(); });
  ver('Filtro y orden propios juntos', JSON.stringify(await nombres()) === JSON.stringify(['Beto', 'Gabo', 'Dani', 'Eva']), await nombres());
  await page.evaluate(() => { sheetAutoFiltro[activeSheet].filtros = {}; buildTable(); });

  await page.evaluate(() => { sheetData[activeSheet].B6 = '5000'; buildTable(); window.__antes = JSON.stringify(estadoActualComoObjeto().sheetData); });
  ver('Si cambia un dato, la vista se vuelve a ordenar', (await nombres())[0] === 'Eva', await nombres());
  const celda = await page.evaluate(() => { var tr = document.querySelector('#sheetTable tbody > tr[data-r]:not([data-r="0"])'); return { r: tr.dataset.r, id: tr.querySelector('.cell').dataset.id }; });
  ver('La fila que se ve primero es la real (editar escribe en su celda)', celda.r === '5' && celda.id === 'A6', celda);

  await page.click('#cell_A3');
  await page.evaluate(() => { window.__conf = 0; var c = confirmarPro; confirmarPro = function () { window.__conf++; return c.apply(this, arguments); }; xlOrdenar('asc'); });
  ver('Ordenar desde la cinta en la vista: por la columna tocada, sin preguntar', JSON.stringify(await nombres()) === JSON.stringify(['Ana', 'Beto', 'Carla', 'Dani', 'Eva', 'Fabi', 'Gabo']) && await page.evaluate(() => window.__conf === 0 && vistaFiltroObj(activeSheet).orden.col === 0), await nombres());
  await page.evaluate(() => { autofiltroColEditando = 1; afOrdenar({ modo: 'valor', desc: false }); });
  ver('A→Z por números (75,5 antes que 300)', JSON.stringify(await nombres()) === JSON.stringify(['Carla', 'Fabi', 'Ana', 'Dani', 'Gabo', 'Beto', 'Eva']), await nombres());
  ver('Los datos siguen sin moverse', await igual(), null);

  // Flechas: siguen el orden de la pantalla (no el de las filas reales)
  const flechas = await page.evaluate(() => {
    var r = []; celdaEl('A6').focus(); // Carla, Fabi, Ana, Dani, Gabo, Beto, Eva  (Ana = A2)
    celdaEl('A4').focus(); // Carla
    var ir = function (k, ctrl) { var el = document.activeElement; el.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: !!ctrl, bubbles: true, cancelable: true })); r.push(document.getElementById('cellRef').textContent); };
    ir('ArrowDown'); ir('ArrowDown'); ir('ArrowDown'); ir('ArrowUp'); ir('ArrowDown', true); ir('ArrowUp', true);
    return r;
  });
  ver('↓ ↑ y Ctrl+flecha siguen el orden propio', JSON.stringify(flechas) === JSON.stringify(['A7', 'A2', 'A5', 'A2', 'A6', 'A1']), flechas);
  await page.evaluate(() => { sheetAutoFiltro[activeSheet].filtros = { 2: ['Pendiente'] }; buildTable(); });
  const flechasF = await page.evaluate(() => {
    var r = []; celdaEl('A4').focus(); // filtro: quedan Carla, Fabi, Ana
    var ir = function (k) { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); r.push(document.getElementById('cellRef').textContent); };
    ir('ArrowDown'); ir('ArrowDown'); ir('ArrowUp');
    return r;
  });
  ver('Las flechas saltan las filas filtradas', JSON.stringify(flechasF) === JSON.stringify(['A7', 'A2', 'A7']), flechasF);
  await page.evaluate(() => { sheetAutoFiltro[activeSheet].filtros = {}; buildTable(); });

  // Hoja grande: ya no hay tope de 3000 filas; se dibuja solo lo que se ve, en el orden propio
  const grande = await page.evaluate(() => {
    var d = sheetData[activeSheet];
    for (var i = 10; i <= 20000; i++) { d['A' + i] = 'N' + i; d['B' + i] = String((i * 7919) % 100003); }
    buildTable();
    var trs = [...document.querySelectorAll('#sheetTable tbody > tr[data-r]')].map(tr => +tr.dataset.r);
    var montos = trs.filter(r => r >= 1).slice(0, 15).map(r => Number(String(computeValue(cellId(r, 1))).replace(',', '.')));
    return { activa: ventana.activa, sinVirtual: !!ventana.sinVirtualFilas, trs: trs.length, montos: montos, orden: !!ventanaOrden };
  });
  const asc = a => a.every((x, i) => !i || a[i - 1] <= x);
  ver('Hoja de 20.000 filas: se puede ordenar solo para vos (sin tope)', grande.orden && grande.montos.length === 15 && asc(grande.montos), grande);
  ver('…y solo se dibuja lo que se ve (ventana de filas)', grande.activa && !grande.sinVirtual && grande.trs < 400, grande);
  const fin = await page.evaluate(async () => {
    var w = document.getElementById('gridWrap'); w.scrollTop = w.scrollHeight; ventanaActualizar();
    await new Promise(r => setTimeout(r, 200)); ventanaActualizar();
    var vis = [...document.querySelectorAll('#sheetTable tbody > tr[data-r]')].map(tr => +tr.dataset.r).filter(r => r >= 1 && r < 20000);
    var montos = vis.map(r => String(computeValue(cellId(r, 1)))).filter(x => x !== '').map(x => Number(x.replace(',', '.')));
    var max = 0; for (var i = 1; i < 20000; i++) { var v = Number(String(computeValue(cellId(i, 1)) || '0').replace(',', '.')); if (v > max) max = v; }
    return { n: vis.length, ultimo: montos[montos.length - 1], max: max, asc: montos.every((x, i) => !i || montos[i - 1] <= x) };
  });
  ver('Al bajar al final aparecen los montos más altos, en orden', fin.n > 0 && fin.asc && fin.ultimo === fin.max, fin);
  const ctrlFin = await page.evaluate(() => {
    var w = document.getElementById('gridWrap'); w.scrollTop = 0; ventanaActualizar();
    celdaEl('B1').focus();
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    var primero = document.getElementById('cellRef').textContent;
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', ctrlKey: true, bubbles: true, cancelable: true }));
    var id = document.getElementById('cellRef').textContent;
    return { primero: primero, id: id, valor: String(computeValue(id)), enPantalla: !!document.getElementById('cell_' + id) };
  });
  ver('Ctrl+↓ en la hoja grande llega al monto mayor (última fila del orden)', Number(ctrlFin.valor.replace(',', '.')) === fin.max && ctrlFin.enPantalla, ctrlFin);
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); var d = sheetData[activeSheet]; for (var i = 10; i <= 20000; i++) { delete d['A' + i]; delete d['B' + i]; } buildTable(); document.getElementById('gridWrap').scrollTop = 0; });

  await page.evaluate(() => quitarOrdenVista(activeSheet));
  ver('✕ Orden vuelve al orden de la hoja', JSON.stringify(await orden()) === JSON.stringify([1, 2, 3, 4, 5, 6, 7]) && await page.evaluate(() => !vistaFiltroObj(activeSheet).orden), await orden());

  await page.evaluate(() => { autofiltroColEditando = 1; afOrdenar({ modo: 'valor', desc: true }); confirmarPro = function () { return Promise.resolve(true); }; ordenVistaParaTodos(); });
  await page.waitForTimeout(100);
  const todos = await page.evaluate(() => ({ a2: getRaw('A2'), a3: getRaw('A3'), orden: vistaFiltroObj(activeSheet).orden || null }));
  ver('⇅ Para todos: ordena la hoja de verdad y la vista queda sin orden propio', todos.a2 === 'Eva' && todos.a3 === 'Beto' && !todos.orden, todos);
  ver('…con las filas en su orden natural en pantalla', JSON.stringify(await orden()) === JSON.stringify([1, 2, 3, 4, 5, 6, 7]), await orden());

  await page.evaluate(() => { autofiltroColEditando = 0; afOrdenar({ modo: 'valor', desc: true }); cerrarVistaFiltro(activeSheet); });
  ver('Al cerrar la vista se ve la hoja como la tienen todos', JSON.stringify(await orden()) === JSON.stringify([1, 2, 3, 4, 5, 6, 7]) && await page.evaluate(() => !ventana.sinVirtualFilas), await orden());
  await page.evaluate(() => { var v = vistasFiltroHoja(activeSheet)[0]; abrirVistaFiltro(v.id); });
  ver('Al volver a abrir la vista vuelve su orden', (await nombres())[0] === 'Gabo', await nombres());

  ver('Sin errores en la página', !errores.length, errores);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

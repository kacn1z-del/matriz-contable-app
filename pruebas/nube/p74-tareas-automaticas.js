// Tareas automáticas (como Power Automate): cuándo (a una hora, cada N minutos, cada mes, al cambiar un rango,
// al guardar, al abrir) → qué (script, aviso, macro). Con reloj simulado: corre a la hora, no se repite, la
// pendiente corre al abrir (o se salta), las de otra persona no corren solas, y todo queda en el historial.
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
  // viernes 10 de abril de 2026, 07:58
  await page.clock.install({ time: new Date(2026, 3, 10, 7, 58, 0) });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.clock.runFor(3000);
  await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));
  const hist = (nombre) => page.evaluate(n => { const t = autoLista().filter(x => x.nombre === n)[0]; return t ? (t.historial || []).map(h => [h.ok, h.motivo]) : null; }, nombre);
  const boton = (texto) => page.evaluate(t => [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent.indexOf(t) !== -1).click(), texto);

  ver('el botón está en la cinta y en el menú de scripts', await page.evaluate(() => [scriptsMenu().some(x => /Tareas automáticas/.test(x[0])), /Tareas automáticas/.test(document.body.innerHTML) || typeof abrirAutomatizaciones === 'function']), [true, true]);

  // Scripts que van a usar las tareas
  await page.evaluate(() => {
    const l = scriptsLibro();
    l.push({ nombre: 'Contar', codigo: 'function main(workbook: ExcelScript.Workbook) {\n  const c = workbook.getWorksheet("Hoja2").getRange("A1");\n  c.setValue((c.getValue() as number || 0) + 1);\n}' });
    l.push({ nombre: 'Sumar B', codigo: 'await Excel.run(async (context) => {\n  context.workbook.worksheets.getItem("Hoja1").getRange("D1").formulas = [["=SUM(B:B)"]];\n  await context.sync();\n});' });
    l.push({ nombre: 'Falla', codigo: 'function main(workbook: ExcelScript.Workbook) { throw new Error("sin datos"); }' });
    autoSave();
  });

  // 1) Crear una tarea diaria a las 08:00 desde el panel
  await page.evaluate(() => { abrirAutomatizaciones(); document.getElementById('autoNueva').click(); });
  await page.evaluate(() => {
    document.getElementById('auNombre').value = 'Recordatorio IVA';
    document.getElementById('auTipo').value = 'diario'; document.getElementById('auTipo').dispatchEvent(new Event('change'));
    document.getElementById('auHora').value = '08:00';
    const q = document.getElementById('auQue'); q.value = [...q.options].find(o => /aviso/.test(o.textContent)).value; q.dispatchEvent(new Event('change'));
    document.getElementById('auMsj').value = 'Hoy se revisa el IVA';
  });
  ver('el formulario muestra solo lo que aplica', await page.evaluate(() => ['auHoraFila', 'auDiasFila', 'auDiaFila', 'auMinFila', 'auRangoFila', 'auMsjFila'].map(id => document.getElementById(id).style.display !== 'none')), [true, true, false, false, false, true]);
  await boton('Guardar');
  await page.clock.runFor(500);
  ver('queda en la lista con su próxima corrida', await page.evaluate(() => { const t = autoLista()[0]; return [t.nombre, autoDescribirCuando(t), autoDescribirQue(t), /Próxima: 10\/04\/2026 08:00/.test(document.getElementById('mcrPanelBody').textContent)]; }),
    ['Recordatorio IVA', 'Todos los días a las 08:00', '🔔 Aviso: Hoy se revisa el IVA', true]);
  ver('antes de la hora no corre', await hist('Recordatorio IVA'), []);
  await page.clock.runFor(150000); // 08:00:30
  ver('a las 08:00 corre una vez', await hist('Recordatorio IVA'), [[true, 'a la hora']]);
  ver('el aviso se mostró', await page.evaluate(() => (document.getElementById('toastPro') || {}).textContent || ''), 'Hoy se revisa el IVA');
  await page.clock.runFor(120000);
  ver('no se repite el mismo día', await hist('Recordatorio IVA'), [[true, 'a la hora']]);

  // 2) Cada 5 minutos un script de Office
  await page.evaluate(() => { autoLista().push({ id: 'c5', nombre: 'Contador', activa: true, cuando: { tipo: 'cada', minutos: 5 }, que: { tipo: 'script', nombre: 'Contar' }, creada: Date.now(), historial: [] }); autoSave(); });
  await page.clock.runFor(11 * 60000);
  ver('cada 5 minutos: corrió 2 veces en 11 minutos', [await page.evaluate(() => sheetData.Hoja2.A1), (await hist('Contador')).length], ['2', 2]);

  // 3) Al cambiar un rango (columna B) → Excel.run que suma
  await page.evaluate(() => { autoLista().push({ id: 'cb', nombre: 'Suma al cambiar', activa: true, cuando: { tipo: 'cambio', rango: 'Hoja1!B:B' }, que: { tipo: 'script', nombre: 'Sumar B' }, creada: Date.now(), historial: [] }); autoTomarSombra(); activeSheet = 'Hoja1'; buildTable(); });
  const escribir = (id, v) => page.evaluate(([id, v]) => { const el = document.getElementById('cell_' + id); el.textContent = v; el.dataset.editado = '1'; commitCell(el); }, [id, v]);
  await escribir('B2', '100'); await page.clock.runFor(1500);
  await escribir('B3', '50'); await page.clock.runFor(1500);
  ver('cambiar B corre la tarea y la suma queda', [await page.evaluate(() => [sheetData.Hoja1.D1, String(computeValueEnHoja('Hoja1', 'D1'))]), (await hist('Suma al cambiar')).length], [['=SUMA(B:B)', '150'], 2]);
  await escribir('C2', 'otra'); await page.clock.runFor(1500);
  ver('cambiar otra columna no la corre', (await hist('Suma al cambiar')).length, 2);

  // 4) Al guardar (a mano sí, el guardado automático no)
  await page.evaluate(() => { autoLista().push({ id: 'g', nombre: 'Al guardar', activa: true, cuando: { tipo: 'guardar' }, que: { tipo: 'aviso', mensaje: 'Guardado y revisado' }, creada: Date.now(), historial: [] }); });
  await page.evaluate(() => { libroAbierto = { tipo: 'dispositivo', id: 'p74', nombre: 'Prueba' }; return lbGuardar(true); });
  await page.clock.runFor(1000);
  ver('el guardado automático no la corre', await hist('Al guardar'), []);
  await page.evaluate(() => lbGuardar(false));
  await page.clock.runFor(1000);
  ver('guardar a mano sí', await hist('Al guardar'), [[true, 'al guardar']]);

  // 5) Errores: script que falla y script que no existe → historial con el motivo
  await page.evaluate(() => {
    autoLista().push({ id: 'f1', nombre: 'Rota', activa: true, cuando: { tipo: 'abrir' }, que: { tipo: 'script', nombre: 'Falla' }, creada: Date.now(), historial: [] });
    autoLista().push({ id: 'f2', nombre: 'Sin script', activa: true, cuando: { tipo: 'abrir' }, que: { tipo: 'script', nombre: 'Borrado' }, creada: Date.now(), historial: [] });
  });
  await page.evaluate(() => { autoEstado.abierto = null; return autoAlAbrir(); });
  await page.clock.runFor(1000);
  ver('al abrir corren y los errores quedan anotados', await page.evaluate(() => ['Rota', 'Sin script'].map(n => { const h = autoLista().filter(x => x.nombre === n)[0].historial[0]; return [h.ok, h.motivo, h.detalle]; })),
    [[false, 'al abrir', 'sin datos'], [false, 'al abrir', 'No existe el script «Borrado»']]);
  await page.evaluate(() => { autoAlAbrir(); });
  await page.clock.runFor(1000);
  ver('si "al abrir" llega dos veces seguidas corre una sola', (await hist('Rota')).length, 1);

  // 6) Mensual pendiente: el último día de marzo a las 17:00 pasó con la matriz cerrada
  await page.evaluate(() => {
    const marzo = new Date(2026, 2, 1).getTime();
    autoLista().push({ id: 'm1', nombre: 'Cierre mensual', activa: true, cuando: { tipo: 'mensual', dia: 'ultimo', hora: '17:00' }, que: { tipo: 'script', nombre: 'Contar' }, creada: marzo, historial: [], siFalto: 'correr' });
    autoLista().push({ id: 'm2', nombre: 'Cierre saltado', activa: true, cuando: { tipo: 'mensual', dia: 'ultimo', hora: '17:00' }, que: { tipo: 'script', nombre: 'Contar' }, creada: marzo, historial: [], siFalto: 'saltar' });
    sheetData.Hoja2.A1 = '0';
  });
  await page.evaluate(() => autoRevisar(true));
  await page.clock.runFor(1000);
  ver('la pendiente corre una vez al abrir y la otra se salta', [await hist('Cierre mensual'), await hist('Cierre saltado'), await page.evaluate(() => sheetData.Hoja2.A1)],
    [[[true, 'pendiente de 31/03/2026 17:00']], [[true, 'saltada']], '1']);
  ver('la próxima del mes es el 30 de abril', await page.evaluate(() => autoFechaCorta(autoProxima(autoLista().filter(x => x.id === 'm1')[0], Date.now()))), '30/04/2026 17:00');
  ver('semanal lunes y miércoles desde un viernes', await page.evaluate(() => autoFechaCorta(autoProxima({ cuando: { tipo: 'semanal', dias: [1, 3], hora: '06:30' } }, Date.now()))), '13/04/2026 06:30');

  // 7) Pausar, y una tarea creada por otra persona no corre sola
  await page.evaluate(() => {
    currentUser = { email: 'yo@ejemplo.test' };
    autoLista().filter(x => x.id === 'c5')[0].activa = false;
    autoLista().push({ id: 'o1', nombre: 'Ajena', activa: true, autor: 'otra@ejemplo.test', cuando: { tipo: 'cada', minutos: 1 }, que: { tipo: 'aviso', mensaje: 'x' }, creada: Date.now() - 600000, historial: [] });
  });
  await page.clock.runFor(6 * 60000);
  ver('pausada y ajena no corren', [(await hist('Contador')).length, await hist('Ajena')], [2, []]);
  await page.evaluate(() => abrirAutomatizaciones());
  ver('el panel avisa que la ajena necesita que la guardés vos', await page.evaluate(() => /La creó otra@ejemplo\.test/.test(document.getElementById('mcrPanelBody').textContent)), true);
  // al editarla y guardarla queda a tu nombre y corre
  await page.evaluate(() => editarAutomatizacion(autoLista().findIndex(x => x.id === 'o1')));
  await boton('Guardar');
  await page.clock.runFor(2 * 60000);
  ver('guardada por vos, corre', [await page.evaluate(() => autoLista().filter(x => x.id === 'o1')[0].autor), (await hist('Ajena')).length > 0], ['yo@ejemplo.test', true]);
  await page.evaluate(() => { currentUser = null; });

  // 8) Correr a mano desde el panel, historial y que se guarde con el libro
  await page.evaluate(() => { cerrarPanel(); abrirAutomatizaciones(); const i = autoLista().findIndex(x => x.nombre === 'Recordatorio IVA'); document.querySelector('#mcrPanelBody button[data-a="correr"][data-i="' + i + '"]').click(); });
  await page.clock.runFor(1000);
  ver('▶ corre a mano', (await hist('Recordatorio IVA'))[0], [true, 'a mano']);
  await page.evaluate(() => { const i = autoLista().findIndex(x => x.nombre === 'Rota'); verHistorialAutomatizacion(i); });
  ver('el historial muestra el error', await page.evaluate(() => /sin datos/.test(document.getElementById('mcrPanelBody').textContent)), true);
  ver('se guarda con el libro', await page.evaluate(() => { autoSave(); return JSON.parse(localStorage.getItem('mcr_opcioneslibro_v6')).automatizaciones.length; }), await page.evaluate(() => autoLista().length));

  // 9) Abrir otro libro: corre sus tareas "al abrir"
  await page.evaluate(() => {
    const est = { sheets: ['Hoja1'], sheetData: { Hoja1: {} }, opcionesLibro: { automatizaciones: [{ id: 'x1', nombre: 'Bienvenida', activa: true, cuando: { tipo: 'abrir' }, que: { tipo: 'aviso', mensaje: 'Libro abierto' }, creada: 1, historial: [] }] } };
    lbCargarEstado(est);
  });
  await page.clock.runFor(2000);
  ver('al abrir otro libro corre su tarea', await hist('Bienvenida'), [[true, 'al abrir']]);

  ver('sin errores en la página', errores, []);
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  await b.close();
  process.exit(fallos ? 1 : 0);
})();

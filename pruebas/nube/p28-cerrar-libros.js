// Abrir, guardar y cerrar libros como en Excel: "¿Querés guardar los cambios?",
// libros guardados en el dispositivo, autorrecuperación, paso del "Libro local"
// viejo y libros de la nube (con el simulador de Firebase).
//   node p28-cerrar-libros.js        HTML=/ruta/app.html node p28-cerrar-libros.js
const { chromium } = require('playwright');
const path = require('path');
const U = require('./util.js');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }
const espera = ms => new Promise(r => setTimeout(r, ms));

async function abrirApp(b, antes) {
  const ctx = await b.newContext({ viewport: { width: 420, height: 860 } });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.avisosSalir = 0;
  page.on('dialog', d => { if (d.type() === 'beforeunload') page.avisosSalir++; d.accept().catch(() => {}); });
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(antes || (() => {}));
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => document.readyState === 'complete' && typeof lbCerrar === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(900);
  return { ctx, page, errores };
}
const estado = page => page.evaluate(() => ({
  tipo: libroAbierto.tipo, nombre: libroAbierto.nombre, titulo: document.getElementById('tbLibro').textContent,
  a1: (sheetData.Hoja1 || {}).A1 || '', hojas: sheets.slice(),
  panel: document.getElementById('mcrPanelOv').classList.contains('show') ? document.getElementById('mcrPanelTitulo').textContent : '',
  botones: Array.from(document.querySelectorAll('#mcrPanelFoot button')).map(x => x.textContent),
  inicio: document.getElementById('excelHomeOverlay').classList.contains('show')
}));
const boton = (page, texto) => page.evaluate(t => { const b = Array.from(document.querySelectorAll('#mcrPanelFoot button')).find(x => x.textContent === t); if (!b) return false; b.click(); return true; }, texto);
async function escribir(page, celda, texto) {
  await page.evaluate(() => { document.getElementById('excelHomeOverlay').classList.remove('show'); });
  await page.click('#cell_' + celda); await page.keyboard.type(texto); await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
}
const casa = page => page.evaluate(() => document.getElementById('btnPantallaInicio').click());
const dispositivo = page => page.evaluate(() => lbListarDispositivo().then(l => l.map(x => x.nombre)));

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

  // ── 1) Libro nuevo: preguntar al cerrar ──
  let { ctx, page, errores } = await abrirApp(b);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('kcn_onboarding_visto', '1'); });
  await page.reload(); await page.waitForFunction(() => document.readyState === 'complete' && typeof lbCerrar === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 }); await page.waitForTimeout(900);
  let e = await estado(page);
  ver('Sin nada guardado, arranca sin libro abierto (la hoja en blanco se llama Libro1)', e.tipo === 'ninguno' && e.titulo === 'Libro1', e);
  await escribir(page, 'A1', 'ventas');
  e = await estado(page);
  ver('Al escribir, la hoja pasa a ser un libro nuevo «Libro1» sin guardar', e.tipo === 'nuevo' && e.nombre === 'Libro1' && e.a1 === 'ventas', e);
  await casa(page); await page.waitForTimeout(200);
  e = await estado(page);
  ver('🏠 con cambios: pregunta «¿Guardar los cambios?» con Guardar, No guardar y Cancelar', /Guardar los cambios/.test(e.panel) && ['Cancelar', 'No guardar', 'Guardar'].every(t => e.botones.includes(t)) && !e.inicio, e);
  ver('…y el mensaje dice el nombre del libro', await page.evaluate(() => /«Libro1»/.test(document.getElementById('mcrPanelBody').textContent)), null);
  await boton(page, 'Cancelar'); await page.waitForTimeout(200);
  e = await estado(page);
  ver('Cancelar: el libro sigue abierto con sus datos', e.tipo === 'nuevo' && e.a1 === 'ventas' && !e.panel && !e.inicio, e);

  await casa(page); await page.waitForTimeout(200);
  await boton(page, 'Guardar'); await page.waitForTimeout(300);
  e = await estado(page);
  ver('Guardar en un libro nuevo abre «Guardar como» con el nombre sugerido', /Guardar como/.test(e.panel) && await page.inputValue('#lbNombre') === 'Libro1', e);
  ver('…se puede elegir el dispositivo; la nube pide iniciar sesión', await page.evaluate(() => { const r = document.querySelectorAll('input[name="lbDestino"]'); return r.length === 2 && r[0].checked && r[1].disabled; }), null);
  await page.fill('#lbNombre', ''); await boton(page, 'Guardar'); await page.waitForTimeout(150);
  ver('Sin nombre no guarda y lo dice', await page.evaluate(() => /Ponele un nombre/.test(document.getElementById('lbGuardarEstado').textContent)), null);
  await page.fill('#lbNombre', 'Ventas 2026'); await boton(page, 'Guardar'); await page.waitForTimeout(900);
  e = await estado(page);
  ver('Guardar y cerrar: la hoja queda en blanco y se ve el inicio', e.tipo === 'ninguno' && e.a1 === '' && e.inicio && !e.panel, e);
  ver('El libro quedó en «En este dispositivo»', (await dispositivo(page)).includes('Ventas 2026') && await page.evaluate(() => /Ventas 2026/.test(document.getElementById('ehDispositivo').textContent)), await dispositivo(page));
  ver('El inicio ya no muestra un «Libro abierto»', await page.evaluate(() => !/Libro abierto/.test(document.getElementById('excelHomeBody').textContent)), null);

  // ── 2) Abrir, cerrar sin cambios, No guardar, Ctrl+S ──
  await page.click('[data-dev]'); await page.waitForTimeout(700);
  e = await estado(page);
  ver('Abrir desde el inicio trae el libro con su nombre y sus datos', e.tipo === 'dispositivo' && e.titulo === 'Ventas 2026' && e.a1 === 'ventas' && !e.inicio, e);
  await casa(page); await page.waitForTimeout(300);
  e = await estado(page);
  ver('Cerrar sin cambios no pregunta nada', !e.panel && e.inicio && e.tipo === 'ninguno', e);
  await page.click('[data-dev]'); await page.waitForTimeout(700);
  await escribir(page, 'A1', 'borrador');
  await casa(page); await page.waitForTimeout(200);
  ver('Con cambios en un libro guardado, el aviso dice que queda como la última vez', await page.evaluate(() => /última vez que lo guardaste/.test(document.getElementById('mcrPanelBody').textContent)), null);
  await boton(page, 'No guardar'); await page.waitForTimeout(400);
  await page.click('[data-dev]'); await page.waitForTimeout(700);
  e = await estado(page);
  ver('No guardar: al volver a abrirlo está como estaba guardado', e.a1 === 'ventas', e);
  await escribir(page, 'B1', '1500');
  await page.keyboard.press('Control+s'); await page.waitForTimeout(500);
  e = await estado(page);
  ver('Ctrl+S guarda sin preguntar', !e.panel && await page.evaluate(() => /guardado en este dispositivo/.test(document.getElementById('saveStatus').textContent) && !lbHayCambios()), e);
  await casa(page); await page.waitForTimeout(300);
  e = await estado(page);
  ver('Después de Ctrl+S, cerrar no pregunta', !e.panel && e.tipo === 'ninguno', e);
  await page.click('[data-dev]'); await page.waitForTimeout(700);
  ver('…y el cambio guardado con Ctrl+S sigue ahí', await page.evaluate(() => sheetData.Hoja1.B1) === '1500', null);

  // ── 3) Autorrecuperación: la app se cierra de golpe con cambios ──
  await escribir(page, 'C1', 'sin guardar');
  await page.evaluate(() => { window.__paginaVieja = 1; });
  await page.reload(); await page.waitForFunction(() => !window.__paginaVieja && document.readyState === 'complete' && typeof lbCerrar === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 }); await page.waitForTimeout(900);
  ver('En la computadora, el navegador avisa antes de salir con cambios sin guardar', page.avisosSalir === 1, page.avisosSalir);
  e = await estado(page);
  ver('Si la app se cierra de golpe, al volver el libro está abierto con lo último', e.tipo === 'dispositivo' && e.nombre === 'Ventas 2026' && (await page.evaluate(() => sheetData.Hoja1.C1)) === 'sin guardar', e);
  ver('…el inicio lo muestra como «Libro abierto» con ✖ para cerrarlo', e.inicio && await page.evaluate(() => /Libro abierto/.test(document.getElementById('excelHomeBody').textContent) && !!document.querySelector('[data-accion="cerrarLibro"]')), null);
  await page.click('[data-accion="cerrarLibro"]'); await page.waitForTimeout(200);
  e = await estado(page);
  ver('…y al cerrarlo pregunta si se guardan esos cambios', /Guardar los cambios/.test(e.panel), e);
  await boton(page, 'Guardar'); await page.waitForTimeout(700);
  e = await estado(page);
  ver('Guardar en un libro ya guardado no pide nombre y cierra', !e.panel && e.tipo === 'ninguno' && (await dispositivo(page)).filter(n => n === 'Ventas 2026').length === 1, e);

  // ── 4) Menú ⋯ y cinta ──
  ver('El menú ⋯ tiene 💾 Guardar y ✖ Cerrar libro', await page.evaluate(() => !!document.getElementById('btnGuardarLibro') && !!document.getElementById('btnCerrarLibro')), null);
  await escribir(page, 'A1', 'otro');
  await page.evaluate(() => document.getElementById('btnGuardarLibro').click()); await page.waitForTimeout(200);
  e = await estado(page);
  ver('💾 Guardar en un libro nuevo abre «Guardar como»', /Guardar como/.test(e.panel) && /^Libro\d+$/.test(await page.inputValue('#lbNombre')), e);
  await boton(page, 'Cancelar'); await page.waitForTimeout(150);
  await page.evaluate(() => document.getElementById('btnCerrarLibro').click()); await page.waitForTimeout(200);
  await boton(page, 'No guardar'); await page.waitForTimeout(300);
  e = await estado(page);
  ver('✖ Cerrar libro → No guardar: se descarta y queda el inicio', e.tipo === 'ninguno' && e.a1 === '' && e.inicio, e);
  // Borrar del dispositivo
  await page.evaluate(() => { window.confirmarPro = () => Promise.resolve(true); });
  await page.click('[data-devmenu]'); await page.waitForTimeout(200);
  await page.evaluate(() => Array.from(document.querySelectorAll('.lbMenuOp')).find(x => /Mover a la papelera/.test(x.textContent)).click()); await page.waitForTimeout(500);
  ver('⋯ › 🗑 Mover a la papelera lo quita de la lista del dispositivo', (await dispositivo(page)).length === 0, await dispositivo(page));
  ver('Sin errores en la página (libro local)', errores.length === 0, errores);
  await ctx.close();

  // ── 5) El «Libro local» de antes pasa a ser un libro guardado ──
  ({ ctx, page, errores } = await abrirApp(b, () => {
    if (sessionStorage.getItem('ya')) return; sessionStorage.setItem('ya', '1');
    localStorage.clear();
    localStorage.setItem('mcr_sheets_v6', JSON.stringify(['Diario', 'Mayor']));
    localStorage.setItem('mcr_data_v6', JSON.stringify({ Diario: { A1: 'Asiento 1', B1: '500' }, Mayor: { A1: 'Caja' } }));
    localStorage.setItem('mcr_active_v6', 'Diario');
  }));
  e = await estado(page);
  ver('Con un Libro local de antes, queda abierto como «Libro local» con sus datos', e.tipo === 'dispositivo' && e.titulo === 'Libro local' && e.hojas.join() === 'Diario,Mayor', e);
  await page.waitForTimeout(3200);
  ver('…y se guarda solo en el dispositivo para no perderlo', (await dispositivo(page)).includes('Libro local') && await page.evaluate(() => !lbHayCambios()), await dispositivo(page));
  await casa(page); await page.waitForTimeout(300);
  e = await estado(page);
  ver('…se cierra sin preguntar y después se puede volver a abrir', !e.panel && e.tipo === 'ninguno', e);
  await page.click('[data-dev]'); await page.waitForTimeout(700);
  ver('…con todas sus hojas', await page.evaluate(() => sheets.join() + '|' + sheetData.Diario.A1 + '|' + sheetData.Mayor.A1) === 'Diario,Mayor|Asiento 1|Caja', null);
  ver('Sin errores en la página (Libro local de antes)', errores.length === 0, errores);
  await ctx.close();

  // ── 6) Un libro de la nube que quedó abierto no se reabre solo ──
  ({ ctx, page, errores } = await abrirApp(b, () => {
    if (sessionStorage.getItem('ya')) return; sessionStorage.setItem('ya', '1');
    localStorage.clear();
    localStorage.setItem('mcr_data_v6', JSON.stringify({ Hoja1: { A1: 'de la nube' } }));
    localStorage.setItem('mcr_libro_abierto', JSON.stringify({ tipo: 'nube', id: 'm1', nombre: 'Planilla', pendienteNube: false }));
  }));
  e = await estado(page);
  ver('Libro de la nube sin cambios pendientes: al volver a abrir la app queda cerrado', e.tipo === 'ninguno' && e.a1 === '', e);
  await ctx.close();
  ({ ctx, page, errores } = await abrirApp(b, () => {
    if (sessionStorage.getItem('ya')) return; sessionStorage.setItem('ya', '1');
    localStorage.clear();
    localStorage.setItem('mcr_data_v6', JSON.stringify({ Hoja1: { A1: 'sin subir' } }));
    localStorage.setItem('mcr_libro_abierto', JSON.stringify({ tipo: 'nube', id: 'm1', nombre: 'Planilla', pendienteNube: true }));
  }));
  e = await estado(page);
  ver('Con cambios que no se subieron, se conservan como libro sin guardar', e.tipo === 'nuevo' && e.nombre === 'Planilla (cambios sin subir)' && e.a1 === 'sin subir', e);
  await ctx.close();
  await b.close();

  // ── 7) Nube (simulador): cerrar sin preguntar, abrir otro, Guardar como → nube ──
  const { b: b2, A, B, server, id } = await U.preparar();
  let ea = await estado(A.page);
  ver('Nube: crear en ☁️ Mis libros deja el libro abierto como libro de la nube', ea.tipo === 'nube' && ea.titulo === 'Compartida', ea);
  await U.escribir(A, 'D4', 'listo');
  await casa(A.page); await espera(2500);
  ea = await estado(A.page);
  ver('Nube: 🏠 cierra sin preguntar (se guarda solo) y queda el inicio', !ea.panel && ea.tipo === 'ninguno' && ea.inicio && ea.a1 === '', ea);
  ver('…y lo último que se escribió llegó a la nube', U.nube(server, id, 'Hoja1', 'D4') === 'listo', U.nube(server, id, 'Hoja1', 'D4'));
  await A.page.evaluate(id => abrirMatriz(id, 'Compartida'), id); await espera(1500);
  ea = await estado(A.page);
  ver('Nube: volver a abrirlo trae lo guardado', ea.tipo === 'nube' && (await A.page.evaluate(() => sheetData.Hoja1.D4)) === 'listo', ea);
  // Beto: escribe en un libro nuevo y lo guarda en la nube
  await B.page.evaluate(() => lbSalirAlInicio()); await espera(2500);
  await escribir(B.page, 'A1', 'de Beto');
  await B.page.evaluate(() => { lbGuardar(); }); await espera(300);
  ver('Nube: con sesión, «Guardar como» deja elegir la nube', await B.page.evaluate(() => !document.querySelectorAll('input[name="lbDestino"]')[1].disabled), null);
  await B.page.fill('#lbNombre', 'Cuentas de Beto');
  await B.page.evaluate(() => { document.querySelectorAll('input[name="lbDestino"]')[1].checked = true; });
  await boton(B.page, 'Guardar'); await espera(2500);
  const eb = await estado(B.page);
  const nuevo = Object.keys(server).find(k => /^matrices\/[^/]+$/.test(k) && server[k].name === 'Cuentas de Beto');
  ver('Nube: «Guardar como → nube» crea el libro en la nube y lo deja abierto como tal', !!nuevo && eb.tipo === 'nube' && eb.titulo === 'Cuentas de Beto' && !eb.panel, { nuevo, eb });
  ver('…con lo escrito', nuevo && U.nube(server, nuevo.split('/')[1], 'Hoja1', 'A1') === 'de Beto', null);
  // Beto escribe en la nube y abre otro libro de la nube: se cierra sin preguntar
  await B.page.evaluate(id => abrirMatriz(id, 'Compartida'), id); await espera(2500);
  const eb2 = await estado(B.page);
  ver('Nube: abrir otro libro cierra el actual sin preguntar', !eb2.panel && eb2.tipo === 'nube' && eb2.titulo === 'Compartida', eb2);
  // Un libro local con cambios: abrir uno de la nube pregunta primero (ya no lo pisa)
  await B.page.evaluate(() => lbSalirAlInicio()); await espera(2500);
  await escribir(B.page, 'A1', 'local importante');
  await B.page.evaluate(id => abrirMatriz(id, 'Compartida'), id); await espera(500);
  const eb3 = await estado(B.page);
  ver('Abrir un libro de la nube con un libro local sin guardar: pregunta antes', /Guardar los cambios/.test(eb3.panel) && eb3.a1 === 'local importante', eb3);
  await boton(B.page, 'Cancelar'); await espera(300);
  ver('…y Cancelar deja el libro local como estaba', (await estado(B.page)).a1 === 'local importante', null);
  // Cerrar sesión con un libro de la nube abierto lo cierra
  await A.page.evaluate(() => firebase.auth().signOut()); await espera(800);
  ea = await estado(A.page);
  ver('Cerrar sesión con un libro de la nube abierto lo cierra', ea.tipo === 'ninguno' && ea.a1 === '', ea);
  await b2.close();

  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

// Si el navegador pierde lo guardado en localStorage (pasó al volver a abrir un libro de un
// millón de filas), la app recupera el libro con la copia que deja en IndexedDB.
//   node p88-recuperar-arranque.js        HTML=/ruta/app.html node p88-recuperar-arranque.js
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(info)).slice(0, 500))); }
const FILAS = 30000;

async function abrirApp(b) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => {
    if (window.top !== window) return;
    try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {}
    // Cuenta las cargas de la página y, si se pidió, borra localStorage antes de que arranque la app
    try {
      sessionStorage.setItem('__cargas', String((+sessionStorage.getItem('__cargas') || 0) + 1));
      const siempre = +sessionStorage.getItem('__borrarSiempre') || 0;
      if (siempre > 0) sessionStorage.setItem('__borrarSiempre', String(siempre - 1));
      if (sessionStorage.getItem('__borrarLS') === '1' || siempre > 0) {
        sessionStorage.removeItem('__borrarLS');
        localStorage.clear();
        localStorage.setItem('kcn_onboarding_visto', '1');
      }
    } catch (e) {}
  });
  await page.goto('file://' + HTML);
  await esperarLista(page);
  return { ctx, page, errores };
}
// Espera a que la app esté abierta y haya revisado el arranque (puede recargar una vez por el camino)
async function esperarLista(page, extra) {
  const fin = Date.now() + 90000;
  for (;;) {
    try {
      const ok = await page.evaluate(x => document.readyState === 'complete' && typeof buildTable === 'function' && !!document.getElementById('cell_A1') &&
        typeof arrListo !== 'undefined' && arrListo && (typeof x21Cargando === 'undefined' || !Object.keys(x21Cargando).length) &&
        (!x || sheets.indexOf(x) >= 0), extra || null);
      if (ok) break;
    } catch (e) { /* la página se recargó mientras se preguntaba */ }
    if (Date.now() > fin) throw new Error('la app no terminó de abrir');
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(400);
}
const cargas = page => page.evaluate(() => +sessionStorage.getItem('__cargas'));
const estado = page => page.evaluate(() => {
  const g = sheetData.Grande;
  return {
    hojas: sheets.slice(), a1: (sheetData.Hoja1 || {}).A1, libro: libroAbierto && libroAbierto.nombre, tipo: libroAbierto && libroAbierto.tipo,
    grandeUltima: g ? g['A' + 30000] : null, grandeFormula: g ? g.B2 : null, activa: activeSheet
  };
});
async function esperarCopia(page) {
  await page.waitForFunction(() => !x21Guardando && !x21GuardadoTimer, null, { timeout: 60000, polling: 200 });
  // la copia de arranque se escribe 2 s después de guardar
  const fin = Date.now() + 15000;
  while (!(await page.evaluate(() => arrLeerCopia().then(c => !!(c && c.kv && /Grande/.test(c.kv.mcr_sheets_v6 || '') && /Prueba de rescate/.test(c.kv.mcr_libro_abierto || '')))))) {
    if (Date.now() > fin) throw new Error('no se escribió la copia de arranque');
    await page.waitForTimeout(300);
  }
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

  // ── 1) Se pierde localStorage: el libro vuelve completo ──
  const { page, errores } = await abrirApp(b);
  ver('al abrir por primera vez no hay recarga', await cargas(page) === 1, await cargas(page));
  await page.evaluate(n => {
    sheetData.Hoja1 = sheetData.Hoja1 || {}; sheetData.Hoja1.A1 = 'hola';
    sheets.push('Grande'); const g = sheetData.Grande = {};
    for (let r = 1; r <= n; r++) { g['A' + r] = r; g['B' + r] = '=A' + r + '*2'; }
    libroAbierto = lbLibroNuevo('Prueba de rescate', ''); lbGuardarMeta();
    activeSheet = 'Grande';
    x21Revisar(); autoSave(); buildTable();
  }, FILAS);
  ver('la hoja de ' + FILAS + ' filas se guarda aparte (IndexedDB)', await page.evaluate(() => !!x21Hojas.Grande), null);
  await esperarCopia(page);
  const antes = await estado(page);
  await page.evaluate(() => sessionStorage.setItem('__borrarLS', '1'));
  await page.reload();
  await esperarLista(page, 'Grande');
  const despues = await estado(page);
  ver('se recuperan las hojas', JSON.stringify(despues.hojas) === JSON.stringify(antes.hojas), [antes.hojas, despues.hojas]);
  ver('se recupera una hoja chica', despues.a1 === 'hola', despues.a1);
  ver('se recupera la hoja grande (última fila y fórmulas)', despues.grandeUltima == FILAS && despues.grandeFormula === '=A2*2', [despues.grandeUltima, despues.grandeFormula]);
  ver('se recupera el libro abierto', despues.libro === 'Prueba de rescate' && despues.tipo === antes.tipo, [despues.libro, despues.tipo]);
  ver('se recupera la hoja activa', despues.activa === 'Grande', despues.activa);
  ver('se recargó una sola vez para recuperar', await cargas(page) === 3, await cargas(page));

  // ── 2) Se pierde otra vez enseguida: se recupera de nuevo ──
  await page.evaluate(() => sessionStorage.setItem('__borrarLS', '1'));
  await page.reload();
  await esperarLista(page, 'Grande');
  const otra = await estado(page);
  ver('si se pierde otra vez, se recupera de nuevo', await cargas(page) === 5 && otra.a1 === 'hola' && otra.libro === 'Prueba de rescate', [await cargas(page), otra.a1, otra.libro]);

  // ── 3) El navegador lo pierde en cada apertura: no recarga sin fin, y la hoja grande igual se rescata ──
  await page.evaluate(() => sessionStorage.setItem('__borrarSiempre', '6'));
  await page.reload();
  await esperarLista(page, 'Grande');
  await page.waitForTimeout(1500);
  const siempre = await estado(page), nSiempre = await cargas(page);
  ver('no recarga sin fin (a lo sumo 2 intentos seguidos)', nSiempre === 8, nSiempre);
  ver('sin lista de hojas, la hoja grande se rescata de IndexedDB', siempre.hojas.indexOf('Grande') >= 0 && siempre.grandeUltima == FILAS, [siempre.hojas, siempre.grandeUltima]);
  await page.evaluate(() => sessionStorage.removeItem('__borrarSiempre'));
  ver('errores de la página', errores.length === 0, errores.slice(0, 5));

  // ── 4) Navegador sin nada guardado: abre normal, sin recargar ──
  const nuevo = await abrirApp(b);
  const e3 = await estado(nuevo.page);
  ver('sin nada guardado abre en blanco sin recargar', await cargas(nuevo.page) === 1 && e3.hojas.indexOf('Grande') < 0, [await cargas(nuevo.page), e3.hojas]);
  await nuevo.page.waitForTimeout(2500);
  ver('sin nada guardado sigue sin recargar', await cargas(nuevo.page) === 1, await cargas(nuevo.page));
  ver('errores de la página (navegador nuevo)', nuevo.errores.length === 0, nuevo.errores.slice(0, 5));

  console.log('FALLOS', fallos);
  await b.close();
})().catch(e => { console.log('FALLA excepción', e.message); console.log('FALLOS', fallos + 1); process.exit(1); });

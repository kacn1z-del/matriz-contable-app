// Formatos de hojas grandes (EXCEL 36): deshacer solo lo anotado y guardarlos en IndexedDB.
//   node p84-formatos-grandes.js            (usa la app de assets/)
//   HTML=/ruta/app.html FILAS=30000 node p84-formatos-grandes.js
const { chromium } = require('playwright');
const HTML = process.env.HTML || require('path').resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const FILAS = +process.env.FILAS || 30000;
let fallos = 0;
function ver(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → obtuve ' + JSON.stringify(obtenido).slice(0, 300) + ', esperaba ' + JSON.stringify(esperado).slice(0, 300)));
}
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  async function abrir(recargar) {
    if (recargar) await page.reload(); else await page.goto('file://' + HTML);
    await page.waitForFunction(() => typeof snapshot === 'function' && typeof x26 === 'object' && typeof x36Rec === 'function', null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')));
    await page.evaluate(() => {
      window.__orden = function (v) { if (v && typeof v === 'object') { if (Array.isArray(v)) return v.map(__orden); var o = {}; Object.keys(v).sort().forEach(function (k) { if (v[k] !== undefined) o[k] = __orden(v[k]); }); return o; } return v; };
      window.__fmt = function (h) { return JSON.stringify(__orden(sheetFormats[h] || {})); };
      window.__paso = function (f) { snapshot(); f(); buildTable(); autoSave(); };
    });
  }
  const esperarOcio = () => page.waitForTimeout(500);
  // Espera a que termine de cargar y de guardar en IndexedDB
  const esperarGuardado = () => page.waitForFunction(() => !x36Guardando && !x36Prog && !Object.keys(x36Cargando).length, null, { timeout: 60000, polling: 100 }).then(() => page.waitForTimeout(300));
  const huella = (h) => page.evaluate((h) => { var s = __fmt(h), n = 0; for (var i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) | 0; return { largo: s.length, n: n }; }, h);
  await abrir(false);

  // 1) Una hoja grande con fecha en toda la columna A y negrita en B cada 7 filas
  await page.evaluate((N) => {
    var d = {}, f = {};
    d.A1 = 'Fecha'; d.B1 = 'Monto';
    for (var r = 2; r <= N + 1; r++) { d['A' + r] = String(45000 + r); d['B' + r] = String(r * 3); f['A' + r] = { fechaZ: 'dd/mm/yyyy', numFormat: { type: 'custom', codigo: 'dd/mm/yyyy' } }; if (r % 7 === 0) f['B' + r] = { bold: true }; }
    sheets.push('Grande'); sheetData.Grande = d; sheetFormats.Grande = f;
    activeSheet = 'Grande'; buildTable(); snapshot(); autoSave();
  }, FILAS);
  await esperarOcio(); await page.evaluate(() => { snapshot(); autoSave(); }); await esperarOcio();
  ver('la hoja grande lleva sus formatos anotados (Proxy)', await page.evaluate(() => !!x36Rec(sheetFormats.Grande)), true);
  await esperarGuardado();
  const ls = await page.evaluate(() => { var s = localStorage.getItem('mcr_formats_v6') || ''; return { largo: s.length, marca: JSON.parse(s).__x36idb__ }; });
  ver('localStorage guarda solo la marca de la hoja grande', [ls.largo < 5000, ls.marca], [true, ['Grande']]);
  const f0 = await page.evaluate(() => __fmt('Grande'));

  // 2) Cambios de formato de todo tipo, cada uno su paso
  await page.evaluate(() => {
    __paso(function () { sheetFormats.Grande.A5.bold = true; });                    // por dentro (lo leído se anota)
    __paso(function () { sheetFormats.Grande.C7 = { italic: true }; });              // celda nueva
    __paso(function () { delete sheetFormats.Grande.A9; });                          // borrar
    __paso(function () { var f = sheetFormats.Grande.B14; f.bold = false; f.color = '#ff0000'; });
    __paso(function () { Object.assign(sheetFormats.Grande, { D2: { bg: '#00ff00' }, D3: { bg: '#0000ff' } }); });
  });
  await esperarOcio();
  const f5 = await page.evaluate(() => __fmt('Grande'));
  ver('los cambios quedaron', await page.evaluate(() => [sheetFormats.Grande.A5.bold, sheetFormats.Grande.C7.italic, sheetFormats.Grande.A9 === undefined, sheetFormats.Grande.B14.color, sheetFormats.Grande.D3.bg]), [true, true, true, '#ff0000', '#0000ff']);
  const pasos = await page.evaluate(() => undoStack.length);
  for (let i = 0; i < 5; i++) await page.evaluate(() => undo());
  ver('deshacer los 5 pasos deja los formatos como al principio', (await page.evaluate(() => __fmt('Grande'))) === f0, true);
  for (let i = 0; i < 5; i++) await page.evaluate(() => redo());
  ver('rehacerlos deja todo como después de los cambios', (await page.evaluate(() => __fmt('Grande'))) === f5, true);
  ver('cada cambio fue un paso', pasos >= 5, true);
  // Cada paso guarda solo la celda que cambió (no el millón)
  ver('el último paso anota solo sus 2 celdas', await page.evaluate(() => { var p = undoStack[undoStack.length - 1]; return p.e.filter(function (e) { return e.r[0] === 'sheetFormats'; }).map(function (e) { return e.r[2]; }).sort(); }), ['D2', 'D3']);

  // 3) Una hoja grande que se arma de nuevo (como al insertar filas) sigue anotándose
  await page.evaluate(() => __paso(function () { var o = {}, t = x36Plano(sheetFormats.Grande); for (var k in t) o[k] = t[k]; o.E1 = { bold: true }; sheetFormats.Grande = o; }));
  await esperarOcio();
  ver('al armarla de nuevo vuelve a anotarse', await page.evaluate(() => !!x36Rec(sheetFormats.Grande) && sheetFormats.Grande.E1.bold), true);
  await page.evaluate(() => undo());
  ver('y deshacer quita E1', await page.evaluate(() => sheetFormats.Grande.E1 === undefined), true);
  await page.evaluate(() => redo());
  const fAntes = await page.evaluate(() => __fmt('Grande'));

  // 4) Volver a abrir: los formatos de la hoja grande se traen de IndexedDB
  await esperarGuardado();
  await abrir(true);
  await esperarGuardado();
  // (antes de leerlos por la hoja: leer una celda le da su propia copia)
  ver('al abrir, las fechas comparten un solo formato', await page.evaluate(() => { var t = x36Plano(sheetFormats.Grande); return [t.A100 === t.A101, x36Compartidos.has(t.A100), x36Compartidos.has(t.A101), t.A100 === t.A102]; }), [true, true, true, true]);
  ver('al volver a abrir están todos los formatos (con los cambios)', (await page.evaluate(() => __fmt('Grande'))) === fAntes, true);
  ver('y siguen anotándose', await page.evaluate(() => !!x36Rec(sheetFormats.Grande)), true);
  ver('volver a abrir no deja pasos para deshacer', await page.evaluate(() => undoStack.length), 0);
  // Al abrir, los formatos iguales quedan compartidos (menos memoria); cambiar una celda no cambia las otras
  ver('cambiar una celda no cambia las que compartían su formato', await page.evaluate(() => {
    // (la sombra de deshacer de la hoja grande es una marca: no copia el millón de formatos)
    var orig = x36Plano(sheetFormats.Grande).A101;
    __paso(function () { sheetFormats.Grande.A100.bold = true; });
    x26Cerrar(true); var marca = x26EsMarca(x26.S.sheetFormats.Grande);
    var r = [marca, sheetFormats.Grande.A100.bold, sheetFormats.Grande.A101.bold, orig.bold, undoStack[undoStack.length - 1].e.length];
    undo(); r.push(sheetFormats.Grande.A100.bold, sheetFormats.Grande.A101.bold); redo(); r.push(sheetFormats.Grande.A100.bold); undo();
    return r;
  }), [true, true, undefined, undefined, 1, undefined, undefined, true]);
  // Un cambio después de abrir se guarda (solo su pedazo) y se puede deshacer
  await page.evaluate(() => { activeSheet = 'Grande'; buildTable(); __paso(function () { sheetFormats.Grande.A20000 = { bold: true }; }); });
  await esperarOcio(); await esperarGuardado();
  ver('el cambio de después de abrir se puede deshacer', await page.evaluate(() => { undo(); var a = sheetFormats.Grande.A20000; redo(); return [JSON.stringify(a), sheetFormats.Grande.A20000.bold]; }), [JSON.stringify({ fechaZ: 'dd/mm/yyyy', numFormat: { type: 'custom', codigo: 'dd/mm/yyyy' } }), true]);
  await esperarOcio(); await esperarGuardado();
  const fDesp = await huella('Grande');
  await abrir(true); await esperarGuardado();
  ver('ese cambio también quedó guardado', [await huella('Grande'), await page.evaluate(() => sheetFormats.Grande.A20000.bold)], [fDesp, true]);

  // 5) Cambiarle el nombre a la hoja: se guarda con el nombre nuevo y se borra lo viejo
  await page.evaluate(() => {
    var i = sheets.indexOf('Grande'); sheets[i] = 'Diario2';
    sheetData.Diario2 = sheetData.Grande; delete sheetData.Grande;
    sheetFormats.Diario2 = sheetFormats.Grande; delete sheetFormats.Grande;
    activeSheet = 'Diario2'; buildTable(); autoSave();
  });
  await esperarOcio(); await esperarGuardado();
  const claves = () => page.evaluate(() => x36Tx('readonly', function (st) { return st.getAllKeys(); }).then(function (k) { var hs = {}; k.forEach(function (x) { hs[x36HojaDeClave(x).h] = 1; }); return Object.keys(hs).sort(); }));
  ver('IndexedDB tiene solo la hoja con el nombre nuevo', await claves(), ['Diario2']);
  const fRen = await huella('Diario2');
  await abrir(true); await esperarGuardado();
  ver('al volver a abrir, la hoja renombrada tiene sus formatos', await huella('Diario2'), fRen);

  // 6) Si la hoja deja de ser grande, sus formatos vuelven a localStorage y se borran de IndexedDB
  await page.evaluate(() => { sheetFormats.Diario2 = { A1: { bold: true } }; autoSave(); });
  await esperarOcio(); await esperarGuardado();
  ver('ya no queda nada en IndexedDB', await claves(), []);
  await abrir(true); await esperarGuardado();
  ver('y al abrir trae el formato chico', await page.evaluate(() => JSON.stringify(sheetFormats.Diario2)), JSON.stringify({ A1: { bold: true } }));

  ver('errores de la página', errores, []);
  console.log('FALLOS ' + fallos);
  await b.close();
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

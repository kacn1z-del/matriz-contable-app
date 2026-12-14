// Deshacer entre dos personas: cada uno deshace lo suyo y el historial no se pierde
const U = require('./util.js');
const col = (P, c, n) => P.page.evaluate(([c, n]) => { var o = []; for (var i = 1; i <= n; i++) { var v = (sheetData.Hoja1 || {})[c + i]; o.push(v === undefined ? '' : v); } return o; }, [c, n]);
const paso = (P, fn) => P.page.evaluate('snapshot(); (' + fn.toString() + ')(); buildTable(); autoSave();');
(async () => {
  const { b, A, B, server, id } = await U.preparar();
  const pasos = P => P.page.evaluate(() => undoStack.filter(function (p) { return !x26Vacio(p); }).length);

  // 1) Deshacer lo mío no toca lo que escribió otra persona después
  await U.escribir(A, 'A1', 'ana');
  await U.espera(2500);
  await U.escribir(B, 'B1', 'beto');
  await U.espera(3500);
  await A.page.evaluate(() => undo());
  await U.espera(3500);
  U.ver('lo mío: A1 se deshizo en los dos', [await U.valor(A, 'Hoja1', 'A1'), await U.valor(B, 'Hoja1', 'A1')], ['', '']);
  U.ver('lo mío: B1 de Beto sigue en los dos', [await U.valor(A, 'Hoja1', 'B1'), await U.valor(B, 'Hoja1', 'B1')], ['beto', 'beto']);

  // 2) Si otra persona cambió la misma celda después, deshacer la respeta
  await U.escribir(A, 'C1', 'ana1');
  await U.espera(3000);
  await U.escribir(B, 'C1', 'beto1');
  await U.espera(3500);
  await A.page.evaluate(() => undo());
  await U.espera(3000);
  U.ver('misma celda: queda lo de Beto', [await U.valor(A, 'Hoja1', 'C1'), await U.valor(B, 'Hoja1', 'C1'), U.nube(server, id, 'Hoja1', 'C1')], ['beto1', 'beto1', 'beto1']);

  // 3) Beto inserta una fila: el historial de Ana no se borra y se corre con la hoja
  await paso(A, () => { sheetData.Hoja1.D4 = 'primero'; });
  await U.espera(800);
  await paso(A, () => { sheetData.Hoja1.D5 = 'segundo'; });
  await U.espera(3500);
  const antesFila = await pasos(A);
  await B.page.evaluate(() => insertarFilaEn(0));
  await U.espera(4000);
  U.ver('fila de otro: Ana conserva sus pasos', await pasos(A), antesFila);
  U.ver('fila de otro: lo de Ana bajó una fila', [await U.valor(A, 'Hoja1', 'D5'), await U.valor(A, 'Hoja1', 'D6')], ['primero', 'segundo']);
  await A.page.evaluate(() => undo());
  await U.espera(3500);
  U.ver('fila de otro: deshacer quita "segundo" de su lugar nuevo (D6)', [await U.valor(A, 'Hoja1', 'D6'), await U.valor(B, 'Hoja1', 'D6')], ['', '']);
  U.ver('fila de otro: "primero" sigue en D5', await U.valor(B, 'Hoja1', 'D5'), 'primero');
  await A.page.evaluate(() => undo());
  await U.espera(3500);
  U.ver('fila de otro: otro deshacer quita "primero"', [await U.valor(A, 'Hoja1', 'D5'), await U.valor(B, 'Hoja1', 'D5')], ['', '']);
  U.ver('fila de otro: todos iguales', await U.iguales(A, B, server, id), true);

  // 4) Ana elimina una fila, Beto escribe más abajo, Ana deshace: la fila vuelve con sus datos
  await paso(A, () => { ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].forEach(function (v, i) { sheetData.Hoja1['F' + (i + 1)] = v; }); sheetData.Hoja1.G1 = '=F3&"!"'; });
  await U.espera(3500);
  await A.page.evaluate(() => ejecutarEstructura('del_fila', 2, 1));      // borra la fila 3 (a3)
  await U.espera(3500);
  U.ver('eliminar: Beto ve la fila borrada', await col(B, 'F', 6), ['a1', 'a2', 'a4', 'a5', 'a6', '']);
  await U.escribir(B, 'H5', 'beto en a6');                               // la fila de "a6" (era la 6)
  await U.espera(3500);
  await A.page.evaluate(() => undo());
  await U.espera(4500);
  U.ver('eliminar: deshacer trae la fila con "a3" (Ana)', await col(A, 'F', 6), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
  U.ver('eliminar: y en Beto', await col(B, 'F', 6), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
  U.ver('eliminar: lo de Beto quedó junto a "a6"', [await U.valor(A, 'Hoja1', 'H6'), await U.valor(B, 'Hoja1', 'H6')], ['beto en a6', 'beto en a6']);
  U.ver('eliminar: la fórmula que apuntaba a la fila vuelve', await U.valor(B, 'Hoja1', 'G1'), '=F3&"!"');
  U.ver('eliminar: todos iguales', await U.iguales(A, B, server, id), true);

  // 5) Ana inserta una fila, Beto escribe más abajo, Ana deshace: la fila se va y lo de Beto sube
  await A.page.evaluate(() => insertarFilaEn(1));                         // fila nueva antes de la 2
  await U.espera(3500);
  await U.escribir(B, 'I7', 'beto en a6');                               // "a6" ahora está en la 7
  await U.espera(3500);
  await A.page.evaluate(() => undo());
  await U.espera(4500);
  U.ver('insertar: la fila nueva se fue', await col(B, 'F', 6), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
  U.ver('insertar: lo de Beto subió con "a6"', [await U.valor(A, 'Hoja1', 'I6'), await U.valor(B, 'Hoja1', 'I6')], ['beto en a6', 'beto en a6']);
  U.ver('insertar: todos iguales', await U.iguales(A, B, server, id), true);

  // 6) Rehacer después de que el otro cambió algo
  await A.page.evaluate(() => redo());
  await U.espera(4500);
  U.ver('rehacer: la fila vuelve a insertarse', await col(B, 'F', 7), ['a1', '', 'a2', 'a3', 'a4', 'a5', 'a6']);
  U.ver('rehacer: todos iguales', await U.iguales(A, B, server, id), true);

  console.log('errores A', A.errores.filter(e => !/ERR_FAILED|ERR_INTERNET/.test(e)).slice(0, 5), 'B', B.errores.filter(e => !/ERR_FAILED|ERR_INTERNET/.test(e)).slice(0, 5));
  console.log('FALLOS', U.fallos());
  await b.close();
})();

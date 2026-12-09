// Fase 2: insertar y eliminar filas/columnas viajan como operación
const U = require('./util.js');
const columna = (P, col, n) => P.page.evaluate(([c, n]) => { var o = []; for (var i = 1; i <= n; i++) { var v = (sheetData.Hoja1 || {})[c + i]; o.push(v === undefined ? '' : v); } return o; }, [col, n]);
const ponerColumna = (P, col, vals) => P.page.evaluate(([c, vals]) => { snapshot(); vals.forEach(function (v, i) { if (v === '') delete sheetData.Hoja1[c + (i + 1)]; else sheetData.Hoja1[c + (i + 1)] = v; }); buildTable(); autoSave(); }, [col, vals]);
const ir = (P, celda) => P.page.evaluate(c => { var el = document.getElementById('cell_' + c); if (el) { el.focus(); el.blur(); } document.getElementById('cellRef').textContent = c; }, celda);
(async () => {
  const { b, A, B, server, id } = await U.preparar();
  const estado = P => P.page.evaluate(() => ({ v: nubeEst.v, pend: nubeEst.pend.length }));

  // 1) Ana inserta una fila: Beto la ve, con fórmulas y comentarios corridos
  await ponerColumna(A, 'A', ['1', '2', '3', '4', '5']);
  await A.page.evaluate(() => { sheetData.Hoja1.B6 = '=SUMA(A1:A5)'; sheetNotes.Hoja1 = { A5: 'nota del 5' }; autoSave(); });
  await U.espera(3000);
  await A.page.evaluate(() => insertarFilaEn(2));          // antes de la fila 3
  await U.espera(3500);
  U.ver('insertar: Beto ve la columna corrida', await columna(B, 'A', 6), ['1', '2', '', '3', '4', '5']);
  U.ver('insertar: fórmula reacomodada en Beto', await U.valor(B, 'Hoja1', 'B7'), '=SUMA(A1:A6)');
  U.ver('insertar: comentario corrido en Beto', await B.page.evaluate(() => (sheetNotes.Hoja1 || {}).A6 || null), 'nota del 5');
  U.ver('insertar: versión 1 en los dos', [await estado(A), await estado(B)], [{ v: 1, pend: 0 }, { v: 1, pend: 0 }]);
  U.ver('insertar: todos iguales', await U.iguales(A, B, server, id), true);

  // 2) Beto escribe sin haber visto la inserción (sin conexión): su celda cae en la fila correcta
  await B.offline(true);
  await U.escribir(B, 'C4', 'beto en el 3');               // la fila del "3" (para Beto todavía es la 4)
  await A.page.evaluate(() => insertarFilaEn(0));          // Ana inserta arriba de todo
  await U.espera(3000);
  await B.offline(false); await U.espera(7000);
  U.ver('escritura vieja: C5 (fila del 3) en Ana', await U.valor(A, 'Hoja1', 'C5'), 'beto en el 3');
  U.ver('escritura vieja: Beto también en C5', await U.valor(B, 'Hoja1', 'C5'), 'beto en el 3');
  U.ver('escritura vieja: nadie en C4', [await U.valor(A, 'Hoja1', 'C4'), await U.valor(B, 'Hoja1', 'C4'), U.nube(server, id, 'Hoja1', 'C4')], ['', '', '']);
  U.ver('escritura vieja: columna A igual', await columna(B, 'A', 7), ['', '1', '2', '', '3', '4', '5']);
  U.ver('escritura vieja: todos iguales', await U.iguales(A, B, server, id), true);

  // 3) Los dos cambian filas a la vez: Ana inserta, Beto elimina (sin verse)
  await ponerColumna(A, 'D', ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8']);
  await U.espera(3500);
  await B.offline(true);
  await B.page.evaluate(() => { ejecutarEstructura('del_fila', 4, 1); });   // Beto borra la fila 5 (r5)
  await A.page.evaluate(() => { ejecutarEstructura('ins_fila', 1, 1); });   // Ana inserta antes de la fila 2
  await U.espera(3000);
  await B.offline(false); await U.espera(8000);
  const esperado = ['r1', '', 'r2', 'r3', 'r4', 'r6', 'r7', 'r8', ''];
  U.ver('a la vez: Ana', await columna(A, 'D', 9), esperado);
  U.ver('a la vez: Beto', await columna(B, 'D', 9), esperado);
  U.ver('a la vez: misma versión', (await estado(A)).v === (await estado(B)).v && (await estado(A)).pend === 0 && (await estado(B)).pend === 0, true);
  U.ver('a la vez: todos iguales', await U.iguales(A, B, server, id), true);

  // 4) Eliminar una columna: las fórmulas de la otra persona apuntan a la celda correcta
  await A.page.evaluate(() => { sheetData.Hoja1.F1 = '7'; sheetData.Hoja1.G1 = '=F1*2'; autoSave(); });
  await U.espera(3000);
  await A.page.evaluate(() => { ejecutarEstructura('del_col', 4, 1); });     // borra la E
  await U.espera(3500);
  U.ver('columna: Beto tiene la fórmula en F1 apuntando a E1', await U.valor(B, 'Hoja1', 'F1'), '=E1*2');
  U.ver('columna: Beto tiene el 7 en E1', await U.valor(B, 'Hoja1', 'E1'), '7');
  U.ver('columna: todos iguales', await U.iguales(A, B, server, id), true);

  // 5) Deshacer una inserción: a Beto le llega como eliminación
  const antes = await columna(B, 'D', 9);
  await A.page.evaluate(() => insertarFilaEn(3));
  await U.espera(3500);
  U.ver('deshacer: Beto vio la fila nueva', (await columna(B, 'D', 10))[3], '');
  await A.page.evaluate(() => undo());
  await U.espera(4000);
  U.ver('deshacer: Beto vuelve a como estaba', await columna(B, 'D', 9), antes);
  U.ver('deshacer: todos iguales', await U.iguales(A, B, server, id), true);

  // 6) Beto escribe (sin conexión) en una fila que Ana elimina: no queda en ningún lado
  await B.offline(true);
  await U.escribir(B, 'H6', 'se va');
  await A.page.evaluate(() => { ejecutarEstructura('del_fila', 5, 1); });   // borra la fila 6
  await U.espera(3000);
  await B.offline(false); await U.espera(7000);
  U.ver('fila borrada: H6 no quedó en Ana', await U.valor(A, 'Hoja1', 'H6'), '');
  U.ver('fila borrada: tampoco en H5 ni H7', [await U.valor(A, 'Hoja1', 'H5'), await U.valor(A, 'Hoja1', 'H7')], ['', '']);
  U.ver('fila borrada: todos iguales', await U.iguales(A, B, server, id), true);

  // 7) Eliminar fila desde el botón de siempre también viaja (antes no movía fórmulas)
  await A.page.evaluate(() => { sheetData.Hoja1.J10 = '5'; sheetData.Hoja1.J11 = '=J10+1'; autoSave(); });
  await U.espera(3000);
  await A.page.evaluate(() => { document.getElementById('cellRef').textContent = 'A2'; document.getElementById('btnDelRow').click(); });
  await U.espera(400);
  await A.page.evaluate(() => { var b = Array.from(document.querySelectorAll('button')).find(x => /^(Sí|Aceptar|Eliminar|OK)/i.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); });
  await U.espera(3500);
  U.ver('botón eliminar fila: Beto tiene J10 = =J9+1', await U.valor(B, 'Hoja1', 'J10'), '=J9+1');
  U.ver('botón eliminar fila: todos iguales', await U.iguales(A, B, server, id), true);

  // 8) Insertar una fila y escribir en ella enseguida (antes de que Beto se ponga al día)
  await A.page.evaluate(() => { sheetData.Hoja1.K1 = 'k1'; sheetData.Hoja1.K2 = 'k2'; sheetData.Hoja1.K3 = 'k3'; autoSave(); });
  await U.espera(3500);
  await A.page.evaluate(() => { insertarFilaEn(1); snapshot(); sheetData.Hoja1.K2 = 'nueva'; buildTable(); autoSave(); });
  await U.espera(5000);
  U.ver('fila nueva escrita enseguida: Beto la ve', [await U.valor(B, 'Hoja1', 'K1'), await U.valor(B, 'Hoja1', 'K2'), await U.valor(B, 'Hoja1', 'K3'), await U.valor(B, 'Hoja1', 'K4')], ['k1', 'nueva', 'k2', 'k3']);
  U.ver('fila nueva escrita enseguida: todos iguales', await U.iguales(A, B, server, id), true);

  console.log('   registro en la nube:', JSON.stringify(((server['matrices/' + id] || {}).estructura || {}).ops?.map(o => o.v + ':' + o.eje + o.desde + (o.n > 0 ? '+' : '') + o.n + ' ' + String(o.autor).split('@')[0])));
  console.log('errores A', A.errores.slice(0, 5), 'B', B.errores.filter(e => !/ERR_FAILED|ERR_INTERNET/.test(e)).slice(0, 5));
  console.log('FALLOS', U.fallos());
  await b.close();
})();

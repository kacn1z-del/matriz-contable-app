// Comportamiento básico y los errores encontrados en la revisión
const U = require('./util.js');
(async () => {
  const { b, A, B, server, id } = await U.preparar();
  console.log('matriz', id, 'hojas A', await A.page.evaluate(() => sheets.join(',')), 'hojas B', await B.page.evaluate(() => sheets.join(',')));
  // 1) Celdas distintas
  await U.escribir(A, 'A1', 'hola'); await U.escribir(B, 'B1', 'chao');
  await U.espera(3500);
  U.ver('A ve B1', await U.valor(A, 'Hoja1', 'B1'), 'chao');
  U.ver('B ve A1', await U.valor(B, 'Hoja1', 'A1'), 'hola');
  // 2) Beto está en Hoja2 escribiendo; Ana cambia algo del documento principal: ¿se le recarga?
  await B.page.evaluate(() => (activeSheet = 'Hoja2', buildTable()));
  await B.page.click('#cell_C3'); await B.page.keyboard.type('a medias');
  await A.page.evaluate(() => { nube.ultimoPrincipal = 0; });
  await U.escribir(A, 'A2', 'x');
  await U.espera(3500);
  U.ver('Beto sigue en Hoja2', await B.page.evaluate(() => activeSheet), 'Hoja2');
  U.ver('Beto no perdió lo que escribía', await B.page.evaluate(() => document.activeElement && document.activeElement.id), 'cell_C3');
  await B.page.keyboard.press('Enter'); await U.espera(3500);
  U.ver('C3 de Beto llega a la nube', U.nube(server, id, 'Hoja2', 'C3'), 'a medias');
  // 3) Pegar + escribir en el mismo segundo: ¿sube lo pegado?
  await A.page.evaluate(() => { snapshot(); sheetData.Hoja1.D1 = 'p1'; sheetData.Hoja1.D2 = 'p2'; buildTable(); autoSave(); });
  await U.escribir(A, 'E1', 'e');
  await U.espera(3500);
  U.ver('lo "pegado" D1 llega a la nube', U.nube(server, id, 'Hoja1', 'D1'), 'p1');
  U.ver('Beto ve D2', await U.valor(B, 'Hoja1', 'D2'), 'p2');
  // 4) Ana pega (hoja entera) mientras Beto escribe otra celda de la misma hoja
  await B.page.evaluate(() => (activeSheet = 'Hoja1', buildTable()));
  await A.page.evaluate(() => { snapshot(); for (var i = 1; i <= 30; i++) sheetData.Hoja1['F' + i] = 'f' + i; buildTable(); autoSave(); });
  await U.escribir(B, 'G1', 'beto');
  await U.espera(4000);
  U.ver('G1 de Beto sigue en la nube', U.nube(server, id, 'Hoja1', 'G1'), 'beto');
  U.ver('Ana ve G1', await U.valor(A, 'Hoja1', 'G1'), 'beto');
  U.ver('Beto ve F30', await U.valor(B, 'Hoja1', 'F30'), 'f30');
  // 5) Formato solo
  await A.page.evaluate(() => { snapshot(); sheetFormats.Hoja1.A1 = { bold: true }; buildTable(); autoSave(); });
  await U.espera(3500);
  U.ver('formato llega a la nube', U.nubeFmt(server, id, 'Hoja1', 'A1'), { bold: true });
  U.ver('Beto ve el formato', await B.page.evaluate(() => sheetFormats.Hoja1.A1 || null), { bold: true });
  console.log('errores A', A.errores.slice(0, 5), 'B', B.errores.slice(0, 5));
  console.log('FALLOS', U.fallos());
  await b.close();
})();

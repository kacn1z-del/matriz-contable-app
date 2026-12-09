// Fase 2: el documento principal se guarda y se junta por partes
// (comentarios, anchos de columna, nombres de rango, hojas) en vez de "gana el último"
const U = require('./util.js');
const leer = (P, expr) => P.page.evaluate(e => { try { return JSON.parse(JSON.stringify(eval(e))); } catch (x) { return 'error ' + x.message; } }, expr);
const hacer = (P, fn) => P.page.evaluate('(' + fn.toString() + ')(); autoSave();');
(async () => {
  const { b, A, B, server, id } = await U.preparar();
  const nubeDoc = () => server['matrices/' + id] || {};

  // 1) Comentarios en celdas distintas, a la vez (Beto sin conexión)
  await B.offline(true);
  await hacer(A, () => { sheetNotes.Hoja1 = sheetNotes.Hoja1 || {}; sheetNotes.Hoja1.A1 = 'de Ana'; });
  await hacer(B, () => { sheetNotes.Hoja1 = sheetNotes.Hoja1 || {}; sheetNotes.Hoja1.B2 = 'de Beto'; });
  await U.espera(2500);
  await B.offline(false); await U.espera(6000);
  const notas = { A1: 'de Ana', B2: 'de Beto' };
  const orden = o => Object.keys(o || {}).sort().reduce((x, k) => (x[k] = o[k], x), {});
  U.ver('comentarios: Ana tiene los dos', orden(await leer(A, 'sheetNotes.Hoja1')), notas);
  U.ver('comentarios: Beto tiene los dos', orden(await leer(B, 'sheetNotes.Hoja1')), notas);
  U.ver('comentarios: la nube tiene los dos', orden((nubeDoc().sheetNotes || {}).Hoja1), notas);

  // 2) Anchos de columna distintos, los dos conectados y casi al mismo tiempo
  await Promise.all([
    hacer(A, () => { colWidths.Hoja1 = colWidths.Hoja1 || {}; colWidths.Hoja1['0'] = 150; }),
    hacer(B, () => { colWidths.Hoja1 = colWidths.Hoja1 || {}; colWidths.Hoja1['2'] = 220; })
  ]);
  await U.espera(6000);
  const anchos = P => leer(P, '[colWidths.Hoja1["0"], colWidths.Hoja1["2"]]');
  U.ver('anchos: Ana', await anchos(A), [150, 220]);
  U.ver('anchos: Beto', await anchos(B), [150, 220]);
  U.ver('anchos: nube', [((nubeDoc().colWidths || {}).Hoja1 || {})['0'], ((nubeDoc().colWidths || {}).Hoja1 || {})['2']], [150, 220]);

  // 3) Nombres de rango distintos (Beto sin conexión)
  await B.offline(true);
  await hacer(A, () => { rangosNombrados.ventas = { ref: 'Hoja1!A1:A5' }; });
  await hacer(B, () => { rangosNombrados.costos = { ref: 'Hoja1!B1:B5' }; });
  await U.espera(2500);
  await B.offline(false); await U.espera(6000);
  const nombres = P => leer(P, 'Object.keys(rangosNombrados).sort()');
  U.ver('nombres: Ana tiene los dos', await nombres(A), ['costos', 'ventas']);
  U.ver('nombres: Beto tiene los dos', await nombres(B), ['costos', 'ventas']);
  U.ver('nombres: nube', Object.keys(nubeDoc().rangosNombrados || {}).sort(), ['costos', 'ventas']);

  // 4) Cada uno agrega una hoja a la vez: quedan las dos
  const iniciales = await leer(A, 'sheets.slice()');
  await B.offline(true);
  await hacer(A, () => { crearHojaParaImportar('Gastos'); });
  await hacer(B, () => { crearHojaParaImportar('Ingresos'); });
  await U.espera(2500);
  await B.offline(false); await U.espera(7000);
  const hojas = P => leer(P, 'sheets.slice().sort()');
  const todas = iniciales.concat(['Gastos', 'Ingresos']).sort();
  U.ver('hojas: Ana y Beto en el mismo orden', await leer(A, 'sheets'), await leer(B, 'sheets'));
  U.ver('hojas: Ana tiene todas', await hojas(A), todas);
  U.ver('hojas: Beto tiene todas', await hojas(B), todas);
  U.ver('hojas: nube', (nubeDoc().sheets || []).slice().sort(), todas);
  // Y se puede escribir en la hoja que creó el otro
  await A.page.evaluate(() => { sheetData.Ingresos = sheetData.Ingresos || {}; sheetData.Ingresos.A1 = 'Ana en la hoja de Beto'; autoSave(); });
  await U.espera(4000);
  U.ver('hojas: Beto ve lo que Ana escribió en su hoja', await U.valor(B, 'Ingresos', 'A1'), 'Ana en la hoja de Beto');

  // 5) El mismo comentario cambiado por los dos: quedan iguales (no cada uno con el suyo)
  await B.offline(true);
  await hacer(A, () => { sheetNotes.Hoja1.A1 = 'Ana otra vez'; });
  await U.espera(2500);
  await hacer(B, () => { sheetNotes.Hoja1.A1 = 'Beto encima'; });
  await B.offline(false); await U.espera(6000);
  const a1 = [await leer(A, 'sheetNotes.Hoja1.A1'), await leer(B, 'sheetNotes.Hoja1.A1'), (nubeDoc().sheetNotes || {}).Hoja1.A1];
  U.ver('mismo comentario: los tres iguales', a1[0] === a1[1] && a1[1] === a1[2], true);
  U.ver('mismo comentario: queda el último que se mandó (Beto)', a1[2], 'Beto encima');
  U.ver('mismo comentario: B2 sigue', await leer(A, 'sheetNotes.Hoja1.B2'), 'de Beto');

  // 6) Borrar un comentario no revive lo del otro ni se pierde
  await hacer(B, () => { delete sheetNotes.Hoja1.B2; });
  await U.espera(5000);
  U.ver('borrar comentario: Ana ya no lo tiene', await leer(A, 'sheetNotes.Hoja1.B2 || null'), null);
  U.ver('borrar comentario: la nube tampoco', ((nubeDoc().sheetNotes || {}).Hoja1 || {}).B2 === undefined, true);
  U.ver('borrar comentario: A1 sigue', await leer(A, 'sheetNotes.Hoja1.A1'), 'Beto encima');

  // 7) Mientras Ana escribe en una celda, un cambio de Beto en el principal no le borra lo que escribe
  await A.page.click('#cell_D3'); await A.page.keyboard.type('a medias');
  await hacer(B, () => { colWidths.Hoja1['3'] = 90; });
  await U.espera(3500);
  await A.page.keyboard.press('Enter'); await U.espera(4000);
  U.ver('escribiendo: lo de Ana quedó', await U.valor(B, 'Hoja1', 'D3'), 'a medias');
  U.ver('escribiendo: el ancho de Beto llegó a Ana', await leer(A, 'colWidths.Hoja1["3"]'), 90);
  U.ver('todos iguales en celdas', await U.iguales(A, B, server, id), true);

  console.log('errores A', A.errores.filter(e => !/ERR_FAILED|ERR_INTERNET/.test(e)).slice(0, 5), 'B', B.errores.filter(e => !/ERR_FAILED|ERR_INTERNET/.test(e)).slice(0, 5));
  console.log('FALLOS', U.fallos());
  await b.close();
})();

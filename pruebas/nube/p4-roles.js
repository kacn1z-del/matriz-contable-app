// Roles con las reglas puestas: comentarista y lector, desde la app
const U = require('./util.js');
const estado = P => P.page.evaluate(() => { var e = document.getElementById('syncStatusText'); return e ? e.textContent.trim() : '(sin barra)'; });
(async () => {
  const { b, A, B, server, id } = await U.preparar();
  await U.escribir(A, 'A1', 'de Ana'); await U.espera(2500);
  // Ana hace a Beto comentarista
  await A.page.evaluate(id => firestoreDB.collection('matrices').doc(id).update(new firebase.firestore.FieldPath('roles', 'beto@prueba.cr'), 'comentarista'), id);
  await U.espera(1500);
  await B.page.evaluate(id => abrirMatriz(id, 'Compartida'), id); await U.espera(2500);
  U.ver('Beto quedó como comentarista', await B.page.evaluate(() => rolActual), 'comentarista');
  // Comenta una celda (como la app: sheetNotes + guardar)
  await B.page.evaluate(() => { sheetNotes.Hoja1 = sheetNotes.Hoja1 || {}; sheetNotes.Hoja1.A1 = 'revisar esto'; guardarMatrizEnNube(); });
  await U.espera(2500);
  U.ver('el comentario llegó a la nube', (server['matrices/' + id].sheetNotes || {}).Hoja1, { A1: 'revisar esto' });
  U.ver('Ana ve el comentario', await A.page.evaluate(() => (sheetNotes.Hoja1 || {}).A1), 'revisar esto');
  console.log('   barra de Beto:', await estado(B));
  // Intenta escribir una celda: la app no lo deja y la nube no cambia
  await U.escribir(B, 'B1', 'no debería'); await U.espera(2500);
  U.ver('comentarista: B1 no llega a la nube', U.nube(server, id, 'Hoja1', 'B1'), '');
  // Aunque se salte la app, las reglas lo frenan
  const forzado = await B.page.evaluate(id => firestoreDB.collection('matrices').doc(id).collection('hojas').get().then(s => s.docs[0].ref.update({ 'datos.B2': 'forzado' })).then(() => 'pasó', e => e.code), id);
  U.ver('comentarista forzando: las reglas lo frenan', forzado, 'permission-denied');
  // Ahora lector
  await A.page.evaluate(id => firestoreDB.collection('matrices').doc(id).update(new firebase.firestore.FieldPath('roles', 'beto@prueba.cr'), 'lector'), id);
  await U.espera(1500);
  await B.page.evaluate(id => abrirMatriz(id, 'Compartida'), id); await U.espera(2500);
  U.ver('Beto quedó como lector', await B.page.evaluate(() => rolActual), 'lector');
  U.ver('lector ve A1', await U.valor(B, 'Hoja1', 'A1'), 'de Ana');
  await U.escribir(A, 'A2', 'nuevo de Ana'); await U.espera(2500);
  U.ver('lector recibe en vivo', await U.valor(B, 'Hoja1', 'A2'), 'nuevo de Ana');
  // De vuelta a editor: puede escribir
  await A.page.evaluate(id => firestoreDB.collection('matrices').doc(id).update(new firebase.firestore.FieldPath('roles', 'beto@prueba.cr'), 'editor'), id);
  await U.espera(1500);
  await B.page.evaluate(id => abrirMatriz(id, 'Compartida'), id); await U.espera(2500);
  await U.escribir(B, 'C1', 'editor otra vez'); await U.espera(2500);
  U.ver('editor de nuevo: C1 llega', U.nube(server, id, 'Hoja1', 'C1'), 'editor otra vez');
  console.log('   barra de Beto:', await estado(B));
  console.log('errores A', A.errores.slice(0, 5), 'B', B.errores.slice(0, 5));
  console.log('FALLOS', U.fallos());
  await b.close();
})();

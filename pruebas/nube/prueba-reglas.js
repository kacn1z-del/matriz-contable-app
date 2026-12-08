// Prueba las reglas en el emulador oficial de Firestore, con cada rol
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const fs = require('fs');
let fallos = 0, n = 0;
async function ver(nombre, prom, debe) {
  n++;
  try { await (debe ? assertSucceeds(prom) : assertFails(prom)); console.log('OK    ' + nombre); }
  catch (e) { fallos++; console.log('FALLA ' + nombre + ' → ' + (debe ? 'no lo dejó' : 'lo dejó') + ' (' + String(e.message).slice(0, 120) + ')'); }
}
(async () => {
  const env = await initializeTestEnvironment({ projectId: 'prueba-reglas', firestore: { rules: fs.readFileSync(__dirname + '/../../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } });
  const yo = (uid, email) => env.authenticatedContext(uid, { email }).firestore();
  const ana = yo('uA', 'ana@prueba.cr'), beto = yo('uB', 'beto@prueba.cr'), carla = yo('uC', 'carla@prueba.cr'),
    dani = yo('uD', 'dani@prueba.cr'), eva = yo('uE', 'Eva@Prueba.cr'), extra = yo('uX', 'x@prueba.cr'), nadie = env.unauthenticatedContext().firestore();
  const FV = require('firebase/compat/app').default; require('firebase/compat/firestore');
  const del = () => FV.firestore.FieldValue.delete();

  // Ana crea la matriz y la comparte (como lo hace la app)
  await ver('dueña crea la matriz', ana.collection('matrices').doc('m1').set({ name: 'Compartida', ownerId: 'uA', ownerEmail: 'ana@prueba.cr', sharedWith: [], sheets: ['Hoja1'], updatedAt: 1 }), true);
  await ver('alguien no puede crear una matriz a nombre de otra persona', extra.collection('matrices').doc('m2').set({ ownerId: 'uA', sharedWith: [] }), false);
  await ver('dueña comparte', ana.collection('matrices').doc('m1').update({ sharedWith: FV.firestore.FieldValue.arrayUnion('beto@prueba.cr', 'carla@prueba.cr', 'dani@prueba.cr', 'eva@prueba.cr') }), true);
  await ver('dueña pone roles', ana.collection('matrices').doc('m1').update(new FV.firestore.FieldPath('roles', 'carla@prueba.cr'), 'comentarista', new FV.firestore.FieldPath('roles', 'dani@prueba.cr'), 'lector'), true);
  await ver('dueña escribe la primera parte de la hoja', ana.collection('matrices').doc('m1').collection('hojas').doc('Hoja1__0').set({ hoja: 'Hoja1', parte: 0, datos: { A1: 'hola' }, formatos: {}, marca: 1, autor: 'uA' }), true);

  // Lectura
  await ver('editor (sin rol anotado) lee la matriz', beto.collection('matrices').doc('m1').get(), true);
  await ver('lector lee la matriz', dani.collection('matrices').doc('m1').get(), true);
  await ver('correo con mayúsculas igual entra', eva.collection('matrices').doc('m1').get(), true);
  await ver('extraño NO lee la matriz', extra.collection('matrices').doc('m1').get(), false);
  await ver('sin sesión NO lee', nadie.collection('matrices').doc('m1').get(), false);
  await ver('lista "compartidas conmigo" (array-contains)', beto.collection('matrices').where('sharedWith', 'array-contains', 'beto@prueba.cr').get(), true);
  await ver('lista "mis matrices" (ownerId)', ana.collection('matrices').where('ownerId', '==', 'uA').get(), true);
  await ver('lector lee las hojas', dani.collection('matrices').doc('m1').collection('hojas').get(), true);
  await ver('extraño NO lee las hojas', extra.collection('matrices').doc('m1').collection('hojas').get(), false);

  // Lo que hace la fase 1 al editar
  const hojaB = beto.collection('matrices').doc('m1').collection('hojas');
  await ver('editor cambia una celda (update por campo)', hojaB.doc('Hoja1__0').update({ 'datos.B1': 'de Beto', marca: 2, autor: 'uB' }), true);
  await ver('editor borra una celda (FieldValue.delete)', hojaB.doc('Hoja1__0').update({ 'datos.A1': del(), marca: 3, autor: 'uB' }), true);
  await ver('editor crea una parte nueva (set con merge)', hojaB.doc('Hoja1__1').set({ hoja: 'Hoja1', parte: 1, datos: { A9: 1 }, marca: 4, autor: 'uB' }, { merge: true }), true);
  await ver('editor reescribe una hoja entera (set)', hojaB.doc('Hoja1__1').set({ hoja: 'Hoja1', parte: 1, datos: { A9: 2 }, formatos: {}, marca: 5, autor: 'uB' }), true);
  await ver('editor borra la parte de una hoja eliminada', hojaB.doc('Hoja1__1').delete(), true);
  await ver('editor guarda el documento principal (sin tocar permisos)', beto.collection('matrices').doc('m1').update({ sheets: ['Hoja1', 'Hoja2'], colWidths: { Hoja1: { A: 90 } }, updatedAt: 6 }), true);
  await ver('editor sube un adjunto', beto.collection('matrices').doc('m1').collection('adjuntos').doc('a1').set({ n: 0, d: 'xx' }), true);
  await ver('editor anota historial', beto.collection('matrices').doc('m1').collection('historial').add({ hoja: 'Hoja1', celda: 'B1' }), true);
  await ver('editor hace respaldo', beto.collection('matrices').doc('m1').collection('backups').add({ fecha: 1 }), true);
  await ver('editor NO se cambia el rol', beto.collection('matrices').doc('m1').update(new FV.firestore.FieldPath('roles', 'beto@prueba.cr'), 'lector'), false);
  await ver('editor NO agrega gente', beto.collection('matrices').doc('m1').update({ sharedWith: FV.firestore.FieldValue.arrayUnion('x@prueba.cr') }), false);
  await ver('editor NO se adueña', beto.collection('matrices').doc('m1').update({ ownerId: 'uB' }), false);
  await ver('editor NO borra la matriz', beto.collection('matrices').doc('m1').delete(), false);

  // Comentarista
  await ver('comentarista guarda comentarios', carla.collection('matrices').doc('m1').update({ sheetNotes: { Hoja1: { B1: 'ojo' } }, updatedAt: 7 }), true);
  await ver('comentarista NO cambia celdas', carla.collection('matrices').doc('m1').collection('hojas').doc('Hoja1__0').update({ 'datos.B1': 'x' }), false);
  await ver('comentarista NO cambia otras cosas del documento', carla.collection('matrices').doc('m1').update({ sheets: ['Hoja1'], updatedAt: 8 }), false);

  // Lector
  await ver('lector NO cambia celdas', dani.collection('matrices').doc('m1').collection('hojas').doc('Hoja1__0').update({ 'datos.B1': 'x' }), false);
  await ver('lector NO guarda el documento', dani.collection('matrices').doc('m1').update({ updatedAt: 9 }), false);

  // Presencia y actividad: cada quien lo suyo
  await ver('lector anota su cursor', dani.collection('matrices').doc('m1').collection('cursores').doc('uD').set({ celda: 'A1' }), true);
  await ver('editor ve los cursores', beto.collection('matrices').doc('m1').collection('cursores').get(), true);
  await ver('nadie escribe el cursor de otro', beto.collection('matrices').doc('m1').collection('cursores').doc('uD').set({ celda: 'Z9' }), false);
  await ver('comentarista anota su actividad', carla.collection('matrices').doc('m1').collection('actividad').doc('uC').set({ vista: 1 }, { merge: true }), true);
  await ver('extraño NO anota cursor', extra.collection('matrices').doc('m1').collection('cursores').doc('uX').set({ celda: 'A1' }), false);

  // La dueña quita a Beto: ya no entra
  await ver('dueña quita a alguien', ana.collection('matrices').doc('m1').update({ sharedWith: FV.firestore.FieldValue.arrayRemove('beto@prueba.cr') }), true);
  await ver('quitado ya NO lee', beto.collection('matrices').doc('m1').get(), false);
  await ver('quitado ya NO escribe celdas', hojaB.doc('Hoja1__0').update({ 'datos.C1': 'x' }), false);
  await ver('dueña borra la matriz', ana.collection('matrices').doc('m1').delete(), true);

  console.log('\n' + (n - fallos) + ' de ' + n + ' bien' + (fallos ? ', ' + fallos + ' FALLAS' : ''));
  await env.cleanup();
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

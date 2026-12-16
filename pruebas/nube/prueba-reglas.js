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

  // Acceso que vence
  const venceB = (ms) => ana.collection('matrices').doc('m1').update(new FV.firestore.FieldPath('vence', 'beto@prueba.cr'), ms, 'venceMin', ms);
  await ver('dueña pone fecha de vencimiento (futura)', venceB(Date.now() + 86400000), true);
  await ver('antes de vencer, entra', beto.collection('matrices').doc('m1').get(), true);
  await ver('antes de vencer, lee las hojas', beto.collection('matrices').doc('m1').collection('hojas').get(), true);
  await ver('editor NO cambia su propio vencimiento', beto.collection('matrices').doc('m1').update(new FV.firestore.FieldPath('vence', 'beto@prueba.cr'), Date.now() + 9e10), false);
  await ver('editor NO cambia venceMin', beto.collection('matrices').doc('m1').update({ venceMin: 0 }), false);
  await ver('editor NO se borra el vencimiento', beto.collection('matrices').doc('m1').update(new FV.firestore.FieldPath('vence', 'beto@prueba.cr'), del()), false);
  await ver('dueña lo vence (ya pasó)', venceB(Date.now() - 1000), true);
  await ver('vencido: NO abre la matriz', beto.collection('matrices').doc('m1').get(), false);
  await ver('vencido: NO lee las hojas', beto.collection('matrices').doc('m1').collection('hojas').get(), false);
  await ver('vencido: NO escribe celdas', beto.collection('matrices').doc('m1').collection('hojas').doc('Hoja1__0').update({ 'datos.B1': 'tarde' }), false);
  await ver('vencido: NO guarda el documento', beto.collection('matrices').doc('m1').update({ updatedAt: 10 }), false);
  await ver('vencido: NO lee los cursores', beto.collection('matrices').doc('m1').collection('cursores').get(), false);
  await ver('vencido: la lista "compartidas conmigo" no se rompe', beto.collection('matrices').where('sharedWith', 'array-contains', 'beto@prueba.cr').get(), true);
  await ver('los demás siguen entrando', dani.collection('matrices').doc('m1').get(), true);
  await ver('correo con mayúsculas: también vence', ana.collection('matrices').doc('m1').update(new FV.firestore.FieldPath('vence', 'eva@prueba.cr'), Date.now() - 1000).then(() => eva.collection('matrices').doc('m1').get()), false);
  await ver('dueña le quita el vencimiento y vuelve a entrar', ana.collection('matrices').doc('m1').update(new FV.firestore.FieldPath('vence', 'beto@prueba.cr'), del(), new FV.firestore.FieldPath('vence', 'eva@prueba.cr'), del(), 'venceMin', del()).then(() => beto.collection('matrices').doc('m1').get()), true);
  await ver('dueña elige que lectores no descarguen', ana.collection('matrices').doc('m1').update({ sinDescargar: true }), true);
  await ver('editor NO cambia eso', beto.collection('matrices').doc('m1').update({ sinDescargar: del() }), false);
  await ver('lector NO cambia eso', dani.collection('matrices').doc('m1').update({ sinDescargar: false }), false);
  await ver('editor sí guarda lo demás con eso puesto', beto.collection('matrices').doc('m1').update({ updatedAt: 11 }), true);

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

  // Salirse de una matriz compartida (al borrar la cuenta en el celular)
  await ana.collection('matrices').doc('m3').set({ name: 'Otra', ownerId: 'uA', ownerEmail: 'ana@prueba.cr', sharedWith: ['beto@prueba.cr', 'dani@prueba.cr', 'carla@prueba.cr'], updatedAt: 1 });
  await ver('miembro se sale él mismo', beto.collection('matrices').doc('m3').update({ sharedWith: FV.firestore.FieldValue.arrayRemove('beto@prueba.cr') }), true);
  await ver('miembro NO saca a otra persona', dani.collection('matrices').doc('m3').update({ sharedWith: FV.firestore.FieldValue.arrayRemove('carla@prueba.cr', 'dani@prueba.cr') }), false);
  await ver('lector también se puede salir', dani.collection('matrices').doc('m3').update({ sharedWith: FV.firestore.FieldValue.arrayRemove('dani@prueba.cr') }), true);
  await ana.collection('matrices').doc('m3').update(new FV.firestore.FieldPath('vence', 'carla@prueba.cr'), Date.now() - 1000);
  await ver('con el acceso vencido también se puede salir', carla.collection('matrices').doc('m3').update({ sharedWith: FV.firestore.FieldValue.arrayRemove('carla@prueba.cr') }), true);

  // Directorio
  await ver('cada quien escribe su directorio', beto.collection('userDirectory').doc('beto@prueba.cr').set({ uid: 'uB', email: 'beto@prueba.cr' }), true);
  await ver('directorio con mayúsculas', eva.collection('userDirectory').doc('Eva@Prueba.cr').set({ uid: 'uE' }), true);
  await ver('NO escribe el directorio de otro', beto.collection('userDirectory').doc('ana@prueba.cr').set({ uid: 'uB' }), false);
  await ver('cualquiera con sesión busca a alguien', ana.collection('userDirectory').doc('beto@prueba.cr').get(), true);
  await ver('sin sesión NO busca', nadie.collection('userDirectory').doc('beto@prueba.cr').get(), false);
  await ver('borra su propio directorio', beto.collection('userDirectory').doc('beto@prueba.cr').delete(), true);

  // Planes
  const ts = () => FV.firestore.FieldValue.serverTimestamp();
  await ver('arranca su prueba gratis', beto.collection('planes').doc('uB').set({ email: 'beto@prueba.cr', inicioPrueba: ts() }), true);
  await ver('ve su plan', beto.collection('planes').doc('uB').get(), true);
  await ver('NO se pone Pro solo', beto.collection('planes').doc('uB').update({ pagadoHasta: new Date(2099, 0, 1) }), false);
  await ver('NO arranca la prueba con fecha inventada', dani.collection('planes').doc('uD').set({ email: 'dani@prueba.cr', inicioPrueba: new Date(2099, 0, 1) }), false);
  await ver('NO crea el plan con Pro incluido', dani.collection('planes').doc('uD').set({ email: 'dani@prueba.cr', inicioPrueba: ts(), pagadoHasta: new Date(2099, 0, 1) }), false);
  await ver('NO ve el plan de otro', dani.collection('planes').doc('uB').get(), false);
  const correoAdmin = fs.readFileSync(__dirname + '/../../firestore.rules', 'utf8').match(/correo\(\)\.lower\(\) in \['([^']+)'/)[1];
  const admin = yo('uK', correoAdmin);
  await ver('administrador ve la lista de planes', admin.collection('planes').orderBy('inicioPrueba', 'desc').limit(500).get(), true);
  await ver('administrador activa Pro', admin.collection('planes').doc('uB').update({ pagadoHasta: new Date(2099, 0, 1), actualizadoPor: correoAdmin, actualizado: ts() }), true);
  await ver('otro NO ve la lista de planes', beto.collection('planes').orderBy('inicioPrueba', 'desc').limit(500).get(), false);

  // Contactos y plantillas
  await ver('guarda un contacto', beto.collection('contactos').add({ nombre: 'Cliente', ownerId: 'uB' }), true);
  await ver('lista sus contactos', beto.collection('contactos').where('ownerId', '==', 'uB').orderBy('nombre').get(), true);
  await ver('NO lista contactos de otro', dani.collection('contactos').where('ownerId', '==', 'uB').get(), false);
  await ver('NO guarda contacto a nombre de otro', dani.collection('contactos').add({ nombre: 'x', ownerId: 'uB' }), false);
  await ver('guarda su plantilla', beto.collection('plantillasUsuario').doc('uB_p1').set({ ownerId: 'uB', pid: 'p1', nombre: 'Mía' }), true);
  await ver('actualiza su plantilla', beto.collection('plantillasUsuario').doc('uB_p1').set({ ownerId: 'uB', pid: 'p1', nombre: 'Mía 2' }), true);
  await ver('NO pisa la plantilla de otro', dani.collection('plantillasUsuario').doc('uB_p1').set({ ownerId: 'uD', nombre: 'robada' }), false);
  await ver('lista sus plantillas', beto.collection('plantillasUsuario').where('ownerId', '==', 'uB').get(), true);

  // Formularios públicos
  await ver('crea un formulario', beto.collection('formularios').doc('f1').set({ ownerId: 'uB', ownerEmail: 'beto@prueba.cr', matrizId: 'm1', titulo: 'Inscripción', activo: true, campos: [] }), true);
  await ver('sin cuenta abre el formulario', nadie.collection('formularios').doc('f1').get(), true);
  await ver('sin cuenta manda una respuesta', nadie.collection('formularios').doc('f1').collection('respuestas').add({ valores: ['Ana', '8888'], fecha: Date.now() }), true);
  await ver('respuesta con campos de más NO entra', nadie.collection('formularios').doc('f1').collection('respuestas').add({ valores: ['x'], fecha: 1, otra: 'cosa' }), false);
  await ver('sin cuenta NO lee las respuestas', nadie.collection('formularios').doc('f1').collection('respuestas').get(), false);
  await ver('otro NO lee las respuestas', dani.collection('formularios').doc('f1').collection('respuestas').get(), false);
  await ver('dueño lista sus formularios', beto.collection('formularios').where('ownerId', '==', 'uB').where('matrizId', '==', 'm1').get(), true);
  await ver('NO lista formularios de otro', dani.collection('formularios').where('ownerId', '==', 'uB').get(), false);
  const rs = await beto.collection('formularios').doc('f1').collection('respuestas').get();
  await ver('dueño trae y borra las respuestas', rs.docs[0].ref.delete(), true);
  await ver('dueño pausa el formulario', beto.collection('formularios').doc('f1').update({ activo: false }), true);
  await ver('pausado: NO entran respuestas', nadie.collection('formularios').doc('f1').collection('respuestas').add({ valores: ['x'], fecha: 1 }), false);
  await ver('otro NO pausa ni borra', dani.collection('formularios').doc('f1').delete(), false);
  await ver('dueño borra el formulario', beto.collection('formularios').doc('f1').delete(), true);

  // Recepción de facturas
  const rec = c => c.collection('recepciones').doc('r1');
  const ent = (o) => Object.assign({ nombre: 'factura.xml', tipo: 'xml', tam: 1200, fecha: Date.now(), nota: '', estado: 'nueva' }, o || {});
  await ver('contador crea un enlace de recepción', rec(beto).set({ ownerId: 'uB', contador: 'Beto', cliente: 'Ferretería', activo: true, creado: 1 }), true);
  await ver('NO crea un enlace a nombre de otro', dani.collection('recepciones').doc('r2').set({ ownerId: 'uB', activo: true }), false);
  await ver('sin cuenta abre el enlace (ve a quién le manda)', rec(nadie).get(), true);
  await ver('sin cuenta NO lista los enlaces', nadie.collection('recepciones').where('ownerId', '==', 'uB').get(), false);
  await ver('otro NO lista los enlaces del contador', dani.collection('recepciones').where('ownerId', '==', 'uB').get(), false);
  await ver('contador lista sus enlaces', beto.collection('recepciones').where('ownerId', '==', 'uB').get(), true);
  await ver('sin cuenta sube una factura (entrada)', rec(nadie).collection('entradas').doc('a1').set(ent()), true);
  await ver('…y su archivo (datos)', rec(nadie).collection('datos').doc('a1').set({ datos: 'PD94bWw=' }), true);
  await ver('sube un PDF y una imagen', Promise.all([rec(nadie).collection('entradas').doc('a2').set(ent({ nombre: 'f.pdf', tipo: 'pdf' })), rec(nadie).collection('entradas').doc('a3').set(ent({ nombre: 'f.jpg', tipo: 'imagen' }))]), true);
  await ver('NO sube otro tipo de archivo', rec(nadie).collection('entradas').doc('a4').set(ent({ tipo: 'exe' })), false);
  await ver('NO sube con campos de más', rec(nadie).collection('entradas').doc('a5').set(ent({ ownerId: 'uX' })), false);
  await ver('NO sube marcada como ya registrada', rec(nadie).collection('entradas').doc('a6').set(ent({ estado: 'registrada' })), false);
  await ver('NO sube un nombre larguísimo', rec(nadie).collection('entradas').doc('a7').set(ent({ nombre: 'x'.repeat(201) })), false);
  await ver('NO sube un archivo de más de 1 MB', rec(nadie).collection('datos').doc('a8').set({ datos: 'A'.repeat(1000001) }), false);
  await ver('NO sube datos con campos de más', rec(nadie).collection('datos').doc('a9').set({ datos: 'x', otro: 1 }), false);
  await ver('sin cuenta NO pisa un archivo que ya llegó', rec(nadie).collection('datos').doc('a1').set({ datos: 'otro' }), false);
  await ver('sin cuenta NO pisa una entrada que ya llegó', rec(nadie).collection('entradas').doc('a1').set(ent({ nombre: 'cambiada.xml' })), false);
  await ver('sin cuenta NO lee lo que llegó', rec(nadie).collection('entradas').get(), false);
  await ver('sin cuenta NO lee los archivos', rec(nadie).collection('datos').doc('a1').get(), false);
  await ver('otro con cuenta NO lee lo que llegó', rec(dani).collection('entradas').get(), false);
  await ver('otro con cuenta NO lee los archivos', rec(dani).collection('datos').doc('a1').get(), false);
  await ver('otro NO pausa el enlace', rec(dani).update({ activo: false }), false);
  await ver('contador lee lo que llegó', rec(beto).collection('entradas').get(), true);
  await ver('contador lee el archivo', rec(beto).collection('datos').doc('a1').get(), true);
  await ver('contador marca una entrada como registrada', rec(beto).collection('entradas').doc('a1').update({ estado: 'registrada' }), true);
  await ver('contador NO cambia el nombre de lo que llegó', rec(beto).collection('entradas').doc('a1').update({ nombre: 'otro' }), false);
  await ver('otro NO marca entradas', rec(dani).collection('entradas').doc('a2').update({ estado: 'registrada' }), false);
  await ver('otro NO borra lo que llegó', rec(dani).collection('datos').doc('a1').delete(), false);
  await ver('contador pausa el enlace', rec(beto).update({ activo: false }), true);
  await ver('pausado: NO entran archivos', rec(nadie).collection('entradas').doc('b1').set(ent()), false);
  await ver('pausado: NO entran datos', rec(nadie).collection('datos').doc('b1').set({ datos: 'x' }), false);
  await ver('NO sube a un enlace que no existe', nadie.collection('recepciones').doc('nada').collection('entradas').doc('c1').set(ent()), false);
  await ver('contador borra lo que llegó', Promise.all(['a1', 'a2', 'a3'].map(id => rec(beto).collection('entradas').doc(id).delete()).concat([rec(beto).collection('datos').doc('a1').delete()])), true);
  await ver('otro NO borra el enlace', rec(dani).delete(), false);
  const buz = (c, a) => c.collection('buzones').doc(a);
  await ver('contador crea el buzón de correo de su enlace', buz(beto, 'ferreteria-ab12').set({ enlace: 'r1', ownerId: 'uB' }), true);
  await ver('sin cuenta lee el buzón (servidor de correo)', buz(nadie, 'ferreteria-ab12').get(), true);
  await ver('sin cuenta NO lista los buzones', nadie.collection('buzones').get(), false);
  await ver('NO crea un buzón sin cuenta', buz(nadie, 'nadie-1234').set({ enlace: 'r1', ownerId: 'uB' }), false);
  await ver('otro NO crea un buzón al enlace del contador', buz(dani, 'robado-1234').set({ enlace: 'r1', ownerId: 'uD' }), false);
  await ver('NO crea un buzón a un enlace que no existe', buz(beto, 'nada-1234').set({ enlace: 'nada', ownerId: 'uB' }), false);
  await ver('NO crea un buzón con alias raro', buz(beto, 'Con Espacio').set({ enlace: 'r1', ownerId: 'uB' }), false);
  await ver('NO crea un buzón con campos de más', buz(beto, 'extra-1234').set({ enlace: 'r1', ownerId: 'uB', x: 1 }), false);
  await ver('NO pisa un buzón que ya existe', buz(beto, 'ferreteria-ab12').set({ enlace: 'r1', ownerId: 'uB' }), false);
  await ver('otro NO borra el buzón', buz(dani, 'ferreteria-ab12').delete(), false);
  await ver('contador borra el buzón', buz(beto, 'ferreteria-ab12').delete(), true);
  await ver('contador borra el enlace', rec(beto).delete(), true);

  // Publicaciones
  await ver('publica un rango', beto.collection('publicaciones').doc('pub1').set({ ownerId: 'uB', titulo: 'Precios', filas: '[]', activo: true }), true);
  await ver('sin cuenta ve la página publicada', nadie.collection('publicaciones').doc('pub1').get(), true);
  await ver('actualiza su publicación', beto.collection('publicaciones').doc('pub1').set({ ownerId: 'uB', titulo: 'Precios 2', filas: '[]', activo: true }), true);
  await ver('otro NO la cambia', dani.collection('publicaciones').doc('pub1').set({ ownerId: 'uD', titulo: 'mía' }), false);
  await ver('quita su publicación', beto.collection('publicaciones').doc('pub1').delete(), true);

  // Diccionario
  const palabra = { idioma: 'boruca', palabraEspanol: 'agua', palabraIndigena: 'díᵛ', notas: '', autor: 'Beto', fecha: new Date().toISOString() };
  await ver('agrega una palabra', beto.collection('diccionarioIndigena').add(palabra), true);
  await ver('agrega una palabra sin notas ni autor', beto.collection('diccionarioIndigena').add({ idioma: 'bribri', palabraEspanol: 'sol', palabraIndigena: 'diwö' }), true);
  await ver('cualquiera lee el diccionario', nadie.collection('diccionarioIndigena').orderBy('palabraEspanol').get(), true);
  await ver('sin sesión NO agrega', nadie.collection('diccionarioIndigena').add(palabra), false);
  await ver('NO guarda un correo como autor', beto.collection('diccionarioIndigena').add(Object.assign({}, palabra, { autor: 'beto@prueba.cr' })), false);
  await ver('NO acepta una lengua desconocida', beto.collection('diccionarioIndigena').add(Object.assign({}, palabra, { idioma: 'klingon' })), false);
  await ver('NO acepta campos de más', beto.collection('diccionarioIndigena').add(Object.assign({}, palabra, { html: '<img src=x onerror=alert(1)>' })), false);
  await ver('NO acepta una palabra vacía', beto.collection('diccionarioIndigena').add(Object.assign({}, palabra, { palabraIndigena: '' })), false);
  await ver('NO acepta textos enormes', beto.collection('diccionarioIndigena').add(Object.assign({}, palabra, { notas: 'x'.repeat(5000) })), false);
  await ver('NO cambia una palabra ya puesta', beto.collection('diccionarioIndigena').doc('fija').set(palabra).then(() => beto.collection('diccionarioIndigena').doc('fija').update({ palabraIndigena: 'otra' })), false);

  // Pronunciación (grabaciones del diccionario)
  const idB = 'uB_0123456789abcdef', idA = 'uA_0123456789abcdef';
  const ind = { uid: 'uB', idioma: 'bribri', clave: 'bribri|sol|diwo', palabraIndigena: 'diwö', palabraEspanol: 'sol', autor: 'Beto', seg: 2.5, fecha: '2026-12-15T10:00:00Z' };
  const aud = { uid: 'uB', audio: 'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAAA', fecha: '2026-12-15T10:00:00Z' };
  await ver('graba la pronunciación de una palabra (índice)', beto.collection('diccionarioAudiosIndice').doc(idB).set(ind), true);
  await ver('graba la pronunciación de una palabra (audio)', beto.collection('diccionarioAudios').doc(idB).set(aud), true);
  await ver('cualquiera ve qué palabras tienen grabación', nadie.collection('diccionarioAudiosIndice').get(), true);
  await ver('cualquiera escucha una grabación', nadie.collection('diccionarioAudios').doc(idB).get(), true);
  await ver('la cambia por otra (la suya)', beto.collection('diccionarioAudios').doc(idB).set(Object.assign({}, aud, { fecha: '2026-12-16' })), true);
  await ver('NO graba a nombre de otra persona (id)', beto.collection('diccionarioAudios').doc(idA).set(aud), false);
  await ver('NO graba a nombre de otra persona (uid)', beto.collection('diccionarioAudiosIndice').doc(idB).set(Object.assign({}, ind, { uid: 'uA' })), false);
  await ver('NO cambia ni borra la grabación de otra persona', ana.collection('diccionarioAudios').doc(idB).delete(), false);
  await ver('sin sesión NO graba', nadie.collection('diccionarioAudios').doc(idB).set(aud), false);
  await ver('NO acepta algo que no es audio', beto.collection('diccionarioAudios').doc(idB).set(Object.assign({}, aud, { audio: 'data:text/html;base64,PHNjcmlwdD4=' })), false);
  await ver('NO acepta audios enormes', beto.collection('diccionarioAudios').doc(idB).set(Object.assign({}, aud, { audio: 'data:audio/webm;base64,' + 'A'.repeat(310000) })), false);
  await ver('NO acepta grabaciones de más de 10 segundos', beto.collection('diccionarioAudiosIndice').doc(idB).set(Object.assign({}, ind, { seg: 60 })), false);
  await ver('NO guarda un correo como autor de la grabación', beto.collection('diccionarioAudiosIndice').doc(idB).set(Object.assign({}, ind, { autor: 'beto@prueba.cr' })), false);
  await ver('NO acepta campos de más en la grabación', beto.collection('diccionarioAudiosIndice').doc(idB).set(Object.assign({}, ind, { html: '<b>' })), false);
  await ver('borra su propia grabación', beto.collection('diccionarioAudios').doc(idB).delete().then(() => beto.collection('diccionarioAudiosIndice').doc(idB).delete()), true);

  // Lo que no es de la app queda cerrado
  await ver('avisosVencimientos cerrado para la app', beto.collection('avisosVencimientos').doc('uB').get(), false);
  await ver('colección desconocida cerrada', beto.collection('loquesea').add({ a: 1 }), false);

  console.log('\n' + (n - fallos) + ' de ' + n + ' bien' + (fallos ? ', ' + fallos + ' FALLAS' : ''));
  await env.cleanup();
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

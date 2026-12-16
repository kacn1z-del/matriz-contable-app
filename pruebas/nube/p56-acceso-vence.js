// Acceso que vence al compartir (solo con emulador: "npm run vivo"). Ana pone fecha a Beto desde
// "Personas y permisos" y desde Compartir; al vencer, a Beto se le cierra la matriz abierta, las
// reglas no lo dejan volver a abrirla, no aparece en sus listas, y la app de Ana lo saca de la matriz.
// También: Ana elige que lectores y comentaristas no descarguen, impriman ni copien.
const U = require('./util.js');
const doc = (server, id) => server['matrices/' + id] || {};
(async () => {
  const { b, A, B, server, id } = await U.preparar();
  await U.escribir(A, 'A1', 'de Ana'); await U.espera(2500);
  U.ver('Beto abrió la matriz', await B.page.evaluate(() => libroAbierto.tipo + ':' + rolActual), 'nube:editor');

  // 1) Ana pone "hasta mañana" desde Personas y permisos
  const manana = await A.page.evaluate(() => { const d = new Date(Date.now() + 86400000); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); });
  await A.page.evaluate(() => abrirPermisos()); await U.espera(1500);
  U.ver('la fila de Beto tiene "acceso hasta"', await A.page.evaluate(() => !!document.querySelector('.permVence[data-em="beto@prueba.cr"]')), true);
  await A.page.evaluate(f => { document.querySelector('.permVence[data-em="beto@prueba.cr"]').value = f; [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === 'Guardar').click(); }, manana);
  await U.espera(2000);
  const fin = await A.page.evaluate(f => x38FinDelDia(f), manana);
  U.ver('se guardó el vencimiento (fin de mañana)', (doc(server, id).vence || {})['beto@prueba.cr'], fin);
  U.ver('y venceMin', doc(server, id).venceMin, fin);
  await A.page.evaluate(() => abrirPermisos()); await U.espera(1500);
  U.ver('Personas y permisos muestra "Hasta el …"', await A.page.evaluate(() => /Hasta el/.test(document.getElementById('mcrPanelBody').textContent)), true);
  await A.page.evaluate(() => cerrarPanel());
  await U.escribir(B, 'B1', 'todavía puedo'); await U.espera(2500);
  U.ver('antes de vencer, Beto sigue editando', U.nube(server, id, 'Hoja1', 'B1'), 'todavía puedo');
  U.ver('Beto no puede cambiarse la fecha', await B.page.evaluate(id => firestoreDB.collection('matrices').doc(id).update(new firebase.firestore.FieldPath('vence', 'beto@prueba.cr'), Date.now() + 9e10).then(() => 'pasó', e => e.code), id), 'permission-denied');

  // 2) Vence con la matriz abierta: a Beto se le cierra sola
  await A.page.evaluate(id => firestoreDB.collection('matrices').doc(id).update(new firebase.firestore.FieldPath('vence', 'beto@prueba.cr'), Date.now() + 6000, 'venceMin', Date.now() + 6000), id);
  await U.espera(2500);
  U.ver('unos segundos antes sigue abierta', await B.page.evaluate(() => libroAbierto.tipo), 'nube');
  await U.espera(6000);
  const cerr = await B.page.evaluate(() => [libroAbierto.tipo, document.getElementById('mcrPanelTitulo').textContent, document.getElementById('mcrPanelBody').textContent, (sheetData.Hoja1 || {}).A1 || '']);
  U.ver('al vencer se le cierra', cerr[0], 'ninguno');
  U.ver('y se le explica', /Tu acceso venció/.test(cerr[1]) && /ana@prueba\.cr/.test(cerr[2]), true);
  U.ver('ya no ve los datos', cerr[3], '');
  await B.page.evaluate(() => cerrarPanel());

  // 3) No la puede volver a abrir (las reglas) ni le aparece en las listas
  // Volver a abrirla desde la app: no carga nada y explica (el SDK puede reanudar con lo que ya tenía guardado)
  await B.page.evaluate(id => abrirMatrizDirecto(id, 'Compartida'), id); await U.espera(2000);
  U.ver('al intentar abrirla: sigue cerrada y se explica', await B.page.evaluate(() => [libroAbierto.tipo, (sheetData.Hoja1 || {}).A1 || '', /Tu acceso venció/.test(document.getElementById('mcrPanelTitulo').textContent) || /No tenés acceso/.test((document.getElementById('toastPro') || {}).textContent || '')]), ['ninguno', '', true]);
  await B.page.evaluate(() => cerrarPanel());
  // Con una conexión nueva (como cualquier otra app), las reglas no lo dejan leer nada
  const reglas = await B.page.evaluate(id => firestoreDB.disableNetwork().then(() => firestoreDB.enableNetwork()).then(() => Promise.all([
    firestoreDB.collection('matrices').doc(id).get({ source: 'server' }).then(() => 'pasó', e => e.code),
    firestoreDB.collection('matrices').doc(id).collection('hojas').get({ source: 'server' }).then(() => 'pasó', e => e.code)])), id);
  U.ver('las reglas no lo dejan leer la matriz ni sus hojas', reglas, ['permission-denied', 'permission-denied']);
  await B.page.evaluate(id => abrirMatrizDirecto(id, 'Compartida'), id); await U.espera(2000);
  U.ver('y al abrir avisa que no tiene acceso', await B.page.evaluate(() => [libroAbierto.tipo, /No tenés acceso/.test((document.getElementById('toastPro') || {}).textContent || '')]), ['ninguno', true]);
  const listas = await B.page.evaluate(id => new Promise(res => {
    cargarListaMatrices();
    setTimeout(() => { const t = document.getElementById('matricesList').textContent; ehLibrosNube = null; ehCargarNube(); setTimeout(() => res([/Compartida/.test(t), (ehLibrosNube || []).some(x => x.id === id)]), 2000); }, 2000);
  }), id);
  U.ver('no aparece en Mis Matrices ni en el inicio', listas, [false, false]);

  // 4) La app de Ana lo saca al abrir su lista
  U.ver('mientras tanto sigue anotado', (doc(server, id).sharedWith || []).indexOf('beto@prueba.cr') !== -1, true);
  await A.page.evaluate(() => cargarListaMatrices()); await U.espera(3000);
  const d4 = doc(server, id);
  U.ver('Ana lo sacó de la matriz', [(d4.sharedWith || []).indexOf('beto@prueba.cr'), (d4.vence || {})['beto@prueba.cr'], (d4.roles || {})['beto@prueba.cr'], d4.venceMin], [-1, undefined, undefined, undefined]);

  // 5) Compartir otra vez, con "Acceso hasta" en la ventana de Compartir
  await B.page.evaluate(() => firestoreDB.collection('userDirectory').doc('beto@prueba.cr').set({ uid: currentUser.uid, email: 'beto@prueba.cr' }, { merge: true }));
  await A.page.evaluate(id => abrirCompartir(id), id);
  U.ver('Compartir tiene "Acceso hasta" vacío', await A.page.evaluate(() => document.getElementById('shareVence').value), '');
  await A.page.evaluate(f => { document.getElementById('shareEmailInput').value = 'beto@prueba.cr'; document.getElementById('shareRol').value = 'lector'; document.getElementById('shareVence').value = f; document.getElementById('shareConfirmBtn').click(); }, manana);
  await U.espera(4500);
  const d5 = doc(server, id);
  U.ver('compartida otra vez como lector hasta mañana', [(d5.sharedWith || []).indexOf('beto@prueba.cr') !== -1, (d5.roles || {})['beto@prueba.cr'], (d5.vence || {})['beto@prueba.cr'], d5.venceMin], [true, 'lector', fin, fin]);
  U.ver('el mensaje dice hasta cuándo', await A.page.evaluate(() => /hasta el/.test(document.getElementById('shareStatus').textContent)), true);
  await A.page.evaluate(() => document.getElementById('shareOverlay').classList.remove('show'));
  await B.page.evaluate(id => abrirMatrizDirecto(id, 'Compartida'), id); await U.espera(2500);
  U.ver('Beto vuelve a entrar (como lector)', await B.page.evaluate(() => libroAbierto.tipo + ':' + rolActual + ':' + ((sheetData.Hoja1 || {}).A1 || '')), 'nube:lector:de Ana');

  // 6) Lectores sin descargar, imprimir ni copiar (Sheets): Ana lo apaga en Personas y permisos
  await A.page.evaluate(() => abrirPermisos()); await U.espera(1500);
  U.ver('la dueña ve "pueden descargar…" marcado', await A.page.evaluate(() => document.getElementById('permPuedenDescargar').checked), true);
  await A.page.evaluate(() => { document.getElementById('permPuedenDescargar').checked = false; [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === 'Guardar').click(); });
  await U.espera(2500);
  U.ver('se guardó sinDescargar', doc(server, id).sinDescargar, true);
  U.ver('a Beto (lector) le llega en vivo', await B.page.evaluate(() => [x39Restringido(), document.body.classList.contains('x39Sin'), /sin descargar/.test((document.getElementById('bandaRol') || {}).textContent || '')]), [true, true, true]);
  const toast = () => B.page.evaluate(() => { const t = document.getElementById('toastPro'); const x = t ? t.textContent : ''; if (t) t.textContent = ''; return /no permite descargarla/.test(x); });
  let bajadas = 0; B.page.on('download', () => bajadas++);
  await B.page.evaluate(() => exportarExcelInterno()); await U.espera(1500);
  U.ver('exportar a Excel: no baja nada y avisa', [bajadas, await toast()], [0, true]);
  await B.page.evaluate(() => { const a = document.createElement('a'); a.href = 'data:text/plain,hola'; a.download = 'x.txt'; document.body.appendChild(a); a.click(); a.dispatchEvent(new MouseEvent('click')); a.remove(); }); await U.espera(800);
  U.ver('ningún enlace de descarga funciona', [bajadas, await toast()], [0, true]);
  U.ver('guardar una copia: no', await B.page.evaluate(() => lbGuardarComo('Copia')), false);
  await B.page.click('#cell_A1'); await B.page.keyboard.press('Control+C'); await U.espera(400);
  U.ver('copiar celdas: no (y avisa)', await toast(), true);
  await B.page.keyboard.press('Control+P'); await U.espera(300);
  U.ver('Ctrl+P: no', await toast(), true);
  U.ver('la dueña sí exporta', await A.page.evaluate(() => x39Restringido()), false);
  await A.page.evaluate(() => abrirPermisos()); await U.espera(1500);
  await A.page.evaluate(() => { document.getElementById('permPuedenDescargar').checked = true; [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === 'Guardar').click(); });
  await U.espera(2500);
  U.ver('al volver a permitirlo se borra el campo', doc(server, id).sinDescargar, undefined);
  U.ver('y Beto ya puede', await B.page.evaluate(() => [x39Restringido(), document.body.classList.contains('x39Sin')]), [false, false]);
  await B.page.evaluate(() => exportarExcelInterno()); await U.espera(2500);
  U.ver('exportar a Excel baja el archivo', bajadas, 1);

  // 7) Quitar la fecha
  await A.page.evaluate(() => abrirPermisos()); await U.espera(1500);
  await A.page.evaluate(() => { document.querySelector('.permVence[data-em="beto@prueba.cr"]').value = ''; [...document.querySelectorAll('#mcrPanelFoot button')].find(x => x.textContent === 'Guardar').click(); });
  await U.espera(2000);
  const d6 = doc(server, id);
  U.ver('sin fecha: se borran vence y venceMin', [(d6.vence || {})['beto@prueba.cr'], d6.venceMin], [undefined, undefined]);

  const err = A.errores.concat(B.errores).filter(e => !/permission|PERMISSION|Missing or insufficient|net::ERR_FAILED/.test(e));
  U.ver('sin errores de la página', err.slice(0, 3), []);
  console.log('FALLOS', U.fallos());
  await b.close();
})().catch(e => { console.log('ERROR', e.message); console.log('FALLOS 1'); process.exit(1); });

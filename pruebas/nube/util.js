// Ayudas para las pruebas con dos personas
const REAL = !!process.env.REAL;
const abrirVarias = require(REAL ? './servidor-real.js' : './servidor.js');
const espera = ms => new Promise(r => setTimeout(r, ms));
async function preparar(opciones) {
  const { b, paginas, server, control } = await abrirVarias([{ uid: 'uA', email: 'ana@prueba.cr', displayName: 'Ana' }, { uid: 'uB', email: 'beto@prueba.cr', displayName: 'Beto' }], opciones);
  const [A, B] = paginas;
  // Ana crea la matriz (con dos hojas) y la comparte con Beto
  await A.page.evaluate(() => { if (sheets.indexOf('Hoja2') === -1) { crearHojaParaImportar('Hoja2'); } });
  await A.page.evaluate(() => { document.getElementById('nuevaMatrizNombre').value = 'Compartida'; document.getElementById('crearMatrizBtn').click(); });
  await espera(1500);
  const id = await A.page.evaluate(() => currentMatrizId);
  const k = Object.keys(server).find(p => p === 'matrices/' + id);
  if (REAL) {
    // Ana comparte como dueña, pasando por las reglas
    const r = await A.page.evaluate(id => firestoreDB.collection('matrices').doc(id).update({ sharedWith: firebase.firestore.FieldValue.arrayUnion('beto@prueba.cr') })
      .then(() => firestoreDB.collection('matrices').doc(id).update(new firebase.firestore.FieldPath('roles', 'beto@prueba.cr'), 'editor')).then(() => 'ok', e => 'error ' + e.code), id);
    console.log('   compartir:', r);
  } else if (k) { server[k].sharedWith = ['beto@prueba.cr']; server[k].roles = { 'beto@prueba.cr': 'editor' }; }
  await B.page.evaluate(([id]) => abrirMatriz(id, 'Compartida'), [id]);
  await espera(1500);
  return { b, A, B, server, id, control };
}
async function escribir(P, celda, texto) {
  await P.page.click('#cell_' + celda);
  await P.page.keyboard.type(texto);
  await P.page.keyboard.press('Enter');
}
const valor = (P, hoja, celda) => P.page.evaluate(([h, c]) => { var d = sheetData[h] || {}; return d[c] === undefined ? '' : d[c]; }, [hoja, celda]);
const pantalla = (P, celda) => P.page.evaluate(c => { var e = document.getElementById('cell_' + c); return e ? e.textContent : '(no)'; }, celda);
const nube = (server, id, hoja, celda) => { let v; Object.keys(server).forEach(p => { if (p.indexOf('matrices/' + id + '/hojas/') === 0 && server[p].hoja === hoja && server[p].datos && server[p].datos[celda] !== undefined) v = server[p].datos[celda]; }); return v === undefined ? '' : v; };
const nubeFmt = (server, id, hoja, celda) => { let v; Object.keys(server).forEach(p => { if (p.indexOf('matrices/' + id + '/hojas/') === 0 && server[p].hoja === hoja && server[p].formatos && server[p].formatos[celda] !== undefined) v = server[p].formatos[celda]; }); return v === undefined ? null : v; };
let fallos = 0;
function ver(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → obtuve ' + JSON.stringify(obtenido) + ', esperaba ' + JSON.stringify(esperado)));
}
// ¿Ana, Beto y la nube tienen exactamente lo mismo en todas las hojas?
async function iguales(A, B, server, id) {
  const leer = P => P.page.evaluate(() => { const o = {}; sheets.forEach(h => { const d = {}; Object.keys(sheetData[h] || {}).forEach(k => { const v = sheetData[h][k]; if (v !== '' && v != null) d[k] = v; }); const f = {}; Object.keys(sheetFormats[h] || {}).forEach(k => { if (sheetFormats[h][k]) f[k] = sheetFormats[h][k]; }); o[h] = { d, f }; }); return o; });
  const a = await leer(A), b = await leer(B), n = {};
  Object.keys(server).forEach(p => { if (p.indexOf('matrices/' + id + '/hojas/') !== 0) return; const x = server[p]; const o = n[x.hoja] || (n[x.hoja] = { d: {}, f: {} }); Object.assign(o.d, x.datos || {}); Object.assign(o.f, x.formatos || {}); });
  const orden = o => JSON.stringify(Object.keys(o).sort().map(h => [h, Object.keys(o[h].d).sort().map(k => [k, o[h].d[k]]), Object.keys(o[h].f).sort().map(k => [k, o[h].f[k]])]).filter(x => x[1].length || x[2].length));
  const sa = orden(a), sb = orden(b), sn = orden(n);
  if (sa !== sb || sa !== sn) {
    const difs = [], todas = new Set([...Object.keys(a), ...Object.keys(b), ...Object.keys(n)]);
    todas.forEach(h => ['d', 'f'].forEach(c => { const x = (a[h] || {})[c] || {}, y = (b[h] || {})[c] || {}, z = (n[h] || {})[c] || {}; new Set([...Object.keys(x), ...Object.keys(y), ...Object.keys(z)]).forEach(k => { const vx = JSON.stringify(x[k]), vy = JSON.stringify(y[k]), vz = JSON.stringify(z[k]); const vxn = /mcradj/.test(vz || '') ? vz : vx, vyn = /mcradj/.test(vz || '') ? vz : vy; if (vxn !== vyn || vxn !== vz) difs.push(h + '.' + c + '.' + k + ' A=' + String(vx).slice(0, 30) + ' B=' + String(vy).slice(0, 30) + ' N=' + String(vz).slice(0, 30)); }); }));
    console.log('   diferencias (' + difs.length + '):', difs.slice(0, 8));
    return difs.length === 0;
  }
  return sa === sb && sa === sn;
}
module.exports = { REAL, iguales, preparar, escribir, valor, pantalla, nube, nubeFmt, ver, espera, fallos: () => fallos };

// Igual que servidor.js, pero con el Firebase de verdad (SDK 9.23.0, el mismo de producción)
// conectado a los emuladores oficiales de Firestore y de inicio de sesión, con las reglas puestas.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const PROYECTO = 'demo-matriz';
const XLSX = fs.readFileSync(require.resolve('xlsx-js-style/dist/xlsx.bundle.js'), 'utf8');
// El mismo Firebase que carga la app desde gstatic (9.23.0)
const FB = path.dirname(require.resolve('firebase-9/package.json')) + '/';
const APP = fs.readFileSync(FB + 'firebase-app-compat.js', 'utf8');
const AUTH = fs.readFileSync(FB + 'firebase-auth-compat.js', 'utf8');
// Al final de firestore-compat: toda app nueva apunta a los emuladores
const FS = fs.readFileSync(FB + 'firebase-firestore-compat.js', 'utf8') + `
;(function(){ var ini = firebase.initializeApp;
  firebase.initializeApp = function (c, n) { var cfg = Object.assign({}, c, { projectId: '${PROYECTO}' });
    var app = ini.call(firebase, cfg, n);
    app.firestore().useEmulator('127.0.0.1', 8085);
    app.auth().useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
    return app; }; })();`;

// Copia del contenido de la base (sin reglas), para revisar qué quedó guardado
function deValor(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(deValor);
  if ('mapValue' in v) { const o = {}; const f = v.mapValue.fields || {}; Object.keys(f).forEach(k => { o[k] = deValor(f[k]); }); return o; }
  return undefined;
}
async function consultar(coleccion) {
  const r = await fetch(`http://127.0.0.1:8085/v1/projects/${PROYECTO}/databases/(default)/documents:runQuery`, {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coleccion, allDescendants: true }] } })
  });
  const j = await r.json();
  return j.filter(x => x.document).map(x => [x.document.name.split('/documents/')[1], deValor({ mapValue: { fields: x.document.fields || {} } })]);
}
async function refrescar(server) {
  const todo = (await consultar('matrices')).concat(await consultar('hojas'));
  Object.keys(server).forEach(k => delete server[k]);
  todo.forEach(([p, d]) => { server[p] = d; });
}

async function abrirVarias(usuarios) {
  // Las reglas del repositorio (firestore.rules), tal cual
  const reglas = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
  const rr = await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}:securityRules`, { method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: reglas }] } }) });
  if (!rr.ok) throw new Error('El emulador no aceptó las reglas: ' + await rr.text());
  await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROYECTO}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROYECTO}/accounts`, { method: 'DELETE' });
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const server = {};
  let vivo = true;
  (async function vigilar() { while (vivo) { try { await refrescar(server); } catch (e) {} await new Promise(r => setTimeout(r, 300)); } })();
  b.on('disconnected', () => { vivo = false; });
  const paginas = [];
  const control = { fallar: 0, fallados: 0, escrituras: [], real: true };
  for (const u of usuarios) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } });
    const page = await ctx.newPage();
    const info = { page, ctx, u, errores: [], online: true };
    page.on('pageerror', e => info.errores.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/WebChannelConnection|net::ERR_INTERNET_DISCONNECTED|Could not reach Cloud Firestore/.test(m.text())) info.errores.push('console: ' + m.text().slice(0, 300)); });
    page.on('dialog', d => { info.errores.push('dialog: ' + d.message()); d.accept(); });
    await page.route('**/*', r => {
      const url = r.request().url();
      if (url.startsWith('file:') || url.startsWith('http://127.0.0.1')) return r.continue();
      if (/xlsx/.test(url)) return r.fulfill({ body: XLSX, contentType: 'application/javascript' });
      if (/firebase-app-compat/.test(url)) return r.fulfill({ body: APP, contentType: 'application/javascript' });
      if (/firebase-auth-compat/.test(url)) return r.fulfill({ body: AUTH, contentType: 'application/javascript' });
      if (/firebase-firestore-compat/.test(url)) return r.fulfill({ body: FS, contentType: 'application/javascript' });
      if (/firebase|jspdf/.test(url)) return r.fulfill({ body: '', contentType: 'application/javascript' });
      return r.abort();
    });
    await page.goto('file://' + HTML);
    await page.waitForTimeout(2500);
    try { await page.click('text=Saltar', { timeout: 1000 }); } catch (e) {}
    await page.keyboard.press('Escape');
    await page.evaluate(() => { document.querySelectorAll('[id*=nicio].show, .show[id*=Home], .show[id*=home]').forEach(e => e.classList.remove('show')); });
    // Cuenta de prueba en el emulador de inicio de sesión
    await page.evaluate(async u => {
      const c = await firebase.auth().createUserWithEmailAndPassword(u.email, 'clave-prueba-123');
      await c.user.updateProfile({ displayName: u.displayName });
    }, u);
    await page.waitForFunction(e => typeof currentUser !== 'undefined' && currentUser && currentUser.email === e, u.email, { timeout: 15000 });
    info.u.uid = await page.evaluate(() => currentUser.uid);
    // Sin conexión de verdad: Playwright corta la red de esa ventana
    info.offline = async (v) => { info.online = !v; await ctx.setOffline(!!v); };
    paginas.push(info);
  }
  return { b, paginas, server, control, refrescar: () => refrescar(server) };
}
module.exports = abrirVarias;

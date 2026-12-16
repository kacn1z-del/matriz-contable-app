// Python en el navegador: bibliotecas que el código importa (las que Pyodide trae listas y las de PyPI con
// micropip), descarga guardada en el dispositivo (Cache Storage en https, IndexedDB en el archivo suelto) y
// funcionamiento sin internet la segunda vez. Usa el Pyodide real (paquete npm "pyodide", misma versión que la
// app). Las bibliotecas de prueba se arman aquí mismo: "saludo" está en el índice de Pyodide y "contable" en un
// PyPI simulado. micropip y packaging van en datos-python/ (no vienen en el paquete npm).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { zipSync, strToU8 } = require('fflate');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(info)).slice(0, 600))); }

let DIR;
try { DIR = path.dirname(require.resolve('pyodide/pyodide.js')); } catch (e) {
  console.log('SALTADA: falta el paquete npm "pyodide" (npm install en pruebas/nube)'); console.log('FALLOS 0'); process.exit(0);
}
const VERSION = require(path.join(DIR, 'package.json')).version;
const URL_PY = 'https://cdn.jsdelivr.net/pyodide/v' + VERSION + '/full/';
const html = fs.readFileSync(HTML, 'utf8');
ver('la app usa Pyodide ' + VERSION, html.includes("PYODIDE_URL = '" + URL_PY + "'"), html.match(/PYODIDE_URL = '[^']*'/));

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
function rueda(nombre, version, archivos) {
  const info = nombre + '-' + version + '.dist-info/';
  const z = Object.assign({}, archivos);
  z[info + 'METADATA'] = 'Metadata-Version: 2.1\nName: ' + nombre + '\nVersion: ' + version + '\n';
  z[info + 'WHEEL'] = 'Wheel-Version: 1.0\nGenerator: prueba\nRoot-Is-Purelib: true\nTag: py3-none-any\n';
  z[info + 'RECORD'] = Object.keys(z).concat([info + 'RECORD']).map((k) => k + ',,').join('\n') + '\n';
  const zz = {}; for (const k in z) zz[k] = strToU8(z[k]);
  return Buffer.from(zipSync(zz));
}
// Paquetes del "CDN": los del npm, micropip/packaging de datos-python y "saludo"
const archivosCDN = {};
for (const f of fs.readdirSync(DIR)) if (/\.(js|wasm|zip|json)$/.test(f)) archivosCDN[f] = fs.readFileSync(path.join(DIR, f));
const lock = JSON.parse(archivosCDN['pyodide-lock.json']);
function alIndice(nombre, archivo, buf, imports, depends) {
  archivosCDN[archivo] = buf;
  lock.packages[nombre] = Object.assign({}, lock.packages[nombre] || {}, { name: nombre, version: (lock.packages[nombre] || {}).version || '1.0', file_name: archivo, install_dir: 'site', sha256: sha(buf), package_type: 'package', imports, depends, unvendored_tests: false, shared_library: false });
}
for (const f of fs.readdirSync(path.join(__dirname, 'datos-python'))) {
  const buf = fs.readFileSync(path.join(__dirname, 'datos-python', f)), n = f.split('-')[0];
  alIndice(n, f, buf, [n], n === 'micropip' ? ['packaging'] : []);
}
alIndice('saludo', 'saludo-1.0-py3-none-any.whl', rueda('saludo', '1.0', { 'saludo/__init__.py': 'def hola(n="mundo"):\n    return "Pura vida, " + n\n' }), ['saludo'], []);
archivosCDN['pyodide-lock.json'] = Buffer.from(JSON.stringify(lock));
// PyPI simulado
const ruedaContable = rueda('contable', '1.0', { 'contable/__init__.py': 'def iva(monto):\n    return round(monto * 0.13, 2)\n' });
const URL_RUEDA = 'https://files.pythonhosted.org/packages/aa/bb/contable-1.0-py3-none-any.whl';
// Índice simple de PyPI en JSON (PEP 691), el que consulta micropip
const jsonContable = JSON.stringify({ meta: { 'api-version': '1.0' }, name: 'contable', files: [{ filename: 'contable-1.0-py3-none-any.whl', url: URL_RUEDA, hashes: { sha256: sha(ruedaContable) }, 'requires-python': null, yanked: false }] });

const TIPOS = { js: 'application/javascript', wasm: 'application/wasm', zip: 'application/zip', json: 'application/json', whl: 'application/zip' };
async function rutas(ctx, pedidos, { sinRed = false, origenHttps = false } = {}) {
  await ctx.route(/^https?:/, (r) => {
    const u = r.request().url();
    if (origenHttps && u.startsWith('https://matriz.prueba/')) {
      if (/hoja-matriz-contable\.html/.test(u)) return r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
      return r.fulfill({ status: 404, body: '' });
    }
    const esPy = u.startsWith(URL_PY) || u.startsWith('https://pypi.org/') || u.startsWith('https://files.pythonhosted.org/');
    if (!esPy) return r.abort();
    pedidos.push(u);
    if (sinRed) return r.abort('internetdisconnected');
    if (u.startsWith(URL_PY)) {
      const f = u.slice(URL_PY.length).split('?')[0];
      if (!archivosCDN[f]) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ body: archivosCDN[f], contentType: TIPOS[f.split('.').pop()] || 'application/octet-stream', headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    if (/^https:\/\/pypi\.org\/simple\/contable\/?$/.test(u)) return r.fulfill({ body: jsonContable, contentType: 'application/vnd.pypi.simple.v1+json', headers: { 'Access-Control-Allow-Origin': '*' } });
    if (u === URL_RUEDA) return r.fulfill({ body: ruedaContable, contentType: 'application/zip', headers: { 'Access-Control-Allow-Origin': '*' } });
    return r.fulfill({ status: 404, body: '<h1>Not Found</h1>', contentType: 'text/html', headers: { 'Access-Control-Allow-Origin': '*' } });
  });
}
async function abrir(perfil, url, opciones) {
  const ctx = await chromium.launchPersistentContext(perfil, { executablePath: process.env.CHROMIUM || undefined, serviceWorkers: 'block', viewport: { width: 1200, height: 850 } });
  const pedidos = [];
  await rutas(ctx, pedidos, opciones);
  const page = ctx.pages()[0] || await ctx.newPage();
  const errores = []; page.on('pageerror', (e) => errores.push(e.message)); page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  // Como la app del teléfono (WebView con el archivo local): sin Cache Storage, solo IndexedDB
  if (opciones.sinCaches) await page.addInitScript(() => { try { delete window.caches; Object.defineProperty(window, 'caches', { value: undefined }); } catch (e) {} });
  await page.goto(url);
  await page.waitForFunction(() => typeof buildTable === 'function' && typeof cargarPython === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  return { ctx, page, pedidos, errores };
}
const correr = (page, codigo) => page.evaluate((c) => {
  const avisos = [];
  return cargarPython().then((p) => pyCorrer(p, c, (t) => avisos.push(t))).then((r) => ({ r: r && r.toJs ? r.toJs() : r, avisos }), (e) => ({ error: String(e && e.message || e), avisos }));
}, codigo);

(async () => {
  for (const modo of [{ nombre: 'https (Cache Storage)', url: 'https://matriz.prueba/hoja-matriz-contable.html', origenHttps: true, lugar: 'cache' },
                      { nombre: 'archivo suelto sin Cache Storage (IndexedDB)', url: 'file://' + HTML, origenHttps: false, sinCaches: true, lugar: 'indexeddb' }]) {
    const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'p49-'));
    // 1) Primera vez: baja Python, "saludo" del índice de Pyodide y "contable" de PyPI
    let s = await abrir(perfil, modo.url, { origenHttps: modo.origenHttps, sinCaches: modo.sinCaches });
    ver(modo.nombre + ': guarda en ' + modo.lugar, (await s.page.evaluate(() => pyAlmacen.lugar())) === modo.lugar);
    let r = await correr(s.page, '1 + 1');
    ver(modo.nombre + ': Python corre', r.r === 2, r);
    r = await correr(s.page, 'import saludo\nsaludo.hola("Tiquicia")');
    ver(modo.nombre + ': biblioteca del índice de Pyodide (loadPackagesFromImports)', r.r === 'Pura vida, Tiquicia', r);
    ver(modo.nombre + ': avisa lo que descarga', r.avisos.some((t) => /Descargando .*saludo/.test(t)), r.avisos);
    r = await correr(s.page, 'import contable\ncontable.iva(1000)');
    ver(modo.nombre + ': biblioteca de PyPI con micropip', r.r === 130, r);
    ver(modo.nombre + ': avisa PyPI', r.avisos.some((t) => /contable desde PyPI/.test(t)), r.avisos);
    r = await correr(s.page, 'import noexiste_xyz');
    ver(modo.nombre + ': biblioteca imposible da un aviso en español', /no se pudo instalar en el navegador/.test(r.error || ''), r);
    // =PY() en la celda también baja lo que importa
    const celda = await s.page.evaluate(() => { sheetData[activeSheet].C1 = '=PY("import saludo ⏎ saludo.hola()")'; return String(computeValue('C1')); });
    await s.page.waitForFunction(() => String(computeValue('C1')) !== '#OCUPADO!', null, { timeout: 30000 }).catch(() => {});
    const celda2 = await s.page.evaluate(() => String(computeValue('C1')));
    ver(modo.nombre + ': =PY() con import en la celda', celda2 === 'Pura vida, mundo', { celda, celda2 });
    const medida = await s.page.evaluate(() => pyAlmacen.medir());
    ver(modo.nombre + ': lo guardado pesa lo de Python (> 10 MB)', medida.bytes > 10e6 && medida.archivos >= 6, medida);
    const primera = s.pedidos.length;
    ver(modo.nombre + ': sin errores de página', s.errores.length === 0, s.errores);
    await s.ctx.close();

    // 2) Segunda vez, sin internet: todo sale de lo guardado
    s = await abrir(perfil, modo.url, { origenHttps: modo.origenHttps, sinCaches: modo.sinCaches, sinRed: true });
    r = await correr(s.page, 'import saludo, contable\nsaludo.hola(str(contable.iva(200)))');
    ver(modo.nombre + ': sin internet funciona con lo guardado', r.r === 'Pura vida, 26.0', r);
    const fijos = s.pedidos.filter((u) => !u.startsWith('https://pypi.org/'));
    ver(modo.nombre + ': sin internet no pidió archivos fijos (antes ' + primera + ')', fijos.length === 0, fijos);
    // 3) Editor: muestra el avance y el resultado; "Borrar lo descargado" vacía el almacén
    await s.page.evaluate(() => abrirEditorPython());
    await s.page.fill('#pyCodigo', 'import saludo\nprint(saludo.hola("editor"))');
    await s.page.click('#pyCorrer');
    await s.page.waitForFunction(() => /Pura vida, editor/.test(document.getElementById('pySalida').textContent), null, { timeout: 30000 }).catch(() => {});
    ver(modo.nombre + ': editor ejecuta con import', /Pura vida, editor/.test(await s.page.textContent('#pySalida')), await s.page.textContent('#pySalida'));
    ver(modo.nombre + ': editor dice cuánto hay guardado', /MB/.test(await s.page.textContent('#pyGuardado').catch(() => '')), await s.page.textContent('#pyGuardado').catch(() => 'sin #pyGuardado'));
    await s.page.evaluate(() => pyAlmacen.borrar());
    const vacio = await s.page.evaluate(() => pyAlmacen.medir());
    ver(modo.nombre + ': borrar lo descargado', vacio.bytes === 0, vacio);
    ver(modo.nombre + ': sin errores de página (2)', s.errores.length === 0, s.errores);
    await s.ctx.close();
  }
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})();

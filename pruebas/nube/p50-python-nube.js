// Python en la nube (opcional): levanta el servidor de python-nube/ en esta computadora (sin sesión, solo para
// probar) y lo usa desde el editor de Python de la hoja. Revisa que la opción esté escondida sin PYTHON_NUBE_URL,
// el aviso de privacidad, que solo se manden los rangos de xl("..."), el resultado, los gráficos (si hay
// matplotlib), los límites de tiempo, y que el servidor pida sesión cuando no está en modo de prueba. La opción
// solo se ve cuando el servidor responde en /salud.
// PYTHON=/ruta/a/python elige el intérprete (por omisión python3).
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const http = require('http');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const SERVIDOR = path.resolve(__dirname, '../../python-nube/servidor.py');
const PY = process.env.PYTHON || 'python3';
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(info)).slice(0, 600))); }
const tiene = (m) => { try { execFileSync(PY, ['-c', 'import ' + m], { stdio: 'ignore' }); return true; } catch (e) { return false; } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
function levantar(puerto, env) {
  const p = spawn(PY, ['-I', SERVIDOR], { env: Object.assign({ PATH: process.env.PATH, PORT: String(puerto) }, env), stdio: ['ignore', 'ignore', 'pipe'] });
  return p;
}
function pedir(puerto, cuerpo, cabeceras) {
  return new Promise((ok) => {
    const datos = Buffer.from(JSON.stringify(cuerpo));
    const r = http.request({ host: '127.0.0.1', port: puerto, path: '/correr', method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': datos.length }, cabeceras) }, (res) => {
      let t = ''; res.on('data', (d) => (t += d)); res.on('end', () => { try { ok({ status: res.statusCode, json: JSON.parse(t) }); } catch (e) { ok({ status: res.statusCode, texto: t }); } });
    });
    r.on('error', (e) => ok({ error: String(e) })); r.end(datos);
  });
}
async function vivo(puerto) {
  for (let i = 0; i < 50; i++) {
    const ok = await new Promise((r) => http.get({ host: '127.0.0.1', port: puerto, path: '/salud' }, (res) => r(res.statusCode === 200)).on('error', () => r(false)));
    if (ok) return true; await esperar(200);
  }
  return false;
}

(async () => {
  const P1 = 8700 + Math.floor(Math.random() * 200), P2 = P1 + 1;
  const prueba = levantar(P1, { PERMITIR_SIN_SESION: '1', LIMITE_SEGUNDOS: '4', LIMITE_MEMORIA_MB: '800' });
  const publicado = levantar(P2, { FIREBASE_PROYECTO: 'demo-matriz' });
  try {
    ver('el servidor arranca', await vivo(P1) && await vivo(P2));
    // Directo al servidor
    let r = await pedir(P1, { codigo: 'import statistics\nstatistics.mean([f[0] for f in xl("A1:A3")])', datos: { 'A1:A3': [[1], [2], [6]] } });
    ver('servidor: resultado con xl()', r.json && r.json.resultado === 3, r);
    r = await pedir(P1, { codigo: 'while True: pass' });
    ver('servidor: corta lo que tarda demasiado', r.json && /tiempo máximo/.test(r.json.error || ''), r);
    r = await pedir(P1, { codigo: 'x = bytearray(3 * 1024**3)' });
    ver('servidor: corta lo que gasta demasiada memoria', r.json && /memoria máxima/.test(r.json.error || ''), r);
    r = await pedir(P1, { codigo: 'xl("Z1")' });
    ver('servidor: rango que no se mandó da un aviso claro', r.json && /no se mandó desde la hoja/.test(r.json.error || ''), r);
    const cors = await new Promise((ok) => http.get({ host: '127.0.0.1', port: P2, path: '/salud', headers: { Origin: 'null' } }, (res) => ok(res.headers['access-control-allow-origin'])).on('error', () => ok(null)));
    ver('servidor publicado: acepta la app del teléfono (origen null) y la web', cors === '*', cors);
    r = await pedir(P2, { codigo: '1+1' });
    ver('servidor publicado: sin sesión no corre (401)', r.status === 401 && /Iniciá sesión/.test((r.json || {}).error || ''), r);
    r = await pedir(P2, { codigo: '1+1' }, { Authorization: 'Bearer token-falso' });
    ver('servidor publicado: token falso no corre (401)', r.status === 401, r);

    // Desde la hoja
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
    const page = await b.newPage({ viewport: { width: 1200, height: 900 } });
    const errores = []; page.on('pageerror', (e) => errores.push(e.message)); page.on('dialog', (d) => d.accept());
    const mandados = [];
    page.on('request', (q) => { if (q.url().includes('/correr')) mandados.push(q.postData()); });
    await page.route(/^https?:/, (q) => (q.request().url().startsWith('http://127.0.0.1:') ? q.fallback() : q.abort()));
    await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
    await page.goto('file://' + HTML);
    await page.waitForFunction(() => typeof abrirEditorPython === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
    ver('la app busca el servidor en la dirección fija de Cloud Run', await page.evaluate(() => PYTHON_NUBE_URL) === 'https://python-nube-687675833771.us-central1.run.app');
    await page.evaluate(() => abrirEditorPython());
    await page.waitForFunction(() => py.nubeViva === false, null, { timeout: 10000 }).catch(() => {});
    ver('si el servidor no está publicado, la opción no se ve', !(await page.isVisible('#pyDonde')) && (await page.evaluate(() => py.nubeViva)) === false);
    await page.evaluate(() => { cerrarPanel(); PYTHON_NUBE_URL = ''; abrirEditorPython(); });
    ver('con PYTHON_NUBE_URL vacía ni siquiera pregunta', (await page.$('#pyDondeCaja')) === null);
    await page.evaluate((u) => { cerrarPanel(); PYTHON_NUBE_URL = u; py.nubeViva = undefined; currentUser = { uid: 'prueba', email: 'prueba@ejemplo.test', getIdToken: () => Promise.resolve('token-de-prueba') };
      const d = sheetData[activeSheet]; d.A1 = '10'; d.A2 = '20'; d.A3 = '30'; d.B1 = 'secreto'; d.C5 = 'no-se-manda'; }, 'http://127.0.0.1:' + P1);
    await page.evaluate(() => abrirEditorPython());
    await page.waitForSelector('#pyDonde', { state: 'visible', timeout: 10000 }).catch(() => {});
    ver('cuando el servidor responde aparece "Dónde corre" solo', await page.isVisible('#pyDonde'));
    await page.selectOption('#pyDonde', 'nube');
    ver('al elegir la nube sale el aviso de privacidad', await page.isVisible('#pyNubeAviso') && /no se guardan/i.test(await page.textContent('#pyNubeAviso')));
    await page.fill('#pyCodigo', 'datos = [f[0] for f in xl("A1:A3")]\nprint("filas", len(datos))\nsum(datos)');
    await page.click('#pyCorrer');
    ver('sin aceptar el aviso no manda nada', mandados.length === 0 && /aceptalo/.test(await page.textContent('#pySalida')), { mandados });
    await page.click('#pyNubeAcepto');
    ver('después de aceptar, el aviso se esconde', !(await page.isVisible('#pyNubeAviso')));
    await page.click('#pyCorrer');
    await page.waitForFunction(() => /→|⚠/.test(document.getElementById('pySalida').textContent), null, { timeout: 30000 }).catch(() => {});
    const salida = await page.textContent('#pySalida');
    ver('corre en la nube y muestra lo impreso y el resultado', /filas 3/.test(salida) && /→ 60/.test(salida), salida);
    const cuerpo = JSON.parse(mandados[0] || '{}');
    ver('solo se mandan los rangos de xl()', JSON.stringify(Object.keys(cuerpo.datos || {})) === '["A1:A3"]' && !/secreto|no-se-manda/.test(mandados[0]), cuerpo);
    // "Pegar resultado en la hoja" usa lo que vino de la nube
    ver('el resultado queda para pegar en la hoja', (await page.evaluate(() => py.ultimo)) === 60);
    if (tiene('matplotlib')) {
      await page.fill('#pyCodigo', 'import matplotlib.pyplot as plt\nplt.bar(["a", "b"], [1, 2])');
      await page.click('#pyCorrer');
      await page.waitForFunction(() => document.querySelectorAll('#pyFiguras img').length > 0 || /⚠/.test(document.getElementById('pySalida').textContent), null, { timeout: 30000 }).catch(() => {});
      ver('gráfico de matplotlib desde la nube', (await page.$$('#pyFiguras img')).length === 1, await page.textContent('#pySalida'));
    } else console.log('(sin matplotlib en ' + PY + ': no se prueba el gráfico)');
    await page.fill('#pyCodigo', '1/0');
    await page.click('#pyCorrer');
    await page.waitForFunction(() => /⚠/.test(document.getElementById('pySalida').textContent), null, { timeout: 30000 }).catch(() => {});
    ver('los errores de Python se muestran', /ZeroDivisionError/.test(await page.textContent('#pySalida')), await page.textContent('#pySalida'));
    // La elección queda guardada y la próxima vez no vuelve a pedir el aviso
    await page.evaluate(() => { cerrarPanel(); abrirEditorPython(); });
    ver('recuerda la nube y no repite el aviso', (await page.inputValue('#pyDonde')) === 'nube' && !(await page.isVisible('#pyNubeAviso')));
    // Sin sesión, avisa
    await page.evaluate(() => { currentUser = null; });
    await page.click('#pyCorrer');
    await page.waitForFunction(() => /⚠/.test(document.getElementById('pySalida').textContent), null, { timeout: 10000 }).catch(() => {});
    ver('sin sesión pide iniciarla', /Iniciá sesión/.test(await page.textContent('#pySalida')), await page.textContent('#pySalida'));
    ver('sin errores de página', errores.length === 0, errores);
    await b.close();
  } finally {
    prueba.kill('SIGKILL'); publicado.kill('SIGKILL');
  }
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})();

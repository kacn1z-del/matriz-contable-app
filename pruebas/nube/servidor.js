// Abre varias páginas de la app que comparten un Firestore simulado (el servidor vive aquí)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const XLSX = fs.readFileSync(require.resolve('xlsx-js-style/dist/xlsx.bundle.js'), 'utf8');
const MOCK = fs.readFileSync(__dirname + '/mock-firebase.js', 'utf8');
const vm = require('vm');

async function abrirVarias(usuarios, opciones) {
  opciones = opciones || {};
  const demora = opciones.demora === undefined ? 80 : opciones.demora;
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const server = {};          // path -> datos
  const paginas = [];
  // La función que aplica operaciones es la misma que usa la página
  const ctxVm = { window: { addEventListener() {} }, navigator: { onLine: true }, JSON, Date, Math, setTimeout, console, Promise, Object, Array, String, Error };
  vm.createContext(ctxVm); vm.runInContext(MOCK, ctxVm);
  const aplicar = ctxVm.window.__fbAplicar;
  let colaServidor = Promise.resolve();
  const control = { fallar: 0, fallados: 0, escrituras: [] };
  for (const u of usuarios) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } });
    const page = await ctx.newPage();
    const info = { page, ctx, u, errores: [], online: true };
    page.on('pageerror', e => info.errores.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') info.errores.push('console: ' + m.text()); });
    page.on('dialog', d => { info.errores.push('dialog: ' + d.message()); d.accept(); });
    await page.addInitScript(u => { window.__fbUsuario = u; }, u);
    await page.exposeFunction('__fbEnviar', (m) => new Promise(listo => {
      // Cada escritura llega al servidor con algo de demora y en orden
      colaServidor = colaServidor.then(() => new Promise(r => setTimeout(r, demora))).then(async () => {
        if (control.fallar > 0 && m.op.t === 'update') { control.fallar--; control.fallados++; listo({ ok: false, code: 'unavailable' }); return; }
        control.escrituras.push({ quien: u.uid, path: m.path, t: m.op.t, n: Object.keys(m.op.data || {}).length });
        const r = aplicar(server[m.path] === undefined ? undefined : JSON.parse(JSON.stringify(server[m.path])), m.op);
        if (r.ok) {
          if (r.val === undefined) delete server[m.path]; else server[m.path] = r.val;
          for (const p of paginas) { if (!p.online) continue; try { await p.page.evaluate(c => window.__fbRecibir && window.__fbRecibir(c), { path: m.path, val: r.val === undefined ? null : r.val }); } catch (e) {} }
        }
        listo({ ok: r.ok, code: r.code });
      });
    }));
    await page.exposeFunction('__fbTodo', () => JSON.parse(JSON.stringify(server)));
    await page.route('**/*', r => {
      const url = r.request().url();
      if (url.startsWith('file:')) return r.continue();
      if (/xlsx/.test(url)) return r.fulfill({ body: XLSX, contentType: 'application/javascript' });
      if (/firebase-app-compat/.test(url)) return r.fulfill({ body: MOCK, contentType: 'application/javascript' });
      if (/firebase|jspdf/.test(url)) return r.fulfill({ body: '', contentType: 'application/javascript' });
      return r.abort();
    });
    await page.goto('file://' + HTML);
    await page.waitForTimeout(2500);
    try { await page.click('text=Saltar', { timeout: 1000 }); } catch (e) {}
    await page.keyboard.press('Escape');
    await page.evaluate(() => { document.querySelectorAll('[id*=nicio].show, .show[id*=Home], .show[id*=home]').forEach(e => e.classList.remove('show')); });
    info.offline = async (v) => { info.online = !v; await ctx.setOffline(!!v); };
    paginas.push(info);
  }
  return { b, paginas, server, control };
}
module.exports = abrirVarias;

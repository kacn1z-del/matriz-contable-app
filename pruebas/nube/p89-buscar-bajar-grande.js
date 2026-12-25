// Hojas grandes: el botón Buscar y "Buscar en todo el libro" buscan directo en las columnas y dan
// lo mismo que el recorrido de antes; al saltar lejos con la barra se dibuja primero lo visible y
// después se completa el margen.
//   node p89-buscar-bajar-grande.js        HTML=/ruta/app.html node p89-buscar-bajar-grande.js
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + String(JSON.stringify(info)).slice(0, 600))); }

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const ctx = await b.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await ctx.newPage();
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); });

  // ── 1) Buscar en una hoja grande con valores de todo tipo ──
  await page.evaluate(() => {
    sheets.push('Grande'); const g = sheetData.Grande = {};
    for (let r = 1; r <= 40000; r++) {
      g['A' + r] = r;                                  // número de JS
      if (r % 3) g['B' + r] = 'Cliente ' + (r % 500);  // textos repetidos (y celdas vacías)
      g['C' + r] = '=A' + r + '*2';                    // fórmulas
      g['D' + r] = String((r * 7) % 1000) + '.5';      // números escritos como texto
      if (r % 1000 === 0) g['E' + r] = 'Hola Mundo ' + r;
      if (r % 997 === 0) g['F' + r] = 0;               // ceros
    }
    activeSheet = 'Grande'; x21Revisar(); buildTable();
  });
  ver('la hoja de 40 000 filas quedó como hoja grande', await page.evaluate(() => !!(x21Rec('Grande') && x21Rec('Grande').st)), null);
  const comp = await page.evaluate(() => {
    var d = sheetData.Grande; d.A7 = 12345; d.B9 = 'MAYÚSCULAS y Ñandú'; delete d.C11; d.H20 = 'cliente extra'; d.F30 = 0;
    function viejo(query) {
      var data = sheetData[activeSheet] || {}, q = query.toLowerCase(), m = [];
      Object.keys(data).forEach(function (id) { var raw = String(data[id] || ''); if (raw.toLowerCase().indexOf(q) >= 0) m.push(id); });
      m.sort(function (a, b) { var ma = a.match(/([A-Za-z]+)(\d+)/), mb = b.match(/([A-Za-z]+)(\d+)/); var ra = parseInt(ma[2]), rb = parseInt(mb[2]); if (ra !== rb) return ra - rb; return colIndex(ma[1]) - colIndex(mb[1]); });
      return m;
    }
    function viejoX15(q, o) {
      var d = sheetData[activeSheet], re = x15RegexBusqueda(q, o), res = [];
      Object.keys(d).forEach(function (id) { if (!/^[A-Z]+\d+$/.test(id)) return; var t = d[id] === undefined ? '' : String(d[id]); re.lastIndex = 0; if (re.test(t)) res.push(id); });
      res.sort(function (a, b) { var A = x7PosDeId(a), B = x7PosDeId(b); return A.r - B.r || A.c - B.c; });
      return res;
    }
    const out = [];
    for (const q of ['cliente 1', 'CLIENTE 49', '=a1', '*2', '0', '12345', '.5', 'ñandú', 'mayúsculas', 'hola mundo 4', 'zzz', '-', '3999']) {
      const a = brFindMatches(q), b = viejo(q);
      const x = x15Buscar(q, { en: 'formulas' }).map(z => z.id), y = viejoX15(q, { en: 'formulas' });
      const xc = x15Buscar(q, { en: 'formulas', completa: true }).map(z => z.id), yc = viejoX15(q, { en: 'formulas', completa: true });
      out.push({ q, n: a.length, igual: a.length === b.length && a.every((k, i) => k === b[i]), x15: x.length === y.length && x.every((k, i) => k === y[i]), x15c: xc.length === yc.length && xc.every((k, i) => k === yc[i]) });
    }
    return out;
  });
  const malos = comp.filter(c => !c.igual || !c.x15 || !c.x15c);
  ver('Buscar da lo mismo que antes en ' + comp.length + ' búsquedas (' + comp.map(c => c.q + ':' + c.n).join(', ') + ')', malos.length === 0, malos);
  const editadas = await page.evaluate(() => JSON.stringify([brFindMatches('ñandú'), brFindMatches('cliente extra'), brFindMatches('12345').slice(0, 1)]));
  ver('Buscar encuentra las celdas editadas', editadas === JSON.stringify([['B9'], ['H20'], ['A7']]), editadas);
  const t = await page.evaluate(() => { const t0 = performance.now(); brFindMatches('Hola Mundo 39000'); return performance.now() - t0; });
  ver('Buscar en 40 000 filas tarda poco (' + Math.round(t) + ' ms)', t < 400, t);

  // ── 2) Bajar a saltos: lo visible enseguida, el margen al parar ──
  async function saltos(hoja, filas) {
    await page.evaluate(h => { activeSheet = h; buildTable(); }, hoja);
    await page.waitForTimeout(500);
    const r = await page.evaluate(async (filas) => {
      const w = document.getElementById('gridWrap'), out = [];
      for (const f of [0.31, 0.62, 0.95, 0.5]) {
        w.scrollTop = Math.round(f * (w.scrollHeight - w.clientHeight));
        w.dispatchEvent(new Event('scroll'));
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const v = ventanaRangoVisible(), antes = { ini: ventana.ini, fin: ventana.fin };
        // las filas visibles están dibujadas y con su valor (A = número de fila)
        let faltan = 0, mal = 0;
        for (let p = v.primera; p <= Math.min(v.ultima, filas - 1); p++) {
          const td = document.getElementById('cell_A' + (p + 1));
          if (!td) faltan++; else if (td.textContent.trim().replace(/[.,\s]/g, '') !== String(p + 1)) mal++;
        }
        await new Promise(r => setTimeout(r, 450));
        const v2 = ventanaRangoVisible();
        out.push({ f, faltan, mal, corto: antes.fin - antes.ini, conMargen: ventana.ini <= Math.max(ventana.congeladas, v2.primera - VENT_COLCHON) && ventana.fin >= Math.min(ROWS - 1, v2.ultima + VENT_COLCHON), ini: ventana.ini, fin: ventana.fin, v: v2 });
      }
      return { pasos: out, k: x19K() };
    }, filas);
    return r;
  }
  const g = await saltos('Grande', 40000);
  ver('hoja de 40 000 filas: al saltar se ven las filas correctas', g.pasos.every(p => !p.faltan && !p.mal), g);
  ver('hoja de 40 000 filas: al parar se completa el margen', g.pasos.every(p => p.conMargen), g.pasos);

  await page.evaluate(() => {
    sheets.push('Enorme'); const e = sheetData.Enorme = {};
    for (let r = 1; r <= 600000; r++) e['A' + r] = r;
    activeSheet = 'Enorme'; x21Revisar();
  });
  const e = await saltos('Enorme', 600000);
  ver('hoja de 600 000 filas usa la barra comprimida', e.k > 1, e.k);
  ver('hoja de 600 000 filas: al saltar se ven las filas correctas', e.pasos.every(p => !p.faltan && !p.mal), e);
  ver('hoja de 600 000 filas: el salto dibuja primero pocas filas', e.pasos.slice(0, 3).every(p => p.corto < 80), e.pasos.map(p => p.corto));
  ver('hoja de 600 000 filas: al parar se completa el margen', e.pasos.every(p => p.conMargen), e.pasos);

  ver('errores de la página', errores.length === 0, errores);
  console.log('FALLOS ' + fallos);
  await b.close();
  process.exit(fallos ? 1 : 0);
})();

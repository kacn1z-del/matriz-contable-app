// Exportar a Excel sin perder el formato que traen los gráficos de las plantillas:
// series sin línea (solo etiquetas), etiquetas por punto ("PESO META" una sola vez), formato propio
// de las etiquetas (0%), paso del eje, ejes ocultos, fondo oscuro, área con transparencia y fechas en el eje.
// Se revisa el XML del gráfico exportado y que, al volver a abrir el archivo, el gráfico quede igual.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const XLSX = require('xlsx-js-style');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const DIR = path.resolve(__dirname, '../../assets/plantillas');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 700))); }
function leerZip(buf) {
  const z = XLSX.CFB.read(buf, { type: 'buffer' }), out = {};
  z.FullPaths.forEach((p, i) => { const e = z.FileIndex[i]; if (e.type === 2) out[p.replace(/^Root Entry\//, '').replace(/^\//, '')] = Buffer.from(e.content).toString('utf8'); });
  return out;
}

async function abrir(b, archivo) {
  const page = await b.newPage({ viewport: { width: 1300, height: 850 }, acceptDownloads: true });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', archivo);
  await page.waitForFunction(() => /importado/i.test(document.getElementById('saveStatus').textContent), null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  return { page, errores };
}
// Lo que importa del gráfico, para comparar antes y después de pasar por Excel
const resumen = page => page.evaluate(() => {
  const out = [];
  Object.keys(sheetGraficos).forEach(h => (sheetGraficos[h] || []).filter(g => g.tipo).forEach(g => {
    const cfg = (g.seriesCfg || []).map(c => ({ sinLinea: !!c.sinLinea, etq: c.etiquetas || '', codigo: c.codigoEtq || '', alfa: c.alfa,
      puntos: c.etqPuntos ? Object.keys(c.etqPuntos).filter(k => c.etqPuntos[k] && c.etqPuntos[k].texto).map(k => c.etqPuntos[k].texto) : [] }));
    out.push({ hoja: h, tipo: g.tipo, oscuro: g.estilo === 'oscuro', ejeOculto: !!g.ejeOculto, ejeCatOculto: !!g.ejeCatOculto, ejePaso: g.ejePaso || 0, fmtCat: g.formatoEtiquetas || '', cfg });
  }));
  return out;
});
async function exportar(page, dir, nombre) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.evaluate(() => { iniciarCacheCalculo(); try { exportarExcelInterno(); } finally { terminarCacheCalculo(); } })]);
  const salida = path.join(dir, nombre);
  await dl.saveAs(salida);
  const x = leerZip(fs.readFileSync(salida));
  return { salida, charts: Object.keys(x).filter(k => /^xl\/charts\/chart\d+\.xml$/.test(k)).map(k => x[k]) };
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p60-'));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

  // ── Seguimiento de incidencias: fondo oscuro, eje de valores oculto, series de etiquetas sin línea ──
  {
    const { page, errores } = await abrir(b, path.join(DIR, 'plantilla-issuetracker.xlsx'));
    const antes = (await resumen(page)).find(g => g.tipo === 'mixed');
    const { salida, charts } = await exportar(page, dir, 'incidencias.xlsx');
    const xml = charts.find(c => /<c:lineChart>/.test(c) && /<a:noFill\/>/.test(c)) || '';
    ver('incidencias: el XML lleva series con la línea sin relleno', (xml.match(/<c:spPr><a:ln><a:noFill\/><\/a:ln><\/c:spPr>/g) || []).length >= 2, charts.map(c => c.slice(0, 300)));
    ver('incidencias: el eje de valores sale borrado (delete=1) y el fondo oscuro', /<c:valAx><c:axId val="50020"\/>[\s\S]*?<c:delete val="1"\/>/.test(xml) && /1F2937/.test(xml), xml.slice(-900));
    ver('incidencias: las fechas del eje van como números con su formato', /<c:cat><c:num(?:Ref|Lit)>[\s\S]*?<c:formatCode>[^<]*[dmy][^<]*<\/c:formatCode>/i.test(xml), (xml.match(/<c:cat>[\s\S]{0,300}/) || [''])[0]);
    ver('incidencias: exportar sin errores de página', !errores.length, errores);
    await page.close();
    const r = await abrir(b, salida);
    const despues = (await resumen(r.page)).find(g => g.tipo === 'mixed');
    ver('incidencias: al volver a abrir sigue oscuro, sin eje y con las series de etiquetas sin línea',
      despues && despues.oscuro && despues.ejeOculto && despues.cfg.filter(c => c.sinLinea).length === antes.cfg.filter(c => c.sinLinea).length && antes.cfg.filter(c => c.sinLinea).length >= 2,
      { antes, despues });
    ver('incidencias: al volver a abrir el eje sigue con fechas', despues && !!despues.fmtCat, despues);
    ver('incidencias: reabrir sin errores de página', !r.errores.length, r.errores);
    await r.page.close();
  }

  // ── Control de peso: "PESO META" una sola vez y paso de 2 kg en el eje ──
  {
    const { page, errores } = await abrir(b, path.join(DIR, 'plantilla-pesoperdida.xlsx'));
    const antes = (await resumen(page))[0];
    const { salida, charts } = await exportar(page, dir, 'peso.xlsx');
    const xml = charts.find(c => /PESO META/.test(c)) || '';
    ver('peso: la etiqueta "PESO META" va en un solo punto (dLbl con texto)', (xml.match(/<c:dLbl><c:idx val="\d+"\/><c:tx><c:rich>[\s\S]*?PESO META/g) || []).length === 1, charts.map(c => (c.match(/<c:dLbls>[\s\S]{0,400}/) || [''])[0]));
    ver('peso: el eje de valores lleva majorUnit 2', /<c:majorUnit val="2"\/>/.test(xml), (xml.match(/<c:valAx>[\s\S]*?<\/c:valAx>/) || [''])[0].slice(-400));
    ver('peso: exportar sin errores de página', !errores.length, errores);
    await page.close();
    const r = await abrir(b, salida);
    const despues = (await resumen(r.page))[0];
    const meta = d => d && d.cfg.map(c => c.puntos.join('|')).filter(Boolean);
    ver('peso: al volver a abrir, "PESO META" sigue en un solo punto', meta(despues).join() === 'PESO META' && meta(antes).join() === 'PESO META', { antes: meta(antes), despues: meta(despues) });
    ver('peso: al volver a abrir el paso del eje sigue en 2', despues && despues.ejePaso === 2, despues);
    ver('peso: reabrir sin errores de página', !r.errores.length, r.errores);
    await r.page.close();
  }

  // ── Rachas de hábitos: etiquetas con formato 0% y eje oculto ──
  {
    const { page, errores } = await abrir(b, path.join(DIR, 'plantilla-trackerhabitos.xlsx'));
    const { salida, charts } = await exportar(page, dir, 'habitos.xlsx');
    ver('hábitos: las etiquetas llevan su formato 0%', charts.some(c => /<c:dLbls>[\s\S]*?<c:numFmt formatCode="0%" sourceLinked="0"\/>/.test(c)), charts.map(c => (c.match(/<c:dLbls>[\s\S]{0,300}/) || [''])[0]));
    ver('hábitos: exportar sin errores de página', !errores.length, errores);
    await page.close();
    const r = await abrir(b, salida);
    const g = (await resumen(r.page))[0];
    ver('hábitos: al volver a abrir sigue con 0% y sin eje', g && g.cfg[0] && g.cfg[0].codigo === '0%' && g.ejeOculto, g);
    await r.page.close();
  }

  // ── Plan de jubilación: el cono de incertidumbre es área sin borde ──
  {
    const { page, errores } = await abrir(b, path.join(DIR, 'plantilla-jubilacion.xlsx'));
    const { charts } = await exportar(page, dir, 'jubilacion.xlsx');
    const xml = charts.find(c => /<c:areaChart>/.test(c)) || '';
    ver('jubilación: el área del cono va sin borde', /<c:areaChart>[\s\S]*?<a:ln><a:noFill\/><\/a:ln>/.test(xml), xml.slice(0, 600));
    ver('jubilación: exportar sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Un gráfico hecho en la app (sin nada de esto) sale como antes ──
  {
    const { page, errores } = await abrir(b, path.join(DIR, 'plantilla-presupuesto.xlsx'));
    const { charts } = await exportar(page, dir, 'presupuesto.xlsx');
    ver('presupuesto: sin series ocultas ni ejes borrados de más', charts.length > 0 && charts.every(c => !/<a:noFill\/>/.test(c)), charts.map(c => c.slice(0, 200)));
    ver('presupuesto: exportar sin errores de página', !errores.length, errores);
    await page.close();
  }

  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

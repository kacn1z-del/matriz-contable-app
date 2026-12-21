// Caja y bigotes como en Excel:
// - varias series y una caja por categoría (las series lado a lado), cuartil exclusivo o inclusivo,
//   marca y línea de la media, valores atípicos y puntos interiores;
// - una celda vacía no cuenta como 0 para los cuartiles;
// - al exportar va como gráfico nativo de Excel 2016 (chartEx boxWhisker) con la imagen de respaldo,
//   y al volver a abrir el archivo queda igual;
// - un archivo con los rangos en nombres ocultos _xlchart.* (como los guarda Excel) también se lee.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const XLSX = require('xlsx-js-style');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 700))); }
function leerZip(buf) {
  const z = XLSX.CFB.read(buf, { type: 'buffer' }), out = {};
  z.FullPaths.forEach((p, i) => { const e = z.FileIndex[i]; if (e.type === 2) out[p.replace(/^Root Entry\//, '').replace(/^\//, '')] = Buffer.from(e.content); });
  return out;
}
function armarZip(archivos) {
  const z = XLSX.CFB.utils.cfb_new();
  Object.keys(archivos).forEach(k => XLSX.CFB.utils.cfb_add(z, k, archivos[k]));
  return Buffer.from(XLSX.CFB.write(z, { fileType: 'zip', type: 'buffer' }));
}
// Cuartiles de Excel (CUARTIL.EXC y CUARTIL.INC), aparte del código de la app
function cuartil(vals, p, exc) {
  const o = vals.slice().sort((a, b) => a - b), n = o.length;
  let pos = exc ? p * (n + 1) - 1 : p * (n - 1);
  pos = Math.max(0, Math.min(n - 1, pos));
  const i = Math.floor(pos), f = pos - i;
  return o[i] + (i + 1 < n ? f * (o[i + 1] - o[i]) : 0);
}

// Datos: Zona (Norte/Sur), ventas 2025 y 2026; B4 vacía y un atípico (90) en Sur 2025
const zonas = ['Norte', 'Sur', 'Norte', 'Sur', 'Norte', 'Sur', 'Norte', 'Sur', 'Norte', 'Sur', 'Norte', 'Sur'];
const v25 = [10, 20, null, 22, 14, 21, 15, 23, 18, 90, 40, 24];
const v26 = [11, 19, 13, 25, 16, 18, 17, 26, 12, 22, 20, 21];
const filas = [['Zona', 'Ventas 2025', 'Ventas 2026']].concat(zonas.map((z, i) => [z, v25[i], v26[i]]));
const de = (vals, zona) => vals.filter((v, i) => zonas[i] === zona && v !== null);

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
  await page.waitForTimeout(1500);
  return { page, errores };
}
async function exportar(page, dir, nombre) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.evaluate(() => { iniciarCacheCalculo(); try { exportarExcelInterno(); } finally { terminarCacheCalculo(); } })]);
  const salida = path.join(dir, nombre);
  await dl.saveAs(salida);
  return salida;
}
// Lo que la app leyó del gráfico de caja de la hoja activa
const leerCaja = page => page.evaluate(() => {
  const g = (sheetGraficos[activeSheet] || []).find(x => x.tipo === 'boxplot');
  if (!g) return null;
  const d = datosDeGrafico(g), o = g.cajaOpc || {};
  const exc = o.metodo === 'exclusive';
  const est = (si, zona) => { const s = d.series[si]; const v = s.valores.filter((x, k) => String(d.labels[k]) === zona); const e = estadisticasCaja(v, s.nombre, exc); return e && { q1: e.q1, med: e.med, q3: e.q3, min: e.min, max: e.max, atip: e.atipicos, n: e.n, media: e.media }; };
  return { opc: o, nSeries: d.series.length, nombres: d.series.map(s => s.nombre), refs: (g.fuente.series || []).map(s => s.rango), etq: g.fuente.rangoEtiquetas,
    norte25: est(0, 'Norte'), sur25: est(0, 'Sur'), norte26: est(1, 'Norte'), labels: d.labels };
});

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p62-'));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), 'Ventas');
  const base = path.join(dir, 'ventas.xlsx'); XLSX.writeFile(wb, base);
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

  // ── 1. Crear el gráfico en la app y dibujarlo ──
  let salida;
  {
    const { page, errores } = await abrir(b, base);
    const r = await page.evaluate(() => {
      sheetGraficos[activeSheet] = sheetGraficos[activeSheet] || [];
      sheetGraficos[activeSheet].push({ id: nuevoIdGrafico(), tipo: 'boxplot', titulo: 'Ventas por zona', x: 260, y: 20, w: 420, h: 300,
        fuente: { rango: 'B2:B13', rangoEtiquetas: 'A2:A13', series: [{ nombre: 'Ventas 2025', nombreRango: 'B1', rango: 'B2:B13' }, { nombre: 'Ventas 2026', nombreRango: 'C1', rango: 'C2:C13' }] },
        cajaOpc: { metodo: 'exclusive', porCategoria: true, media: true, lineaMedia: true, atipicos: true, interiores: false } });
      renderizarGraficos();
      // Cuántos píxeles de color de cada serie quedaron en el lienzo (las dos series deben verse)
      const cv = document.querySelector('.graficoFlotante canvas, [data-grafico] canvas, canvas[id^="cv_"], canvas[id^="graf"]') || [...document.querySelectorAll('canvas')].filter(c => c.width > 200).pop();
      let pintados = 0;
      if (cv) { const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 0 && !(px[i] > 240 && px[i + 1] > 240 && px[i + 2] > 240)) pintados++; }
      return { pintados };
    });
    const c = await leerCaja(page);
    ver('crear: dos series, una caja por zona', c && c.nSeries === 2 && c.opc.porCategoria, c);
    ver('crear: la celda vacía (B4) no cuenta como 0', c && c.norte25.n === 5 && Math.abs(c.norte25.q1 - cuartil(de(v25, 'Norte'), 0.25, true)) < 1e-9, c && c.norte25);
    ver('crear: cuartiles exclusivos como CUARTIL.EXC', c && ['q1', 'med', 'q3'].every((k, i) => Math.abs(c.norte26[k] - cuartil(de(v26, 'Norte'), [0.25, 0.5, 0.75][i], true)) < 1e-9), c && c.norte26);
    ver('crear: 90 queda como valor atípico de Sur 2025', c && c.sur25.atip.join() === '90' && c.sur25.max === 24, c && c.sur25);
    ver('crear: se dibuja sin errores', !errores.length && r.pintados > 500, { errores, r });
    salida = await exportar(page, dir, 'caja.xlsx');
    ver('exportar: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── 2. El archivo exportado: chartEx boxWhisker con sus opciones e imagen de respaldo ──
  const z = leerZip(fs.readFileSync(salida));
  const exKey = Object.keys(z).find(k => /^xl\/charts\/chartEx\d+\.xml$/.test(k));
  const ex = exKey ? z[exKey].toString('utf8') : '';
  const dib = Object.keys(z).filter(k => /^xl\/drawings\/drawing\d+\.xml$/.test(k)).map(k => z[k].toString('utf8')).join('');
  ver('exportar: va como caja y bigotes nativo (dos series boxWhisker)', (ex.match(/layoutId="boxWhisker"/g) || []).length === 2, ex.slice(0, 400));
  ver('exportar: cuartil exclusivo, línea y marca de la media, atípicos', /quartileMethod="exclusive"/.test(ex) && /meanLine="1"/.test(ex) && /meanMarker="1"/.test(ex) && /outliers="1"/.test(ex) && /nonoutliers="0"/.test(ex), (ex.match(/<cx:layoutPr>[\s\S]*?<\/cx:layoutPr>/) || [''])[0]);
  ver('exportar: los rangos de la hoja (categorías, valores y nombres)', /<cx:f>[^<]*\$A\$2:\$A\$13<\/cx:f>/.test(ex) && /<cx:f>[^<]*\$B\$2:\$B\$13<\/cx:f>/.test(ex) && /<cx:f>[^<]*\$C\$2:\$C\$13<\/cx:f>/.test(ex) && /<cx:f>[^<]*\$C\$1<\/cx:f>/.test(ex), ex.match(/<cx:f>[^<]*<\/cx:f>/g));
  ver('exportar: la celda vacía no va como punto (5 de Norte 2025 + Sur)', !/<cx:numDim type="val"><cx:f>[^<]*\$B\$2:\$B\$13<\/cx:f><cx:lvl[^>]*>(?:(?!<\/cx:lvl>).)*<cx:pt idx="2">/.test(ex), (ex.match(/\$B\$2:\$B\$13<\/cx:f><cx:lvl[\s\S]{0,300}/) || [''])[0]);
  ver('exportar: con imagen de respaldo y nombre "Gráfico"', /<mc:Fallback>/.test(dib) && /name="Gráfico 1"/.test(dib) && !/name="Mapa 1"/.test(dib), dib.slice(0, 300));

  // ── 3. Volver a abrir el archivo exportado ──
  {
    const { page, errores } = await abrir(b, salida);
    const c = await leerCaja(page);
    ver('reabrir: sigue siendo caja y bigotes con dos series', c && c.nSeries === 2 && c.nombres.join('|') === 'Ventas 2025|Ventas 2026', c);
    ver('reabrir: conserva las opciones (exclusivo, por categoría, línea de la media)', c && c.opc.metodo === 'exclusive' && c.opc.porCategoria && c.opc.lineaMedia && c.opc.media && c.opc.atipicos && !c.opc.interiores, c && c.opc);
    ver('reabrir: los rangos quedan enlazados a la hoja', c && /B2:B13$/.test(c.refs[0]) && /C2:C13$/.test(c.refs[1]) && /A2:A13$/.test(c.etq), c);
    ver('reabrir: los mismos cuartiles (celda vacía fuera)', c && c.norte25.n === 5 && Math.abs(c.norte25.med - cuartil(de(v25, 'Norte'), 0.5, true)) < 1e-9, c && c.norte25);
    ver('reabrir: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── 4. Como lo guarda Excel: rangos en nombres _xlchart.*, cuartil inclusivo y sin media ──
  {
    const partes = Object.assign({}, z);
    let n = 0; const nombres = [];
    let x = ex.replace(/<cx:f>([^<]*)<\/cx:f>/g, (m, f) => { const nom = '_xlchart.v1.' + (n++); nombres.push([nom, f]); return '<cx:f>' + nom + '</cx:f>'; });
    x = x.replace(/quartileMethod="exclusive"/g, 'quartileMethod="inclusive"').replace(/meanLine="1"/g, 'meanLine="0"').replace(/meanMarker="1"/g, 'meanMarker="0"').replace(/nonoutliers="0"/g, 'nonoutliers="1"');
    partes[exKey] = Buffer.from(x, 'utf8');
    const def = nombres.map(([nom, f]) => '<definedName name="' + nom + '" hidden="1">' + f.replace(/&/g, '&amp;').replace(/'/g, '&apos;') + '</definedName>').join('');
    let wbx = partes['xl/workbook.xml'].toString('utf8');
    wbx = /<definedNames>/.test(wbx) ? wbx.replace('<definedNames>', '<definedNames>' + def) : wbx.replace('</sheets>', '</sheets><definedNames>' + def + '</definedNames>');
    partes['xl/workbook.xml'] = Buffer.from(wbx, 'utf8');
    const excel = path.join(dir, 'caja-excel.xlsx'); fs.writeFileSync(excel, armarZip(partes));
    const { page, errores } = await abrir(b, excel);
    const c = await leerCaja(page);
    ver('excel: lee los rangos de los nombres _xlchart.*', c && /B2:B13$/.test(c.refs[0]) && /C2:C13$/.test(c.refs[1]) && /A2:A13$/.test(c.etq), c);
    ver('excel: cuartil inclusivo, sin media y con puntos interiores', c && c.opc.metodo === 'inclusive' && !c.opc.lineaMedia && c.opc.media === false && c.opc.interiores, c && c.opc);
    ver('excel: cuartiles inclusivos como CUARTIL.INC', c && ['q1', 'med', 'q3'].every((k, i) => Math.abs(c.norte26[k] - cuartil(de(v26, 'Norte'), [0.25, 0.5, 0.75][i], false)) < 1e-9), c && c.norte26);
    ver('excel: sin errores de página', !errores.length, errores);
    await page.close();
  }

  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

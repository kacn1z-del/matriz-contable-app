// Embudo de ventas y Visión financiera como en Excel:
// - series de dispersión encima de un gráfico de áreas: su X es la posición en el eje de categorías y puede
//   caer entre dos (2,45), así se dibujan las líneas negras y las etiquetas sueltas;
// - etiquetas "Valor desde celdas" (c15:datalabelsRange) con el formato de la celda (100 %, 60 %…),
//   con su tamaño, negrita, color y posición;
// - una celda con coma decimal (135,969) no se vuelve 135969; cuadrícula sin línea = sin cuadrícula;
//   áreas de borde a borde (midCat);
// - Visión: categorías Actual y Metas, sin girar (rot="-60000000" es "automático") y ejes sin rótulos (tickLblPos none).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const DIR = path.resolve(__dirname, '../../assets/plantillas');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 700))); }

async function abrir(b, archivo) {
  const page = await b.newPage({ viewport: { width: 1300, height: 850 } });
  const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  await page.setInputFiles('#excelFileInput', path.join(DIR, archivo));
  await page.waitForFunction(() => /importado/i.test(document.getElementById('saveStatus').textContent), null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  return { page, errores };
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

  // ── Embudo de ventas ──
  {
    const { page, errores } = await abrir(b, 'plantilla-embudoventas.xlsx');
    const r = await page.evaluate(() => {
      const h = 'Embudo de ventas', g = sheetGraficos[h].filter(x => x.tipo)[0];
      activeSheet = h;
      const d = datosDeGrafico(g);
      const s = n => d.series.find(x => x.nombre === n) || {};
      const cfgDe = n => g.seriesCfg[d.series.findIndex(x => x.nombre === n)] || {};
      const textos = n => { const c = cfgDe(n); return c.etqRango ? textosMostradosRango(c.etqRango) : []; };
      const negras = d.series.filter((x, i) => x.puntosXY && !(g.seriesCfg[i] || {}).sinLinea && x.puntosXY.length > 2);
      return {
        porc: textos('Porcentajes'), etapas: textos('Totales por etapa 2'), perdidos: textos('Perdidos'), noCal: textos('No calificados'), ganados: textos('Punto de ganados'),
        xPorc: (s('Porcentajes').puntosXY || []).map(p => +p.x.toFixed(2)), yNoCal: (s('No calificados').puntosXY || []).map(p => p.y),
        negras: negras.length, xNegra: negras[0] ? +negras[0].puntosXY[0].x.toFixed(2) : null,
        estiloPorc: { tam: cfgDe('Porcentajes').etqTam, neg: cfgDe('Porcentajes').etqNegrita, color: cfgDe('Porcentajes').etqColor, pos: cfgDe('Porcentajes').etqPos },
        marcaGanados: cfgDe('Punto de ganados').tamMarca, cuadricula: g.cuadricula, sobreMarcas: !!g.sobreMarcas,
        nativo: xmlGraficoNativo(g, d, h)
      };
    });
    ver('embudo: los porcentajes salen de las celdas con su formato (100%, 60%, 40%, 6%)', r.porc.join('|').replace(/\s/g, '') === '100%|60%|40%|6%', r.porc);
    ver('embudo: las etapas dicen "IDENTIFICADOS 250", "CONTACTADOS 150"…', /^IDENTIFICADOS 250$/.test(r.etapas[0]) && /^CONTACTADOS 150$/.test(r.etapas[1]) && r.etapas.length === 4, r.etapas);
    ver('embudo: perdidos, no calificados y ganados con su texto', r.perdidos.join('|') === 'PERDIDOS 20|PERDIDOS 15|PERDIDOS 35' && r.noCal[0] === 'NO CALIFICADOS 9' && r.ganados[0] === '15', r);
    ver('embudo: la X va entre categorías (2,45 → posición 1,45)', r.xPorc.join() === '1.45,2.45,3.45,4.35', r.xPorc);
    ver('embudo: "No calificados" queda en 135,969 (coma decimal, no 135969)', r.yNoCal.length === 1 && Math.abs(r.yNoCal[0] - 135.969) < 0.01, r.yNoCal);
    ver('embudo: las dos líneas negras se dibujan con sus puntos sueltos', r.negras === 2 && r.xNegra === 0.8, r);
    ver('embudo: etiquetas de 20 pt, negrita, blancas y arriba del punto', r.estiloPorc.tam === 20 && r.estiloPorc.neg && /^#ffffff$/i.test(r.estiloPorc.color) && r.estiloPorc.pos === 't', r.estiloPorc);
    ver('embudo: el círculo de ganados es grande (marcador de 62)', r.marcaGanados === 62, r.marcaGanados);
    ver('embudo: sin cuadrícula (la de Excel no tiene línea) y áreas de borde a borde', r.cuadricula === 'no' && r.sobreMarcas, r);
    ver('embudo: al exportar va como imagen (un gráfico nativo movería los puntos sueltos)', r.nativo === null, (r.nativo || '').slice(0, 200));
    ver('embudo: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Visión financiera ──
  {
    const { page, errores } = await abrir(b, 'plantilla-vision.xlsx');
    const r = await page.evaluate(() => {
      const h = 'Visión financiera', g = sheetGraficos[h].filter(x => x.tipo)[0];
      activeSheet = h;
      const d = datosDeGrafico(g);
      return { cats: d.labels, rot: g.rotarEtiquetas || 0, ejeOculto: !!g.ejeOculto, ejeCatOculto: !!g.ejeCatOculto, n: d.series.length, casa: d.series[0].valores };
    });
    ver('visión: las barras dicen Actual y Metas (no 1 y 2)', r.cats.join() === 'Actual,Metas', r.cats);
    ver('visión: las categorías no se giran (rot "-60000000" es automático)', r.rot === 0, r.rot);
    ver('visión: el eje de valores no tiene rótulos, como en Excel', r.ejeOculto && !r.ejeCatOculto, r);
    ver('visión: 6 rubros en colones', r.n === 6 && r.casa[0] === 1250000, r);
    ver('visión: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Una plantilla con categorías giradas de verdad sigue girada ──
  {
    const { page } = await abrir(b, 'plantilla-pesoperdida.xlsx');
    const r = await page.evaluate(() => { const g = sheetGraficos['Control de peso'].filter(x => x.tipo)[0]; return { sobre: !!g.sobreMarcas, meta: (g.seriesCfg[2] || {}).etqPuntos }; });
    ver('peso: áreas de borde a borde y "PESO META" a la derecha del punto, en 13 pt', r.sobre && r.meta && r.meta[0] && r.meta[0].pos === 'r' && r.meta[0].tam === 13, r);
    await page.close();
  }

  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

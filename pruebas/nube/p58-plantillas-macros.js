// Las dos plantillas con macros (assets/plantillas/*.xlsm): se abren, se habilitan las macros y se
// prueban sus botones como lo haría una persona. Revisa también lo que esas plantillas destaparon:
// Range.Value2 con fechas, teléfonos con espacios como texto, SI(...;"Quedan "&(n)&" premios";...),
// formato condicional con FILA() y reglas que solo pintan letra o solo relleno, números de las filas
// inmovilizadas y botones con macro que no quedan seleccionados.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const DIR = path.resolve(__dirname, '../../assets/plantillas');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 600))); }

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
  const hab = page.getByRole('button', { name: 'Habilitar contenido' });
  if (await hab.count()) await hab.first().click();
  await page.waitForTimeout(800);
  return { page, errores };
}
async function boton(page, texto, espera) {
  await page.locator('.forma-float', { hasText: texto }).first().click();
  await page.waitForTimeout(espera || 1500);
}
async function escribir(page, pares) {
  for (const [id, txt] of pares) { await page.locator('#cell_' + id).click(); await page.keyboard.type(txt); await page.keyboard.press('Enter'); }
}
const val = (page, h, id) => page.evaluate(([h, id]) => String(computeValueEnHoja(h, id)), [h, id]);

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });

  // ── Registro con formulario ──
  {
    const { page, errores } = await abrir(b, 'plantilla-registroformulario.xlsm');
    await boton(page, 'Guardar pedido');
    const r1 = await page.evaluate(() => ({
      estado: String(computeValueEnHoja('Formulario', 'C20')), n: String(computeValueEnHoja('Registros', 'B32')),
      tel: valorDeCeldaMotor('Registros', 'E32'),
      sel: !!document.querySelector('.forma-float.sel')
    }));
    ver('registro: Guardar pedido anota la ficha de ejemplo (la fecha pasa por Value2 sin trabar la macro)', /^Pedido N° 27 guardado/.test(r1.estado) && r1.n === '27', r1);
    ver('registro: el teléfono con espacios queda como texto, no como número', r1.tel && r1.tel.k === 's' && r1.tel.v === '+56 9 5555 0142', r1);
    ver('registro: tocar un botón con macro no lo deja seleccionado con la barra de edición', !r1.sel, r1);
    // Fecha mala: sin guiones no es fecha, la macro avisa y no guarda
    await escribir(page, [['C12', 'Luis'], ['G12', '21112026'], ['C15', 'Pan'], ['E15', '2'], ['G15', '1500']]);
    await boton(page, 'Guardar pedido');
    const r2 = { estado: await val(page, 'Formulario', 'C20'), b33: await val(page, 'Registros', 'B33') };
    ver('registro: con una fecha sin guiones avisa "Revisa la fecha" y no guarda', /^Revisa la fecha en Fecha de entrega/.test(r2.estado) && r2.b33 === '', r2);
    await boton(page, 'Limpiar');
    await escribir(page, [['C12', 'Ana Mora'], ['E12', '8888 1234'], ['G12', '05-01-2027'], ['C15', 'Torta tres leches'], ['E15', '1'], ['G15', '18000']]);
    await boton(page, 'Guardar pedido');
    await boton(page, 'Ver registros', 2000);
    const r3 = await page.evaluate(() => {
      const t = id => document.getElementById('cell_' + id).textContent, col = id => getComputedStyle(document.getElementById('cell_' + id)).color, fondo = id => getComputedStyle(document.getElementById('cell_' + id)).backgroundColor;
      const heads = [...document.querySelectorAll('#sheetTable td.rowhead.frozen-row-head')].map(td => { const r = td.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === td || td.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
      const precio = document.getElementById('cell_I5');
      return { hoja: activeSheet, b33: t('B33'), c33: t('C33'), f33: t('F33'), d33: t('D33'),
        k27: col('K27'), k29: col('K29'), b27: col('B27'), d28: col('D28'), f27: fondo('D27'), f28: fondo('D28'),
        cabecerasVisibles: heads, precioRelleno: precio ? parseFloat(getComputedStyle(precio).paddingRight) : -1 };
    });
    ver('registro: Ver registros lleva a la hoja y la fila nueva trae fecha y hora y la entrega con formato', r3.hoja === 'Registros' && r3.b33 === '28' && /^\d\d-\d\d-\d{4} \d\d:\d\d$/.test(r3.c33) && r3.f33 === '05-01-2027' && r3.d33 === 'Ana Mora', r3);
    ver('formato condicional: "Pendiente" anaranjado y "Pagado" turquesa (la regla de solo relleno no cambia la letra)', r3.k27 === 'rgb(255, 122, 26)' && r3.k29 === 'rgb(61, 214, 198)' && r3.d28 === 'rgb(243, 245, 247)', r3);
    ver('formato condicional con FILA(): filas alternas (la 27 sin franja, la 28 con franja)', r3.f27 !== r3.f28 && r3.f28 === 'rgb(29, 34, 41)', r3);
    ver('filas inmovilizadas: sus números (1–5) quedan encima al desplazar', r3.cabecerasVisibles.length === 5 && r3.cabecerasVisibles.every(Boolean), r3);
    ver('encabezado con filtro: deja lugar al botón (no tapa "PRECIO")', r3.precioRelleno >= 16, r3);
    ver('registro: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Sorteo de rifa ──
  {
    const { page, errores } = await abrir(b, 'plantilla-sorteorifa.xlsm');
    const antes = { b15: await val(page, 'Sorteo', 'B15'), d22: await val(page, 'Sorteo', 'D22') };
    ver('rifa: el texto "Quedan N premios" se arma con la fórmula (comillas dentro del SI)', /^Quedan \d+ premios por sortear\.$/.test(antes.b15), antes);
    await boton(page, 'Sortear', 3500);
    const s1 = { d22: await val(page, 'Sorteo', 'D22'), e22: await val(page, 'Sorteo', 'E22'), i15: await val(page, 'Sorteo', 'I15'), b15: await val(page, 'Sorteo', 'B15') };
    ver('rifa: Sortear elige ganador del premio 4 con número y avisa', s1.d22 !== '' && /^\d+$/.test(s1.e22) && /^Premio 4 de 8 sorteado: .+ \(N° \d+\)$/.test(s1.i15) && /^Quedan 4 premios/.test(s1.b15), s1);
    const ganadores = await page.evaluate(() => ['D19', 'D20', 'D21', 'D22'].map(id => String(computeValueEnHoja('Sorteo', id))));
    ver('rifa: con "No" en ¿Puede ganar más de una vez?, nadie repite', new Set(ganadores).size === ganadores.length, ganadores);
    await boton(page, 'Reiniciar');
    const r1 = { i15: await val(page, 'Sorteo', 'I15'), d19: await val(page, 'Sorteo', 'D19') };
    ver('rifa: el primer Reiniciar solo pide confirmar', /^¿Seguro\?/.test(r1.i15) && r1.d19 !== '', r1);
    await boton(page, 'Reiniciar');
    const r2 = { i15: await val(page, 'Sorteo', 'I15'), d19: await val(page, 'Sorteo', 'D19'), d22: await val(page, 'Sorteo', 'D22'), b15: await val(page, 'Sorteo', 'B15') };
    ver('rifa: el segundo Reiniciar borra a los ganadores', /^Sorteo reiniciado/.test(r2.i15) && r2.d19 === '' && r2.d22 === '' && /^Quedan 8 premios/.test(r2.b15), r2);
    ver('rifa: sin errores de página', !errores.length, errores);
    await page.close();
  }

  // ── Piezas sueltas del motor ──
  {
    const page = await b.newPage();
    await page.route(/^https?:/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
    await page.goto('file://' + HTML);
    await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
    const m = await page.evaluate(() => ({
      tel: valorMotorDeTexto('+56 9 5555 0142'), miles: valorMotorDeTexto('1 234 567'), dec: valorMotorDeTexto('1 234,5')
    }));
    ver('números con espacios: "1 234 567" es número y "+56 9 5555 0142" es texto', m.tel.k === 's' && m.miles.k === 'n' && m.miles.v === 1234567 && m.dec.k === 'n', m);
  }
  await b.close();
  console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0');
  process.exit(fallos ? 1 : 0);
})();

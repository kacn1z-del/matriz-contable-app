// «Abrir con… Matriz Contable» en el celular: el Excel que llega a la app nativa
// (src/services/archivoEntrante.js) y se le pasa a la hoja con window.abrirArchivoNativo.
// La parte nativa se prueba con módulos simulados (Linking y expo-file-system); la de la hoja en Chromium.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 500))); }

// Un .xlsx de verdad, armado con la misma librería de Excel
const XLSX = require('xlsx-js-style');
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Cuenta', 'Monto'], ['Caja', 1500], ['Bancos', 2500], ['Total', { f: 'SUM(B2:B3)' }]]), 'Saldos');
const XLSX_B64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
const XLS_B64 = XLSX.write(wb, { type: 'base64', bookType: 'biff8' });

// ── Parte nativa, con Linking y expo-file-system simulados ──
function cargarModulo(archivos, inicial) {
  const src = fs.readFileSync(path.resolve(__dirname, '../../src/services/archivoEntrante.js'), 'utf8')
    .replace(/^import .*$/mg, '').replace(/^export /mg, '');
  const oyentesUrl = [], copias = [], borrados = [];
  const Linking = { getInitialURL: () => Promise.resolve(inicial || null), addEventListener: (ev, f) => { oyentesUrl.push(f); return { remove() {} }; } };
  const FileSystem = {
    cacheDirectory: 'file:///cache/', EncodingType: { Base64: 'base64' },
    copyAsync: async ({ from, to }) => { copias.push([from, to]); archivos[to] = archivos[from]; },
    readAsStringAsync: async (ruta) => { if (!(ruta in archivos)) throw new Error('no existe ' + ruta); return archivos[ruta]; },
    deleteAsync: async (r) => { borrados.push(r); }
  };
  const m = new Function('Linking', 'FileSystem', src + '; return { esArchivoEntrante, leerArchivoEntrante, escucharArchivosEntrantes, hayArchivoPendiente, tomarArchivoPendiente, alLlegarArchivo };')(Linking, FileSystem);
  return Object.assign(m, { oyentesUrl, copias, borrados });
}

(async () => {
  const IOS = 'file:///var/mobile/Containers/Data/Application/X/Documents/Inbox/Planilla%20de%20noviembre.xlsx';
  const AND = 'content://com.whatsapp.provider.media/item/12345';
  const archivos = { [IOS]: XLSX_B64, [AND]: XLS_B64, 'content://com.android.externalstorage.documents/document/primary%3ADownload%2FSaldos.xlsx': XLSX_B64 };
  let m = cargarModulo(archivos, IOS);
  ver('Reconoce enlaces de archivo (file:// y content://) y no otros', m.esArchivoEntrante(IOS) && m.esArchivoEntrante(AND) && !m.esArchivoEntrante('https://x.cr') && !m.esArchivoEntrante(null), null);
  let llamados = 0; m.alLlegarArchivo(() => llamados++);
  m.escucharArchivosEntrantes();
  await new Promise(r => setTimeout(r, 30));
  ver('iPhone: al abrir la app con un Excel queda pendiente y avisa', m.hayArchivoPendiente() && llamados === 1, llamados);
  let a = m.tomarArchivoPendiente();
  ver('iPhone: el nombre sale del archivo (con espacios) y el contenido en base64', a.nombre === 'Planilla de noviembre.xlsx' && a.base64 === XLSX_B64, a && a.nombre);
  ver('Una vez tomado ya no queda pendiente', !m.hayArchivoPendiente() && m.tomarArchivoPendiente() === null, null);
  m.oyentesUrl[0]({ url: AND });
  await new Promise(r => setTimeout(r, 30));
  a = m.tomarArchivoPendiente();
  ver('Android (WhatsApp, sin nombre): se copia a la caché, se lee y se borra la copia', m.copias.length === 1 && m.copias[0][0] === AND && m.borrados.length === 1 && a && a.base64 === XLS_B64, { copias: m.copias, borrados: m.borrados });
  ver('Android sin extensión: la deduce del contenido (Excel 97 → .xls)', a && a.nombre === 'Archivo recibido.xls', a && a.nombre);
  m.oyentesUrl[0]({ url: 'content://com.android.externalstorage.documents/document/primary%3ADownload%2FSaldos.xlsx' });
  await new Promise(r => setTimeout(r, 30));
  a = m.tomarArchivoPendiente();
  ver('Android con nombre en el enlace: lo usa', a && a.nombre === 'Saldos.xlsx', a && a.nombre);
  m.oyentesUrl[0]({ url: 'https://ejemplo.cr/algo' });
  m.oyentesUrl[0]({ url: 'content://roto/1' });
  await new Promise(r => setTimeout(r, 30));
  ver('Enlaces que no son archivos, o que no se pueden leer, no hacen nada', !m.hayArchivoPendiente(), null);

  // app.json: tipos de archivo para iPhone y Android
  const cfg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../app.json'), 'utf8')).expo;
  const tipos = (cfg.ios.infoPlist.CFBundleDocumentTypes || [])[0] || {};
  ver('iPhone: declara xlsx, xls, xlsm, ods y csv (como opción, no como app principal)', ['org.openxmlformats.spreadsheetml.sheet', 'com.microsoft.excel.xls', 'org.openxmlformats.spreadsheetml.sheet.macroenabled', 'org.oasis-open.opendocument.spreadsheet', 'public.comma-separated-values-text'].every(t => tipos.LSItemContentTypes.includes(t)) && tipos.LSHandlerRank === 'Alternate' && cfg.ios.infoPlist.LSSupportsOpeningDocumentsInPlace === false, tipos);
  const filtro = (cfg.android.intentFilters || [])[0] || {};
  ver('Android: «Abrir con» para los mismos tipos', filtro.action === 'VIEW' && ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv'].every(t => filtro.data.some(d => d.scheme === 'content' && d.mimeType === t)), filtro);

  // ── Parte de la hoja ──
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  for (const temprano of [false, true]) {
    const page = await b.newPage({ viewport: { width: 400, height: 800 } });
    const errores = []; page.on('pageerror', e => errores.push(e.message)); page.on('dialog', d => d.accept());
    await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
    await page.route(/^https?:/, r => /xlsx/.test(r.request().url()) ? r.fallback() : r.abort());
    await page.addInitScript(([temprano, b64]) => {
      try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {}
      // Si la app nativa lo inyecta antes de que la hoja termine de arrancar, queda esperando
      if (temprano) window.__archivoNativoPendiente = { base64: b64, nombre: 'Saldos.xlsx' };
    }, [temprano, XLSX_B64]);
    await page.goto('file://' + HTML);
    await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX && document.getElementById('cell_A1'), null, { timeout: 60000 });
    if (!temprano) {
      await page.waitForTimeout(1500);
      await page.evaluate(b64 => window.abrirArchivoNativo(b64, 'Saldos.xlsx'), XLSX_B64);
    }
    await page.waitForFunction(() => typeof sheets !== 'undefined' && sheets.indexOf('Saldos') !== -1 && document.getElementById('cell_B4') && /4/.test(document.getElementById('cell_B4').textContent), null, { timeout: 30000 }).catch(() => {});
    const r = await page.evaluate(() => ({ hojas: sheets.slice(), a2: sheetData.Saldos && sheetData.Saldos.A2, total: (document.getElementById('cell_B4') || {}).textContent }));
    ver(temprano ? 'Hoja: si el archivo llegó antes de que terminara de cargar, lo abre igual' : 'Hoja: abre el Excel que le pasa la app (hojas, datos y fórmulas)', r.hojas.includes('Saldos') && r.a2 === 'Caja' && /4\D?000/.test(r.total), r);
    ver('Sin errores en la página', errores.length === 0, errores);
    await page.close();
  }
  const page = await b.newPage();
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof abrirArchivoNativo === 'function', null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  const msg = await page.evaluate(() => new Promise(res => { window.aviso = t => res(String(t)); abrirArchivoNativo(btoa('hola'), 'foto.jpg'); setTimeout(() => res(''), 3000); }));
  ver('Un archivo que no es hoja de cálculo avisa en vez de abrirse', /no es una hoja de cálculo/.test(msg), msg);
  await b.close();
  console.log('FALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

// Libros de Excel con contraseña: la prueba arma los archivos cifrados igual que Excel
// ("standard" de Excel 2007 con la contraseña por defecto, y "agile" de Excel 2010+ con AES-256/SHA-512),
// los importa y revisa que se pida la contraseña, que una equivocada no pase y que cancelar no importe nada.
//   node p13-contrasena.js        HTML=/ruta/app.html node p13-contrasena.js
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const XLSX = require('xlsx-js-style');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
const LIB = require.resolve('xlsx-js-style/dist/xlsx.bundle.js');
let fallos = 0;
function ver(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → obtuve ' + JSON.stringify(obtenido).slice(0, 300) + ', esperaba ' + JSON.stringify(esperado).slice(0, 300)));
}

// ── Cifrar como Excel (MS-OFFCRYPTO) ──
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const utf16 = t => Buffer.from(t, 'utf16le');
const sha = (alg, ...p) => crypto.createHash(alg).update(Buffer.concat(p)).digest();
const ajustar = (b, n, r) => b.length >= n ? b.subarray(0, n) : Buffer.concat([b, Buffer.alloc(n - b.length, r)]);
const aes = (modo, clave, iv, datos) => { const c = crypto.createCipheriv('aes-' + clave.length * 8 + '-' + modo, clave, modo === 'ecb' ? null : iv); c.setAutoPadding(false); return Buffer.concat([c.update(datos), c.final()]); };
const a16 = b => b.length % 16 ? Buffer.concat([b, Buffer.alloc(16 - b.length % 16)]) : b;
const tam64 = n => { const b = Buffer.alloc(8); b.writeUInt32LE(n); return b; };
function contenedor(info, paquete) {
  const cfb = XLSX.CFB.utils.cfb_new();
  XLSX.CFB.utils.cfb_add(cfb, '/EncryptionInfo', info);
  XLSX.CFB.utils.cfb_add(cfb, '/EncryptedPackage', paquete);
  return Buffer.from(XLSX.CFB.write(cfb, { type: 'buffer' }));
}
function cifrarStandard(zip, clave) {
  const sal = crypto.randomBytes(16);
  let h = sha('sha1', sal, utf16(clave));
  for (let i = 0; i < 50000; i++) h = sha('sha1', u32(i), h);
  h = sha('sha1', h, u32(0));
  const x1 = Buffer.alloc(64, 0x36), x2 = Buffer.alloc(64, 0x5c);
  for (let i = 0; i < h.length; i++) { x1[i] ^= h[i]; x2[i] ^= h[i]; }
  const k = Buffer.concat([sha('sha1', x1), sha('sha1', x2)]).subarray(0, 16);
  const verif = crypto.randomBytes(16);
  const csp = utf16('Microsoft Enhanced RSA and AES Cryptographic Provider\0');
  const cab = Buffer.concat([u32(0x24), u32(0), u32(0x660E), u32(0x8004), u32(128), u32(0x18), u32(0), u32(0), csp]);
  const verificador = Buffer.concat([u32(16), sal, aes('ecb', k, null, verif), u32(20), aes('ecb', k, null, a16(sha('sha1', verif)))]);
  const info = Buffer.concat([Buffer.from([4, 0, 2, 0]), u32(0x24), u32(cab.length), cab, verificador]);
  return contenedor(info, Buffer.concat([tam64(zip.length), aes('ecb', k, null, a16(zip))]));
}
function cifrarAgile(zip, clave) {
  const salD = crypto.randomBytes(16), salK = crypto.randomBytes(16), claveP = crypto.randomBytes(32);
  let h = sha('sha512', salK, utf16(clave));
  for (let i = 0; i < 100000; i++) h = sha('sha512', u32(i), h);
  const kDe = bk => ajustar(sha('sha512', h, Buffer.from(bk)), 32, 0x36);
  const entrada = crypto.randomBytes(16);
  const eIn = aes('cbc', kDe([0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79]), salK, entrada);
  const eHash = aes('cbc', kDe([0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e]), salK, sha('sha512', entrada));
  const eClave = aes('cbc', kDe([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6]), salK, claveP);
  const partes = [];
  for (let i = 0, o = 0; o < zip.length; i++, o += 4096) partes.push(aes('cbc', claveP, ajustar(sha('sha512', salD, u32(i)), 16, 0x36), a16(zip.subarray(o, o + 4096))));
  const comun = 'saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512"';
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="http://schemas.microsoft.com/office/2006/keyEncryptor/password">' +
    '<keyData ' + comun + ' saltValue="' + salD.toString('base64') + '"/><keyEncryptors><keyEncryptor uri="http://schemas.microsoft.com/office/2006/keyEncryptor/password">' +
    '<p:encryptedKey spinCount="100000" ' + comun + ' saltValue="' + salK.toString('base64') + '" encryptedVerifierHashInput="' + eIn.toString('base64') + '" encryptedVerifierHashValue="' + eHash.toString('base64') + '" encryptedKeyValue="' + eClave.toString('base64') + '"/>' +
    '</keyEncryptor></keyEncryptors></encryption>';
  return contenedor(Buffer.concat([Buffer.from([4, 0, 4, 0]), u32(0x40), Buffer.from(xml)]), Buffer.concat([tam64(zip.length), ...partes]));
}

// ── El libro de prueba (más de 4096 bytes, para que el cifrado "agile" use varios tramos) ──
function libro(bookType) {
  const wb = XLSX.utils.book_new();
  const filas = [['Cuenta', 'Monto'], ['Caja', 1234.5], ['Bancos ñandú €', 200]];
  for (let i = 0; i < 300; i++) filas.push(['Línea ' + i, i * 3]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), 'Datos');
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType }));
}

function estadoBanco() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Fecha', 'Descripción', 'Monto'], ['05/01/2026', 'Depósito cliente', 1500], ['07/01/2026', 'Pago proveedor', -300]]), 'Banco');
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p13-'));
  const zip = libro('xlsx');
  const archivos = {
    porDefecto: ['solo-lectura.xlsx', cifrarStandard(zip, 'VelvetSweatshop')],
    agile: ['con-clave.xlsx', cifrarAgile(zip, 'Clave ñ 123')],
    xls: ['viejo.xls', libro('biff8')],
    banco: ['banco.xlsx', cifrarAgile(estadoBanco(), 'Banco 2026')]
  };
  for (const k in archivos) fs.writeFileSync(path.join(dir, archivos[k][0]), archivos[k][1]);
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = [], avisos = []; page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', d => { avisos.push(d.message()); d.accept(); });
  await page.route(/xlsx(-js-style)?[@\/].*\.js/, r => r.fulfill({ body: fs.readFileSync(LIB, 'utf8'), contentType: 'application/javascript' }));
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && window.XLSX, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const limpiar = () => page.evaluate(() => { document.querySelectorAll('[role=dialog].show').forEach(x => x.classList.remove('show')); document.getElementById('saveStatus').textContent = ''; });
  const importado = () => page.waitForFunction(() => /Excel importado/.test(document.getElementById('saveStatus').textContent), null, { timeout: 60000 });
  const valores = () => page.evaluate(() => { const h = sheets.find(n => /^Datos/.test(n)); return h ? [sheetData[h].B2, sheetData[h].A3, sheetData[h].B303] : null; });
  // (el panel se cierra quitándole "show"; su contenido queda en la página)
  const panel = () => page.evaluate(() => { const ov = document.getElementById('mcrPanelOv'), c = document.getElementById('cifClave'); if (!c || !ov || !ov.classList.contains('show')) return null; return (ov.querySelector('.mcrNota') || {}).textContent || ''; });
  const boton = t => page.evaluate(t => { const x = Array.from(document.querySelectorAll('#mcrPanelOv button')).find(b => b.textContent.trim() === t); if (x) x.click(); return !!x; }, t);

  // 1) Contraseña por defecto de Excel ("solo lectura"): se abre sin preguntar
  await limpiar();
  await page.setInputFiles('#excelFileInput', path.join(dir, archivos.porDefecto[0]));
  await importado();
  ver('con la contraseña por defecto se abre sin preguntar', [await panel(), await valores()], [null, ['1234.5', 'Bancos ñandú €', '897']]);

  // 2) Con contraseña: la pide; una equivocada no pasa; cancelar no importa nada
  await limpiar();
  const hojasAntes = await page.evaluate(() => sheets.length);
  await page.setInputFiles('#excelFileInput', path.join(dir, archivos.agile[0]));
  await page.waitForFunction(() => !!document.getElementById('cifClave') && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 });
  ver('pide la contraseña y nombra el archivo', /con-clave\.xlsx.*protegido con contraseña/.test(await panel()), true);
  await boton('Cancelar');
  await page.waitForTimeout(500);
  ver('al cancelar no se importa nada', [await page.evaluate(() => sheets.length), await page.evaluate(() => document.getElementById('saveStatus').textContent)], [hojasAntes, '']);

  await page.setInputFiles('#excelFileInput', path.join(dir, archivos.agile[0]));
  await page.waitForFunction(() => !!document.getElementById('cifClave') && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 });
  await page.fill('#cifClave', 'clave ñ 123');
  await boton('Aceptar');
  await page.waitForFunction(() => { const c = document.getElementById('cifClave'); return c && !c.value; }, null, { timeout: 30000 });
  ver('una contraseña equivocada (mayúscula distinta) no pasa y vuelve a pedirla', /no es correcta/.test(await panel()), true);
  await page.fill('#cifClave', 'Clave ñ 123');
  await boton('Aceptar');
  await importado();
  ver('con la contraseña correcta se importa (AES-256, varios tramos, ñ y €)', await valores(), ['1234.5', 'Bancos ñandú €', '897']);

  // 3) Un .xls de los de antes (también es un contenedor CFB, pero sin cifrar) sigue entrando igual
  await limpiar();
  await page.setInputFiles('#excelFileInput', path.join(dir, archivos.xls[0]));
  await importado();
  ver('un .xls sin contraseña entra como siempre', [await panel(), await valores()], [null, ['1234.5', 'Bancos ñandú €', '897']]);

  // 4) Estado de cuenta del banco con contraseña (conciliación bancaria): también la pide
  await limpiar();
  const hojasAntesBanco = await page.evaluate(() => sheets.length);
  await page.setInputFiles('#bankFileInput', path.join(dir, archivos.banco[0]));
  await page.waitForFunction(() => !!document.getElementById('cifClave') && document.getElementById('mcrPanelOv').classList.contains('show'), null, { timeout: 30000 });
  ver('el estado de cuenta con contraseña la pide', /banco\.xlsx.*protegido con contraseña/.test(await panel()), true);
  await page.fill('#cifClave', 'Banco 2026');
  await boton('Aceptar');
  await page.waitForFunction(n => sheets.length > n, hojasAntesBanco, { timeout: 30000 });
  ver('y con la contraseña arma la hoja de conciliación con los movimientos', await page.evaluate(() => { const d = sheetData[activeSheet]; return Object.keys(d).some(k => /Depósito cliente/.test(String(d[k]))); }), true);

  ver('sin errores en la página', errores, []);
  ver('sin avisos', avisos, []);
  await b.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('\nFALLOS ' + fallos);
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); console.log('FALLOS 1'); process.exit(1); });

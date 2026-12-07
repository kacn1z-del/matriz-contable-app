// Copia la app web (assets/) a windows/app y baja una copia de las librerías
// que la app carga de internet (Excel, PDF, Firebase), para que el .exe
// funcione también sin conexión. main.js las sirve en lugar de la red.
const fs = require('fs'), path = require('path');
const origen = path.join(__dirname, '..', 'assets'), destino = path.join(__dirname, 'app'), vendor = path.join(destino, 'vendor');
fs.rmSync(destino, { recursive: true, force: true });
fs.mkdirSync(vendor, { recursive: true });
let n = 0;
for (const f of fs.readdirSync(origen)) {
  const p = path.join(origen, f);
  if (fs.statSync(p).isFile()) { fs.copyFileSync(p, path.join(destino, f)); n++; }
}
const html = path.join(destino, 'hoja-matriz-contable.html');
if (!fs.existsSync(html)) { console.error('Falta assets/hoja-matriz-contable.html'); process.exit(1); }
console.log('App copiada a windows/app (' + n + ' archivos)');
const urls = [...new Set([...fs.readFileSync(html, 'utf8').matchAll(/<script[^>]+src="(https:\/\/[^"]+\.js)"/g)].map(m => m[1]))];
const nombreLocal = u => u.replace(/^https:\/\//, '').replace(/[^\w.-]+/g, '_');
(async () => {
  const mapa = {};
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      fs.writeFileSync(path.join(vendor, nombreLocal(u)), Buffer.from(await r.arrayBuffer()));
      mapa[u] = 'vendor/' + nombreLocal(u);
      console.log('  copia local:', u);
    } catch (e) { console.warn('  (sin copia local, se usará internet) ' + u + ': ' + e.message); }
  }
  fs.writeFileSync(path.join(destino, 'vendor.json'), JSON.stringify(mapa, null, 1));
})();

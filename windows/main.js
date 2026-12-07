// Matriz Contable CR para Windows: abre la misma app web en una ventana propia.
// La app se sirve desde http://localhost:<puerto> (no desde file://) para que
// funcionen el inicio de sesión de Firebase y el guardado local (localStorage).
const { app, BrowserWindow, shell, Menu, session, dialog } = require('electron');
const http = require('http'), fs = require('fs'), path = require('path');

const RAIZ = path.join(__dirname, 'app');
const INICIO = 'hoja-matriz-contable.html';
const PUERTO = 47321; // fijo: los datos guardados quedan ligados al puerto
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.css': 'text/css; charset=utf-8' };
let ventana = null, base = '';

// Una sola copia abierta: si se abre otra vez, se trae la ventana al frente
if (!app.requestSingleInstanceLock()) app.quit();
else app.on('second-instance', () => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); } });

function servidor(puerto) {
  return new Promise((resolver, rechazar) => {
    const s = http.createServer((req, res) => {
      let ruta = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (ruta === '/' || ruta === '') ruta = '/' + INICIO;
      // El service worker de la versión web guardaría copias viejas de la app: en escritorio no se usa
      if (ruta === '/sw.js') { res.writeHead(404); res.end(); return; }
      const archivo = path.normalize(path.join(RAIZ, ruta));
      if (!archivo.startsWith(RAIZ + path.sep)) { res.writeHead(403); res.end(); return; }
      fs.readFile(archivo, (e, datos) => {
        if (e) { res.writeHead(404); res.end('No encontrado'); return; }
        res.writeHead(200, { 'Content-Type': TIPOS[path.extname(archivo).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(datos);
      });
    });
    s.once('error', rechazar);
    s.listen(puerto, 'localhost', () => resolver(s.address().port));
  });
}

// Ventanas emergentes que la app necesita (inicio de sesión con Google/Firebase); lo demás se abre en el navegador
function esDeLaApp(url) { return url.startsWith(base); }
function esInicioSesion(url) {
  try { const h = new URL(url).hostname; return /(^|\.)accounts\.google\.com$|(^|\.)firebaseapp\.com$|(^|\.)googleapis\.com$|(^|\.)google\.com$/.test(h); } catch (e) { return false; }
}

function crearVentana() {
  ventana = new BrowserWindow({
    width: 1366, height: 860, minWidth: 900, minHeight: 600, show: false,
    title: 'Matriz Contable CR', icon: path.join(RAIZ, 'icon-512.png'), autoHideMenuBar: true, backgroundColor: '#ffffff',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  ventana.once('ready-to-show', () => { ventana.maximize(); ventana.show(); });
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (esDeLaApp(url) || esInicioSesion(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: path.join(RAIZ, 'icon-512.png') } };
    if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  ventana.webContents.on('will-navigate', (e, url) => {
    if (esDeLaApp(url) || esInicioSesion(url)) return;
    e.preventDefault(); if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url);
  });
  ventana.on('page-title-updated', (e) => e.preventDefault()); // el título de la ventana queda fijo
  ventana.on('closed', () => { ventana = null; });
  ventana.loadURL(base + INICIO);
}

function menu() {
  const plantilla = [
    { label: 'Archivo', submenu: [{ label: 'Recargar', role: 'reload' }, { type: 'separator' }, { label: 'Salir', role: 'quit' }] },
    { label: 'Editar', submenu: [{ label: 'Deshacer', role: 'undo' }, { label: 'Rehacer', role: 'redo' }, { type: 'separator' }, { label: 'Cortar', role: 'cut' }, { label: 'Copiar', role: 'copy' }, { label: 'Pegar', role: 'paste' }, { label: 'Seleccionar todo', role: 'selectAll' }] },
    { label: 'Ver', submenu: [{ label: 'Acercar', role: 'zoomIn' }, { label: 'Alejar', role: 'zoomOut' }, { label: 'Tamaño normal', role: 'resetZoom' }, { type: 'separator' }, { label: 'Pantalla completa', role: 'togglefullscreen' }, { label: 'Herramientas de desarrollo', role: 'toggleDevTools' }] },
    { label: 'Ayuda', submenu: [{ label: 'Acerca de Matriz Contable CR', click: () => dialog.showMessageBox({ type: 'info', title: 'Matriz Contable CR', message: 'Matriz Contable CR', detail: 'Versión ' + app.getVersion() + ' para Windows.' }) }] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(plantilla));
}

// Google no deja iniciar sesión desde navegadores "incrustados": se usa el identificador de Chrome solo
app.userAgentFallback = app.userAgentFallback.replace(/\s+(Electron|MatrizContable\S*|matriz-contable\S*|Matriz)\/\S+/gi, '');

// Librerías que la app pide a internet: si hay copia local (preparar.js), se sirve esa
let copiasLocales = {};
try { copiasLocales = JSON.parse(fs.readFileSync(path.join(RAIZ, 'vendor.json'), 'utf8')); } catch (e) {}

app.whenReady().then(async () => {
  let puerto;
  try { puerto = await servidor(PUERTO); }
  catch (e) {
    puerto = await servidor(0);
    dialog.showMessageBox({ type: 'warning', title: 'Matriz Contable CR', message: 'El puerto ' + PUERTO + ' está ocupado.', detail: 'La app abrió igual, pero los libros guardados en este equipo no se van a ver en esta sesión. Cerrá el programa que usa ese puerto y volvé a abrir Matriz Contable CR.' });
  }
  base = 'http://localhost:' + puerto + '/';
  try { await session.defaultSession.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] }); } catch (e) {}
  const urls = Object.keys(copiasLocales);
  if (urls.length) session.defaultSession.webRequest.onBeforeRequest({ urls: urls }, (d, responder) => {
    const local = copiasLocales[d.url];
    responder(local ? { redirectURL: base + local } : {});
  });
  menu();
  crearVentana();
});
app.on('window-all-closed', () => app.quit());

// Servidor de correo de la Recepción de facturas.
//
// Cada enlace de recepción puede tener un buzón: alias@dominio. Cuando a esa
// dirección llega un correo (por ejemplo, el que manda solo el sistema de
// facturación del cliente), este Worker toma los adjuntos XML, PDF y fotos y
// los deja en la bandeja del contador, igual que si el cliente los hubiera
// subido con el enlace.
//
// Escribe en Firestore sin cuenta, con las mismas reglas que la página de
// subir facturas: solo entra si el enlace existe y está recibiendo, y nadie
// puede leer lo que hay. Pasos para ponerlo a andar: LEEME.md.
import PostalMime from 'postal-mime';

export const MAX_DATOS = 1000000;            // base64, el mismo límite de las reglas
const MAX_ADJUNTOS = 20;

export function tipoDe(nombre, mime, inline) {
  const n = String(nombre || '').toLowerCase(), m = String(mime || '').toLowerCase();
  if (/\.xml$/.test(n) || m === 'application/xml' || m === 'text/xml') return 'xml';
  if (/\.pdf$/.test(n) || m === 'application/pdf') return 'pdf';
  // Las imágenes dentro del cuerpo (logos de la firma) no son facturas
  if (!inline && (/^image\/(jpeg|png|webp|heic|heif)$/.test(m) || /\.(jpe?g|png|webp|heic)$/.test(n))) return 'imagen';
  return '';
}

export function aBase64(buf) {
  const b = buf instanceof Uint8Array ? buf : typeof buf === 'string' ? new TextEncoder().encode(buf) : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

function idNuevo() {
  const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', r = crypto.getRandomValues(new Uint8Array(20));
  let s = ''; for (const x of r) s += c[x % c.length];
  return s;
}

function base(env) {
  const b = env.FIRESTORE_BASE || 'https://firestore.googleapis.com/v1';
  return b + '/projects/' + env.FIREBASE_PROJECT + '/databases/(default)/documents';
}
function conClave(env, url) {
  return env.FIREBASE_API_KEY ? url + (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(env.FIREBASE_API_KEY) : url;
}

async function leerBuzon(env, alias) {
  const r = await fetch(conClave(env, base(env) + '/buzones/' + encodeURIComponent(alias)));
  if (r.status === 404 || r.status === 403) return null;
  if (!r.ok) throw new Error('Firestore ' + r.status);
  const d = await r.json(), f = d.fields || {};
  return f.enlace && f.enlace.stringValue ? f.enlace.stringValue : null;
}

async function crear(env, ruta, id, campos) {
  const r = await fetch(conClave(env, base(env) + '/' + ruta + '?documentId=' + id), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fields: campos })
  });
  if (r.status === 403) { const e = new Error('pausado'); e.pausado = true; throw e; }
  if (!r.ok) throw new Error('Firestore ' + r.status + ' ' + (await r.text()).slice(0, 200));
}

export function aliasDe(para) {
  const m = String(para || '').toLowerCase().match(/^\s*<?([^@<>\s]+)@/);
  // alias+algo@dominio también llega al mismo buzón
  return m ? m[1].split('+')[0] : '';
}

// Procesa un correo. msg: { from, to, raw, setReject(motivo) }. Devuelve un resumen (para las pruebas y el registro).
export async function procesarCorreo(msg, env) {
  const alias = aliasDe(msg.to);
  if (!/^[a-z0-9][a-z0-9-]{2,40}$/.test(alias)) { msg.setReject('Esta dirección no existe.'); return { rechazo: 'alias' }; }
  const enlace = await leerBuzon(env, alias);
  if (!enlace) { msg.setReject('Esta dirección no existe.'); return { rechazo: 'alias' }; }

  const correo = await PostalMime.parse(msg.raw);
  const de = (correo.from && (correo.from.address || correo.from.name)) || String(msg.from || '');
  const asunto = (correo.subject || '').trim();
  const aceptados = [], grandes = [];
  for (const a of (correo.attachments || []).slice(0, MAX_ADJUNTOS)) {
    const tipo = tipoDe(a.filename, a.mimeType, a.disposition === 'inline' || (!a.filename && a.contentId));
    if (!tipo) continue;
    const datos = aBase64(a.content);
    let nombre = String(a.filename || ('adjunto.' + (tipo === 'imagen' ? 'jpg' : tipo))).replace(/[\r\n]/g, ' ').slice(-200);
    if (datos.length > MAX_DATOS) { grandes.push(nombre); continue; }
    aceptados.push({ nombre, tipo, datos, tam: datos.length });
  }
  if (!aceptados.length) {
    msg.setReject(grandes.length ? 'Los adjuntos pesan más de ' + Math.floor(MAX_DATOS * 3 / 4 / 1024) + ' KB: mandalos por el enlace de recepción.' : 'No venía ninguna factura adjunta (XML, PDF o foto).');
    return { rechazo: grandes.length ? 'grandes' : 'sinAdjuntos', grandes };
  }

  let nota = 'Por correo de ' + de + (asunto ? ': ' + asunto : '');
  if (grandes.length) nota += ' (no entró por pesar mucho: ' + grandes.join(', ') + ')';
  nota = nota.slice(0, 500);
  const ruta = 'recepciones/' + encodeURIComponent(enlace);
  const guardados = [];
  try {
    for (const a of aceptados) {
      const id = idNuevo(), fecha = String(Date.now());
      // Primero el archivo y después la entrada, como la página de subir: el contador solo ve entradas con su archivo
      await crear(env, ruta + '/datos', id, { datos: { stringValue: a.datos } });
      await crear(env, ruta + '/entradas', id, {
        nombre: { stringValue: a.nombre }, tipo: { stringValue: a.tipo }, tam: { integerValue: String(a.tam) },
        fecha: { integerValue: fecha }, nota: { stringValue: nota }, estado: { stringValue: 'nueva' }
      });
      guardados.push(a.nombre);
    }
  } catch (e) {
    if (e.pausado && !guardados.length) { msg.setReject('El contador pausó la recepción de facturas de esta dirección.'); return { rechazo: 'pausado' }; }
    throw e;
  }
  return { enlace, guardados, grandes };
}

export default {
  async email(message, env) {
    await procesarCorreo(message, env);
  }
};

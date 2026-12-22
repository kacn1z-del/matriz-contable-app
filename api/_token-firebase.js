/**
 * Revisa el idToken de Firebase con que la app identifica a la persona que llama.
 * (Vercel no publica como función los archivos que empiezan con guion bajo.)
 */
import crypto from 'crypto'

const PROYECTO = 'matriz-contable-cr-app'
const URL_LLAVES = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'

let llavesCache = { llaves: null, vence: 0 }
function base64urlADatos(s) {
  return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64')
}
async function llavesGoogle() {
  if (llavesCache.llaves && Date.now() < llavesCache.vence) return llavesCache.llaves
  const r = await fetch(URL_LLAVES)
  const llaves = await r.json()
  const m = /max-age=(\d+)/.exec((r.headers && r.headers.get && r.headers.get('cache-control')) || '')
  llavesCache = { llaves, vence: Date.now() + (m ? Number(m[1]) * 1000 : 3600000) }
  return llaves
}

// Devuelve { uid, email } o tira un error con un mensaje para la persona
export async function verificarToken(token) {
  const partes = String(token || '').split('.')
  if (partes.length !== 3) throw new Error('Iniciá sesión de nuevo')
  let cabecera, datos
  try {
    cabecera = JSON.parse(base64urlADatos(partes[0]).toString('utf8'))
    datos = JSON.parse(base64urlADatos(partes[1]).toString('utf8'))
  } catch (e) {
    throw new Error('Iniciá sesión de nuevo')
  }
  if (cabecera.alg !== 'RS256') throw new Error('Iniciá sesión de nuevo')
  const cert = (await llavesGoogle())[cabecera.kid]
  if (!cert) throw new Error('Iniciá sesión de nuevo')
  const ok = crypto.createVerify('RSA-SHA256').update(partes[0] + '.' + partes[1]).verify(cert, base64urlADatos(partes[2]))
  if (!ok) throw new Error('Iniciá sesión de nuevo')
  const ahora = Math.floor(Date.now() / 1000)
  if (datos.aud !== PROYECTO || datos.iss !== 'https://securetoken.google.com/' + PROYECTO) throw new Error('Iniciá sesión de nuevo')
  if (!datos.exp || datos.exp < ahora - 60) throw new Error('Iniciá sesión de nuevo')
  if (!datos.user_id) throw new Error('Iniciá sesión de nuevo')
  return { uid: datos.user_id, email: String(datos.email || '').toLowerCase() }
}

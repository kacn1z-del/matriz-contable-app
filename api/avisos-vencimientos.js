/**
 * api/avisos-vencimientos.js
 *
 * Avisos por correo de los vencimientos de Costa Rica (planilla CCSS, IVA D-104,
 * pagos parciales de renta, D-151 y D-101).
 *
 * Desde la matriz (con el idToken de Firebase de la persona):
 *   POST { accion: 'guardar', idToken, dias, correo, app }  → guarda sus preferencias
 *   POST { accion: 'leer', idToken }                         → devuelve sus preferencias
 *   POST { accion: 'probar', idToken }                       → le manda un correo de prueba ya
 *
 * Todos los días (lo dispara el GitHub Action .github/workflows/avisos-vencimientos.yml):
 *   POST con el header x-cron-secret: CRON_SECRET          → revisa a todos y manda los correos
 *
 * Las preferencias se guardan en Firestore, colección avisosVencimientos/{uid}, con la
 * cuenta de servicio (no hace falta cambiar las reglas de Firestore).
 *
 * Variables de Vercel que ya existen: FIREBASE_SERVICE_ACCOUNT, RESEND_API_KEY,
 * RESEND_FROM y CRON_SECRET.
 */
import crypto from 'crypto'

const PROYECTO = 'matriz-contable-cr-app'
const BASE_FS = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO + '/databases/(default)/documents/'
const URL_LLAVES = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
const URL_APP = 'https://kacn1z-del.github.io/matriz-contable-app/assets/hoja-matriz-contable.html'

// ── Token de Firebase de quien llama ──
let llavesCache = { llaves: null, vence: 0 }
function base64urlADatos(s) {
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
}
async function llavesGoogle() {
  if (llavesCache.llaves && Date.now() < llavesCache.vence) return llavesCache.llaves
  const r = await fetch(URL_LLAVES)
  const llaves = await r.json()
  const m = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '')
  llavesCache = { llaves, vence: Date.now() + (m ? Number(m[1]) * 1000 : 3600000) }
  return llaves
}
async function verificarToken(token) {
  const partes = String(token || '').split('.')
  if (partes.length !== 3) throw new Error('Iniciá sesión de nuevo')
  const cabecera = JSON.parse(base64urlADatos(partes[0]).toString('utf8'))
  const datos = JSON.parse(base64urlADatos(partes[1]).toString('utf8'))
  if (cabecera.alg !== 'RS256') throw new Error('token inválido')
  const cert = (await llavesGoogle())[cabecera.kid]
  if (!cert) throw new Error('token vencido o inválido')
  const ok = crypto.createVerify('RSA-SHA256').update(partes[0] + '.' + partes[1]).verify(cert, base64urlADatos(partes[2]))
  if (!ok) throw new Error('firma inválida')
  const ahora = Math.floor(Date.now() / 1000)
  if (datos.aud !== PROYECTO || datos.iss !== 'https://securetoken.google.com/' + PROYECTO) throw new Error('token de otro proyecto')
  if (!datos.exp || datos.exp < ahora - 60) throw new Error('token vencido')
  if (!datos.email || !datos.user_id) throw new Error('la cuenta no tiene correo')
  return datos
}

// ── Cuenta de servicio de Firebase (no pasa por las reglas) ──
let tokenGoogleCache = { token: null, vence: 0 }
function base64url(x) {
  return Buffer.from(x).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}
async function tokenGoogle() {
  if (tokenGoogleCache.token && Date.now() < tokenGoogleCache.vence) return tokenGoogleCache.token
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}')
  if (!sa.client_email || !sa.private_key) throw new Error('Falta FIREBASE_SERVICE_ACCOUNT en Vercel')
  const ahora = Math.floor(Date.now() / 1000)
  const cabecera = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const datos = base64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: ahora, exp: ahora + 3600 }))
  const firma = crypto.createSign('RSA-SHA256').update(cabecera + '.' + datos).sign(sa.private_key.replace(/\\n/g, '\n'))
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + cabecera + '.' + datos + '.' + base64url(firma),
  })
  const d = await r.json()
  if (!r.ok || !d.access_token) throw new Error('Google no aceptó la cuenta de servicio')
  tokenGoogleCache = { token: d.access_token, vence: Date.now() + 50 * 60000 }
  return d.access_token
}
function aCampos(o) {
  const f = {}
  Object.keys(o).forEach((k) => {
    const v = o[k]
    if (typeof v === 'boolean') f[k] = { booleanValue: v }
    else if (typeof v === 'number') f[k] = { integerValue: String(Math.round(v)) }
    else if (v && typeof v === 'object') f[k] = { mapValue: { fields: aCampos(v) } }
    else f[k] = { stringValue: String(v == null ? '' : v) }
  })
  return f
}
function deCampos(f) {
  const o = {}
  Object.keys(f || {}).forEach((k) => {
    const v = f[k]
    if ('booleanValue' in v) o[k] = v.booleanValue
    else if ('integerValue' in v) o[k] = Number(v.integerValue)
    else if ('mapValue' in v) o[k] = deCampos(v.mapValue.fields)
    else if ('stringValue' in v) o[k] = v.stringValue
    else if ('timestampValue' in v) o[k] = v.timestampValue
  })
  return o
}
async function guardarDoc(uid, datos) {
  const token = await tokenGoogle()
  const mascara = Object.keys(datos).map((k) => 'updateMask.fieldPaths=' + k).join('&')
  const r = await fetch(BASE_FS + 'avisosVencimientos/' + uid + '?' + mascara, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: aCampos(datos) }),
  })
  if (!r.ok) throw new Error('No se pudo guardar en Firebase (' + r.status + ')')
}
async function leerDoc(uid) {
  const token = await tokenGoogle()
  const r = await fetch(BASE_FS + 'avisosVencimientos/' + uid, { headers: { Authorization: 'Bearer ' + token } })
  if (r.status === 404) return null
  if (!r.ok) throw new Error('No se pudo leer de Firebase (' + r.status + ')')
  return deCampos((await r.json()).fields)
}
async function listarDocs() {
  const token = await tokenGoogle(), lista = []
  let pagina = ''
  do {
    const r = await fetch(BASE_FS + 'avisosVencimientos?pageSize=300' + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''), { headers: { Authorization: 'Bearer ' + token } })
    if (!r.ok) throw new Error('No se pudo listar (' + r.status + ')')
    const d = await r.json()
    ;(d.documents || []).forEach((doc) => lista.push({ uid: doc.name.split('/').pop(), datos: deCampos(doc.fields) }))
    pagina = d.nextPageToken || ''
  } while (pagina)
  return lista
}

// ── Vencimientos de Costa Rica (las mismas fechas que muestra la matriz) ──
function hoyCR() {
  const t = new Date(Date.now() - 6 * 3600000) // Costa Rica: UTC-6, sin horario de verano
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()))
}
function vencimientos(hoy) {
  const prox = (dia, meses) => {
    const y = hoy.getUTCFullYear()
    const c = meses.map((m) => { let d = new Date(Date.UTC(y, m, dia)); if (d < hoy) d = new Date(Date.UTC(y + 1, m, dia)); return d })
    return c.sort((a, b) => a - b)[0]
  }
  const todos = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  const it = [
    { id: 'planilla', nombre: 'Planilla CCSS mensual', fecha: prox(5, todos) },
    { id: 'iva', nombre: 'IVA (D-104) mensual', fecha: prox(15, todos) },
    { id: 'parcial', nombre: 'Pago parcial de renta', fecha: [prox(30, [5, 8]), prox(31, [11])].sort((a, b) => a - b)[0] },
    { id: 'd151', nombre: 'D-151 informativa anual', fecha: prox(28, [1]) },
    { id: 'renta', nombre: 'Renta D-101 anual', fecha: prox(15, [2]) },
  ]
  it.forEach((x) => { x.dias = Math.round((x.fecha - hoy) / 86400000) })
  return it.sort((a, b) => a.dias - b.dias)
}
const fechaTxt = (d) => d.toLocaleDateString('es-CR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
function escapar(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
async function mandarCorreo(para, items, prueba) {
  const asunto = prueba ? '🔔 Prueba: avisos de vencimientos activos' : (items[0].dias === 0 ? '⚠️ Hoy vence: ' : '🗓 Pronto vence: ') + items.map((x) => x.nombre).join(', ')
  const filas = items.map((x) => '<tr><td style="padding:8px 10px;border-bottom:1px solid #eef2ee"><b>' + escapar(x.nombre) + '</b><br><span style="color:#6b7280">' + escapar(fechaTxt(x.fecha)) + '</span></td>' +
    '<td style="padding:8px 10px;border-bottom:1px solid #eef2ee;text-align:right;font-weight:700;color:' + (x.dias <= 1 ? '#b91c1c' : '#b45309') + '">' + (x.dias === 0 ? 'HOY' : x.dias === 1 ? 'mañana' : 'en ' + x.dias + ' días') + '</td></tr>').join('')
  const html = '<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;margin:auto;padding:20px;border:1px solid #e5e7eb;border-radius:14px">' +
    '<h2 style="margin:0 0 6px;color:#1f7a44">' + escapar(prueba ? 'Tus avisos de vencimientos están activos' : 'Vencimientos próximos') + '</h2>' +
    (prueba ? '<p style="color:#374151">Así te van a llegar. Estos son los próximos:</p>' : '') +
    '<table style="width:100%;border-collapse:collapse;font-size:15px">' + filas + '</table>' +
    '<p style="margin-top:16px"><a href="' + URL_APP + '" style="background:#1f7a44;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none">Abrir Matriz Contable CR</a></p>' +
    '<p style="color:#9ca3af;font-size:12px">Fechas habituales en Costa Rica; confirmalas con Hacienda o la CCSS. Para dejar de recibir estos correos, desactivalos en Contabilidad CR → Avisos de vencimientos.</p></div>'
  const texto = items.map((x) => x.nombre + ': ' + fechaTxt(x.fecha) + ' (' + (x.dias === 0 ? 'hoy' : 'en ' + x.dias + ' días') + ')').join('\n')
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.RESEND_FROM, to: [para], subject: asunto, html, text: texto }),
  })
  if (!r.ok) throw new Error('Resend respondió ' + r.status)
}

// Revisión diaria: a cada persona con correo activo se le avisa N días antes y el mismo día.
async function revisarTodos() {
  const hoy = hoyCR(), hoyTxt = hoy.toISOString().slice(0, 10), lista = vencimientos(hoy)
  const res = { personas: 0, correos: 0, errores: [] }
  for (const p of await listarDocs()) {
    const d = p.datos
    if (!d.correo || !d.email) continue
    res.personas++
    const dias = Math.max(1, Math.min(14, Number(d.dias) || 3))
    const enviados = d.enviados || {}
    const tocan = lista.filter((x) => (x.dias === dias || x.dias === 0) && enviados[x.id + '_' + x.fecha.toISOString().slice(0, 10) + '_' + x.dias] === undefined)
    if (!tocan.length) continue
    try {
      await mandarCorreo(d.email, tocan, false)
      res.correos++
      const nuevos = {}
      Object.keys(enviados).forEach((k) => { const f = k.split('_')[1]; if (f && f >= hoyTxt) nuevos[k] = enviados[k] }) // se borra lo viejo
      tocan.forEach((x) => { nuevos[x.id + '_' + x.fecha.toISOString().slice(0, 10) + '_' + x.dias] = hoyTxt })
      await guardarDoc(p.uid, { enviados: nuevos })
    } catch (e) {
      res.errores.push(p.uid + ': ' + e.message)
    }
  }
  return res
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-cron-secret')
  if (req.method === 'OPTIONS') { res.status(204).end(); return }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Usá POST' }); return }

  // Revisión diaria (GitHub Action)
  if (req.headers['x-cron-secret']) {
    if (!process.env.CRON_SECRET || req.headers['x-cron-secret'] !== process.env.CRON_SECRET) { res.status(403).json({ error: 'No autorizado.' }); return }
    try { res.status(200).json(await revisarTodos()) } catch (e) { res.status(500).json({ error: e.message }) }
    return
  }

  let body = req.body
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch (e) { body = {} } }
  body = body || {}
  try {
    const quien = await verificarToken(body.idToken)
    const uid = quien.user_id, email = String(quien.email).toLowerCase()
    if (body.accion === 'guardar') {
      const dias = Math.max(1, Math.min(14, parseInt(body.dias, 10) || 3))
      await guardarDoc(uid, { email, dias, correo: !!body.correo, app: body.app !== false, actualizado: new Date().toISOString() })
      res.status(200).json({ ok: true })
    } else if (body.accion === 'leer') {
      const d = (await leerDoc(uid)) || {}
      res.status(200).json({ dias: d.dias || 3, correo: !!d.correo, app: d.app !== false })
    } else if (body.accion === 'probar') {
      await mandarCorreo(email, vencimientos(hoyCR()).slice(0, 3), true)
      res.status(200).json({ ok: true })
    } else {
      res.status(400).json({ error: 'Acción desconocida' })
    }
  } catch (err) {
    res.status(400).json({ error: String((err && err.message) || err) })
  }
}

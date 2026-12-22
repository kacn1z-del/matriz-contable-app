// Prueba sin internet de los pagos por SINPE con comprobante (api/_sinpe.js por api/mi-cuenta.js).
// Firestore (con las reglas de quién es administrador), Resend y las llaves de Firebase simulados.
//   node pruebas/api/prueba-sinpe.mjs
import crypto from 'crypto'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const fb = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
Object.assign(process.env, {
  RESEND_API_KEY: 're_prueba', RESEND_FROM: 'Matriz <avisos@ejemplo.test>', AVISO_PAGOS_CORREO: 'duena@ejemplo.test',
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'prueba@ejemplo.test', private_key: sa.privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
})
const b64 = (x) => Buffer.from(x).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
function tokenDe(uid) {
  const ahora = Math.floor(Date.now() / 1000)
  const c = b64(JSON.stringify({ alg: 'RS256', kid: 'k1' }))
  const d = b64(JSON.stringify({ aud: 'matriz-contable-cr-app', iss: 'https://securetoken.google.com/matriz-contable-cr-app', exp: ahora + 3600, user_id: uid, email: uid.toLowerCase() + '@ejemplo.test' }))
  return c + '.' + d + '.' + b64(crypto.createSign('RSA-SHA256').update(c + '.' + d).sign(fb.privateKey))
}
const uidDeToken = (t) => { try { return JSON.parse(Buffer.from(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()).user_id } catch (e) { return null } }
const { default: miCuenta } = await import(pathToFileURL(path.resolve(aqui, '../../api/mi-cuenta.js')).href)

let fallos = 0
const ver = (n, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado)
  if (!ok) fallos++
  console.log((ok ? 'OK    ' : 'FALLA ') + n + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 500) + '  (esperaba ' + JSON.stringify(esperado) + ')'))
}
const DIA = 86400000, ADMIN = 'AdminCuenta1'
const bd = new Map(), correos = []
let autoId = 0
const aCampo = (v) => typeof v === 'number' ? { integerValue: String(v) } : /^\d{4}-\d\d-\d\dT/.test(String(v)) ? { timestampValue: v } : { stringValue: String(v) }
const deCampo = (c) => 'integerValue' in c ? Number(c.integerValue) : 'timestampValue' in c ? c.timestampValue : c.stringValue
const aDoc = (clave, o) => ({ name: 'projects/x/databases/(default)/documents/' + clave, fields: Object.fromEntries(Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => [k, aCampo(v)])) })
globalThis.fetch = async (url, op = {}) => {
  url = String(url)
  const metodo = op.method || 'GET', auth = String((op.headers || {}).Authorization || '').replace('Bearer ', '')
  const r = (status, body) => ({ ok: status < 300, status, json: async () => body, headers: { get: () => 'max-age=3600' } })
  if (url.includes('securetoken@system.gserviceaccount.com')) return r(200, { k1: fb.publicKey.export({ type: 'spki', format: 'pem' }) })
  if (url === 'https://oauth2.googleapis.com/token') return r(200, { access_token: 'tok-google' })
  if (url === 'https://api.resend.com/emails') { correos.push(JSON.parse(op.body)); return r(200, {}) }
  const base = /\/databases\/\(default\)\/documents(.*)$/.exec(url)
  if (!base) throw new Error('fetch inesperado ' + url)
  const resto = base[1]
  // Reglas: con la sesión de una persona solo se lee planes/{su uid}, salvo el administrador
  if (auth !== 'tok-google') {
    const quien = uidDeToken(auth), m = /^\/planes\/([^?]+)$/.exec(resto)
    if (metodo !== 'GET' || !m || (m[1] !== quien && quien !== ADMIN)) return r(403, {})
    return bd.has('planes/' + m[1]) ? r(200, aDoc('planes/' + m[1], bd.get('planes/' + m[1]))) : r(404, {})
  }
  if (resto === ':runQuery') {
    const q = JSON.parse(op.body).structuredQuery, col = q.from[0].collectionId, f = q.where.fieldFilter
    return r(200, [...bd.entries()].filter(([k, v]) => k.startsWith(col + '/') && v[f.field.fieldPath] === f.value.stringValue).map(([k, v]) => ({ document: aDoc(k, v) })))
  }
  let m = /^\/([^/?]+)$/.exec(resto)
  if (m && metodo === 'POST') {
    const clave = m[1] + '/autoId' + String(++autoId).padStart(12, '0'), f = JSON.parse(op.body).fields, o = {}
    for (const k in f) o[k] = deCampo(f[k])
    bd.set(clave, o); return r(200, { name: 'projects/x/databases/(default)/documents/' + clave })
  }
  m = /^\/([^?]+)(\?.*)?$/.exec(resto)
  if (m && metodo === 'PATCH') {
    const doc = bd.get(m[1]) || {}, f = JSON.parse(op.body).fields
    for (const k in f) doc[k] = deCampo(f[k])
    bd.set(m[1], doc); return r(200, {})
  }
  if (m && metodo === 'GET') return bd.has(m[1]) ? r(200, aDoc(m[1], bd.get(m[1]))) : r(404, {})
  throw new Error('Firestore inesperado ' + metodo + ' ' + resto)
}
async function llamar(uid, body) {
  const o = { codigo: 0, cuerpo: null, status(c) { o.codigo = c; return o }, json(b) { o.cuerpo = b; return o }, setHeader() {}, end() { return o } }
  await miCuenta({ method: 'POST', headers: {}, body: Object.assign({ idToken: tokenDe(uid) }, body) }, o)
  return o
}
const FOTO = 'data:image/jpeg;base64,' + Buffer.from('foto de prueba').toString('base64')
bd.set('planes/' + ADMIN, { email: 'admin@ejemplo.test' })
bd.set('planes/LuisCuenta12', { email: 'luiscuenta12@ejemplo.test', inicioPrueba: new Date(Date.now() - 40 * DIA).toISOString() })
bd.set('planes/MariCuenta12', { email: 'maricuenta12@ejemplo.test', pagadoHasta: new Date(Date.now() + 10 * DIA).toISOString() })

let o = await llamar('LuisCuenta12', { accion: 'sinpe', plan: 'mes', monto: '₡10 800', comprobante: '12', foto: FOTO })
ver('comprobante muy corto: error claro', [o.codigo, /número de comprobante/.test(o.cuerpo.error)], [500, true])
o = await llamar('LuisCuenta12', { accion: 'sinpe', plan: 'gratis', comprobante: '2026122200123', foto: FOTO })
ver('plan inventado: error', /Elegí el plan/.test(o.cuerpo.error), true)
o = await llamar('LuisCuenta12', { accion: 'sinpe', plan: 'mes', comprobante: '2026122200123', foto: 'data:text/html;base64,PHNjcmlwdD4=' })
ver('una "foto" que no es imagen: error', /La foto no se pudo leer/.test(o.cuerpo.error), true)
o = await llamar('LuisCuenta12', { accion: 'sinpe', plan: 'mes', monto: '₡10 800', comprobante: '2026122200123', foto: FOTO })
ver('Luis manda su comprobante', [o.codigo, o.cuerpo.estado], [200, 'pendiente'])
const idLuis = o.cuerpo.id
const guardado = bd.get('pagosSinpe/' + idLuis)
ver('queda guardado con su cuenta y la foto', [guardado.uid, guardado.email, guardado.meses, guardado.estado, guardado.foto === FOTO], ['LuisCuenta12', 'luiscuenta12@ejemplo.test', 1, 'pendiente', true])
ver('al administrador le llega el correo con la foto adjunta', [correos[0].to, correos[0].subject, correos[0].attachments[0].filename, correos[0].attachments[0].content === FOTO.split(',')[1]],
  [['duena@ejemplo.test'], '📱 SINPE para revisar: luiscuenta12@ejemplo.test', 'comprobante-2026122200123.jpg', true])
o = await llamar('LuisCuenta12', { accion: 'sinpe', plan: 'mes', comprobante: '2026 1222 00123', foto: FOTO })
ver('el mismo comprobante no se puede mandar dos veces', /ya se mandó/.test(o.cuerpo.error), true)
o = await llamar('LuisCuenta12', { accion: 'pagos' })
ver('"Mis pagos" de Luis lo muestra en revisión', o.cuerpo.pagos.map((p) => [p.medio, p.estado, p.monto]), [['SINPE', 'en revisión', '₡10 800']])

// Solo el administrador ve y resuelve
o = await llamar('MariCuenta12', { accion: 'sinpePendientes' })
ver('otra cuenta no puede ver los pendientes', [o.codigo, o.cuerpo.pagos], [403, undefined])
o = await llamar('MariCuenta12', { accion: 'sinpeResolver', id: idLuis, aprobar: true })
ver('otra cuenta no puede aprobar', [o.codigo, bd.get('pagosSinpe/' + idLuis).estado], [403, 'pendiente'])
o = await llamar('LuisCuenta12', { accion: 'sinpeResolver', id: idLuis, aprobar: true })
ver('nadie puede aprobar su propio pago', [o.codigo, bd.get('pagosSinpe/' + idLuis).estado], [403, 'pendiente'])
o = await llamar('MariCuenta12', { accion: 'sinpeFoto', id: idLuis })
ver('otra cuenta no puede ver la foto', [o.codigo, o.cuerpo.foto], [403, undefined])
o = await llamar(ADMIN, { accion: 'sinpePendientes' })
ver('el administrador ve el pendiente (sin la foto)', [o.codigo, o.cuerpo.pagos.length, o.cuerpo.pagos[0].email, o.cuerpo.pagos[0].conFoto, 'foto' in o.cuerpo.pagos[0]], [200, 1, 'luiscuenta12@ejemplo.test', true, false])
o = await llamar(ADMIN, { accion: 'sinpeFoto', id: idLuis })
ver('y la foto aparte', o.cuerpo.foto, FOTO)
correos.length = 0
o = await llamar(ADMIN, { accion: 'sinpeResolver', id: idLuis, aprobar: true })
const diasLuis = Math.round((Date.parse(bd.get('planes/LuisCuenta12').pagadoHasta) - Date.now()) / DIA)
ver('aprobar: Luis tiene Pro por un mes', [o.codigo, o.cuerpo.aprobado, diasLuis >= 28 && diasLuis <= 31, bd.get('planes/LuisCuenta12').actualizadoPor, bd.get('pagosSinpe/' + idLuis).estado], [200, true, true, 'sinpe', 'aprobado'])
ver('a Luis le llega el correo de aprobado', [correos[0].to, correos[0].subject], [['luiscuenta12@ejemplo.test'], '⭐ Tu pago por SINPE está aprobado'])
o = await llamar(ADMIN, { accion: 'sinpeResolver', id: idLuis, aprobar: true })
ver('aprobar otra vez no suma otro mes', [o.cuerpo.yaEstaba, Math.round((Date.parse(bd.get('planes/LuisCuenta12').pagadoHasta) - Date.now()) / DIA)], ['aprobado', diasLuis])

// Mari: 12 meses, se suman a lo que ya tenía; y uno rechazado
o = await llamar('MariCuenta12', { accion: 'sinpe', plan: 'anio', monto: '$210', comprobante: 'FT-998877', foto: FOTO })
const idMari = o.cuerpo.id
o = await llamar('MariCuenta12', { accion: 'sinpe', plan: 'contadorMes', monto: '$5', comprobante: 'FT-111222', foto: FOTO })
const idMari2 = o.cuerpo.id
o = await llamar(ADMIN, { accion: 'sinpeResolver', id: idMari, aprobar: true })
const diasMari = Math.round((Date.parse(bd.get('planes/MariCuenta12').pagadoHasta) - Date.now()) / DIA)
ver('12 meses se suman a los 10 días que tenía', diasMari >= 374 && diasMari <= 377, true)
correos.length = 0
o = await llamar(ADMIN, { accion: 'sinpeResolver', id: idMari2, aprobar: false, motivo: 'El monto no alcanza para ese plan' })
ver('rechazar: no cambia el plan y le avisa con el motivo', [o.cuerpo.rechazado, bd.get('planes/MariCuenta12').tipoPlan, bd.get('pagosSinpe/' + idMari2).estado, /El monto no alcanza/.test(correos[0].text)], [true, 'pro', 'rechazado', true])
o = await llamar('MariCuenta12', { accion: 'pagos' })
ver('"Mis pagos" de Mari: uno aprobado y uno rechazado con el motivo', o.cuerpo.pagos.map((p) => p.estado + (p.motivo ? ': ' + p.motivo : '')).sort(), ['aprobado', 'rechazado: El monto no alcanza para ese plan'])
o = await llamar(ADMIN, { accion: 'sinpePendientes' })
ver('ya no quedan pendientes', o.cuerpo.pagos, [])

// Máximo 3 esperando
for (const c of ['AAAA1111', 'BBBB2222', 'CCCC3333']) await llamar('LuisCuenta12', { accion: 'sinpe', plan: 'mes', comprobante: c, foto: FOTO })
o = await llamar('LuisCuenta12', { accion: 'sinpe', plan: 'mes', comprobante: 'DDDD4444', foto: FOTO })
ver('no más de 3 comprobantes esperando', /esperando revisión/.test(o.cuerpo.error), true)
ver('los correos no traen HTML inyectable', correos.every((c) => !/<script/i.test(c.html)), true)
console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0')
process.exit(fallos ? 1 : 0)

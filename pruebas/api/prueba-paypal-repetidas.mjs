// Prueba sin internet de que una cuenta no queda con dos suscripciones de PayPal (api/_paypal.js
// y su copia en api/servicios.js): se queda la más nueva y la otra se cancela, y la página de pago
// puede preguntar si la cuenta ya paga (/api/paypal-estado). PayPal y Firestore están simulados.
//   node pruebas/api/prueba-paypal-repetidas.mjs
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'
import os from 'os'
import { fileURLToPath, pathToFileURL } from 'url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
Object.assign(process.env, {
  PAYPAL_CLIENT_ID: 'cliente', PAYPAL_SECRET: 'secreto', PAYPAL_ENTORNO: 'live',
  PAYPAL_PLAN_ID: 'P-MENSUAL', PAYPAL_PLAN_ID_ANUAL: 'P-ANUAL',
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'prueba@ejemplo.test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
})

const fuente = await import(pathToFileURL(path.resolve(aqui, '../../api/_paypal.js')).href)
const { default: estadoFuente } = await import(pathToFileURL(path.resolve(aqui, '../../api/paypal-estado.js')).href)
// La copia que corre en Vercel (dentro de api/servicios.js), sin cargar pg/mysql/mssql
const servicios = fs.readFileSync(path.resolve(aqui, '../../api/servicios.js'), 'utf8')
const ini = servicios.indexOf('// api/_paypal.js'), fin = servicios.indexOf('// api/revisar-pendientes.js')
const trozo = servicios.slice(ini, fin) + '\nexport { procesarSuscripcion, handlerEstado, handler8 };\n'
const tmp = path.join(os.tmpdir(), 'servicios-paypal-' + process.pid + '.mjs')
fs.writeFileSync(tmp, trozo)
const copia = await import(pathToFileURL(tmp).href)
fs.unlinkSync(tmp)

let fallos = 0
const ver = (n, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado)
  if (!ok) fallos++
  console.log((ok ? 'OK    ' : 'FALLA ') + n + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 400) + '  (esperaba ' + JSON.stringify(esperado) + ')'))
}

// ── PayPal y Firestore de mentira ──
let subs = {}, planes = {}, cancelaciones = []
const UID = 'cuentaPrueba123'
const sus = (id, plan, status, creada, custom = UID) => ({ id, plan_id: plan, status, custom_id: custom, create_time: creada, billing_info: { next_billing_time: '2027-02-01T10:00:00Z' } })
globalThis.fetch = async (url, op = {}) => {
  url = String(url)
  const r = (status, body) => ({ ok: status < 300, status, json: async () => body })
  if (url.endsWith('/v1/oauth2/token')) return r(200, { access_token: 'tok-paypal' })
  if (url === 'https://oauth2.googleapis.com/token') return r(200, { access_token: 'tok-google' })
  let m = /\/v1\/billing\/subscriptions\/([^/?]+)\/cancel$/.exec(url)
  if (m) {
    const s = subs[decodeURIComponent(m[1])]
    if (!s) return r(404, {})
    if (s.status === 'CANCELLED') return r(422, { name: 'UNPROCESSABLE_ENTITY' })
    s.status = 'CANCELLED'; cancelaciones.push(s.id); return r(204, {})
  }
  m = /\/v1\/billing\/subscriptions\/([^/?]+)$/.exec(url)
  if (m) { const s = subs[decodeURIComponent(m[1])]; return s ? r(200, JSON.parse(JSON.stringify(s))) : r(404, {}) }
  m = /documents\/planes\/([^?]+)/.exec(url)
  if (m) {
    const uid = m[1]
    if ((op.method || 'GET') === 'PATCH') {
      const f = JSON.parse(op.body).fields
      planes[uid] = Object.assign(planes[uid] || {}, { pagadoHasta: f.pagadoHasta.timestampValue, paypalSuscripcion: f.paypalSuscripcion.stringValue })
      return r(200, {})
    }
    const p = planes[uid]
    if (!p) return r(404, {})
    const fields = {}
    if (p.pagadoHasta) fields.pagadoHasta = { timestampValue: p.pagadoHasta }
    if (p.paypalSuscripcion) fields.paypalSuscripcion = { stringValue: p.paypalSuscripcion }
    return r(200, { fields })
  }
  throw new Error('fetch inesperado ' + url)
}
const resp = () => { const o = { codigo: 0, cuerpo: null, setHeader() {}, status(c) { o.codigo = c; return o }, json(b) { o.cuerpo = b; return o }, end() { return o } }; return o }

for (const [nombre, m] of [['fuente', { procesar: fuente.procesarSuscripcion, estado: estadoFuente }], ['servicios.js', { procesar: copia.procesarSuscripcion, estado: copia.handlerEstado }]]) {
  console.log('── ' + nombre)
  const estado = async (uid = UID) => { const o = resp(); await m.estado({ method: 'GET', query: { uid } }, o); return o.cuerpo }
  subs = {}; planes = { [UID]: {} }; cancelaciones = []

  ver('cuenta sin suscripción: la página puede mostrar los botones', await estado(), { activa: false })
  subs['I-PRIMERA'] = sus('I-PRIMERA', 'P-MENSUAL', 'ACTIVE', '2026-12-01T10:00:00Z')
  const r1 = await m.procesar('I-PRIMERA')
  ver('primera suscripción: activa el Pro y no cancela nada', [r1.activo, r1.canceladaAnterior, cancelaciones], [true, null, []])
  ver('la página ve que ya tiene una activa', await estado(), { activa: true, plan: 'mensual', nombre: 'Pro mensual', proximoCobro: '2027-02-01T10:00:00Z' })
  ver('el aviso repetido de PayPal de la misma suscripción no cancela nada', [(await m.procesar('I-PRIMERA')).activo, cancelaciones], [true, []])

  // Pagó otra vez (o cambió a anual): se queda la nueva y la vieja se cancela
  subs['I-SEGUNDA'] = sus('I-SEGUNDA', 'P-ANUAL', 'ACTIVE', '2026-12-05T10:00:00Z')
  const r2 = await m.procesar('I-SEGUNDA')
  ver('segunda suscripción más nueva: cancela la anterior en PayPal', [r2.activo, r2.canceladaAnterior, cancelaciones, subs['I-PRIMERA'].status], [true, 'I-PRIMERA', ['I-PRIMERA'], 'CANCELLED'])
  ver('queda guardada la nueva', planes[UID].paypalSuscripcion, 'I-SEGUNDA')
  ver('el aviso de "cancelada" de la vieja no toca la nueva', [(await m.procesar('I-PRIMERA')).estado, planes[UID].paypalSuscripcion, subs['I-SEGUNDA'].status], ['CANCELLED', 'I-SEGUNDA', 'ACTIVE'])

  // Llega tarde un aviso de una suscripción más vieja que la guardada: se cancela esa, no la guardada
  cancelaciones = []
  subs['I-VIEJA'] = sus('I-VIEJA', 'P-MENSUAL', 'ACTIVE', '2026-11-20T10:00:00Z')
  const r3 = await m.procesar('I-VIEJA')
  ver('una más vieja que la guardada se cancela ella misma', [r3.activo, r3.estado, r3.vigente, cancelaciones, subs['I-SEGUNDA'].status, planes[UID].paypalSuscripcion], [false, 'REPETIDA_CANCELADA', 'I-SEGUNDA', ['I-VIEJA'], 'ACTIVE', 'I-SEGUNDA'])

  // Una suspendida (PayPal no pudo cobrar) se cambia por la nueva aunque la nueva sea "más vieja"
  cancelaciones = []
  subs['I-SEGUNDA'].status = 'SUSPENDED'
  ver('suspendida: la página avisa y deja volver a suscribirse', [(await estado()).activa, (await estado()).suspendida], [false, true])
  subs['I-TERCERA'] = sus('I-TERCERA', 'P-MENSUAL', 'ACTIVE', '2026-12-04T10:00:00Z')
  const r4 = await m.procesar('I-TERCERA')
  ver('activa frente a suspendida: cancela la suspendida', [r4.activo, cancelaciones, planes[UID].paypalSuscripcion], [true, ['I-SEGUNDA'], 'I-TERCERA'])

  // La suscripción guardada es de otra cuenta (no debería pasar): no se cancela nada ajeno
  cancelaciones = []
  planes.otraCuenta00001 = { paypalSuscripcion: 'I-AJENA' }
  subs['I-AJENA'] = sus('I-AJENA', 'P-MENSUAL', 'ACTIVE', '2026-01-01T10:00:00Z', 'cuentaAjena99999')
  subs['I-CUARTA'] = sus('I-CUARTA', 'P-MENSUAL', 'ACTIVE', '2026-12-06T10:00:00Z', 'otraCuenta00001')
  const r5 = await m.procesar('I-CUARTA')
  ver('nunca cancela la suscripción de otra cuenta', [r5.activo, cancelaciones, subs['I-AJENA'].status], [true, [], 'ACTIVE'])
  ver('la otra cuenta ve solo su propia suscripción', await estado('otraCuenta00001'), { activa: true, plan: 'mensual', nombre: 'Pro mensual', proximoCobro: '2027-02-01T10:00:00Z' })
  planes.otraCuenta00001.paypalSuscripcion = 'I-AJENA'
  ver('…y si lo guardado es ajeno, responde que no hay', await estado('otraCuenta00001'), { activa: false })

  // Pro para siempre: la página no ofrece pagar
  planes.regalo000000001 = { pagadoHasta: '2999-12-31T23:59:00Z' }
  ver('Pro para siempre', await estado('regalo000000001'), { activa: false, siempre: true })
  const malo = resp(); await m.estado({ method: 'GET', query: { uid: '../x' } }, malo)
  ver('cuenta inválida da error 400', [malo.codigo, malo.cuerpo.error], [400, 'Cuenta inválida'])
}
console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0')
process.exit(fallos ? 1 : 0)

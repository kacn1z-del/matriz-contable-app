// Prueba sin internet del aviso por correo al administrador desde el webhook de PayPal
// (api/paypal-webhook.js + api/_avisos-pagos.js). PayPal, Firestore y Resend están simulados.
//   node pruebas/api/prueba-avisos-pagos.mjs
import crypto from 'crypto'
import path from 'path'
import { Readable } from 'stream'
import { fileURLToPath, pathToFileURL } from 'url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
Object.assign(process.env, {
  PAYPAL_CLIENT_ID: 'cliente', PAYPAL_SECRET: 'secreto', PAYPAL_ENTORNO: 'live', PAYPAL_WEBHOOK_ID: 'WH1',
  PAYPAL_PLAN_ID: 'P-MENSUAL', RESEND_API_KEY: 're_prueba', RESEND_FROM: 'Matriz <avisos@ejemplo.test>',
  AVISO_PAGOS_CORREO: 'duena@ejemplo.test, socia@ejemplo.test',
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'prueba@ejemplo.test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
})
const { default: webhook } = await import(pathToFileURL(path.resolve(aqui, '../../api/paypal-webhook.js')).href)

let fallos = 0
const ver = (n, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado)
  if (!ok) fallos++
  console.log((ok ? 'OK    ' : 'FALLA ') + n + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 500) + '  (esperaba ' + JSON.stringify(esperado) + ')'))
}

const UID = 'cuentaCliente123'
let subs = {}, planes = {}, vistos = new Set(), correos = [], firmaOk = true, resendFalla = false
globalThis.fetch = async (url, op = {}) => {
  url = String(url)
  const r = (status, body) => ({ ok: status < 300, status, json: async () => body })
  if (url.endsWith('/v1/oauth2/token')) return r(200, { access_token: 'tok' })
  if (url.endsWith('/v1/notifications/verify-webhook-signature')) return r(200, { verification_status: firmaOk ? 'SUCCESS' : 'FAILURE' })
  if (url === 'https://oauth2.googleapis.com/token') return r(200, { access_token: 'tok-google' })
  let m = /\/v1\/billing\/subscriptions\/([^/?]+)$/.exec(url)
  if (m) return subs[m[1]] ? r(200, JSON.parse(JSON.stringify(subs[m[1]]))) : r(404, {})
  if (/documents\/avisosPaypal\?documentId=/.test(url)) {
    const id = decodeURIComponent(/documentId=([^&]+)/.exec(url)[1])
    if (vistos.has(id)) return r(409, { error: { status: 'ALREADY_EXISTS' } })
    vistos.add(id); return r(200, {})
  }
  m = /documents\/planes\/([^?]+)/.exec(url)
  if (m) {
    if ((op.method || 'GET') === 'PATCH') { const f = JSON.parse(op.body).fields; planes[m[1]] = Object.assign(planes[m[1]] || {}, { pagadoHasta: f.pagadoHasta.timestampValue, paypalSuscripcion: f.paypalSuscripcion.stringValue }); return r(200, {}) }
    const p = planes[m[1]]; if (!p) return r(404, {})
    const fields = { email: { stringValue: p.email } }
    if (p.pagadoHasta) fields.pagadoHasta = { timestampValue: p.pagadoHasta }
    if (p.paypalSuscripcion) fields.paypalSuscripcion = { stringValue: p.paypalSuscripcion }
    return r(200, { fields })
  }
  if (url === 'https://api.resend.com/emails') { if (resendFalla) return r(500, {}); correos.push(JSON.parse(op.body)); return r(200, { id: 're_1' }) }
  throw new Error('fetch inesperado ' + url)
}
async function evento(id, tipo, recurso) {
  const req = Readable.from([Buffer.from(JSON.stringify({ id, event_type: tipo, resource: recurso }))])
  req.method = 'POST'; req.headers = {}
  const o = { codigo: 0, cuerpo: null, status(c) { o.codigo = c; return o }, json(b) { o.cuerpo = b; return o }, setHeader() {} }
  await webhook(req, o)
  return o
}
const sus = (estado, ciclos, extra = {}) => Object.assign({
  id: 'I-UNO', plan_id: 'P-MENSUAL', status: estado, custom_id: UID, create_time: '2026-12-22T10:00:00Z',
  subscriber: { email_address: 'pago@paypal.test', name: { given_name: 'Ana', surname: 'Mora' } },
  billing_info: { next_billing_time: '2027-01-22T16:00:00Z', cycle_executions: [{ tenure_type: 'REGULAR', cycles_completed: ciclos }] },
}, extra)

planes[UID] = { email: 'cliente@ejemplo.test' }
subs['I-UNO'] = sus('ACTIVE', 1)
let o = await evento('WH-PRUEBA-1', 'BILLING.SUBSCRIPTION.ACTIVATED', { id: 'I-UNO' })
ver('cliente nuevo: activa y responde 200', [o.codigo, o.cuerpo.resultado.activo, o.cuerpo.aviso], [200, true, true])
ver('el correo va a los dos destinatarios', correos[0] && correos[0].to, ['duena@ejemplo.test', 'socia@ejemplo.test'])
ver('asunto y datos del cliente nuevo', [correos[0].subject, /Pro mensual \(\$21 al mes\)/.test(correos[0].text), /Ana Mora/.test(correos[0].text), /22 de enero de 2027/.test(correos[0].text)],
  ['⭐ Nuevo cliente: cliente@ejemplo.test', true, true, true])

o = await evento('WH-PRUEBA-1', 'BILLING.SUBSCRIPTION.ACTIVATED', { id: 'I-UNO' })
ver('el mismo aviso repetido por PayPal no manda otro correo', [o.codigo, correos.length], [200, 1])

o = await evento('WH-PRUEBA-2', 'PAYMENT.SALE.COMPLETED', { billing_agreement_id: 'I-UNO', amount: { total: '21.00', currency: 'USD' } })
ver('el primer cobro no manda un segundo correo', [o.codigo, correos.length], [200, 1])

subs['I-UNO'] = sus('ACTIVE', 2, { billing_info: { next_billing_time: '2027-02-22T16:00:00Z', cycle_executions: [{ tenure_type: 'REGULAR', cycles_completed: 2 }] } })
o = await evento('WH-PRUEBA-3', 'PAYMENT.SALE.COMPLETED', { billing_agreement_id: 'I-UNO', amount: { total: '21.00', currency: 'USD' } })
ver('renovación: avisa el cobro con el monto', [correos.length, correos[1].subject, /Cobros hechos: 2/.test(correos[1].text)], [2, '💵 Cobro recibido $21.00 USD: cliente@ejemplo.test', true])

subs['I-UNO'] = sus('SUSPENDED', 2)
o = await evento('WH-PRUEBA-4', 'BILLING.SUBSCRIPTION.SUSPENDED', { id: 'I-UNO' })
ver('cobro fallido: avisa', [correos.length, correos[2].subject], [3, '⚠ No se pudo cobrar: cliente@ejemplo.test'])

subs['I-UNO'] = sus('CANCELLED', 2, { status_change_note: 'Ya no lo uso' })
o = await evento('WH-PRUEBA-5', 'BILLING.SUBSCRIPTION.CANCELLED', { id: 'I-UNO' })
ver('cancelación: avisa con el motivo y hasta cuándo sigue el Pro', [correos.length, correos[3].subject, /Motivo que dio: Ya no lo uso/.test(correos[3].text), /El Pro sigue hasta: \d+ de \w+ de 2027/.test(correos[3].text)],
  [4, '❌ Canceló: cliente@ejemplo.test', true, true])

subs['I-DOS'] = sus('CANCELLED', 1, { id: 'I-DOS', status_change_note: 'Reemplazada por una suscripción nueva de la misma cuenta' })
o = await evento('WH-PRUEBA-6', 'BILLING.SUBSCRIPTION.CANCELLED', { id: 'I-DOS' })
ver('una repetida que se canceló sola se avisa distinto', correos[4].subject, '🔁 Se canceló sola una suscripción repetida: cliente@ejemplo.test')

o = await evento('WH-PRUEBA-7', 'BILLING.SUBSCRIPTION.UPDATED', { id: 'I-UNO' })
ver('"updated" no manda correo', [o.codigo, correos.length], [200, 5])

resendFalla = true; subs['I-UNO'] = sus('ACTIVE', 1)
o = await evento('WH-PRUEBA-8', 'BILLING.SUBSCRIPTION.RE-ACTIVATED', { id: 'I-UNO' })
ver('si el correo falla, PayPal igual recibe 200 y el Pro se activa', [o.codigo, o.cuerpo.resultado.activo, o.cuerpo.aviso], [200, true, false])
resendFalla = false

delete process.env.AVISO_PAGOS_CORREO
o = await evento('WH-PRUEBA-9', 'BILLING.SUBSCRIPTION.ACTIVATED', { id: 'I-UNO' })
ver('sin AVISO_PAGOS_CORREO no se manda nada y todo sigue igual', [o.codigo, o.cuerpo.resultado.activo, correos.length], [200, true, 5])

firmaOk = false
o = await evento('WH-PRUEBA-10', 'BILLING.SUBSCRIPTION.ACTIVATED', { id: 'I-UNO' })
ver('firma falsa: 401 y ningún correo', [o.codigo, correos.length], [401, 5])

ver('los correos no traen HTML inyectable', correos.every((c) => !/<script/i.test(c.html)), true)
console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0')
process.exit(fallos ? 1 : 0)

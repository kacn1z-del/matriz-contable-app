// Prueba sin internet de api/mi-cuenta.js ("Mis pagos": ver pagos y cancelar la suscripción propia).
// PayPal, Firestore y las llaves de Firebase están simulados.   node pruebas/api/prueba-mi-cuenta.mjs
import crypto from 'crypto'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const fb = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
Object.assign(process.env, {
  PAYPAL_CLIENT_ID: 'cliente', PAYPAL_SECRET: 'secreto', PAYPAL_ENTORNO: 'live', PAYPAL_PLAN_ID: 'P-MENSUAL', PAYPAL_PLAN_ID_CONTADOR: 'P-CONTA',
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'prueba@ejemplo.test', private_key: sa.privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
})
export const b64 = (x) => Buffer.from(x).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
export function tokenDe(uid, extra = {}, llave = fb.privateKey) {
  const ahora = Math.floor(Date.now() / 1000)
  const c = b64(JSON.stringify({ alg: 'RS256', kid: 'k1' }))
  const d = b64(JSON.stringify(Object.assign({ aud: 'matriz-contable-cr-app', iss: 'https://securetoken.google.com/matriz-contable-cr-app', exp: ahora + 3600, user_id: uid, email: uid + '@ejemplo.test' }, extra)))
  return c + '.' + d + '.' + b64(crypto.createSign('RSA-SHA256').update(c + '.' + d).sign(llave))
}
const { default: handler } = await import(pathToFileURL(path.resolve(aqui, '../../api/mi-cuenta.js')).href)

let fallos = 0
const ver = (n, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado)
  if (!ok) fallos++
  console.log((ok ? 'OK    ' : 'FALLA ') + n + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 500) + '  (esperaba ' + JSON.stringify(esperado) + ')'))
}
const DIA = 86400000
const planes = {
  pagaPaypal123: { email: 'a@ejemplo.test', inicioPrueba: new Date(Date.now() - 90 * DIA).toISOString(), pagadoHasta: new Date(Date.now() + 20 * DIA).toISOString(), paypalSuscripcion: 'I-AAA', tipoPlan: 'pro' },
  siempre1234567: { email: 'b@ejemplo.test', pagadoHasta: '2999-12-31T23:59:00Z' },
  enPrueba123456: { email: 'c@ejemplo.test', inicioPrueba: new Date(Date.now() - 3 * DIA).toISOString() },
  tieneLasDos123: { paypalSuscripcion: 'I-MX1', legalSuscripcion: 'I-LG1' },
  comboDelPlan12: { paypalSuscripcion: 'I-CMB', legalSuscripcion: 'I-CMB' },
  yaCancelada123: { paypalSuscripcion: 'I-OFF' },
  noExisteSus123: { paypalSuscripcion: 'I-NADA' },
  tercaPaypal123: { paypalSuscripcion: 'I-TER' },
  ajenaSus123456: { email: 'd@ejemplo.test', paypalSuscripcion: 'I-AAA' },
}
const subs = {
  'I-AAA': { id: 'I-AAA', status: 'ACTIVE', plan_id: 'P-MENSUAL', custom_id: 'pagaPaypal123', start_time: new Date(Date.now() - 60 * DIA).toISOString(), billing_info: { next_billing_time: new Date(Date.now() + 20 * DIA).toISOString() } },
}
for (const [id, uid, status] of [['I-MX1', 'tieneLasDos123', 'ACTIVE'], ['I-LG1', 'tieneLasDos123', 'SUSPENDED'], ['I-CMB', 'comboDelPlan12', 'ACTIVE'], ['I-OFF', 'yaCancelada123', 'CANCELLED'], ['I-TER', 'tercaPaypal123', 'ACTIVE']]) subs[id] = { id, status, plan_id: 'P-MENSUAL', custom_id: uid }
let falla = ''
const cancelaciones = [], parches = []
let urlTransacciones = ''
globalThis.fetch = async (url, op = {}) => {
  url = String(url)
  const r = (status, body) => ({ ok: status < 300, status, json: async () => body, headers: { get: () => 'max-age=3600' } })
  if (url.includes('securetoken@system.gserviceaccount.com')) return r(200, { k1: fb.publicKey.export({ type: 'spki', format: 'pem' }) })
  if (url === 'https://oauth2.googleapis.com/token') return r(200, { access_token: 'tok-google' })
  if (url.endsWith('/v1/oauth2/token')) return r(200, { access_token: 'tok' })
  let m = /\/v1\/billing\/subscriptions\/([^/?]+)\/transactions\?(.*)$/.exec(url)
  if (m) { urlTransacciones = url; return r(200, { transactions: [
    { id: 'T1', status: 'COMPLETED', time: new Date(Date.now() - 60 * DIA).toISOString(), amount_with_breakdown: { gross_amount: { currency_code: 'USD', value: '21.00' } } },
    { id: 'T2', status: 'COMPLETED', time: new Date(Date.now() - 30 * DIA).toISOString(), amount_with_breakdown: { gross_amount: { currency_code: 'USD', value: '21.00' } } },
    { id: 'T3', status: 'DECLINED', time: new Date(Date.now() - 29 * DIA).toISOString(), amount_with_breakdown: { gross_amount: { currency_code: 'USD', value: '21.00' } } },
  ] }) }
  m = /\/v1\/billing\/subscriptions\/([^/?]+)\/cancel$/.exec(url)
  if (m) { cancelaciones.push([m[1], JSON.parse(op.body).reason]); if (m[1] === 'I-TER') return r(422, {}); subs[m[1]].status = 'CANCELLED'; return r(204, {}) }
  m = /\/v1\/billing\/subscriptions\/([^/?]+)$/.exec(url)
  if (m && falla === 'paypal') return r(503, {})
  if (m) return subs[m[1]] ? r(200, JSON.parse(JSON.stringify(subs[m[1]]))) : r(404, {})
  m = /documents\/planes\/([^?]+)(\?.*)?$/.exec(url)
  if (m) {
    if (op.method === 'PATCH') { parches.push([m[1], m[2], JSON.parse(op.body).fields]); return r(200, {}) }
    if (falla === 'firestore') return r(500, {})
    const p = planes[m[1]]; if (!p) return r(404, {})
    return r(200, { fields: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, /Prueba|Hasta/.test(k) ? { timestampValue: v } : { stringValue: v }])) })
  }
  throw new Error('fetch inesperado ' + url)
}
async function llamar(body, metodo = 'POST') {
  const o = { codigo: 0, cuerpo: null, status(c) { o.codigo = c; return o }, json(b) { o.cuerpo = b; return o }, setHeader() {}, end() { return o } }
  await handler({ method: metodo, headers: {}, body }, o)
  return o
}

let o = await llamar({ accion: 'pagos' })
ver('sin sesión: 401', o.codigo, 401)
o = await llamar({ accion: 'pagos', idToken: tokenDe('pagaPaypal123', {}, crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey) })
ver('token firmado por otro: 401', o.codigo, 401)
o = await llamar({ accion: 'pagos', idToken: tokenDe('pagaPaypal123', { exp: Math.floor(Date.now() / 1000) - 7200 }) })
ver('token vencido: 401', o.codigo, 401)
o = await llamar({ accion: 'pagos', idToken: tokenDe('pagaPaypal123', { aud: 'otro-proyecto', iss: 'https://securetoken.google.com/otro-proyecto' }) })
ver('token de otro proyecto: 401', o.codigo, 401)

o = await llamar({ accion: 'pagos', idToken: tokenDe('pagaPaypal123') })
ver('pagos: suscripción activa con plan y próximo cobro', [o.codigo, o.cuerpo.suscripcion.estado, o.cuerpo.suscripcion.nombre, o.cuerpo.suscripcion.precio, !!o.cuerpo.suscripcion.proximoCobro], [200, 'ACTIVE', 'Pro mensual', '$21 al mes', true])
ver('pagos: lista de pagos, el más nuevo primero', o.cuerpo.pagos.map((p) => p.ref + ':' + p.estado + ':' + p.monto), ['T3:no se cobró:$21.00 USD', 'T2:pagado:$21.00 USD', 'T1:pagado:$21.00 USD'])
ver('pide los pagos desde que empezó la suscripción', /start_time=/.test(urlTransacciones) && /end_time=/.test(urlTransacciones), true)
ver('no devuelve el correo ni datos de la tarjeta', /@|card|tarjeta/i.test(JSON.stringify(o.cuerpo)), false)

o = await llamar({ accion: 'pagos', idToken: tokenDe('siempre1234567') })
ver('cuenta "para siempre"', [o.codigo, o.cuerpo.siempre, o.cuerpo.suscripcion, o.cuerpo.pagos.length], [200, true, null, 0])
o = await llamar({ accion: 'pagos', idToken: tokenDe('enPrueba123456') })
ver('cuenta en prueba: sin suscripción ni pagos', [o.codigo, o.cuerpo.siempre, o.cuerpo.suscripcion, o.cuerpo.pagos.length, !!o.cuerpo.inicioPrueba], [200, false, null, 0, true])
o = await llamar({ accion: 'pagos', idToken: tokenDe('ajenaSus123456') })
ver('una suscripción guardada que es de otra cuenta no se muestra', [o.codigo, o.cuerpo.suscripcion, o.cuerpo.pagos.length], [200, null, 0])

o = await llamar({ accion: 'cancelar', idToken: tokenDe('ajenaSus123456') })
ver('no se puede cancelar la suscripción de otra cuenta', [o.codigo, /no es de esta cuenta/.test(o.cuerpo.error), cancelaciones.length], [500, true, 0])
o = await llamar({ accion: 'cancelar', idToken: tokenDe('enPrueba123456') })
ver('cancelar sin suscripción: error claro', [o.codigo, /no tiene una suscripción/.test(o.cuerpo.error)], [500, true])
o = await llamar({ accion: 'cancelar', idToken: tokenDe('pagaPaypal123'), motivo: 'Es muy caro' })
ver('cancelar la propia: PayPal la cancela con el motivo', [o.codigo, o.cuerpo.cancelada, cancelaciones], [200, true, [['I-AAA', 'Cancelada por la persona desde la app: Es muy caro']]])
ver('guarda el estado CANCELLED sin tocar pagadoHasta', [parches[0][0], parches[0][2].paypalEstado.stringValue, 'pagadoHasta' in parches[0][2], /pagadoHasta/.test(parches[0][1])], ['pagaPaypal123', 'CANCELLED', false, false])
o = await llamar({ accion: 'cancelar', idToken: tokenDe('pagaPaypal123') })
ver('cancelar otra vez: no vuelve a llamar a PayPal', [o.codigo, o.cuerpo.yaEstaba, cancelaciones.length], [200, true, 1])
// Antes de eliminar la cuenta
const todo = async (uid) => { cancelaciones.length = parches.length = 0; const x = await llamar({ accion: 'cancelarTodo', idToken: tokenDe(uid) }); return [x.codigo, x.cuerpo.canceladas === undefined ? /No se borró nada/.test(x.cuerpo.error) : x.cuerpo.canceladas, cancelaciones.map((c) => c[0]).join()] }
o = await llamar({ accion: 'cancelarTodo' })
ver('eliminar: sin sesión 401', o.codigo, 401)
falla = 'paypal'
ver('eliminar: si PayPal no responde, da error', await todo('tieneLasDos123'), [500, true, ''])
falla = 'firestore'
ver('eliminar: si no se puede leer el plan, da error (no supone que no paga)', await todo('tieneLasDos123'), [500, true, ''])
falla = ''
ver('eliminar: cancela Matriz y WC Legal, también la suspendida', await todo('tieneLasDos123'), [200, 2, 'I-MX1,I-LG1'])
ver('eliminar: anota las dos como canceladas', [parches[0][2].paypalEstado.stringValue, parches[0][2].legalEstado.stringValue], ['CANCELLED', 'CANCELLED'])
ver('eliminar: el plan de las dos se cancela una sola vez', await todo('comboDelPlan12'), [200, 1, 'I-CMB'])
ver('eliminar: la que ya estaba cancelada no se toca', await todo('yaCancelada123'), [200, 0, ''])
ver('eliminar: una que PayPal no conoce no detiene', await todo('noExisteSus123'), [200, 0, ''])
ver('eliminar: sin suscripción sigue', await todo('enPrueba123456'), [200, 0, ''])
ver('eliminar: sin documento de plan sigue', await todo('nuncaTuvoPlan1'), [200, 0, ''])
ver('eliminar: no cancela la de otra cuenta', await todo('ajenaSus123456'), [200, 0, ''])
ver('eliminar: si PayPal no la cancela de verdad, da error', await todo('tercaPaypal123'), [500, true, 'I-TER'])

o = await llamar({ accion: 'otra', idToken: tokenDe('pagaPaypal123') })
ver('acción desconocida: 400', o.codigo, 400)
o = await llamar({}, 'GET')
ver('GET: 405', o.codigo, 405)
console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0')
process.exit(fallos ? 1 : 0)

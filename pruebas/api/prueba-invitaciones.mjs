// Prueba sin internet de "Invitá a un colega" (api/_invitaciones.js, api/mi-cuenta.js y el webhook de PayPal).
// Firestore, PayPal, Resend y las llaves de Firebase están simulados.   node pruebas/api/prueba-invitaciones.mjs
import crypto from 'crypto'
import path from 'path'
import { Readable } from 'stream'
import { fileURLToPath, pathToFileURL } from 'url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const fb = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
Object.assign(process.env, {
  PAYPAL_CLIENT_ID: 'cliente', PAYPAL_SECRET: 'secreto', PAYPAL_ENTORNO: 'live', PAYPAL_PLAN_ID: 'P-MENSUAL', PAYPAL_WEBHOOK_ID: 'WH1',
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
const { default: miCuenta } = await import(pathToFileURL(path.resolve(aqui, '../../api/mi-cuenta.js')).href)
const { default: webhook } = await import(pathToFileURL(path.resolve(aqui, '../../api/paypal-webhook.js')).href)
const inv = await import(pathToFileURL(path.resolve(aqui, '../../api/_invitaciones.js')).href)

let fallos = 0
const ver = (n, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado)
  if (!ok) fallos++
  console.log((ok ? 'OK    ' : 'FALLA ') + n + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 500) + '  (esperaba ' + JSON.stringify(esperado) + ')'))
}
const DIA = 86400000
// ── Firestore de mentira ──
const bd = new Map() // 'coleccion/id' → objeto plano
const aCampo = (v) => typeof v === 'number' ? { integerValue: String(v) } : /^\d{4}-\d\d-\d\dT/.test(String(v)) ? { timestampValue: v } : { stringValue: String(v) }
const deCampo = (c) => 'integerValue' in c ? Number(c.integerValue) : 'timestampValue' in c ? c.timestampValue : 'nullValue' in c ? null : c.stringValue
const subs = {}, devoluciones = [], correos = []
let falloDevolucion = false
globalThis.fetch = async (url, op = {}) => {
  url = String(url)
  const metodo = op.method || 'GET'
  const r = (status, body) => ({ ok: status < 300, status, json: async () => body, headers: { get: () => 'max-age=3600' } })
  if (url.includes('securetoken@system.gserviceaccount.com')) return r(200, { k1: fb.publicKey.export({ type: 'spki', format: 'pem' }) })
  if (url === 'https://oauth2.googleapis.com/token') return r(200, { access_token: 'tok-google' })
  if (url.endsWith('/v1/oauth2/token')) return r(200, { access_token: 'tok' })
  if (url.endsWith('/v1/notifications/verify-webhook-signature')) return r(200, { verification_status: 'SUCCESS' })
  if (url === 'https://api.resend.com/emails') { correos.push(JSON.parse(op.body)); return r(200, {}) }
  let m = /\/v1\/payments\/sale\/([^/]+)\/refund$/.exec(url)
  if (m) { if (falloDevolucion) return r(422, {}); devoluciones.push(m[1]); return r(201, { state: 'completed' }) }
  m = /\/v1\/billing\/subscriptions\/([^/?]+)$/.exec(url)
  if (m) return subs[m[1]] ? r(200, JSON.parse(JSON.stringify(subs[m[1]]))) : r(404, {})
  const base = /\/databases\/\(default\)\/documents(.*)$/.exec(url)
  if (!base) throw new Error('fetch inesperado ' + url)
  const resto = base[1]
  if (resto === ':commit') {
    for (const w of JSON.parse(op.body).writes) {
      const clave = w.transform.document.split('/documents/')[1]
      const doc = bd.get(clave) || {}
      for (const t of w.transform.fieldTransforms) doc[t.fieldPath] = (Number(doc[t.fieldPath]) || 0) + Number(t.increment.integerValue)
      bd.set(clave, doc)
    }
    return r(200, {})
  }
  if (resto === ':runAggregationQuery') {
    const q = JSON.parse(op.body).structuredAggregationQuery.structuredQuery
    const col = q.from[0].collectionId, f = q.where.fieldFilter
    const n = [...bd.entries()].filter(([k, v]) => k.startsWith(col + '/') && v[f.field.fieldPath] === f.value.stringValue).length
    return r(200, [{ result: { aggregateFields: { n: { integerValue: String(n) } } } }])
  }
  m = /^\/([^/?]+)\?documentId=(.+)$/.exec(resto)
  if (m && metodo === 'POST') {
    const clave = m[1] + '/' + decodeURIComponent(m[2])
    if (bd.has(clave)) return r(409, {})
    const f = JSON.parse(op.body).fields; const o = {}
    for (const k in f) o[k] = deCampo(f[k])
    bd.set(clave, o); return r(200, {})
  }
  m = /^\/([^?]+)(\?(.*))?$/.exec(resto)
  if (m && metodo === 'PATCH') {
    const doc = bd.get(m[1]) || {}
    const f = JSON.parse(op.body).fields
    for (const k in f) doc[k] = deCampo(f[k])
    bd.set(m[1], doc); return r(200, {})
  }
  if (m && metodo === 'GET') {
    const doc = bd.get(m[1]); if (!doc) return r(404, {})
    return r(200, { fields: Object.fromEntries(Object.entries(doc).filter(([, v]) => v != null).map(([k, v]) => [k, aCampo(v)])) })
  }
  throw new Error('Firestore inesperado ' + metodo + ' ' + resto)
}
async function llamarCuenta(uid, body) {
  const o = { codigo: 0, cuerpo: null, status(c) { o.codigo = c; return o }, json(b) { o.cuerpo = b; return o }, setHeader() {}, end() { return o } }
  await miCuenta({ method: 'POST', headers: {}, body: Object.assign({ idToken: tokenDe(uid) }, body) }, o)
  return o
}
async function evento(id, tipo, recurso) {
  const req = Readable.from([Buffer.from(JSON.stringify({ id, event_type: tipo, resource: recurso }))])
  req.method = 'POST'; req.headers = {}
  const o = { codigo: 0, cuerpo: null, status(c) { o.codigo = c; return o }, json(b) { o.cuerpo = b; return o }, setHeader() {} }
  await webhook(req, o)
  return o
}
const sus = (id, uid, ciclos, estado = 'ACTIVE') => ({ id, plan_id: 'P-MENSUAL', status: estado, custom_id: uid, create_time: new Date().toISOString(),
  billing_info: { next_billing_time: new Date(Date.now() + 30 * DIA).toISOString(), cycle_executions: [{ tenure_type: 'REGULAR', cycles_completed: ciclos }] } })
const hace = (d) => new Date(Date.now() - d * DIA).toISOString()

// Cuentas: Ana invita (paga con PayPal); Beto es nuevo; Caro es vieja; Dani invita sin suscripción
bd.set('planes/AnaCuenta123', { email: 'ana@ejemplo.test', inicioPrueba: hace(90), pagadoHasta: new Date(Date.now() + 20 * DIA).toISOString(), paypalSuscripcion: 'I-ANA', paypalEstado: 'ACTIVE' })
subs['I-ANA'] = sus('I-ANA', 'AnaCuenta123', 3)
bd.set('planes/BetoCuenta12', { email: 'beto@ejemplo.test', inicioPrueba: hace(1) })
bd.set('planes/CaroCuenta12', { email: 'caro@ejemplo.test', inicioPrueba: hace(40) })
bd.set('planes/DaniCuenta12', { email: 'dani@ejemplo.test', inicioPrueba: hace(60), pagadoHasta: hace(5) })
bd.set('planes/EvaCuenta123', { email: 'eva@ejemplo.test', inicioPrueba: hace(2) })

let o = await llamarCuenta('AnaCuenta123', { accion: 'invitacion' })
const codigo = o.cuerpo.codigo
ver('crea un código de 6 letras y números sin confusiones (sin 0, O, 1, I, L)', [o.codigo, /^[A-HJ-KM-NP-Z2-9]{6}$/.test(codigo), o.cuerpo.invitados, o.cuerpo.pagaron], [200, true, 0, 0])
o = await llamarCuenta('AnaCuenta123', { accion: 'invitacion' })
ver('el código no cambia la segunda vez', o.cuerpo.codigo, codigo)
ver('queda guardado de quién es', bd.get('invitaciones/' + codigo).uid, 'AnaCuenta123')

o = await llamarCuenta('AnaCuenta123', { accion: 'usarInvitacion', codigo })
ver('no se puede usar el propio código', o.cuerpo.ok, false)
o = await llamarCuenta('CaroCuenta12', { accion: 'usarInvitacion', codigo })
ver('una cuenta vieja no puede usar invitaciones', [o.cuerpo.ok, o.cuerpo.motivo], [false, 'Las invitaciones son para cuentas nuevas.'])
o = await llamarCuenta('BetoCuenta12', { accion: 'usarInvitacion', codigo: 'ZZZZZZ' })
ver('código inexistente', o.cuerpo.ok, false)
o = await llamarCuenta('BetoCuenta12', { accion: 'usarInvitacion', codigo: codigo.toLowerCase() })
ver('Beto (nuevo) usa el código de Ana (sin importar mayúsculas)', [o.codigo, o.cuerpo.ok, bd.get('planes/BetoCuenta12').invitadoPor], [200, true, 'AnaCuenta123'])
o = await llamarCuenta('BetoCuenta12', { accion: 'usarInvitacion', codigo })
ver('no se puede cambiar quién lo invitó', o.cuerpo.ok, false)
o = await llamarCuenta('AnaCuenta123', { accion: 'invitacion' })
ver('Ana ve 1 invitado, 0 suscritos', [o.cuerpo.invitados, o.cuerpo.pagaron], [1, 0])

// Beto paga con PayPal → mes gratis para los dos (Ana tiene suscripción → mes guardado; Beto también)
subs['I-BETO'] = sus('I-BETO', 'BetoCuenta12', 1)
o = await evento('WH-PRUEBA-1', 'BILLING.SUBSCRIPTION.ACTIVATED', { id: 'I-BETO' })
ver('Beto se activa', [o.codigo, o.cuerpo.resultado.activo], [200, true])
ver('los dos tienen un mes gratis guardado', [bd.get('planes/AnaCuenta123').mesesGratis, bd.get('planes/BetoCuenta12').mesesGratis], [1, 1])
ver('el correo al administrador lo dice', /Invitación: Lo invitó un colega: mes gratis para los dos/.test(correos.at(-1).text), true)
o = await evento('WH-PRUEBA-2', 'PAYMENT.SALE.COMPLETED', { id: 'VENTA1BETO', billing_agreement_id: 'I-BETO', amount: { total: '21.00', currency: 'USD' } })
o = await evento('WH-PRUEBA-1B', 'BILLING.SUBSCRIPTION.ACTIVATED', { id: 'I-BETO' })
ver('el primer cobro y el aviso repetido no premian otra vez', [bd.get('planes/AnaCuenta123').mesesGratis, bd.get('planes/BetoCuenta12').mesesGratis, devoluciones.length], [1, 1, 0])
o = await llamarCuenta('AnaCuenta123', { accion: 'invitacion' })
ver('Ana ve 1 suscrito y 1 mes guardado', [o.cuerpo.pagaron, o.cuerpo.mesesGratis], [1, 1])
o = await llamarCuenta('AnaCuenta123', { accion: 'pagos' })
ver('"Mis pagos" de Ana muestra el mes gratis', o.cuerpo.mesesGratis, 1)

// Próximo cobro mensual de Ana → se le devuelve
subs['I-ANA'] = sus('I-ANA', 'AnaCuenta123', 4)
o = await evento('WH-PRUEBA-3', 'PAYMENT.SALE.COMPLETED', { id: 'VENTA4ANA', billing_agreement_id: 'I-ANA', amount: { total: '21.00', currency: 'USD' } })
ver('el cobro de Ana se devuelve y gasta su mes gratis', [devoluciones, bd.get('planes/AnaCuenta123').mesesGratis, bd.get('devoluciones/VENTA4ANA').estado], [['VENTA4ANA'], 0, 'devuelto'])
ver('el correo al administrador lo dice', /Mes gratis: Se le devolvió este cobro/.test(correos.at(-1).text), true)
o = await evento('WH-PRUEBA-3', 'PAYMENT.SALE.COMPLETED', { id: 'VENTA4ANA', billing_agreement_id: 'I-ANA', amount: { total: '21.00', currency: 'USD' } })
o = await evento('WH-PRUEBA-3C', 'PAYMENT.SALE.COMPLETED', { id: 'VENTA4ANA', billing_agreement_id: 'I-ANA', amount: { total: '21.00', currency: 'USD' } })
ver('el mismo cobro nunca se devuelve dos veces', devoluciones.length, 1)
subs['I-ANA'] = sus('I-ANA', 'AnaCuenta123', 5)
o = await evento('WH-PRUEBA-4', 'PAYMENT.SALE.COMPLETED', { id: 'VENTA5ANA', billing_agreement_id: 'I-ANA', amount: { total: '21.00', currency: 'USD' } })
ver('sin mes gratis, el siguiente cobro se queda', devoluciones.length, 1)

// Dani invita sin suscripción: cuando Eva paga, Dani recibe 30 días de Pro
o = await llamarCuenta('DaniCuenta12', { accion: 'invitacion' })
await llamarCuenta('EvaCuenta123', { accion: 'usarInvitacion', codigo: o.cuerpo.codigo })
subs['I-EVA'] = sus('I-EVA', 'EvaCuenta123', 1)
falloDevolucion = false
o = await evento('WH-PRUEBA-5', 'BILLING.SUBSCRIPTION.ACTIVATED', { id: 'I-EVA' })
const diasDani = Math.round((Date.parse(bd.get('planes/DaniCuenta12').pagadoHasta) - Date.now()) / DIA)
ver('Dani (sin suscripción) recibe 30 días de Pro; Eva un mes guardado', [diasDani, bd.get('planes/DaniCuenta12').mesesGratis, bd.get('planes/EvaCuenta123').mesesGratis], [30, undefined, 1])

// Si PayPal no deja devolver, no se gasta el mes y se avisa
subs['I-EVA'] = sus('I-EVA', 'EvaCuenta123', 2)
falloDevolucion = true
o = await evento('WH-PRUEBA-6', 'PAYMENT.SALE.COMPLETED', { id: 'VENTA2EVA', billing_agreement_id: 'I-EVA', amount: { total: '21.00', currency: 'USD' } })
ver('si PayPal no deja devolver: no se gasta el mes y se avisa', [o.codigo, bd.get('planes/EvaCuenta123').mesesGratis, /El mes gratis sigue guardado y se devuelve el próximo cobro/.test(correos.at(-1).text)], [200, 1, true])
falloDevolucion = false
subs['I-EVA'] = sus('I-EVA', 'EvaCuenta123', 3)
o = await evento('WH-PRUEBA-7', 'PAYMENT.SALE.COMPLETED', { id: 'VENTA3EVA', billing_agreement_id: 'I-EVA', amount: { total: '21.00', currency: 'USD' } })
ver('y el próximo cobro sí se devuelve', [devoluciones.at(-1), bd.get('planes/EvaCuenta123').mesesGratis], ['VENTA3EVA', 0])

// Un cobro anual ($210) no se devuelve entero
bd.set('planes/FabiCuenta12', { email: 'fabi@ejemplo.test', mesesGratis: 1 })
ver('un cobro grande (anual) no se devuelve', await inv.devolverSiTieneMesGratis('FabiCuenta12', 'VENTAANUAL1', '210.00'), null)
// Pro para siempre: no se le suma nada
bd.set('planes/GabiCuenta12', { email: 'gabi@ejemplo.test', pagadoHasta: '2999-12-31T23:59:00Z' })
ver('Pro para siempre: no cambia nada', [await inv.darMesGratis('GabiCuenta12'), bd.get('planes/GabiCuenta12').pagadoHasta], ['siempre', '2999-12-31T23:59:00Z'])
// Suscripción cancelada desde PayPal (lo guardado dice ACTIVE): se dan 30 días, no un mes que nunca se usaría
bd.set('planes/HugoCuenta12', { email: 'hugo@ejemplo.test', pagadoHasta: new Date(Date.now() + 10 * DIA).toISOString(), paypalSuscripcion: 'I-HUGO', paypalEstado: 'ACTIVE' })
subs['I-HUGO'] = sus('I-HUGO', 'HugoCuenta12', 2, 'CANCELLED')
ver('cancelada en PayPal: 30 días más sobre lo que ya tenía', [await inv.darMesGratis('HugoCuenta12'), Math.round((Date.parse(bd.get('planes/HugoCuenta12').pagadoHasta) - Date.now()) / DIA)], ['30-dias', 40])
// Tope de meses guardados
bd.set('planes/IvanCuenta12', { email: 'ivan@ejemplo.test', paypalSuscripcion: 'I-IVAN', mesesGratis: 12 })
subs['I-IVAN'] = sus('I-IVAN', 'IvanCuenta12', 2)
ver('tope de 12 meses guardados', [await inv.darMesGratis('IvanCuenta12'), bd.get('planes/IvanCuenta12').mesesGratis], ['tope', 12])
console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0')
process.exit(fallos ? 1 : 0)

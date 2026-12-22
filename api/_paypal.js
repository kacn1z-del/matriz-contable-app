/**
 * Ayudantes compartidos para cobrar el plan Pro de Matriz Contable CR con
 * suscripciones de PayPal. (Vercel no publica como función los archivos que
 * empiezan con guion bajo, así que este archivo solo lo usan los demás.)
 *
 * Variables en Vercel (Settings → Environment Variables):
 *   PAYPAL_CLIENT_ID          Client ID de la app REST de PayPal (el mismo de kenychinchilla.com)
 *   PAYPAL_SECRET             Secret de esa misma app
 *   PAYPAL_PLAN_ID            ID del plan Pro mensual de $21 (empieza con P-)
 *   PAYPAL_PLAN_ID_ANUAL      (opcional) ID del plan Pro anual de $210
 *   PAYPAL_PLAN_ID_CONTADOR   (opcional) ID del plan Contador mensual de $49
 *   PAYPAL_PLAN_ID_CONTADOR_ANUAL (opcional) ID del plan Contador anual de $490
 *   PAYPAL_WEBHOOK_ID         ID del webhook (lo da PayPal al crearlo)
 *   PAYPAL_ENTORNO            "live" (cobros reales) o "sandbox" (pruebas)
 *   FIREBASE_SERVICE_ACCOUNT  El JSON completo de la cuenta de servicio de Firebase
 */
import crypto from 'crypto'

const PROYECTO_FIREBASE = 'matriz-contable-cr-app'

// Planes que se venden. Solo aparecen los que tienen su ID puesto en Vercel.
export const PLANES = [
  { clave: 'mensual', env: 'PAYPAL_PLAN_ID', tipo: 'pro', nombre: 'Pro mensual', precio: '$21', periodo: 'al mes', nota: 'Todas las funciones Pro' },
  { clave: 'anual', env: 'PAYPAL_PLAN_ID_ANUAL', tipo: 'pro', nombre: 'Pro anual', precio: '$210', periodo: 'al año', nota: '2 meses gratis' },
  { clave: 'contador', env: 'PAYPAL_PLAN_ID_CONTADOR', tipo: 'contador', nombre: 'Contador mensual', precio: '$49', periodo: 'al mes', nota: 'Todo Pro + empresas sin límite' },
  { clave: 'contadorAnual', env: 'PAYPAL_PLAN_ID_CONTADOR_ANUAL', tipo: 'contador', nombre: 'Contador anual', precio: '$490', periodo: 'al año', nota: 'Contador con 2 meses gratis' },
]
export function planesConfigurados() {
  return PLANES.filter((p) => process.env[p.env]).map((p) => Object.assign({ id: process.env[p.env] }, p))
}

export function baseApiPaypal() {
  return process.env.PAYPAL_ENTORNO === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com'
}

export function ponerCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

export function leerCuerpo(req) {
  let body = req.body
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch (e) {
      body = {}
    }
  }
  return body || {}
}

// ── PayPal ─────────────────────────────────────────────────
export async function tokenPaypal() {
  const credencial = Buffer.from(process.env.PAYPAL_CLIENT_ID + ':' + process.env.PAYPAL_SECRET).toString('base64')
  const r = await fetch(baseApiPaypal() + '/v1/oauth2/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + credencial, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  })
  const d = await r.json()
  if (!r.ok || !d.access_token) throw new Error('PayPal no dio acceso: revisá PAYPAL_CLIENT_ID y PAYPAL_SECRET')
  return d.access_token
}

export async function leerSuscripcion(id, token) {
  if (!/^I-[A-Z0-9]+$/.test(String(id || ''))) throw new Error('ID de suscripción inválido')
  const r = await fetch(baseApiPaypal() + '/v1/billing/subscriptions/' + encodeURIComponent(id), {
    headers: { Authorization: 'Bearer ' + (token || (await tokenPaypal())), 'Content-Type': 'application/json' },
  })
  const d = await r.json()
  if (!r.ok) throw new Error('PayPal no encontró la suscripción')
  return d
}

// Hasta cuándo queda pagado el Pro según la suscripción (con 3 días de gracia
// para que un cobro que se atrasa un poco no le apague el Pro a nadie)
export function pagadoHastaDeSuscripcion(s) {
  const prox = s && s.billing_info && s.billing_info.next_billing_time
  const ultimo = s && s.billing_info && s.billing_info.last_payment && s.billing_info.last_payment.time
  let base = prox ? new Date(prox) : null
  if (!base && ultimo) {
    base = new Date(ultimo)
    base.setMonth(base.getMonth() + 1)
  }
  if (!base || isNaN(base)) return null
  return new Date(base.getTime() + 3 * 86400000)
}

// ── Firebase (con la cuenta de servicio; no pasa por las rules) ──
let tokenGoogleCache = { token: null, vence: 0 }

function base64url(x) {
  return Buffer.from(x).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}

export async function tokenGoogle() {
  if (tokenGoogleCache.token && Date.now() < tokenGoogleCache.vence) return tokenGoogleCache.token
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}')
  if (!sa.client_email || !sa.private_key) throw new Error('Falta FIREBASE_SERVICE_ACCOUNT en Vercel')
  const ahora = Math.floor(Date.now() / 1000)
  const cabecera = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const datos = base64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: ahora,
    exp: ahora + 3600,
  }))
  const firma = crypto.createSign('RSA-SHA256').update(cabecera + '.' + datos).sign(sa.private_key.replace(/\\n/g, '\n'))
  const jwt = cabecera + '.' + datos + '.' + base64url(firma)
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + jwt,
  })
  const d = await r.json()
  if (!r.ok || !d.access_token) throw new Error('Google no aceptó la cuenta de servicio')
  tokenGoogleCache = { token: d.access_token, vence: Date.now() + 50 * 60000 }
  return d.access_token
}

// Guarda en planes/{uid} hasta cuándo está pagado (solo agranda, nunca acorta)
export async function activarPlanPro(uid, hasta, datosSuscripcion, tipoPlan) {
  if (!/^[A-Za-z0-9]{10,64}$/.test(String(uid || ''))) throw new Error('La suscripción no trae una cuenta válida')
  const token = await tokenGoogle()
  const url = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO_FIREBASE + '/databases/(default)/documents/planes/' + uid
  const actual = await fetch(url, { headers: { Authorization: 'Bearer ' + token } }).then((r) => (r.ok ? r.json() : null))
  const anterior = actual && actual.fields && actual.fields.pagadoHasta && actual.fields.pagadoHasta.timestampValue
  if (anterior && new Date(anterior) > hasta) hasta = new Date(anterior)
  const campos = {
    pagadoHasta: { timestampValue: hasta.toISOString() },
    paypalSuscripcion: { stringValue: datosSuscripcion.id || '' },
    paypalEstado: { stringValue: datosSuscripcion.status || '' },
    tipoPlan: { stringValue: tipoPlan || 'pro' },
    actualizadoPor: { stringValue: 'paypal' },
    actualizado: { timestampValue: new Date().toISOString() },
  }
  const mascara = Object.keys(campos).map((k) => 'updateMask.fieldPaths=' + k).join('&')
  const r = await fetch(url + '?' + mascara, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: campos }),
  })
  if (!r.ok) throw new Error('No se pudo guardar el plan en Firebase (' + r.status + ')')
  return hasta
}

// Cancela una suscripción en PayPal (si ya estaba cancelada, PayPal responde 422 y no pasa nada)
export async function cancelarSuscripcion(id, token, motivo) {
  if (!/^I-[A-Z0-9]+$/.test(String(id || ''))) return
  const r = await fetch(baseApiPaypal() + '/v1/billing/subscriptions/' + encodeURIComponent(id) + '/cancel', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + (token || (await tokenPaypal())), 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: String(motivo || 'Suscripción repetida').slice(0, 120) }),
  })
  if (!r.ok && r.status !== 422) throw new Error('PayPal no dejó cancelar la suscripción repetida (' + r.status + ')')
}

// Lee planes/{uid} con la cuenta de servicio: hasta cuándo está pagado y qué suscripción tiene guardada
export async function leerPlanGuardado(uid) {
  if (!/^[A-Za-z0-9]{10,64}$/.test(String(uid || ''))) return null
  const token = await tokenGoogle()
  const url = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO_FIREBASE + '/databases/(default)/documents/planes/' + uid
  const d = await fetch(url, { headers: { Authorization: 'Bearer ' + token } }).then((r) => (r.ok ? r.json() : null))
  const f = (d && d.fields) || {}
  return {
    pagadoHasta: (f.pagadoHasta && f.pagadoHasta.timestampValue) || null,
    paypalSuscripcion: (f.paypalSuscripcion && f.paypalSuscripcion.stringValue) || '',
    email: (f.email && f.email.stringValue) || '',
  }
}

const ESTADOS_VIGENTES = ['ACTIVE', 'APPROVED']
function momentoDe(s) {
  return Date.parse((s && (s.create_time || s.start_time)) || '') || 0
}

// Una cuenta solo puede tener una suscripción. Si aparece otra (pagó dos veces, o cambió de plan),
// se queda la más nueva y la otra se cancela en PayPal para que no le cobren doble.
// Una suspendida (PayPal no pudo cobrarla) siempre se cancela frente a una activa.
export async function resolverRepetida(s, token) {
  const guardado = await leerPlanGuardado(s.custom_id)
  const otraId = guardado && guardado.paypalSuscripcion
  if (!otraId || otraId === s.id) return null
  let otra = null
  try {
    otra = await leerSuscripcion(otraId, token)
  } catch (e) {
    return null
  }
  if (!otra || otra.custom_id !== s.custom_id) return null
  if (otra.status === 'SUSPENDED' || (ESTADOS_VIGENTES.indexOf(otra.status) !== -1 && momentoDe(s) >= momentoDe(otra))) {
    await cancelarSuscripcion(otra.id, token, 'Reemplazada por una suscripción nueva de la misma cuenta')
    return { cancelada: otra.id }
  }
  if (ESTADOS_VIGENTES.indexOf(otra.status) !== -1) {
    await cancelarSuscripcion(s.id, token, 'Repetida: la cuenta ya tiene una suscripción más nueva')
    return { cancelarEsta: true, vigente: otra.id }
  }
  return null
}

// Lo que necesita la página de pago antes de mostrar los botones: ¿esta cuenta ya paga?
export async function estadoDeCuenta(uid) {
  if (!/^[A-Za-z0-9]{10,64}$/.test(String(uid || ''))) throw new Error('Cuenta inválida')
  const g = await leerPlanGuardado(uid)
  if (g && g.pagadoHasta && new Date(g.pagadoHasta).getFullYear() >= 2999) return { activa: false, siempre: true }
  if (!g || !g.paypalSuscripcion) return { activa: false }
  let s = null
  try {
    s = await leerSuscripcion(g.paypalSuscripcion)
  } catch (e) {
    return { activa: false }
  }
  if (s.custom_id !== uid) return { activa: false }
  const plan = planesConfigurados().find((p) => p.id === s.plan_id)
  const base = { plan: plan ? plan.clave : '', nombre: plan ? plan.nombre : '', proximoCobro: (s.billing_info && s.billing_info.next_billing_time) || null }
  if (ESTADOS_VIGENTES.indexOf(s.status) !== -1) return Object.assign({ activa: true }, base)
  if (s.status === 'SUSPENDED') return Object.assign({ activa: false, suspendida: true }, base)
  return { activa: false }
}

// Revisa la suscripción en PayPal y, si está activa, le da el Pro a su cuenta
export async function procesarSuscripcion(id) {
  const token = await tokenPaypal()
  const s = await leerSuscripcion(id, token)
  const plan = planesConfigurados().find((p) => p.id === s.plan_id)
  if (!plan) throw new Error('Esa suscripción no es de un plan de Matriz Contable')
  if (s.status !== 'ACTIVE') return { activo: false, estado: s.status }
  const hasta = pagadoHastaDeSuscripcion(s)
  if (!hasta) return { activo: false, estado: 'SIN_FECHA' }
  const repetida = await resolverRepetida(s, token)
  if (repetida && repetida.cancelarEsta) return { activo: false, estado: 'REPETIDA_CANCELADA', vigente: repetida.vigente }
  const final = await activarPlanPro(s.custom_id, hasta, s, plan.tipo)
  return { activo: true, hasta: final.toISOString(), uid: s.custom_id, plan: plan.clave, tipo: plan.tipo, canceladaAnterior: (repetida && repetida.cancelada) || null }
}

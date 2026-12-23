/**
 * api/mi-cuenta.js
 *
 * Lo que la persona ve y hace con su propia cuenta desde la app (siempre con su
 * idToken de Firebase; nunca se puede tocar la cuenta de otro):
 *
 *   POST { accion: 'pagos', idToken }              → plan, próximo cobro y pagos hechos
 *   POST { accion: 'cancelar', idToken, motivo }   → cancela su suscripción de PayPal
 *                                                     (el Pro sigue hasta lo que ya pagó)
 *   POST { accion: 'invitacion', idToken }         → su código para invitar colegas y cuántos van
 *   POST { accion: 'usarInvitacion', idToken, codigo } → anota quién invitó a esta cuenta nueva
 *   POST { accion: 'sinpe', idToken, plan, monto, comprobante, foto } → manda un comprobante de SINPE
 *   Con app: 'legal', 'pagos' y 'cancelar' son los de WC Legal.
 *   Solo administrador (lo deciden las reglas de Firestore, ver api/_sinpe.js):
 *   POST { accion: 'sinpePendientes', idToken }    → comprobantes por revisar
 *   POST { accion: 'sinpeFoto', idToken, id }      → la foto de un comprobante
 *   POST { accion: 'sinpeResolver', idToken, id, aprobar, motivo } → aprobar o rechazar
 *
 * Variables de Vercel que ya existen: FIREBASE_SERVICE_ACCOUNT y las de PayPal.
 */
import { ponerCors, leerCuerpo, tokenPaypal, baseApiPaypal, leerSuscripcion, planesConfigurados, tokenGoogle, CAMPOS_PRODUCTO } from './_paypal.js'
import { verificarToken } from './_token-firebase.js'
import { miInvitacion, usarInvitacion } from './_invitaciones.js'
import { registrarSinpe, pagosSinpeDeCuenta, sinpePendientes, fotoSinpe, resolverSinpe } from './_sinpe.js'

const PROYECTO = 'matriz-contable-cr-app'
const BASE_FS = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO + '/databases/(default)/documents'

function valorFs(v) {
  if (!v) return null
  if ('stringValue' in v) return v.stringValue
  if ('timestampValue' in v) return v.timestampValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return v.doubleValue
  if ('booleanValue' in v) return v.booleanValue
  if ('nullValue' in v) return null
  return null
}
export async function leerDoc(ruta, token) {
  const r = await fetch(BASE_FS + '/' + ruta, { headers: { Authorization: 'Bearer ' + (token || (await tokenGoogle())) } })
  if (!r.ok) return null
  const d = await r.json()
  const f = d.fields || {}
  const o = {}
  for (const k of Object.keys(f)) o[k] = valorFs(f[k])
  return o
}
async function cambiarCampos(ruta, campos, token) {
  const mascara = Object.keys(campos).map((k) => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&')
  const fields = {}
  for (const [k, v] of Object.entries(campos)) {
    fields[k] = v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }
  }
  const r = await fetch(BASE_FS + '/' + ruta + '?' + mascara, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  })
  if (!r.ok) throw new Error('No se pudo guardar (' + r.status + ')')
}

// Pagos de una suscripción de PayPal (los últimos 2 años como mucho)
async function pagosPaypal(id, desde, token) {
  const fin = new Date()
  let ini = desde ? new Date(desde) : new Date(fin.getTime() - 365 * 86400000)
  const tope = new Date(fin.getTime() - 2 * 365 * 86400000)
  if (isNaN(ini) || ini < tope) ini = tope
  ini = new Date(ini.getTime() - 86400000)
  const url = baseApiPaypal() + '/v1/billing/subscriptions/' + encodeURIComponent(id) + '/transactions?start_time=' + encodeURIComponent(ini.toISOString()) + '&end_time=' + encodeURIComponent(fin.toISOString())
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token } })
  if (!r.ok) return []
  const d = await r.json()
  return (d.transactions || []).map((t) => {
    const m = (t.amount_with_breakdown && t.amount_with_breakdown.gross_amount) || {}
    const estado = t.status === 'COMPLETED' ? 'pagado' : t.status === 'REFUNDED' || t.status === 'PARTIALLY_REFUNDED' ? 'devuelto' : t.status === 'PENDING' ? 'pendiente' : 'no se cobró'
    return { fecha: t.time || null, monto: m.value ? '$' + m.value + ' ' + (m.currency_code || 'USD') : '', medio: 'PayPal', estado, ref: t.id || '' }
  })
}

// Arma lo que se muestra en "Mis pagos"
export async function resumenDeCuenta(uid, app) {
  const c = CAMPOS_PRODUCTO[app === 'legal' ? 'legal' : 'mx']
  const token = await tokenGoogle()
  const plan = (await leerDoc('planes/' + uid, token)) || {}
  const siempre = !!(plan[c.hasta] && new Date(plan[c.hasta]).getFullYear() >= 2999)
  const r = {
    siempre,
    pagadoHasta: plan[c.hasta] || null,
    inicioPrueba: plan.inicioPrueba || null,
    tipoPlan: plan.tipoPlan || 'pro',
    mesesGratis: Number(plan.mesesGratis) || 0,
    suscripcion: null,
    pagos: [],
  }
  const id = plan[c.sus]
  if (id && /^I-[A-Z0-9]+$/.test(id) && process.env.PAYPAL_CLIENT_ID) {
    try {
      const tp = await tokenPaypal()
      const s = await leerSuscripcion(id, tp)
      if (s.custom_id === uid) {
        const p = planesConfigurados().find((x) => x.id === s.plan_id)
        r.suscripcion = {
          id: s.id,
          estado: s.status,
          plan: p ? p.clave : '',
          nombre: p ? p.nombre : 'Plan de PayPal',
          precio: p ? p.precio + ' ' + p.periodo : '',
          proximoCobro: (s.billing_info && s.billing_info.next_billing_time) || null,
          desde: s.start_time || s.create_time || null,
        }
        r.pagos = await pagosPaypal(id, r.suscripcion.desde, tp)
      }
    } catch (e) {
      r.errorPaypal = 'No se pudo leer PayPal ahora; probá en un rato.'
    }
  }
  try {
    r.pagos = r.pagos.concat(await pagosSinpeDeCuenta(uid))
  } catch (e) {
    r.errorSinpe = 'No se pudieron leer los pagos por SINPE ahora.'
  }
  r.pagos.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
  return r
}

export async function cancelarMiSuscripcion(uid, motivo, app) {
  const c = CAMPOS_PRODUCTO[app === 'legal' ? 'legal' : 'mx']
  const token = await tokenGoogle()
  const plan = (await leerDoc('planes/' + uid, token)) || {}
  const id = plan[c.sus]
  if (!id || !/^I-[A-Z0-9]+$/.test(id)) throw new Error('Esta cuenta no tiene una suscripción de PayPal.')
  const tp = await tokenPaypal()
  const s = await leerSuscripcion(id, tp)
  if (s.custom_id !== uid) throw new Error('Esa suscripción no es de esta cuenta.')
  if (s.status === 'CANCELLED' || s.status === 'EXPIRED') return { yaEstaba: true, pagadoHasta: plan[c.hasta] || null }
  const nota = ('Cancelada por la persona desde la app' + (motivo ? ': ' + String(motivo).replace(/[\r\n]+/g, ' ') : '')).slice(0, 120)
  const r = await fetch(baseApiPaypal() + '/v1/billing/subscriptions/' + encodeURIComponent(id) + '/cancel', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tp, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: nota }),
  })
  if (!r.ok && r.status !== 422) throw new Error('PayPal no dejó cancelar (' + r.status + '). Probá de nuevo en un rato.')
  // El plan de las dos apps está anotado en los dos lugares
  const cambios = { actualizado: new Date() }
  for (const q of Object.values(CAMPOS_PRODUCTO)) if (plan[q.sus] === id) cambios[q.estado] = 'CANCELLED'
  await cambiarCampos('planes/' + uid, cambios, token)
  return { cancelada: true, pagadoHasta: plan[c.hasta] || null }
}

export default async function handler(req, res) {
  ponerCors(res)
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Usá POST' })
    return
  }
  res.setHeader('Cache-Control', 'no-store')
  const body = leerCuerpo(req)
  let quien
  try {
    quien = await verificarToken(body.idToken)
  } catch (e) {
    res.status(401).json({ error: String(e.message || e) })
    return
  }
  try {
    if (body.accion === 'pagos') {
      res.status(200).json(await resumenDeCuenta(quien.uid, body.app))
    } else if (body.accion === 'invitacion') {
      res.status(200).json(await miInvitacion(quien.uid))
    } else if (body.accion === 'usarInvitacion') {
      res.status(200).json(await usarInvitacion(quien.uid, quien.email, String(body.codigo || '').toUpperCase().trim()))
    } else if (body.accion === 'sinpe') {
      res.status(200).json(await registrarSinpe(quien, { plan: body.plan, monto: body.monto, comprobante: body.comprobante, foto: body.foto }))
    } else if (body.accion === 'sinpePendientes') {
      res.status(200).json(await sinpePendientes(body.idToken, quien.uid))
    } else if (body.accion === 'sinpeFoto') {
      res.status(200).json(await fotoSinpe(body.idToken, quien.uid, String(body.id || '')))
    } else if (body.accion === 'sinpeResolver') {
      res.status(200).json(await resolverSinpe(body.idToken, quien.uid, String(body.id || ''), body.aprobar === true, body.motivo))
    } else if (body.accion === 'cancelar') {
      res.status(200).json(await cancelarMiSuscripcion(quien.uid, String(body.motivo || '').slice(0, 80), body.app))
    } else {
      res.status(400).json({ error: 'Acción desconocida' })
    }
  } catch (e) {
    res.status(e && e.codigo === 403 ? 403 : 500).json({ error: String((e && e.message) || e) })
  }
}

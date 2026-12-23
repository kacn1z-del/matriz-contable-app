/**
 * "Invitá a un colega": cuando la persona invitada paga por primera vez, las dos
 * cuentas reciben un mes gratis.
 * (Vercel no publica como función los archivos que empiezan con guion bajo.)
 *
 * Cómo se da el mes gratis:
 *   - Si la cuenta paga con una suscripción de PayPal activa: se le anota un
 *     "mes gratis" (mesesGratis) y el próximo cobro mensual se le devuelve solo
 *     (lo hace el webhook de PayPal).
 *   - Si no tiene suscripción (prueba, SINPE, vencida): se le suman 30 días de Pro.
 *   - Si tiene Pro para siempre: no hace falta nada.
 *
 * Firestore (solo con la cuenta de servicio; las reglas no dejan que la app lo toque):
 *   invitaciones/{codigo}         → { uid }                 código de invitación de cada cuenta
 *   planes/{uid}.codigoInvitacion, .invitadoPor, .mesesGratis
 *   premiosInvitacion/{uidInvitado} → para no premiar dos veces el mismo pago
 *   devoluciones/{idCobro}          → para no devolver dos veces el mismo cobro
 */
import crypto from 'crypto'
import { tokenGoogle, tokenPaypal, baseApiPaypal, leerSuscripcion } from './_paypal.js'

const PROYECTO = 'matriz-contable-cr-app'
const RAIZ = 'projects/' + PROYECTO + '/databases/(default)/documents'
const BASE_FS = 'https://firestore.googleapis.com/v1/' + RAIZ
const DIA = 86400000
export const MAX_MESES_GRATIS = 12
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const DIAS_PARA_USAR_INVITACION = 7

const uidValido = (u) => /^[A-Za-z0-9]{10,64}$/.test(String(u || ''))
export const codigoValido = (c) => /^[A-HJ-NP-Z2-9]{6}$/.test(String(c || ''))

function campo(v) {
  if (v == null) return { nullValue: null }
  if (v instanceof Date) return { timestampValue: v.toISOString() }
  if (typeof v === 'number') return { integerValue: String(Math.trunc(v)) }
  return { stringValue: String(v) }
}
function valor(v) {
  if (!v) return null
  if ('stringValue' in v) return v.stringValue
  if ('timestampValue' in v) return v.timestampValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return v.doubleValue
  return null
}
async function leer(ruta, token) {
  const r = await fetch(BASE_FS + '/' + ruta, { headers: { Authorization: 'Bearer ' + token } })
  if (!r.ok) return null
  const f = (await r.json()).fields || {}
  const o = {}
  for (const k of Object.keys(f)) o[k] = valor(f[k])
  return o
}
// Crea un documento solo si no existe. Devuelve true si lo creó.
async function crear(coleccion, id, datos, token) {
  const fields = {}
  for (const [k, v] of Object.entries(datos)) fields[k] = campo(v)
  const r = await fetch(BASE_FS + '/' + coleccion + '?documentId=' + encodeURIComponent(id), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  })
  if (r.status === 409) return false
  if (!r.ok) throw new Error('No se pudo guardar (' + r.status + ')')
  return true
}
async function parchar(ruta, datos, token) {
  const fields = {}
  for (const [k, v] of Object.entries(datos)) fields[k] = campo(v)
  const mascara = Object.keys(datos).map((k) => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&')
  const r = await fetch(BASE_FS + '/' + ruta + '?' + mascara, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  })
  if (!r.ok) throw new Error('No se pudo guardar (' + r.status + ')')
}
// Suma (o resta) a un número sin pisar cambios que lleguen al mismo tiempo
async function sumar(ruta, campoNum, n, token) {
  const r = await fetch(BASE_FS + ':commit', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ transform: { document: RAIZ + '/' + ruta, fieldTransforms: [{ fieldPath: campoNum, increment: { integerValue: String(n) } }] } }] }),
  })
  if (!r.ok) throw new Error('No se pudo guardar (' + r.status + ')')
}
async function contar(coleccion, campoFiltro, valorFiltro, token) {
  const r = await fetch(BASE_FS + ':runAggregationQuery', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: coleccion }], where: { fieldFilter: { field: { fieldPath: campoFiltro }, op: 'EQUAL', value: { stringValue: valorFiltro } } } }, aggregations: [{ alias: 'n', count: {} }] } }),
  })
  if (!r.ok) return 0
  const d = await r.json()
  const fila = Array.isArray(d) ? d.find((x) => x.result) : null
  return fila ? Number(valor(fila.result.aggregateFields.n)) || 0 : 0
}

// Código y números de la persona (lo crea la primera vez)
export async function miInvitacion(uid) {
  if (!uidValido(uid)) throw new Error('Cuenta inválida')
  const token = await tokenGoogle()
  const plan = (await leer('planes/' + uid, token)) || {}
  let codigo = plan.codigoInvitacion
  if (!codigoValido(codigo)) {
    codigo = ''
    for (let i = 0; i < 8 && !codigo; i++) {
      const c = Array.from(crypto.randomBytes(6), (b) => LETRAS[b % LETRAS.length]).join('')
      if (await crear('invitaciones', c, { uid, creado: new Date() }, token)) codigo = c
    }
    if (!codigo) throw new Error('No se pudo crear el código; probá de nuevo.')
    await parchar('planes/' + uid, { codigoInvitacion: codigo }, token)
  }
  const [invitados, pagaron] = await Promise.all([contar('planes', 'invitadoPor', uid, token), contar('premiosInvitacion', 'referente', uid, token)])
  return { codigo, invitados, pagaron, mesesGratis: Number(plan.mesesGratis) || 0 }
}

// La persona nueva abrió el enlace de un colega: se anota quién la invitó
export async function usarInvitacion(uid, email, codigo) {
  if (!uidValido(uid)) throw new Error('Cuenta inválida')
  if (!codigoValido(codigo)) return { ok: false, motivo: 'El código de invitación no es válido.' }
  const token = await tokenGoogle()
  const inv = await leer('invitaciones/' + codigo, token)
  if (!inv || !uidValido(inv.uid)) return { ok: false, motivo: 'Ese código de invitación no existe.' }
  if (inv.uid === uid) return { ok: false, motivo: 'No podés usar tu propio código.' }
  const plan = await leer('planes/' + uid, token)
  if (!plan || !plan.inicioPrueba) return { ok: false, motivo: 'La cuenta todavía se está creando; probá en un momento.', reintentar: true }
  if (plan.invitadoPor) return { ok: false, motivo: 'Esta cuenta ya tiene quien la invitó.' }
  if (Date.now() - Date.parse(plan.inicioPrueba) > DIAS_PARA_USAR_INVITACION * DIA) return { ok: false, motivo: 'Las invitaciones son para cuentas nuevas.' }
  if (plan.pagadoHasta || plan.paypalSuscripcion) return { ok: false, motivo: 'Las invitaciones son para cuentas nuevas.' }
  const ref = await leer('planes/' + inv.uid, token)
  if (ref && email && String(ref.email || '').toLowerCase() === String(email).toLowerCase()) return { ok: false, motivo: 'No podés usar tu propio código.' }
  await parchar('planes/' + uid, { invitadoPor: inv.uid, invitadoCon: codigo }, token)
  return { ok: true }
}

// Un mes gratis para una cuenta. Devuelve cómo se dio.
export async function darMesGratis(uid, token) {
  token = token || (await tokenGoogle())
  const p = (await leer('planes/' + uid, token)) || {}
  const hasta = p.pagadoHasta ? Date.parse(p.pagadoHasta) : NaN
  if (!isNaN(hasta) && new Date(hasta).getUTCFullYear() >= 2999) return 'siempre'
  // Se pregunta a PayPal (lo guardado puede estar viejo si la cancelaron desde PayPal)
  let conPaypal = false
  if (/^I-[A-Z0-9]+$/.test(String(p.paypalSuscripcion || ''))) {
    try {
      const s = await leerSuscripcion(p.paypalSuscripcion)
      conPaypal = s.custom_id === uid && ['ACTIVE', 'APPROVED'].indexOf(s.status) !== -1
    } catch (e) {
      conPaypal = false
    }
  }
  if (conPaypal) {
    if ((Number(p.mesesGratis) || 0) >= MAX_MESES_GRATIS) return 'tope'
    await sumar('planes/' + uid, 'mesesGratis', 1, token)
    return 'proximo-cobro'
  }
  const base = Math.max(Date.now(), isNaN(hasta) ? 0 : hasta)
  await parchar('planes/' + uid, { pagadoHasta: new Date(base + 30 * DIA), actualizadoPor: 'invitacion', actualizado: new Date() }, token)
  return '30-dias'
}

// La cuenta uidPagador acaba de pagar por primera vez: si la invitó alguien, los dos ganan.
// Se puede llamar varias veces (webhook repetido, SINPE y PayPal): premia una sola vez.
export async function premiarSiInvitado(uidPagador) {
  if (!uidValido(uidPagador)) return null
  const token = await tokenGoogle()
  const p = await leer('planes/' + uidPagador, token)
  if (!p || !uidValido(p.invitadoPor) || p.invitadoPor === uidPagador) return null
  if (!(await crear('premiosInvitacion', uidPagador, { referente: p.invitadoPor, invitado: uidPagador, fecha: new Date() }, token))) return null
  const comoReferente = await darMesGratis(p.invitadoPor, token)
  const comoInvitado = await darMesGratis(uidPagador, token)
  return { referente: p.invitadoPor, comoReferente, comoInvitado }
}

// Llega un cobro mensual de PayPal: si la cuenta tiene un mes gratis, se le devuelve ese cobro.
// soloMonto: en el plan de las dos apps se devuelve la parte de Matriz, no todo el cobro.
export async function devolverSiTieneMesGratis(uid, idCobro, montoTexto, soloMonto) {
  if (!uidValido(uid) || !/^[A-Z0-9]{8,30}$/.test(String(idCobro || ''))) return null
  const token = await tokenGoogle()
  const p = (await leer('planes/' + uid, token)) || {}
  if ((Number(p.mesesGratis) || 0) < 1) return null
  const monto = Number(montoTexto)
  if (!(monto > 0 && monto <= 60)) return null // solo cobros mensuales (los anuales no se devuelven enteros)
  if (!(await crear('devoluciones', idCobro, { uid, fecha: new Date(), estado: 'pidiendo' }, token))) return null
  const r = await fetch(baseApiPaypal() + '/v1/payments/sale/' + encodeURIComponent(idCobro) + '/refund', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + (await tokenPaypal()), 'Content-Type': 'application/json' },
    body: JSON.stringify(soloMonto ? { amount: { total: soloMonto, currency: 'USD' } } : {}),
  })
  if (!r.ok) {
    await parchar('devoluciones/' + idCobro, { estado: 'fallo-' + r.status }, token).catch(() => {})
    return { devuelto: false, error: r.status }
  }
  await sumar('planes/' + uid, 'mesesGratis', -1, token)
  await parchar('devoluciones/' + idCobro, { estado: 'devuelto' }, token).catch(() => {})
  return { devuelto: true }
}

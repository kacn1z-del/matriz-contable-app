/**
 * Webhook de PayPal: cada cobro mensual renueva el Pro solo.
 *
 * En PayPal (developer.paypal.com → Apps & Credentials → tu app → Webhooks)
 * se agrega la URL https://matriz-contable-app.vercel.app/api/paypal-webhook
 * con estos eventos:
 *   BILLING.SUBSCRIPTION.ACTIVATED, BILLING.SUBSCRIPTION.RE-ACTIVATED,
 *   BILLING.SUBSCRIPTION.UPDATED, PAYMENT.SALE.COMPLETED,
 *   BILLING.SUBSCRIPTION.CANCELLED, BILLING.SUBSCRIPTION.SUSPENDED,
 *   BILLING.SUBSCRIPTION.EXPIRED
 * y el "Webhook ID" que da PayPal se pone en Vercel como PAYPAL_WEBHOOK_ID.
 *
 * Si cancelan o falla el cobro no se quita nada: el Pro dura hasta el final
 * de lo que ya pagaron y después se apaga solo.
 *
 * Además manda un correo al administrador (variable AVISO_PAGOS_CORREO) con
 * cada cliente nuevo, renovación cobrada, cancelación o cobro fallido.
 */
import { tokenPaypal, baseApiPaypal, procesarSuscripcion, leerSuscripcion, planesConfigurados, productosDe } from './_paypal.js'
import { avisarPago, ciclosCobrados } from './_avisos-pagos.js'
import { premiarSiInvitado, devolverSiTieneMesGratis } from './_invitaciones.js'

// Vercel tiene que entregar el cuerpo tal cual llegó para revisar la firma
export const config = { api: { bodyParser: false } }

const COMO = { 'proximo-cobro': 'se le devuelve su próximo cobro', '30-dias': '30 días más de Pro', siempre: 'ya tiene Pro para siempre', tope: 'ya tiene 12 meses gratis guardados' }
async function invitaciones(evento, s, r) {
  try {
    if (!s || !s.custom_id) return []
    // Las invitaciones y los meses gratis son de Matriz: un plan solo de WC Legal no los usa
    const da = productosDe(planesConfigurados().find((p) => p.id === s.plan_id))
    if (!da.includes('mx')) return []
    const tipo = evento.event_type
    const ciclos = ciclosCobrados(s)
    if ((tipo === 'BILLING.SUBSCRIPTION.ACTIVATED' || (tipo === 'PAYMENT.SALE.COMPLETED' && ciclos <= 1)) && r && r.activo) {
      const p = await premiarSiInvitado(s.custom_id)
      if (p) return [['Invitación', 'Lo invitó un colega: mes gratis para los dos (al invitado: ' + COMO[p.comoInvitado] + '; a quien invitó: ' + COMO[p.comoReferente] + ')']]
    } else if (tipo === 'PAYMENT.SALE.COMPLETED' && ciclos > 1) {
      const rec = evento.resource || {}
      const d = await devolverSiTieneMesGratis(s.custom_id, rec.id, rec.amount && rec.amount.total, da.length > 1 ? '21.00' : '')
      if (d && d.devuelto) return [['Mes gratis', 'Se le devolvió este cobro por invitar a un colega']]
      if (d && !d.devuelto) return [['Mes gratis', '⚠ PayPal no dejó devolver este cobro (' + d.error + '). El mes gratis sigue guardado y se devuelve el próximo cobro.']]
    }
  } catch (e) {
    return [['Invitación', '⚠ No se pudo revisar la invitación: ' + String((e && e.message) || e)]]
  }
  return []
}

async function cuerpoCrudo(req) {
  const partes = []
  for await (const p of req) partes.push(typeof p === 'string' ? Buffer.from(p) : p)
  return Buffer.concat(partes).toString('utf8')
}

async function firmaValida(req, evento, token) {
  const h = (n) => req.headers[n] || ''
  const r = await fetch(baseApiPaypal() + '/v1/notifications/verify-webhook-signature', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_algo: h('paypal-auth-algo'),
      cert_url: h('paypal-cert-url'),
      transmission_id: h('paypal-transmission-id'),
      transmission_sig: h('paypal-transmission-sig'),
      transmission_time: h('paypal-transmission-time'),
      webhook_id: process.env.PAYPAL_WEBHOOK_ID,
      webhook_event: evento,
    }),
  })
  const d = await r.json().catch(() => ({}))
  return d.verification_status === 'SUCCESS'
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Usá POST' })
    return
  }
  let evento
  try {
    evento = JSON.parse(await cuerpoCrudo(req))
  } catch (e) {
    res.status(400).json({ error: 'Cuerpo inválido' })
    return
  }
  try {
    const token = await tokenPaypal()
    if (!(await firmaValida(req, evento, token))) {
      res.status(401).json({ error: 'Firma inválida' })
      return
    }
    const recurso = evento.resource || {}
    // En los cobros, el ID de la suscripción viene en billing_agreement_id
    const idSus = /^PAYMENT\./.test(evento.event_type) ? recurso.billing_agreement_id : recurso.id
    if (!idSus) {
      res.status(200).json({ ok: true, ignorado: evento.event_type })
      return
    }
    const r = await procesarSuscripcion(idSus)
    // Aviso por correo al administrador (si falla, igual se responde 200 para que PayPal no reintente)
    const s = await leerSuscripcion(idSus, token).catch(() => null)
    // "Invitá a un colega": primer pago → mes gratis para los dos; cobros siguientes → se devuelve si tiene un mes gratis
    const extra = await invitaciones(evento, s, r)
    const aviso = await avisarPago(evento, s, extra)
    res.status(200).json({ ok: true, evento: evento.event_type, resultado: r, aviso: aviso.enviado })
  } catch (err) {
    // 500 hace que PayPal reintente más tarde
    res.status(500).json({ error: String((err && err.message) || err) })
  }
}

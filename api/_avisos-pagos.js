/**
 * Aviso por correo al administrador cuando alguien paga, renueva, cancela o
 * cuando PayPal no puede cobrar. Lo llama el webhook de PayPal.
 * (Vercel no publica como función los archivos que empiezan con guion bajo.)
 *
 * Variables en Vercel:
 *   AVISO_PAGOS_CORREO  A qué correo llegan los avisos (se pueden poner varios separados por coma).
 *                       Si no está, no se manda nada.
 *   RESEND_API_KEY, RESEND_FROM  Las mismas que ya usan los otros correos de la app.
 */
import { tokenGoogle, leerPlanGuardado, planesConfigurados, productosDe } from './_paypal.js'

const PROYECTO = 'matriz-contable-cr-app'
const ZONA = 'America/Costa_Rica'

function esc(t) {
  return String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
}
function fecha(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d)) return ''
  return d.toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONA })
}
export function ciclosCobrados(s) {
  const c = ((s && s.billing_info && s.billing_info.cycle_executions) || []).find((x) => x.tenure_type === 'REGULAR')
  return c ? Number(c.cycles_completed) || 0 : 0
}

// PayPal a veces manda el mismo aviso varias veces: se anota cada evento en
// avisosPaypal/{id} y si ya estaba, no se vuelve a mandar el correo.
export async function primeraVez(idEvento) {
  if (!/^[A-Za-z0-9-]{5,100}$/.test(String(idEvento || ''))) return true
  const token = await tokenGoogle()
  const url = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO + '/databases/(default)/documents/avisosPaypal?documentId=' + encodeURIComponent(idEvento)
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { visto: { timestampValue: new Date().toISOString() } } }),
  })
  return r.status !== 409
}

// Arma el correo según el evento. Devuelve null si ese evento no merece aviso.
export function armarAviso(tipo, s, cuenta, recurso, extra) {
  const plan = planesConfigurados().find((p) => p.id === (s && s.plan_id))
  const nombrePlan = plan ? plan.nombre + ' (' + plan.precio + ' ' + plan.periodo + ')' : 'plan ' + ((s && s.plan_id) || '')
  const sub = (s && s.subscriber) || {}
  const quien = (cuenta && cuenta.email) || sub.email_address || (s && s.custom_id) || 'Una cuenta'
  const nombre = [sub.name && sub.name.given_name, sub.name && sub.name.surname].filter(Boolean).join(' ')
  const proximo = fecha(s && s.billing_info && s.billing_info.next_billing_time)
  const hasta = fecha(cuenta && (plan && !productosDe(plan).includes('mx') ? cuenta.legalHasta : cuenta.pagadoHasta))
  const nota = String((s && s.status_change_note) || '')
  let asunto, titulo, lineas
  if (tipo === 'BILLING.SUBSCRIPTION.ACTIVATED' || tipo === 'BILLING.SUBSCRIPTION.RE-ACTIVATED') {
    const volvio = tipo === 'BILLING.SUBSCRIPTION.RE-ACTIVATED'
    asunto = (volvio ? '🔄 Volvió a suscribirse: ' : '⭐ Nuevo cliente: ') + quien
    titulo = volvio ? 'Una suscripción se volvió a activar' : '¡Tenés un cliente nuevo!'
    lineas = [['Cuenta', quien], ['Nombre en PayPal', nombre], ['Plan', nombrePlan], ['Próximo cobro', proximo]]
  } else if (tipo === 'PAYMENT.SALE.COMPLETED') {
    // El primer cobro ya llega junto con el aviso de "cliente nuevo"; aquí solo las renovaciones
    if (ciclosCobrados(s) <= 1) return null
    const monto = recurso && recurso.amount ? '$' + recurso.amount.total + ' ' + (recurso.amount.currency || 'USD') : ''
    asunto = '💵 Cobro recibido' + (monto ? ' ' + monto : '') + ': ' + quien
    titulo = 'PayPal cobró una renovación'
    lineas = [['Cuenta', quien], ['Monto', monto], ['Plan', nombrePlan], ['Cobros hechos', String(ciclosCobrados(s))], ['Próximo cobro', proximo]]
  } else if (tipo === 'BILLING.SUBSCRIPTION.CANCELLED') {
    if (/Reemplazada|Repetida/.test(nota)) {
      asunto = '🔁 Se canceló sola una suscripción repetida: ' + quien
      titulo = 'La cuenta tenía dos suscripciones y se dejó solo una'
      lineas = [['Cuenta', quien], ['Plan cancelado', nombrePlan], ['Motivo', nota]]
    } else {
      asunto = '❌ Canceló: ' + quien
      titulo = 'Un cliente canceló su suscripción'
      lineas = [['Cuenta', quien], ['Plan', nombrePlan], ['El Pro sigue hasta', hasta || 'el final de lo que ya pagó'], ['Motivo que dio', nota]]
    }
  } else if (tipo === 'BILLING.SUBSCRIPTION.SUSPENDED') {
    asunto = '⚠ No se pudo cobrar: ' + quien
    titulo = 'PayPal puso en pausa una suscripción'
    lineas = [['Cuenta', quien], ['Plan', nombrePlan], ['El Pro sigue hasta', hasta], ['Qué hacer', 'PayPal reintenta el cobro; si no, la persona puede actualizar la tarjeta o volver a suscribirse desde la app.']]
  } else if (tipo === 'BILLING.SUBSCRIPTION.EXPIRED') {
    asunto = '⌛ Terminó la suscripción: ' + quien
    titulo = 'Una suscripción llegó a su fin'
    lineas = [['Cuenta', quien], ['Plan', nombrePlan], ['El Pro sigue hasta', hasta]]
  } else {
    return null
  }
  lineas = lineas.concat(extra || []).filter((l) => l[1])
  const id = (s && s.id) || ''
  const texto = titulo + '\n\n' + lineas.map((l) => l[0] + ': ' + l[1]).join('\n') + (id ? '\n\nSuscripción de PayPal: ' + id : '') +
    '\n\nLo ves también en Matriz Contable → ⭐ Planes → 👑 Clientes.'
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1f2937;max-width:520px">' +
    '<h2 style="color:#14532d;font-size:19px;margin:0 0 12px">' + esc(titulo) + '</h2>' +
    '<table style="border-collapse:collapse;width:100%">' +
    lineas.map((l) => '<tr><td style="padding:6px 10px 6px 0;color:#6b7280;vertical-align:top;white-space:nowrap">' + esc(l[0]) + '</td><td style="padding:6px 0;font-weight:600">' + esc(l[1]) + '</td></tr>').join('') +
    '</table>' +
    (id ? '<p style="color:#6b7280;font-size:13px;margin-top:14px">Suscripción de PayPal: ' + esc(id) + '</p>' : '') +
    '<p style="color:#6b7280;font-size:13px">Lo ves también en Matriz Contable → ⭐ Planes → 👑 Clientes.</p></div>'
  return { asunto, texto, html }
}

// Manda el aviso de un evento del webhook. Nunca tira error: un correo que falla
// no debe hacer que PayPal reintente el evento.
export async function avisarPago(evento, s, extra) {
  try {
    const para = String(process.env.AVISO_PAGOS_CORREO || '').split(',').map((x) => x.trim()).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))
    if (!para.length || !process.env.RESEND_API_KEY || !process.env.RESEND_FROM || !s) return { enviado: false, motivo: 'sin-configurar' }
    const cuenta = await leerPlanGuardado(s.custom_id).catch(() => null)
    const aviso = armarAviso(evento.event_type, s, cuenta, evento.resource || {}, extra)
    if (!aviso) return { enviado: false, motivo: 'no-aplica' }
    if (!(await primeraVez(evento.id))) return { enviado: false, motivo: 'repetido' }
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.RESEND_FROM, to: para, subject: aviso.asunto, html: aviso.html, text: aviso.texto }),
    })
    return { enviado: r.ok, motivo: r.ok ? '' : 'resend-' + r.status }
  } catch (e) {
    return { enviado: false, motivo: 'error' }
  }
}

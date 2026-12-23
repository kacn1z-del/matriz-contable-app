/**
 * Datos públicos para dibujar el botón de suscripción de PayPal en la página
 * de pago (el Client ID y el ID del plan no son secretos).
 *
 * GET /api/paypal-config            → { clientId, planId, planes: [...], entorno }, con los planes de Matriz
 * GET /api/paypal-config?app=legal  → lo mismo, con los planes que traen WC Legal
 */
import { ponerCors, planesDeApp } from './_paypal.js'

export default function handler(req, res) {
  ponerCors(res)
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  res.setHeader('Cache-Control', 'public, max-age=300')
  res.status(200).json({
    clientId: process.env.PAYPAL_CLIENT_ID || '',
    planId: process.env.PAYPAL_PLAN_ID || '',
    planes: planesDeApp(String((req.query && req.query.app) || '')).map((p) => ({ clave: p.clave, id: p.id, tipo: p.tipo, nombre: p.nombre, precio: p.precio, periodo: p.periodo, nota: p.nota })),
    entorno: process.env.PAYPAL_ENTORNO === 'sandbox' ? 'sandbox' : 'live',
  })
}

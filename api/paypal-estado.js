/**
 * ¿Esta cuenta ya tiene una suscripción de PayPal activa? Lo pregunta la página
 * de pago antes de mostrar los botones, para que nadie pague dos veces.
 *
 * GET /api/paypal-estado?uid=XXXX → { activa, siempre?, suspendida?, plan, nombre, proximoCobro }
 *
 * Con &app=legal responde por WC Legal.
 *
 * No devuelve el correo ni datos de pago: solo si hay una suscripción vigente y de qué plan.
 */
import { ponerCors, estadoDeCuenta } from './_paypal.js'

export default async function handler(req, res) {
  ponerCors(res)
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  res.setHeader('Cache-Control', 'no-store')
  try {
    const uid = String((req.query && req.query.uid) || '')
    res.status(200).json(await estadoDeCuenta(uid, String((req.query && req.query.app) || '')))
  } catch (err) {
    res.status(400).json({ error: String((err && err.message) || err) })
  }
}

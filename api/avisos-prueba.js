/**
 * api/avisos-prueba.js
 *
 * Correo al cliente antes de que termine su prueba Pro gratis:
 *   - uno cuando le quedan unos 3 días;
 *   - otro el último día.
 * Cada aviso se manda una sola vez por cuenta (se anota en avisosPrueba/{uid}_{tipo}).
 * No se le escribe a quien ya tiene Pro pagado o Pro para siempre.
 *
 * Todos los días (lo dispara el GitHub Action .github/workflows/avisos-prueba.yml):
 *   POST con el header x-cron-secret: CRON_SECRET          → revisa y manda
 *   POST { "simular": true } con el mismo header           → dice a quién le mandaría, sin mandar
 *
 * Variables de Vercel que ya existen: FIREBASE_SERVICE_ACCOUNT, RESEND_API_KEY,
 * RESEND_FROM y CRON_SECRET.
 */
import { tokenGoogle } from './_paypal.js'

const PROYECTO = 'matriz-contable-cr-app'
const BASE_FS = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO + '/databases/(default)/documents'
const URL_APP = 'https://kacn1z-del.github.io/matriz-contable-app/assets/hoja-matriz-contable.html'
const DIAS_PRUEBA = 30 // igual que PLAN_DIAS_PRUEBA en la app
const DIA = 86400000
const ZONA = 'America/Costa_Rica'

const FUNCIONES = [
  '🧾 Factura Electrónica de Hacienda',
  '✦ Sibö y las funciones con IA',
  '🤝 Compartir, permisos, avisos y trabajo en equipo',
  '🌐 Publicar en la web y formularios',
  '🏛 Datos de Hacienda vinculados',
]

function esc(t) {
  return String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
}
function fechaLarga(ms) {
  return new Date(ms).toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA })
}

// Qué aviso le toca a una cuenta hoy (o null). La tarea corre una vez al día,
// así que se usan ventanas de un día y medio para no saltarse ninguno.
export function avisoQueToca(doc, ahora) {
  const ini = doc.inicioPrueba ? Date.parse(doc.inicioPrueba) : NaN
  if (isNaN(ini) || !doc.email) return null
  const pagado = doc.pagadoHasta ? Date.parse(doc.pagadoHasta) : NaN
  if (!isNaN(pagado) && pagado > ahora) return null // ya tiene Pro
  const fin = ini + DIAS_PRUEBA * DIA
  const quedan = (fin - ahora) / DIA
  if (quedan > 1.5 && quedan <= 3.5) return { tipo: 'tres', fin }
  if (quedan > 0 && quedan <= 1.5) return { tipo: 'ultimo', fin }
  return null
}

export function armarCorreo(tipo, fin) {
  const ultimo = tipo === 'ultimo'
  const asunto = ultimo ? 'Hoy termina tu prueba Pro de Matriz Contable' : 'Tu prueba Pro de Matriz Contable termina en 3 días'
  const cuando = ultimo ? 'hoy' : 'el ' + fechaLarga(fin)
  const enlace = URL_APP + '?planes=1'
  const texto = (ultimo ? '¡Hola! Hoy es el último día de tu prueba Pro gratis.' : '¡Hola! Tu prueba Pro gratis termina ' + cuando + '.') +
    '\n\nSi querés seguir usando:\n' + FUNCIONES.map((f) => '  • ' + f).join('\n') +
    '\n\nseguí con Pro por $21 USD al mes. Se paga con PayPal o tarjeta y lo cancelás cuando querás.\n\n' +
    'Abrí Matriz Contable y tocá ⭐ → Suscribirme:\n' + enlace +
    '\n\nSi no te suscribís, tus libros y tus datos siguen siendo tuyos: la hoja, las fórmulas, los gráficos, la planilla, el IVA y la D-101 siguen gratis.' +
    '\n\n¿Preferís SINPE Móvil? Escribime al 8735-9034.\n\n— Matriz Contable CR\n\nTe escribimos porque creaste una cuenta en Matriz Contable CR. Solo te mandamos estos dos avisos de la prueba.'
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1f2937;max-width:540px;line-height:1.5">' +
    '<h2 style="color:#14532d;font-size:20px;margin:0 0 10px">' + (ultimo ? '⏰ Hoy termina tu prueba Pro' : '🎁 Tu prueba Pro termina ' + esc(cuando)) + '</h2>' +
    '<p>Si querés seguir usando estas funciones, seguí con Pro por <b>$21 USD al mes</b>. Se paga con PayPal o tarjeta y lo cancelás cuando querás.</p>' +
    '<ul style="padding-left:20px">' + FUNCIONES.map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul>' +
    '<p style="margin:22px 0"><a href="' + esc(enlace) + '" style="background:#facc15;color:#1f2937;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block">⭐ Seguir con Pro</a></p>' +
    '<p style="color:#4b5563">Si no te suscribís, tus libros y tus datos siguen siendo tuyos: la hoja, las fórmulas, los gráficos, la planilla, el IVA y la D-101 siguen gratis.</p>' +
    '<p style="color:#4b5563">¿Preferís SINPE Móvil? Escribime al <b>8735-9034</b>.</p>' +
    '<p style="color:#9ca3af;font-size:12px;margin-top:24px">Te escribimos porque creaste una cuenta en Matriz Contable CR. Solo te mandamos estos dos avisos de la prueba.</p></div>'
  return { asunto, texto, html }
}

async function cuentasEnPrueba(token, ahora) {
  // Solo las que empezaron la prueba en los últimos DIAS_PRUEBA + 1 días
  const desde = new Date(ahora - (DIAS_PRUEBA + 1) * DIA).toISOString()
  const r = await fetch(BASE_FS + ':runQuery', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'planes' }], where: { fieldFilter: { field: { fieldPath: 'inicioPrueba' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: desde } } }, limit: 5000 } }),
  })
  if (!r.ok) throw new Error('No se pudo leer las cuentas (' + r.status + ')')
  const filas = await r.json()
  return (Array.isArray(filas) ? filas : []).filter((x) => x.document).map((x) => {
    const f = x.document.fields || {}
    return {
      uid: x.document.name.split('/').pop(),
      email: (f.email && f.email.stringValue) || '',
      inicioPrueba: (f.inicioPrueba && f.inicioPrueba.timestampValue) || null,
      pagadoHasta: (f.pagadoHasta && f.pagadoHasta.timestampValue) || null,
    }
  })
}

async function yaAvisado(token, id) {
  const r = await fetch(BASE_FS + '/avisosPrueba/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + token } })
  return r.ok
}
async function anotarAviso(token, id, email) {
  await fetch(BASE_FS + '/avisosPrueba?documentId=' + encodeURIComponent(id), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { enviado: { timestampValue: new Date().toISOString() }, email: { stringValue: email } } }),
  })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Usá POST' })
    return
  }
  if (!process.env.CRON_SECRET || req.headers['x-cron-secret'] !== process.env.CRON_SECRET) {
    res.status(403).json({ error: 'No autorizado.' })
    return
  }
  let cuerpo = req.body || {}
  if (typeof cuerpo === 'string') { try { cuerpo = JSON.parse(cuerpo) } catch (e) { cuerpo = {} } }
  const simular = !!cuerpo.simular
  if (!simular && (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM)) {
    res.status(500).json({ error: 'Falta configurar RESEND_API_KEY o RESEND_FROM en Vercel.' })
    return
  }
  try {
    const ahora = Date.now()
    const token = await tokenGoogle()
    const cuentas = await cuentasEnPrueba(token, ahora)
    const resumen = { revisadas: cuentas.length, enviados: 0, yaAvisados: 0, fallidos: 0, simulados: [] }
    for (const c of cuentas) {
      const toca = avisoQueToca(c, ahora)
      if (!toca || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) continue
      const id = c.uid + '_' + toca.tipo
      if (await yaAvisado(token, id)) { resumen.yaAvisados++; continue }
      if (simular) { resumen.simulados.push({ uid: c.uid, tipo: toca.tipo }); continue }
      const correo = armarCorreo(toca.tipo, toca.fin)
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.RESEND_FROM, to: [c.email], subject: correo.asunto, html: correo.html, text: correo.texto }),
      })
      if (r.ok) { await anotarAviso(token, id, c.email); resumen.enviados++ } else resumen.fallidos++
    }
    res.status(200).json(resumen)
  } catch (err) {
    res.status(500).json({ error: String((err && err.message) || err) })
  }
}

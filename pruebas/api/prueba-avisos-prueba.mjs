// Prueba sin internet de api/avisos-prueba.js (correo antes de que termine la prueba Pro).
// Firestore y Resend simulados.   node pruebas/api/prueba-avisos-prueba.mjs
import crypto from 'crypto'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
Object.assign(process.env, {
  CRON_SECRET: 'cron-prueba', RESEND_API_KEY: 're_prueba', RESEND_FROM: 'Matriz <avisos@ejemplo.test>',
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'prueba@ejemplo.test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
})
const mod = await import(pathToFileURL(path.resolve(aqui, '../../api/avisos-prueba.js')).href)
const handler = mod.default

let fallos = 0
const ver = (n, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado)
  if (!ok) fallos++
  console.log((ok ? 'OK    ' : 'FALLA ') + n + (ok ? '' : '  → ' + JSON.stringify(real).slice(0, 400) + '  (esperaba ' + JSON.stringify(esperado) + ')'))
}
const DIA = 86400000, ahora = Date.now()
const hace = (d) => new Date(ahora - d * DIA).toISOString()

// avisoQueToca: inicio hace 27 días → quedan 3 → "tres"; hace 29.2 → queda 0.8 → "ultimo"
ver('quedan 3 días → aviso de 3 días', (mod.avisoQueToca({ email: 'a@b.cr', inicioPrueba: hace(27) }, ahora) || {}).tipo, 'tres')
ver('queda menos de un día → último día', (mod.avisoQueToca({ email: 'a@b.cr', inicioPrueba: hace(29.2) }, ahora) || {}).tipo, 'ultimo')
ver('quedan 10 días → nada', mod.avisoQueToca({ email: 'a@b.cr', inicioPrueba: hace(20) }, ahora), null)
ver('la prueba ya terminó → nada', mod.avisoQueToca({ email: 'a@b.cr', inicioPrueba: hace(31) }, ahora), null)
ver('ya pagó Pro → nada', mod.avisoQueToca({ email: 'a@b.cr', inicioPrueba: hace(27), pagadoHasta: new Date(ahora + 20 * DIA).toISOString() }, ahora), null)
ver('Pro vencido de antes y prueba por terminar → sí avisa', (mod.avisoQueToca({ email: 'a@b.cr', inicioPrueba: hace(27), pagadoHasta: hace(100) }, ahora) || {}).tipo, 'tres')
ver('sin correo → nada', mod.avisoQueToca({ inicioPrueba: hace(27) }, ahora), null)
// Ventanas sin huecos: para cualquier hora de corrida diaria, cada cuenta recibe exactamente un aviso de cada tipo
let huecos = 0
for (let h = 0; h < 24; h += 1) {
  const tipos = []
  for (let d = 0; d <= 31; d++) { const t = mod.avisoQueToca({ email: 'a@b.cr', inicioPrueba: new Date(ahora - 0.37 * DIA - h * 3600000).toISOString() }, ahora + d * DIA); if (t) tipos.push(t.tipo) }
  if (tipos.filter((x) => x === 'tres').length < 1 || tipos.filter((x) => x === 'ultimo').length < 1) huecos++
}
ver('corriendo una vez al día, nunca se salta un aviso', huecos, 0)

const c3 = mod.armarCorreo('tres', ahora + 3 * DIA), cu = mod.armarCorreo('ultimo', ahora + 0.5 * DIA)
ver('asuntos', [c3.asunto, cu.asunto], ['Tu prueba Pro de Matriz Contable termina en 3 días', 'Hoy termina tu prueba Pro de Matriz Contable'])
ver('el correo trae el enlace que abre los planes y el precio', [/hoja-matriz-contable\.html\?planes=1/.test(c3.html), /\$21 USD al mes/.test(c3.texto)], [true, true])

// Corrida completa
const cuentas = {
  enTres: { email: 'tres@ejemplo.test', inicioPrueba: hace(27) },
  ultimo: { email: 'ultimo@ejemplo.test', inicioPrueba: hace(29.3) },
  pagada: { email: 'pagada@ejemplo.test', inicioPrueba: hace(27), pagadoHasta: new Date(ahora + 300 * DIA).toISOString() },
  nueva: { email: 'nueva@ejemplo.test', inicioPrueba: hace(2) },
  malCorreo: { email: 'sin-arroba', inicioPrueba: hace(27) },
}
const anotados = new Map(), correos = []
let consulta = null
globalThis.fetch = async (url, op = {}) => {
  url = String(url)
  const r = (status, body) => ({ ok: status < 300, status, json: async () => body })
  if (url === 'https://oauth2.googleapis.com/token') return r(200, { access_token: 'tok' })
  if (url.endsWith(':runQuery')) {
    consulta = JSON.parse(op.body)
    return r(200, Object.entries(cuentas).map(([uid, c]) => ({ document: { name: 'projects/x/databases/(default)/documents/planes/' + uid, fields: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, k === 'email' ? { stringValue: v } : { timestampValue: v }])) } })))
  }
  let m = /\/avisosPrueba\/([^?]+)$/.exec(url)
  if (m) return anotados.has(decodeURIComponent(m[1])) ? r(200, {}) : r(404, {})
  m = /\/avisosPrueba\?documentId=(.+)$/.exec(url)
  if (m) { anotados.set(decodeURIComponent(m[1]), JSON.parse(op.body)); return r(200, {}) }
  if (url === 'https://api.resend.com/emails') { correos.push(JSON.parse(op.body)); return r(200, {}) }
  throw new Error('fetch inesperado ' + url)
}
async function llamar(headers, body) {
  const o = { codigo: 0, cuerpo: null, status(c) { o.codigo = c; return o }, json(b) { o.cuerpo = b; return o }, setHeader() {} }
  await handler({ method: 'POST', headers, body }, o)
  return o
}
let o = await llamar({}, {})
ver('sin la clave del cron: 403', o.codigo, 403)
o = await llamar({ 'x-cron-secret': 'cron-prueba' }, { simular: true })
ver('simular: dice a quién sin mandar nada', [o.codigo, o.cuerpo.simulados.map((x) => x.uid + ':' + x.tipo).sort(), correos.length], [200, ['enTres:tres', 'ultimo:ultimo'], 0])
ver('la consulta solo trae pruebas recientes', consulta.structuredQuery.where.fieldFilter.op, 'GREATER_THAN_OR_EQUAL')
o = await llamar({ 'x-cron-secret': 'cron-prueba' }, {})
ver('manda solo a las dos cuentas que les toca', [o.codigo, o.cuerpo.enviados, correos.map((c) => c.to[0]).sort()], [200, 2, ['tres@ejemplo.test', 'ultimo@ejemplo.test']])
ver('anota cada aviso', [...anotados.keys()].sort(), ['enTres_tres', 'ultimo_ultimo'])
o = await llamar({ 'x-cron-secret': 'cron-prueba' }, {})
ver('al día siguiente no repite', [o.cuerpo.enviados, o.cuerpo.yaAvisados, correos.length], [0, 2, 2])
ver('cada correo va a una sola persona (nadie ve el correo de otro)', correos.every((c) => c.to.length === 1), true)
console.log(fallos ? 'FALLOS ' + fallos : 'FALLOS 0')
process.exit(fallos ? 1 : 0)

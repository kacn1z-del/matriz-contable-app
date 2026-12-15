// Prueba del servidor de avisos por correo (api/enviar-aviso.js) sin internet:
// tokens de Firebase firmados con una llave de prueba y Firestore/Resend simulados.
//   node pruebas/api/prueba-enviar-aviso.mjs
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'
import os from 'os'
import { fileURLToPath, pathToFileURL } from 'url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const { default: handlerFuente } = await import(pathToFileURL(path.resolve(aqui, '../../api/enviar-aviso.js')).href)
// En Vercel corre la copia que está dentro de api/servicios.js (las rutas pasan por ahí).
// Se saca solo su parte de enviar-aviso para probarla igual, sin cargar pg/mysql/mssql.
const servicios = fs.readFileSync(path.resolve(aqui, '../../api/servicios.js'), 'utf8')
const ini = servicios.indexOf('// api/enviar-aviso.js'), fin = servicios.indexOf('// api/', ini + 10)
const trozo = servicios.slice(ini, fin).replace(/async function handler4\(/, 'export default async function handler4(')
const tmp = path.join(os.tmpdir(), 'servicios-enviar-aviso-' + process.pid + '.mjs')
fs.writeFileSync(tmp, trozo)
const { default: handlerServicios } = await import(pathToFileURL(tmp).href)
fs.unlinkSync(tmp)

let fallos = 0
const ver = (n, ok, info) => { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + n + (ok ? '' : '  → ' + JSON.stringify(info).slice(0, 400))) }

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const PEM = publicKey.export({ type: 'spki', format: 'pem' })
const b64u = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
function token(email, extra = {}) {
  const ahora = Math.floor(Date.now() / 1000)
  const cab = b64u({ alg: 'RS256', kid: 'k1', typ: 'JWT' })
  const dat = b64u(Object.assign({ aud: 'matriz-contable-cr-app', iss: 'https://securetoken.google.com/matriz-contable-cr-app', exp: ahora + 3600, email }, extra))
  const firma = crypto.createSign('RSA-SHA256').update(cab + '.' + dat).sign(privateKey).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return cab + '.' + dat + '.' + firma
}

let resendRespuesta = { ok: true, status: 200, body: { id: 're_1' } }
let enviados = [], matrices = { m1: { ownerEmail: 'duena@a.com', sharedWith: ['ana@a.com'] } }
globalThis.fetch = async (url, op = {}) => {
  url = String(url)
  const r = (status, body, headers = {}) => ({ ok: status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] || null }, json: async () => body })
  if (url.includes('securetoken@system.gserviceaccount.com')) return r(200, { k1: PEM }, { 'cache-control': 'max-age=600' })
  if (url.includes('firestore.googleapis.com')) {
    const id = decodeURIComponent(/matrices\/([^?]+)/.exec(url)[1]), m = matrices[id]
    if (!m || !/^Bearer /.test(op.headers.Authorization)) return r(403, { error: 'PERMISSION_DENIED' })
    return r(200, { fields: { ownerEmail: { stringValue: m.ownerEmail }, sharedWith: { arrayValue: { values: m.sharedWith.map((s) => ({ stringValue: s })) } } } })
  }
  if (url === 'https://api.resend.com/emails') { enviados.push({ auth: op.headers.Authorization, body: JSON.parse(op.body) }); return r(resendRespuesta.status, resendRespuesta.body) }
  throw new Error('fetch inesperado ' + url)
}
async function llamar(body, metodo = 'POST') {
  const res = { code: 0, json: null, headers: {}, setHeader(k, v) { this.headers[k] = v }, status(c) { this.code = c; return this }, json(o) { this.json = o; return this }, end() { return this } }
  await handlerActual({ method: metodo, body }, res)
  return { code: res.code, d: res.json }
}

let handlerActual
for (const [nombre, h] of [['api/enviar-aviso.js', handlerFuente], ['api/servicios.js (la que corre en Vercel)', handlerServicios]]) {
  console.log('== ' + nombre)
  handlerActual = h
  resendRespuesta = { ok: true, status: 200, body: { id: 're_1' } }
  enviados = []
  delete process.env.RESEND_API_KEY; delete process.env.RESEND_FROM
  let r = await llamar({ idToken: token('yo@a.com'), para: 'yo@a.com', prueba: true })
  ver('Sin llaves de Resend: avisa que falta configurar (motivo config)', r.code === 500 && r.d.motivo === 'config' && /RESEND_API_KEY/.test(r.d.error), r)
  process.env.RESEND_API_KEY = 're_prueba'; process.env.RESEND_FROM = 'Matriz <avisos@ejemplo.com>'
  r = await llamar({ idToken: token('yo@a.com'), para: 'yo@a.com' }, 'GET')
  ver('Solo acepta POST', r.code === 405, r)
  r = await llamar({ idToken: 'basura', para: 'yo@a.com' })
  ver('Token inválido: motivo token', r.code === 401 && r.d.motivo === 'token', r)
  r = await llamar({ idToken: token('yo@a.com', { aud: 'otro-proyecto' }), para: 'yo@a.com' })
  ver('Token de otro proyecto: rechazado', r.code === 401 && r.d.motivo === 'token', r)
  const malFirmado = token('yo@a.com').split('.'); malFirmado[1] = b64u({ aud: 'matriz-contable-cr-app', iss: 'https://securetoken.google.com/matriz-contable-cr-app', exp: 9999999999, email: 'otra@a.com' })
  r = await llamar({ idToken: malFirmado.join('.'), para: 'otra@a.com' })
  ver('Token alterado (firma no coincide): rechazado', r.code === 401, r)
  r = await llamar({ idToken: token('yo@a.com'), para: 'no-es-correo' })
  ver('Correo de destino inválido: motivo datos', r.code === 400 && r.d.motivo === 'datos', r)
  enviados = []
  r = await llamar({ idToken: token('yo@a.com'), para: 'otro@a.com', prueba: true })
  ver('Sin matriz no se puede mandar a otra persona (ni como prueba)', r.code === 403 && r.d.motivo === 'acceso' && !enviados.length, r)
  r = await llamar({ idToken: token('Yo@A.com'), para: 'yo@a.com', tipo: 'mencion', prueba: true })
  ver('🧪 Prueba a tu propio correo: sale', r.code === 200 && r.d.ok === true && enviados.length === 1, r)
  ver('…con asunto de prueba, a vos y con la llave de Resend', enviados[0] && /Prueba de avisos/.test(enviados[0].body.subject) && enviados[0].body.to[0] === 'yo@a.com' && enviados[0].auth === 'Bearer re_prueba' && enviados[0].body.from === process.env.RESEND_FROM, enviados[0])
  enviados = []
  r = await llamar({ idToken: token('duena@a.com'), para: 'beto@b.com', matrizId: 'm1', tipo: 'mencion', asunto: 'x', texto: 'y' })
  ver('Mención a quien no tiene acceso: no se manda (motivo acceso)', r.code === 403 && r.d.motivo === 'acceso' && !enviados.length, r)
  r = await llamar({ idToken: token('intruso@z.com'), para: 'ana@a.com', matrizId: 'm9', tipo: 'mencion', asunto: 'x', texto: 'y' })
  ver('Matriz que quien llama no puede leer: no se manda', r.code === 400 && r.d.motivo === 'acceso' && !enviados.length, r)
  r = await llamar({ idToken: token('duena@a.com'), para: 'ANA@a.com', matrizId: 'm1', tipo: 'mencion', asunto: '💬 Dueña te mencionó', texto: 'Hola <script>alert(1)</script>' })
  ver('Mención a quien tiene acceso: sale el correo', r.code === 200 && r.d.ok && enviados.length === 1 && enviados[0].body.to[0] === 'ana@a.com', r)
  ver('…el texto va escapado en el HTML', enviados[0] && !/<script>/.test(enviados[0].body.html) && /&lt;script&gt;/.test(enviados[0].body.html) && /te mencionó en un comentario/.test(enviados[0].body.html), enviados[0] && enviados[0].body.html)
  resendRespuesta = { status: 403, body: { statusCode: 403, message: 'You can only send testing emails to your own email address (x@y.com).' } }
  r = await llamar({ idToken: token('duena@a.com'), para: 'ana@a.com', matrizId: 'm1', tipo: 'mencion', asunto: 'x', texto: 'y' })
  ver('Resend en modo de prueba: devuelve motivo resend con su mensaje', r.code === 502 && r.d.motivo === 'resend' && /testing emails/.test(r.d.error), r)
}
console.log('FALLOS ' + fallos)
process.exit(fallos ? 1 : 0)

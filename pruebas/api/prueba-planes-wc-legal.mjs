// Planes de WC Legal y de las dos apps: que comprar uno no toque lo que la persona ya paga en Matriz.
// PayPal y Firestore son de mentira. Uso: node pruebas/api/prueba-planes-wc-legal.mjs
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
const IDS = { PAYPAL_PLAN_ID: 'P-MES', PAYPAL_PLAN_ID_ANUAL: 'P-ANIO', PAYPAL_PLAN_ID_CONTADOR: 'P-CONT', PAYPAL_PLAN_ID_LEGAL: 'P-LEG', PAYPAL_PLAN_ID_LEGAL_ANUAL: 'P-LEGA', PAYPAL_PLAN_ID_AMBAS: 'P-DOS', PAYPAL_PLAN_ID_AMBAS_ANUAL: 'P-DOSA' }
Object.assign(process.env, IDS, { PAYPAL_CLIENT_ID: 'c', PAYPAL_SECRET: 's', PAYPAL_WEBHOOK_ID: 'w', FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'a@b', private_key: privateKey }) })
let FS = {}, SUS = {}, canceladas = [], devueltas = [], mal = 0
const ok = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (c ? '' : '  → ' + JSON.stringify(x === undefined ? { FS, canceladas } : x).slice(0, 700))); if (!c) mal++ }
const R = (o, s = 200) => new Response(JSON.stringify(o), { status: s }), UID = 'usuario1234567', DIA = 864e5, en = (d) => new Date(Date.now() + d * DIA).toISOString()
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const m = o.method || 'GET', b = o.body && String(o.body)[0] === '{' ? JSON.parse(o.body) : null
  if (/oauth2/.test(u)) return R({ access_token: 't' })
  if (/verify-webhook/.test(u)) return R({ verification_status: 'SUCCESS' })
  let x = /billing\/subscriptions\/(I-\w+)(\/cancel)?/.exec(u)
  if (x) { const s = SUS[x[1]]; if (!s) return R({}, 404); if (x[2]) { s.status = 'CANCELLED'; canceladas.push(x[1]); return new Response(null, { status: 204 }) } if (/transactions/.test(u)) return R({ transactions: [] }); return R(s) }
  if ((x = /payments\/sale\/(\w+)\/refund/.exec(u))) { devueltas.push([x[1], b]); return R({}) }
  if (/firestore/.test(u)) {
    const ruta = u.split('/documents')[1].split('?')[0]
    if (/:commit$/.test(ruta)) { for (const w of b.writes || []) { const t = w.transform || {}, d = String((w.update || {}).name || t.document || '').split('/documents')[1]; for (const f of (t.fieldTransforms || w.updateTransforms || [])) { FS[d] = FS[d] || {}; const v = Number((FS[d][f.fieldPath] || {}).integerValue || 0); FS[d][f.fieldPath] = { integerValue: String(v + Number((f.increment || {}).integerValue || 0)) } } } return R({}) }
    if (m === 'GET') return FS[ruta] ? R({ name: 'x' + ruta, fields: FS[ruta] }) : R({}, 404)
    if (m === 'PATCH') { const k = [...u.matchAll(/fieldPaths=([^&]+)/g)].map((q) => q[1]); FS[ruta] = FS[ruta] || {}; for (const q of k) FS[ruta][q] = b.fields[q]; return R({}) }
    if (m === 'POST') { const id = new URL(u).searchParams.get('documentId'); const d = ruta + '/' + (id || 'x'); if (FS[d]) return R({}, 409); FS[d] = b.fields; return R({ name: 'x' + d }) }
  }
  return R({}, 404)
}
const S = (id, plan, x = {}) => (SUS[id] = Object.assign({ id, plan_id: IDS[plan], status: 'ACTIVE', custom_id: UID, create_time: en(-1), billing_info: { next_billing_time: en(30), cycle_executions: [{ tenure_type: 'REGULAR', cycles_completed: 1 }] } }, x))
const limpia = (campos) => { FS = {}; SUS = {}; canceladas = []; devueltas = []; if (campos) FS['/planes/' + UID] = campos }, P = () => { const f = FS['/planes/' + UID] || {}, o = {}; for (const k in f) o[k] = Object.values(f[k])[0]; return o }, ts = (d) => ({ timestampValue: en(d) }), st = (s) => ({ stringValue: s })
const cerca = (f, d) => Math.abs(Date.parse(f) - Date.now() - d * DIA) < DIA / 2
// servicios.js junta el mismo código: se prueba igual, sin las bases de datos que no hacen falta aquí
const tmp = path.join(os.tmpdir(), 'servicios-' + process.pid + '.mjs')
fs.writeFileSync(tmp, fs.readFileSync(path.join(RAIZ, 'api/servicios.js'), 'utf8').replace(/^import (pg|mysql|mssql) from .*$/gm, 'const $1 = { types: { setTypeParser() {} } };') + '\nexport { procesarSuscripcion, estadoDeCuenta, planesDeApp };\n')
const ap = (f) => import(pathToFileURL(path.join(RAIZ, 'api', f)).href)
for (const [nombre, M] of [['_paypal.js', await ap('_paypal.js')], ['servicios.js', await import(pathToFileURL(tmp).href)]]) {
  const { procesarSuscripcion: pr, estadoDeCuenta: ec, planesDeApp: pa } = M; console.log('\n' + nombre)
  // lo de siempre
  limpia(); S('I-A', 'PAYPAL_PLAN_ID'); let r = await pr('I-A'); ok('Matriz Pro: igual que antes', r.activo && cerca(P().pagadoHasta, 33) && P().paypalSuscripcion === 'I-A' && P().tipoPlan === 'pro' && !P().legalHasta)
  limpia({ paypalSuscripcion: st('I-A'), pagadoHasta: ts(10) }); S('I-A', 'PAYPAL_PLAN_ID', { create_time: en(-20) }); S('I-B', 'PAYPAL_PLAN_ID_CONTADOR'); r = await pr('I-B'); ok('pasar a Contador cancela la anterior', canceladas.join() === 'I-A' && P().tipoPlan === 'contador' && r.canceladaAnterior === 'I-A')
  limpia({ paypalSuscripcion: st('I-A') }); S('I-A', 'PAYPAL_PLAN_ID_CONTADOR', { create_time: en(-20) }); S('I-B', 'PAYPAL_PLAN_ID'); await pr('I-B'); ok('bajar de Contador a Pro también', canceladas.join() === 'I-A' && P().tipoPlan === 'pro')
  limpia({ paypalSuscripcion: st('I-A') }); S('I-A', 'PAYPAL_PLAN_ID'); S('I-B', 'PAYPAL_PLAN_ID', { create_time: en(-20) }); r = await pr('I-B'); ok('una repetida más vieja se cancela sola', canceladas.join() === 'I-B' && !r.activo)
  // WC Legal
  limpia({ paypalSuscripcion: st('I-A'), pagadoHasta: ts(10), tipoPlan: st('contador') }); S('I-A', 'PAYPAL_PLAN_ID_CONTADOR', { create_time: en(-20) }); S('I-L', 'PAYPAL_PLAN_ID_LEGAL'); r = await pr('I-L'); ok('comprar WC Legal no toca Matriz', !canceladas.length && cerca(P().legalHasta, 33) && P().legalSuscripcion === 'I-L' && P().paypalSuscripcion === 'I-A' && cerca(P().pagadoHasta, 10) && P().tipoPlan === 'contador' && r.activo)
  limpia({ legalSuscripcion: st('I-L'), legalHasta: ts(5) }); S('I-L', 'PAYPAL_PLAN_ID_LEGAL', { create_time: en(-20) }); S('I-A', 'PAYPAL_PLAN_ID'); await pr('I-A'); ok('ni comprar Matriz toca WC Legal', !canceladas.length && P().legalSuscripcion === 'I-L' && cerca(P().legalHasta, 5) && cerca(P().pagadoHasta, 33))
  limpia({ paypalSuscripcion: st('I-A'), pagadoHasta: ts(300), legalSuscripcion: st('I-L') }); S('I-A', 'PAYPAL_PLAN_ID_ANUAL', { create_time: en(-20) }); S('I-L', 'PAYPAL_PLAN_ID_LEGAL', { create_time: en(-10) }); S('I-D', 'PAYPAL_PLAN_ID_AMBAS'); await pr('I-D'); ok('las dos: reemplaza a las sueltas y no acorta lo pagado', canceladas.sort().join() === 'I-A,I-L' && P().paypalSuscripcion === 'I-D' && P().legalSuscripcion === 'I-D' && cerca(P().pagadoHasta, 300) && cerca(P().legalHasta, 33))
  canceladas = []; await pr('I-D'); ok('cada renovación de las dos no cancela nada', !canceladas.length && P().paypalSuscripcion === 'I-D')
  limpia({ paypalSuscripcion: st('I-D'), legalSuscripcion: st('I-D'), legalHasta: ts(20), pagadoHasta: ts(20) }); S('I-D', 'PAYPAL_PLAN_ID_AMBAS', { create_time: en(-20) }); S('I-L', 'PAYPAL_PLAN_ID_LEGAL'); await pr('I-L'); ok('con las dos, comprar solo WC Legal no le quita Matriz', !canceladas.length && P().paypalSuscripcion === 'I-D' && P().legalSuscripcion === 'I-D')
  limpia({ paypalSuscripcion: st('I-C'), pagadoHasta: ts(20), tipoPlan: st('contador') }); S('I-C', 'PAYPAL_PLAN_ID_CONTADOR', { create_time: en(-20) }); S('I-D', 'PAYPAL_PLAN_ID_AMBAS'); await pr('I-D'); ok('las dos no le bajan el plan a un Contador', !canceladas.length && P().tipoPlan === 'contador' && P().paypalSuscripcion === 'I-C' && P().legalSuscripcion === 'I-D' && cerca(P().legalHasta, 33))
  limpia({ paypalSuscripcion: st('I-A') }); S('I-A', 'PAYPAL_PLAN_ID', { status: 'SUSPENDED', create_time: en(-20) }); S('I-L', 'PAYPAL_PLAN_ID_LEGAL'); await pr('I-L'); ok('una de Matriz en pausa tampoco se toca', !canceladas.length)
  // lo que ve cada página
  ok('Matriz no ofrece los planes nuevos', pa('').map((p) => p.clave).join() === 'mensual,anual,contador' && pa('legal').map((p) => p.clave).join() === 'legal,legalAnual,ambas,ambasAnual', pa('').map((p) => p.clave))
  limpia({ legalSuscripcion: st('I-L') }); S('I-L', 'PAYPAL_PLAN_ID_LEGAL'); ok('estado por app', !(await ec(UID)).activa && (await ec(UID, 'legal')).activa)
  S('I-X', 'PAYPAL_PLAN_ID', { plan_id: 'P-OTRO' }); ok('un plan ajeno no activa nada', await pr('I-X').then(() => false, () => true))
}
fs.unlinkSync(tmp)
console.log('\nWebhook, Mis pagos y SINPE')
const { Readable } = await import('node:stream'), wh = (await ap('paypal-webhook.js')).default, llama = async (tipo, rec) => { const q = Readable.from([JSON.stringify({ id: 'e' + Math.random(), event_type: tipo, resource: rec })]); q.method = 'POST'; q.headers = {}; let s = 0, j; await wh(q, { status(c) { s = c; return this }, json(x) { j = x } }); return [s, j] }
limpia({ mesesGratis: { integerValue: '1' }, legalSuscripcion: st('I-L') }); S('I-L', 'PAYPAL_PLAN_ID_LEGAL', { billing_info: { next_billing_time: en(30), cycle_executions: [{ tenure_type: 'REGULAR', cycles_completed: 3 }] } }); let [s1] = await llama('PAYMENT.SALE.COMPLETED', { id: 'VENTA12345', billing_agreement_id: 'I-L', amount: { total: '21.00' } }); ok('el mes gratis de Matriz no devuelve un cobro de WC Legal', s1 === 200 && !devueltas.length && cerca(P().legalHasta, 33), [s1, devueltas])
limpia({ mesesGratis: { integerValue: '1' }, paypalSuscripcion: st('I-D') }); S('I-D', 'PAYPAL_PLAN_ID_AMBAS', { billing_info: { next_billing_time: en(30), cycle_executions: [{ tenure_type: 'REGULAR', cycles_completed: 3 }] } }); await llama('PAYMENT.SALE.COMPLETED', { id: 'VENTA22222', billing_agreement_id: 'I-D', amount: { total: '35.00' } }); ok('en el plan de las dos devuelve solo la parte de Matriz', devueltas.length === 1 && devueltas[0][1].amount.total === '21.00', devueltas)
limpia({ mesesGratis: { integerValue: '1' }, paypalSuscripcion: st('I-A') }); S('I-A', 'PAYPAL_PLAN_ID', { billing_info: { next_billing_time: en(30), cycle_executions: [{ tenure_type: 'REGULAR', cycles_completed: 3 }] } }); await llama('PAYMENT.SALE.COMPLETED', { id: 'VENTA33333', billing_agreement_id: 'I-A', amount: { total: '21.00' } }); ok('en Matriz sigue devolviendo todo', devueltas.length === 1 && !devueltas[0][1].amount, devueltas)
const mc = await ap('mi-cuenta.js'); limpia({ paypalSuscripcion: st('I-A'), legalSuscripcion: st('I-L') }); S('I-A', 'PAYPAL_PLAN_ID'); S('I-L', 'PAYPAL_PLAN_ID_LEGAL'); await mc.cancelarMiSuscripcion(UID, '', 'legal'); ok('cancelar WC Legal no cancela Matriz', canceladas.join() === 'I-L' && P().legalEstado === 'CANCELLED' && !P().paypalEstado); canceladas = []; await mc.cancelarMiSuscripcion(UID, ''); ok('cancelar Matriz sigue igual', canceladas.join() === 'I-A' && P().paypalEstado === 'CANCELLED')
const sn = await ap('_sinpe.js'), pago = (plan) => { FS['/pagosSinpe/pago1234567'] = { uid: st('otracuenta1234'), email: st('x@x.com'), plan: st(plan), estado: st('pendiente'), comprobante: st('123456') } }, O = () => { const f = FS['/planes/otracuenta1234'] || {}, o = {}; for (const k in f) o[k] = Object.values(f[k])[0]; return o }, apr = () => sn.resolverSinpe('t', UID, 'pago1234567', true)
limpia(); FS['/planes/otracuenta1234'] = { pagadoHasta: ts(10), tipoPlan: st('contador') }; pago('legalMes'); await apr(); ok('SINPE de WC Legal no toca Matriz', cerca(O().pagadoHasta, 10) && O().tipoPlan === 'contador' && Date.parse(O().legalHasta) > Date.now() + 27 * DIA, O()); pago('ambasAnio'); await apr(); ok('SINPE de las dos suma a cada una lo suyo', Date.parse(O().pagadoHasta) > Date.now() + 370 * DIA && Date.parse(O().legalHasta) > Date.now() + 390 * DIA && O().tipoPlan === 'contador', O())
limpia(); FS['/planes/otracuenta1234'] = { pagadoHasta: { timestampValue: '2999-12-31T00:00:00Z' } }; pago('mes'); let z = await apr(); ok('Pro para siempre sigue para siempre', z.siempre && /^2999/.test(O().pagadoHasta), [z, O()]); limpia(); pago('mes'); await apr(); ok('SINPE de Matriz sigue igual', Date.parse(O().pagadoHasta) > Date.now() + 27 * DIA && O().tipoPlan === 'pro' && !O().legalHasta, O())
console.log(mal ? '\n' + mal + ' fallas' : '\nTodo bien'); process.exit(mal ? 1 : 0)

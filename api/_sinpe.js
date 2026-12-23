/**
 * Pagos por SINPE Móvil con comprobante.
 * (Vercel no publica como función los archivos que empiezan con guion bajo.)
 *
 *   - La persona sube el número y la foto del comprobante desde la app.
 *   - Al administrador le llega un correo con la foto (AVISO_PAGOS_CORREO).
 *   - En 👑 Clientes → 📱 SINPE, el administrador aprueba (se le suma el Pro)
 *     o rechaza (con el motivo). A la persona le llega un correo en los dos casos.
 *
 * Firestore (solo con la cuenta de servicio): pagosSinpe/{id}
 *   { uid, email, plan, meses, monto, comprobante, foto, estado, creado, resuelto, motivo }
 *
 * ¿Quién es administrador? El servidor no guarda la lista: lee el plan de otra
 * cuenta con la sesión de quien llama, y las reglas de Firestore solo dejan
 * hacer eso a los administradores (esAdminPlanes en firestore.rules).
 */
import { tokenGoogle, CAMPOS_PRODUCTO } from './_paypal.js'
import { premiarSiInvitado } from './_invitaciones.js'

const PROYECTO = 'matriz-contable-cr-app'
const BASE_FS = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO + '/databases/(default)/documents'
const URL_APP = 'https://kacn1z-del.github.io/matriz-contable-app/assets/hoja-matriz-contable.html'
export const SINPE_PLANES = {
  mes: { nombre: 'Pro · 1 mes', meses: 1, tipo: 'pro', precio: '$21' },
  anio: { nombre: 'Pro · 12 meses', meses: 12, tipo: 'pro', precio: '$210' },
  contadorMes: { nombre: 'Contador · 1 mes', meses: 1, tipo: 'contador', precio: '$49' },
  contadorAnio: { nombre: 'Contador · 12 meses', meses: 12, tipo: 'contador', precio: '$490' },
  legalMes: { nombre: 'WC Legal · 1 mes', meses: 1, tipo: 'pro', da: ['legal'], precio: '$21' },
  legalAnio: { nombre: 'WC Legal · 12 meses', meses: 12, tipo: 'pro', da: ['legal'], precio: '$210' },
  ambasMes: { nombre: 'Matriz + WC Legal · 1 mes', meses: 1, tipo: 'pro', da: ['mx', 'legal'], precio: '$35' },
  ambasAnio: { nombre: 'Matriz + WC Legal · 12 meses', meses: 12, tipo: 'pro', da: ['mx', 'legal'], precio: '$350' },
}
const MAX_FOTO = 900 * 1024 // caracteres del data URL (la app la achica antes)
const MAX_PENDIENTES = 3

function esc(t) {
  return String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
}
function campo(v) {
  if (v instanceof Date) return { timestampValue: v.toISOString() }
  if (typeof v === 'number') return { integerValue: String(Math.trunc(v)) }
  return { stringValue: String(v == null ? '' : v) }
}
function valor(v) {
  if (!v) return null
  if ('stringValue' in v) return v.stringValue
  if ('timestampValue' in v) return v.timestampValue
  if ('integerValue' in v) return Number(v.integerValue)
  return null
}
function aObjeto(doc) {
  const o = { id: doc.name.split('/').pop() }
  const f = doc.fields || {}
  for (const k of Object.keys(f)) o[k] = valor(f[k])
  return o
}
async function consultar(token, campoFiltro, valorFiltro, limite) {
  const r = await fetch(BASE_FS + ':runQuery', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'pagosSinpe' }], where: { fieldFilter: { field: { fieldPath: campoFiltro }, op: 'EQUAL', value: { stringValue: valorFiltro } } }, limit: limite } }),
  })
  if (!r.ok) throw new Error('No se pudieron leer los pagos (' + r.status + ')')
  const filas = await r.json()
  return (Array.isArray(filas) ? filas : []).filter((x) => x.document).map((x) => aObjeto(x.document))
}
async function leerPago(id, token) {
  if (!/^[A-Za-z0-9]{10,40}$/.test(String(id || ''))) return null
  const r = await fetch(BASE_FS + '/pagosSinpe/' + id, { headers: { Authorization: 'Bearer ' + token } })
  return r.ok ? aObjeto(await r.json()) : null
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
async function mandarCorreo(para, asunto, html, texto, adjuntos) {
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM || !para || !para.length) return false
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ from: process.env.RESEND_FROM, to: para, subject: asunto, html, text: texto }, adjuntos ? { attachments: adjuntos } : {})),
    })
    return r.ok
  } catch (e) {
    return false
  }
}
function correosAdmin() {
  return String(process.env.AVISO_PAGOS_CORREO || '').split(',').map((x) => x.trim()).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))
}

// Solo un administrador puede leer el plan de otra cuenta (reglas de Firestore)
export async function esAdministrador(idToken, quienUid, otroUid) {
  if (!otroUid || otroUid === quienUid) return false
  const r = await fetch(BASE_FS + '/planes/' + encodeURIComponent(otroUid), { headers: { Authorization: 'Bearer ' + idToken } })
  // 404 = las reglas lo dejaron leer pero la cuenta no tiene plan; a los demás les da 403
  return r.ok || r.status === 404
}

// La persona manda su comprobante
export async function registrarSinpe(quien, datos) {
  const plan = SINPE_PLANES[datos.plan]
  if (!plan) throw new Error('Elegí el plan que pagaste.')
  const comprobante = String(datos.comprobante || '').trim()
  if (!/^[A-Za-z0-9 .-]{4,40}$/.test(comprobante)) throw new Error('Escribí el número de comprobante que sale en el SINPE.')
  const monto = String(datos.monto || '').trim().slice(0, 30)
  const foto = String(datos.foto || '')
  if (foto && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto) || foto.length > MAX_FOTO)) throw new Error('La foto no se pudo leer o es muy grande; probá con otra.')
  const token = await tokenGoogle()
  const mios = await consultar(token, 'uid', quien.uid, 100)
  if (mios.filter((p) => p.estado === 'pendiente').length >= MAX_PENDIENTES) throw new Error('Ya tenés comprobantes esperando revisión. En cuanto los revisemos te llega un correo.')
  if (mios.some((p) => String(p.comprobante).replace(/\s/g, '') === comprobante.replace(/\s/g, '') && p.estado !== 'rechazado')) throw new Error('Ese comprobante ya se mandó.')
  const doc = { uid: quien.uid, email: quien.email, plan: datos.plan, meses: plan.meses, tipo: plan.tipo, monto, comprobante, foto, estado: 'pendiente', creado: new Date() }
  const fields = {}
  for (const [k, v] of Object.entries(doc)) fields[k] = campo(v)
  const r = await fetch(BASE_FS + '/pagosSinpe', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  })
  if (!r.ok) throw new Error('No se pudo guardar el comprobante (' + r.status + ')')
  const id = (await r.json()).name.split('/').pop()
  const filas = [['Cuenta', quien.email], ['Plan', plan.nombre + ' (' + plan.precio + ')'], ['Monto que dice', monto], ['Comprobante', comprobante]].filter((x) => x[1])
  const m = /^data:image\/(\w+);base64,(.+)$/.exec(foto)
  await mandarCorreo(correosAdmin(), '📱 SINPE para revisar: ' + quien.email,
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1f2937"><h2 style="color:#14532d;font-size:19px">Llegó un comprobante de SINPE</h2><table>' +
      filas.map((f) => '<tr><td style="padding:5px 10px 5px 0;color:#6b7280">' + esc(f[0]) + '</td><td style="font-weight:600">' + esc(f[1]) + '</td></tr>').join('') +
      '</table><p>' + (m ? 'La foto va adjunta. ' : 'No mandó foto. ') + 'Aprobalo o rechazalo en Matriz Contable → ⭐ Planes → 👑 Clientes → 📱 SINPE.</p></div>',
    'Llegó un comprobante de SINPE\n\n' + filas.map((f) => f[0] + ': ' + f[1]).join('\n') + '\n\nAprobalo o rechazalo en Matriz Contable → ⭐ Planes → 👑 Clientes → 📱 SINPE.',
    m ? [{ filename: 'comprobante-' + comprobante.replace(/[^A-Za-z0-9-]/g, '') + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]), content: m[2] }] : null)
  return { id, estado: 'pendiente' }
}

// Pagos por SINPE de una cuenta (para "Mis pagos")
export async function pagosSinpeDeCuenta(uid) {
  const token = await tokenGoogle()
  const lista = await consultar(token, 'uid', uid, 100)
  const nombres = { pendiente: 'en revisión', aprobado: 'aprobado', rechazado: 'rechazado' }
  return lista.map((p) => ({
    fecha: p.creado || null,
    monto: p.monto || (SINPE_PLANES[p.plan] ? SINPE_PLANES[p.plan].precio : ''),
    medio: 'SINPE',
    estado: nombres[p.estado] || p.estado,
    ref: p.comprobante || '',
    motivo: p.estado === 'rechazado' ? p.motivo || '' : '',
  }))
}

// Administrador: los que esperan revisión (sin la foto, que se pide aparte)
export async function sinpePendientes(idToken, quienUid) {
  const token = await tokenGoogle()
  const lista = (await consultar(token, 'estado', 'pendiente', 100)).sort((a, b) => String(a.creado).localeCompare(String(b.creado)))
  if (!lista.length) return { pagos: [] }
  const otro = (lista.find((p) => p.uid !== quienUid) || {}).uid
  if (!(await esAdministrador(idToken, quienUid, otro))) {
    const e = new Error('Solo el administrador puede ver esto.')
    e.codigo = 403
    throw e
  }
  return {
    pagos: lista.map((p) => ({ id: p.id, email: p.email, plan: p.plan, planNombre: (SINPE_PLANES[p.plan] || {}).nombre || p.plan, precio: (SINPE_PLANES[p.plan] || {}).precio || '', monto: p.monto, comprobante: p.comprobante, creado: p.creado, conFoto: !!p.foto })),
  }
}

export async function fotoSinpe(idToken, quienUid, id) {
  const token = await tokenGoogle()
  const p = await leerPago(id, token)
  if (!p) throw new Error('No existe ese pago.')
  if (!(await esAdministrador(idToken, quienUid, p.uid))) {
    const e = new Error('Solo el administrador puede ver esto.')
    e.codigo = 403
    throw e
  }
  return { foto: p.foto || '' }
}

// Administrador: aprobar (suma el Pro) o rechazar
export async function resolverSinpe(idToken, quienUid, id, aprobar, motivo) {
  const token = await tokenGoogle()
  const p = await leerPago(id, token)
  if (!p) throw new Error('No existe ese pago.')
  if (!(await esAdministrador(idToken, quienUid, p.uid))) {
    const e = new Error('Solo el administrador puede hacer esto.')
    e.codigo = 403
    throw e
  }
  if (p.estado !== 'pendiente') return { yaEstaba: p.estado }
  const plan = SINPE_PLANES[p.plan] || { meses: Number(p.meses) || 1, tipo: 'pro', nombre: 'Pro' }
  if (!aprobar) {
    const porque = String(motivo || '').replace(/[\r\n]+/g, ' ').slice(0, 200) || 'No encontramos el pago.'
    await parchar('pagosSinpe/' + id, { estado: 'rechazado', motivo: porque, resuelto: new Date() }, token)
    await mandarCorreo([p.email], 'Tu comprobante de SINPE no se pudo aprobar',
      '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1f2937"><p>Revisamos tu comprobante <b>' + esc(p.comprobante) + '</b> y no lo pudimos aprobar.</p><p>Motivo: <b>' + esc(porque) + '</b></p><p>Si creés que es un error, respondé este correo o escribí al 8735-9034 por WhatsApp.</p></div>',
      'Revisamos tu comprobante ' + p.comprobante + ' y no lo pudimos aprobar.\n\nMotivo: ' + porque + '\n\nSi creés que es un error, respondé este correo o escribí al 8735-9034 por WhatsApp.')
    return { rechazado: true }
  }
  // Suma los meses desde hoy o desde donde termine lo que ya tiene
  const actual = await fetch(BASE_FS + '/planes/' + p.uid, { headers: { Authorization: 'Bearer ' + token } }).then((r) => (r.ok ? r.json() : null))
  const da = plan.da || ['mx']
  const viejo = (actual && actual.fields) || {}
  const cambios = { actualizadoPor: 'sinpe', actualizado: new Date() }
  let hasta = null
  for (const q of da) {
    const c = CAMPOS_PRODUCTO[q].hasta
    const antes = viejo[c] ? Date.parse(viejo[c].timestampValue) : NaN
    if (!isNaN(antes) && new Date(antes).getUTCFullYear() >= 2999) continue // ya lo tiene para siempre
    const h = new Date(Math.max(Date.now(), isNaN(antes) ? 0 : antes))
    h.setUTCMonth(h.getUTCMonth() + plan.meses)
    cambios[c] = h
    if (!hasta || h < hasta) hasta = h
    // Pagar "las dos" no le baja el plan a quien tiene Contador vigente
    if (q === 'mx' && !(da.length > 1 && !isNaN(antes) && antes > Date.now() && viejo.tipoPlan && viejo.tipoPlan.stringValue === 'contador')) cambios.tipoPlan = plan.tipo
  }
  if (!hasta) {
    await parchar('pagosSinpe/' + id, { estado: 'aprobado', resuelto: new Date(), motivo: 'La cuenta ya tenía Pro para siempre' }, token)
    return { aprobado: true, siempre: true }
  }
  await parchar('planes/' + p.uid, cambios, token)
  await parchar('pagosSinpe/' + id, { estado: 'aprobado', resuelto: new Date(), hasta }, token)
  let premio = null
  try {
    premio = da.includes('mx') ? await premiarSiInvitado(p.uid) : null
  } catch (e) {
    premio = null
  }
  const fecha = hasta.toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Costa_Rica' })
  const enlace = da.includes('mx') ? URL_APP : 'https://kacn1z-del.github.io/wc-editorpro/'
  await mandarCorreo([p.email], '⭐ Tu pago por SINPE está aprobado',
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1f2937"><h2 style="color:#14532d;font-size:19px">¡Gracias! Tu Pro está activo</h2><p>Aprobamos tu comprobante <b>' + esc(p.comprobante) + '</b> (' + esc(plan.nombre) + ').</p><p>Tenés Pro hasta el <b>' + esc(fecha) + '</b>.</p><p><a href="' + enlace + '">Abrir Matriz Contable</a></p></div>',
    '¡Gracias! Aprobamos tu comprobante ' + p.comprobante + ' (' + plan.nombre + ').\n\nTenés Pro hasta el ' + fecha + '.\n\n' + enlace)
  return { aprobado: true, hasta: hasta.toISOString(), premio: !!premio }
}

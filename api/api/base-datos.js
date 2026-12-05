/**
 * api/base-datos.js — Puente entre la hoja (navegador / app) y bases de datos
 * SQL Server, MySQL / MariaDB y PostgreSQL.
 *
 * El navegador no puede hablar directo con una base de datos, así que la hoja le
 * manda a este puente la consulta y el puente le devuelve las filas.
 *
 * SEGURIDAD
 *  - Solo atiende a usuarios con sesión iniciada en Matriz Contable (se revisa el
 *    idToken de Firebase con FIREBASE_API_KEY, que ya existe en Vercel).
 *  - Solo lectura: acepta una sola instrucción SELECT (o WITH … SELECT). Rechaza
 *    INSERT, UPDATE, DELETE, DROP, EXEC, SELECT … INTO, etc. En PostgreSQL y MySQL
 *    además corre dentro de una transacción de solo lectura. Aun así, lo correcto
 *    es usar un usuario de la base que solo tenga permiso de lectura.
 *  - No guarda contraseñas ni datos: lo que llega se usa y se descarta.
 *  - No se conecta a direcciones internas (localhost, 10.x, 192.168.x, 169.254.x…).
 *
 * DOS FORMAS DE CONECTARSE
 *  1) Conexiones guardadas en Vercel (recomendado para las bases propias): variable
 *     de entorno BD_CONEXIONES con un JSON así (se configura en Vercel → Settings →
 *     Environment Variables; nunca va en el código ni en la hoja):
 *       {
 *         "contabilidad": {
 *           "tipo": "postgres",               // postgres | mysql | sqlserver
 *           "host": "db.ejemplo.com", "puerto": 5432, "base": "conta",
 *           "usuario": "lector", "clave": "…", "ssl": true,
 *           "usuarios": ["correo@ejemplo.com"] // quién la puede usar (obligatorio)
 *         }
 *       }
 *  2) Conexión directa: la persona escribe los datos en la hoja; se guardan solo en
 *     su equipo y viajan cifrados (HTTPS) en cada consulta. Se puede apagar con
 *     BD_PERMITIR_DIRECTA=0.
 *
 * Body (POST, JSON):
 *   { idToken, accion: 'conexiones' | 'probar' | 'tablas' | 'columnas' | 'consulta',
 *     alias?, conexion?: { tipo, host, puerto, base, usuario, clave, ssl },
 *     sql?, tabla?, desde?: número de filas a saltar (para traer por partes) }
 * Respuesta de 'consulta':
 *   { columnas: [..], filas: [[..]], desde, siguiente: número | null, ms }
 */
import dns from 'node:dns/promises'
import net from 'node:net'
import pg from 'pg'
import mysql from 'mysql2/promise'
import mssql from 'mssql'

// Fechas sin hora y fechas con hora sin zona: tal cual vienen (sin correrlas por la zona horaria)
pg.types.setTypeParser(1082, (v) => v)
pg.types.setTypeParser(1114, (v) => v)

const MAX_BYTES = 3500000 // Vercel corta las respuestas de más de ~4,5 MB
const MAX_FILAS_PAGINA = 50000
const TIEMPO_MS = 25000

function responder(res, codigo, obj) {
  res.statusCode = codigo
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(obj))
}

async function leerCuerpo(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string') { try { return JSON.parse(req.body) } catch (e) { return {} } }
  const partes = []
  for await (const p of req) partes.push(p)
  try { return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}') } catch (e) { return {} }
}

async function verificarUsuario(idToken) {
  if (!idToken) return null
  const key = process.env.FIREBASE_API_KEY
  if (!key) throw new Error('Falta FIREBASE_API_KEY en Vercel')
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + key, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken })
  })
  if (!r.ok) return null
  const d = await r.json()
  const u = d.users && d.users[0]
  return u ? { uid: u.localId, email: String(u.email || '').toLowerCase() } : null
}

function conexionesGuardadas() {
  try { return JSON.parse(process.env.BD_CONEXIONES || '{}') || {} } catch (e) { return {} }
}
function puedeUsar(cx, usuario) {
  const lista = Array.isArray(cx.usuarios) ? cx.usuarios.map((x) => String(x).toLowerCase()) : []
  return lista.includes('*') || (usuario.email && lista.includes(usuario.email))
}

// ── No conectarse a la red interna ──
function ipPrivada(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  }
  const x = ip.toLowerCase()
  return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80') || x.startsWith('::ffff:127.') || x.startsWith('::ffff:10.') || x.startsWith('::ffff:192.168.')
}
async function revisarHost(host) {
  const h = String(host || '').trim()
  if (!h || /[\s/\\]/.test(h)) throw new Error('El servidor no es válido.')
  const ips = net.isIP(h) ? [{ address: h }] : await dns.lookup(h, { all: true }).catch(() => { throw new Error('No se encontró el servidor "' + h + '".') })
  if (!ips.length || ips.some((i) => ipPrivada(i.address))) throw new Error('Ese servidor es una dirección interna; el puente solo se conecta a servidores accesibles desde internet.')
}

// ── Solo lectura ──
function sqlSoloLectura(sql) {
  let s = String(sql || '')
  // Quita comentarios y textos entre comillas para revisar las palabras
  const sinTextos = s.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/'(?:[^']|'')*'/g, "''").replace(/"(?:[^"]|"")*"/g, '""').replace(/\[[^\]]*\]/g, '[]').replace(/`[^`]*`/g, '``')
  const limpio = sinTextos.trim().replace(/;\s*$/, '')
  if (!limpio) throw new Error('La consulta está vacía.')
  if (limpio.includes(';')) throw new Error('Solo se permite una instrucción a la vez.')
  if (!/^(select|with)\b/i.test(limpio)) throw new Error('Solo se permiten consultas de lectura (SELECT).')
  const prohibidas = /\b(insert|update|delete|merge|drop|alter|create|truncate|grant|revoke|exec|execute|call|into|rename|lock|set|use|declare|copy|vacuum|attach|load|handler|kill|shutdown|backup|restore|openrowset|opendatasource|bulk|pg_sleep|sleep|benchmark|waitfor|xp_\w+|sp_\w+|dblink\w*|lo_\w+|pg_read\w*|pg_write\w*|load_file|outfile|dumpfile)\b/i
  const m = prohibidas.exec(limpio)
  if (m) throw new Error('La consulta usa "' + m[1].toUpperCase() + '", que no se permite (el puente es solo de lectura).')
  return s.trim().replace(/;\s*$/, '')
}

function valorJson(v) {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString()
  if (typeof v === 'bigint') return v.toString()
  if (Buffer.isBuffer(v)) return '0x' + v.toString('hex').slice(0, 200)
  if (typeof v === 'object') return JSON.stringify(v)
  return v
}

// ── Conectores ──
async function abrir(cx) {
  const tipo = String(cx.tipo || '').toLowerCase()
  const puerto = Number(cx.puerto) || undefined
  if (tipo === 'postgres' || tipo === 'postgresql') {
    const c = new pg.Client({ host: cx.host, port: puerto || 5432, database: cx.base, user: cx.usuario, password: cx.clave, ssl: cx.ssl ? { rejectUnauthorized: false } : false, connectionTimeoutMillis: 10000, statement_timeout: TIEMPO_MS, query_timeout: TIEMPO_MS + 2000, application_name: 'MatrizContable' })
    await c.connect()
    return {
      tipo: 'postgres',
      async correr(sql, desde) {
        await c.query('BEGIN READ ONLY')
        try {
          const r = await c.query({ text: 'SELECT * FROM (' + sql + ') AS _mc LIMIT ' + (MAX_FILAS_PAGINA + 1) + ' OFFSET ' + desde, rowMode: 'array' })
          return { columnas: r.fields.map((f) => f.name), filas: r.rows, base: desde }
        } finally { await c.query('ROLLBACK').catch(() => {}) }
      },
      tablas: "SELECT table_schema AS esquema, table_name AS tabla, table_type AS tipo FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY 1,2",
      columnas: (t) => ({ sql: 'SELECT column_name AS columna, data_type AS tipo FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position', p: t }),
      async meta(q) { const r = await c.query(q.sql || q, q.p || []); return { columnas: r.fields.map((f) => f.name), filas: r.rows.map((o) => r.fields.map((f) => o[f.name])) } },
      cerrar: () => c.end().catch(() => {})
    }
  }
  if (tipo === 'mysql' || tipo === 'mariadb') {
    const c = await mysql.createConnection({ host: cx.host, port: puerto || 3306, database: cx.base, user: cx.usuario, password: cx.clave, ssl: cx.ssl ? { rejectUnauthorized: false } : undefined, connectTimeout: 10000, dateStrings: true, charset: 'utf8mb4', supportBigNumbers: true, bigNumberStrings: true, multipleStatements: false })
    return {
      tipo: 'mysql',
      async correr(sql, desde) {
        await c.query('START TRANSACTION READ ONLY')
        try {
          const [filas, campos] = await c.query({ sql: 'SELECT * FROM (' + sql + ') AS _mc LIMIT ' + (MAX_FILAS_PAGINA + 1) + ' OFFSET ' + desde, rowsAsArray: true, timeout: TIEMPO_MS })
          return { columnas: (campos || []).map((f) => f.name), filas, base: desde }
        } finally { await c.query('ROLLBACK').catch(() => {}) }
      },
      tablas: "SELECT table_schema AS esquema, table_name AS tabla, table_type AS tipo FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY 2",
      columnas: (t) => ({ sql: 'SELECT column_name AS columna, column_type AS tipo FROM information_schema.columns WHERE table_schema = ? AND table_name = ? ORDER BY ordinal_position', p: t }),
      async meta(q) { const [filas, campos] = await c.query({ sql: q.sql || q, values: q.p || [], rowsAsArray: true }); return { columnas: campos.map((f) => f.name), filas } },
      cerrar: () => c.end().catch(() => {})
    }
  }
  if (tipo === 'sqlserver' || tipo === 'mssql') {
    const pool = await new mssql.ConnectionPool({ server: cx.host, port: puerto || 1433, database: cx.base, user: cx.usuario, password: cx.clave, connectionTimeout: 10000, requestTimeout: TIEMPO_MS, options: { encrypt: !!cx.ssl, trustServerCertificate: true, appName: 'MatrizContable', readOnlyIntent: true }, pool: { max: 1, min: 0 } }).connect()
    return {
      tipo: 'sqlserver',
      async correr(sql, desde) {
        const rq = pool.request(); rq.arrayRowMode = true
        const r = await rq.query(sql)
        const cols = (r.columns && r.columns[0]) ? r.columns[0].map((c) => c.name) : Object.keys((r.recordset && r.recordset.columns) || {})
        return { columnas: cols, filas: r.recordset || [], base: 0 }
      },
      tablas: "SELECT TABLE_SCHEMA AS esquema, TABLE_NAME AS tabla, TABLE_TYPE AS tipo FROM INFORMATION_SCHEMA.TABLES ORDER BY 1,2",
      columnas: (t) => ({ sql: 'SELECT COLUMN_NAME AS columna, DATA_TYPE AS tipo FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @p0 AND TABLE_NAME = @p1 ORDER BY ORDINAL_POSITION', p: t }),
      async meta(q) {
        const rq = pool.request(); (q.p || []).forEach((v, i) => rq.input('p' + i, v))
        const r = await rq.query(q.sql || q)
        const cols = Object.keys((r.recordset && r.recordset.columns) || {})
        return { columnas: cols, filas: (r.recordset || []).map((o) => cols.map((k) => o[k])) }
      },
      cerrar: () => pool.close().catch(() => {})
    }
  }
  throw new Error('Tipo de base de datos no soportado: usá postgres, mysql o sqlserver.')
}

// Recorta la respuesta para no pasar del tamaño que acepta Vercel
function pagina(resultado, desde) {
  const filas = resultado.filas || [], base = resultado.base || 0
  const salida = []
  let bytes = 200 + JSON.stringify(resultado.columnas).length
  for (let i = desde - base; i < filas.length && salida.length < MAX_FILAS_PAGINA; i++) {
    const f = filas[i].map(valorJson)
    bytes += JSON.stringify(f).length + 1
    if (bytes > MAX_BYTES && salida.length) break
    salida.push(f)
  }
  const fin = desde + salida.length
  return { columnas: resultado.columnas, filas: salida, desde, siguiente: fin < base + filas.length ? fin : null }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return }
  if (req.method !== 'POST') return responder(res, 405, { error: 'Usá POST.' })
  const t0 = Date.now()
  let con = null
  try {
    const b = await leerCuerpo(req)
    const usuario = await verificarUsuario(b.idToken)
    if (!usuario) return responder(res, 401, { error: 'Tenés que iniciar sesión en Matriz Contable para usar bases de datos.' })
    const guardadas = conexionesGuardadas()
    if (b.accion === 'conexiones') {
      const lista = Object.keys(guardadas).filter((k) => puedeUsar(guardadas[k], usuario)).map((k) => ({ alias: k, tipo: guardadas[k].tipo, base: guardadas[k].base || '' }))
      return responder(res, 200, { conexiones: lista, directa: process.env.BD_PERMITIR_DIRECTA !== '0' })
    }
    let cx
    if (b.alias) {
      cx = guardadas[b.alias]
      if (!cx || !puedeUsar(cx, usuario)) return responder(res, 403, { error: 'La conexión "' + b.alias + '" no existe o no está habilitada para ' + (usuario.email || 'este usuario') + '.' })
    } else {
      if (process.env.BD_PERMITIR_DIRECTA === '0') return responder(res, 403, { error: 'Las conexiones directas están apagadas en el servidor.' })
      cx = b.conexion || {}
      if (!cx.host || !cx.usuario) return responder(res, 400, { error: 'Faltan el servidor o el usuario de la base.' })
    }
    await revisarHost(cx.host)
    con = await abrir(cx)
    if (b.accion === 'probar') {
      await con.meta('SELECT 1 AS ok')
      return responder(res, 200, { ok: true, tipo: con.tipo, ms: Date.now() - t0 })
    }
    if (b.accion === 'tablas') {
      const r = await con.meta(con.tablas)
      return responder(res, 200, Object.assign({ ms: Date.now() - t0 }, r))
    }
    if (b.accion === 'columnas') {
      const p = String(b.tabla || '').split('.')
      const q = con.columnas(p.length > 1 ? [p[0], p.slice(1).join('.')] : [con.tipo === 'sqlserver' ? 'dbo' : (con.tipo === 'postgres' ? 'public' : cx.base), p[0]])
      const r = await con.meta(q)
      return responder(res, 200, Object.assign({ ms: Date.now() - t0 }, r))
    }
    if (b.accion === 'consulta') {
      const sql = sqlSoloLectura(b.sql)
      const desde = Math.max(0, Number(b.desde) || 0)
      const r = await con.correr(sql, desde)
      return responder(res, 200, Object.assign(pagina(r, desde), { ms: Date.now() - t0 }))
    }
    return responder(res, 400, { error: 'Acción desconocida.' })
  } catch (e) {
    const msg = String((e && e.message) || e)
    return responder(res, 400, { error: msg.replace(/password[^,;]*/gi, 'clave ***').slice(0, 500) })
  } finally {
    if (con) await con.cerrar()
  }
}

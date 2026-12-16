// Archivos de Excel que se abren con la app desde afuera ("Abrir con…" / "Compartir"
// en WhatsApp, Archivos, el correo, Drive…). iOS los copia a Documents/Inbox y abre la
// app con un enlace file://; Android la abre con un enlace content://. Aquí se leen y
// se guardan hasta que la hoja (SheetEditor) esté lista para abrirlos.
import { Linking } from 'react-native'
import * as FileSystem from 'expo-file-system'

const EXT_HOJA = /\.(xlsx|xlsm|xlsb|xls|xltx|xltm|ods|csv|numbers)$/i
let pendiente = null
const oyentes = new Set()

function nombreDe(url) {
  // En Android el nombre puede venir codificado dentro del enlace (primary%3ADownload%2FSaldos.xlsx)
  let ultimo = String(url).split('?')[0].split('/').pop() || ''
  try { ultimo = decodeURIComponent(ultimo) } catch (e) {}
  return ultimo.split(/[/:]/).pop()
}

// Si el nombre no trae extensión (pasa con los content:// de Android), se deduce del contenido
function conExtension(nombre, base64) {
  if (typeof base64 !== 'string' || !base64) throw new Error('El archivo está vacío')
  if (EXT_HOJA.test(nombre)) return nombre
  const base = (nombre && !/^\d+$/.test(nombre) ? nombre.replace(/\.[a-z0-9]{1,5}$/i, '') : '') || 'Archivo recibido'
  if (base64.startsWith('UEsDB')) return base + '.xlsx'   // ZIP: xlsx, xlsm, ods
  if (base64.startsWith('0M8R4')) return base + '.xls'    // Excel 97-2003
  return base + '.csv'
}

export function esArchivoEntrante(url) {
  return typeof url === 'string' && /^(file|content):\/\//i.test(url)
}

export async function leerArchivoEntrante(url) {
  let ruta = url
  if (/^content:/i.test(url)) {
    // Android: se copia a la caché de la app para poder leerlo
    ruta = FileSystem.cacheDirectory + 'recibido-' + Date.now()
    await FileSystem.copyAsync({ from: url, to: ruta })
  }
  const base64 = await FileSystem.readAsStringAsync(ruta, { encoding: FileSystem.EncodingType.Base64 })
  if (ruta !== url) FileSystem.deleteAsync(ruta, { idempotent: true }).catch(() => {})
  return { base64, nombre: conExtension(nombreDe(url), base64) }
}

async function recibir(url) {
  if (!esArchivoEntrante(url)) return
  try {
    pendiente = await leerArchivoEntrante(url)
    oyentes.forEach((f) => f())
  } catch (err) {
    console.log('No se pudo leer el archivo recibido:', err && err.message)
  }
}

// Se llama una vez al arrancar la app
export function escucharArchivosEntrantes() {
  Linking.getInitialURL().then(recibir).catch(() => {})
  const sub = Linking.addEventListener('url', (e) => recibir(e && e.url))
  return () => sub.remove()
}

export function hayArchivoPendiente() { return !!pendiente }
export function tomarArchivoPendiente() { const a = pendiente; pendiente = null; return a }
export function alLlegarArchivo(f) { oyentes.add(f); return () => oyentes.delete(f) }

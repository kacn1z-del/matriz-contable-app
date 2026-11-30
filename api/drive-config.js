/**
 * Dato público para el respaldo en Google Drive desde la matriz:
 * el Client ID de OAuth de Google (no es secreto).
 *
 * GET /api/drive-config → { clientId }
 *
 * Variable de Vercel: GOOGLE_DRIVE_CLIENT_ID
 */
export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  res.setHeader('Cache-Control', 'public, max-age=300')
  res.status(200).json({ clientId: process.env.GOOGLE_DRIVE_CLIENT_ID || '' })
}

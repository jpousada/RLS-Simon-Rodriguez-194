// Función de Vercel: correos de pagos al hermano.
//   tipo «aviso»: al registrar un pago (queda pendiente de verificación). Lo puede pedir quien ve el pago.
//   tipo «recibo»: al verificarlo el Tesorero o el VM. Solo administradores.
// Usa el Gmail de la Logia (gratis) con una «contraseña de aplicación» guardada en Vercel:
//   GMAIL_USER = correo de la Logia, GMAIL_APP_PASSWORD = contraseña de aplicación de 16 letras.
import nodemailer from 'nodemailer'
import { createClient } from '@supabase/supabase-js'
import { datosRecibo, htmlRecibo } from '../src/utils/recibo.js'
import { autorizacionVigente } from '../src/utils/firmas.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' })
  const usuario = process.env.GMAIL_USER
  const claveApp = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '')
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!usuario || !claveApp) return res.status(500).json({ error: 'Falta configurar el Gmail de la Logia en Vercel (GMAIL_USER y GMAIL_APP_PASSWORD).' })
  if (!url || !anon) return res.status(500).json({ error: 'Faltan las variables de Supabase en Vercel.' })

  // 1) Sesión de quien pide: todo se consulta con ella, así las reglas RLS deciden qué puede ver
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!token) return res.status(401).json({ error: 'Debe iniciar sesión' })
  const sb = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } })
  const transporte = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: usuario, pass: claveApp } })
  return procesar(req, res, { sb, token, transporte, usuario })
}

// Separado para poder probarlo sin Gmail ni Supabase reales
export async function procesar(req, res, { sb, token, transporte, usuario }) {
  const { data: u, error: eu } = await sb.auth.getUser(token)
  if (eu || !u?.user) return res.status(401).json({ error: 'Sesión vencida. Vuelva a iniciar sesión.' })
  // 2) El pago y el hermano se leen de la base (no se confía en lo que mande el navegador)
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const aviso = body.tipo === 'aviso'
  if (!aviso) {
    const { data: puede } = await sb.rpc('puede', { p_vista: 'pagos', p_nivel: 2 })
    if (puede !== true) return res.status(403).json({ error: 'Solo el Venerable Maestro, el Tesorero o quien tenga permiso para editar pagos envía recibos' })
  }
  const { data: fp } = await sb.from('pagos').select('data').eq('id', String(body.pagoId || '')).maybeSingle()
  const pago = fp?.data
  if (!pago) return res.status(404).json({ error: 'No se encontró el pago' })
  if (aviso && pago.estado !== 'pendiente') return res.status(400).json({ error: 'El pago ya fue revisado' })
  if (!aviso && pago.estado !== 'verificado') return res.status(400).json({ error: 'El pago aún no está verificado' })
  const { data: fm } = await sb.from('miembros').select('data').eq('id', pago.miembroId).maybeSingle()
  const miembro = fm?.data
  const para = (miembro?.correo || '').trim()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(para)) return res.status(400).json({ error: 'El hermano no tiene un correo válido en su ficha' })
  const { data: fa } = await sb.from('ajustes').select('data').eq('id', 'config').maybeSingle()

  // 3) Enviar
  const d = datosRecibo(pago, miembro, fa?.data)
  // Firma digital del Tesorero (menú «Firmas digitales»): va como imagen adjunta en línea en el recibo,
  // solo si el Tesorero autorizó su uso (v14) sobre la misma imagen que está cargada
  const firma = fa?.data?.firmas?.tesorero
  let autorizada = false
  if (!aviso && firma) {
    const { data: fd, error: efd } = await sb.from('firmas_doc').select('data').like('id', 'general:tesorero:%')
    autorizada = !efd && !!autorizacionVigente((fd || []).map((x) => x.data), 'tesorero', firma)
  }
  const conFirma = !aviso && autorizada && /^data:image\/(png|jpeg);base64,/.test(firma || '')
  try {
    await transporte.sendMail({
      from: `"Tesorería ${d.logia}" <${usuario}>`,
      to: para,
      replyTo: usuario,
      subject: aviso ? `Aviso de pago recibido · ${d.monto} · pendiente de verificación` : `Recibo de pago N.º ${d.numero} · ${d.monto}`,
      html: htmlRecibo(d, aviso, conFirma),
      ...(conFirma ? { attachments: [{ filename: 'firma-tesorero.png', path: firma, cid: 'firma-tesorero' }] } : {}),
      text: `${aviso ? 'Aviso de pago recibido (pendiente de verificación por el Tesorero)' : `Recibo de pago N.º ${d.numero}`}\nQ∴H∴ ${d.hermano}\nMonto: ${d.monto}${d.equivalente ? ` (${d.equivalente})` : ''}\nConcepto: ${d.concepto}\nReferencia: ${d.referencia}\nFecha del pago: ${d.fechaPago}\n\n${d.logia} · Tesorería`,
    })
    return res.status(200).json({ ok: true, para })
  } catch (e) {
    const m = /Invalid login|Username and Password not accepted|535/i.test(e?.message || '') ? 'Gmail rechazó la contraseña de aplicación. Revise GMAIL_USER y GMAIL_APP_PASSWORD en Vercel.' : 'No se pudo enviar el correo: ' + (e?.message || e)
    return res.status(502).json({ error: m })
  }
}

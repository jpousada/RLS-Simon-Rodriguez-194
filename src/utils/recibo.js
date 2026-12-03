// Recibo de pago: lo usan la página (ver e imprimir) y la función api/recibo.js (correo).
// No importa nada de Vite para que también funcione en el servidor de Vercel.
export const CONCEPTOS = {
  cuota: 'Capitación mensual',
  capitacion: 'Capitación extraordinaria',
  prestamo: 'Pago de préstamo',
  donacion: 'Donación',
  otro: 'Otro',
}
export const METODOS = {
  transferencia: 'Transferencia',
  pago_movil: 'Pago móvil',
  efectivo: 'Efectivo',
  zelle: 'Zelle',
  otro: 'Otro',
}

const n2 = (v) => Number(v || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const f = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '')

// Datos del recibo listos para mostrar
export function datosRecibo(p, miembro, config) {
  const enBs = p.moneda === 'Bs'
  return {
    numero: String(p.recibo?.numero || 0).padStart(5, '0'),
    logia: config?.logia || 'Respetable Logia Simón Rodríguez N.º 194',
    oriente: config?.oriente || '',
    tesorero: config?.tesorero || '',
    hermano: miembro?.nombre || '',
    cedula: miembro?.cedula || '',
    monto: enBs ? `Bs ${n2(p.monto)}` : `$ ${n2(p.monto)}`,
    equivalente: enBs ? `$ ${n2(p.montoUSD)} a la tasa BCV de Bs ${n2(p.tasa)} por dólar` : p.tasa ? `Bs ${n2(p.montoBs)} a la tasa BCV de Bs ${n2(p.tasa)} por dólar` : '',
    concepto: CONCEPTOS[p.concepto] || p.concepto || '',
    detalle: p.nota || p.descripcion || '',
    metodo: [METODOS[p.metodo] || p.metodo, p.bancoOrigen].filter(Boolean).join(' · '),
    referencia: p.referencia || '',
    fechaPago: f(p.fecha),
    fechaRecibo: f(p.recibo?.fecha || p.verificadoEn),
    verificadoPor: p.verificadoPor || '',
  }
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// HTML para el correo (estilos en línea, como piden los programas de correo)
// conFirma: el correo lleva adjunta (cid:firma-tesorero) la firma digital del Tesorero
export function htmlRecibo(d, aviso = false, conFirma = false) {
  const fila = (k, v) => (v ? `<tr><td style="padding:6px 10px;color:#555;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 10px;font-weight:600">${esc(v)}</td></tr>` : '')
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;border:1px solid #d8dee9;border-radius:8px;overflow:hidden">
  <div style="background:#1f3a5f;color:#fff;padding:16px 20px">
    <div style="font-size:17px;font-weight:700">${esc(d.logia)}</div>
    <div style="font-size:13px;opacity:.85">${esc(d.oriente)} · Tesorería</div>
  </div>
  <div style="padding:16px 20px">
    <div style="font-size:18px;font-weight:700;color:#1f3a5f">${aviso ? 'Aviso de pago recibido' : `Recibo de pago N.º ${esc(d.numero)}`}</div>
    <p style="margin:8px 0 14px">Q∴H∴ <b>${esc(d.hermano)}</b>: ${aviso ? 'la página registró su pago. <b>Queda pendiente de verificación por el Tesorero.</b> Cuando sea verificado le enviaremos el recibo de pago formal.' : 'la Tesorería verificó y recibió su pago. Este es su recibo de pago formal.'}</p>
    <table style="border-collapse:collapse;width:100%;font-size:14px">
      ${fila('Monto', d.monto)}${fila('Equivalente', d.equivalente)}${fila('Concepto', d.concepto)}${fila('Detalle', d.detalle)}
      ${fila('Forma de pago', d.metodo)}${fila('Referencia', d.referencia)}${fila('Fecha del pago', d.fechaPago)}${aviso ? '' : fila('Fecha del recibo', d.fechaRecibo)}${fila('Cédula', d.cedula)}
    </table>
    <p style="margin:18px 0 0">T∴A∴F∴,<br>${!aviso && conFirma ? '<img src="cid:firma-tesorero" alt="Firma del Tesorero" style="display:block;max-height:60px;max-width:200px;margin:6px 0 -4px">' : ''}${d.tesorero ? `<b>${esc(d.tesorero)}</b><br><span style="color:#555">Tesorero</span>` : '<b>La Tesorería</b>'}</p>
  </div>
  <div style="background:#f4f6f9;color:#777;font-size:12px;padding:10px 20px">Correo automático de la página de Tesorería. ${aviso ? 'Puede seguir el estado de su pago en «Mis pagos».' : 'Puede ver e imprimir este recibo en «Mis pagos».'}</div>
</div>`
}

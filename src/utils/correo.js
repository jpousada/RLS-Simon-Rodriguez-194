export function construirMailtoCredencial({
  correo,
  nombre,
  usuario,
  clave,
  motivo = 'cambio',
  logia = 'Respetable Logia Simón Rodríguez N.º 194',
}) {
  const asunto =
    motivo === 'nuevo'
      ? `Acceso a Tesorería · ${logia}`
      : `Actualización de clave en Tesorería · ${logia}`
  const cuerpo = [
    `Estimado(a) ${nombre || usuario},`,
    '',
    motivo === 'nuevo'
      ? `Se ha registrado tu acceso al sistema de Tesorería de ${logia}:`
      : `Se ha actualizado tu contraseña de acceso al sistema de Tesorería de ${logia}:`,
    `• Usuario: ${usuario}`,
    `• Correo anclado: ${correo}`,
    `• Contraseña: ${clave}`,
    '',
    'Por seguridad, resguarda esta credencial.',
    'Fraternalmente,',
    `Tesorería · ${logia}`,
  ].join('\n')

  return {
    asunto,
    cuerpo,
    mailto: `mailto:${encodeURIComponent(correo || '')}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`,
  }
}

export async function enviarCredencialCorreo(emailjsCfg, datos) {
  const info = construirMailtoCredencial(datos)
  if (!datos.correo) {
    return { enviado: false, motivo: 'sin_correo', ...info }
  }
  if (!emailjsCfg?.serviceId?.trim() || !emailjsCfg?.templateId?.trim() || !emailjsCfg?.publicKey?.trim()) {
    return { enviado: false, motivo: 'no_configurado', ...info }
  }
  try {
    const resp = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: emailjsCfg.serviceId.trim(),
        template_id: emailjsCfg.templateId.trim(),
        user_id: emailjsCfg.publicKey.trim(),
        template_params: {
          to_email: datos.correo,
          to_name: datos.nombre || datos.usuario,
          usuario: datos.usuario,
          clave: datos.clave,
          subject: info.asunto,
          message: info.cuerpo,
          logia: datos.logia || 'Respetable Logia Simón Rodríguez N.º 194',
        },
      }),
    })
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '')
      return { enviado: false, motivo: 'error', error: txt || `HTTP ${resp.status}`, ...info }
    }
    return { enviado: true, ...info }
  } catch (e) {
    return { enviado: false, motivo: 'error', error: e.message || 'Error de red', ...info }
  }
}

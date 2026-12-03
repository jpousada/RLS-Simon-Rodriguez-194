// v14: firma con conformidad. La firma de una persona solo se coloca en un documento
// cuando su dueño lo acepta. Este archivo lo usan la página y la función de correo (api/recibo.js).

// Cargos que firman (el Secretario usa la firma de «Membrete, firma y sello» de Secretaría)
export const TITULOS_FIRMA = {
  venerable: 'Venerable Maestro',
  primer_vigilante: 'Primer Vigilante',
  segundo_vigilante: 'Segundo Vigilante',
  orador: 'Orador Fiscal',
  secretario: 'Secretario',
  tesorero: 'Tesorero',
}
// Cargos cuya firma se usa en recibos, reportes, libro, estado de cuenta y «Asistencia y planchas»
// (documentos que se generan a cada rato): su dueño la autoriza UNA vez y puede retirarla.
export const CARGOS_USO_GENERAL = ['venerable', 'tesorero', 'primer_vigilante', 'segundo_vigilante']

// Huella corta de un texto (si el documento cambia después de firmado, la huella ya no coincide)
export function huella(texto) {
  const s = String(texto ?? '')
  let h1 = 0xdeadbeef ^ s.length, h2 = 0x41c6ce57 ^ s.length
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
}

// Lo que se firma en la convocatoria (1.ª página): si se edita, la firma del Secretario se anula
export function huellaConvocatoria(t) {
  const c = ['numero', 'anio', 'fechaEmision', 'tipo', 'grado', 'motivo', 'dia', 'hora', 'vestimenta', 'nota', 'texto', 'secretario']
  return huella(JSON.stringify(c.map((k) => String(t?.[k] ?? '').trim())))
}
// Lo que se firma en el registro de asistencia (acta, 2.ª página): si se cambia la lista, las firmas se anulan
export function huellaActa(t) {
  const a = t?.asistencia || {}
  const pg = a.porGrado || {}
  const grados = Object.keys(pg).sort().map((g) => [g, pg[g].convocados, [...(pg[g].asistieron || [])].sort()])
  return huella(JSON.stringify([t?.numero, t?.anio, t?.dia, t?.hora, t?.tipo, t?.grado, grados, a.total]))
}

// Identificador del registro de firma: documento + cargo + único
export const idFirma = (doc, cargo, unico) => `${doc}:${cargo}:${unico}`

// Autorización de uso general vigente: existe y fue dada sobre la MISMA imagen que hay cargada hoy
// (si alguien cambia la imagen de la firma, la autorización se cae y el dueño debe darla de nuevo)
export function autorizacionVigente(registros, cargo, imagen) {
  if (!imagen) return null
  const ultima = ultimaFirma(registros, 'general', cargo)
  return ultima && ultima.huella === huella(imagen) ? ultima : null
}

// La firma más reciente de un cargo en un documento
export function ultimaFirma(registros, doc, cargo) {
  let r = null
  for (const x of registros || []) if (x.doc === doc && x.cargo === cargo && (!r || (x.fecha || '') > (r.fecha || ''))) r = x
  return r
}

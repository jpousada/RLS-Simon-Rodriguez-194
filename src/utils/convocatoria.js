// Textos de la convocatoria (mismo formato que usa la Secretaría de la Logia)
import { MESES } from './format.js'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export const GRADO_ABREV = { Aprendiz: 'Apr∴ Mas∴', Compañero: 'Comp∴ Mas∴', Maestro: 'Maest∴ Mas∴' }
export const TIPOS = { Ordinaria: 'Ord∴', Extraordinaria: 'Ext∴' }
export const MEMBRETE_INICIAL = {
  lema: 'A∴L∴G∴D∴G∴A∴D∴U∴',
  lema2: 'S∴F∴U∴',
  nombre: 'Resp∴ Log∴ “Simón Rodríguez” Nº 194',
  linea1: 'Constituida regularmente bajo los auspicios de la',
  linea2: 'Muy Resp∴ Gran Log∴ de la República de Venezuela del R∴E∴A∴A∴',
  linea3: 'Templo Masónico. Avenida Este 3 Nro. 5 Or∴ de Caracas',
  oriente: 'Or∴ de Caracas',
  cargoFirma: 'S∴ G∴ S∴ y T∴',
  despedida: 'Con los SSig∴ PPal∴ y TToc∴ que nos son conocidos se despide,',
  firma: null,
  sello: null,
}

export function fechaLarga(iso) {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  const dia = DIAS[new Date(y, m - 1, d).getDay()]
  return `${dia} ${d} de ${MESES[m - 1]} de ${y} (e∴ v∴)`
}
export function horaBonita(h) {
  if (!h) return ''
  const [hh, mm] = h.split(':').map(Number)
  const ampm = hh >= 12 ? 'p.m.' : 'a.m.'
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${ampm}`
}
export const numeroSR = (t) => `${String(t.numero || 0).padStart(3, '0')}-${t.anio || (t.fechaEmision || '').slice(0, 4)}`

// Cuerpo por defecto, armado con los datos de la tenida
export function cuerpoConvocatoria(t) {
  return `A todos los QQ∴ HH∴ que la presente vieren, de parte del V∴ M∴ ${(t.venerable || '').toUpperCase()} de la Resp∴ Log∴ “SIMÓN RODRÍGUEZ” Nº 194, se os convoca a Ten∴ ${TIPOS[t.tipo] || t.tipo} en grado de ${GRADO_ABREV[t.grado] || t.grado}, con motivo de ${t.motivo || '…'}, en el punto geométrico por todos conocido.`
}
// Quién debe asistir según el grado de la tenida
export const gradosConvocados = (g) => (g === 'Maestro' ? ['Maestro'] : g === 'Compañero' ? ['Maestro', 'Compañero'] : ['Maestro', 'Compañero', 'Aprendiz'])

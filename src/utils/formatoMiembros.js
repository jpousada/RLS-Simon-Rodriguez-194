// Formato Excel para cargar de una vez los datos de la ficha de cada miembro:
// grado, cargo de Vigilante y fechas de iniciación, aumento de salario y exaltación.
// Se descarga ya lleno con los miembros actuales; el Tesorero lo completa y lo sube.
import { normCedula, normTexto } from './format.js'

export const CARGOS = { '': '', primer_vigilante: 'Primer Vigilante', segundo_vigilante: 'Segundo Vigilante', secretario: 'Secretario', orador: 'Orador Fiscal' }
const GRADOS = ['Aprendiz', 'Compañero', 'Maestro']
const COLUMNAS = ['Cédula', 'Nombre', 'Grado (Aprendiz / Compañero / Maestro)', 'Cargo (Primer Vigilante / Segundo Vigilante / Secretario / Orador Fiscal / vacío)', 'Fecha de iniciación (dd/mm/aaaa)', 'Fecha de aumento de salario (dd/mm/aaaa)', 'Fecha de exaltación (dd/mm/aaaa)', 'Teléfono', 'Correo']

const aDMY = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

export function generarFormato(XLSX, miembros) {
  const filas = [COLUMNAS]
  for (const m of [...miembros].filter((x) => x.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre))) {
    filas.push([m.cedula || '', m.nombre, m.grado || '', CARGOS[m.cargo || ''] || '', aDMY(m.fechaIniciacion), aDMY(m.fechaAumento), aDMY(m.fechaExaltacion), m.telefono || '', m.correo || ''])
  }
  const ws = XLSX.utils.aoa_to_sheet(filas)
  ws['!cols'] = [12, 34, 16, 20, 18, 22, 18, 16, 28].map((wch) => ({ wch }))
  const ayuda = XLSX.utils.aoa_to_sheet([
    ['Cómo llenar este formato'],
    ['1. No cambie las columnas Cédula ni Nombre: sirven para encontrar a cada hermano.'],
    ['2. Grado: escriba Aprendiz, Compañero o Maestro.'],
    ['3. Cargo: escriba Primer Vigilante, Segundo Vigilante, Secretario u Orador Fiscal solo en el hermano que lo ocupa; deje vacío en los demás.'],
    ['4. Fechas en formato día/mes/año, por ejemplo 15/03/2019. Deje vacío si no aplica (un Aprendiz no tiene aumento de salario ni exaltación).'],
    ['5. Guarde el archivo y súbalo en la página: Miembros → Subir formato de fichas.'],
    ['Las celdas vacías no borran lo que ya esté cargado en la página.'],
  ])
  ayuda['!cols'] = [{ wch: 110 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Fichas')
  XLSX.utils.book_append_sheet(wb, ayuda, 'Instrucciones')
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
}

function fechaISO(v, XLSX) {
  if (v == null || v === '') return ''
  if (typeof v === 'number') {
    const d = XLSX.SSF.parse_date_code(v)
    return d ? `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}` : null
  }
  const t = String(v).trim()
  let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/)
  if (m) {
    const y = m[3].length === 2 ? (Number(m[3]) > 40 ? '19' : '20') + m[3] : m[3]
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

// Devuelve [{ miembroId, nombre, cambios, problema }]
export function leerFormato(XLSX, buffer, miembros) {
  const wb = XLSX.read(buffer, { type: 'array' })
  const ws = wb.Sheets.Fichas || wb.Sheets[wb.SheetNames[0]]
  const filas = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }).slice(1)
  const res = []
  for (const f of filas) {
    const [ced, nombre, grado, cargo, ini, aum, exa, tel, correo] = f
    if (!String(ced).trim() && !String(nombre).trim()) continue
    const m = miembros.find((x) => String(ced).trim() && normCedula(x.cedula) === normCedula(String(ced))) || miembros.find((x) => normTexto(x.nombre) === normTexto(String(nombre)))
    const fila = { nombre: String(nombre || ced), miembroId: m?.id, cambios: {}, problema: '' }
    if (!m) { fila.problema = 'No se encontró en Miembros'; res.push(fila); continue }
    const c = fila.cambios
    const g = GRADOS.find((x) => normTexto(x) === normTexto(String(grado)))
    if (String(grado).trim()) { if (g) c.grado = g; else fila.problema = `Grado «${grado}» no válido` }
    const cg = Object.keys(CARGOS).find((k) => k && normTexto(CARGOS[k]) === normTexto(String(cargo)))
    if (String(cargo).trim()) { if (cg) c.cargo = cg; else fila.problema = `Cargo «${cargo}» no válido` }
    for (const [k, v] of [['fechaIniciacion', ini], ['fechaAumento', aum], ['fechaExaltacion', exa]]) {
      const iso = fechaISO(v, XLSX)
      if (iso === null) fila.problema = `Fecha «${v}» no válida`
      else if (iso) c[k] = iso
    }
    if (String(tel).trim()) c.telefono = String(tel).trim()
    if (String(correo).trim()) c.correo = String(correo).trim().toLowerCase()
    res.push(fila)
  }
  return res
}

// Utilidades de formato y fechas (zona local del navegador)

export function hoy() {
  const d = new Date()
  return toISO(d)
}

export function toISO(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s, n) {
  const d = parseISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

export function addMonths(s, n) {
  const d = parseISO(s)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return toISO(d)
}

export function mes(s) {
  return s.slice(0, 7)
}

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export function nombreMes(ym) {
  const [y, m] = ym.split('-').map(Number)
  return `${MESES[m - 1]} ${y}`
}

export function fecha(s) {
  if (!s) return ''
  const [y, m, d] = s.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export function fechaHora(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })
}

const fmtNum = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function num(n) {
  return fmtNum.format(Number(n) || 0)
}

export function usd(n) {
  return '$ ' + num(n)
}

export function bs(n) {
  return 'Bs ' + num(n)
}

export function money(n, moneda) {
  return moneda === 'USD' ? usd(n) : bs(n)
}

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

// Inicio de semana (lunes)
export function inicioSemana(s) {
  const d = parseISO(s)
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow)
  return toISO(d)
}

export function finDeMes(ym) {
  const [y, m] = ym.split('-').map(Number)
  return toISO(new Date(y, m, 0))
}

// Reduce una imagen a un tamaño razonable para guardarla (comprobantes)
export function leerArchivo(file, maxLado = 1100) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => {
      const data = reader.result
      if (!file.type.startsWith('image/')) {
        if (file.size > 1_500_000) return reject(new Error('El PDF es muy grande (máximo 1,5 MB). Envíe una foto o captura en su lugar.'))
        return resolve({ nombre: file.name, tipo: file.type, data })
      }
      const img = new Image()
      img.onload = () => {
        const escala = Math.min(1, maxLado / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * escala)
        c.height = Math.round(img.height * escala)
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        resolve({ nombre: file.name, tipo: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.6) })
      }
      img.onerror = () => reject(new Error('No se pudo leer la imagen'))
      img.src = data
    }
    reader.readAsDataURL(file)
  })
}

export function descargar(nombre, contenido, tipo = 'text/plain') {
  const blob = new Blob([contenido], { type: tipo })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// CSV con separador ';' y BOM para que Excel en español lo abra bien
export function aCSV(filas) {
  const esc = (v) => {
    const s = v == null ? '' : String(v)
    return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  return '﻿' + filas.map((f) => f.map(esc).join(';')).join('\r\n')
}

// Cédula sin puntos, comas, espacios ni prefijo V-/E- (ej.: "V-20.174.394" -> "20174394")
export function normCedula(c) {
  if (c == null) return ''
  let s = String(c).toUpperCase().replace(/[\s.,\-]/g, '')
  s = s.replace(/^[VE](?=\d)/, '')
  return s
}
export function normTexto(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

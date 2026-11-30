// Lee el Excel «Contabilidad SR194» (hojas mensuales + «Membresía») y arma
// los datos para la aplicación. No guarda nada: devuelve un plan que el
// Tesorero revisa antes de aplicarlo.
import { round2, uid, normCedula, normTexto } from './format.js'

const MESES_COL = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SET', 'OCT', 'NOV', 'DIC']
const MESES_NOMBRE = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 }
const MES_HOJA = { ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12 }

// Filas de una hoja, siempre empezando en la columna A (aunque la hoja empiece más a la derecha)
function filasDe(ws, XLSX) {
  if (!ws || !ws['!ref']) return []
  const r = XLSX.utils.decode_range(ws['!ref'])
  r.s.c = 0
  r.s.r = 0
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, range: r })
}

function texto(v) {
  return v == null ? '' : String(v).trim()
}
function numero(v) {
  if (v == null || v === '') return null
  if (typeof v === 'number') return v
  const n = Number(String(v).replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
function fechaDe(v, XLSX) {
  if (typeof v === 'number' && v > 30000 && v < 80000) {
    const d = XLSX.SSF.parse_date_code(v)
    return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`
  }
  if (typeof v === 'string') {
    const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  return null
}

// "Pago Móvil - Banco de Venezuela" -> { metodo: 'pago_movil', banco: 'Banco de Venezuela' }
function formaDePago(t) {
  const n = normTexto(t)
  let metodo = 'otro'
  if (n.includes('movil')) metodo = 'pago_movil'
  else if (n.includes('transfer')) metodo = 'transferencia'
  else if (n.includes('efectivo')) metodo = 'efectivo'
  else if (n.includes('zelle')) metodo = 'zelle'
  const partes = String(t || '').split(/\s[-–]\s/)
  const banco = partes.length > 1 ? partes.slice(1).join(' - ').trim() : metodo === 'efectivo' ? 'Efectivo' : String(t || '').trim() || 'Otro'
  return { metodo, banco }
}

// Respaldo por palabras clave cuando el egreso no aparece en «Resumen egresos»
function categoriaEgreso(d) {
  const n = normTexto(d)
  if (/venta de .*(dolar|\$|usd)/.test(n)) return 'divisas'
  if (/capitaci|socorro mutuo|don gratuito|\bcmi\b|glrv|gran logia/.test(n)) return 'glrv'
  if (/condominio/.test(n)) return 'condominio'
  if (/hospitalia|hospitalario/.test(n)) return 'hospitalia'
  if (/comite de damas|damas/.test(n)) return 'damas'
  if (/filantrop|viveres|jornada|plato de comida/.test(n)) return 'filantropia'
  if (/ayuda|socorro|auxilio/.test(n)) return 'ayudas'
  return 'gastos'
}

// Secciones de la hoja «Resumen egresos» -> categoría de la app
const SECCIONES = [
  [/glrv|gran logia|amortizaci/, 'glrv'],
  [/condominio/, 'condominio'],
  [/gastos|requerimientos/, 'gastos'],
  [/filantrop/, 'filantropia'],
  [/ayudas|socorros/, 'ayudas'],
  [/hospital/, 'hospitalia'],
  [/damas/, 'damas'],
  [/venta de dolares/, 'divisas'],
]
export function leerResumenEgresos(ws, XLSX) {
  const filas = filasDe(ws, XLSX)
  const lista = []
  let cat = null
  for (const f of filas) {
    const d = texto(f?.[1])
    if (!d) continue
    const c2 = f[2], c3 = f[3]
    const esEncabezado = (typeof c2 === 'string' && /bs|monto/i.test(c2)) || (c2 == null && c3 == null && SECCIONES.some(([re]) => re.test(normTexto(d))) && !/^total/i.test(d))
    if (esEncabezado) {
      const s = SECCIONES.find(([re]) => re.test(normTexto(d)))
      if (s) cat = s[1]
      continue
    }
    if (/^total/i.test(d) || !cat) continue
    lista.push({ cat, desc: normTexto(d), bs: numero(c2), usd: numero(c3) })
  }
  return lista
}
function crearClasificador(lista) {
  const usados = new Set()
  const cerca = (a, b) => a != null && b != null && Math.abs(a - b) < 0.02
  return (desc, bs, usd) => {
    const n = normTexto(desc)
    let i = lista.findIndex((x, k) => !usados.has(k) && x.desc === n && (cerca(x.bs, bs) || cerca(x.usd, usd)))
    if (i < 0) i = lista.findIndex((x, k) => !usados.has(k) && bs && cerca(x.bs, bs))
    if (i < 0) i = lista.findIndex((x, k) => !usados.has(k) && x.desc === n)
    if (i < 0) return null
    usados.add(i)
    return lista[i].cat
  }
}
function categoriaIngreso(d) {
  const n = normTexto(d)
  if (/tronco|beneficen/.test(n)) return 'tronco'
  if (/donaci|aporte/.test(n)) return 'donacion'
  if (/evento|rifa|venta|agape/.test(n)) return 'evento'
  return 'otros'
}
function conceptoPago(d) {
  const n = normTexto(d)
  if (/capitaci|periodos pasados|deuda/.test(n)) return 'cuota'
  if (/prestamo/.test(n)) return 'prestamo'
  if (/donaci|aporte/.test(n)) return 'donacion'
  return 'otro'
}

// Igual, o con una letra de diferencia en palabras largas (Bryan/Bryans, Henry/Henrry, Velázquez/Velásquez)
function parecido(a, b) {
  if (a === b) return true
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0, j = 0, dif = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++dif > 1) return false
    if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else { i++; j++ }
  }
  return dif + (a.length - i) + (b.length - j) <= 1
}

// Busca "QH Nombre Apellido" en la descripción y lo asocia a un miembro
function crearBuscador(miembros) {
  const fichas = miembros.map((m) => ({ m, nom: normTexto(m.nombres).split(' '), ape: normTexto(m.apellidos).split(' ') }))
  return (desc) => {
    const r = String(desc || '').match(/\bQ\.?\s?H\.?[:.∴\s]+([A-Za-zÁÉÍÓÚÑáéíóúñü]+(?:\s+(?:de\s+)?[A-Za-zÁÉÍÓÚÑáéíóúñü]+){0,3})/)
    if (!r) return null
    const tokens = normTexto(r[1]).split(' ').filter((t) => t.length > 1 && t !== 'de')
    const en = (lista, t) => lista.some((x) => parecido(x, t))
    const hits = fichas.filter((f) => tokens.some((t) => en(f.nom, t)) && tokens.some((t) => en(f.ape, t)))
    if (hits.length === 1) return hits[0].m
    // Solo nombres de pila (ej.: "QH Luis Gerardo"): vale si coinciden todos y hay un único miembro
    if (!hits.length && tokens.length >= 2) {
      const porNombre = fichas.filter((f) => tokens.every((t) => en(f.nom, t)))
      if (porNombre.length === 1) return porNombre[0].m
    }
    // Desempate: nombre y apellido deben ser los dos primeros tokens
    const exactos = hits.filter((f) => en(f.nom, tokens[0]) && en(f.ape, tokens[1]))
    return exactos.length === 1 ? exactos[0].m : null
  }
}

function leerMembresia(ws, XLSX, anio) {
  const filas = filasDe(ws, XLSX)
  const iEnc = filas.findIndex((f) => f && normTexto(f[0]) === 'apellidos')
  if (iEnc < 0) throw new Error('No encontré la tabla en la hoja «Membresía» (columna «Apellidos»).')
  const enc = filas[iEnc].map((c) => normTexto(c))
  const col = (nombre) => enc.findIndex((c) => c.startsWith(nombre))
  const cApe = 0, cNom = col('nombres'), cCed = col('cedula'), cDeuda = col('deuda')
  const cCorreo = enc.findIndex((c) => c.includes('correo') || c.includes('email'))
  const cTel = enc.findIndex((c) => c.includes('telef'))
  const cGrados = [1, 2, 3].map((k) => cCed + k) // Ap∴ M∴, C∴ M∴, M∴ M∴
  const cMes = MESES_COL.map((m) => enc.findIndex((c) => c.toUpperCase() === m || c.toUpperCase().startsWith(m)))
  const miembros = []
  for (const f of filas.slice(iEnc + 1)) {
    if (!f || !texto(f[cApe]) || !texto(f[cNom])) continue
    const apellidos = texto(f[cApe]).replace(/\s+/g, ' ')
    const nombres = texto(f[cNom]).replace(/\s+/g, ' ')
    const grado = ['Aprendiz', 'Compañero', 'Maestro'][cGrados.findIndex((c) => texto(f[c]).toUpperCase() === 'X')] || ''
    const historial = {}
    let activo = true
    let notaEstado = ''
    let primerMes = null
    cMes.forEach((c, i) => {
      if (c < 0) return
      const v = f[c]
      const ym = `${anio}-${String(i + 1).padStart(2, '0')}`
      if (v == null || texto(v) === '') return
      if (!primerMes) primerMes = ym
      const n = numero(v)
      if (n != null) historial[ym] = { debe: n }
      else if (/plomo/i.test(texto(v))) historial[ym] = { debe: 0 }
      else { activo = false; notaEstado = `${texto(v)} (${ym})` }
    })
    let ced = f[cCed]
    if (typeof ced === 'number') ced = String(Math.round(ced))
    miembros.push({
      id: uid(),
      apellidos, nombres,
      nombre: `${nombres} ${apellidos}`,
      cedula: normCedula(ced),
      grado,
      correo: cCorreo >= 0 ? texto(f[cCorreo]).toLowerCase() : '',
      telefono: cTel >= 0 ? texto(f[cTel]) : '',
      fechaIngreso: primerMes ? primerMes + '-01' : '',
      deudaAnterior: numero(f[cDeuda]) || 0,
      historial,
      cuotaPersonal: '',
      activo,
      habilitado: activo,
      notaEstado,
    })
  }
  return miembros
}

function mesDeHoja(nombre, filas) {
  const m = nombre.toUpperCase().match(/\b(ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|SET|OCT|NOV|DIC)\w*\s+(\d{4})/)
  if (m) return { anio: Number(m[2]), mes: MES_HOJA[m[1]] }
  for (const f of filas.slice(0, 3)) {
    const t = normTexto(f?.[0])
    const r = t.match(/(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(\d{4})/)
    if (r) return { anio: Number(r[2]), mes: MESES_NOMBRE[r[1]] }
  }
  return null
}

export async function leerExcel(buffer) {
  const modXLSX = await import('xlsx')
  const XLSX = modXLSX.SSF ? modXLSX : modXLSX.default
  const wb = XLSX.read(buffer, { type: 'array' })
  const avisos = []
  const hojaMem = wb.SheetNames.find((n) => normTexto(n).startsWith('membres'))
  if (!hojaMem) throw new Error('El archivo no tiene la hoja «Membresía».')

  // Hojas mensuales de contabilidad, en orden cronológico
  const hojas = wb.SheetNames.map((n) => {
    const filas = filasDe(wb.Sheets[n], XLSX)
    const esCont = normTexto(n).startsWith('contab') || normTexto(n).startsWith('contabl')
    return esCont ? { n, filas, per: mesDeHoja(n, filas) } : null
  }).filter((h) => h && h.per).sort((a, b) => a.per.anio - b.per.anio || a.per.mes - b.per.mes)
  if (!hojas.length) throw new Error('No encontré hojas mensuales «Contabilidad MES AÑO».')

  const anioMem = hojas.some((h) => h.per.anio === 2026) ? Math.max(...hojas.map((h) => h.per.anio)) : new Date().getFullYear()
  const miembros = leerMembresia(wb.Sheets[hojaMem], XLSX, anioMem)
  const buscar = crearBuscador(miembros)
  const hojaEg = wb.SheetNames.find((n) => normTexto(n).startsWith('resumen egresos'))
  const clasificar = hojaEg ? crearClasificador(leerResumenEgresos(wb.Sheets[hojaEg], XLSX)) : () => null
  let clasificados = 0
  let orden = 0

  const pagos = []
  const ingresos = []
  const egresos = []
  const tasasPorDia = {}
  let saldoFinalBs = null
  let saldoFinalUSD = null
  let corte = null
  const sinMiembro = []

  for (const h of hojas) {
    const iEnc = h.filas.findIndex((f) => f && normTexto(f[0]).startsWith('fecha'))
    if (iEnc < 0) { avisos.push(`La hoja «${h.n}» no tiene la fila de encabezados (FECHA…). Se omitió.`); continue }
    let filasHoja = 0
    let ultimaFecha = null
    for (const f of h.filas.slice(iEnc + 2)) {
      if (!f) continue
      let fecha = fechaDe(f[0], XLSX)
      // Fila sin fecha pero con forma de pago y montos: se toma la fecha de la fila anterior
      if (!fecha && ultimaFecha && texto(f[2]) && [4, 5, 6, 7].some((k) => numero(f[k]))) {
        fecha = ultimaFecha
        avisos.push(`Hoja «${h.n}»: una fila sin fecha (ref. ${texto(f[3]) || '—'}) se registró con fecha ${fecha.split('-').reverse().join('/')}.`)
      }
      if (!fecha) continue
      ultimaFecha = fecha
      const desc = texto(f[1]).replace(/\s+/g, ' ')
      const forma = texto(f[2])
      const ref = texto(f[3]).replace(/^(REF|Ref|ref)\.?\s*/, '')
      const inBs = numero(f[4]), inUsd = numero(f[5]), egBs = numero(f[6]), egUsd = numero(f[7])
      if (numero(f[8]) != null) saldoFinalBs = numero(f[8])
      if (numero(f[9]) != null) saldoFinalUSD = numero(f[9])
      const hayIn = !!(inBs || inUsd)
      const hayEg = !!(egBs || egUsd)
      if (!hayIn && !hayEg) continue
      const ventaDivisas = hayIn && hayEg && /venta de/i.test(desc)
      // Una fila puede traer ingreso y egreso a la vez (p. ej. venta de dólares: entra Bs y sale efectivo USD)
      const partes = []
      if (hayIn) partes.push(['ingreso', inBs, inUsd])
      if (hayEg) partes.push(['egreso', egBs, egUsd])
      for (const [tipo, bs, usd] of partes) {
        // Si hay monto en Bs el movimiento fue en Bs; si solo hay USD fue en efectivo en dólares
        const moneda = bs ? 'Bs' : 'USD'
        const monto = bs ? round2(bs) : round2(usd)
        const tasa = bs && usd ? round2(bs / usd) : null
        if (tasa) (tasasPorDia[fecha] ||= []).push(tasa)
        let descripcion = desc
        if (ventaDivisas) descripcion = tipo === 'ingreso' ? `${desc} (Bs recibidos)` : `${desc} (salida de efectivo en dólares)`
        const base = { id: uid(), orden: ++orden, fecha, moneda, monto, tasa, montoBs: bs ? round2(bs) : null, montoUSD: usd ? round2(usd) : null, referencia: ref, descripcion }
        if (tipo === 'ingreso') {
          const m = ventaDivisas ? null : buscar(desc)
          if (m) {
            const { metodo, banco } = formaDePago(forma)
            pagos.push({ ...base, miembroId: m.id, concepto: conceptoPago(desc), metodo, bancoOrigen: banco, nota: desc, forma })
          } else {
            if (/\bQ\.?\s?H\b/.test(desc)) sinMiembro.push(desc)
            base.forma = forma
            ingresos.push({ ...base, categoria: ventaDivisas ? 'divisas' : categoriaIngreso(desc) })
          }
        } else {
          const cat = ventaDivisas ? 'divisas' : clasificar(desc, bs, usd)
          if (cat && !ventaDivisas) clasificados++
          egresos.push({ ...base, categoria: cat || categoriaEgreso(desc), beneficiario: '', forma })
        }
      }
      filasHoja++
      if (!corte || fecha > corte) corte = fecha
    }
    if (!filasHoja) avisos.push(`La hoja «${h.n}» no tiene movimientos.`)
  }

  // Tasa de cada día = mediana de las tasas implícitas (Bs ÷ USD) de ese día
  const tasas = Object.entries(tasasPorDia).map(([fecha, vs]) => {
    vs.sort((a, b) => a - b)
    return { fecha, valor: vs[Math.floor(vs.length / 2)], fuente: 'Excel (tasa BCV del día)' }
  }).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const tasaCercana = (fecha) => {
    let t = null
    for (const x of tasas) { if (x.fecha <= fecha) t = x.valor; else break }
    return t || tasas[0]?.valor || 1
  }
  // Completa equivalentes faltantes con la tasa del día más cercano anterior
  for (const r of [...pagos, ...ingresos, ...egresos]) {
    if (!r.tasa) r.tasa = tasaCercana(r.fecha)
    if (r.montoBs == null) r.montoBs = round2(r.monto * r.tasa)
    if (r.montoUSD == null) r.montoUSD = round2(r.monto / r.tasa)
  }
  if (hojaEg) avisos.push(`${clasificados} de ${egresos.filter((e) => e.categoria !== 'divisas').length} egresos se clasificaron con la hoja «Resumen egresos»; el resto por palabras clave.`)
  if (sinMiembro.length) avisos.push(`${sinMiembro.length} ingreso(s) mencionan a un QH que no se pudo identificar con certeza; quedaron como «otros ingresos».`)
  const sinCedula = miembros.filter((m) => !m.cedula).length
  if (sinCedula) avisos.push(`${sinCedula} miembro(s) no tienen cédula en el Excel: complétela para que puedan registrarse.`)
  const sinCorreo = miembros.filter((m) => !m.correo).length
  if (sinCorreo) avisos.push(`${sinCorreo} miembro(s) no tienen correo. La lista blanca exige cédula y correo: agréguelos en «Miembros».`)

  const inicio = hojas[0] ? `${hojas[0].per.anio}-${String(hojas[0].per.mes).padStart(2, '0')}-01` : corte
  return {
    miembros, pagos, ingresos, egresos, tasas, avisos, sinMiembro,
    cuota: 15,
    inicioCobro: `${anioMem}-01`,
    inicio,
    corte,
    saldoFinalBs, saldoFinalUSD,
    hojas: hojas.map((h) => h.n),
  }
}

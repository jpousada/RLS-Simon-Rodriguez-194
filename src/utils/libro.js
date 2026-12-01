// Cálculos para las vistas tipo «hoja del Excel» (libro mensual, resúmenes)
import { round2, finDeMes, addMonths, MESES, hoy, mes } from './format'

// Meses que tienen movimientos (o el actual), de más antiguo a más reciente
export function mesesDelLibro(db) {
  const fechas = [...db.pagos, ...db.ingresos, ...db.egresos].map((x) => x.fecha).filter(Boolean).sort()
  const ini = fechas[0] ? mes(fechas[0]) : mes(hoy())
  const fin = mes(hoy()) > (fechas.at(-1) ? mes(fechas.at(-1)) : '') ? mes(hoy()) : mes(fechas.at(-1))
  const r = []
  for (let ym = ini; ym <= fin; ym = addMonths(ym + '-01', 1).slice(0, 7)) r.push(ym)
  // Si hay hermanos que ya pagaron el mes siguiente, su hoja aparece desde ya (aunque el mes no haya empezado)
  const sig = addMonths(fin + '-01', 1).slice(0, 7)
  if (pagadosPorAdelantado(db, sig).filas.length) r.push(sig)
  return r
}

export function etiquetaMes(ym) {
  const [y, m] = ym.split('-').map(Number)
  return `${MESES[m - 1].slice(0, 3).toUpperCase()} ${y}`
}

// Columnas como en el Excel: Bs solo si el movimiento fue en Bs; USD = equivalencia (o el monto si fue en efectivo USD)
function columnas(m) {
  return { bs: m.moneda === 'Bs' ? m.monto : null, usd: m.montoUSD }
}

export function saldosAl(db, fecha) {
  let bs = 0, usd = 0
  for (const c of db.cuentas) {
    const s = db.saldoCuenta(c.id, fecha)
    if (c.moneda === 'Bs') bs += s
    else usd += s
  }
  return { bs: round2(bs), usd: round2(usd) }
}

export function libroDelMes(db, ym) {
  const desde = ym + '-01'
  const hasta = finDeMes(ym)
  const ant = saldosAl(db, addMonths(desde, 0).slice(0, 8) + '00')
  let sBs = ant.bs, sUsd = ant.usd
  const monedaCuenta = Object.fromEntries(db.cuentas.map((c) => [c.id, c.moneda]))
  const filas = db.movimientos(desde, hasta).map((m) => {
    const c = columnas(m)
    const signo = m.tipo === 'ingreso' ? 1 : -1
    if (monedaCuenta[m.cuentaId] === 'USD') sUsd = round2(sUsd + signo * m.montoUSD)
    else sBs = round2(sBs + signo * m.montoBs)
    if (m.saldoInicial) return { ...m, inBs: null, inUsd: null, egBs: null, egUsd: null, saldoBs: sBs, saldoUsd: sUsd, forma: '', descripcion: `${m.descripcion}: ${m.moneda === 'USD' ? '$ ' : 'Bs '}${m.monto.toLocaleString('es-VE', { minimumFractionDigits: 2 })}` }
    return { ...m, inBs: m.tipo === 'ingreso' ? c.bs : null, inUsd: m.tipo === 'ingreso' ? c.usd : null, egBs: m.tipo === 'egreso' ? c.bs : null, egUsd: m.tipo === 'egreso' ? c.usd : null, saldoBs: sBs, saldoUsd: sUsd }
  })
  const sum = (k) => round2(filas.reduce((s, f) => s + (f[k] || 0), 0))
  const total = { inBs: sum('inBs'), inUsd: sum('inUsd'), egBs: sum('egBs'), egUsd: sum('egUsd') }
  const capit = filas.filter((f) => f.origen === 'pago' && f.concepto === 'cuota')
  return {
    filas, total, saldoInicial: ant, saldoFinal: { bs: sBs, usd: sUsd },
    capitaciones: { bs: round2(capit.reduce((s, f) => s + (f.inBs || 0), 0)), usd: round2(capit.reduce((s, f) => s + (f.inUsd || 0), 0)) },
  }
}

export function resumenMensual(db) {
  return mesesDelLibro(db).map((ym) => {
    const l = libroDelMes(db, ym)
    return { ym, ...l.total, capBs: l.capitaciones.bs, capUsd: l.capitaciones.usd }
  })
}

// Pagos registrados en meses anteriores que dicen cubrir este mes (p. ej. «noviembre y diciembre de 2026»).
// Se muestran en la hoja del mes con la descripción tal cual; no suman al saldo porque el dinero entró el mes en que se pagó.
export function pagadosPorAdelantado(db, ym) {
  const [y, m] = ym.split('-').map(Number)
  const nombre = MESES[m - 1]
  const desde = addMonths(ym + '-01', -6)
  const hasta = addMonths(ym + '-01', 0).slice(0, 8) + '00'
  const filas = db.movimientos(desde, hasta)
    .filter((x) => x.tipo === 'ingreso' && !x.saldoInicial)
    .filter((x) => {
      const t = (x.descripcion || '').toLowerCase()
      if (!t.includes(nombre)) return false
      const anios = t.match(/\b20\d\d\b/g)
      return !anios || anios.includes(String(y))
    })
    .map((x) => {
      const mi = x.miembroId ? db.miembros.find((z) => z.id === x.miembroId) : null
      return { ...x, correspondeUsd: x.concepto === 'cuota' && mi ? Math.min(db.cuotaDe(mi), x.montoUSD || 0) : null }
    })
  return {
    filas,
    total: { usd: round2(filas.reduce((s, f) => s + (f.montoUSD || 0), 0)), corresponde: round2(filas.reduce((s, f) => s + (f.correspondeUsd || 0), 0)) },
  }
}

// Datos de ejemplo para probar la aplicación. Nombres y montos son ficticios.
import { hoy, addDays, addMonths, mes, round2 } from './format'

export async function cargarDemo(db) {
  const h = hoy()
  const inicio = addMonths(h, -3).slice(0, 7)
  db.$patch({
    config: { ...db.config, tesorero: 'Carlos Méndez', venerable: 'Luis Herrera', cuotaGeneral: 10, diaVencimiento: 10, inicioCobro: inicio },
  })
  // Tasas ficticias de los últimos 130 días
  db.tasas = []
  for (let i = 130; i >= 0; i--) {
    const f = addDays(h, -i)
    db.tasas.push({ fecha: f, valor: round2(200 + (130 - i) * 0.45 + Math.sin(i) * 0.8), fuente: 'Ejemplo' })
  }
  db.cuentas = [
    { id: 'caja-usd', nombre: 'Caja en dólares', banco: 'Efectivo', moneda: 'USD' },
    { id: 'bdv', nombre: 'Cuenta corriente BDV', banco: 'Banco de Venezuela', moneda: 'Bs' },
    { id: 'banesco', nombre: 'Cuenta Banesco', banco: 'Banesco', moneda: 'Bs' },
  ]
  const nombres = [
    ['Carlos Méndez', 'V-10.111.222', 'Maestro'], ['Luis Herrera', 'V-8.333.444', 'Maestro'], ['José Pérez', 'V-15.555.666', 'Compañero'],
    ['Andrés Rojas', 'V-12.777.888', 'Maestro'], ['Miguel Torres', 'V-18.999.000', 'Aprendiz'], ['Rafael Díaz', 'V-14.121.314', 'Maestro'],
    ['Pedro Salazar', 'V-16.151.617', 'Compañero'], ['Jorge Castillo', 'V-11.181.920', 'Maestro'],
  ]
  db.miembros = nombres.map(([nombre, cedula, grado], i) => ({
    id: 'm' + (i + 1), nombre, cedula, grado, telefono: '0414-000000' + i, correo: '', fechaIngreso: '2020-01-15', cuotaPersonal: '', activo: true,
  }))
  db.usuarios = []
  db.pagos = []
  db.ingresos = []
  db.egresos = []
  db.prestamos = []
  db.mesesCerrados = []
  db.auditoria = []
  await db.crearUsuario({ usuario: 'tesorero', clave: '1234', rol: 'tesorero', miembroId: 'm1', nombre: 'Carlos Méndez' })
  await db.crearUsuario({ usuario: 'venerable', clave: '1234', rol: 'venerable', miembroId: 'm2', nombre: 'Luis Herrera' })
  await db.crearUsuario({ usuario: 'jperez', clave: '1234', rol: 'miembro', miembroId: 'm3', nombre: 'José Pérez' })

  // Pagos de cuotas: algunos al día, otros atrasados
  let ref = 1000
  const pagosPorMiembro = { m1: 4, m2: 4, m3: 2, m4: 3, m5: 1, m6: 4, m7: 0, m8: 3 }
  for (const [mid, n] of Object.entries(pagosPorMiembro)) {
    for (let k = 0; k < n; k++) {
      const f = addDays(addMonths(inicio + '-05', k), Number(mid.slice(1)) % 5)
      if (f > h) continue
      const enBs = k % 2 === 0
      const t = db.tasaDe(f).valor
      const p = db.registrarPago({
        miembroId: mid, fecha: f, moneda: enBs ? 'Bs' : 'USD', monto: enBs ? round2(10 * t) : 10,
        bancoOrigen: enBs ? 'Banesco' : 'Efectivo', cuentaId: enBs ? 'banesco' : 'caja-usd', metodo: enBs ? 'pago_movil' : 'efectivo',
        referencia: enBs ? String(++ref) : '', concepto: 'cuota', nota: '',
      })
      db.verificarPago(p.id)
    }
  }
  // Un pago pendiente de verificar
  db.registrarPago({ miembroId: 'm7', fecha: h, moneda: 'Bs', monto: round2(10 * db.tasaDe(h).valor), bancoOrigen: 'Mercantil', cuentaId: 'bdv', metodo: 'transferencia', referencia: '998877', concepto: 'cuota', nota: 'Cuota de este mes' })

  // Otros ingresos y egresos
  const m1 = addMonths(inicio + '-01', 1)
  db.registrarIngreso({ fecha: addDays(m1, 12), monto: 35, moneda: 'USD', categoria: 'tronco', descripcion: 'Tronco de beneficencia tenida', cuentaId: 'caja-usd' })
  db.registrarEgreso({ fecha: addDays(m1, 3), monto: round2(25 * db.tasaDe(addDays(m1, 3)).valor), moneda: 'Bs', categoria: 'condominio', beneficiario: 'Inmobiliaria del Templo', descripcion: 'Alquiler del templo', cuentaId: 'banesco' }, true)
  db.registrarEgreso({ fecha: addDays(m1, 20), monto: 15, moneda: 'USD', categoria: 'glrv', beneficiario: 'Gran Logia', descripcion: 'Capitación trimestral', cuentaId: 'caja-usd' }, true)
  db.registrarEgreso({ fecha: addDays(h, -2), monto: 8, moneda: 'USD', categoria: 'gastos', beneficiario: 'Ferretería', descripcion: 'Materiales de mantenimiento', cuentaId: 'caja-usd' })

  // Préstamo aprobado con una cuota vencida y uno solicitado
  const pr = db.solicitarPrestamo({ miembroId: 'm4', monto: 60, motivo: 'Gastos médicos', nCuotas: 4, frecuencia: 'mensual' })
  const fi = addMonths(h, -2)
  db.aprobarPrestamo(pr.id, { interes: 0, garantia: 'Ninguna', fiador: 'Rafael Díaz', fechaInicio: fi, nCuotas: 4, frecuencia: 'mensual', cuentaId: 'caja-usd', registrarDesembolso: true, fechaDesembolso: addDays(fi, -5) })
  const pp = db.registrarPago({ miembroId: 'm4', fecha: addDays(fi, 1), moneda: 'USD', monto: 15, bancoOrigen: 'Efectivo', cuentaId: 'caja-usd', metodo: 'efectivo', referencia: '', concepto: 'prestamo', prestamoId: pr.id })
  db.verificarPago(pp.id)
  db.solicitarPrestamo({ miembroId: 'm3', monto: 40, motivo: 'Reparación de vehículo', nCuotas: 8, frecuencia: 'quincenal' })
  db.guardar()
}

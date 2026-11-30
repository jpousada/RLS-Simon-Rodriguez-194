// Almacén central de datos de la tesorería.
// Versión 1: guarda todo en el navegador (localStorage). Para varios usuarios
// en distintos dispositivos se debe conectar a un servidor (ver README).
import { defineStore } from 'pinia'
import { hoy, uid, round2, mes, addDays, addMonths, finDeMes } from '../utils/format'

const CLAVE = 'tesoreria-srod194-v1'

export const CONCEPTOS = {
  cuota: 'Cuota mensual',
  capitacion: 'Capitación',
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
export const CAT_EGRESO = {
  alquiler: 'Alquiler',
  servicios: 'Servicios',
  beneficencia: 'Beneficencia',
  eventos: 'Eventos',
  capitacion: 'Capitación a la institución',
  prestamo: 'Desembolso de préstamo',
  otros: 'Otros',
}
export const CAT_INGRESO = {
  donacion: 'Donación',
  evento: 'Evento / actividad',
  tronco: 'Tronco de beneficencia',
  intereses: 'Intereses bancarios',
  otros: 'Otros',
}
export const BANCOS = [
  'Banco de Venezuela', 'Banesco', 'Mercantil', 'Provincial (BBVA)', 'Bancaribe', 'Banco Nacional de Crédito (BNC)',
  'Banco Exterior', 'Banco del Tesoro', 'Bicentenario', 'Banplus', 'Banco Plaza', 'Banco Activo', 'Venezolano de Crédito',
  'Sofitasa', 'Bancamiga', '100% Banco', 'Banfanb', 'Mi Banco', 'Banco Caroní', 'Banco Fondo Común (BFC)',
  'Zelle / banco en EE. UU.', 'Efectivo', 'Otro',
]
export const FRECUENCIAS = { semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual' }
export const ROLES = { tesorero: 'Tesorero (administrador)', miembro: 'Miembro', auditor: 'Auditor (solo lectura)' }

async function hash(texto) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('srod194:' + texto))
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    let h = 5381
    for (const c of 'srod194:' + texto) h = ((h << 5) + h + c.charCodeAt(0)) | 0
    return 'x' + (h >>> 0).toString(16)
  }
}

function estadoInicial() {
  return {
    version: 1,
    config: {
      logia: 'Respetable Logia Simón Rodríguez N.º 194',
      oriente: 'Or∴ de Caracas',
      tesorero: '',
      venerable: '',
      cuotaGeneral: 10,
      diaVencimiento: 10,
      inicioCobro: mes(hoy()) ,
    },
    usuarios: [],
    miembros: [],
    tasas: [],
    cuentas: [
      { id: 'caja-usd', nombre: 'Caja en dólares', banco: 'Efectivo', moneda: 'USD' },
      { id: 'caja-bs', nombre: 'Caja en bolívares', banco: 'Efectivo', moneda: 'Bs' },
    ],
    pagos: [],
    ingresos: [],
    egresos: [],
    prestamos: [],
    mesesCerrados: [],
    auditoria: [],
  }
}

function cargar() {
  try {
    const raw = localStorage.getItem(CLAVE)
    if (raw) return { ...estadoInicial(), ...JSON.parse(raw) }
  } catch { /* sin almacenamiento disponible */ }
  return estadoInicial()
}

export const useDb = defineStore('db', {
  state: () => ({ ...cargar(), sesion: null }),

  getters: {
    usuario(s) {
      return s.usuarios.find((u) => u.id === s.sesion) || null
    },
    rol() {
      return this.usuario?.rol || null
    },
    esTesorero() {
      return this.rol === 'tesorero'
    },
    puedeVer() {
      return this.rol === 'tesorero' || this.rol === 'auditor'
    },
    miembroActual() {
      return this.miembros.find((m) => m.id === this.usuario?.miembroId) || null
    },
    tasaHoy() {
      return this.tasaDe(hoy())
    },
    tasasOrdenadas(s) {
      return [...s.tasas].sort((a, b) => b.fecha.localeCompare(a.fecha))
    },
  },

  actions: {
    guardar() {
      const { sesion, ...datos } = this.$state
      try {
        localStorage.setItem(CLAVE, JSON.stringify(datos))
      } catch (e) {
        alert('No se pudo guardar: el almacenamiento del navegador está lleno. Descargue un respaldo y elimine comprobantes antiguos.')
        throw e
      }
    },
    log(accion, detalle = '') {
      this.auditoria.unshift({ id: uid(), fecha: new Date().toISOString(), usuario: this.usuario?.usuario || 'sistema', accion, detalle })
      if (this.auditoria.length > 3000) this.auditoria.length = 3000
    },
    commit(accion, detalle) {
      this.log(accion, detalle)
      this.guardar()
    },

    // ---------- Sesión y usuarios ----------
    necesitaConfiguracion() {
      return this.usuarios.length === 0
    },
    async crearUsuario({ usuario, clave, rol, miembroId = null, nombre = '' }) {
      usuario = usuario.trim().toLowerCase()
      if (!usuario || !clave) throw new Error('Usuario y contraseña son obligatorios')
      if (this.usuarios.some((u) => u.usuario === usuario)) throw new Error('Ese nombre de usuario ya existe')
      const u = { id: uid(), usuario, nombre, rol, miembroId, claveHash: await hash(clave), activo: true }
      this.usuarios.push(u)
      this.commit('Crear usuario', `${usuario} (${ROLES[rol]})`)
      return u
    },
    async cambiarClave(id, clave) {
      const u = this.usuarios.find((x) => x.id === id)
      u.claveHash = await hash(clave)
      this.commit('Cambiar contraseña', u.usuario)
    },
    async entrar(usuario, clave) {
      const u = this.usuarios.find((x) => x.usuario === usuario.trim().toLowerCase() && x.activo)
      if (!u || u.claveHash !== (await hash(clave))) throw new Error('Usuario o contraseña incorrectos')
      this.sesion = u.id
      sessionStorage.setItem(CLAVE + '-sesion', u.id)
      this.log('Inicio de sesión')
      this.guardar()
    },
    restaurarSesion() {
      try {
        const id = sessionStorage.getItem(CLAVE + '-sesion')
        if (id && this.usuarios.some((u) => u.id === id)) this.sesion = id
      } catch { /* nada */ }
    },
    salir() {
      this.sesion = null
      try { sessionStorage.removeItem(CLAVE + '-sesion') } catch { /* nada */ }
    },
    eliminarUsuario(id) {
      const u = this.usuarios.find((x) => x.id === id)
      this.usuarios = this.usuarios.filter((x) => x.id !== id)
      this.commit('Eliminar usuario', u?.usuario)
    },

    // ---------- Configuración ----------
    guardarConfig(cfg) {
      this.config = { ...this.config, ...cfg }
      this.commit('Actualizar configuración')
    },

    // ---------- Miembros ----------
    guardarMiembro(m) {
      if (m.id) {
        const i = this.miembros.findIndex((x) => x.id === m.id)
        this.miembros[i] = { ...m }
        this.commit('Editar miembro', m.nombre)
      } else {
        m = { ...m, id: uid() }
        this.miembros.push(m)
        this.commit('Agregar miembro', m.nombre)
      }
      return m
    },
    nombreMiembro(id) {
      return this.miembros.find((m) => m.id === id)?.nombre || '—'
    },
    cuotaDe(m) {
      return m.cuotaPersonal != null && m.cuotaPersonal !== '' ? Number(m.cuotaPersonal) : Number(this.config.cuotaGeneral)
    },

    // ---------- Tasas ----------
    tasaDe(fecha) {
      return this.tasas.find((t) => t.fecha === fecha) || null
    },
    guardarTasa({ fecha, valor, fuente }) {
      valor = Number(valor)
      if (!(valor > 0)) throw new Error('La tasa debe ser mayor que cero')
      const t = this.tasaDe(fecha)
      if (t) {
        t.valor = valor
        t.fuente = fuente
      } else this.tasas.push({ fecha, valor, fuente })
      this.commit('Registrar tasa', `${fecha}: ${valor} Bs/USD (${fuente})`)
    },
    eliminarTasa(fecha) {
      this.tasas = this.tasas.filter((t) => t.fecha !== fecha)
      this.commit('Eliminar tasa', fecha)
    },
    // Calcula los equivalentes y congela la tasa del día del movimiento
    convertir(monto, moneda, fecha) {
      const t = this.tasaDe(fecha)
      if (!t) throw new Error(`No hay tasa registrada para el ${fecha.split('-').reverse().join('/')}. El tesorero debe cargarla antes de registrar el movimiento.`)
      monto = Number(monto)
      if (!(monto > 0)) throw new Error('El monto debe ser mayor que cero')
      const montoUSD = moneda === 'USD' ? monto : round2(monto / t.valor)
      const montoBs = moneda === 'Bs' ? monto : round2(monto * t.valor)
      return { tasa: t.valor, montoUSD, montoBs }
    },

    mesCerrado(fecha) {
      return this.mesesCerrados.includes(mes(fecha))
    },
    exigirAbierto(fecha) {
      if (this.mesCerrado(fecha)) throw new Error(`El mes ${mes(fecha)} está cerrado. No se pueden registrar ni modificar movimientos de ese periodo.`)
    },

    // ---------- Pagos de miembros ----------
    registrarPago(p) {
      this.exigirAbierto(p.fecha)
      if (!p.miembroId) throw new Error('Seleccione el miembro')
      if (!p.referencia?.trim() && p.metodo !== 'efectivo') throw new Error('Indique el número de referencia')
      const ref = p.referencia?.trim()
      if (ref && this.pagos.some((x) => x.estado !== 'rechazado' && x.referencia === ref && x.bancoOrigen === p.bancoOrigen)) {
        throw new Error('Ya existe un pago con esa referencia en ese banco')
      }
      if (p.concepto === 'prestamo' && !p.prestamoId) throw new Error('Seleccione el préstamo al que se abona')
      const conv = this.convertir(p.monto, p.moneda, p.fecha)
      const pago = {
        ...p,
        referencia: ref,
        monto: Number(p.monto),
        ...conv,
        id: uid(),
        estado: 'pendiente',
        creadoPor: this.usuario?.usuario,
        creadoEn: new Date().toISOString(),
      }
      this.pagos.push(pago)
      this.commit('Registrar pago', `${this.nombreMiembro(p.miembroId)} · ${pago.monto} ${pago.moneda} · ref ${ref || 'efectivo'}`)
      // Si lo registra el tesorero, puede verificarlo de una vez
      return pago
    },
    verificarPago(id) {
      const p = this.pagos.find((x) => x.id === id)
      this.exigirAbierto(p.fecha)
      p.estado = 'verificado'
      p.verificadoPor = this.usuario?.usuario
      p.verificadoEn = new Date().toISOString()
      this.commit('Verificar pago', `${this.nombreMiembro(p.miembroId)} · ref ${p.referencia || 'efectivo'}`)
    },
    rechazarPago(id, motivo) {
      const p = this.pagos.find((x) => x.id === id)
      this.exigirAbierto(p.fecha)
      p.estado = 'rechazado'
      p.motivoRechazo = motivo
      p.verificadoPor = this.usuario?.usuario
      this.commit('Rechazar pago', `${this.nombreMiembro(p.miembroId)} · ${motivo}`)
    },
    eliminarPago(id) {
      const p = this.pagos.find((x) => x.id === id)
      this.exigirAbierto(p.fecha)
      this.pagos = this.pagos.filter((x) => x.id !== id)
      this.commit('Eliminar pago', `${this.nombreMiembro(p.miembroId)} · ref ${p.referencia}`)
    },

    // ---------- Otros ingresos y egresos ----------
    registrarIngreso(i) {
      this.exigirAbierto(i.fecha)
      const conv = this.convertir(i.monto, i.moneda, i.fecha)
      const ing = { ...i, monto: Number(i.monto), ...conv, id: uid(), creadoPor: this.usuario?.usuario, creadoEn: new Date().toISOString() }
      this.ingresos.push(ing)
      this.commit('Registrar ingreso', `${CAT_INGRESO[i.categoria]} · ${ing.monto} ${ing.moneda}`)
    },
    eliminarIngreso(id) {
      const i = this.ingresos.find((x) => x.id === id)
      this.exigirAbierto(i.fecha)
      this.ingresos = this.ingresos.filter((x) => x.id !== id)
      this.commit('Eliminar ingreso', `${i.descripcion || ''} ${i.monto} ${i.moneda}`)
    },
    registrarEgreso(e, aprobar = false) {
      this.exigirAbierto(e.fecha)
      const conv = this.convertir(e.monto, e.moneda, e.fecha)
      const eg = {
        ...e,
        monto: Number(e.monto),
        ...conv,
        id: uid(),
        estado: aprobar ? 'aprobado' : 'pendiente',
        aprobadoPor: aprobar ? this.usuario?.usuario : null,
        creadoPor: this.usuario?.usuario,
        creadoEn: new Date().toISOString(),
      }
      this.egresos.push(eg)
      this.commit('Registrar egreso', `${CAT_EGRESO[e.categoria]} · ${eg.monto} ${eg.moneda} · ${e.beneficiario || ''}`)
      return eg
    },
    aprobarEgreso(id) {
      const e = this.egresos.find((x) => x.id === id)
      this.exigirAbierto(e.fecha)
      e.estado = 'aprobado'
      e.aprobadoPor = this.usuario?.usuario
      this.commit('Aprobar egreso', `${e.beneficiario || ''} ${e.monto} ${e.moneda}`)
    },
    eliminarEgreso(id) {
      const e = this.egresos.find((x) => x.id === id)
      this.exigirAbierto(e.fecha)
      this.egresos = this.egresos.filter((x) => x.id !== id)
      this.commit('Eliminar egreso', `${e.beneficiario || ''} ${e.monto} ${e.moneda}`)
    },

    // ---------- Cuentas ----------
    guardarCuenta(c) {
      if (c.id) {
        const i = this.cuentas.findIndex((x) => x.id === c.id)
        this.cuentas[i] = { ...c }
      } else this.cuentas.push({ ...c, id: uid() })
      this.commit('Guardar cuenta', c.nombre)
    },
    nombreCuenta(id) {
      return this.cuentas.find((c) => c.id === id)?.nombre || '—'
    },
    // Movimientos que afectan caja/bancos (solo verificados / aprobados)
    movimientos(desde = '0000-00-00', hasta = '9999-99-99') {
      const enRango = (f) => f >= desde && f <= hasta
      const ent = [
        ...this.pagos.filter((p) => p.estado === 'verificado' && enRango(p.fecha)).map((p) => ({
          tipo: 'ingreso', origen: 'pago', id: p.id, fecha: p.fecha, cuentaId: p.cuentaId,
          descripcion: `${CONCEPTOS[p.concepto]} – ${this.nombreMiembro(p.miembroId)}`, categoria: CONCEPTOS[p.concepto],
          banco: p.bancoOrigen, referencia: p.referencia, moneda: p.moneda, monto: p.monto, tasa: p.tasa, montoUSD: p.montoUSD, montoBs: p.montoBs,
        })),
        ...this.ingresos.filter((i) => enRango(i.fecha)).map((i) => ({
          tipo: 'ingreso', origen: 'ingreso', id: i.id, fecha: i.fecha, cuentaId: i.cuentaId,
          descripcion: i.descripcion || CAT_INGRESO[i.categoria], categoria: CAT_INGRESO[i.categoria],
          banco: '', referencia: i.referencia || '', moneda: i.moneda, monto: i.monto, tasa: i.tasa, montoUSD: i.montoUSD, montoBs: i.montoBs,
        })),
        ...this.egresos.filter((e) => e.estado === 'aprobado' && enRango(e.fecha)).map((e) => ({
          tipo: 'egreso', origen: 'egreso', id: e.id, fecha: e.fecha, cuentaId: e.cuentaId,
          descripcion: `${e.beneficiario ? e.beneficiario + ' – ' : ''}${e.descripcion || ''}`, categoria: CAT_EGRESO[e.categoria],
          banco: '', referencia: e.referencia || '', moneda: e.moneda, monto: e.monto, tasa: e.tasa, montoUSD: e.montoUSD, montoBs: e.montoBs,
        })),
      ]
      return ent.sort((a, b) => a.fecha.localeCompare(b.fecha))
    },
    saldoCuenta(cuentaId, hasta = '9999-99-99') {
      const c = this.cuentas.find((x) => x.id === cuentaId)
      let s = 0
      for (const m of this.movimientos('0000-00-00', hasta)) {
        if (m.cuentaId !== cuentaId) continue
        const v = c.moneda === 'USD' ? m.montoUSD : m.montoBs
        s += m.tipo === 'ingreso' ? v : -v
      }
      return round2(s)
    },
    totales(desde, hasta) {
      const t = { ingUSD: 0, ingBs: 0, egUSD: 0, egBs: 0 }
      for (const m of this.movimientos(desde, hasta)) {
        if (m.tipo === 'ingreso') { t.ingUSD += m.montoUSD; t.ingBs += m.montoBs } else { t.egUSD += m.montoUSD; t.egBs += m.montoBs }
      }
      for (const k in t) t[k] = round2(t[k])
      t.netoUSD = round2(t.ingUSD - t.egUSD)
      t.netoBs = round2(t.ingBs - t.egBs)
      return t
    },
    // Saldo total expresado en USD con la tasa de cada movimiento (referencial)
    saldoTotalUSD(hasta) {
      const t = this.totales('0000-00-00', hasta || '9999-99-99')
      return t.netoUSD
    },

    // ---------- Cuotas ordinarias ----------
    // Reparte lo pagado (verificado) en cuotas, mes a mes desde el inicio del cobro
    estadoCuotas(miembroId, alDia = hoy()) {
      const m = this.miembros.find((x) => x.id === miembroId)
      if (!m) return { meses: [], deuda: 0, pagado: 0, atrasados: 0, aFavor: 0 }
      const cuota = this.cuotaDe(m)
      let inicio = this.config.inicioCobro
      if (m.fechaIngreso && mes(m.fechaIngreso) > inicio) inicio = mes(m.fechaIngreso)
      const mesActual = mes(alDia)
      const pagado = round2(this.pagos.filter((p) => p.miembroId === miembroId && p.concepto === 'cuota' && p.estado === 'verificado').reduce((s, p) => s + p.montoUSD, 0))
      const pendientesVerif = round2(this.pagos.filter((p) => p.miembroId === miembroId && p.concepto === 'cuota' && p.estado === 'pendiente').reduce((s, p) => s + p.montoUSD, 0))
      let restante = pagado
      const meses = []
      let ym = inicio
      let guard = 0
      while (ym <= mesActual && guard++ < 600) {
        const aplicado = round2(Math.min(cuota, restante))
        restante = round2(restante - aplicado)
        const vence = `${ym}-${String(Math.min(this.config.diaVencimiento, 28)).padStart(2, '0')}`
        let estado = 'pagado'
        if (aplicado < cuota) estado = alDia > vence ? 'atrasado' : 'pendiente'
        meses.push({ mes: ym, cuota, aplicado, vence, estado })
        ym = addMonths(ym + '-01', 1).slice(0, 7)
      }
      const deuda = round2(meses.reduce((s, x) => s + (x.cuota - x.aplicado), 0))
      return { meses, cuota, pagado, pendientesVerif, deuda, atrasados: meses.filter((x) => x.estado === 'atrasado').length, aFavor: restante }
    },

    // ---------- Préstamos ----------
    solicitarPrestamo(p) {
      if (!(Number(p.monto) > 0)) throw new Error('Indique el monto solicitado')
      if (!(Number(p.nCuotas) >= 1)) throw new Error('Indique el número de cuotas')
      const pr = {
        id: uid(),
        miembroId: p.miembroId,
        monto: Number(p.monto),
        motivo: p.motivo,
        nCuotas: Number(p.nCuotas),
        frecuencia: p.frecuencia,
        estado: 'solicitado',
        fechaSolicitud: hoy(),
        cuotas: [],
      }
      this.prestamos.push(pr)
      this.commit('Solicitar préstamo', `${this.nombreMiembro(p.miembroId)} · $${pr.monto}`)
      return pr
    },
    planCuotas({ monto, interes, nCuotas, frecuencia, fechaInicio }) {
      const total = round2(Number(monto) * (1 + Number(interes || 0) / 100))
      const base = Math.floor((total / nCuotas) * 100) / 100
      const cuotas = []
      for (let n = 1; n <= nCuotas; n++) {
        const vence = frecuencia === 'semanal' ? addDays(fechaInicio, 7 * (n - 1))
          : frecuencia === 'quincenal' ? addDays(fechaInicio, 15 * (n - 1))
          : addMonths(fechaInicio, n - 1)
        const montoC = n === nCuotas ? round2(total - base * (nCuotas - 1)) : base
        cuotas.push({ n, vence, monto: montoC, pagado: 0 })
      }
      return { total, cuotas }
    },
    aprobarPrestamo(id, { interes, garantia, fiador, fechaInicio, nCuotas, frecuencia, cuentaId, registrarDesembolso, fechaDesembolso }) {
      const p = this.prestamos.find((x) => x.id === id)
      p.nCuotas = Number(nCuotas)
      p.frecuencia = frecuencia
      const { total, cuotas } = this.planCuotas({ monto: p.monto, interes, nCuotas: p.nCuotas, frecuencia, fechaInicio })
      if (registrarDesembolso) {
        const cuenta = this.cuentas.find((c) => c.id === cuentaId)
        const conv = this.convertir(p.monto, 'USD', fechaDesembolso)
        const eg = this.registrarEgreso({
          fecha: fechaDesembolso,
          monto: cuenta.moneda === 'USD' ? p.monto : conv.montoBs,
          moneda: cuenta.moneda,
          categoria: 'prestamo',
          beneficiario: this.nombreMiembro(p.miembroId),
          descripcion: 'Desembolso de préstamo',
          cuentaId,
        }, true)
        p.egresoId = eg.id
      }
      Object.assign(p, { estado: 'aprobado', interes: Number(interes || 0), garantia, fiador, fechaInicio, total, cuotas, aprobadoPor: this.usuario?.usuario, fechaAprobacion: hoy() })
      this.commit('Aprobar préstamo', `${this.nombreMiembro(p.miembroId)} · $${p.monto} en ${p.nCuotas} cuotas`)
    },
    rechazarPrestamo(id, motivo) {
      const p = this.prestamos.find((x) => x.id === id)
      p.estado = 'rechazado'
      p.motivoRechazo = motivo
      this.commit('Rechazar préstamo', `${this.nombreMiembro(p.miembroId)} · ${motivo}`)
    },
    // Lo abonado a un préstamo se calcula con los pagos verificados y se reparte en las cuotas en orden
    estadoPrestamo(p, alDia = hoy()) {
      const abonado = round2(this.pagos.filter((x) => x.prestamoId === p.id && x.estado === 'verificado').reduce((s, x) => s + x.montoUSD, 0))
      let resto = abonado
      const cuotas = (p.cuotas || []).map((c) => {
        const pagado = round2(Math.min(c.monto, resto))
        resto = round2(resto - pagado)
        const estado = pagado >= c.monto ? 'pagada' : c.vence < alDia ? 'vencida' : 'pendiente'
        return { ...c, pagado, estado }
      })
      const saldo = round2((p.total || 0) - abonado)
      const vencidas = cuotas.filter((c) => c.estado === 'vencida')
      return {
        abonado,
        saldo: Math.max(0, saldo),
        cuotas,
        vencidas: vencidas.length,
        montoVencido: round2(vencidas.reduce((s, c) => s + c.monto - c.pagado, 0)),
        diasMora: vencidas.length ? Math.round((new Date(alDia) - new Date(vencidas[0].vence)) / 86400000) : 0,
        pagado: p.estado === 'aprobado' && saldo <= 0,
      }
    },

    // ---------- Cierre de mes ----------
    cerrarMes(ym) {
      if (!this.mesesCerrados.includes(ym)) this.mesesCerrados.push(ym)
      this.mesesCerrados.sort()
      this.commit('Cerrar mes', ym)
    },
    reabrirMes(ym) {
      this.mesesCerrados = this.mesesCerrados.filter((x) => x !== ym)
      this.commit('Reabrir mes', ym)
    },

    // ---------- Respaldo ----------
    exportar() {
      const { sesion, ...datos } = this.$state
      return JSON.stringify(datos, null, 1)
    },
    importar(texto) {
      const d = JSON.parse(texto)
      if (!d || !Array.isArray(d.miembros) || !Array.isArray(d.usuarios)) throw new Error('El archivo no es un respaldo válido')
      const sesion = this.sesion
      this.$patch({ ...estadoInicial(), ...d })
      this.sesion = d.usuarios.some((u) => u.id === sesion) ? sesion : null
      this.commit('Restaurar respaldo')
    },
    finDeMes,
  },
})

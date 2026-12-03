// Almacén central de datos de la tesorería.
// Versión 1: guarda todo en el navegador (localStorage). Para varios usuarios
// en distintos dispositivos se debe conectar a un servidor (ver README).
import { defineStore } from 'pinia'
import { hoy, uid, round2, mes, addDays, addMonths, finDeMes, normCedula, normTexto } from '../utils/format'
import { supabase, modoServidor, TABLAS, leerTabla, mensajeError } from '../lib/servidor'
import { consultarTasaBCV } from '../lib/tasaBcv'

// Copia de lo último que se guardó en el servidor (para enviar solo los cambios)
const ultimoGuardado = {}
let colaGuardado = Promise.resolve()
const TRANSITORIOS = ['sesion', 'perfil', 'sync', 'tasaEnLinea']

const CLAVE = 'tesoreria-srod194-v1'

// Datos iniciales tomados del Excel «Contabilidad SR194» (src/data/datos-logia.json).
// Si el archivo no existe, la app arranca vacía y se puede importar desde Configuración.
const DATOS_INICIALES = Object.values(import.meta.glob('../data/datos-logia.json', { eager: true, import: 'default' }))[0] || null

import { CONCEPTOS, METODOS } from '../utils/recibo'
import { gradosConvocados } from '../utils/convocatoria'
import { TITULOS_FIRMA, CARGOS_USO_GENERAL, huella, idFirma, autorizacionVigente, ultimaFirma, huellaConvocatoria, huellaActa } from '../utils/firmas'
export { CONCEPTOS, METODOS }
// Mismas secciones que la hoja «Resumen egresos» del Excel
export const CAT_EGRESO = {
  glrv: 'Obligaciones ante la GLRV (capitación, socorro mutuo, don gratuito, CMI)',
  condominio: 'Condominio',
  gastos: 'Gastos del Taller (requerimientos, ágapes, derechos)',
  filantropia: 'Filantropía',
  ayudas: 'Ayudas y socorros',
  hospitalia: 'Pagos a la Hospitalía',
  damas: 'Pagos al Comité de Damas',
  divisas: 'Venta de dólares en efectivo',
  prestamo: 'Desembolso de préstamo',
  otros: 'Otros',
}
// Categorías de versiones anteriores (solo para mostrar datos viejos)
const CAT_EGRESO_VIEJAS = { alquiler: 'Alquiler', servicios: 'Servicios', beneficencia: 'Filantropía', eventos: 'Eventos', capitacion: 'Obligaciones ante la GLRV' }
export const nombreCatEgreso = (k) => CAT_EGRESO[k] || CAT_EGRESO_VIEJAS[k] || k
export const CAT_INGRESO = {
  divisas: 'Venta de dólares (Bs recibidos)',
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
// Administrador = acceso total (Tesorero y Venerable Maestro). Usuario = cada hermano, solo lo suyo.
export const ROLES = { tesorero: 'Administrador (Tesorero)', venerable: 'Administrador (Venerable Maestro)', miembro: 'Miembro' }
// Datos que cada miembro puede editar de su propia ficha (igual que en supabase/esquema.sql)
const CARGOS_NOMBRE = { primer_vigilante: 'Primer Vigilante', segundo_vigilante: 'Segundo Vigilante', secretario: 'Secretario', orador: 'Orador Fiscal' }
// v13: firmas digitales (imagen PNG guardada en la configuración de la Logia, tabla ajustes)
// v14: también el Orador Fiscal (firma el registro de asistencia de la convocatoria)
export const CARGOS_FIRMA = { venerable: 'Venerable Maestro', primer_vigilante: 'Primer Vigilante', segundo_vigilante: 'Segundo Vigilante', orador: 'Orador Fiscal', tesorero: 'Tesorero' }
export const CAMPOS_EDITABLES = { telefono: 'Teléfono', direccion: 'Dirección', profesion: 'Profesión u oficio', fechaNacimiento: 'Fecha de nacimiento', emergencia: 'Contacto de emergencia' }

export { normCedula, normTexto } from '../utils/format'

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

// ---------- v13: bloqueo tras intentos fallidos ----------
// En modo servidor lo lleva Supabase (funciones login_bloqueo / login_fallo). En modo local, este navegador.
const MAX_INTENTOS = 5
const BLOQUEO_MS = 15 * 60 * 1000
export function mensajeBloqueo(seg) {
  const min = Math.max(1, Math.ceil(seg / 60))
  return `Demasiados intentos fallidos. Por seguridad, el acceso con este usuario está bloqueado ${min} minuto(s). Si olvidó su contraseña use «¿Olvidó su contraseña?» o pida ayuda al Tesorero.`
}
function leerIntentos() {
  try { return JSON.parse(localStorage.getItem(CLAVE + '-intentos') || '{}') } catch { return {} }
}
function guardarIntentos(x) {
  try { localStorage.setItem(CLAVE + '-intentos', JSON.stringify(x)) } catch { /* nada */ }
}
function bloqueoLocal(u) {
  const r = leerIntentos()[u]
  return r?.hasta > Date.now() ? Math.ceil((r.hasta - Date.now()) / 1000) : 0
}
function falloLocal(u) {
  const todos = leerIntentos()
  const ahora = Date.now()
  let r = todos[u] || { fallos: 0, ultimo: 0, hasta: 0 }
  if (r.hasta > ahora) return { restantes: 0, bloqueo: Math.ceil((r.hasta - ahora) / 1000) }
  if (r.ultimo < ahora - BLOQUEO_MS || r.hasta) r = { fallos: 0, ultimo: 0, hasta: 0 }
  r.fallos += 1
  r.ultimo = ahora
  let res = { restantes: MAX_INTENTOS - r.fallos, bloqueo: 0 }
  if (r.fallos >= MAX_INTENTOS) { r = { fallos: 0, ultimo: ahora, hasta: ahora + BLOQUEO_MS }; res = { restantes: 0, bloqueo: BLOQUEO_MS / 1000 } }
  todos[u] = r
  guardarIntentos(todos)
  return res
}
function exitoLocal(u) {
  const todos = leerIntentos()
  if (todos[u]) { delete todos[u]; guardarIntentos(todos) }
}

function estadoInicial() {
  return {
    version: 1,
    config: {
      logia: 'Respetable Logia Simón Rodríguez N.º 194',
      oriente: 'Or∴ de Caracas',
      tesorero: '',
      venerable: '',
      cuotaGeneral: 15,
      diaVencimiento: 10,
      inicioCobro: mes(hoy()) ,
    },
    usuarios: [],
    miembros: [],
    asistencia: [],
    tasas: [],
    cuentas: [
      { id: 'caja-usd', nombre: 'Caja en dólares', banco: 'Efectivo', moneda: 'USD' },
      { id: 'caja-bs', nombre: 'Caja en bolívares', banco: 'Efectivo', moneda: 'Bs' },
    ],
    pagos: [],
    ingresos: [],
    egresos: [],
    prestamos: [],
    permisos: [],
    tenidas: [],
    firmasDoc: [],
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

function fotoDe(lista, clave = 'id') {
  return new Map(lista.map((x) => [x[clave], JSON.stringify(x)]))
}

// Quien entra con su cédula (cuenta creada por el Tesorero/VM) usa este correo interno
export const DOMINIO_CEDULA = '@sr194.example.com'
export const correoDeAcceso = (u) => (String(u).includes('@') ? String(u).trim().toLowerCase() : normCedula(u) + DOMINIO_CEDULA)
export const usuarioVisible = (correo) => (String(correo || '').endsWith(DOMINIO_CEDULA) ? 'Cédula ' + correo.replace(DOMINIO_CEDULA, '') : correo)
// Pantallas que se pueden asignar en «Roles y permisos» (lo personal de cada hermano sigue abierto a todos)
// Cada pantalla dice qué permite cada permiso; si falta uno (por ejemplo «crear» en Reportes), no se ofrece.
export const VISTAS = {
  pagos: { nombre: 'Pagos de los hermanos', ver: 'ver los pagos de todos', crear: 'registrar pagos a nombre de otro hermano', editar: 'corregir, verificar (envía el recibo) y rechazar', borrar: 'eliminar pagos' },
  prestamos: { nombre: 'Préstamos de los hermanos', ver: 'ver todos los préstamos', crear: 'registrar préstamos a nombre de otro hermano', editar: 'aprobar y rechazar', borrar: 'eliminar préstamos' },
  miembros: { nombre: 'Miembros (fichas)', ver: 'ver las fichas de todos', crear: 'agregar fichas nuevas', editar: 'modificar fichas', borrar: 'eliminar fichas' },
  caja: { nombre: 'Ingresos y egresos', ver: 'ver los movimientos de caja', crear: 'registrar ingresos y egresos', editar: 'modificar y aprobar movimientos', borrar: 'eliminar movimientos' },
  tasas: { nombre: 'Tasa del día', ver: 'ver el historial de tasas', crear: 'cargar la tasa de un día nuevo', editar: 'corregir una tasa ya cargada', borrar: 'eliminar tasas' },
  libro: { nombre: 'Libro contable', ver: 'ver las hojas de Contabilidad de cada mes, Membresía y Resúmenes' },
  reportes: { nombre: 'Reportes', ver: 'ver e imprimir los reportes diarios, semanales y mensuales' },
  auditoria: { nombre: 'Auditoría', ver: 'ver quién hizo cada cambio' },
  secretaria: { nombre: 'Secretaría (tenidas y convocatorias)', ver: 'ver las tenidas y su lista de asistencia', crear: 'crear tenidas nuevas', editar: 'modificar la convocatoria, el membrete y marcar la asistencia', borrar: 'eliminar tenidas', nota: 'El Secretario y el Venerable Maestro ya la tienen completa; al Tesorero se le puede asignar aquí.' },
  asistencia: { nombre: 'Asistencia y planchas (todos los grados)', ver: 'ver la asistencia de todos los grados', crear: 'registrar tenidas', editar: 'modificar tenidas y planchas', borrar: 'eliminar tenidas', nota: 'Los Vigilantes ya tienen la de su grado.' },
}
export const ACCIONES = ['ver', 'crear', 'editar', 'borrar']
export const NOMBRE_ACCION = { ver: 'Ver', crear: 'Crear', editar: 'Editar', borrar: 'Borrar' }
// Permisos guardados en la v11 (un solo nivel) → permisos de la v12
const DE_NIVEL = { ver: ['ver'], editar: ['ver', 'crear', 'editar'], borrar: ['ver', 'crear', 'editar', 'borrar'] }
export const accionesDePermiso = (x) => (x?.acciones?.length ? x.acciones : DE_NIVEL[x?.nivel] || [])
const NUM_ACCION = { 1: 'ver', 2: 'editar', 3: 'borrar' }

export const useDb = defineStore('db', {
  // En modo servidor el estado arranca vacío y se llena al iniciar sesión
  state: () => ({ ...(modoServidor ? estadoInicial() : cargar()), sesion: null, perfil: null, sync: { guardando: false, error: '' }, tasaEnLinea: null }),

  getters: {
    usuario(s) {
      if (modoServidor) return s.perfil ? { id: s.perfil.user_id, usuario: s.perfil.correo, nombre: s.perfil.nombre, rol: s.perfil.rol, miembroId: s.perfil.miembro_id } : null
      return s.usuarios.find((u) => u.id === s.sesion) || null
    },
    modoServidor() {
      return modoServidor
    },
    rol() {
      return this.usuario?.rol || null
    },
    // Tesorero y Venerable Maestro tienen acceso completo
    esTesorero() {
      return this.rol === 'tesorero' || this.rol === 'venerable'
    },
    puedeVer() {
      return this.esTesorero
    },
    // Roles y permisos: lo que el usuario puede hacer en una pantalla (ver, crear, editar, borrar).
    // VM y Tesorero: todo, salvo la Secretaría, que el Tesorero solo tiene si se la asignan.
    accionesDe() {
      return (vista) => {
        if (this.esTesorero && !(vista === 'secretaria' && this.rol === 'tesorero')) return ACCIONES
        const mid = this.usuario?.miembroId
        if (!mid) return []
        const set = new Set()
        for (const x of this.permisos.filter((p) => p.miembroId === mid && p.vista === vista)) for (const a of accionesDePermiso(x)) set.add(a)
        if (set.size) set.add('ver')
        // El Secretario (cargo en su ficha) maneja la Secretaría y marca la asistencia de todos los grados
        if (this.miCargo === 'secretario') {
          if (vista === 'secretaria') ACCIONES.forEach((a) => set.add(a))
          if (vista === 'asistencia') ['ver', 'crear', 'editar'].forEach((a) => set.add(a))
        }
        return [...set]
      }
    },
    // puede('caja') = ver; puede('caja', 'crear'); también acepta 1 = ver, 2 = editar, 3 = borrar
    puede() {
      return (vista, accion = 'ver') => this.accionesDe(vista).includes(NUM_ACCION[accion] || accion)
    },
    miembroActual() {
      return this.miembros.find((m) => m.id === this.usuario?.miembroId) || null
    },
    tasaHoy() {
      return this.tasaVigente(hoy())
    },
    miGrado() {
      return this.miembroActual?.grado || ''
    },
    miCargo() {
      return this.miembroActual?.cargo || ''
    },
    // Imagen de firma cargada para un cargo (el Secretario usa la de «Membrete, firma y sello»)
    firmaImagen(s) {
      return (cargo) => (cargo === 'secretario' ? s.tenidas.find((t) => t.id === '_membrete')?.firma || null : s.config.firmas?.[cargo] || null)
    },
    // v14: firma para recibos, reportes, libro, estado de cuenta y «Asistencia y planchas».
    // Solo aparece si su dueño autorizó ese uso (y sobre la misma imagen que hay cargada hoy).
    firmaDe(s) {
      return (cargo) => {
        const img = s.config.firmas?.[cargo] || null
        return CARGOS_USO_GENERAL.includes(cargo) && autorizacionVigente(s.firmasDoc, cargo, img) ? img : null
      }
    },
    autorizacionDe(s) {
      return (cargo) => autorizacionVigente(s.firmasDoc, cargo, s.config.firmas?.[cargo] || null)
    },
    titularDe(s) {
      return (cargo) => (cargo === 'tesorero' || cargo === 'venerable' ? s.config[cargo] || '' : s.miembros.find((m) => m.cargo === cargo)?.nombre || '')
    },
    // ¿El usuario conectado es el dueño de la firma de ese cargo? (VM y Tesorero por su rol; los demás por el cargo de su ficha)
    esDuenoFirma() {
      return (cargo) => (cargo === 'venerable' || cargo === 'tesorero' ? this.rol === cargo : !!cargo && this.miCargo === cargo)
    },
    misCargosFirma() {
      return Object.keys(TITULOS_FIRMA).filter((c) => this.esDuenoFirma(c))
    },
    // Convocatorias y registros de asistencia recientes (últimos 60 días o futuros) que esperan la firma del usuario
    documentosPorFirmar(s) {
      const desde = addDays(hoy(), -60)
      const out = []
      for (const t of s.tenidas) {
        if (t.id === '_membrete' || (t.dia || '') < desde) continue
        const docs = [{ doc: 'conv:' + t.id, tipo: 'Convocatoria', cargos: ['secretario'], h: huellaConvocatoria(t) }]
        if (t.asistencia?.porGrado) docs.push({ doc: 'acta:' + t.id, tipo: 'Registro de asistencia', cargos: ['secretario', 'venerable', 'orador'], h: huellaActa(t) })
        for (const d of docs) for (const c of d.cargos) if (this.esDuenoFirma(c) && this.firmaEnDoc(d.doc, c, d.h).estado !== 'firmada') out.push({ tenida: t, tipo: d.tipo, cargo: c, anulada: this.firmaEnDoc(d.doc, c, d.h).estado === 'anulada' })
      }
      return out.sort((a, b) => (b.tenida.dia || '').localeCompare(a.tenida.dia || ''))
    },
    // Estado de la firma de un cargo en un documento: { estado: 'firmada' | 'anulada' | 'pendiente', reg }
    firmaEnDoc(s) {
      return (doc, cargo, huellaActual) => {
        const reg = ultimaFirma(s.firmasDoc, doc, cargo)
        if (!reg) return { estado: 'pendiente', reg: null }
        return { estado: reg.huella === huellaActual ? 'firmada' : 'anulada', reg }
      }
    },
    tasasOrdenadas(s) {
      return [...s.tasas].sort((a, b) => b.fecha.localeCompare(a.fecha))
    },
  },

  actions: {
    guardar() {
      if (modoServidor) return this.sincronizar()
      const datos = { ...this.$state }
      for (const k of TRANSITORIOS) delete datos[k]
      try {
        localStorage.setItem(CLAVE, JSON.stringify(datos))
      } catch (e) {
        alert('No se pudo guardar: el almacenamiento del navegador está lleno. Descargue un respaldo y elimine comprobantes antiguos.')
        throw e
      }
    },
    // ---------- Servidor (Supabase) ----------
    // Envía al servidor solo lo que cambió desde el último guardado. Las reglas del
    // servidor (RLS) deciden qué puede escribir cada usuario.
    sincronizar() {
      colaGuardado = colaGuardado.then(() => this._enviarCambios()).catch((e) => {
        this.sync.error = 'No se pudo guardar en el servidor: ' + mensajeError(e) + ' Recargue la página para ver los datos actuales.'
      })
      return colaGuardado
    },
    async _enviarCambios() {
      if (!this.perfil) return
      this.sync.guardando = true
      try {
        for (const [col, def] of Object.entries(TABLAS)) {
          const clave = def.clave || 'id'
          const antes = ultimoGuardado[col] || new Map()
          const ahora = fotoDe(this[col], clave)
          const fila = (x) => ({ id: x[clave], data: x, ...(def.miembro ? { miembro_id: x.miembroId } : {}), ...(def.columnas ? def.columnas(x) : {}) })
          const nuevos = this[col].filter((x) => !antes.has(x[clave]))
          const cambiados = def.soloAgregar ? [] : this[col].filter((x) => antes.has(x[clave]) && antes.get(x[clave]) !== ahora.get(x[clave]))
          const borrados = def.soloAgregar ? [] : [...antes.keys()].filter((k) => !ahora.has(k))
          for (let i = 0; i < nuevos.length; i += 300) {
            const { error } = await supabase.from(def.tabla).insert(nuevos.slice(i, i + 300).map(fila))
            if (error) throw error
          }
          for (const x of cambiados) {
            const { error } = await supabase.from(def.tabla).update(fila(x)).eq('id', x[clave])
            if (error) throw error
          }
          for (let i = 0; i < borrados.length; i += 200) {
            const { error } = await supabase.from(def.tabla).delete().in('id', borrados.slice(i, i + 200))
            if (error) throw error
          }
          ultimoGuardado[col] = ahora
        }
        if (this.esTesorero) {
          const ajustes = JSON.stringify({ config: this.config, meses: this.mesesCerrados })
          if (ajustes !== ultimoGuardado.ajustes) {
            const { error } = await supabase.from('ajustes').upsert([{ id: 'config', data: this.config }, { id: 'meses', data: { lista: this.mesesCerrados } }])
            if (error) throw error
            ultimoGuardado.ajustes = ajustes
          }
        }
        this.sync.error = ''
      } finally {
        this.sync.guardando = false
      }
    },
    async cargarDelServidor() {
      const datos = {}
      // Primero los permisos: deciden qué más se carga
      const { data: perms } = await supabase.from('permisos').select('id, miembro_id, vista, nivel, acciones')
      this.permisos = (perms || []).map((x) => ({ id: x.id, miembroId: x.miembro_id, vista: x.vista, acciones: accionesDePermiso(x) }))
      for (const [col, def] of Object.entries(TABLAS)) {
        if (col === 'auditoria' && !this.puede('auditoria')) { datos[col] = []; continue }
        if ((col === 'ingresos' || col === 'egresos') && !['caja', 'libro', 'reportes'].some((v) => this.puede(v))) { datos[col] = []; continue }
        try {
          datos[col] = (await leerTabla(def.tabla)).map((f) => f.data)
        } catch (e) {
          // Tabla nueva que aún no se creó en Supabase (falta correr el SQL): la app sigue funcionando
          if (!def.opcional) throw e
          datos[col] = []
        }
      }
      const aj = Object.fromEntries((await leerTabla('ajustes')).map((f) => [f.id, f.data]))
      datos.auditoria.sort((a, b) => b.fecha.localeCompare(a.fecha))
      const base = estadoInicial()
      this.$patch((st) => {
        Object.assign(st, datos)
        st.config = { ...base.config, ...(aj.config || {}) }
        st.mesesCerrados = aj.meses?.lista || []
        st.usuarios = []
      })
      if (!datos.cuentas.length) this.cuentas = base.cuentas
      for (const [col, def] of Object.entries(TABLAS)) ultimoGuardado[col] = fotoDe(datos[col], def.clave || 'id')
      ultimoGuardado.ajustes = JSON.stringify({ config: this.config, meses: this.mesesCerrados })
      if (this.esTesorero) {
        const { data } = await supabase.from('perfiles').select('user_id, correo, rol, miembro_id, nombre, clave_temporal')
        this.usuarios = (data || []).map((p) => ({ id: p.user_id, usuario: p.correo, nombre: p.nombre, rol: p.rol, miembroId: p.miembro_id, claveTemporal: p.clave_temporal, activo: true }))
      }
    },
    // Al abrir la app: recupera la sesión guardada por Supabase
    async iniciar() {
      if (!modoServidor) return
      const { data } = await supabase.auth.getSession()
      if (data?.session) {
        try { await this._abrirSesion(data.session.user.id) } catch { await this.salir() }
      }
    },
    async _abrirSesion(userId) {
      const { data: perfil, error } = await supabase.from('perfiles').select('user_id, correo, rol, miembro_id, nombre, clave_temporal').eq('user_id', userId).maybeSingle()
      if (error) throw error
      if (!perfil) throw new Error('Su cuenta no tiene permisos asignados. Comuníquese con el Tesorero.')
      this.perfil = perfil
      await this.cargarDelServidor()
      if (perfil.rol === 'miembro' && !this.miembroActual) {
        await this.salir()
        throw new Error('Su acceso no está habilitado. Comuníquese con el Tesorero.')
      }
      // Primera vez: si la base está vacía y hay datos del Excel incluidos, se suben
      if (this.esTesorero && !this.miembros.length && DATOS_INICIALES) {
        this.aplicarImportacion(structuredClone(DATOS_INICIALES))
        await this.guardar()
      }
      await this.vincularMiFicha()
    },
    // Si la cuenta aún no está unida a su ficha de miembro, la busca por correo o cédula
    async vincularMiFicha() {
      if (!modoServidor || !this.perfil || this.perfil.miembro_id || !this.miembros.length) return
      try {
        const { data } = await supabase.rpc('vincular_mi_ficha', {})
        if (data) this.perfil = { ...this.perfil, miembro_id: data }
      } catch { /* sin conexión: se intenta en el próximo ingreso */ }
    },
    // El administrador une una cuenta con la ficha de un miembro
    async vincularCuenta(userId, miembroId) {
      const { error } = await supabase.from('perfiles').update({ miembro_id: miembroId || null }).eq('user_id', userId)
      if (error) throw new Error(mensajeError(error))
      const u = this.usuarios.find((x) => x.id === userId)
      if (u) u.miembroId = miembroId || null
      if (this.perfil?.user_id === userId) this.perfil = { ...this.perfil, miembro_id: miembroId || null }
      this.commit('Vincular cuenta con ficha', `${u?.usuario}: ${this.nombreMiembro(miembroId)}`)
    },
    // Venerable Maestro y Tesorero designan los Vigilantes (un solo hermano por cargo)
    designarCargo(cargo, miembroId) {
      if (!this.esTesorero) throw new Error('Solo el Venerable Maestro o el Tesorero pueden designar los cargos')
      for (const x of this.miembros) if (x.cargo === cargo && x.id !== miembroId) x.cargo = ''
      const m = this.miembros.find((x) => x.id === miembroId)
      if (m) m.cargo = cargo
      this.commit('Designar cargo', `${CARGOS_NOMBRE[cargo]}: ${m ? m.nombre : 'vacante'}`)
    },
    async cambiarRol(userId, rol) {
      const { error } = await supabase.from('perfiles').update({ rol }).eq('user_id', userId)
      if (error) throw new Error(mensajeError(error))
      const u = this.usuarios.find((x) => x.id === userId)
      if (u) u.rol = rol
      this.commit('Cambiar rol', `${u?.usuario}: ${rol}`)
    },
    async listaAdmin() {
      const { data, error } = await supabase.from('lista_admin').select('correo, rol').order('correo')
      if (error) throw new Error(mensajeError(error))
      return data
    },
    async agregarAdmin(correo, rol) {
      correo = correo.trim().toLowerCase()
      const { error } = await supabase.from('lista_admin').upsert({ correo, rol })
      if (error) throw new Error(mensajeError(error))
      this.commit('Autorizar administrador', `${correo} (${rol})`)
    },
    async quitarAdmin(correo) {
      const { error } = await supabase.from('lista_admin').delete().eq('correo', correo)
      if (error) throw new Error(mensajeError(error))
      this.commit('Quitar administrador', correo)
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
      if (miembroId && this.usuarios.some((u) => u.miembroId === miembroId)) throw new Error('Ese miembro ya tiene un acceso creado')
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
    // Busca el usuario por nombre de usuario, cédula o correo del miembro vinculado
    buscarUsuario(identificador) {
      const id = identificador.trim().toLowerCase()
      const ced = normCedula(identificador)
      return this.usuarios.find((x) => {
        if (!x.activo) return false
        if (x.usuario === id) return true
        const m = this.miembros.find((mm) => mm.id === x.miembroId)
        return m && ((ced && normCedula(m.cedula) === ced) || (m.correo && m.correo.trim().toLowerCase() === id))
      })
    },
    // Lista blanca: solo miembros del Taller activos y habilitados pueden entrar
    enListaBlanca(miembroId) {
      const m = this.miembros.find((x) => x.id === miembroId)
      return !!m && m.activo !== false && m.habilitado !== false
    },
    // «¿Olvidó su contraseña?»: Supabase envía al correo un enlace para poner una nueva
    async pedirCambioClave(correo, captchaToken) {
      if (!correo.includes('@')) throw new Error('Si entra con su cédula, pida al Tesorero o al Venerable Maestro que le restablezcan la clave (volverá a ser su cédula).')
      if (!modoServidor) throw new Error('En modo local la contraseña la restablece el Tesorero en Configuración → Usuarios.')
      const { error } = await supabase.auth.resetPasswordForEmail(correo.trim().toLowerCase(), { redirectTo: window.location.origin + window.location.pathname, ...(captchaToken ? { captchaToken } : {}) })
      if (error) throw new Error(mensajeError(error))
    },
    // Pantalla de nueva clave: abre la sesión del enlace del correo y guarda la contraseña
    async cambiarClaveConEnlace(datos, clave) {
      if (!datos?.access_token) throw new Error('El enlace no es válido o ya se usó. Pida uno nuevo con «¿Olvidó su contraseña?».')
      const { error: e1 } = await supabase.auth.setSession({ access_token: datos.access_token, refresh_token: datos.refresh_token })
      if (e1) throw new Error('El enlace venció o ya se usó. Pida uno nuevo con «¿Olvidó su contraseña?».')
      const { data, error } = await supabase.auth.updateUser({ password: clave })
      if (error) throw new Error(mensajeError(error))
      await this._abrirSesion(data.user.id)
    },
    // Acceso creado por el Tesorero/VM para hermanos sin correo: usuario y clave inicial = cédula
    async crearAccesoCedula(miembroId) {
      const { data, error } = await supabase.rpc('crear_acceso_cedula', { p_miembro: miembroId })
      if (error) throw new Error(mensajeError(error))
      await this.cargarUsuarios()
      this.log('Crear acceso con cédula', this.nombreMiembro(miembroId))
      this.guardar()
      return data
    },
    async restablecerAccesoCedula(miembroId) {
      const { data, error } = await supabase.rpc('restablecer_acceso_cedula', { p_miembro: miembroId })
      if (error) throw new Error(mensajeError(error))
      await this.cargarUsuarios()
      this.log('Restablecer clave a la cédula', this.nombreMiembro(miembroId))
      this.guardar()
      return data
    },
    async cargarUsuarios() {
      const { data } = await supabase.from('perfiles').select('user_id, correo, rol, miembro_id, nombre, clave_temporal')
      this.usuarios = (data || []).map((p) => ({ id: p.user_id, usuario: p.correo, nombre: p.nombre, rol: p.rol, miembroId: p.miembro_id, claveTemporal: p.clave_temporal, activo: true }))
    },
    // Cambio de clave estando conectado (obligatorio si la clave es la cédula)
    async cambiarMiClave(clave) {
      if (!modoServidor) throw new Error('En modo local la contraseña la cambia el Tesorero en Configuración → Usuarios.')
      const { error } = await supabase.auth.updateUser({ password: clave })
      if (error) throw new Error(mensajeError(error))
      await supabase.rpc('clave_cambiada', {})
      if (this.perfil) this.perfil = { ...this.perfil, clave_temporal: false }
      this.log('Cambio de contraseña')
      this.guardar()
    },
    // «Roles y permisos»: el VM o el Tesorero asignan a un hermano lo que puede hacer en una pantalla ([] = quitar)
    async asignarPermiso(miembroId, vista, acciones) {
      if (!this.esTesorero) throw new Error('Solo el Venerable Maestro o el Tesorero asignan permisos')
      if (!VISTAS[vista]) throw new Error('Pantalla desconocida')
      acciones = ACCIONES.filter((a) => (acciones || []).includes(a) && VISTAS[vista][a])
      if (acciones.length && !acciones.includes('ver')) acciones.unshift('ver')
      const id = `${miembroId}:${vista}`
      const antes = this.permisos.find((x) => x.miembroId === miembroId && x.vista === vista)
      if (modoServidor) {
        const r = acciones.length
          ? await supabase.from('permisos').upsert([{ id: antes?.id || id, miembro_id: miembroId, vista, nivel: null, acciones }])
          : await supabase.from('permisos').delete().eq('miembro_id', miembroId).eq('vista', vista)
        if (r.error) throw new Error(mensajeError(r.error))
      }
      this.permisos = this.permisos.filter((x) => !(x.miembroId === miembroId && x.vista === vista))
      if (acciones.length) this.permisos.push({ id: antes?.id || id, miembroId, vista, acciones })
      const txt = (l) => (l.length ? l.map((a) => NOMBRE_ACCION[a]).join(', ') : 'sin acceso')
      this.log('Roles y permisos', `${this.nombreMiembro(miembroId)} · ${VISTAS[vista].nombre}: ${txt(acciones)}${antes ? ` (antes: ${txt(accionesDePermiso(antes))})` : ''}`)
      this.guardar()
    },
    async entrar(usuario, clave, captchaToken) {
      if (modoServidor) {
        const email = correoDeAcceso(usuario)
        // v13: bloqueo temporal tras 5 contraseñas equivocadas (lo lleva el servidor)
        const { data: espera } = await supabase.rpc('login_bloqueo', { p_usuario: email })
        if (espera > 0) throw new Error(mensajeBloqueo(espera))
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: clave, options: captchaToken ? { captchaToken } : undefined })
        if (error) {
          if (/Invalid login credentials/i.test(error.message || '')) {
            const { data: r } = await supabase.rpc('login_fallo', { p_usuario: email })
            if (r?.bloqueo > 0) throw new Error(mensajeBloqueo(r.bloqueo))
            if (r && r.restantes <= 3) throw new Error(`${mensajeError(error)} Le quedan ${r.restantes} intento(s) antes de un bloqueo de 15 minutos.`)
          }
          throw new Error(mensajeError(error))
        }
        supabase.rpc('login_exitoso', {}).then(() => {}, () => {})
        try {
          await this._abrirSesion(data.user.id)
        } catch (e) {
          await supabase.auth.signOut()
          this.perfil = null
          throw new Error(mensajeError(e))
        }
        this.log('Inicio de sesión')
        this.guardar()
        return
      }
      const u = this.buscarUsuario(usuario)
      const llave = String(usuario || '').trim().toLowerCase()
      const espera = bloqueoLocal(llave)
      if (espera > 0) throw new Error(mensajeBloqueo(espera))
      if (!u || u.claveHash !== (await hash(clave))) {
        const r = falloLocal(llave)
        if (r.bloqueo > 0) throw new Error(mensajeBloqueo(r.bloqueo))
        throw new Error('Usuario o contraseña incorrectos' + (r.restantes <= 3 ? `. Le quedan ${r.restantes} intento(s) antes de un bloqueo de 15 minutos.` : ''))
      }
      exitoLocal(llave)
      if (u.rol === 'miembro' && !this.enListaBlanca(u.miembroId)) throw new Error('Su acceso no está habilitado. Comuníquese con el Tesorero.')
      this.sesion = u.id
      sessionStorage.setItem(CLAVE + '-sesion', u.id)
      this.log('Inicio de sesión')
      this.guardar()
    },
    restaurarSesion() {
      if (modoServidor) return
      try {
        const id = sessionStorage.getItem(CLAVE + '-sesion')
        if (id && this.usuarios.some((u) => u.id === id)) this.sesion = id
      } catch { /* nada */ }
    },
    // Primer ingreso de un miembro: lista blanca por cédula (miembro activo). El correo queda en su ficha.
    async registrarse({ cedula, correo, clave }, captchaToken) {
      const ced = normCedula(cedula)
      const mail = (correo || '').trim().toLowerCase()
      if (!ced || !mail) throw new Error('Indique su cédula y su correo')
      if (!clave || clave.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres')
      if (modoServidor) {
        const { data: ok, error } = await supabase.rpc('puede_registrarse', { p_cedula: ced, p_correo: mail })
        if (error) throw new Error(mensajeError(error))
        if (!ok) throw new Error('Esa cédula no corresponde a un miembro activo del Taller, o ya tiene un acceso creado. Verifique la cédula o comuníquese con el Tesorero.')
        const r = await supabase.auth.signUp({ email: mail, password: clave, options: { data: { cedula: ced }, ...(captchaToken ? { captchaToken } : {}) } })
        if (r.error) throw new Error(mensajeError(r.error))
        if (!r.data.session) return 'confirmar'
        await this._abrirSesion(r.data.user.id)
        this.log('Primer ingreso')
        this.guardar()
        return 'listo'
      }
      const m = this.miembros.find((x) => normCedula(x.cedula) === ced)
      if (!m || !this.enListaBlanca(m.id)) {
        this.log('Registro rechazado', `cédula ${ced}`)
        this.guardar()
        throw new Error('Esa cédula no corresponde a un miembro activo del Taller. Verifique la cédula o comuníquese con el Tesorero.')
      }
      if (this.usuarios.some((u) => u.miembroId === m.id)) throw new Error('Ya existe un acceso para esta cédula. Use «Entrar» con su cédula o correo.')
      m.correo = mail
      await this.crearUsuario({ usuario: ced.toLowerCase(), clave, rol: 'miembro', miembroId: m.id, nombre: m.nombre })
      await this.entrar(ced, clave)
    },
    async salir() {
      if (modoServidor) {
        await supabase.auth.signOut()
        this.perfil = null
        const base = estadoInicial()
        this.$patch((st) => { for (const k of ['miembros', 'pagos', 'prestamos', 'ingresos', 'egresos', 'tasas', 'auditoria', 'usuarios', 'asistencia', 'permisos', 'tenidas', 'firmasDoc']) st[k] = [] ; st.cuentas = base.cuentas })
        for (const k in ultimoGuardado) delete ultimoGuardado[k]
        return
      }
      this.sesion = null
      try { sessionStorage.removeItem(CLAVE + '-sesion') } catch { /* nada */ }
    },
    eliminarUsuario(id) {
      const u = this.usuarios.find((x) => x.id === id)
      this.usuarios = this.usuarios.filter((x) => x.id !== id)
      this.commit('Eliminar usuario', u?.usuario)
    },

    // ---------- Firmas digitales (VM, Vigilantes y Tesorero) ----------
    guardarFirma(cargo, imagen) {
      if (!this.esTesorero) throw new Error('Solo el Venerable Maestro o el Tesorero cargan las firmas digitales')
      if (!CARGOS_FIRMA[cargo]) throw new Error('Cargo desconocido')
      if (imagen && !/^data:image\/(png|jpeg);base64,/.test(imagen)) throw new Error('La firma debe ser una imagen PNG o JPG')
      if (imagen && imagen.length > 400000) throw new Error('La imagen de la firma es muy grande')
      const firmas = { ...(this.config.firmas || {}) }
      if (imagen) firmas[cargo] = imagen
      else delete firmas[cargo]
      this.config = { ...this.config, firmas }
      this.commit(imagen ? 'Cargar firma digital' : 'Quitar firma digital', CARGOS_FIRMA[cargo])
    },

    // ---------- v14: firma con conformidad ----------
    // El dueño de la firma la coloca en un documento después de revisarlo y aceptar.
    // doc: 'conv:<id>' (convocatoria) o 'acta:<id>' (registro de asistencia). huellaDoc: huella del contenido firmado.
    firmarDocumento({ doc, cargo, huella: huellaDoc, nombre, descripcion }) {
      if (!this.esDuenoFirma(cargo)) throw new Error('Solo el ' + (TITULOS_FIRMA[cargo] || cargo) + ' puede colocar esta firma')
      const firma = this.firmaImagen(cargo)
      if (!firma) throw new Error(cargo === 'secretario' ? 'Su firma no está cargada. Cárguela en Secretaría → «Membrete, firma y sello».' : 'Su firma digital no está cargada. Pídale al Venerable Maestro o al Tesorero que la cargue en «Firmas digitales».')
      const uidUsuario = this.usuario?.id
      // Las firmas anteriores propias de ese documento se reemplazan
      this.firmasDoc = this.firmasDoc.filter((r) => !(r.doc === doc && r.cargo === cargo && r.userId === uidUsuario))
      this.firmasDoc.push({ id: idFirma(doc, cargo, uid()), doc, cargo, huella: huellaDoc, firma, nombre: nombre || this.miembroActual?.nombre || this.usuario?.nombre || '', userId: uidUsuario, usuario: this.usuario?.usuario, fecha: new Date().toISOString(), descripcion: descripcion || '' })
      this.commit('Firmar documento', `${TITULOS_FIRMA[cargo]} · ${descripcion || doc}`)
    },
    retirarFirmaDoc(doc, cargo) {
      const antes = this.firmasDoc.length
      this.firmasDoc = this.firmasDoc.filter((r) => !(r.doc === doc && r.cargo === cargo && r.userId === this.usuario?.id))
      if (this.firmasDoc.length === antes) throw new Error('Solo quien firmó puede retirar su firma')
      this.commit('Retirar firma', `${TITULOS_FIRMA[cargo]} · ${doc}`)
    },
    // Autorización de uso general (recibos, reportes, libro, estado de cuenta, asistencia y planchas)
    autorizarFirmaGeneral(cargo) {
      if (!CARGOS_USO_GENERAL.includes(cargo)) throw new Error('Esta firma solo se coloca documento por documento')
      const img = this.config.firmas?.[cargo]
      if (!img) throw new Error('Primero debe estar cargada la firma')
      this.firmarDocumento({ doc: 'general', cargo, huella: huella(img), nombre: this.titularDe(cargo), descripcion: 'Uso en recibos, reportes y libros' })
    },
    retirarAutorizacionGeneral(cargo) {
      this.retirarFirmaDoc('general', cargo)
    },

    // ---------- Configuración ----------
    guardarConfig(cfg) {
      // Las firmas solo se cambian en «Firmas digitales» (evita pisarlas con una copia vieja)
      const { firmas, ...resto } = cfg || {}
      this.config = { ...this.config, ...resto }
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
    // Formato de fichas (grado, cargo, fechas): aplica solo los campos con dato
    aplicarFormatoFichas(filas) {
      let n = 0
      for (const f of filas) {
        if (!f.miembroId || f.problema) continue
        const i = this.miembros.findIndex((x) => x.id === f.miembroId)
        if (i < 0) continue
        if (f.cambios.cargo) for (const x of this.miembros) if (x.id !== f.miembroId && x.cargo === f.cambios.cargo) x.cargo = ''
        this.miembros[i] = { ...this.miembros[i], ...f.cambios }
        n++
      }
      this.commit('Cargar formato de fichas', `${n} miembros actualizados`)
      return n
    },

    // ---------- Secretaría: tenidas, convocatorias y asistencia ----------
    guardarTenida(t) {
      if (t.id && !this.puede('secretaria', 'editar')) throw new Error('No tiene permiso para modificar tenidas')
      if (!t.id && !this.puede('secretaria', 'crear')) throw new Error('No tiene permiso para crear tenidas')
      if (!t.dia) throw new Error('Indique el día de la tenida')
      if (!t.motivo?.trim()) throw new Error('Indique el motivo de la tenida')
      const anio = (t.fechaEmision || hoy()).slice(0, 4)
      if (t.id) {
        const i = this.tenidas.findIndex((x) => x.id === t.id)
        this.tenidas[i] = { ...this.tenidas[i], ...t, anio, editadoPor: this.usuario?.usuario, editadoEn: new Date().toISOString() }
        this.commit('Editar tenida', `SR N.º ${t.numero}-${anio} · ${t.motivo}`)
        return this.tenidas[i]
      }
      const numero = Number(t.numero) || 1 + Math.max(0, ...this.tenidas.filter((x) => x.anio === anio).map((x) => Number(x.numero) || 0))
      const nueva = { ...t, numero, anio, id: uid(), creadoPor: this.usuario?.usuario, creadoEn: new Date().toISOString() }
      this.tenidas.push(nueva)
      this.commit('Crear tenida', `SR N.º ${numero}-${anio} · ${t.motivo}`)
      return nueva
    },
    eliminarTenida(id) {
      if (!this.puede('secretaria', 3)) throw new Error('No tiene permiso para eliminar tenidas')
      const t = this.tenidas.find((x) => x.id === id)
      this.tenidas = this.tenidas.filter((x) => x.id !== id)
      this.commit('Eliminar tenida', t ? `SR N.º ${t.numero}-${t.anio}` : id)
    },
    guardarMembrete(datos) {
      if (!this.puede('secretaria', 'editar')) throw new Error('No tiene permiso para cambiar el membrete')
      const i = this.tenidas.findIndex((x) => x.id === '_membrete')
      const m = { ...(i >= 0 ? this.tenidas[i] : {}), ...datos, id: '_membrete', tipo: 'membrete' }
      if (i >= 0) this.tenidas[i] = m
      else this.tenidas.push(m)
      this.commit('Membrete y firma de convocatorias')
    },
    // El Secretario marca quién asistió; queda escrito en la asistencia de cada grado
    // (la que ven y completan los Vigilantes con las planchas). No se tocan las planchas.
    marcarAsistenciaTenida(tenidaId, marcas) {
      if (!this.puede('secretaria', 'editar')) throw new Error('No tiene permiso para marcar la asistencia')
      const t = this.tenidas.find((x) => x.id === tenidaId)
      if (!t) throw new Error('Tenida no encontrada')
      let n = 0
      for (const grado of gradosConvocados(t.grado)) {
        const lista = this.miembros.filter((m) => m.activo !== false && m.grado === grado).sort((a, b) => a.nombre.localeCompare(b.nombre))
        if (!lista.length) continue
        let reg = this.asistencia.find((a) => a.grado === grado && a.tenidaId === tenidaId)
          || this.asistencia.find((a) => a.grado === grado && !a.tenidaId && a.fecha === t.dia)
        const previos = new Map((reg?.registros || []).map((r) => [r.miembroId, r]))
        const registros = lista.map((m) => ({ entregada: false, leida: false, plancha: '', ...(previos.get(m.id) || {}), miembroId: m.id, nombre: m.nombre, asistio: !!marcas[m.id] }))
        for (const [id, r] of previos) if (!registros.some((x) => x.miembroId === id)) registros.push({ ...r, asistio: !!marcas[id] })
        n += registros.filter((r) => r.asistio).length
        const datos = { grado, fecha: t.dia, tema: reg?.tema || t.motivo, tenidaId, registros, marcadoPor: this.usuario?.usuario, marcadoEn: new Date().toISOString() }
        if (reg) {
          const i = this.asistencia.findIndex((a) => a.id === reg.id)
          this.asistencia[i] = { ...reg, ...datos }
        } else {
          this.asistencia.push({ ...datos, id: uid(), creadoPor: this.usuario?.usuario, creadoEn: new Date().toISOString() })
        }
      }
      // La lista queda guardada también dentro de la tenida, junto a su convocatoria
      const presentes = {}
      for (const grado of gradosConvocados(t.grado)) {
        const conv = this.miembros.filter((m) => m.activo !== false && m.grado === grado)
        if (conv.length) presentes[grado] = { convocados: conv.length, asistieron: conv.filter((m) => marcas[m.id]).map((m) => m.nombre).sort((a, b) => a.localeCompare(b)) }
      }
      const it = this.tenidas.findIndex((x) => x.id === tenidaId)
      this.tenidas[it] = { ...t, asistencia: { porGrado: presentes, total: n, marcadoPor: this.usuario?.usuario, marcadoEn: new Date().toISOString() } }
      this.commit('Asistencia de tenida (Secretaría)', `SR N.º ${t.numero}-${t.anio} · ${n} asistentes`)
      return n
    },
    // Lo marcado para una tenida (todos los grados que el usuario puede ver)
    marcasDeTenida(tenidaId) {
      const marcas = {}
      for (const a of this.asistencia.filter((x) => x.tenidaId === tenidaId)) for (const r of a.registros || []) if (r.asistio) marcas[r.miembroId] = true
      return marcas
    },

    // ---------- Asistencia y planchas ----------
    // Prim∴ Vig∴ llena la de Compañeros; Seg∴ Vig∴ la de Aprendices (igual que en supabase/esquema.sql)
    // accion: 'crear' (registrar tenida), 'editar' (modificar) o 'borrar'; sin acción: cualquiera de las tres
    puedeLlenarAsistencia(grado, accion) {
      // El Venerable Maestro, el Tesorero y quien tenga el permiso pueden llenar todos los grados
      if ((accion ? [accion] : ['crear', 'editar', 'borrar']).some((a) => this.puede('asistencia', a))) return ['Compañero', 'Aprendiz', 'Maestro'].includes(grado)
      return (grado === 'Compañero' && this.miCargo === 'primer_vigilante') || (grado === 'Aprendiz' && this.miCargo === 'segundo_vigilante')
    },
    // La ven su Vigilante, los de ese grado, los Maestros y los administradores
    puedeVerAsistencia(grado) {
      return this.puede('asistencia') || this.miGrado === 'Maestro' || this.miGrado === grado || this.puedeLlenarAsistencia(grado)
    },
    async listaGrado(grado) {
      if (modoServidor && !this.puede('miembros')) {
        const { data, error } = await supabase.rpc('lista_grado', { p_grado: grado })
        if (error) throw new Error(mensajeError(error))
        return data || []
      }
      return this.miembros.filter((m) => m.grado === grado && m.activo !== false).map((m) => ({ id: m.id, nombre: m.nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre))
    },
    guardarAsistencia(reg) {
      if (!this.puedeLlenarAsistencia(reg.grado, reg.id ? 'editar' : 'crear')) throw new Error(reg.id ? 'No tiene permiso para modificar esta asistencia' : 'No tiene permiso para registrar asistencia de este grado')
      if (!reg.fecha) throw new Error('Indique la fecha de la tenida')
      const datos = { ...reg, registros: reg.registros.map((r) => ({ ...r, entregada: !!r.entregada, leida: !!r.leida, asistio: !!r.asistio })) }
      if (reg.id) {
        const i = this.asistencia.findIndex((x) => x.id === reg.id)
        this.asistencia[i] = { ...this.asistencia[i], ...datos, editadoPor: this.usuario?.usuario, editadoEn: new Date().toISOString() }
      } else {
        this.asistencia.push({ ...datos, id: uid(), creadoPor: this.usuario?.usuario, creadoEn: new Date().toISOString() })
      }
      this.commit('Registrar asistencia', `${reg.grado} · ${reg.fecha}`)
    },
    eliminarAsistencia(id) {
      const r = this.asistencia.find((x) => x.id === id)
      if (!r || !(this.puede('asistencia', 3) || (r.grado === 'Compañero' && this.miCargo === 'primer_vigilante') || (r.grado === 'Aprendiz' && this.miCargo === 'segundo_vigilante'))) throw new Error('No tiene permiso para borrar esta asistencia')
      this.asistencia = this.asistencia.filter((x) => x.id !== id)
      this.commit('Borrar asistencia', `${r.grado} · ${r.fecha}`)
    },

    // El miembro edita solo sus datos de contacto
    editarMisDatos(campos) {
      const m = this.miembroActual
      if (!m) throw new Error('Su usuario no está vinculado a una ficha de miembro')
      const limpio = {}
      for (const k of Object.keys(CAMPOS_EDITABLES)) if (k in campos) limpio[k] = (campos[k] ?? '').toString().trim()
      const i = this.miembros.findIndex((x) => x.id === m.id)
      this.miembros[i] = { ...m, ...limpio, actualizadoPor: this.usuario?.usuario, actualizadoEn: new Date().toISOString() }
      this.commit('Actualizar mis datos', m.nombre)
    },
    // Carga masiva de correos: [{ cedula, correo }]
    asignarCorreos(lista) {
      let n = 0
      for (const { cedula, correo } of lista) {
        const m = this.miembros.find((x) => normCedula(x.cedula) === normCedula(cedula))
        if (!m) continue
        m.correo = correo.trim().toLowerCase()
        n++
      }
      this.commit('Carga masiva de correos', `${n} miembros`)
      return n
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
    // Tasa aplicable a una fecha: la registrada ese día; si es hoy y aún no está guardada, la del BCV
    // consultada en línea; si no, la última publicada en los 7 días anteriores (fines de semana y feriados).
    tasaVigente(fecha) {
      const exacta = this.tasaDe(fecha)
      if (exacta) return exacta
      if (fecha === hoy() && this.tasaEnLinea) return { fecha, valor: this.tasaEnLinea.valor, fuente: this.tasaEnLinea.fuente }
      const limite = new Date(fecha + 'T12:00:00')
      limite.setDate(limite.getDate() - 7)
      const desde = limite.toISOString().slice(0, 10)
      const previa = this.tasas.filter((t) => t.fecha < fecha && t.fecha >= desde).sort((a, b) => b.fecha.localeCompare(a.fecha))[0]
      return previa ? { fecha, valor: previa.valor, fuente: `última publicada, del ${previa.fecha.split('-').reverse().join('/')}` } : null
    },
    // Consulta la tasa BCV del día (al entrar y cada 30 min). Si hay un administrador conectado, la guarda sola.
    async actualizarTasaAuto() {
      const t = await consultarTasaBCV()
      if (!t) return null
      this.tasaEnLinea = t
      // Se guarda si hoy no hay tasa, o si la automática de hoy cambió (una tasa escrita a mano no se toca)
      const guardada = this.tasaDe(hoy())
      if (this.puede('tasas', guardada ? 'editar' : 'crear') && (!guardada || (guardada.fuente === t.fuente && guardada.valor !== t.valor))) {
        try { this.guardarTasa({ fecha: hoy(), valor: t.valor, fuente: t.fuente }) } catch { /* sin permiso o sin conexión */ }
      }
      return t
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
      const t = this.tasaVigente(fecha)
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
      // Recibo numerado (correlativo de la Tesorería)
      if (!p.recibo) p.recibo = { numero: 1 + Math.max(0, ...this.pagos.map((x) => x.recibo?.numero || 0)), fecha: hoy() }
      this.commit('Verificar pago', `${this.nombreMiembro(p.miembroId)} · ref ${p.referencia || 'efectivo'}`)
    },
    // Correos al hermano (función api/recibo en Vercel, con el Gmail de la Logia):
    // «aviso» al registrar el pago (pendiente) y «recibo» al verificarlo
    enviarRecibo(id) { return this.enviarCorreoPago(id, 'recibo') },
    enviarAviso(id) { return this.enviarCorreoPago(id, 'aviso') },
    async enviarCorreoPago(id, tipo) {
      const p = this.pagos.find((x) => x.id === id)
      const estado = tipo === 'aviso' ? 'pendiente' : 'verificado'
      if (!modoServidor || !p || p.estado !== estado) return { ok: false, error: 'Los correos funcionan en la página publicada.' }
      const m = this.miembros.find((x) => x.id === p.miembroId) || (this.miembroActual?.id === p.miembroId ? this.miembroActual : null)
      if (!m?.correo) return { ok: false, error: `${m?.nombre || 'El hermano'} no tiene correo en su ficha.${tipo === 'recibo' ? ' Puede imprimir el recibo y entregarlo.' : ''}` }
      await this.sincronizar() // el pago debe estar guardado antes de enviar
      try {
        const { data } = await supabase.auth.getSession()
        const r = await fetch('/api/recibo', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` }, body: JSON.stringify({ pagoId: id, tipo }) })
        const j = await r.json().catch(() => ({ error: r.status === 404 ? 'Falta la carpeta api en la página publicada.' : `Error ${r.status}` }))
        if (!r.ok || j.error) return { ok: false, error: j.error || `Error ${r.status}` }
        if (tipo === 'recibo') {
          p.recibo = { ...(p.recibo || {}), enviadoA: j.para, enviadoEn: new Date().toISOString() }
          this.commit('Enviar recibo', `N.º ${p.recibo.numero} · ${m.nombre} · ${j.para}`)
        }
        return { ok: true, para: j.para }
      } catch (e) {
        return { ok: false, error: mensajeError(e) }
      }
    },
    rechazarPago(id, motivo) {
      const p = this.pagos.find((x) => x.id === id)
      this.exigirAbierto(p.fecha)
      p.estado = 'rechazado'
      p.motivoRechazo = motivo
      p.verificadoPor = this.usuario?.usuario
      this.commit('Rechazar pago', `${this.nombreMiembro(p.miembroId)} · ${motivo}`)
    },
    // El miembro solo puede tocar lo suyo mientras siga pendiente; el administrador, todo
    _exigirPropioPendiente(reg, estado, nivel = 2) {
      if (this.puede(estado === 'solicitado' ? 'prestamos' : 'pagos', nivel)) return
      if (reg.miembroId !== this.miembroActual?.id) throw new Error('Solo puede modificar sus propios registros')
      if (reg.estado !== estado) throw new Error('Ya fue revisado por el Tesorero; no se puede modificar')
    },
    editarPago(id, cambios) {
      const p = this.pagos.find((x) => x.id === id)
      this._exigirPropioPendiente(p, 'pendiente')
      if (p.estado !== 'pendiente') throw new Error('Solo se pueden corregir pagos pendientes de verificar')
      const nuevo = { ...p, ...cambios, miembroId: p.miembroId, estado: 'pendiente' }
      this.exigirAbierto(nuevo.fecha)
      if (!nuevo.referencia?.trim() && nuevo.metodo !== 'efectivo') throw new Error('Indique el número de referencia')
      Object.assign(nuevo, this.convertir(nuevo.monto, nuevo.moneda, nuevo.fecha), { monto: Number(nuevo.monto), editadoPor: this.usuario?.usuario, editadoEn: new Date().toISOString() })
      this.pagos[this.pagos.findIndex((x) => x.id === id)] = nuevo
      this.commit('Corregir pago', `${this.nombreMiembro(p.miembroId)} · ${nuevo.monto} ${nuevo.moneda} · ref ${nuevo.referencia || 'efectivo'}`)
      return nuevo
    },
    eliminarPago(id) {
      const p = this.pagos.find((x) => x.id === id)
      this._exigirPropioPendiente(p, 'pendiente', 3)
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
      this.commit('Registrar egreso', `${nombreCatEgreso(e.categoria)} · ${eg.monto} ${eg.moneda} · ${e.beneficiario || ''}`)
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
          tipo: 'ingreso', origen: 'pago', id: p.id, orden: p.orden ?? 1e9, creadoEn: p.creadoEn || '', fecha: p.fecha, cuentaId: p.cuentaId,
          descripcion: p.importado && p.nota ? p.nota : `${CONCEPTOS[p.concepto]} – ${this.nombreMiembro(p.miembroId)}${p.nota ? ' (' + p.nota + ')' : ''}`, categoria: CONCEPTOS[p.concepto],
          forma: p.forma || `${METODOS[p.metodo] || ''} - ${p.bancoOrigen || ''}`, concepto: p.concepto, miembroId: p.miembroId,
          banco: p.bancoOrigen, referencia: p.referencia, moneda: p.moneda, monto: p.monto, tasa: p.tasa, montoUSD: p.montoUSD, montoBs: p.montoBs,
        })),
        ...this.ingresos.filter((i) => enRango(i.fecha)).map((i) => ({
          tipo: 'ingreso', origen: 'ingreso', id: i.id, saldoInicial: !!i.saldoInicial, orden: i.orden ?? 1e9, creadoEn: i.creadoEn || '', fecha: i.fecha, cuentaId: i.cuentaId,
          descripcion: i.descripcion || CAT_INGRESO[i.categoria], categoria: CAT_INGRESO[i.categoria], catKey: i.categoria, forma: i.forma || this.nombreCuenta(i.cuentaId),
          banco: '', referencia: i.referencia || '', moneda: i.moneda, monto: i.monto, tasa: i.tasa, montoUSD: i.montoUSD, montoBs: i.montoBs,
        })),
        ...this.egresos.filter((e) => e.estado === 'aprobado' && enRango(e.fecha)).map((e) => ({
          tipo: 'egreso', origen: 'egreso', id: e.id, saldoInicial: !!e.saldoInicial, orden: e.orden ?? 1e9, creadoEn: e.creadoEn || '', fecha: e.fecha, cuentaId: e.cuentaId,
          descripcion: `${e.beneficiario ? e.beneficiario + ' – ' : ''}${e.descripcion || ''}`, categoria: nombreCatEgreso(e.categoria), catKey: e.categoria, forma: e.forma || this.nombreCuenta(e.cuentaId),
          banco: '', referencia: e.referencia || '', moneda: e.moneda, monto: e.monto, tasa: e.tasa, montoUSD: e.montoUSD, montoBs: e.montoBs,
        })),
      ]
      return ent.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.orden - b.orden || a.creadoEn.localeCompare(b.creadoEn))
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
        if (m.saldoInicial) continue // el saldo inicial no es ingreso ni egreso del periodo
        if (m.tipo === 'ingreso') { t.ingUSD += m.montoUSD; t.ingBs += m.montoBs } else { t.egUSD += m.montoUSD; t.egBs += m.montoBs }
      }
      for (const k in t) t[k] = round2(t[k])
      t.netoUSD = round2(t.ingUSD - t.egUSD)
      t.netoBs = round2(t.ingBs - t.egBs)
      return t
    },
    // Saldo total expresado en USD con la tasa de cada movimiento (referencial)
    // Capital actual: dólares en efectivo + bolívares convertidos a la tasa más reciente
    saldoTotalUSD(hasta) {
      const tasa = this.tasasOrdenadas[0]?.valor || 1
      return round2(this.cuentas.reduce((s, c) => {
        const v = this.saldoCuenta(c.id, hasta)
        return s + (c.moneda === 'USD' ? v : v / tasa)
      }, 0))
    },

    // ---------- Cuotas ordinarias ----------
    // Reparte lo pagado (verificado) en cuotas, mes a mes desde el inicio del cobro
    // Estado de capitaciones mes a mes.
    // Si el miembro viene del Excel, cada mes parte de lo que dice la hoja «Membresía»
    // (historial) y solo los pagos posteriores a la importación se reparten en lo pendiente.
    estadoCuotas(miembroId, alDia = hoy()) {
      const m = this.miembros.find((x) => x.id === miembroId)
      if (!m) return { meses: [], deuda: 0, pagado: 0, atrasados: 0, aFavor: 0, pendientesVerif: 0, cuota: 0 }
      const cuota = this.cuotaDe(m)
      const hist = m.historial || {}
      const tieneHist = Object.keys(hist).length > 0
      let inicio = this.config.inicioCobro
      if (m.fechaIngreso && mes(m.fechaIngreso) > inicio) inicio = mes(m.fechaIngreso)
      const mesActual = mes(alDia)
      const dia = String(Math.min(this.config.diaVencimiento, 28)).padStart(2, '0')
      const items = []
      if (Number(m.deudaAnterior) > 0) items.push({ mes: 'anterior', cuota: Number(m.deudaAnterior), aplicado: 0, vence: '0000-00-00' })
      const ultimoHist = Object.keys(hist).sort().pop() || ''
      const fin = ultimoHist > mesActual ? ultimoHist : mesActual
      let ym = inicio
      let guard = 0
      while (ym <= fin && guard++ < 600) {
        const h = hist[ym]
        // Meses que el Excel deja en blanco (antes del ingreso o después de un retiro) no generan deuda
        const sinCargo = !h && ((tieneHist && ym <= ultimoHist) || m.activo === false)
        if (!sinCargo && (ym <= mesActual || h)) {
          let base = 0
          if (h) base = h.exento ? cuota : Math.max(0, round2(cuota - Number(h.debe || 0)))
          items.push({ mes: ym, cuota: h?.exento ? base : cuota, aplicado: base, vence: `${ym}-${dia}`, nota: h?.nota })
        }
        ym = addMonths(ym + '-01', 1).slice(0, 7)
      }
      const cuenta = (p) => p.miembroId === miembroId && p.concepto === 'cuota' && !(tieneHist && p.importado)
      const pagado = round2(this.pagos.filter((p) => cuenta(p) && p.estado === 'verificado').reduce((s, p) => s + p.montoUSD, 0))
      const pendientesVerif = round2(this.pagos.filter((p) => cuenta(p) && p.estado === 'pendiente').reduce((s, p) => s + p.montoUSD, 0))
      let restante = pagado
      for (const it of items) {
        const falta = round2(it.cuota - it.aplicado)
        if (falta > 0 && restante > 0) {
          const ap = Math.min(falta, restante)
          it.aplicado = round2(it.aplicado + ap)
          restante = round2(restante - ap)
        }
        it.estado = it.aplicado >= it.cuota ? 'pagado' : alDia > it.vence ? 'atrasado' : 'pendiente'
      }
      const vencidos = items.filter((x) => x.mes === 'anterior' || x.mes <= mesActual)
      const deuda = round2(vencidos.reduce((s, x) => s + (x.cuota - x.aplicado), 0))
      return { meses: items, cuota, pagado, pendientesVerif, deuda, atrasados: items.filter((x) => x.estado === 'atrasado').length, aFavor: restante }
    },

    // Carga automática de los datos del Excel la primera vez que se abre la app
    precargar() {
      if (modoServidor) return false
      if (!DATOS_INICIALES || this.miembros.length || this.pagos.length || this.config.precargado) return false
      this.aplicarImportacion(structuredClone(DATOS_INICIALES))
      this.config = { ...this.config, precargado: true }
      this.guardar()
      return true
    },
    hayDatosIniciales() {
      return !!DATOS_INICIALES
    },
    recargarDatosIniciales() {
      if (!DATOS_INICIALES) throw new Error('No hay archivo de datos iniciales')
      this.aplicarImportacion(structuredClone(DATOS_INICIALES))
    },

    // ---------- Importación desde el Excel de contabilidad ----------
    aplicarImportacion(plan) {
      const cuentaBs = { id: 'banco-bs', nombre: 'Cuenta bancaria de la Logia (Bs)', banco: 'Banco', moneda: 'Bs' }
      const cuentaUsd = { id: 'caja-usd', nombre: 'Efectivo en dólares', banco: 'Efectivo', moneda: 'USD' }
      const cuentaDe = (moneda) => (moneda === 'USD' ? cuentaUsd.id : cuentaBs.id)
      const yo = this.usuario?.usuario || 'importación'
      const ahora = new Date().toISOString()
      // Conserva los usuarios (Tesorero, Venerable) y reemplaza los datos contables
      // Si el miembro ya existía (misma cédula o nombre) conserva su identificador,
      // así los accesos ya creados siguen apuntando a la misma persona
      const previos = this.miembros
      const cambio = {}
      for (const m of plan.miembros) {
        const viejo = previos.find((x) => (m.cedula && normCedula(x.cedula) === m.cedula) || normTexto(x.nombre) === normTexto(m.nombre))
        if (viejo) {
          cambio[m.id] = viejo.id
          m.id = viejo.id
          // Lo que no viene en el Excel se conserva (correo, contacto, fechas de grado, cargo)
          for (const k of ['correo', 'telefono', 'direccion', 'profesion', 'fechaNacimiento', 'emergencia', 'fechaIniciacion', 'fechaAumento', 'fechaExaltacion', 'cargo']) {
            if (!m[k] && viejo[k]) m[k] = viejo[k]
          }
          if (viejo.habilitado === false) m.habilitado = false
        }
      }
      for (const p of plan.pagos) if (cambio[p.miembroId]) p.miembroId = cambio[p.miembroId]
      const usuariosPrevios = this.usuarios
      this.miembros = plan.miembros
      this.usuarios = usuariosPrevios.filter((u) => !u.miembroId || plan.miembros.some((m) => m.id === u.miembroId))
      this.cuentas = [cuentaBs, cuentaUsd]
      this.tasas = plan.tasas
      this.pagos = plan.pagos.map((p) => ({ ...p, cuentaId: cuentaDe(p.moneda), estado: 'verificado', importado: true, creadoPor: yo, creadoEn: ahora, verificadoPor: 'Excel' }))
      this.ingresos = plan.ingresos.map((i) => ({ ...i, cuentaId: cuentaDe(i.moneda), creadoPor: yo, creadoEn: ahora, importado: true }))
      this.egresos = plan.egresos.map((e) => ({ ...e, cuentaId: cuentaDe(e.moneda), estado: 'aprobado', aprobadoPor: 'Excel', creadoPor: yo, creadoEn: ahora, importado: true }))
      this.prestamos = []
      this.mesesCerrados = []
      this.config = { ...this.config, cuotaGeneral: plan.cuota, inicioCobro: plan.inicioCobro, ultimaImportacion: ahora, corteExcel: plan.corte }
      // Saldos iniciales para que los saldos finales coincidan con el Excel
      for (const [moneda, saldoFinal] of [['Bs', plan.saldoFinalBs], ['USD', plan.saldoFinalUSD]]) {
        if (saldoFinal == null) continue
        const actual = this.saldoCuenta(cuentaDe(moneda))
        const dif = round2(saldoFinal - actual)
        if (Math.abs(dif) >= 0.01) {
          const t = this.tasas[0]?.valor || 1
          const reg = { id: uid(), fecha: plan.inicio, moneda, monto: Math.abs(dif), tasa: t, montoUSD: moneda === 'USD' ? Math.abs(dif) : round2(Math.abs(dif) / t), montoBs: moneda === 'Bs' ? Math.abs(dif) : round2(Math.abs(dif) * t), cuentaId: cuentaDe(moneda), creadoPor: yo, creadoEn: ahora, importado: true }
          if (dif > 0) this.ingresos.push({ ...reg, saldoInicial: true, orden: 0, categoria: 'otros', descripcion: 'Saldo inicial recibido del periodo anterior' })
          else this.egresos.push({ ...reg, saldoInicial: true, orden: 0, categoria: 'otros', descripcion: 'Ajuste de saldo inicial', beneficiario: '', estado: 'aprobado', aprobadoPor: 'Excel' })
        }
      }
      this.commit('Importar Excel', `${plan.miembros.length} miembros, ${plan.pagos.length} pagos, ${plan.ingresos.length} otros ingresos, ${plan.egresos.length} egresos`)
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
    editarSolicitud(id, cambios) {
      const p = this.prestamos.find((x) => x.id === id)
      this._exigirPropioPendiente(p, 'solicitado')
      if (p.estado !== 'solicitado') throw new Error('Solo se pueden corregir solicitudes sin aprobar')
      if (!(Number(cambios.monto) > 0)) throw new Error('Indique el monto solicitado')
      if (!(Number(cambios.nCuotas) >= 1)) throw new Error('Indique el número de cuotas')
      const i = this.prestamos.findIndex((x) => x.id === id)
      this.prestamos[i] = { ...p, monto: Number(cambios.monto), motivo: cambios.motivo, nCuotas: Number(cambios.nCuotas), frecuencia: cambios.frecuencia }
      this.commit('Corregir solicitud de préstamo', `${this.nombreMiembro(p.miembroId)} · $${cambios.monto}`)
    },
    retirarSolicitud(id) {
      const p = this.prestamos.find((x) => x.id === id)
      this._exigirPropioPendiente(p, 'solicitado', 3)
      if (p.estado !== 'solicitado') throw new Error('Solo se pueden retirar solicitudes sin aprobar')
      this.prestamos = this.prestamos.filter((x) => x.id !== id)
      this.commit('Retirar solicitud de préstamo', `${this.nombreMiembro(p.miembroId)} · $${p.monto}`)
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
      const datos = { ...this.$state }
      for (const k of TRANSITORIOS) delete datos[k]
      return JSON.stringify(datos, null, 1)
    },
    importar(texto) {
      const d = JSON.parse(texto)
      if (!d || !Array.isArray(d.miembros) || !Array.isArray(d.usuarios)) throw new Error('El archivo no es un respaldo válido')
      const sesion = this.sesion
      for (const k of TRANSITORIOS) delete d[k]
      if (modoServidor) {
        // En el servidor los usuarios son las cuentas de Supabase: no se reemplazan
        const { usuarios, ...resto } = d
        this.$patch({ ...resto })
        this.commit('Restaurar respaldo')
        return
      }
      this.$patch({ ...estadoInicial(), ...d })
      this.sesion = d.usuarios.some((u) => u.id === sesion) ? sesion : null
      this.commit('Restaurar respaldo')
    },
    finDeMes,
  },
})

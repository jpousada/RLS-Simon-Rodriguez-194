<script setup>
import { ref, computed } from 'vue'
import { useDb, normCedula } from '../stores/db'
import { usd, hoy } from '../utils/format'
import Modal from '../components/Modal.vue'
import Estado from '../components/Estado.vue'

const db = useDb()
const editando = ref(null)
const error = ref('')
const cuenta = ref(null)
const buscar = ref('')
const filtroLista = ref('')

// ---- Carga masiva de correos ----
const masivo = ref(null) // { texto, filas }
const RE_CORREO = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
function analizarMasivo(texto) {
  const filas = []
  for (const linea of texto.split(/\r?\n/)) {
    const partes = linea.split(/[,;\t|]+/).map((x) => x.trim().replace(/^"|"$/g, '')).filter(Boolean)
    if (!partes.length) continue
    const correo = partes.find((x) => RE_CORREO.test(x))
    const cedula = partes.find((x) => /\d{5,}/.test(x.replace(/[.,\s]/g, '')) && !x.includes('@'))
    if (!correo && !cedula) continue
    const m = cedula ? db.miembros.find((x) => normCedula(x.cedula) === normCedula(cedula)) : null
    let estado = 'ok'
    if (!cedula) estado = 'Falta la cédula'
    else if (!correo) estado = 'Falta un correo válido'
    else if (!m) estado = 'Cédula no encontrada'
    filas.push({ linea, cedula, correo, m, estado })
  }
  const vistos = {}
  for (const f of filas.filter((x) => x.estado === 'ok')) {
    const k = f.correo.toLowerCase()
    if (vistos[k]) f.estado = 'Correo repetido'
    vistos[k] = true
  }
  return filas
}
const filasMasivo = computed(() => (masivo.value ? analizarMasivo(masivo.value.texto) : []))
async function archivoMasivo(ev) {
  const f = ev.target.files[0]
  if (!f) return
  if (/\.xlsx?$/i.test(f.name)) {
    const mod = await import('xlsx')
    const X = mod.SSF ? mod : mod.default
    const wb = X.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' })
    masivo.value.texto = wb.SheetNames.map((n) => X.utils.sheet_to_csv(wb.Sheets[n], { FS: ';' })).join('\n')
  } else masivo.value.texto = await f.text()
  ev.target.value = ''
}
function aplicarMasivo() {
  const ok = filasMasivo.value.filter((f) => f.estado === 'ok')
  const n = db.asignarCorreos(ok.map((f) => ({ cedula: f.cedula, correo: f.correo })))
  masivo.value = null
  aviso.value = `Se guardaron ${n} correos. Esos miembros ya pueden usar «Primer ingreso».`
}
const aviso = ref('')
const acceso = (m, u) => (m.activo === false ? 'inactivo' : m.habilitado === false ? 'bloqueado' : !m.cedula || !m.correo ? 'incompleto' : u ? 'con-acceso' : 'habilitado')
const ETQ = { inactivo: ['Inactivo', 'b-neu'], bloqueado: ['No habilitado', 'b-mal'], incompleto: ['Falta cédula o correo', 'b-esp'], 'con-acceso': ['Con acceso', 'b-ok'], habilitado: ['Habilitado', 'b-ok'] }
const resumenLista = computed(() => {
  const r = { habilitados: 0, incompletos: 0, conAcceso: 0 }
  for (const x of lista.value) { const a = acceso(x.m, x.u); if (a === 'con-acceso') r.conAcceso++; if (a === 'habilitado' || a === 'con-acceso') r.habilitados++; if (a === 'incompleto') r.incompletos++ }
  return r
})

const lista = computed(() => db.miembros
  .filter((m) => !buscar.value || m.nombre.toLowerCase().includes(buscar.value.toLowerCase()) || (m.cedula || '').includes(normCedula(buscar.value)) || (m.correo || '').includes(buscar.value.toLowerCase()))
  .map((m) => ({ m, e: db.estadoCuotas(m.id), u: db.usuarios.find((u) => u.miembroId === m.id) }))
  .filter((x) => !filtroLista.value || acceso(x.m, x.u) === filtroLista.value)
  .sort((a, b) => a.m.nombre.localeCompare(b.m.nombre)))

function nuevo() {
  editando.value = { nombre: '', cedula: '', grado: 'Maestro', telefono: '', correo: '', fechaIngreso: hoy(), cuotaPersonal: '', deudaAnterior: 0, activo: true, habilitado: true }
  error.value = ''
}
function guardar() {
  error.value = ''
  const m = editando.value
  if (!m.nombre.trim()) return (error.value = 'El nombre es obligatorio')
  m.cedula = normCedula(m.cedula)
  m.correo = (m.correo || '').trim().toLowerCase()
  if (m.cedula && db.miembros.some((x) => x.id !== m.id && normCedula(x.cedula) === m.cedula)) return (error.value = 'Ya hay otro miembro con esa cédula')
  if (m.correo && db.miembros.some((x) => x.id !== m.id && (x.correo || '').toLowerCase() === m.correo)) return (error.value = 'Ya hay otro miembro con ese correo')
  db.guardarMiembro(m)
  editando.value = null
}
function abrirCuenta(m) {
  const base = m.nombre.split(' ')
  cuenta.value = { miembro: m, usuario: m.cedula || ((base[0]?.[0] || '') + (base[1] || base[0] || '')).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''), clave: '' }
  error.value = ''
}
async function crearCuenta() {
  error.value = ''
  try {
    if (cuenta.value.clave.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres')
    await db.crearUsuario({ usuario: cuenta.value.usuario, clave: cuenta.value.clave, rol: 'miembro', miembroId: cuenta.value.miembro.id, nombre: cuenta.value.miembro.nombre })
    cuenta.value = null
  } catch (e) { error.value = e.message }
}
</script>

<template>
  <div class="acciones" style="margin-bottom: 12px">
    <h1 style="margin: 0">Miembros</h1>
    <div v-if="db.esTesorero" class="acciones der">
      <button class="btn sec" @click="masivo = { texto: '' }">Cargar correos en lote</button>
      <button class="btn" @click="nuevo">+ Agregar miembro</button>
    </div>
  </div>
  <div v-if="aviso" class="aviso ok">{{ aviso }}</div>
  <div class="aviso info">
    <b>Lista blanca de acceso:</b> solo pueden entrar los miembros de esta lista que estén activos y habilitados. En «Primer ingreso» escriben su cédula y su correo; si coinciden con los de aquí, crean su contraseña y solo ven su propia cuenta.
    <br />{{ resumenLista.habilitados }} habilitados · {{ resumenLista.conAcceso }} ya crearon su acceso · {{ resumenLista.incompletos }} sin cédula o correo
  </div>
  <div class="card fila">
    <label>Buscar <input v-model="buscar" placeholder="Nombre, cédula o correo" /></label>
    <label>Acceso
      <select v-model="filtroLista"><option value="">Todos</option><option value="incompleto">Falta cédula o correo</option><option value="habilitado">Habilitados sin acceso aún</option><option value="con-acceso">Con acceso</option><option value="bloqueado">No habilitados</option><option value="inactivo">Inactivos</option></select>
    </label>
  </div>

  <div class="card tabla-wrap">
    <table>
      <thead><tr><th>Nombre</th><th>Cédula</th><th>Correo</th><th>Grado</th><th class="n">Deuda</th><th>Capitaciones</th><th>Lista blanca</th><th></th></tr></thead>
      <tbody>
        <tr v-for="{ m, e, u } in lista" :key="m.id">
          <td><RouterLink :to="'/estado-cuenta/' + m.id">{{ m.nombre }}</RouterLink></td>
          <td>{{ m.cedula || '—' }}</td><td>{{ m.correo || '—' }}</td><td>{{ m.grado }}</td>
          <td class="n" :style="{ color: e.deuda > 0 ? 'var(--rojo)' : '' }">{{ usd(e.deuda) }}</td>
          <td><Estado v-if="!m.activo" v="inactivo" /><Estado v-else :v="e.atrasados ? 'atrasado' : 'pagado'" /><div v-if="m.notaEstado" class="muted">{{ m.notaEstado }}</div></td>
          <td>
            <span class="badge" :class="ETQ[acceso(m, u)][1]">{{ ETQ[acceso(m, u)][0] }}</span>
            <button v-if="!db.modoServidor && !u && acceso(m, u) === 'habilitado'" class="btn sec sm" style="margin-top: 4px" @click="abrirCuenta(m)">Crear acceso</button>
          </td>
          <td><button v-if="db.esTesorero" class="btn sec sm" @click="editando = { ...m }; error = ''">Editar</button></td>
        </tr>
        <tr v-if="!lista.length"><td colspan="8" class="vacio">No hay miembros registrados</td></tr>
      </tbody>
    </table>
  </div>

  <Modal v-if="editando" :titulo="editando.id ? 'Editar miembro' : 'Nuevo miembro'" @cerrar="editando = null">
    <form class="grid" @submit.prevent="guardar">
      <div v-if="error" class="aviso error">{{ error }}</div>
      <label>Nombre completo <input v-model="editando.nombre" required /></label>
      <div class="fila">
        <label>Cédula <input v-model="editando.cedula" /></label>
        <label>Grado
          <select v-model="editando.grado"><option>Aprendiz</option><option>Compañero</option><option>Maestro</option><option>Otro</option></select>
        </label>
      </div>
      <div class="fila">
        <label>Teléfono <input v-model="editando.telefono" /></label>
        <label>Correo <input v-model="editando.correo" type="email" /></label>
      </div>
      <div class="fila">
        <label>Fecha de ingreso <input v-model="editando.fechaIngreso" type="date" /></label>
        <label>Deuda de periodos pasados (USD) <input v-model="editando.deudaAnterior" type="number" step="0.01" min="0" /></label>
      </div>
      <div class="fila">
        <label>Cuota mensual propia (USD)
          <input v-model="editando.cuotaPersonal" type="number" step="0.01" min="0" :placeholder="'General: ' + db.config.cuotaGeneral" />
        </label>
      </div>
      <label class="check"><input v-model="editando.activo" type="checkbox" /> Miembro activo</label>
      <label class="check"><input v-model="editando.habilitado" type="checkbox" /> Habilitado para ingresar a la página (lista blanca)</label>
      <p class="muted" style="margin: 0">Para que pueda registrarse necesita cédula y correo.</p>
      <div class="acciones"><button class="btn">Guardar</button></div>
    </form>
  </Modal>

  <Modal v-if="masivo" titulo="Cargar correos en lote" ancho @cerrar="masivo = null">
    <div class="grid">
      <p class="muted" style="margin: 0">Pegue una línea por miembro con su <b>cédula</b> y su <b>correo</b>, separados por coma, punto y coma o tabulador. También puede copiar dos columnas desde Excel, o subir un archivo .xlsx o .csv con esas columnas.</p>
      <textarea v-model="masivo.texto" rows="7" placeholder="12345678, nombre@correo.com&#10;23456789; otro@correo.com"></textarea>
      <label>O subir archivo <input type="file" accept=".csv,.txt,.xlsx,.xls" @change="archivoMasivo" /></label>
      <template v-if="filasMasivo.length">
        <div class="muted">{{ filasMasivo.filter((f) => f.estado === 'ok').length }} listos para guardar · {{ filasMasivo.filter((f) => f.estado !== 'ok').length }} con problemas</div>
        <div class="tabla-wrap" style="max-height: 260px; overflow-y: auto"><table>
          <thead><tr><th>Cédula</th><th>Correo</th><th>Miembro</th><th>Resultado</th></tr></thead>
          <tbody><tr v-for="(f, i) in filasMasivo" :key="i"><td>{{ f.cedula }}</td><td>{{ f.correo }}</td><td>{{ f.m?.nombre || '—' }}</td><td><span class="badge" :class="f.estado === 'ok' ? 'b-ok' : 'b-mal'">{{ f.estado === 'ok' ? (f.m.correo && f.m.correo !== f.correo.toLowerCase() ? 'Reemplaza ' + f.m.correo : 'Listo') : f.estado }}</span></td></tr></tbody>
        </table></div>
      </template>
      <div class="acciones"><button class="btn" :disabled="!filasMasivo.some((f) => f.estado === 'ok')" @click="aplicarMasivo">Guardar correos</button></div>
    </div>
  </Modal>

  <Modal v-if="cuenta" titulo="Crear acceso para el miembro" @cerrar="cuenta = null">
    <form class="grid" @submit.prevent="crearCuenta">
      <div v-if="error" class="aviso error">{{ error }}</div>
      <p class="muted">{{ cuenta.miembro.nombre }} podrá entrar para ver su estado de cuenta, registrar pagos y solicitar préstamos.</p>
      <label>Usuario <input v-model="cuenta.usuario" required /></label>
      <label>Contraseña inicial <input v-model="cuenta.clave" required /></label>
      <div class="acciones"><button class="btn">Crear acceso</button></div>
    </form>
  </Modal>
</template>

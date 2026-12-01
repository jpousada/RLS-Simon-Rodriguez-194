<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useDb, ROLES, usuarioVisible } from '../stores/db'
import { descargar, hoy, nombreMes, usd, bs, fecha } from '../utils/format'
import { leerExcel } from '../utils/importarExcel'
import Modal from '../components/Modal.vue'

const db = useDb()
const router = useRouter()
const cfg = ref({ ...db.config })
const ok = ref('')
const error = ref('')
const cuenta = ref(null)
const nuevoUsuario = ref(null)
const claveDe = ref(null)
const confirmar = (m) => window.confirm(m)
const plan = ref(null)
const leyendo = ref(false)
const seguro = ref(false)
const seguroIni = ref(false)
const admins = ref([])
const nuevoAdmin = ref({ correo: '', rol: 'venerable' })
async function cargarAdmins() {
  if (!db.modoServidor) return
  try { admins.value = await db.listaAdmin() } catch (e) { error.value = e.message }
}
cargarAdmins()
async function agregarAdmin() {
  error.value = ''
  try { await db.agregarAdmin(nuevoAdmin.value.correo, nuevoAdmin.value.rol); nuevoAdmin.value.correo = ''; await cargarAdmins() } catch (e) { error.value = e.message }
}
async function quitarAdmin(c) {
  if (!confirmar('¿Quitar a ' + c + ' de la lista de administradores?')) return
  try { await db.quitarAdmin(c); await cargarAdmins() } catch (e) { error.value = e.message }
}
async function vincular(u, miembroId) {
  error.value = ''
  try { await db.vincularCuenta(u.id, miembroId); ok.value = 'Cuenta vinculada.' } catch (e) { error.value = e.message }
}
async function cambiarRol(u, rol) {
  error.value = ''
  try { await db.cambiarRol(u.id, rol) } catch (e) { error.value = e.message }
}

async function elegirExcel(ev) {
  error.value = ''
  ok.value = ''
  plan.value = null
  seguro.value = false
  const f = ev.target.files[0]
  if (!f) return
  leyendo.value = true
  try {
    plan.value = await leerExcel(new Uint8Array(await f.arrayBuffer()))
  } catch (e) {
    error.value = 'No se pudo leer el Excel: ' + e.message
  } finally {
    leyendo.value = false
    ev.target.value = ''
  }
}
const totalesPlan = computed(() => {
  if (!plan.value) return null
  const ing = [...plan.value.pagos, ...plan.value.ingresos]
  const s = (l, mon) => l.filter((x) => x.moneda === mon).reduce((a, x) => a + x.monto, 0)
  return { ingBs: s(ing, 'Bs'), egBs: s(plan.value.egresos, 'Bs'), ingUsd: s(ing, 'USD'), egUsd: s(plan.value.egresos, 'USD') }
})
function aplicarExcel() {
  db.aplicarImportacion(plan.value)
  db.guardar()?.then?.(() => db.vincularMiFicha())
  ok.value = `Datos cargados: ${plan.value.miembros.length} miembros, ${plan.value.pagos.length} pagos de miembros, ${plan.value.ingresos.length} otros ingresos y ${plan.value.egresos.length} egresos.`
  cfg.value = { ...db.config }
  plan.value = null
  window.scrollTo(0, 0)
}

function guardarCfg() {
  db.guardarConfig({ ...cfg.value, cuotaGeneral: Number(cfg.value.cuotaGeneral), diaVencimiento: Number(cfg.value.diaVencimiento) })
  ok.value = 'Configuración guardada.'
}
function guardarCuenta() {
  db.guardarCuenta(cuenta.value)
  cuenta.value = null
}
async function crearUsuario() {
  error.value = ''
  try {
    await db.crearUsuario(nuevoUsuario.value)
    nuevoUsuario.value = null
  } catch (e) { error.value = e.message }
}
async function cambiarClave() {
  if (claveDe.value.clave.length < 4) return (error.value = 'Mínimo 4 caracteres')
  await db.cambiarClave(claveDe.value.id, claveDe.value.clave)
  claveDe.value = null
}
function respaldo() {
  descargar(`respaldo-tesoreria-${hoy()}.json`, db.exportar(), 'application/json')
}
function restaurar(ev) {
  const f = ev.target.files[0]
  if (!f) return
  const r = new FileReader()
  r.onload = () => {
    try {
      if (!confirmar('Esto reemplaza TODOS los datos actuales por los del respaldo. ¿Continuar?')) return
      db.importar(r.result)
      cfg.value = { ...db.config }
      ok.value = 'Respaldo restaurado.'
      if (!db.usuario) router.push('/entrar')
    } catch (e) { error.value = e.message }
    ev.target.value = ''
  }
  r.readAsText(f)
}
function borrarTodo() {
  if (!confirmar('Se borrarán TODOS los datos (miembros, pagos, usuarios…). Descargue un respaldo antes. ¿Continuar?')) return
  if (!confirmar('¿Está completamente seguro? Esta acción no se puede deshacer.')) return
  localStorage.clear()
  location.reload()
}
</script>

<template>
  <h1>Configuración</h1>
  <div v-if="ok" class="aviso ok">{{ ok }}</div>
  <div v-if="error" class="aviso error">{{ error }}</div>

  <div class="card grid">
    <h2>Importar desde Excel</h2>
    <p class="muted" style="margin: 0">Cargue el libro «Contabilidad SR194». Se leen la hoja «Membresía» (miembros, cédula, grado, deuda y estado de cada mes) y todas las hojas «Contabilidad MES AÑO» (ingresos y egresos con su tasa BCV). Si agrega una columna «Correo» en «Membresía», también se cargan los correos para la lista blanca.</p>
    <div v-if="db.hayDatosIniciales()" class="acciones">
      <span class="muted">Esta versión trae incluidos los datos del Excel hasta el {{ fecha(db.config.corteExcel || '') || '—' }}.</span>
      <button class="btn sec sm" @click="seguroIni ? (db.recargarDatosIniciales(), (seguroIni = false), (ok = 'Datos del Excel cargados de nuevo.')) : (seguroIni = true)">{{ seguroIni ? 'Confirmar: reemplazar con los datos incluidos' : 'Volver a cargar los datos incluidos' }}</button>
    </div>
    <div v-if="db.config.ultimaImportacion" class="muted">Última importación: {{ fecha(db.config.ultimaImportacion.slice(0, 10)) }} (movimientos hasta el {{ fecha(db.config.corteExcel) }}).</div>
    <label>Archivo Excel (.xlsx) <input type="file" accept=".xlsx,.xls" :disabled="leyendo" @change="elegirExcel" /></label>
    <div v-if="leyendo" class="aviso info">Leyendo el archivo…</div>
    <template v-if="plan">
      <div class="aviso info">
        <b>Vista previa.</b> Hojas leídas: {{ plan.hojas.join(', ') }}.<br />
        {{ plan.miembros.length }} miembros ({{ plan.miembros.filter((m) => !m.activo).length }} inactivos) · {{ plan.pagos.length }} pagos identificados por miembro · {{ plan.ingresos.length }} otros ingresos · {{ plan.egresos.length }} egresos · {{ plan.tasas.length }} tasas diarias.<br />
        Ingresos {{ bs(totalesPlan.ingBs) }} + {{ usd(totalesPlan.ingUsd) }} en efectivo · Egresos {{ bs(totalesPlan.egBs) }} + {{ usd(totalesPlan.egUsd) }} en efectivo.<br />
        Saldo final según el Excel: {{ bs(plan.saldoFinalBs) }} y {{ usd(plan.saldoFinalUSD) }}. Movimientos del {{ fecha(plan.inicio) }} al {{ fecha(plan.corte) }}.
      </div>
      <div v-for="a in plan.avisos" :key="a" class="aviso warn">{{ a }}</div>
      <div class="aviso error">Al cargar se <b>reemplazan</b> miembros, pagos, ingresos, egresos, préstamos y tasas actuales. Los usuarios del Tesorero y del Venerable se conservan. Descargue antes un respaldo si tiene datos que quiera guardar.</div>
      <label class="check"><input v-model="seguro" type="checkbox" /> Entiendo que se reemplazan los datos actuales</label>
      <div class="acciones">
        <button class="btn" :disabled="!seguro" @click="aplicarExcel">Cargar estos datos</button>
        <button class="btn sec" @click="plan = null">Cancelar</button>
      </div>
    </template>
  </div>

  <form class="card grid" @submit.prevent="guardarCfg">
    <h2>Datos de la Logia y cuotas</h2>
    <div class="fila">
      <label>Nombre de la Logia (encabezado de informes) <input v-model="cfg.logia" /></label>
      <label>Oriente / ciudad <input v-model="cfg.oriente" /></label>
    </div>
    <div class="fila">
      <label>Tesorero (firma) <input v-model="cfg.tesorero" /></label>
      <label>Venerable Maestro (firma) <input v-model="cfg.venerable" /></label>
    </div>
    <div class="fila">
      <label>Cuota mensual general (USD) <input v-model="cfg.cuotaGeneral" type="number" step="0.01" min="0" /></label>
      <label>Día de vencimiento de la cuota <input v-model="cfg.diaVencimiento" type="number" min="1" max="28" /></label>
      <label>Cobrar cuotas desde el mes <input v-model="cfg.inicioCobro" type="month" /></label>
    </div>
    <div class="acciones"><button class="btn">Guardar</button></div>
  </form>

  <div class="card">
    <div class="acciones" style="margin-bottom: 8px"><h2 style="margin: 0">Cuentas de la Logia (caja y bancos)</h2>
      <button class="btn sec sm der" @click="cuenta = { nombre: '', banco: '', moneda: 'Bs', numero: '' }">+ Cuenta</button></div>
    <table>
      <thead><tr><th>Nombre</th><th>Banco</th><th>N.º</th><th>Moneda</th><th class="n">Saldo</th><th></th></tr></thead>
      <tbody><tr v-for="c in db.cuentas" :key="c.id"><td>{{ c.nombre }}</td><td>{{ c.banco }}</td><td>{{ c.numero }}</td><td>{{ c.moneda }}</td><td class="n">{{ db.saldoCuenta(c.id) }}</td>
        <td><button class="btn sec sm" @click="cuenta = { ...c }">Editar</button></td></tr></tbody>
    </table>
  </div>

  <div class="card">
    <div class="acciones" style="margin-bottom: 8px"><h2 style="margin: 0">Usuarios</h2>
      <button v-if="!db.modoServidor" class="btn sec sm der" @click="nuevoUsuario = { usuario: '', clave: '', rol: 'venerable', nombre: '', miembroId: null }; error = ''">+ Usuario</button></div>
    <p class="muted">Solo el Tesorero y el Venerable Maestro tienen acceso completo. Los miembros entran por «Primer ingreso» si están en la lista blanca (Miembros), y solo ven su propia cuenta.</p>
    <template v-if="db.modoServidor">
      <p class="muted">Cuentas creadas en el servidor. Puede cambiar el rol de cada una y unirla con la ficha del hermano (así un administrador que también es Vigilante puede llenar la asistencia y ver «Mis datos»). Para que alguien entre como Tesorero o Venerable Maestro, agregue su correo abajo y pídale que use «Primer ingreso».</p>
      <div class="tabla-wrap"><table>
        <thead><tr><th>Correo</th><th>Nombre</th><th>Rol</th><th>Ficha de miembro</th></tr></thead>
        <tbody><tr v-for="u in db.usuarios" :key="u.id"><td>{{ usuarioVisible(u.usuario) }}</td><td>{{ u.nombre || (u.miembroId ? db.nombreMiembro(u.miembroId) : '—') }}</td>
          <td><select :value="u.rol" :disabled="u.id === db.usuario.id" @change="cambiarRol(u, $event.target.value)"><option v-for="(v, k) in ROLES" :key="k" :value="k">{{ v }}</option></select></td>
          <td><select :value="u.miembroId || ''" @change="vincular(u, $event.target.value)"><option value="">Sin vincular</option><option v-for="m in [...db.miembros].sort((a, b) => a.nombre.localeCompare(b.nombre))" :key="m.id" :value="m.id">{{ m.nombre }}</option></select></td></tr></tbody>
      </table></div>
      <h3 style="margin-top: 16px">Correos autorizados como administradores</h3>
      <table><tbody>
        <tr v-for="a in admins" :key="a.correo"><td>{{ a.correo }}</td><td>{{ ROLES[a.rol] }}</td><td><button class="btn peligro sm" @click="quitarAdmin(a.correo)">Quitar</button></td></tr>
      </tbody></table>
      <form class="fila" style="margin-top: 8px" @submit.prevent="agregarAdmin">
        <label>Correo <input v-model="nuevoAdmin.correo" type="email" required /></label>
        <label>Rol <select v-model="nuevoAdmin.rol"><option value="tesorero">Tesorero</option><option value="venerable">Venerable Maestro</option></select></label>
        <button class="btn sec">Autorizar</button>
      </form>
    </template>
    <div v-else class="tabla-wrap"><table>
      <thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Miembro</th><th></th></tr></thead>
      <tbody><tr v-for="u in db.usuarios" :key="u.id"><td>{{ u.usuario }}</td><td>{{ u.nombre }}</td><td>{{ ROLES[u.rol] }}</td><td>{{ u.miembroId ? db.nombreMiembro(u.miembroId) : '—' }}</td>
        <td class="acciones">
          <button class="btn sec sm" @click="claveDe = { id: u.id, usuario: u.usuario, clave: '' }; error = ''">Cambiar contraseña</button>
          <button v-if="u.id !== db.sesion" class="btn peligro sm" @click="confirmar('¿Eliminar el usuario ' + u.usuario + '?') && db.eliminarUsuario(u.id)">Eliminar</button>
        </td></tr></tbody>
    </table></div>
  </div>

  <div class="card">
    <h2>Meses cerrados</h2>
    <p class="muted">Se cierran desde Reportes → Mensual. Un mes cerrado no admite cambios.</p>
    <div class="acciones">
      <span v-for="m in db.mesesCerrados" :key="m" class="badge b-neu" style="text-transform: capitalize">{{ nombreMes(m) }}</span>
      <span v-if="!db.mesesCerrados.length" class="muted">Ninguno</span>
    </div>
  </div>

  <div class="card grid">
    <h2>Respaldo de datos</h2>
    <div v-if="db.modoServidor" class="aviso info">Los datos están guardados en el servidor (Supabase). El respaldo descarga una copia completa por seguridad.</div>
    <div v-else class="aviso warn">En esta versión los datos se guardan en este navegador. Descargue un respaldo con frecuencia (por ejemplo, cada semana) y guárdelo en un lugar seguro.</div>
    <div class="acciones">
      <button class="btn" @click="respaldo">Descargar respaldo</button>
      <label class="btn sec" style="flex-direction: row; color: var(--azul)">Restaurar respaldo<input type="file" accept="application/json" style="display: none" @change="restaurar" /></label>
      <button v-if="!db.modoServidor" class="btn peligro der" @click="borrarTodo">Borrar todos los datos</button>
    </div>
  </div>

  <Modal v-if="cuenta" :titulo="cuenta.id ? 'Editar cuenta' : 'Nueva cuenta'" @cerrar="cuenta = null">
    <form class="grid" @submit.prevent="guardarCuenta">
      <label>Nombre <input v-model="cuenta.nombre" required placeholder="Ej.: Cuenta corriente Banesco" /></label>
      <label>Banco <input v-model="cuenta.banco" required /></label>
      <label>Número de cuenta (opcional) <input v-model="cuenta.numero" /></label>
      <label>Moneda <select v-model="cuenta.moneda" :disabled="!!cuenta.id"><option value="Bs">Bs</option><option value="USD">USD</option></select></label>
      <div class="acciones"><button class="btn">Guardar</button></div>
    </form>
  </Modal>

  <Modal v-if="nuevoUsuario" titulo="Nuevo usuario" @cerrar="nuevoUsuario = null">
    <form class="grid" @submit.prevent="crearUsuario">
      <div v-if="error" class="aviso error">{{ error }}</div>
      <label>Nombre <input v-model="nuevoUsuario.nombre" required /></label>
      <label>Usuario <input v-model="nuevoUsuario.usuario" required /></label>
      <label>Contraseña <input v-model="nuevoUsuario.clave" required minlength="4" /></label>
      <label>Rol <select v-model="nuevoUsuario.rol"><option value="tesorero">Tesorero</option><option value="venerable">Venerable Maestro</option></select></label>
      <label>Vincular a miembro (opcional)
        <select v-model="nuevoUsuario.miembroId"><option :value="null">Ninguno</option><option v-for="m in db.miembros" :key="m.id" :value="m.id">{{ m.nombre }}</option></select>
      </label>
      <div class="acciones"><button class="btn">Crear</button></div>
    </form>
  </Modal>

  <Modal v-if="claveDe" :titulo="'Cambiar contraseña de ' + claveDe.usuario" @cerrar="claveDe = null">
    <form class="grid" @submit.prevent="cambiarClave">
      <div v-if="error" class="aviso error">{{ error }}</div>
      <label>Nueva contraseña <input v-model="claveDe.clave" type="password" required /></label>
      <div class="acciones"><button class="btn">Guardar</button></div>
    </form>
  </Modal>
</template>

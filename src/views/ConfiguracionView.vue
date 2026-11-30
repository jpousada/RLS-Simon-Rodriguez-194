<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDb, ROLES } from '../stores/db'
import { descargar, hoy, nombreMes } from '../utils/format'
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
      <button class="btn sec sm der" @click="nuevoUsuario = { usuario: '', clave: '', rol: 'auditor', nombre: '', miembroId: null }; error = ''">+ Usuario</button></div>
    <p class="muted">Para dar acceso a un miembro use el botón «Crear acceso» en la lista de Miembros.</p>
    <div class="tabla-wrap"><table>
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
    <div class="aviso warn">En esta versión los datos se guardan en este navegador. Descargue un respaldo con frecuencia (por ejemplo, cada semana) y guárdelo en un lugar seguro.</div>
    <div class="acciones">
      <button class="btn" @click="respaldo">Descargar respaldo</button>
      <label class="btn sec" style="flex-direction: row; color: var(--azul)">Restaurar respaldo<input type="file" accept="application/json" style="display: none" @change="restaurar" /></label>
      <button class="btn peligro der" @click="borrarTodo">Borrar todos los datos</button>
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
      <label>Rol <select v-model="nuevoUsuario.rol"><option v-for="(v, k) in ROLES" :key="k" :value="k">{{ v }}</option></select></label>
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

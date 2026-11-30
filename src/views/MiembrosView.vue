<script setup>
import { ref, computed } from 'vue'
import { useDb } from '../stores/db'
import { usd, hoy } from '../utils/format'
import Modal from '../components/Modal.vue'
import Estado from '../components/Estado.vue'

const db = useDb()
const editando = ref(null)
const error = ref('')
const cuenta = ref(null)
const buscar = ref('')

const lista = computed(() => db.miembros
  .filter((m) => !buscar.value || m.nombre.toLowerCase().includes(buscar.value.toLowerCase()) || (m.cedula || '').includes(buscar.value))
  .map((m) => ({ m, e: db.estadoCuotas(m.id), u: db.usuarios.find((u) => u.miembroId === m.id) }))
  .sort((a, b) => a.m.nombre.localeCompare(b.m.nombre)))

function nuevo() {
  editando.value = { nombre: '', cedula: '', grado: 'Maestro', telefono: '', correo: '', fechaIngreso: hoy(), cuotaPersonal: '', activo: true }
  error.value = ''
}
function guardar() {
  error.value = ''
  if (!editando.value.nombre.trim()) return (error.value = 'El nombre es obligatorio')
  db.guardarMiembro(editando.value)
  editando.value = null
}
function abrirCuenta(m) {
  const base = m.nombre.split(' ')
  cuenta.value = { miembro: m, usuario: ((base[0]?.[0] || '') + (base[1] || base[0] || '')).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''), clave: '' }
  error.value = ''
}
async function crearCuenta() {
  error.value = ''
  try {
    if (cuenta.value.clave.length < 4) throw new Error('La contraseña debe tener al menos 4 caracteres')
    await db.crearUsuario({ usuario: cuenta.value.usuario, clave: cuenta.value.clave, rol: 'miembro', miembroId: cuenta.value.miembro.id, nombre: cuenta.value.miembro.nombre })
    cuenta.value = null
  } catch (e) { error.value = e.message }
}
</script>

<template>
  <div class="acciones" style="margin-bottom: 12px">
    <h1 style="margin: 0">Miembros</h1>
    <button v-if="db.esTesorero" class="btn der" @click="nuevo">+ Agregar miembro</button>
  </div>
  <div class="card fila"><label>Buscar <input v-model="buscar" placeholder="Nombre o cédula" /></label></div>

  <div class="card tabla-wrap">
    <table>
      <thead><tr><th>Nombre</th><th>Cédula</th><th>Grado</th><th>Teléfono</th><th class="n">Cuota</th><th class="n">Deuda cuotas</th><th>Estado</th><th>Acceso</th><th></th></tr></thead>
      <tbody>
        <tr v-for="{ m, e, u } in lista" :key="m.id">
          <td><RouterLink :to="'/estado-cuenta/' + m.id">{{ m.nombre }}</RouterLink></td>
          <td>{{ m.cedula }}</td><td>{{ m.grado }}</td><td>{{ m.telefono }}</td>
          <td class="n">{{ usd(e.cuota) }}</td>
          <td class="n" :style="{ color: e.deuda > 0 ? 'var(--rojo)' : '' }">{{ usd(e.deuda) }}</td>
          <td><Estado v-if="!m.activo" v="inactivo" /><Estado v-else :v="e.atrasados ? 'atrasado' : 'pagado'" /></td>
          <td>
            <span v-if="u" class="muted">{{ u.usuario }}</span>
            <button v-else-if="db.esTesorero" class="btn sec sm" @click="abrirCuenta(m)">Crear acceso</button>
          </td>
          <td><button v-if="db.esTesorero" class="btn sec sm" @click="editando = { ...m }; error = ''">Editar</button></td>
        </tr>
        <tr v-if="!lista.length"><td colspan="9" class="vacio">No hay miembros registrados</td></tr>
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
        <label>Cuota mensual propia (USD)
          <input v-model="editando.cuotaPersonal" type="number" step="0.01" min="0" :placeholder="'General: ' + db.config.cuotaGeneral" />
        </label>
      </div>
      <label class="check"><input v-model="editando.activo" type="checkbox" /> Miembro activo</label>
      <div class="acciones"><button class="btn">Guardar</button></div>
    </form>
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

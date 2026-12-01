<script setup>
import { ref } from 'vue'
import { useDb, ROLES, CAMPOS_EDITABLES, usuarioVisible } from '../stores/db'
import { CARGOS } from '../utils/formatoMiembros'
import { fecha, fechaHora } from '../utils/format'

const db = useDb()
const m = db.miembroActual
const f = ref(Object.fromEntries(Object.keys(CAMPOS_EDITABLES).map((k) => [k, m?.[k] || ''])))
const ok = ref('')
const error = ref('')

function guardar() {
  ok.value = ''
  error.value = ''
  try {
    db.editarMisDatos(f.value)
    ok.value = 'Sus datos quedaron guardados.'
  } catch (e) {
    error.value = e.message
  }
}
</script>

<template>
  <h1>Mis datos</h1>
  <div v-if="!m" class="aviso warn">Su usuario no está vinculado a una ficha de miembro. Pida al Tesorero que lo vincule.</div>
  <template v-else>
    <div v-if="ok" class="aviso ok">{{ ok }}</div>
    <div v-if="error" class="aviso error">{{ error }}</div>
    <div class="card">
      <h2>Ficha en el Taller</h2>
      <table>
        <tbody>
          <tr><th>Nombre</th><td>{{ m.nombre }}</td></tr>
          <tr><th>Cédula</th><td>{{ m.cedula || '—' }}</td></tr>
          <tr><th>Grado</th><td>{{ m.grado || '—' }}<span v-if="m.cargo"> · {{ CARGOS[m.cargo] }}</span></td></tr>
          <tr><th>Iniciación</th><td>{{ fecha(m.fechaIniciacion || '') || '—' }}</td></tr>
          <tr><th>Aumento de salario</th><td>{{ fecha(m.fechaAumento || '') || '—' }}</td></tr>
          <tr><th>Exaltación</th><td>{{ fecha(m.fechaExaltacion || '') || '—' }}</td></tr>
          <tr><th>Usuario para entrar</th><td>{{ usuarioVisible(db.usuario?.usuario) || m.correo || '—' }} <RouterLink v-if="db.modoServidor" to="/cambiar-clave" class="no-print" style="margin-left: 8px">Cambiar mi contraseña</RouterLink></td></tr>
          <tr><th>Correo para avisos y recibos</th><td>{{ m.correo || 'Sin correo (pida al Tesorero que lo agregue)' }}</td></tr>
          <tr><th>Cargo en la página</th><td>{{ ROLES[db.rol] }}</td></tr>
          <tr v-if="m.fechaIngreso"><th>Fecha de ingreso</th><td>{{ fecha(m.fechaIngreso) }}</td></tr>
        </tbody>
      </table>
      <p class="muted">Si su nombre, cédula, grado o fechas están mal, avise al Tesorero para que los corrija.</p>
    </div>
    <form class="card grid" @submit.prevent="guardar">
      <h2>Datos de contacto (puede editarlos usted)</h2>
      <div class="fila">
        <label>{{ CAMPOS_EDITABLES.telefono }} <input v-model="f.telefono" inputmode="tel" /></label>
        <label>{{ CAMPOS_EDITABLES.fechaNacimiento }} <input v-model="f.fechaNacimiento" type="date" /></label>
        <label>{{ CAMPOS_EDITABLES.profesion }} <input v-model="f.profesion" /></label>
      </div>
      <label>{{ CAMPOS_EDITABLES.direccion }} <input v-model="f.direccion" /></label>
      <label>{{ CAMPOS_EDITABLES.emergencia }} <input v-model="f.emergencia" placeholder="Nombre y teléfono" /></label>
      <div v-if="m.actualizadoEn" class="muted">Última actualización: {{ fechaHora(m.actualizadoEn) }}</div>
      <div class="acciones"><button class="btn">Guardar mis datos</button></div>
    </form>
  </template>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useDb } from '../stores/db'
import { fechaHora } from '../utils/format'
const db = useDb()
const buscar = ref('')
const lista = computed(() => db.auditoria.filter((a) => !buscar.value || (a.usuario + a.accion + a.detalle).toLowerCase().includes(buscar.value.toLowerCase())).slice(0, 500))
</script>
<template>
  <h1>Registro de auditoría</h1>
  <p class="muted">Cada cambio queda anotado: quién, qué y cuándo.</p>
  <div class="card fila"><label>Buscar <input v-model="buscar" placeholder="Usuario, acción o detalle" /></label></div>
  <div class="card tabla-wrap">
    <table>
      <thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr></thead>
      <tbody>
        <tr v-for="a in lista" :key="a.id"><td style="white-space: nowrap">{{ fechaHora(a.fecha) }}</td><td>{{ a.usuario }}</td><td>{{ a.accion }}</td><td>{{ a.detalle }}</td></tr>
        <tr v-if="!lista.length"><td colspan="4" class="vacio">Sin registros</td></tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { leerArchivo } from '../utils/format'
const modelo = defineModel()
defineProps({ etiqueta: { type: String, default: 'Comprobante (foto o PDF)' } })
const error = ref('')
async function elegir(ev) {
  error.value = ''
  const f = ev.target.files[0]
  if (!f) return
  try {
    modelo.value = await leerArchivo(f)
  } catch (e) {
    error.value = e.message
    ev.target.value = ''
  }
}
</script>
<template>
  <label>
    {{ etiqueta }}
    <input type="file" accept="image/*,application/pdf" @change="elegir" />
    <span v-if="modelo" class="muted">Adjunto: {{ modelo.nombre }} <a href="#" @click.prevent="modelo = null">quitar</a></span>
    <span v-if="error" style="color: var(--rojo)">{{ error }}</span>
  </label>
</template>

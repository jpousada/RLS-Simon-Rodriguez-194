<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDb } from '../stores/db'

const db = useDb()
const router = useRouter()
const obligatorio = !!db.perfil?.clave_temporal
const clave = ref('')
const clave2 = ref('')
const error = ref('')
const listo = ref(false)

async function guardar() {
  error.value = ''
  if (clave.value.length < 6) return (error.value = 'La contraseña debe tener al menos 6 caracteres')
  if (clave.value !== clave2.value) return (error.value = 'Las contraseñas no coinciden')
  if (obligatorio && db.miembroActual?.cedula && clave.value.replace(/\D/g, '') === String(db.miembroActual.cedula).replace(/\D/g, '')) return (error.value = 'La nueva contraseña no puede ser su cédula')
  try {
    await db.cambiarMiClave(clave.value)
    listo.value = true
    setTimeout(() => router.push('/'), 1200)
  } catch (e) {
    error.value = e.message
  }
}
</script>

<template>
  <div class="card grid" style="max-width: 460px">
    <h1 style="margin: 0">{{ obligatorio ? 'Bienvenido: cree su contraseña' : 'Cambiar mi contraseña' }}</h1>
    <p v-if="obligatorio" class="muted" style="margin: 0">Entró con su cédula como contraseña. Por seguridad, elija ahora una contraseña propia. De aquí en adelante entrará con su cédula y esta nueva contraseña.</p>
    <div v-if="listo" class="aviso ok">Contraseña guardada.</div>
    <form v-else class="grid" @submit.prevent="guardar">
      <div v-if="error" class="aviso error">{{ error }}</div>
      <label>Nueva contraseña (mínimo 6 caracteres) <input v-model="clave" type="password" autocomplete="new-password" required /></label>
      <label>Repetir contraseña <input v-model="clave2" type="password" autocomplete="new-password" required /></label>
      <button class="btn">Guardar contraseña</button>
    </form>
  </div>
</template>

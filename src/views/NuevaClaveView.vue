<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDb } from '../stores/db'

const db = useDb()
const router = useRouter()
let datos = null
try { datos = JSON.parse(sessionStorage.getItem('recuperacion') || 'null') } catch { datos = null }
const vencido = !datos || !!datos.error_description || datos.type !== 'recovery'
const clave = ref('')
const clave2 = ref('')
const error = ref('')
const listo = ref(false)
const guardando = ref(false)

async function guardar() {
  error.value = ''
  if (clave.value.length < 6) return (error.value = 'La contraseña debe tener al menos 6 caracteres')
  if (clave.value !== clave2.value) return (error.value = 'Las contraseñas no coinciden')
  guardando.value = true
  try {
    await db.cambiarClaveConEnlace(datos, clave.value)
    try { sessionStorage.removeItem('recuperacion') } catch { /* nada */ }
    listo.value = true
    setTimeout(() => router.push('/'), 1500)
  } catch (e) {
    error.value = e.message
  } finally {
    guardando.value = false
  }
}
</script>

<template>
  <div style="min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 16px; background: linear-gradient(160deg, #1f3a5f, #2c5282)">
    <div class="card" style="width: 100%; max-width: 400px; margin: 0">
      <h1 style="margin: 0 0 4px">Nueva contraseña</h1>
      <div class="muted" style="margin-bottom: 12px">Tesorería · R∴L∴S∴ Simón Rodríguez N.º 194</div>
      <template v-if="vencido">
        <div class="aviso error">El enlace venció o ya se usó. Los enlaces duran una hora y sirven una sola vez.</div>
        <RouterLink to="/entrar" class="btn" style="text-align: center">Pedir un enlace nuevo</RouterLink>
      </template>
      <div v-else-if="listo" class="aviso ok">Contraseña guardada. Entrando…</div>
      <form v-else class="grid" @submit.prevent="guardar">
        <div v-if="error" class="aviso error">{{ error }}</div>
        <label>Nueva contraseña (mínimo 6 caracteres) <input v-model="clave" type="password" autocomplete="new-password" required /></label>
        <label>Repetir contraseña <input v-model="clave2" type="password" autocomplete="new-password" required /></label>
        <button class="btn" :disabled="guardando">Guardar y entrar</button>
      </form>
    </div>
  </div>
</template>

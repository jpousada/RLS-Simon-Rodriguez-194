<script setup>
// v13: verificación «¿Es usted una persona?» de Cloudflare Turnstile (gratis).
// Solo se activa si existe VITE_TURNSTILE_SITE_KEY (en .env.local o en Vercel).
// Casi siempre es invisible: solo muestra una casilla si Cloudflare tiene dudas.
// El servidor (Supabase → Attack Protection → CAPTCHA) comprueba el token en cada entrada.
import { onBeforeUnmount, onMounted, ref } from 'vue'

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || ''
const token = defineModel({ type: String, default: '' })
const caja = ref(null)
const error = ref('')
let widget = null

function cargarScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!window.__turnstilePromesa) {
    window.__turnstilePromesa = new Promise((res, rej) => {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.onload = () => res(window.turnstile)
      s.onerror = () => { window.__turnstilePromesa = null; rej(new Error('No se pudo cargar la verificación de seguridad. Revise su conexión y recargue la página.')) }
      document.head.appendChild(s)
    })
  }
  return window.__turnstilePromesa
}

onMounted(async () => {
  if (!SITE_KEY) return
  try {
    const ts = await cargarScript()
    if (!caja.value) return
    widget = ts.render(caja.value, {
      sitekey: SITE_KEY,
      language: 'es',
      appearance: 'interaction-only',
      callback: (t) => { token.value = t; error.value = '' },
      'expired-callback': () => { token.value = ''; ts.reset(widget) },
      'error-callback': () => { token.value = ''; error.value = 'La verificación de seguridad falló. Recargue la página e intente de nuevo.' },
    })
  } catch (e) {
    error.value = e.message
  }
})
onBeforeUnmount(() => { if (widget !== null && window.turnstile) window.turnstile.remove(widget) })

// Cada token sirve una sola vez: después de cada intento se pide uno nuevo
function reiniciar() {
  token.value = ''
  if (widget !== null && window.turnstile) window.turnstile.reset(widget)
}
defineExpose({ reiniciar, activo: !!SITE_KEY })
</script>

<template>
  <div v-if="SITE_KEY" class="captcha">
    <div ref="caja"></div>
    <div v-if="error" class="aviso error" style="margin: 6px 0 0">{{ error }}</div>
  </div>
</template>

<style scoped>
.captcha { display: flex; flex-direction: column; align-items: center; }
.captcha:empty { display: none; }
</style>

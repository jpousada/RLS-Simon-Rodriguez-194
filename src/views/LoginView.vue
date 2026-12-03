<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useDb } from '../stores/db'
import { cargarDemo } from '../utils/demo'
import Captcha from '../components/Captcha.vue'

const db = useDb()
const router = useRouter()
const primeraVez = computed(() => !db.modoServidor && db.usuarios.length === 0)
const info = ref('')
const usuario = ref('')
const clave = ref('')
const clave2 = ref('')
const nombre = ref('')
const error = ref('')
const cargando = ref(false)
const modo = ref('entrar') // entrar | registro | recuperar
const correoRec = ref('')
const reg = ref({ cedula: '', correo: '', clave: '', clave2: '' })
const logo = ref(true)
const logoUrl = import.meta.env.BASE_URL + "logo-logia.jpg" // archivo en public/
// v13: verificación de Cloudflare Turnstile (si está configurada)
const captcha = ref('')
const captchaRef = ref(null)
const enviando = ref(false)
async function tokenCaptcha() {
  if (!captchaRef.value?.activo) return undefined
  // Normalmente el token llega solo en 1 o 2 segundos; se espera hasta 10
  for (let i = 0; i < 50 && !captcha.value; i++) await new Promise((r) => setTimeout(r, 200))
  if (!captcha.value) throw new Error('Falta completar la verificación de seguridad (la casilla de Cloudflare). Márquela y vuelva a intentarlo.')
  return captcha.value
}
// Envuelve cada envío: pide el token, evita doble clic y renueva el token al terminar
async function conCaptcha(fn) {
  if (enviando.value) return
  error.value = ''
  enviando.value = true
  try {
    await fn(await tokenCaptcha())
  } catch (e) {
    error.value = e.message
  } finally {
    enviando.value = false
    captchaRef.value?.reiniciar()
  }
}

async function registrarse() {
  error.value = ''
  if (reg.value.clave !== reg.value.clave2) return (error.value = 'Las contraseñas no coinciden')
  await conCaptcha(async (token) => {
    const r = await db.registrarse(reg.value, token)
    if (r === 'confirmar') {
      info.value = 'Le enviamos un correo para confirmar su cuenta. Ábralo, pulse el enlace y luego vuelva aquí para entrar.'
      modo.value = 'entrar'
      usuario.value = reg.value.correo
      return
    }
    router.push('/')
  })
}

async function entrar() {
  await conCaptcha(async (token) => {
    await db.entrar(usuario.value, clave.value, token)
    router.push('/')
  })
}

async function recuperar() {
  info.value = ''
  await conCaptcha(async (token) => {
    await db.pedirCambioClave(correoRec.value, token)
    info.value = `Si ${correoRec.value} tiene una cuenta, le llegará en unos minutos un correo para crear una nueva contraseña. Revise también la carpeta de spam.`
    modo.value = 'entrar'
    usuario.value = correoRec.value
  })
}

async function crearTesorero() {
  error.value = ''
  if (clave.value.length < 4) return (error.value = 'La contraseña debe tener al menos 4 caracteres')
  if (clave.value !== clave2.value) return (error.value = 'Las contraseñas no coinciden')
  try {
    await db.crearUsuario({ usuario: usuario.value, clave: clave.value, rol: 'tesorero', nombre: nombre.value })
    db.guardarConfig({ tesorero: nombre.value })
    await db.entrar(usuario.value, clave.value)
    router.push('/configuracion')
  } catch (e) {
    error.value = e.message
  }
}

async function demo() {
  cargando.value = true
  await cargarDemo(db)
  await db.entrar('tesorero', '1234')
  router.push('/')
}
</script>

<template>
  <div style="min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 16px; background: linear-gradient(160deg, #1f3a5f, #2c5282)">
    <div class="card" style="width: 100%; max-width: 400px; margin: 0">
      <div style="text-align: center; margin-bottom: 16px">
        <img v-if="logo" :src="logoUrl" alt="" style="width: 84px; height: 84px; object-fit: contain" @error="logo = false" />
        <div v-else style="font-size: 2rem; color: var(--oro)">⚖</div>
        <h1 style="margin: 4px 0">Tesorería</h1>
        <div class="muted">R∴L∴S∴ Simón Rodríguez N.º 194</div>
      </div>

      <div v-if="error" class="aviso error">{{ error }}</div>
      <div v-if="info" class="aviso ok">{{ info }}</div>

      <template v-if="!primeraVez">
        <button v-if="db.modoServidor && modo !== 'recuperar'" type="button" class="btn sec" style="width: 100%; margin-bottom: 12px" @click="modo = 'recuperar'; error = ''; info = ''; correoRec = usuario">🔑 ¿Olvidó su contraseña?</button>
        <div class="tabs" style="margin-bottom: 12px">
          <button class="tab" :class="{ activo: modo === 'entrar' }" @click="modo = 'entrar'; error = ''">Entrar</button>
          <button class="tab" :class="{ activo: modo === 'registro' }" @click="modo = 'registro'; error = ''">Primer ingreso</button>
        </div>
        <form v-if="modo === 'entrar'" class="grid" @submit.prevent="entrar">
          <label>{{ db.modoServidor ? 'Correo o cédula' : 'Cédula, correo o usuario' }} <input v-model="usuario" type="text" autocomplete="username" required /></label>
          <label>Contraseña <input v-model="clave" type="password" autocomplete="current-password" required /></label>
          <button class="btn" :disabled="enviando">{{ enviando ? 'Entrando…' : 'Entrar' }}</button>
          <p v-if="db.modoServidor" class="muted" style="margin: 0">¿Primera vez? Use la pestaña «Primer ingreso». Si el Tesorero le creó el acceso, escriba su cédula en ambos campos.</p>
        </form>
        <form v-else-if="modo === 'recuperar'" class="grid" @submit.prevent="recuperar">
          <p class="muted" style="margin: 0">Escriba el correo con el que entra a la página. Le enviaremos un enlace para crear una nueva contraseña. Si no tiene correo o no recuerda cuál usó, pida ayuda al Tesorero.</p>
          <label>Correo <input v-model="correoRec" type="text" autocomplete="username" required /></label>
          <button class="btn" :disabled="enviando">Enviarme el enlace</button>
          <a href="#" style="text-align: center" @click.prevent="modo = 'entrar'; error = ''">Volver a «Entrar»</a>
        </form>
        <form v-else class="grid" @submit.prevent="registrarse">
          <p class="muted" style="margin: 0">Solo para miembros del Taller (y para el Tesorero y el Venerable Maestro la primera vez). Escriba su cédula (debe ser miembro activo del Taller), el correo con el que entrará de ahora en adelante y elija su contraseña. Su correo quedará guardado en su ficha.</p>
          <label>Cédula <input v-model="reg.cedula" inputmode="numeric" required placeholder="Ej.: 12345678" /></label>
          <label>Correo <input v-model="reg.correo" type="email" required /></label>
          <label>Contraseña (mínimo 6 caracteres) <input v-model="reg.clave" type="password" autocomplete="new-password" required /></label>
          <label>Repetir contraseña <input v-model="reg.clave2" type="password" autocomplete="new-password" required /></label>
          <button class="btn" :disabled="enviando">Crear mi acceso</button>
        </form>
        <Captcha ref="captchaRef" v-model="captcha" style="margin-top: 12px" />
      </template>

      <template v-else>
        <div class="aviso info">Primera vez: cree la cuenta del Tesorero, o pruebe la aplicación con datos de ejemplo.</div>
        <form class="grid" @submit.prevent="crearTesorero">
          <label>Nombre del Tesorero <input v-model="nombre" required /></label>
          <label>Usuario <input v-model="usuario" required /></label>
          <label>Contraseña <input v-model="clave" type="password" required /></label>
          <label>Repetir contraseña <input v-model="clave2" type="password" required /></label>
          <button class="btn">Crear cuenta y empezar</button>
        </form>
        <div style="text-align: center; margin: 14px 0 6px" class="muted">o</div>
        <button class="btn sec" style="width: 100%" :disabled="cargando" @click="demo">Probar con datos de ejemplo</button>
        <p class="muted" style="margin-top: 8px">Usuarios de ejemplo: <b>tesorero</b>, <b>venerable</b> y <b>jperez</b> (miembro), todos con contraseña <b>1234</b>. Para cargar los datos reales, entre como Tesorero y use Configuración → Importar desde Excel.</p>
      </template>
    </div>
  </div>
</template>

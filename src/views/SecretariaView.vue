<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useDb } from '../stores/db'
import { fecha } from '../utils/format'
import { numeroSR, MEMBRETE_INICIAL, horaBonita } from '../utils/convocatoria'
import Modal from '../components/Modal.vue'

const db = useDb()
const router = useRouter()
const error = ref('')
const ok = ref('')
const tenidas = computed(() => db.tenidas.filter((t) => t.id !== '_membrete').sort((a, b) => (b.dia || '').localeCompare(a.dia || '')))
const asistentes = (t) => Object.keys(db.marcasDeTenida(t.id)).length
const puedeEditar = computed(() => db.puede('secretaria', 'editar'))
const puedeCrear = computed(() => db.puede('secretaria', 'crear'))

// Designar Secretario (solo VM y Tesorero)
const maestros = computed(() => db.miembros.filter((m) => m.activo !== false && m.grado === 'Maestro').sort((a, b) => a.nombre.localeCompare(b.nombre)))
const secretario = computed(() => db.miembros.find((m) => m.cargo === 'secretario'))
const orador = computed(() => db.miembros.find((m) => m.cargo === 'orador'))
function designar(id, cargo = 'secretario') {
  error.value = ''
  ok.value = ''
  try { db.designarCargo(cargo, id); ok.value = (cargo === 'orador' ? 'Orador Fiscal' : 'Secretario') + ' designado.' } catch (e) { error.value = e.message }
}

const nueva = () => router.push('/secretaria/nueva')

// Membrete, firma y sello del Secretario
const membrete = ref(null)
function abrirMembrete() { membrete.value = { ...MEMBRETE_INICIAL, ...(db.tenidas.find((t) => t.id === '_membrete') || {}) } }
function leerPng(ev, campo) {
  const f = ev.target.files[0]
  if (!f) return
  const r = new FileReader()
  r.onload = () => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 500 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      membrete.value[campo] = c.toDataURL('image/png')
    }
    img.src = r.result
  }
  r.readAsDataURL(f)
}
function guardarMembrete() {
  try { db.guardarMembrete(membrete.value); membrete.value = null; ok.value = 'Membrete guardado.' } catch (e) { error.value = e.message }
}
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">Secretaría</h1>
    <div class="acciones der">
      <button v-if="puedeEditar" class="btn sec" @click="abrirMembrete">Membrete, firma y sello</button>
      <button v-if="puedeCrear" class="btn" @click="nueva">+ Nueva tenida</button>
    </div>
  </div>
  <div v-if="ok" class="aviso ok">{{ ok }}</div>
  <div v-if="error" class="aviso error">{{ error }}</div>

  <div v-if="db.rol === 'venerable'" class="card grid" style="margin-bottom: 12px">
    <h2 style="margin: 0">Designar Secretario y Orador Fiscal</h2>
    <p class="muted" style="margin: 0">El Secretario crea las convocatorias y marca la asistencia de cada tenida. Lo marcado aparece solo en «Asistencia y planchas» de cada grado, donde los Vigilantes completan las planchas.</p>
    <label>Secretario
      <select :value="secretario?.id || ''" @change="designar($event.target.value)"><option value="">— Vacante —</option><option v-for="m in maestros" :key="m.id" :value="m.id">{{ m.nombre }}</option></select>
    </label>
    <label>Orador Fiscal (firma el registro de asistencia de cada convocatoria)
      <select :value="orador?.id || ''" @change="designar($event.target.value, 'orador')"><option value="">— Vacante —</option><option v-for="m in maestros" :key="m.id" :value="m.id">{{ m.nombre }}</option></select>
    </label>
  </div>

  <div class="card tabla-wrap">
    <table>
      <thead><tr><th>SR Nº</th><th>Día de la tenida</th><th>Tipo y grado</th><th>Motivo</th><th class="n">Asistentes</th><th></th></tr></thead>
      <tbody>
        <tr v-for="t in tenidas" :key="t.id">
          <td>{{ numeroSR(t) }}</td><td>{{ fecha(t.dia) }} {{ horaBonita(t.hora) }}</td><td>{{ t.tipo }} · {{ t.grado }}</td><td>{{ t.motivo }}</td>
          <td class="n">{{ asistentes(t) }}</td>
          <td><RouterLink class="btn sec sm" :to="'/secretaria/' + t.id">{{ puedeEditar ? 'Abrir' : 'Ver' }}</RouterLink></td>
        </tr>
        <tr v-if="!tenidas.length"><td colspan="6" class="vacio">Aún no hay tenidas registradas. Pulse «+ Nueva tenida».</td></tr>
      </tbody>
    </table>
  </div>

  <Modal v-if="membrete" titulo="Membrete, firma y sello de las convocatorias" ancho @cerrar="membrete = null">
    <form class="grid" @submit.prevent="guardarMembrete">
      <div class="fila"><label>Lema superior <input v-model="membrete.lema" /></label><label>Segunda línea <input v-model="membrete.lema2" /></label></div>
      <label>Nombre de la Logia <input v-model="membrete.nombre" /></label>
      <label>Línea 1 <input v-model="membrete.linea1" /></label>
      <label>Línea 2 <input v-model="membrete.linea2" /></label>
      <label>Línea 3 (dirección) <input v-model="membrete.linea3" /></label>
      <div class="fila"><label>Oriente <input v-model="membrete.oriente" /></label><label>Cargo bajo la firma <input v-model="membrete.cargoFirma" /></label></div>
      <label>Despedida <input v-model="membrete.despedida" /></label>
      <div class="fila">
        <label>Firma del Secretario (imagen PNG o JPG) <input type="file" accept="image/*" @change="leerPng($event, 'firma')" />
          <span v-if="membrete.firma"><img :src="membrete.firma" style="max-height: 50px" /> <a href="#" @click.prevent="membrete.firma = null">quitar</a></span></label>
        <label>Sello de la Logia (imagen PNG o JPG) <input type="file" accept="image/*" @change="leerPng($event, 'sello')" />
          <span v-if="membrete.sello"><img :src="membrete.sello" style="max-height: 60px" /> <a href="#" @click.prevent="membrete.sello = null">quitar</a></span></label>
      </div>
      <div class="acciones"><button class="btn">Guardar</button><button type="button" class="btn sec" @click="membrete = null">Cancelar</button></div>
    </form>
  </Modal>
</template>

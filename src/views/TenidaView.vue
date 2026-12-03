<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDb } from '../stores/db'
import { fecha, hoy } from '../utils/format'
import { numeroSR, horaBonita, gradosConvocados, TIPOS, GRADO_ABREV } from '../utils/convocatoria'
import ConvocatoriaDoc from '../components/ConvocatoriaDoc.vue'
import { huellaConvocatoria } from '../utils/firmas'
import Encabezado from '../components/Encabezado.vue'

const db = useDb()
const route = useRoute()
const router = useRouter()
// «/secretaria/nueva»: convocatoria en borrador; se crea al pulsar «Guardar convocatoria»
const esNueva = computed(() => route.params.id === 'nueva')
const borrador = () => ({
  fechaEmision: hoy(), tipo: 'Ordinaria', grado: 'Aprendiz', motivo: '', dia: hoy(), hora: '19:00', vestimenta: 'rigor (Corbatín y Guantes Blancos)',
  numero: 1 + Math.max(0, ...db.tenidas.filter((x) => x.anio === hoy().slice(0, 4)).map((x) => Number(x.numero) || 0)),
  venerable: db.config.venerable || '', secretario: db.miembros.find((m) => m.cargo === 'secretario')?.nombre || '', anio: hoy().slice(0, 4),
})
const TRAJES = ['rigor (Corbatín y Guantes Blancos)', 'orden']
const nueva = ref(borrador())
const tenida = computed(() => (esNueva.value ? nueva.value : db.tenidas.find((t) => t.id === route.params.id)))
const membrete = computed(() => db.tenidas.find((t) => t.id === '_membrete') || {})
const puedeEditar = computed(() => db.puede('secretaria', esNueva.value ? 'crear' : 'editar'))
const puedeMarcar = computed(() => !esNueva.value && db.puede('secretaria', 'editar'))
const pestana = ref(route.query.p === 'asistencia' ? 'asistencia' : 'convocatoria')
const error = ref('')
const ok = ref('')

// Formulario de la convocatoria
const f = ref(null)
// v14: la convocatoria se firma solo cuando no hay cambios sin guardar
const sinCambios = computed(() => !f.value || !tenida.value || huellaConvocatoria(f.value) === huellaConvocatoria(tenida.value))
watch(tenida, (t) => { if (t && !f.value) f.value = { ...t } }, { immediate: true })
function guardar() {
  error.value = ''
  ok.value = ''
  try {
    // La lista de asistencia guardada en la tenida no se toca desde el formulario de la convocatoria
    const { asistencia, ...datos } = f.value
    const t = db.guardarTenida(datos)
    f.value = { ...t }
    ok.value = esNueva.value ? 'Tenida creada. Ya puede imprimir la convocatoria y marcar la asistencia.' : 'Convocatoria guardada.'
    if (esNueva.value) router.replace('/secretaria/' + t.id)
  } catch (e) { error.value = e.message }
}
function borrar() {
  if (!window.confirm('¿Eliminar esta tenida y su convocatoria? La asistencia ya marcada queda en «Asistencia y planchas».')) return
  try { db.eliminarTenida(tenida.value.id); router.push('/secretaria') } catch (e) { error.value = e.message }
}

// Lista de asistencia: miembros activos de los grados convocados
const GRUPOS = { Maestro: 'Maestros', Compañero: 'Compañeros', Aprendiz: 'Aprendices' }
const grupos = computed(() => gradosConvocados(tenida.value?.grado).map((g) => ({ grado: g, titulo: GRUPOS[g], lista: db.miembros.filter((m) => m.activo !== false && m.grado === g).sort((a, b) => a.nombre.localeCompare(b.nombre)) })).filter((x) => x.lista.length))
const marcas = ref({})
watch(tenida, (t) => { if (t) marcas.value = { ...db.marcasDeTenida(t.id) } }, { immediate: true })
const presentes = (g) => g.lista.filter((m) => marcas.value[m.id]).length
const total = computed(() => grupos.value.reduce((s, g) => s + presentes(g), 0))
function todos(g, v) { for (const m of g.lista) marcas.value[m.id] = v }
function guardarAsistencia() {
  error.value = ''
  ok.value = ''
  try {
    const n = db.marcarAsistenciaTenida(tenida.value.id, marcas.value)
    ok.value = `Asistencia guardada (${n} presentes). Ya aparece en «Asistencia y planchas» de cada grado.`
  } catch (e) { error.value = e.message }
}
const imprimir = () => window.print()
</script>

<template>
  <div v-if="!tenida" class="aviso warn">No se encontró esta tenida. <RouterLink to="/secretaria">Volver</RouterLink></div>
  <template v-else>
    <div class="acciones no-print" style="margin-bottom: 12px">
      <RouterLink to="/secretaria" class="btn sec">← Tenidas</RouterLink>
      <h1 v-if="esNueva" style="margin: 0">Nueva tenida</h1>
      <h1 v-else style="margin: 0">SR Nº {{ numeroSR(tenida) }} · {{ fecha(tenida.dia) }}</h1>
      <div v-if="!esNueva" class="acciones der">
        <button class="btn" @click="imprimir">Imprimir / PDF</button>
        <button v-if="db.puede('secretaria', 'borrar')" class="btn peligro sm" @click="borrar">Eliminar</button>
      </div>
    </div>
    <div v-if="esNueva" class="aviso info no-print">Complete la convocatoria y pulse «Guardar convocatoria». Después podrá imprimirla y marcar la asistencia. Si deja vacío el «SR Nº», se pone el siguiente número del año.</div>
    <div v-else class="tabs no-print" style="margin-bottom: 12px">
      <button class="tab" :class="{ activo: pestana === 'convocatoria' }" @click="pestana = 'convocatoria'">Convocatoria</button>
      <button class="tab" :class="{ activo: pestana === 'asistencia' }" @click="pestana = 'asistencia'">Lista de asistencia ({{ total }})</button>
    </div>
    <div v-if="ok" class="aviso ok no-print">{{ ok }}</div>
    <div v-if="error" class="aviso error no-print">{{ error }}</div>

    <template v-if="pestana === 'convocatoria'">
      <form v-if="puedeEditar && f" class="card grid no-print" style="margin-bottom: 12px" @submit.prevent="guardar">
        <div class="fila">
          <label>SR Nº <input v-model.number="f.numero" type="number" min="1" style="max-width: 110px" /></label>
          <label>Fecha de la convocatoria <input v-model="f.fechaEmision" type="date" required /></label>
          <label>Tipo <select v-model="f.tipo"><option v-for="(v, k) in TIPOS" :key="k" :value="k">{{ k }} ({{ v }})</option></select></label>
          <label>Grado <select v-model="f.grado"><option v-for="(v, k) in GRADO_ABREV" :key="k" :value="k">{{ k }} ({{ v }})</option></select></label>
        </div>
        <label>Motivo <input v-model="f.motivo" placeholder="Ej.: la Instalación de Autoridades y Dignidades para el periodo 2026-2027 (e∴ v∴)" required /></label>
        <div class="fila">
          <label>Día de la tenida <input v-model="f.dia" type="date" required /></label>
          <label>Hora <input v-model="f.hora" type="time" required /></label>
          <label>Traje
            <select :value="TRAJES.includes(f.vestimenta) ? f.vestimenta : 'otro'" @change="f.vestimenta = $event.target.value === 'otro' ? '' : $event.target.value">
              <option value="rigor (Corbatín y Guantes Blancos)">De rigor (Corbatín y Guantes Blancos)</option>
              <option value="orden">De orden</option>
              <option value="otro">Otro (escribirlo)</option>
            </select>
            <input v-if="!TRAJES.includes(f.vestimenta)" v-model="f.vestimenta" placeholder="Escriba el traje, ej.: oscuro" style="margin-top: 6px" />
          </label>
        </div>
        <div class="fila">
          <label>Venerable Maestro <input v-model="f.venerable" /></label>
          <label>Secretario que firma <input v-model="f.secretario" /></label>
        </div>
        <label>Nota adicional (opcional) <input v-model="f.nota" /></label>
        <label>Texto de la convocatoria (opcional: déjelo vacío para usar el texto automático) <textarea v-model="f.texto" rows="3"></textarea></label>
        <div class="acciones"><button class="btn">Guardar convocatoria</button></div>
      </form>
      <div class="doc"><ConvocatoriaDoc :tenida="puedeEditar && f ? { ...f, asistencia: tenida.asistencia } : tenida" :membrete="membrete" :firmable="sinCambios" /></div>
    </template>

    <template v-else>
      <div v-if="puedeMarcar" class="aviso info no-print">Marque a los hermanos que asistieron y pulse «Guardar asistencia». Queda escrito en «Asistencia y planchas» de cada grado; los Vigilantes solo completan las planchas. El registro de asistencia sale como 2.ª página de la convocatoria, donde lo firman el Secretario, el Venerable Maestro y el Orador Fiscal; si se cambia la lista después de firmado, esas firmas quedan sin efecto y deben firmar de nuevo.</div>
      <div class="doc">
        <Encabezado :titulo="'Registro de asistencia · SR Nº ' + numeroSR(tenida)" :subtitulo="`Ten∴ ${TIPOS[tenida.tipo] || tenida.tipo} en grado de ${GRADO_ABREV[tenida.grado]} · ${fecha(tenida.dia)} ${horaBonita(tenida.hora)} · ${tenida.motivo}`" />
        <div v-for="g in grupos" :key="g.grado" style="margin-bottom: 14px">
          <div class="acciones">
            <h3 style="margin: 6px 0">{{ g.titulo }} ({{ presentes(g) }} de {{ g.lista.length }})</h3>
            <span v-if="puedeMarcar" class="acciones der no-print"><button class="btn sec sm" @click="todos(g, true)">Todos</button><button class="btn sec sm" @click="todos(g, false)">Ninguno</button></span>
          </div>
          <table>
            <thead><tr><th style="width: 40px">#</th><th>Hermano</th><th class="c" style="width: 110px">Asistió</th></tr></thead>
            <tbody>
              <tr v-for="(m, i) in g.lista" :key="m.id">
                <td>{{ i + 1 }}</td><td>{{ m.nombre }}</td>
                <td class="c"><input v-if="puedeMarcar" v-model="marcas[m.id]" type="checkbox" style="width: 20px; height: 20px" /><span v-else>{{ marcas[m.id] ? '✔' : '' }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p><b>Total de asistentes: {{ total }}</b></p>
        <div class="firmas"><div>{{ tenida.secretario || '______________________' }}<br /><b>Secretario</b></div><div>{{ tenida.venerable || '______________________' }}<br /><b>Venerable Maestro</b></div></div>
      </div>
      <div v-if="puedeMarcar" class="acciones no-print" style="margin-top: 12px"><button class="btn" @click="guardarAsistencia">Guardar asistencia</button></div>
    </template>
  </template>
</template>

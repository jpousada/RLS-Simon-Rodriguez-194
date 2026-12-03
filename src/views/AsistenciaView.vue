<script setup>
import { ref, computed, watch } from 'vue'
import { useDb } from '../stores/db'
import { fecha, hoy } from '../utils/format'
import Modal from '../components/Modal.vue'
import Encabezado from '../components/Encabezado.vue'
import Firmas from '../components/Firmas.vue'

const db = useDb()
const SECCIONES = [
  { grado: 'Compañero', titulo: 'Compañeros', encargado: 'Primer Vigilante', firman: ['primer_vigilante', 'venerable'] },
  { grado: 'Aprendiz', titulo: 'Aprendices', encargado: 'Segundo Vigilante', firman: ['segundo_vigilante', 'venerable'] },
  { grado: 'Maestro', titulo: 'Maestros', encargado: 'Secretario', firman: ['venerable'] },
]
const visibles = computed(() => SECCIONES.filter((s) => db.puedeVerAsistencia(s.grado)))
const actual = ref(visibles.value.find((s) => db.puedeLlenarAsistencia(s.grado))?.grado || visibles.value[0]?.grado || '')
const sec = computed(() => SECCIONES.find((s) => s.grado === actual.value))
const puedeLlenar = computed(() => db.puedeLlenarAsistencia(actual.value))
const puedeCrear = computed(() => db.puedeLlenarAsistencia(actual.value, 'crear'))
const puedeModificar = computed(() => db.puedeLlenarAsistencia(actual.value, 'editar'))
const puedeBorrar = computed(() => db.puedeLlenarAsistencia(actual.value, 'borrar'))
const hermanos = ref([])
const error = ref('')
const form = ref(null)
const viendo = ref(null)
const imprimir = () => window.print()
// Designación de Vigilantes (Venerable Maestro y Tesorero)
const maestros = computed(() => db.miembros.filter((m) => m.activo !== false && m.grado === 'Maestro').sort((a, b) => a.nombre.localeCompare(b.nombre)))
const titular = (cargo) => db.miembros.find((m) => m.cargo === cargo)?.id || ''
const designado = ref('')
function designar(cargo, id) {
  error.value = ''
  designado.value = ''
  try { db.designarCargo(cargo, id); designado.value = 'Designación guardada.' } catch (e) { error.value = e.message }
}
const sinFicha = computed(() => !db.miembroActual)
const miFicha = ref('')
async function unirMiFicha() {
  error.value = ''
  designado.value = ''
  try {
    await db.vincularCuenta(db.usuario.id, miFicha.value)
    designado.value = 'Su cuenta quedó unida a su ficha.'
    const g = visibles.value.find((x) => db.puedeLlenarAsistencia(x.grado))
    if (g) actual.value = g.grado
  } catch (e) { error.value = e.message }
}

async function cargarHermanos() {
  error.value = ''
  try { hermanos.value = actual.value ? await db.listaGrado(actual.value) : [] } catch (e) { error.value = e.message }
}
watch(actual, cargarHermanos, { immediate: true })

const tenidas = computed(() => db.asistencia.filter((t) => t.grado === actual.value).sort((a, b) => b.fecha.localeCompare(a.fecha)))
// Resumen por hermano: asistencias y planchas en todas las tenidas registradas
const resumen = computed(() => {
  const mapa = new Map(hermanos.value.map((h) => [h.id, { id: h.id, nombre: h.nombre, asistio: 0, entregadas: 0, leidas: 0 }]))
  for (const t of tenidas.value) {
    for (const r of t.registros || []) {
      if (!mapa.has(r.miembroId)) mapa.set(r.miembroId, { id: r.miembroId, nombre: r.nombre, asistio: 0, entregadas: 0, leidas: 0 })
      const x = mapa.get(r.miembroId)
      if (r.asistio) x.asistio++
      if (r.entregada) x.entregadas++
      if (r.leida) x.leidas++
    }
  }
  return [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre))
})
const pct = (n) => (tenidas.value.length ? Math.round((n / tenidas.value.length) * 100) + ' %' : '—')
const cuenta = (t, k) => (t.registros || []).filter((r) => r[k]).length

function nueva() {
  error.value = ''
  form.value = { grado: actual.value, fecha: hoy(), tema: '', registros: hermanos.value.map((h) => ({ miembroId: h.id, nombre: h.nombre, asistio: false, entregada: false, leida: false, plancha: '' })) }
}
function editar(t) {
  error.value = ''
  const regs = (t.registros || []).map((r) => ({ ...r }))
  for (const h of hermanos.value) if (!regs.some((r) => r.miembroId === h.id)) regs.push({ miembroId: h.id, nombre: h.nombre, asistio: false, entregada: false, leida: false, plancha: '' })
  form.value = { ...t, registros: regs }
}
function guardar() {
  error.value = ''
  try { db.guardarAsistencia(form.value); form.value = null } catch (e) { error.value = e.message }
}
function borrar(t) {
  if (!window.confirm('¿Borrar el registro de la tenida del ' + fecha(t.fecha) + '?')) return
  try { db.eliminarAsistencia(t.id) } catch (e) { error.value = e.message }
}
function todos(v) { for (const r of form.value.registros) r.asistio = v }
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">Asistencia y planchas</h1>
    <div class="acciones der">
      <button v-if="sec" class="btn sec" @click="imprimir">Imprimir / PDF</button>
      <button v-if="puedeCrear" class="btn" @click="nueva">+ Registrar tenida</button>
    </div>
  </div>

  <div v-if="db.esTesorero" class="card grid no-print" style="margin-bottom: 12px">
    <h2 style="margin: 0">Designar Vigilantes</h2>
    <p class="muted" style="margin: 0">Basta con elegir aquí al hermano: desde ese momento el Primer Vigilante llena la asistencia de los Compañeros y el Segundo Vigilante la de los Aprendices. Usted, como Venerable Maestro o Tesorero, también puede llenar ambas sin hacer nada más.</p>
    <div class="fila">
      <label>Primer Vigilante
        <select :value="titular('primer_vigilante')" @change="designar('primer_vigilante', $event.target.value)"><option value="">— Vacante —</option><option v-for="m in maestros" :key="m.id" :value="m.id">{{ m.nombre }}</option></select>
      </label>
      <label>Segundo Vigilante
        <select :value="titular('segundo_vigilante')" @change="designar('segundo_vigilante', $event.target.value)"><option value="">— Vacante —</option><option v-for="m in maestros" :key="m.id" :value="m.id">{{ m.nombre }}</option></select>
      </label>
    </div>
    <div v-if="designado" class="aviso ok">{{ designado }}</div>
    <div v-if="!sinFicha" class="muted">Su cuenta está unida a la ficha de <b>{{ db.miembroActual.nombre }}</b> ({{ db.miGrado || 'sin grado' }}{{ db.miCargo ? ' · ' + (db.miCargo === 'primer_vigilante' ? 'Primer Vigilante: usted llena la asistencia de los Compañeros' : 'Segundo Vigilante: usted llena la asistencia de los Aprendices') : '' }}).</div>
  </div>

  <div v-if="!visibles.length" class="aviso info">Esta sección la ven los Vigilantes, los Maestros y los hermanos de cada grado. Su ficha no tiene un grado que le dé acceso; si es un error, avise al Tesorero.</div>
  <template v-else>
    <div class="acciones no-print" style="margin-bottom: 12px">
      <button v-for="s in visibles" :key="s.grado" class="btn" :class="actual === s.grado ? '' : 'sec'" @click="actual = s.grado">{{ s.titulo }}</button>
    </div>
    <div v-if="error" class="aviso error">{{ error }}</div>
    <div class="aviso info no-print">
      <template v-if="sec.grado === 'Maestro'">La asistencia de los <b>Maestros</b> la marca el <b>Secretario</b> desde Secretaría (o el Venerable Maestro y el Tesorero). La ven los Maestros y los administradores.</template>
      <template v-else>La asistencia de los <b>{{ sec.titulo }}</b> la llena el <b>{{ sec.encargado }}</b> (o el Venerable Maestro y el Tesorero). Lo que marca el Secretario en Secretaría aparece aquí solo; el {{ sec.encargado }} completa las planchas. La pueden ver los {{ sec.titulo }}, el {{ sec.encargado }}, los Maestros y los administradores.</template>
      <span v-if="puedeLlenar"> Usted puede llenarla.</span>
    </div>

    <div class="doc">
      <Encabezado :titulo="'Asistencia y planchas · ' + sec.titulo" :subtitulo="`${tenidas.length} tenida(s) registrada(s)`" />
      <h3>Resumen por hermano</h3>
      <div class="tabla-wrap"><table>
        <thead><tr><th>Hermano</th><th class="n">Asistencias</th><th class="n">% asistencia</th><th class="n">Planchas entregadas</th><th class="n">Planchas leídas</th></tr></thead>
        <tbody>
          <tr v-for="h in resumen" :key="h.id"><td>{{ h.nombre }}</td><td class="n">{{ h.asistio }} / {{ tenidas.length }}</td><td class="n">{{ pct(h.asistio) }}</td><td class="n">{{ h.entregadas }}</td><td class="n">{{ h.leidas }}</td></tr>
          <tr v-if="!resumen.length"><td colspan="5" class="vacio">No hay hermanos con este grado en la lista de miembros</td></tr>
        </tbody>
      </table></div>

      <h3>Tenidas</h3>
      <div class="tabla-wrap"><table>
        <thead><tr><th>Fecha</th><th>Tema / trabajo</th><th class="n">Asistentes</th><th class="n">Planchas entregadas</th><th class="n">Planchas leídas</th><th class="no-print"></th></tr></thead>
        <tbody>
          <tr v-for="t in tenidas" :key="t.id">
            <td>{{ fecha(t.fecha) }}</td><td>{{ t.tema || '—' }}<span v-if="t.tenidaId" class="badge b-neu" style="margin-left: 6px">Marcada por Secretaría</span></td>
            <td class="n">{{ cuenta(t, 'asistio') }} / {{ (t.registros || []).length }}</td><td class="n">{{ cuenta(t, 'entregada') }}</td><td class="n">{{ cuenta(t, 'leida') }}</td>
            <td class="no-print"><span class="acciones">
              <button class="btn sec sm" @click="viendo = t">Ver</button>
              <button v-if="puedeModificar" class="btn sec sm" @click="editar(t)">Editar</button><button v-if="puedeBorrar" class="btn peligro sm" @click="borrar(t)">Borrar</button>
            </span></td>
          </tr>
          <tr v-if="!tenidas.length"><td colspan="6" class="vacio">Aún no hay tenidas registradas</td></tr>
        </tbody>
      </table></div>
      <Firmas :cargos="sec.firman" />
    </div>
  </template>

  <Modal v-if="form" :titulo="(form.id ? 'Editar' : 'Registrar') + ' tenida · ' + sec.titulo" ancho @cerrar="form = null">
    <form class="grid" @submit.prevent="guardar">
      <div v-if="error" class="aviso error">{{ error }}</div>
      <div class="fila">
        <label>Fecha de la tenida <input v-model="form.fecha" type="date" required :disabled="!!form.tenidaId" /></label>
        <label>Tema / trabajo <input v-model="form.tema" placeholder="Ej.: Instrucción del grado" /></label>
      </div>
      <div v-if="form.tenidaId" class="aviso info">La asistencia de esta tenida la marcó el Secretario en Secretaría y se cambia allá. Aquí solo complete las planchas: entregada, leída y su título.</div>
      <div v-else class="acciones"><button type="button" class="btn sec sm" @click="todos(true)">Marcar todos presentes</button><button type="button" class="btn sec sm" @click="todos(false)">Quitar todos</button></div>
      <div class="tabla-wrap" style="max-height: 420px; overflow-y: auto"><table>
        <thead><tr><th>Hermano</th><th class="c">Asistió</th><th class="c">Plancha entregada</th><th class="c">Plancha leída</th><th>Título de la plancha</th></tr></thead>
        <tbody>
          <tr v-for="r in form.registros" :key="r.miembroId">
            <td>{{ r.nombre }}</td>
            <td class="c"><input v-model="r.asistio" type="checkbox" :disabled="!!form.tenidaId" :aria-label="'Asistió ' + r.nombre" /></td>
            <td class="c"><input v-model="r.entregada" type="checkbox" :aria-label="'Plancha entregada ' + r.nombre" /></td>
            <td class="c"><input v-model="r.leida" type="checkbox" :aria-label="'Plancha leída ' + r.nombre" /></td>
            <td><input v-model="r.plancha" placeholder="Opcional" /></td>
          </tr>
          <tr v-if="!form.registros.length"><td colspan="5" class="vacio">No hay hermanos con este grado. El Tesorero debe indicar el grado en cada ficha.</td></tr>
        </tbody>
      </table></div>
      <div class="acciones"><button class="btn">Guardar</button></div>
    </form>
  </Modal>

  <Modal v-if="viendo" :titulo="'Tenida del ' + fecha(viendo.fecha)" @cerrar="viendo = null">
    <p>{{ viendo.tema || 'Sin tema indicado' }} · registrada por {{ viendo.creadoPor }}</p>
    <table>
      <thead><tr><th>Hermano</th><th class="c">Asistió</th><th class="c">Entregó</th><th class="c">Leyó</th><th>Plancha</th></tr></thead>
      <tbody><tr v-for="r in viendo.registros" :key="r.miembroId"><td>{{ r.nombre }}</td><td class="c">{{ r.asistio ? 'Sí' : 'No' }}</td><td class="c">{{ r.entregada ? 'Sí' : '—' }}</td><td class="c">{{ r.leida ? 'Sí' : '—' }}</td><td>{{ r.plancha || '' }}</td></tr></tbody>
    </table>
  </Modal>
</template>

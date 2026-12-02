<script setup>
import { ref, computed } from 'vue'
import { useDb } from '../stores/db'
import { hoy, fecha, bs, num } from '../utils/format'

const db = useDb()
const f = ref({ fecha: hoy(), valor: '', fuente: 'BCV oficial' })
const error = ref('')
const ok = ref('')
const consultando = ref(false)
const confirmar = (m) => window.confirm(m)
const lista = computed(() => db.tasasOrdenadas.slice(0, 90))
const usada = (fe) => [...db.pagos, ...db.ingresos, ...db.egresos].filter((x) => x.fecha === fe).length

function guardar() {
  error.value = ''
  ok.value = ''
  try {
    const existe = db.tasas.some((t) => t.fecha === f.value.fecha)
    if (existe && !db.puede('tasas', 'editar')) throw new Error('Ya hay una tasa para ese día y usted no tiene permiso para corregirla')
    if (!existe && !db.puede('tasas', 'crear')) throw new Error('Usted solo puede corregir tasas ya cargadas')
    db.guardarTasa(f.value)
    ok.value = `Tasa del ${fecha(f.value.fecha)} guardada.`
    f.value.valor = ''
  } catch (e) { error.value = e.message }
}

// Consulta la tasa oficial publicada (servicio público no oficial que replica al BCV).
// Si falla, el Tesorero la carga a mano desde bcv.org.ve.
async function consultarBCV() {
  error.value = ''
  ok.value = ''
  consultando.value = true
  try {
    const r = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', { cache: 'no-store' })
    if (!r.ok) throw new Error()
    const d = await r.json()
    const valor = Number(d.promedio ?? d.price ?? d.venta)
    if (!(valor > 0)) throw new Error()
    f.value = { fecha: hoy(), valor, fuente: 'BCV oficial (consulta automática)' }
    ok.value = `Tasa encontrada: ${num(valor)} Bs por dólar${d.fechaActualizacion ? ' (publicada ' + new Date(d.fechaActualizacion).toLocaleDateString('es-VE') + ')' : ''}. Revise y presione Guardar.`
  } catch {
    error.value = 'No se pudo consultar la tasa automáticamente. Cárguela a mano desde bcv.org.ve.'
  } finally {
    consultando.value = false
  }
}
</script>

<template>
  <h1>Tasa del día</h1>
  <p class="muted">Cada pago, ingreso o egreso guarda la tasa de su fecha. Si luego se corrige una tasa aquí, los movimientos ya registrados conservan la tasa con la que se hicieron.</p>

  <form v-if="db.puede('tasas', 'crear') || db.puede('tasas', 'editar')" class="card grid" @submit.prevent="guardar">
    <h2>Registrar tasa</h2>
    <div v-if="error" class="aviso error">{{ error }}</div>
    <div v-if="ok" class="aviso ok">{{ ok }}</div>
    <div class="fila">
      <label>Fecha <input v-model="f.fecha" type="date" required /></label>
      <label>Bs por 1 dólar <input v-model="f.valor" type="number" step="0.0001" min="0.0001" inputmode="decimal" required /></label>
      <label>Fuente <input v-model="f.fuente" /></label>
    </div>
    <div class="acciones">
      <button class="btn">Guardar tasa</button>
      <button type="button" class="btn sec" :disabled="consultando" @click="consultarBCV">{{ consultando ? 'Consultando…' : 'Consultar tasa BCV de hoy' }}</button>
      <a href="https://www.bcv.org.ve/" target="_blank" rel="noopener" class="muted">Abrir bcv.org.ve</a>
    </div>
  </form>

  <div class="card tabla-wrap">
    <h2>Historial</h2>
    <table>
      <thead><tr><th>Fecha</th><th class="n">Bs por dólar</th><th>Fuente</th><th class="n">Movimientos</th><th v-if="db.puede('tasas', 2) || db.puede('tasas', 3)"></th></tr></thead>
      <tbody>
        <tr v-for="t in lista" :key="t.fecha">
          <td>{{ fecha(t.fecha) }}</td><td class="n">{{ bs(t.valor) }}</td><td>{{ t.fuente }}</td><td class="n">{{ usada(t.fecha) }}</td>
          <td v-if="db.puede('tasas', 2) || db.puede('tasas', 3)" class="acciones">
            <button v-if="db.puede('tasas', 2)" class="btn sec sm" @click="f = { ...t, valor: t.valor }">Corregir</button>
            <button v-if="!usada(t.fecha) && db.puede('tasas', 3)" class="btn peligro sm" @click="confirmar('¿Eliminar esta tasa?') && db.eliminarTasa(t.fecha)">Eliminar</button>
          </td>
        </tr>
        <tr v-if="!lista.length"><td colspan="5" class="vacio">Aún no hay tasas registradas</td></tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useDb, CAT_EGRESO, nombreCatEgreso, CAT_INGRESO } from '../stores/db'
import { hoy, fecha, money, usd, bs, mes, finDeMes, round2 } from '../utils/format'
import Modal from '../components/Modal.vue'
import Estado from '../components/Estado.vue'
import Adjunto from '../components/Adjunto.vue'
import SubirArchivo from '../components/SubirArchivo.vue'

const db = useDb()
const tab = ref('mov')
const desde = ref(mes(hoy()) + '-01')
const hasta = ref(finDeMes(mes(hoy())))
const form = ref(null) // { tipo: 'ingreso'|'egreso', ... }
const error = ref('')
const confirmar = (m) => window.confirm(m)

const movs = computed(() => db.movimientos(desde.value, hasta.value))
const tot = computed(() => db.totales(desde.value, hasta.value))
const saldos = computed(() => db.cuentas.map((c) => ({ ...c, saldo: db.saldoCuenta(c.id) })))
const egresos = computed(() => db.egresos.filter((e) => e.fecha >= desde.value && e.fecha <= hasta.value).sort((a, b) => b.fecha.localeCompare(a.fecha)))
const ingresos = computed(() => db.ingresos.filter((e) => e.fecha >= desde.value && e.fecha <= hasta.value).sort((a, b) => b.fecha.localeCompare(a.fecha)))

const tasaForm = computed(() => (form.value ? db.tasaVigente(form.value.fecha) : null))
const cuentasForm = computed(() => (form.value ? db.cuentas.filter((c) => c.moneda === form.value.moneda) : []))
const equivForm = computed(() => {
  if (!form.value || !tasaForm.value || !(Number(form.value.monto) > 0)) return ''
  const m = Number(form.value.monto)
  return form.value.moneda === 'USD' ? bs(round2(m * tasaForm.value.valor)) : usd(round2(m / tasaForm.value.valor))
})

function abrir(tipo) {
  error.value = ''
  form.value = { tipo, fecha: hoy(), monto: '', moneda: 'Bs', categoria: tipo === 'egreso' ? 'gastos' : 'donacion', beneficiario: '', descripcion: '', referencia: '', cuentaId: db.cuentas.find((c) => c.moneda === 'Bs')?.id || '', soporte: null, aprobar: true }
}
function cambiarMoneda() {
  if (!cuentasForm.value.some((c) => c.id === form.value.cuentaId)) form.value.cuentaId = cuentasForm.value[0]?.id || ''
}
function guardar() {
  error.value = ''
  try {
    if (!form.value.cuentaId) throw new Error('Seleccione la cuenta')
    const { tipo, aprobar, ...datos } = form.value
    if (tipo === 'egreso') db.registrarEgreso(datos, aprobar)
    else db.registrarIngreso(datos)
    form.value = null
  } catch (e) { error.value = e.message }
}
function intentar(fn) {
  try { fn() } catch (e) { alert(e.message) }
}
</script>

<template>
  <div class="acciones" style="margin-bottom: 12px">
    <h1 style="margin: 0">Ingresos y egresos</h1>
    <div v-if="db.puede('caja', 'crear')" class="acciones der">
      <button class="btn sec" @click="abrir('ingreso')">+ Otro ingreso</button>
      <button class="btn" @click="abrir('egreso')">+ Egreso</button>
    </div>
  </div>

  <div class="grid g4" style="margin-bottom: 16px">
    <div v-for="c in saldos" :key="c.id" class="kpi"><div class="lbl">{{ c.nombre }}</div><div class="val">{{ money(c.saldo, c.moneda) }}</div><div class="sub">{{ c.banco }} · saldo actual</div></div>
  </div>

  <div class="card fila">
    <label>Desde <input v-model="desde" type="date" /></label>
    <label>Hasta <input v-model="hasta" type="date" /></label>
    <div class="muted" style="flex: 2 1 260px">Ingresos {{ usd(tot.ingUSD) }} ({{ bs(tot.ingBs) }}) · Egresos {{ usd(tot.egUSD) }} ({{ bs(tot.egBs) }}) · <b>Neto {{ usd(tot.netoUSD) }}</b></div>
  </div>

  <div class="tabs">
    <button class="tab" :class="{ activo: tab === 'mov' }" @click="tab = 'mov'">Todos los movimientos</button>
    <button class="tab" :class="{ activo: tab === 'eg' }" @click="tab = 'eg'">Egresos</button>
    <button class="tab" :class="{ activo: tab === 'in' }" @click="tab = 'in'">Otros ingresos</button>
  </div>

  <div v-if="tab === 'mov'" class="card tabla-wrap">
    <p class="muted">Incluye pagos verificados, otros ingresos y egresos aprobados.</p>
    <table>
      <thead><tr><th>Fecha</th><th>Tipo</th><th>Descripción</th><th>Cuenta</th><th class="n">Monto</th><th class="n">Tasa</th><th class="n">USD</th><th class="n">Bs</th></tr></thead>
      <tbody>
        <tr v-for="m in movs" :key="m.origen + m.id">
          <td>{{ fecha(m.fecha) }}</td>
          <td><span class="badge" :class="m.tipo === 'ingreso' ? 'b-ok' : 'b-esp'">{{ m.tipo === 'ingreso' ? 'Ingreso' : 'Egreso' }}</span></td>
          <td>{{ m.descripcion }}<div class="muted">{{ m.categoria }}</div></td>
          <td>{{ db.nombreCuenta(m.cuentaId) }}</td>
          <td class="n">{{ money(m.monto, m.moneda) }}</td><td class="n">{{ bs(m.tasa) }}</td>
          <td class="n">{{ m.tipo === 'egreso' ? '-' : '' }}{{ usd(m.montoUSD) }}</td><td class="n">{{ m.tipo === 'egreso' ? '-' : '' }}{{ bs(m.montoBs) }}</td>
        </tr>
        <tr v-if="!movs.length"><td colspan="8" class="vacio">Sin movimientos en este periodo</td></tr>
      </tbody>
    </table>
  </div>

  <div v-if="tab === 'eg'" class="card tabla-wrap">
    <table>
      <thead><tr><th>Fecha</th><th>Categoría</th><th>Beneficiario</th><th>Cuenta</th><th class="n">Monto</th><th class="n">USD</th><th>Soporte</th><th>Estado</th><th></th></tr></thead>
      <tbody>
        <tr v-for="e in egresos" :key="e.id">
          <td>{{ fecha(e.fecha) }}</td><td>{{ nombreCatEgreso(e.categoria) }}</td><td>{{ e.beneficiario }}<div class="muted">{{ e.descripcion }}</div></td>
          <td>{{ db.nombreCuenta(e.cuentaId) }}</td><td class="n">{{ money(e.monto, e.moneda) }}</td><td class="n">{{ usd(e.montoUSD) }}</td>
          <td><Adjunto :archivo="e.soporte" /></td><td><Estado :v="e.estado" /></td>
          <td class="acciones">
            <template v-if="db.puede('caja', 2) && !db.mesCerrado(e.fecha)">
              <button v-if="e.estado === 'pendiente'" class="btn ok sm" @click="intentar(() => db.aprobarEgreso(e.id))">Aprobar</button>
              <button v-if="db.puede('caja', 3)" class="btn peligro sm" @click="confirmar('¿Eliminar este egreso?') && intentar(() => db.eliminarEgreso(e.id))">Eliminar</button>
            </template>
          </td>
        </tr>
        <tr v-if="!egresos.length"><td colspan="9" class="vacio">Sin egresos en este periodo</td></tr>
      </tbody>
    </table>
  </div>

  <div v-if="tab === 'in'" class="card tabla-wrap">
    <p class="muted">Ingresos que no son pagos de miembros (troncos, donaciones externas, eventos…).</p>
    <table>
      <thead><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th>Cuenta</th><th class="n">Monto</th><th class="n">USD</th><th>Soporte</th><th></th></tr></thead>
      <tbody>
        <tr v-for="i in ingresos" :key="i.id">
          <td>{{ fecha(i.fecha) }}</td><td>{{ CAT_INGRESO[i.categoria] }}</td><td>{{ i.descripcion }}</td><td>{{ db.nombreCuenta(i.cuentaId) }}</td>
          <td class="n">{{ money(i.monto, i.moneda) }}</td><td class="n">{{ usd(i.montoUSD) }}</td><td><Adjunto :archivo="i.soporte" /></td>
          <td><button v-if="db.puede('caja', 3) && !db.mesCerrado(i.fecha)" class="btn peligro sm" @click="confirmar('¿Eliminar este ingreso?') && intentar(() => db.eliminarIngreso(i.id))">Eliminar</button></td>
        </tr>
        <tr v-if="!ingresos.length"><td colspan="8" class="vacio">Sin otros ingresos en este periodo</td></tr>
      </tbody>
    </table>
  </div>

  <Modal v-if="form" :titulo="form.tipo === 'egreso' ? 'Registrar egreso' : 'Registrar otro ingreso'" @cerrar="form = null">
    <form class="grid" @submit.prevent="guardar">
      <div v-if="error" class="aviso error">{{ error }}</div>
      <div class="fila">
        <label>Fecha <input v-model="form.fecha" type="date" required /></label>
        <label>Categoría
          <select v-model="form.categoria"><option v-for="(v, k) in form.tipo === 'egreso' ? CAT_EGRESO : CAT_INGRESO" :key="k" :value="k">{{ v }}</option></select>
        </label>
      </div>
      <div class="fila">
        <label>Moneda <select v-model="form.moneda" @change="cambiarMoneda"><option value="Bs">Bs</option><option value="USD">USD</option></select></label>
        <label>Monto <input v-model="form.monto" type="number" step="0.01" min="0.01" required /></label>
        <label>Cuenta
          <select v-model="form.cuentaId"><option v-for="c in cuentasForm" :key="c.id" :value="c.id">{{ c.nombre }}</option></select>
        </label>
      </div>
      <div class="aviso" :class="tasaForm ? 'info' : 'error'">
        <template v-if="tasaForm">Tasa del {{ fecha(form.fecha) }}: {{ bs(tasaForm.valor) }}. <span v-if="equivForm">Equivale a {{ equivForm }}.</span></template>
        <template v-else>No hay tasa registrada para esa fecha. Cárguela primero en «Tasa del día».</template>
      </div>
      <label v-if="form.tipo === 'egreso'">Beneficiario <input v-model="form.beneficiario" required /></label>
      <label>Descripción <input v-model="form.descripcion" /></label>
      <label>Referencia bancaria (opcional) <input v-model="form.referencia" /></label>
      <SubirArchivo v-model="form.soporte" etiqueta="Soporte (factura, recibo)" />
      <label v-if="form.tipo === 'egreso'" class="check"><input v-model="form.aprobar" type="checkbox" /> Aprobado (si no, queda pendiente de aprobación)</label>
      <div class="acciones"><button class="btn" :disabled="!tasaForm">Guardar</button></div>
    </form>
  </Modal>
</template>

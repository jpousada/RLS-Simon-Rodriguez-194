<script setup>
import { ref, computed } from 'vue'
import { useDb, FRECUENCIAS } from '../stores/db'
import { hoy, fecha, usd, addMonths, addDays } from '../utils/format'
import Modal from '../components/Modal.vue'
import Estado from '../components/Estado.vue'

const db = useDb()
// Sin el permiso «Préstamos de los hermanos» cada uno ve solo los suyos
const esMiembro = !db.puede('prestamos')
const filtro = ref('')
const solicitud = ref(null)
const aprobando = ref(null)
const viendo = ref(null)
const motivoRechazo = ref('')
const error = ref('')
const imprimir = () => window.print()
const editando = ref(null)
function abrirEditar(p) {
  error.value = ''
  editando.value = { id: p.id, monto: p.monto, motivo: p.motivo, nCuotas: p.nCuotas, frecuencia: p.frecuencia }
}
function guardarEdicion() {
  error.value = ''
  try {
    const { id, ...c } = editando.value
    db.editarSolicitud(id, c)
    editando.value = null
  } catch (e) { error.value = e.message }
}
function retirar(p) {
  if (!window.confirm('¿Retirar esta solicitud de préstamo?')) return
  try { db.retirarSolicitud(p.id) } catch (e) { error.value = e.message }
}

const lista = computed(() => {
  let l = db.prestamos
  if (esMiembro) l = l.filter((p) => p.miembroId === db.miembroActual?.id)
  return l.map((p) => ({ p, e: p.estado === 'aprobado' ? db.estadoPrestamo(p) : null }))
    .map((x) => ({ ...x, est: x.e?.pagado ? 'pagado' : x.e?.vencidas ? 'atrasado' : x.p.estado === 'aprobado' ? 'activo' : x.p.estado }))
    .filter((x) => !filtro.value || x.est === filtro.value || (filtro.value === 'activo' && x.est === 'atrasado'))
    .sort((a, b) => (b.p.fechaSolicitud || '').localeCompare(a.p.fechaSolicitud || ''))
})
const resumen = computed(() => {
  const act = db.prestamos.filter((p) => p.estado === 'aprobado').map((p) => db.estadoPrestamo(p)).filter((e) => e.saldo > 0)
  return { n: act.length, saldo: act.reduce((s, e) => s + e.saldo, 0), vencido: act.reduce((s, e) => s + e.montoVencido, 0) }
})

function nueva() {
  error.value = ''
  solicitud.value = { miembroId: esMiembro ? db.miembroActual?.id : '', monto: '', motivo: '', nCuotas: 4, frecuencia: 'mensual' }
}
function enviarSolicitud() {
  error.value = ''
  try {
    if (!solicitud.value.miembroId) throw new Error('Seleccione el miembro')
    db.solicitarPrestamo(solicitud.value)
    solicitud.value = null
  } catch (e) { error.value = e.message }
}
function abrirAprobar(p) {
  error.value = ''
  motivoRechazo.value = ''
  const inicio = p.frecuencia === 'mensual' ? addMonths(hoy(), 1) : addDays(hoy(), p.frecuencia === 'semanal' ? 7 : 15)
  aprobando.value = { p, interes: 0, garantia: '', fiador: '', fechaInicio: inicio, nCuotas: p.nCuotas, frecuencia: p.frecuencia, registrarDesembolso: true, cuentaId: db.cuentas[0]?.id, fechaDesembolso: hoy() }
}
const plan = computed(() => {
  const a = aprobando.value
  if (!a || !(a.nCuotas >= 1)) return null
  return db.planCuotas({ monto: a.p.monto, interes: a.interes, nCuotas: Number(a.nCuotas), frecuencia: a.frecuencia, fechaInicio: a.fechaInicio })
})
function aprobar() {
  error.value = ''
  try {
    const { p, ...datos } = aprobando.value
    db.aprobarPrestamo(p.id, datos)
    aprobando.value = null
  } catch (e) { error.value = e.message }
}
function rechazar() {
  db.rechazarPrestamo(aprobando.value.p.id, motivoRechazo.value)
  aprobando.value = null
}
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">{{ esMiembro ? 'Mis préstamos' : 'Préstamos' }}</h1>
    <div class="acciones der"><button class="btn sec" @click="imprimir">Imprimir / PDF</button><button class="btn" @click="nueva">+ Solicitar préstamo</button></div>
  </div>
  <h1 class="solo-print">{{ esMiembro ? 'Mis préstamos · ' + (db.miembroActual?.nombre || '') : 'Préstamos' }}</h1>

  <div v-if="!esMiembro" class="grid g3" style="margin-bottom: 16px">
    <div class="kpi"><div class="lbl">Préstamos activos</div><div class="val">{{ resumen.n }}</div></div>
    <div class="kpi"><div class="lbl">Saldo por cobrar</div><div class="val">{{ usd(resumen.saldo) }}</div></div>
    <div class="kpi"><div class="lbl">Monto vencido (mora)</div><div class="val" :style="{ color: resumen.vencido ? 'var(--rojo)' : '' }">{{ usd(resumen.vencido) }}</div></div>
  </div>

  <div class="card fila">
    <label>Mostrar
      <select v-model="filtro"><option value="">Todos</option><option value="solicitado">Solicitudes por revisar</option><option value="activo">Activos</option><option value="atrasado">Con cuotas vencidas</option><option value="pagado">Pagados</option><option value="rechazado">Rechazados</option></select>
    </label>
  </div>

  <div class="card tabla-wrap">
    <table>
      <thead><tr><th>Solicitado</th><th v-if="!esMiembro">Miembro</th><th>Motivo</th><th class="n">Monto</th><th>Cuotas</th><th class="n">Saldo</th><th>Estado</th><th></th></tr></thead>
      <tbody>
        <tr v-for="{ p, e, est } in lista" :key="p.id">
          <td>{{ fecha(p.fechaSolicitud) }}</td>
          <td v-if="!esMiembro">{{ db.nombreMiembro(p.miembroId) }}</td>
          <td>{{ p.motivo }}</td>
          <td class="n">{{ usd(p.monto) }}</td>
          <td>{{ p.nCuotas }} · {{ FRECUENCIAS[p.frecuencia] }}</td>
          <td class="n">{{ e ? usd(e.saldo) : '—' }}<div v-if="e?.vencidas" class="muted" style="color: var(--rojo)">{{ e.vencidas }} vencida(s), {{ e.diasMora }} días</div></td>
          <td><Estado :v="est" /><div v-if="p.motivoRechazo" class="muted">{{ p.motivoRechazo }}</div></td>
          <td>
            <button v-if="db.puede('prestamos', 2) && p.estado === 'solicitado'" class="btn sm" @click="abrirAprobar(p)">Revisar</button>
            <button v-else-if="e" class="btn sec sm" @click="viendo = p">Ver cuotas</button>
            <span v-else-if="p.miembroId === db.miembroActual?.id && p.estado === 'solicitado'" class="acciones"><button class="btn sec sm" @click="abrirEditar(p)">Corregir</button><button class="btn peligro sm" @click="retirar(p)">Retirar</button></span>
          </td>
        </tr>
        <tr v-if="!lista.length"><td :colspan="esMiembro ? 7 : 8" class="vacio">No hay préstamos</td></tr>
      </tbody>
    </table>
  </div>

  <Modal v-if="solicitud" titulo="Solicitar préstamo" @cerrar="solicitud = null">
    <form class="grid" @submit.prevent="enviarSolicitud">
      <div v-if="error" class="aviso error">{{ error }}</div>
      <label v-if="!esMiembro">Miembro
        <select v-model="solicitud.miembroId" required><option value="" disabled>Seleccione…</option><option v-for="m in db.miembros.filter((x) => x.activo)" :key="m.id" :value="m.id">{{ m.nombre }}</option></select>
      </label>
      <label>Monto solicitado (USD) <input v-model="solicitud.monto" type="number" step="0.01" min="1" required /></label>
      <label>Motivo <input v-model="solicitud.motivo" required /></label>
      <div class="fila">
        <label>Número de cuotas <input v-model="solicitud.nCuotas" type="number" min="1" max="60" required /></label>
        <label>Frecuencia <select v-model="solicitud.frecuencia"><option v-for="(v, k) in FRECUENCIAS" :key="k" :value="k">{{ v }}</option></select></label>
      </div>
      <p class="muted">El Tesorero revisará la solicitud, definirá el interés (puede ser 0 %) y la garantía o fiador.</p>
      <div class="acciones"><button class="btn">Enviar solicitud</button></div>
    </form>
  </Modal>

  <Modal v-if="editando" titulo="Corregir solicitud" @cerrar="editando = null">
    <form class="grid" @submit.prevent="guardarEdicion">
      <div v-if="error" class="aviso error">{{ error }}</div>
      <label>Monto solicitado (USD) <input v-model="editando.monto" type="number" step="0.01" min="1" required /></label>
      <label>Motivo <input v-model="editando.motivo" required /></label>
      <div class="fila">
        <label>Número de cuotas <input v-model="editando.nCuotas" type="number" min="1" max="60" required /></label>
        <label>Frecuencia <select v-model="editando.frecuencia"><option v-for="(v, k) in FRECUENCIAS" :key="k" :value="k">{{ v }}</option></select></label>
      </div>
      <div class="acciones"><button class="btn">Guardar</button></div>
    </form>
  </Modal>

  <Modal v-if="aprobando" titulo="Revisar solicitud de préstamo" ancho @cerrar="aprobando = null">
    <div v-if="error" class="aviso error">{{ error }}</div>
    <p><b>{{ db.nombreMiembro(aprobando.p.miembroId) }}</b> solicita <b>{{ usd(aprobando.p.monto) }}</b> · {{ aprobando.p.motivo }}</p>
    <form class="grid" @submit.prevent="aprobar">
      <div class="fila">
        <label>Interés total (%) <input v-model="aprobando.interes" type="number" step="0.01" min="0" /></label>
        <label>Número de cuotas <input v-model="aprobando.nCuotas" type="number" min="1" max="60" /></label>
        <label>Frecuencia <select v-model="aprobando.frecuencia"><option v-for="(v, k) in FRECUENCIAS" :key="k" :value="k">{{ v }}</option></select></label>
        <label>Primera cuota vence <input v-model="aprobando.fechaInicio" type="date" required /></label>
      </div>
      <div class="fila">
        <label>Garantía <input v-model="aprobando.garantia" placeholder="Ej.: firma de pagaré" /></label>
        <label>Fiador <input v-model="aprobando.fiador" placeholder="Nombre del fiador" /></label>
      </div>
      <label class="check"><input v-model="aprobando.registrarDesembolso" type="checkbox" /> Registrar el desembolso como egreso</label>
      <div v-if="aprobando.registrarDesembolso" class="fila">
        <label>Pagado desde la cuenta <select v-model="aprobando.cuentaId"><option v-for="c in db.cuentas" :key="c.id" :value="c.id">{{ c.nombre }} ({{ c.moneda }})</option></select></label>
        <label>Fecha del desembolso <input v-model="aprobando.fechaDesembolso" type="date" /></label>
      </div>
      <template v-if="plan">
        <h3>Plan de cuotas · total a pagar {{ usd(plan.total) }}</h3>
        <div class="tabla-wrap" style="max-height: 220px; overflow-y: auto"><table>
          <thead><tr><th>Cuota</th><th>Vence</th><th class="n">Monto</th></tr></thead>
          <tbody><tr v-for="c in plan.cuotas" :key="c.n"><td>{{ c.n }}</td><td>{{ fecha(c.vence) }}</td><td class="n">{{ usd(c.monto) }}</td></tr></tbody>
        </table></div>
      </template>
      <div class="acciones"><button class="btn ok">Aprobar préstamo</button></div>
    </form>
    <div class="fila" style="margin-top: 16px; border-top: 1px solid var(--borde); padding-top: 12px">
      <label>Motivo de rechazo <input v-model="motivoRechazo" /></label>
      <button class="btn peligro" :disabled="!motivoRechazo" @click="rechazar">Rechazar</button>
    </div>
  </Modal>

  <Modal v-if="viendo" titulo="Plan de cuotas" @cerrar="viendo = null">
    <template v-for="e in [db.estadoPrestamo(viendo)]" :key="viendo.id">
      <p>{{ db.nombreMiembro(viendo.miembroId) }} · {{ viendo.motivo }}<br />
        Monto {{ usd(viendo.monto) }} · interés {{ viendo.interes }} % · total {{ usd(viendo.total) }}<br />
        Garantía: {{ viendo.garantia || '—' }} · Fiador: {{ viendo.fiador || '—' }}<br />
        Abonado {{ usd(e.abonado) }} · <b>Saldo {{ usd(e.saldo) }}</b></p>
      <table>
        <thead><tr><th>Cuota</th><th>Vence</th><th class="n">Monto</th><th class="n">Pagado</th><th>Estado</th></tr></thead>
        <tbody><tr v-for="c in e.cuotas" :key="c.n"><td>{{ c.n }}</td><td>{{ fecha(c.vence) }}</td><td class="n">{{ usd(c.monto) }}</td><td class="n">{{ usd(c.pagado) }}</td><td><Estado :v="c.estado" /></td></tr></tbody>
      </table>
      <p class="muted">Las cuotas se pagan desde «Registrar pago» con el concepto «Pago de préstamo». Cada pago verificado se aplica a la cuota más antigua pendiente.</p>
    </template>
  </Modal>
</template>

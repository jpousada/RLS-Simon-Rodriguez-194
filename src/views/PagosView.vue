<script setup>
import { ref, computed } from 'vue'
import { useDb, CONCEPTOS, METODOS } from '../stores/db'
import { fecha, money, usd, bs, fechaHora, aCSV, descargar, hoy } from '../utils/format'
import Estado from '../components/Estado.vue'
import Adjunto from '../components/Adjunto.vue'
import Modal from '../components/Modal.vue'

const db = useDb()
const filtro = ref({ estado: db.esTesorero && db.pagos.some((p) => p.estado === 'pendiente') ? 'pendiente' : '', miembroId: '', desde: '', hasta: '', texto: '' })
const detalle = ref(null)
const motivo = ref('')
const error = ref('')
const confirmar = (m) => window.confirm(m)

const lista = computed(() => {
  let l = db.pagos
  if (db.rol === 'miembro') l = l.filter((p) => p.miembroId === db.miembroActual?.id)
  const f = filtro.value
  if (f.estado) l = l.filter((p) => p.estado === f.estado)
  if (f.miembroId) l = l.filter((p) => p.miembroId === f.miembroId)
  if (f.desde) l = l.filter((p) => p.fecha >= f.desde)
  if (f.hasta) l = l.filter((p) => p.fecha <= f.hasta)
  if (f.texto) {
    const t = f.texto.toLowerCase()
    l = l.filter((p) => (p.referencia || '').toLowerCase().includes(t) || db.nombreMiembro(p.miembroId).toLowerCase().includes(t) || (p.bancoOrigen || '').toLowerCase().includes(t))
  }
  return [...l].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadoEn.localeCompare(a.creadoEn))
})
const total = computed(() => lista.value.reduce((s, p) => ({ usd: s.usd + p.montoUSD, bs: s.bs + p.montoBs }), { usd: 0, bs: 0 }))

function accion(fn) {
  error.value = ''
  try { fn(); detalle.value = null; motivo.value = '' } catch (e) { error.value = e.message }
}
function exportar() {
  const filas = [['Fecha', 'Miembro', 'Concepto', 'Método', 'Banco origen', 'Cuenta destino', 'Referencia', 'Moneda', 'Monto', 'Tasa', 'Equivalente USD', 'Equivalente Bs', 'Estado']]
  for (const p of lista.value) filas.push([fecha(p.fecha), db.nombreMiembro(p.miembroId), CONCEPTOS[p.concepto], METODOS[p.metodo], p.bancoOrigen, db.nombreCuenta(p.cuentaId), p.referencia, p.moneda, p.monto, p.tasa, p.montoUSD, p.montoBs, p.estado])
  descargar(`pagos-${hoy()}.csv`, aCSV(filas), 'text/csv')
}
</script>

<template>
  <div class="acciones" style="margin-bottom: 12px">
    <h1 style="margin: 0">{{ db.rol === 'miembro' ? 'Mis pagos' : 'Pagos de miembros' }}</h1>
    <RouterLink v-if="db.rol !== 'auditor'" to="/pagos/nuevo" class="btn der">+ Registrar pago</RouterLink>
  </div>

  <div class="card fila no-print">
    <label>Estado
      <select v-model="filtro.estado"><option value="">Todos</option><option value="pendiente">Pendientes</option><option value="verificado">Verificados</option><option value="rechazado">Rechazados</option></select>
    </label>
    <label v-if="db.rol !== 'miembro'">Miembro
      <select v-model="filtro.miembroId"><option value="">Todos</option><option v-for="m in db.miembros" :key="m.id" :value="m.id">{{ m.nombre }}</option></select>
    </label>
    <label>Desde <input v-model="filtro.desde" type="date" /></label>
    <label>Hasta <input v-model="filtro.hasta" type="date" /></label>
    <label>Buscar <input v-model="filtro.texto" placeholder="Referencia, nombre, banco" /></label>
    <button class="btn sec" @click="exportar">Exportar a Excel</button>
  </div>

  <div class="card tabla-wrap">
    <table>
      <thead><tr><th>Fecha</th><th v-if="db.rol !== 'miembro'">Miembro</th><th>Concepto</th><th>Banco / Ref.</th><th class="n">Monto</th><th class="n">Tasa</th><th class="n">Equiv. USD</th><th>Estado</th><th></th></tr></thead>
      <tbody>
        <tr v-for="p in lista" :key="p.id">
          <td>{{ fecha(p.fecha) }}</td>
          <td v-if="db.rol !== 'miembro'">{{ db.nombreMiembro(p.miembroId) }}</td>
          <td>{{ CONCEPTOS[p.concepto] }}</td>
          <td>{{ p.bancoOrigen }}<div class="muted">{{ METODOS[p.metodo] }} {{ p.referencia ? '· ' + p.referencia : '' }}</div></td>
          <td class="n">{{ money(p.monto, p.moneda) }}</td>
          <td class="n">{{ bs(p.tasa) }}</td>
          <td class="n">{{ usd(p.montoUSD) }}</td>
          <td><Estado :v="p.estado" /><div v-if="p.motivoRechazo" class="muted">{{ p.motivoRechazo }}</div></td>
          <td><button class="btn sec sm" @click="detalle = p; error = ''">{{ db.esTesorero && p.estado === 'pendiente' ? 'Revisar' : 'Ver' }}</button></td>
        </tr>
        <tr v-if="!lista.length"><td colspan="9" class="vacio">No hay pagos con estos filtros</td></tr>
      </tbody>
      <tfoot v-if="lista.length"><tr><td :colspan="db.rol !== 'miembro' ? 6 : 5">Total ({{ lista.length }} pagos)</td><td class="n">{{ usd(total.usd) }}</td><td colspan="2" class="n">{{ bs(total.bs) }}</td></tr></tfoot>
    </table>
  </div>

  <Modal v-if="detalle" titulo="Detalle del pago" @cerrar="detalle = null">
    <div v-if="error" class="aviso error">{{ error }}</div>
    <table>
      <tbody>
        <tr><th>Miembro</th><td>{{ db.nombreMiembro(detalle.miembroId) }}</td></tr>
        <tr><th>Fecha</th><td>{{ fecha(detalle.fecha) }}</td></tr>
        <tr><th>Concepto</th><td>{{ CONCEPTOS[detalle.concepto] }}</td></tr>
        <tr><th>Monto</th><td>{{ money(detalle.monto, detalle.moneda) }}</td></tr>
        <tr><th>Tasa congelada</th><td>{{ bs(detalle.tasa) }} por dólar</td></tr>
        <tr><th>Equivalentes</th><td>{{ usd(detalle.montoUSD) }} · {{ bs(detalle.montoBs) }}</td></tr>
        <tr><th>Método</th><td>{{ METODOS[detalle.metodo] }}</td></tr>
        <tr><th>Banco origen</th><td>{{ detalle.bancoOrigen }}</td></tr>
        <tr><th>Cuenta destino</th><td>{{ db.nombreCuenta(detalle.cuentaId) }}</td></tr>
        <tr><th>Referencia</th><td>{{ detalle.referencia || '—' }}</td></tr>
        <tr><th>Comprobante</th><td><Adjunto :archivo="detalle.comprobante" /></td></tr>
        <tr v-if="detalle.nota"><th>Nota</th><td>{{ detalle.nota }}</td></tr>
        <tr><th>Estado</th><td><Estado :v="detalle.estado" /> <span v-if="detalle.motivoRechazo">{{ detalle.motivoRechazo }}</span></td></tr>
        <tr><th>Registrado</th><td>{{ detalle.creadoPor }} · {{ fechaHora(detalle.creadoEn) }}</td></tr>
        <tr v-if="detalle.verificadoPor"><th>Revisado por</th><td>{{ detalle.verificadoPor }} {{ detalle.verificadoEn ? '· ' + fechaHora(detalle.verificadoEn) : '' }}</td></tr>
      </tbody>
    </table>
    <div v-if="db.esTesorero" style="margin-top: 14px" class="grid">
      <template v-if="detalle.estado === 'pendiente'">
        <div class="acciones">
          <button class="btn ok" @click="accion(() => db.verificarPago(detalle.id))">Verificar pago</button>
        </div>
        <div class="fila">
          <label>Motivo de rechazo <input v-model="motivo" placeholder="Ej.: referencia no aparece en el banco" /></label>
          <button class="btn peligro" :disabled="!motivo" @click="accion(() => db.rechazarPago(detalle.id, motivo))">Rechazar</button>
        </div>
      </template>
      <div class="acciones">
        <button class="btn peligro sm" @click="confirmar('¿Eliminar este pago definitivamente?') && accion(() => db.eliminarPago(detalle.id))">Eliminar pago</button>
      </div>
    </div>
  </Modal>
</template>

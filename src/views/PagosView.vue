<script setup>
import { ref, computed } from 'vue'
import { useDb, CONCEPTOS, METODOS, BANCOS } from '../stores/db'
import { fecha, money, usd, bs, fechaHora, aCSV, descargar, hoy } from '../utils/format'
import Estado from '../components/Estado.vue'
import Adjunto from '../components/Adjunto.vue'
import Modal from '../components/Modal.vue'

const db = useDb()
const filtro = ref({ estado: db.puede('pagos', 2) && db.pagos.some((p) => p.estado === 'pendiente') ? 'pendiente' : '', miembroId: '', desde: '', hasta: '', texto: '' })
const detalle = ref(null)
const motivo = ref('')
const error = ref('')
const confirmar = (m) => window.confirm(m)
const imprimir = () => window.print()
// Sin el permiso «Pagos de los hermanos» cada uno ve solo los suyos
const esMiembro = !db.puede('pagos')
const puedeCorregir = (p) => p.estado === 'pendiente' && (db.puede('pagos', 2) || p.miembroId === db.miembroActual?.id)
const corrigiendo = ref(null)
function abrirCorregir(p) {
  error.value = ''
  corrigiendo.value = { id: p.id, fecha: p.fecha, moneda: p.moneda, monto: p.monto, metodo: p.metodo, bancoOrigen: p.bancoOrigen, referencia: p.referencia || '', nota: p.nota || '' }
}
function guardarCorreccion() {
  error.value = ''
  try {
    const { id, ...c } = corrigiendo.value
    detalle.value = db.editarPago(id, c)
    corrigiendo.value = null
  } catch (e) { error.value = e.message }
}

const lista = computed(() => {
  let l = db.pagos
  if (esMiembro) l = l.filter((p) => p.miembroId === db.miembroActual?.id)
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
// Verificar y enviar el recibo al correo del hermano
const avisoRecibo = ref(null)
async function verificar(id) {
  error.value = ''
  try { db.verificarPago(id) } catch (e) { error.value = e.message; return }
  detalle.value = null
  avisoRecibo.value = { id, txt: 'Pago verificado. Enviando el recibo por correo…', tipo: 'info' }
  const r = await db.enviarRecibo(id)
  avisoRecibo.value = r.ok ? { id, txt: `Pago verificado. Recibo enviado a ${r.para}.`, tipo: 'ok' } : { id, txt: `Pago verificado. El recibo no se envió por correo: ${r.error}`, tipo: 'warn' }
}
function exportar() {
  const filas = [['Fecha', 'Miembro', 'Concepto', 'Método', 'Banco origen', 'Cuenta destino', 'Referencia', 'Moneda', 'Monto', 'Tasa', 'Equivalente USD', 'Equivalente Bs', 'Estado']]
  for (const p of lista.value) filas.push([fecha(p.fecha), db.nombreMiembro(p.miembroId), CONCEPTOS[p.concepto], METODOS[p.metodo], p.bancoOrigen, db.nombreCuenta(p.cuentaId), p.referencia, p.moneda, p.monto, p.tasa, p.montoUSD, p.montoBs, p.estado])
  descargar(`pagos-${hoy()}.csv`, aCSV(filas), 'text/csv')
}
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">{{ esMiembro ? 'Mis pagos' : 'Pagos de miembros' }}</h1>
    <div class="acciones der"><button class="btn sec" @click="imprimir">Imprimir / PDF</button><RouterLink to="/pagos/nuevo" class="btn">+ Registrar pago</RouterLink></div>
  </div>
  <h1 class="solo-print">{{ esMiembro ? 'Mis pagos · ' + (db.miembroActual?.nombre || '') : 'Pagos de miembros' }}</h1>

  <div v-if="avisoRecibo" class="aviso no-print" :class="avisoRecibo.tipo">{{ avisoRecibo.txt }} <RouterLink :to="'/recibo/' + avisoRecibo.id">Ver recibo</RouterLink></div>
  <div class="card fila no-print">
    <label>Estado
      <select v-model="filtro.estado"><option value="">Todos</option><option value="pendiente">Pendientes</option><option value="verificado">Verificados</option><option value="rechazado">Rechazados</option></select>
    </label>
    <label v-if="!esMiembro">Miembro
      <select v-model="filtro.miembroId"><option value="">Todos</option><option v-for="m in db.miembros" :key="m.id" :value="m.id">{{ m.nombre }}</option></select>
    </label>
    <label>Desde <input v-model="filtro.desde" type="date" /></label>
    <label>Hasta <input v-model="filtro.hasta" type="date" /></label>
    <label>Buscar <input v-model="filtro.texto" placeholder="Referencia, nombre, banco" /></label>
    <button class="btn sec" @click="exportar">Exportar a Excel</button>
  </div>

  <div class="card tabla-wrap">
    <table>
      <thead><tr><th>Fecha</th><th v-if="!esMiembro">Miembro</th><th>Concepto</th><th>Banco / Ref.</th><th class="n">Monto</th><th class="n">Tasa</th><th class="n">Equiv. USD</th><th>Estado</th><th></th></tr></thead>
      <tbody>
        <tr v-for="p in lista" :key="p.id">
          <td>{{ fecha(p.fecha) }}</td>
          <td v-if="!esMiembro">{{ db.nombreMiembro(p.miembroId) }}</td>
          <td>{{ CONCEPTOS[p.concepto] }}</td>
          <td>{{ p.bancoOrigen }}<div class="muted">{{ METODOS[p.metodo] }} {{ p.referencia ? '· ' + p.referencia : '' }}</div></td>
          <td class="n">{{ money(p.monto, p.moneda) }}</td>
          <td class="n">{{ bs(p.tasa) }}</td>
          <td class="n">{{ usd(p.montoUSD) }}</td>
          <td><Estado :v="p.estado" /><div v-if="p.motivoRechazo" class="muted">{{ p.motivoRechazo }}</div><RouterLink v-if="p.recibo" :to="'/recibo/' + p.id" class="no-print" style="display: block; font-size: .85rem">Recibo N.º {{ p.recibo.numero }}</RouterLink></td>
          <td><button class="btn sec sm" @click="detalle = p; corrigiendo = null; error = ''">{{ db.puede('pagos', 2) && p.estado === 'pendiente' ? 'Revisar' : p.miembroId === db.miembroActual?.id && p.estado === 'pendiente' ? 'Ver / corregir' : 'Ver' }}</button></td>
        </tr>
        <tr v-if="!lista.length"><td colspan="9" class="vacio">No hay pagos con estos filtros</td></tr>
      </tbody>
      <tfoot v-if="lista.length"><tr><td :colspan="!esMiembro ? 6 : 5">Total ({{ lista.length }} pagos)</td><td class="n">{{ usd(total.usd) }}</td><td colspan="2" class="n">{{ bs(total.bs) }}</td></tr></tfoot>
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
    <form v-if="corrigiendo" class="grid" style="margin-top: 14px" @submit.prevent="guardarCorreccion">
      <h3>Corregir pago</h3>
      <div class="fila">
        <label>Fecha <input v-model="corrigiendo.fecha" type="date" :max="hoy()" required /></label>
        <label>Moneda <select v-model="corrigiendo.moneda"><option value="Bs">Bolívares (Bs)</option><option value="USD">Dólares (USD)</option></select></label>
        <label>Monto <input v-model="corrigiendo.monto" type="number" step="0.01" min="0.01" required /></label>
      </div>
      <div class="fila">
        <label>Método <select v-model="corrigiendo.metodo"><option v-for="(v, k) in METODOS" :key="k" :value="k">{{ v }}</option></select></label>
        <label>Banco de origen <select v-model="corrigiendo.bancoOrigen"><option v-for="b in BANCOS" :key="b" :value="b">{{ b }}</option></select></label>
        <label>N.º de referencia <input v-model="corrigiendo.referencia" /></label>
      </div>
      <label>Nota <input v-model="corrigiendo.nota" /></label>
      <div class="acciones"><button class="btn">Guardar corrección</button><button type="button" class="btn sec" @click="corrigiendo = null">Cancelar</button></div>
    </form>
    <div v-else-if="!db.puede('pagos', 2) && puedeCorregir(detalle)" class="acciones" style="margin-top: 14px">
      <button class="btn sec" @click="abrirCorregir(detalle)">Corregir</button>
      <button class="btn peligro" @click="confirmar('¿Borrar este pago? Aún no ha sido verificado.') && accion(() => db.eliminarPago(detalle.id))">Borrar</button>
      <span class="muted">Puede corregirlo o borrarlo mientras el Tesorero no lo haya verificado.</span>
    </div>
    <div v-if="db.puede('pagos', 2) && !corrigiendo" style="margin-top: 14px" class="grid">
      <template v-if="detalle.estado === 'pendiente'">
        <div class="acciones">
          <button class="btn ok" @click="verificar(detalle.id)">Verificar pago</button>
          <button class="btn sec" @click="abrirCorregir(detalle)">Corregir</button>
        </div>
        <div class="fila">
          <label>Motivo de rechazo <input v-model="motivo" placeholder="Ej.: referencia no aparece en el banco" /></label>
          <button class="btn peligro" :disabled="!motivo" @click="accion(() => db.rechazarPago(detalle.id, motivo))">Rechazar</button>
        </div>
      </template>
      <div v-if="db.puede('pagos', 3)" class="acciones">
        <button class="btn peligro sm" @click="confirmar('¿Eliminar este pago definitivamente?') && accion(() => db.eliminarPago(detalle.id))">Eliminar pago</button>
      </div>
    </div>
  </Modal>
</template>

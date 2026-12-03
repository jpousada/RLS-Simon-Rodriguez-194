<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDb, CONCEPTOS, METODOS, BANCOS } from '../stores/db'
import { hoy, bs, usd, fecha, round2 } from '../utils/format'
import SubirArchivo from '../components/SubirArchivo.vue'

const db = useDb()
const router = useRouter()
const esMiembro = !db.puede('pagos', 'crear')
const f = ref({
  miembroId: esMiembro ? db.miembroActual?.id : '',
  fecha: hoy(),
  monto: '',
  moneda: 'Bs',
  metodo: 'pago_movil',
  bancoOrigen: '',
  cuentaId: db.cuentas.find((c) => c.moneda === 'Bs')?.id || db.cuentas[0]?.id,
  referencia: '',
  concepto: 'cuota',
  prestamoId: '',
  nota: '',
  comprobante: null,
})
const verificarYa = ref(db.puede('pagos', 2))
const error = ref('')
const listo = ref(null)
const envio = ref('')

const tasa = computed(() => db.tasaVigente(f.value.fecha))
if (!db.tasaVigente(hoy())) db.actualizarTasaAuto()
// Conversión: el hermano puede escribir el monto en dólares y la app calcula los bolívares (o al revés)
const montoDolares = ref('')
function desdeDolares() {
  const d = Number(montoDolares.value)
  if (!tasa.value || !(d > 0)) return
  f.value.monto = f.value.moneda === 'Bs' ? round2(d * tasa.value.valor) : round2(d)
}
watch(() => [montoDolares.value, f.value.moneda, tasa.value?.valor], desdeDolares)
function usarDeuda(dolares) {
  montoDolares.value = round2(dolares)
  desdeDolares()
}
const equivalente = computed(() => {
  const m = Number(f.value.monto)
  if (!tasa.value || !(m > 0)) return null
  return f.value.moneda === 'USD' ? bs(round2(m * tasa.value.valor)) : usd(round2(m / tasa.value.valor))
})
const prestamosMiembro = computed(() => db.prestamos.filter((p) => p.miembroId === f.value.miembroId && p.estado === 'aprobado' && db.estadoPrestamo(p).saldo > 0))
const cuentasMoneda = computed(() => db.cuentas.filter((c) => c.moneda === f.value.moneda))
const estadoCuotas = computed(() => (f.value.miembroId ? db.estadoCuotas(f.value.miembroId) : null))

watch(() => f.value.moneda, (m) => {
  if (!cuentasMoneda.value.some((c) => c.id === f.value.cuentaId)) f.value.cuentaId = cuentasMoneda.value[0]?.id || ''
  if (m === 'USD' && f.value.metodo === 'pago_movil') f.value.metodo = 'efectivo'
})
watch(() => f.value.metodo, (m) => {
  if (m === 'efectivo') f.value.bancoOrigen = 'Efectivo'
  if (m === 'zelle') { f.value.bancoOrigen = 'Zelle / banco en EE. UU.'; f.value.moneda = 'USD' }
})
watch(() => [f.value.concepto, f.value.miembroId], () => {
  if (f.value.concepto === 'prestamo' && prestamosMiembro.value.length === 1) f.value.prestamoId = prestamosMiembro.value[0].id
})

function enviar() {
  error.value = ''
  try {
    if (!f.value.bancoOrigen) throw new Error('Seleccione el banco de origen')
    if (!f.value.cuentaId) throw new Error('Seleccione la cuenta de la Logia donde se recibió el pago')
    const p = db.registrarPago({ ...f.value, prestamoId: f.value.concepto === 'prestamo' ? f.value.prestamoId : null })
    envio.value = ''
    if (verificarYa.value && db.puede('pagos', 2)) {
      db.verificarPago(p.id)
      envio.value = 'Enviando el recibo por correo…'
      db.enviarRecibo(p.id).then((r) => { envio.value = r.ok ? `Recibo enviado a ${r.para}.` : `El recibo no se envió por correo: ${r.error}` })
    } else {
      envio.value = 'Enviando el aviso de pago recibido por correo…'
      db.enviarAviso(p.id).then((r) => { envio.value = r.ok ? `Le enviamos a ${r.para} un aviso de pago recibido. Cuando el Tesorero lo verifique llegará el recibo formal.` : `El aviso no se envió por correo: ${r.error}` })
    }
    listo.value = p
  } catch (e) {
    error.value = e.message
    window.scrollTo(0, 0)
  }
}
function otro() {
  listo.value = null
  f.value = { ...f.value, monto: '', referencia: '', nota: '', comprobante: null }
}
</script>

<template>
  <h1>Registrar pago</h1>
  <div v-if="listo" class="card">
    <div class="aviso ok">
      Pago registrado{{ listo.estado === 'verificado' ? ' y verificado' : '. Queda pendiente hasta que el Tesorero lo verifique' }}.
      <span v-if="listo.recibo"> <RouterLink :to="'/recibo/' + listo.id">Ver recibo N.º {{ listo.recibo.numero }}</RouterLink></span>
    </div>
    <div v-if="envio" class="aviso info">{{ envio }}</div>
    <p>Monto: <b>{{ listo.moneda === 'USD' ? usd(listo.monto) : bs(listo.monto) }}</b> · Tasa congelada del {{ fecha(listo.fecha) }}: <b>{{ bs(listo.tasa) }}</b> por dólar<br />
      Equivale a <b>{{ usd(listo.montoUSD) }}</b> / <b>{{ bs(listo.montoBs) }}</b></p>
    <div class="acciones">
      <button class="btn" @click="otro">Registrar otro pago</button>
      <button class="btn sec" @click="router.push('/pagos')">Ver pagos</button>
    </div>
  </div>

  <form v-else class="card grid" @submit.prevent="enviar">
    <div v-if="error" class="aviso error">{{ error }}</div>
    <div v-if="esMiembro && !db.miembroActual" class="aviso warn">Su usuario no está vinculado a un miembro.</div>

    <div class="fila">
      <label v-if="!esMiembro">Miembro
        <select v-model="f.miembroId" required>
          <option value="" disabled>Seleccione…</option>
          <option v-for="m in db.miembros.filter((x) => x.activo)" :key="m.id" :value="m.id">{{ m.nombre }}</option>
        </select>
      </label>
      <label>Fecha del pago <input v-model="f.fecha" type="date" :max="hoy()" required /></label>
      <label>Concepto
        <select v-model="f.concepto"><option v-for="(v, k) in CONCEPTOS" :key="k" :value="k">{{ v }}</option></select>
      </label>
    </div>

    <div v-if="estadoCuotas && f.concepto === 'cuota'" class="muted">
      Cuota mensual: {{ usd(estadoCuotas.cuota) }} · Pendiente por cuotas: <b>{{ usd(estadoCuotas.deuda) }}</b>
    </div>

    <label v-if="f.concepto === 'prestamo'">Préstamo al que abona
      <select v-model="f.prestamoId" required>
        <option value="" disabled>Seleccione…</option>
        <option v-for="p in prestamosMiembro" :key="p.id" :value="p.id">{{ usd(p.total) }} · {{ p.motivo }} · saldo {{ usd(db.estadoPrestamo(p).saldo) }}</option>
      </select>
      <span v-if="!prestamosMiembro.length" class="muted">Este miembro no tiene préstamos activos.</span>
    </label>

    <div class="fila">
      <label>Moneda
        <select v-model="f.moneda"><option value="Bs">Bolívares (Bs)</option><option value="USD">Dólares (USD)</option></select>
      </label>
      <label>Monto <input v-model="f.monto" type="number" step="0.01" min="0.01" inputmode="decimal" required /></label>
      <label>Método
        <select v-model="f.metodo"><option v-for="(v, k) in METODOS" :key="k" :value="k">{{ v }}</option></select>
      </label>
    </div>

    <div v-if="tasa" class="fila">
      <label>Calcular desde dólares (opcional)
        <input v-model="montoDolares" type="number" step="0.01" min="0" inputmode="decimal" placeholder="Ej.: 15" />
        <span class="muted">Escriba cuántos $ quiere pagar y la app llena el monto{{ f.moneda === 'Bs' ? ' en bolívares' : '' }}.</span>
      </label>
      <div v-if="f.concepto === 'cuota' && estadoCuotas && estadoCuotas.cuota > 0" class="acciones" style="align-self: end">
        <button type="button" class="btn sec sm" @click="usarDeuda(estadoCuotas.cuota)">Una cuota: {{ usd(estadoCuotas.cuota) }} = {{ bs(round2(estadoCuotas.cuota * tasa.valor)) }}</button>
        <button v-if="estadoCuotas.deuda > 0" type="button" class="btn sec sm" @click="usarDeuda(estadoCuotas.deuda)">Todo lo pendiente: {{ usd(estadoCuotas.deuda) }} = {{ bs(round2(estadoCuotas.deuda * tasa.valor)) }}</button>
        <span v-else class="muted">Este hermano está al día.</span>
      </div>
      <div v-else-if="f.concepto === 'cuota' && !esMiembro && !f.miembroId" class="muted" style="align-self: end">Elija el miembro y aparecerán los botones «Una cuota» y «Todo lo pendiente».</div>
    </div>

    <div class="aviso" :class="tasa ? 'info' : 'error'">
      <template v-if="tasa">Tasa BCV del {{ fecha(f.fecha) }}: <b>{{ bs(tasa.valor) }}</b> por dólar ({{ tasa.fuente }}). <span v-if="equivalente">Equivale a <b>{{ equivalente }}</b>.</span> Esta tasa queda guardada con el pago.</template>
      <template v-else>No se pudo obtener la tasa BCV del {{ fecha(f.fecha) }} (sin conexión con el BCV y sin tasa registrada esos días). Intente de nuevo en unos minutos o avise al Tesorero.</template>
    </div>

    <div class="fila">
      <label>Banco de origen (desde donde pagó)
        <select v-model="f.bancoOrigen" required>
          <option value="" disabled>Seleccione…</option>
          <option v-for="b in BANCOS" :key="b" :value="b">{{ b }}</option>
        </select>
      </label>
      <label>Cuenta de la Logia que recibió
        <select v-model="f.cuentaId" required>
          <option v-for="c in cuentasMoneda" :key="c.id" :value="c.id">{{ c.nombre }} ({{ c.banco }})</option>
        </select>
        <span v-if="!cuentasMoneda.length" class="muted">No hay cuentas en {{ f.moneda }}. El Tesorero puede crearlas en Configuración.</span>
      </label>
      <label>N.º de referencia <input v-model="f.referencia" :required="f.metodo !== 'efectivo'" :placeholder="f.metodo === 'efectivo' ? 'Opcional' : ''" /></label>
    </div>

    <SubirArchivo v-model="f.comprobante" />
    <label>Nota (opcional) <textarea v-model="f.nota" rows="2"></textarea></label>
    <label v-if="db.puede('pagos', 2)" class="check"><input v-model="verificarYa" type="checkbox" /> Marcar como verificado de una vez</label>

    <div class="acciones"><button class="btn" :disabled="!tasa">Registrar pago</button></div>
  </form>
</template>

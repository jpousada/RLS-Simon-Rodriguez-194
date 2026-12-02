<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useDb } from '../stores/db'
import { datosRecibo } from '../utils/recibo'
import Encabezado from '../components/Encabezado.vue'
import Firmas from '../components/Firmas.vue'
import { fechaHora } from '../utils/format'

const db = useDb()
const route = useRoute()
const pago = computed(() => db.pagos.find((p) => p.id === route.params.id))
const miembro = computed(() => db.miembros.find((m) => m.id === pago.value?.miembroId))
// El miembro solo ve sus propios recibos
const permitido = computed(() => pago.value && (db.puede('pagos') || pago.value.miembroId === db.miembroActual?.id))
const d = computed(() => (pago.value ? datosRecibo(pago.value, miembro.value, db.config) : null))
const enviando = ref(false)
const aviso = ref('')
const error = ref('')
async function enviar() {
  aviso.value = ''
  error.value = ''
  enviando.value = true
  const r = await db.enviarRecibo(pago.value.id)
  enviando.value = false
  if (r.ok) aviso.value = `Recibo enviado a ${r.para}.`
  else error.value = r.error
}
const imprimir = () => window.print()
</script>

<template>
  <div v-if="!permitido" class="aviso warn">No se encontró este recibo.</div>
  <div v-else-if="pago.estado !== 'verificado'" class="aviso info">Este pago aún no ha sido verificado por el Tesorero; el recibo se emite al verificarlo.</div>
  <template v-else>
    <div class="acciones no-print" style="margin-bottom: 12px">
      <RouterLink to="/pagos" class="btn sec">← Volver a pagos</RouterLink>
      <div class="acciones der">
        <button v-if="db.puede('pagos', 2)" class="btn sec" :disabled="enviando" @click="enviar">{{ enviando ? 'Enviando…' : pago.recibo?.enviadoEn ? 'Reenviar por correo' : 'Enviar por correo' }}</button>
        <button class="btn" @click="imprimir">Imprimir / PDF</button>
      </div>
    </div>
    <div v-if="aviso" class="aviso ok no-print">{{ aviso }}</div>
    <div v-if="error" class="aviso error no-print">{{ error }}</div>
    <div v-if="pago.recibo?.enviadoEn && !aviso" class="muted no-print" style="margin-bottom: 8px">Enviado por correo a {{ pago.recibo.enviadoA }} el {{ fechaHora(pago.recibo.enviadoEn) }}.</div>
    <div class="doc" style="max-width: 720px">
      <Encabezado :titulo="'RECIBO DE PAGO N.º ' + d.numero" />
      <p>Recibí del Q∴H∴ <b>{{ d.hermano }}</b><span v-if="d.cedula">, C.I. {{ d.cedula }}</span>, la cantidad de <b>{{ d.monto }}</b><span v-if="d.equivalente"> (equivalente a {{ d.equivalente }})</span>, por concepto de <b>{{ d.concepto }}</b>.</p>
      <table>
        <tbody>
          <tr v-if="d.detalle"><th>Detalle</th><td>{{ d.detalle }}</td></tr>
          <tr><th>Forma de pago</th><td>{{ d.metodo || '—' }}</td></tr>
          <tr><th>Referencia</th><td>{{ d.referencia || '—' }}</td></tr>
          <tr><th>Fecha del pago</th><td>{{ d.fechaPago }}</td></tr>
          <tr><th>Fecha del recibo</th><td>{{ d.fechaRecibo }}</td></tr>
        </tbody>
      </table>
      <Firmas />
    </div>
  </template>
</template>

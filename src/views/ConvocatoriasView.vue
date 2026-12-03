<script setup>
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { useDb } from '../stores/db'
import { fecha } from '../utils/format'
import { numeroSR, horaBonita } from '../utils/convocatoria'
import ConvocatoriaDoc from '../components/ConvocatoriaDoc.vue'

const db = useDb()
const lista = computed(() => db.tenidas.filter((t) => t.id !== '_membrete').sort((a, b) => (b.dia || '').localeCompare(a.dia || '')))
const membrete = computed(() => db.tenidas.find((t) => t.id === '_membrete') || {})
// v14: «/convocatorias?ver=<id>» abre directo esa convocatoria (enlace desde «Documentos que esperan su firma»)
const route = useRoute()
const viendoId = ref(route.query.ver || null)
const viendo = computed({ get: () => (viendoId.value ? db.tenidas.find((t) => t.id === viendoId.value) || null : null), set: (t) => { viendoId.value = t ? t.id : null } })
const imprimir = () => window.print()
</script>

<template>
  <template v-if="!viendo">
    <h1>Convocatorias</h1>
    <div class="card tabla-wrap">
      <table>
        <thead><tr><th>SR Nº</th><th>Día</th><th>Tipo y grado</th><th>Motivo</th><th></th></tr></thead>
        <tbody>
          <tr v-for="t in lista" :key="t.id">
            <td>{{ numeroSR(t) }}</td><td>{{ fecha(t.dia) }} {{ horaBonita(t.hora) }}</td><td>{{ t.tipo }} · {{ t.grado }}</td><td>{{ t.motivo }}</td>
            <td><button class="btn sec sm" @click="viendo = t">Ver</button></td>
          </tr>
          <tr v-if="!lista.length"><td colspan="5" class="vacio">No hay convocatorias todavía.</td></tr>
        </tbody>
      </table>
    </div>
  </template>
  <template v-else>
    <div class="acciones no-print" style="margin-bottom: 12px">
      <button class="btn sec" @click="viendo = null">← Convocatorias</button>
      <div class="acciones der"><button class="btn" @click="imprimir">Imprimir / PDF</button></div>
    </div>
    <div class="doc"><ConvocatoriaDoc :tenida="viendo" :membrete="membrete" /></div>
  </template>
</template>

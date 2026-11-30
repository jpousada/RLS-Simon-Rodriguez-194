<script setup>
import { computed } from 'vue'
import { useDb } from '../stores/db'
import { num, nombreMes, aCSV, descargar } from '../utils/format'
import { resumenMensual } from '../utils/libro'
import Encabezado from '../components/Encabezado.vue'
import Firmas from '../components/Firmas.vue'

const db = useDb()
const filas = computed(() => resumenMensual(db))
const tot = computed(() => filas.value.reduce((t, f) => { for (const k of ['inBs', 'inUsd', 'egBs', 'egUsd', 'capBs', 'capUsd']) t[k] = (t[k] || 0) + f[k]; return t }, {}))
const imprimir = () => window.print()
function excel() {
  const F = [[db.config.logia], ['RESUMEN'], ['Mes', 'Ingresos Bs', 'Ingresos USD', 'Egresos Bs', 'Egresos USD']]
  filas.value.forEach((f) => F.push([nombreMes(f.ym), f.inBs, f.inUsd, f.egBs, f.egUsd]))
  F.push(['Total', tot.value.inBs, tot.value.inUsd, tot.value.egBs, tot.value.egUsd], [], ['INGRESOS POR CAPITACIONES'], ['Mes', 'Bs', 'USD'])
  filas.value.forEach((f) => F.push([nombreMes(f.ym), f.capBs, f.capUsd]))
  F.push(['Total', tot.value.capBs, tot.value.capUsd])
  descargar('resumen.csv', aCSV(F), 'text/csv')
}
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">Resumen</h1>
    <div class="acciones der"><button class="btn sec" @click="excel">Exportar a Excel</button><button class="btn" @click="imprimir">Imprimir / PDF</button></div>
  </div>
  <div class="doc">
    <Encabezado titulo="RESUMEN" />
    <div class="tabla-wrap"><table>
      <thead>
        <tr><th rowspan="2">Mes</th><th colspan="2" class="c">Ingresos</th><th colspan="2" class="c">Egresos</th></tr>
        <tr><th class="n">Bs</th><th class="n">USD equiv.</th><th class="n">Bs</th><th class="n">USD equiv.</th></tr>
      </thead>
      <tbody><tr v-for="f in filas" :key="f.ym"><td style="text-transform: capitalize">{{ nombreMes(f.ym) }}</td><td class="n">{{ num(f.inBs) }}</td><td class="n">{{ num(f.inUsd) }}</td><td class="n">{{ num(f.egBs) }}</td><td class="n">{{ num(f.egUsd) }}</td></tr></tbody>
      <tfoot><tr><td>Total</td><td class="n">{{ num(tot.inBs) }}</td><td class="n">{{ num(tot.inUsd) }}</td><td class="n">{{ num(tot.egBs) }}</td><td class="n">{{ num(tot.egUsd) }}</td></tr></tfoot>
    </table></div>
    <h3>Ingresos por concepto de capitaciones</h3>
    <div class="tabla-wrap"><table>
      <thead><tr><th>Mes</th><th class="n">Bs</th><th class="n">USD equiv.</th></tr></thead>
      <tbody><tr v-for="f in filas" :key="f.ym"><td style="text-transform: capitalize">{{ nombreMes(f.ym) }}</td><td class="n">{{ num(f.capBs) }}</td><td class="n">{{ num(f.capUsd) }}</td></tr></tbody>
      <tfoot><tr><td>Total</td><td class="n">{{ num(tot.capBs) }}</td><td class="n">{{ num(tot.capUsd) }}</td></tr></tfoot>
    </table></div>
    <Firmas />
  </div>
</template>

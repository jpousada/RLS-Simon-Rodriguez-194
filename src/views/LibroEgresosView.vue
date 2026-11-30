<script setup>
import { computed } from 'vue'
import { useDb, CAT_EGRESO, nombreCatEgreso } from '../stores/db'
import { num, fecha, aCSV, descargar, round2 } from '../utils/format'
import Encabezado from '../components/Encabezado.vue'
import Firmas from '../components/Firmas.vue'

const db = useDb()
const secciones = computed(() => {
  const egs = db.egresos.filter((e) => e.estado === 'aprobado').sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.orden ?? 1e9) - (b.orden ?? 1e9))
  const claves = [...Object.keys(CAT_EGRESO), ...new Set(egs.map((e) => e.categoria))].filter((k, i, a) => a.indexOf(k) === i)
  const ventas = db.ingresos.filter((i) => i.categoria === 'divisas').sort((a, b) => a.fecha.localeCompare(b.fecha))
  return claves.map((k) => {
    let items = egs.filter((e) => e.categoria === k)
    if (k === 'divisas') {
      // Venta de dólares: Bs recibidos (ingreso) y dólares vendidos (egreso), emparejados por fecha
      const pendientes = [...ventas]
      items = items.map((e) => {
        const i = pendientes.findIndex((v) => v.fecha === e.fecha)
        const v = i >= 0 ? pendientes.splice(i, 1)[0] : null
        return { ...e, bsRecibidos: v?.monto ?? null }
      })
    }
    const bs = round2(items.reduce((s, e) => s + (k === 'divisas' ? e.bsRecibidos || 0 : e.moneda === 'Bs' ? e.monto : 0), 0))
    const usd = round2(items.reduce((s, e) => s + e.montoUSD, 0))
    return { k, titulo: nombreCatEgreso(k), items, bs, usd }
  }).filter((s) => s.items.length)
})
const imprimir = () => window.print()
function excel() {
  const F = [[db.config.logia], ['RELACIÓN DE EGRESOS']]
  for (const s of secciones.value) {
    F.push([], [s.titulo, s.k === 'divisas' ? 'Monto recibido en Bs' : 'Bs', s.k === 'divisas' ? 'Dólares vendidos' : 'USD equiv.'])
    s.items.forEach((e) => F.push([`${fecha(e.fecha)} ${e.descripcion}`, s.k === 'divisas' ? e.bsRecibidos ?? '' : e.moneda === 'Bs' ? e.monto : '', e.montoUSD]))
    F.push(['Total', s.bs, s.usd])
  }
  descargar('resumen-egresos.csv', aCSV(F), 'text/csv')
}
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">Resumen de egresos</h1>
    <div class="acciones der"><button class="btn sec" @click="excel">Exportar a Excel</button><button class="btn" @click="imprimir">Imprimir / PDF</button></div>
  </div>
  <div class="doc">
    <Encabezado titulo="RELACIÓN DE EGRESOS" />
    <div v-for="s in secciones" :key="s.k" class="tabla-wrap" style="margin-bottom: 16px">
      <table>
        <thead><tr><th>{{ s.titulo }}</th><th class="n">{{ s.k === 'divisas' ? 'Bs recibidos' : 'Bs' }}</th><th class="n">{{ s.k === 'divisas' ? 'Dólares vendidos' : 'USD equiv.' }}</th></tr></thead>
        <tbody><tr v-for="e in s.items" :key="e.id"><td class="desc"><span class="muted">{{ fecha(e.fecha) }}</span> {{ e.descripcion }}</td><td class="n">{{ s.k === 'divisas' ? num(e.bsRecibidos) : e.moneda === 'Bs' ? num(e.monto) : '' }}</td><td class="n">{{ num(e.montoUSD) }}</td></tr></tbody>
        <tfoot><tr><td>Total</td><td class="n">{{ num(s.bs) }}</td><td class="n">{{ num(s.usd) }}</td></tr></tfoot>
      </table>
    </div>
    <Firmas />
  </div>
</template>

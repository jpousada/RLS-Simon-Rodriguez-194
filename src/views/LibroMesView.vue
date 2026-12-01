<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useDb } from '../stores/db'
import { fecha, num, nombreMes, aCSV, descargar, money, usd } from '../utils/format'
import { CONCEPTOS } from '../stores/db'
import { libroDelMes, mesesDelLibro, pagadosPorAdelantado } from '../utils/libro'
import Encabezado from '../components/Encabezado.vue'
import Firmas from '../components/Firmas.vue'

const db = useDb()
const route = useRoute()
const ym = computed(() => route.params.ym)
const libro = computed(() => libroDelMes(db, ym.value))
const acumulado = computed(() => {
  const t = { inBs: 0, inUsd: 0, egBs: 0, egUsd: 0 }
  for (const m of mesesDelLibro(db).filter((x) => x <= ym.value)) {
    const l = libroDelMes(db, m).total
    for (const k in t) t[k] += l[k]
  }
  return t
})
const porVerificar = computed(() => db.pagos.filter((p) => p.estado === 'pendiente' && p.fecha?.slice(0, 7) === ym.value).sort((a, b) => a.fecha.localeCompare(b.fecha)))
const adelantados = computed(() => pagadosPorAdelantado(db, ym.value))
const n = (v) => (v == null || v === 0 ? '' : num(v))
const imprimir = () => window.print()
function excel() {
  const F = [[db.config.logia], [`Contabilidad ${nombreMes(ym.value)}`], [], ['Fecha', 'Descripción', 'Forma de pago', 'Referencia', 'Ingresos Bs', 'Ingresos USD', 'Egresos Bs', 'Egresos USD', 'Saldo Bs', 'Saldo USD']]
  for (const f of libro.value.filas) F.push([fecha(f.fecha), f.descripcion, f.forma, f.referencia, f.inBs ?? '', f.inUsd ?? '', f.egBs ?? '', f.egUsd ?? '', f.saldoBs, f.saldoUsd])
  const t = libro.value.total
  F.push(['Total mensual', '', '', '', t.inBs, t.inUsd, t.egBs, t.egUsd], ['Acumulado', '', '', '', acumulado.value.inBs, acumulado.value.inUsd, acumulado.value.egBs, acumulado.value.egUsd], [], ['', '', '', 'Ingreso por capitaciones', libro.value.capitaciones.bs, libro.value.capitaciones.usd])
  const a = adelantados.value
  if (a.filas.length) {
    F.push([], [`Pagos de ${nombreMes(ym.value)} hechos en meses anteriores (no suman al saldo de este mes)`], ['Fecha del pago', 'Descripción', 'Forma de pago', 'Referencia', 'Monto del pago USD', 'Corresponde a este mes USD'])
    for (const f of a.filas) F.push([fecha(f.fecha), f.descripcion, f.forma, f.referencia, f.montoUSD, f.correspondeUsd ?? ''])
    F.push(['Total', '', '', '', a.total.usd, a.total.corresponde])
  }
  descargar(`contabilidad-${ym.value}.csv`, aCSV(F), 'text/csv')
}
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0; text-transform: capitalize">Contabilidad {{ nombreMes(ym) }}</h1>
    <div class="acciones der">
      <button class="btn sec" @click="excel">Exportar a Excel</button>
      <button class="btn" @click="imprimir">Imprimir / PDF</button>
    </div>
  </div>
  <div v-if="db.mesCerrado(ym + '-01')" class="aviso info no-print">Mes cerrado: sus movimientos ya no se pueden modificar.</div>
  <div class="doc">
    <Encabezado :titulo="'Contabilidad ' + nombreMes(ym).toUpperCase()" />
    <div class="tabla-wrap">
      <table class="libro">
        <thead>
          <tr><th rowspan="2">Fecha</th><th rowspan="2">Descripción</th><th rowspan="2">Forma de pago</th><th rowspan="2">Referencia</th><th colspan="2" class="c">Ingresos</th><th colspan="2" class="c">Egresos</th><th colspan="2" class="c">Saldo</th></tr>
          <tr><th class="n">Bs</th><th class="n">USD equiv.</th><th class="n">Bs</th><th class="n">USD equiv.</th><th class="n">Bs</th><th class="n">USD $</th></tr>
        </thead>
        <tbody>
          <tr class="muted"><td></td><td colspan="7">Saldo al cierre del mes anterior</td><td class="n">{{ num(libro.saldoInicial.bs) }}</td><td class="n">{{ num(libro.saldoInicial.usd) }}</td></tr>
          <tr v-for="f in libro.filas" :key="f.origen + f.id">
            <td style="white-space: nowrap">{{ fecha(f.fecha) }}</td><td class="desc">{{ f.descripcion }}</td><td>{{ f.forma }}</td><td>{{ f.referencia }}</td>
            <td class="n">{{ n(f.inBs) }}</td><td class="n">{{ n(f.inUsd) }}</td><td class="n">{{ n(f.egBs) }}</td><td class="n">{{ n(f.egUsd) }}</td>
            <td class="n">{{ num(f.saldoBs) }}</td><td class="n">{{ num(f.saldoUsd) }}</td>
          </tr>
          <tr v-if="!libro.filas.length"><td colspan="10" class="vacio">Sin movimientos este mes</td></tr>
        </tbody>
        <tfoot>
          <tr><td colspan="4">TOTAL MENSUAL</td><td class="n">{{ num(libro.total.inBs) }}</td><td class="n">{{ num(libro.total.inUsd) }}</td><td class="n">{{ num(libro.total.egBs) }}</td><td class="n">{{ num(libro.total.egUsd) }}</td><td class="n">{{ num(libro.saldoFinal.bs) }}</td><td class="n">{{ num(libro.saldoFinal.usd) }}</td></tr>
          <tr><td colspan="4">Acumulado</td><td class="n">{{ num(acumulado.inBs) }}</td><td class="n">{{ num(acumulado.inUsd) }}</td><td class="n">{{ num(acumulado.egBs) }}</td><td class="n">{{ num(acumulado.egUsd) }}</td><td colspan="2"></td></tr>
          <tr><td colspan="4">Ingreso por capitaciones</td><td class="n">{{ num(libro.capitaciones.bs) }}</td><td class="n">{{ num(libro.capitaciones.usd) }}</td><td colspan="4"></td></tr>
        </tfoot>
      </table>
    </div>
    <p class="muted">USD equiv.: equivalencia en dólares a la tasa BCV del día de cada movimiento.</p>
    <template v-if="adelantados.filas.length">
      <h3 style="text-transform: none">Pagos de {{ nombreMes(ym) }} hechos en meses anteriores ({{ adelantados.filas.length }})</h3>
      <p class="muted">Hermanos que ya pagaron este mes por adelantado. La descripción es la misma del libro del mes en que pagaron. No suman al saldo de esta hoja porque el dinero entró en ese otro mes.</p>
      <div class="tabla-wrap"><table class="libro">
        <thead><tr><th>Fecha del pago</th><th>Descripción</th><th>Forma de pago</th><th>Referencia</th><th class="n">Monto del pago USD</th><th class="n">Corresponde a este mes USD</th></tr></thead>
        <tbody><tr v-for="f in adelantados.filas" :key="'a' + f.origen + f.id">
          <td style="white-space: nowrap">{{ fecha(f.fecha) }}</td><td class="desc">{{ f.descripcion }}</td><td>{{ f.forma }}</td><td>{{ f.referencia }}</td><td class="n">{{ num(f.montoUSD) }}</td><td class="n">{{ f.correspondeUsd != null ? num(f.correspondeUsd) : '' }}</td>
        </tr></tbody>
        <tfoot><tr><td colspan="4">TOTAL</td><td class="n">{{ num(adelantados.total.usd) }}</td><td class="n">{{ num(adelantados.total.corresponde) }}</td></tr></tfoot>
      </table></div>
    </template>
    <template v-if="porVerificar.length">
      <h3>Pagos de miembros de este mes por verificar ({{ porVerificar.length }})</h3>
      <p class="muted no-print">Los registraron los miembros. Entran a la hoja del mes cuando el Tesorero los verifica en «Pagos».</p>
      <div class="tabla-wrap"><table>
        <thead><tr><th>Fecha</th><th>Miembro</th><th>Concepto</th><th>Banco / Ref.</th><th class="n">Monto</th><th class="n">USD equiv.</th></tr></thead>
        <tbody><tr v-for="p in porVerificar" :key="p.id"><td>{{ fecha(p.fecha) }}</td><td>{{ db.nombreMiembro(p.miembroId) }}</td><td>{{ CONCEPTOS[p.concepto] }}</td><td>{{ p.bancoOrigen }} {{ p.referencia ? '· ' + p.referencia : '' }}</td><td class="n">{{ money(p.monto, p.moneda) }}</td><td class="n">{{ usd(p.montoUSD) }}</td></tr></tbody>
      </table></div>
    </template>
    <Firmas />
  </div>
</template>

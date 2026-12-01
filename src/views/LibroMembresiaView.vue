<script setup>
import { computed, ref } from 'vue'
import { useDb } from '../stores/db'
import { num, hoy, aCSV, descargar } from '../utils/format'
import Encabezado from '../components/Encabezado.vue'

const db = useDb()
const anio = ref(Number(hoy().slice(0, 4)))
const COLS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SET', 'OCT', 'NOV', 'DIC']
const imprimir = () => window.print()

const filas = computed(() => db.miembros.map((m) => {
  const e = db.estadoCuotas(m.id)
  const porMes = Object.fromEntries(e.meses.map((x) => [x.mes, x]))
  const ant = porMes.anterior
  const celdas = COLS.map((_, i) => {
    const ym = `${anio.value}-${String(i + 1).padStart(2, '0')}`
    const x = porMes[ym]
    if (!x) {
      // Mes posterior al retiro / fallecimiento
      if (m.activo === false && m.notaEstado && ym >= (m.notaEstado.match(/\((\d{4}-\d{2})\)/)?.[1] || '9999')) return { t: ym === m.notaEstado.match(/\((\d{4}-\d{2})\)/)?.[1] ? m.notaEstado.replace(/\s*\(.*\)/, '') : '', c: 'nota' }
      return { t: '', c: '' }
    }
    const debe = Math.round((x.cuota - x.aplicado) * 100) / 100
    return debe > 0 ? { t: num(debe), c: x.estado === 'atrasado' ? 'debe' : 'pend', v: debe } : { t: 'A PLOMO', c: 'ok' }
  })
  // «Deuda de periodos pasados» = lo que venía de antes del Excel + lo pendiente de años anteriores al que se muestra
  const previos = e.meses.filter((x) => x.mes === 'anterior' || x.mes < `${anio.value}-01`).reduce((s, x) => s + (x.cuota - x.aplicado), 0)
  return { m, celdas, anterior: Math.round(previos * 100) / 100, deuda: e.deuda }
}))
const totales = computed(() => COLS.map((_, i) => filas.value.reduce((s, f) => s + (f.celdas[i].v || 0), 0)))
const totalAnt = computed(() => filas.value.reduce((s, f) => s + f.anterior, 0))
const grado = (m, g) => (m.grado === g ? 'X' : '')
const partes = (m) => (m.apellidos ? [m.apellidos, m.nombres] : [m.nombre, ''])

function excel() {
  const F = [[db.config.logia], [`MEMBRESÍA ${anio.value}`], ['Apellidos', 'Nombres', 'Cédula', 'Ap∴ M∴', 'C∴ M∴', 'M∴ M∴', 'Deuda de periodos pasados', ...COLS, 'Correo']]
  for (const f of filas.value) F.push([...partes(f.m), f.m.cedula, grado(f.m, 'Aprendiz'), grado(f.m, 'Compañero'), grado(f.m, 'Maestro'), f.anterior || '', ...f.celdas.map((c) => c.t), f.m.correo || ''])
  F.push(['', '', '', '', '', '', totalAnt.value, ...totales.value])
  descargar(`membresia-${anio.value}.csv`, aCSV(F), 'text/csv')
}
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">Membresía</h1>
    <label class="der" style="flex-direction: row; align-items: center; gap: 6px">Año <input v-model.number="anio" type="number" style="width: 90px" /></label>
    <button class="btn sec" @click="excel">Exportar a Excel</button>
    <button class="btn" @click="imprimir">Imprimir / PDF</button>
  </div>
  <p class="muted no-print">«A PLOMO» = capitación al día. Un monto = lo que adeuda ese mes (en rojo si ya venció). Se actualiza solo con cada pago verificado.</p>
  <div class="doc">
    <Encabezado :titulo="'MEMBRESÍA ' + anio" />
    <div class="tabla-wrap">
      <table class="libro membresia">
        <thead><tr><th>Apellidos</th><th>Nombres</th><th>Cédula</th><th class="c">Ap∴M∴</th><th class="c">C∴M∴</th><th class="c">M∴M∴</th><th class="n">Deuda periodos pasados</th><th v-for="c in COLS" :key="c" class="c">{{ c }}</th></tr></thead>
        <tbody>
          <tr v-for="f in filas" :key="f.m.id" :class="{ inactivo: f.m.activo === false }">
            <td>{{ partes(f.m)[0] }}</td><td>{{ partes(f.m)[1] }}</td><td>{{ f.m.cedula }}</td>
            <td class="c">{{ grado(f.m, 'Aprendiz') }}</td><td class="c">{{ grado(f.m, 'Compañero') }}</td><td class="c">{{ grado(f.m, 'Maestro') }}</td>
            <td class="n">{{ f.anterior ? num(f.anterior) : '' }}</td>
            <td v-for="(c, i) in f.celdas" :key="i" class="c" :class="'m-' + c.c">{{ c.t }}</td>
          </tr>
        </tbody>
        <tfoot><tr><td colspan="6">Total adeudado</td><td class="n">{{ num(totalAnt) }}</td><td v-for="(t, i) in totales" :key="i" class="c">{{ t ? num(t) : '' }}</td></tr></tfoot>
      </table>
    </div>
  </div>
</template>

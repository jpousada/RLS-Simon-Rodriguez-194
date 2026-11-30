<script setup>
import { ref, computed } from 'vue'
import { useDb, CONCEPTOS } from '../stores/db'
import { hoy, fecha, usd, bs, money, mes, finDeMes, inicioSemana, addDays, nombreMes, aCSV, descargar, round2 } from '../utils/format'
import Encabezado from '../components/Encabezado.vue'
import Firmas from '../components/Firmas.vue'

const db = useDb()
const tipo = ref('mensual')
const dia = ref(hoy())
const mesSel = ref(mes(hoy()))
const desdeR = ref(mes(hoy()) + '-01')
const hastaR = ref(hoy())
const secciones = ref({ movimientos: true, miembros: true, morosidad: true, prestamos: true })
const imprimir = () => window.print()
const confirmar = (m) => window.confirm(m)

const rango = computed(() => {
  if (tipo.value === 'diario') return [dia.value, dia.value]
  if (tipo.value === 'semanal') { const i = inicioSemana(dia.value); return [i, addDays(i, 6)] }
  if (tipo.value === 'mensual') return [mesSel.value + '-01', finDeMes(mesSel.value)]
  return [desdeR.value, hastaR.value]
})
const titulo = computed(() => ({ diario: 'Informe diario de Tesorería', semanal: 'Informe semanal de Tesorería', mensual: 'Informe mensual de Tesorería', rango: 'Informe de Tesorería' })[tipo.value])
const periodo = computed(() => {
  const [d, h] = rango.value
  if (tipo.value === 'diario') return `Día ${fecha(d)}`
  if (tipo.value === 'mensual') return `Mes de ${nombreMes(mesSel.value)} (${fecha(d)} al ${fecha(h)})`
  return `Del ${fecha(d)} al ${fecha(h)}`
})

const movs = computed(() => db.movimientos(...rango.value))
const ingresos = computed(() => movs.value.filter((m) => m.tipo === 'ingreso'))
const egresos = computed(() => movs.value.filter((m) => m.tipo === 'egreso'))
const tot = computed(() => db.totales(...rango.value))
const cuentas = computed(() => db.cuentas.map((c) => ({ ...c, inicial: db.saldoCuenta(c.id, addDays(rango.value[0], -1)), final: db.saldoCuenta(c.id, rango.value[1]) })))

const porCategoria = (lista) => {
  const r = {}
  for (const m of lista) { r[m.categoria] ??= { usd: 0, bs: 0, n: 0 }; r[m.categoria].usd += m.montoUSD; r[m.categoria].bs += m.montoBs; r[m.categoria].n++ }
  return Object.entries(r).map(([cat, v]) => ({ cat, usd: round2(v.usd), bs: round2(v.bs), n: v.n }))
}
const catIng = computed(() => porCategoria(ingresos.value))
const catEg = computed(() => porCategoria(egresos.value))

const porMiembro = computed(() => {
  const [d, h] = rango.value
  return db.miembros.map((m) => {
    const ps = db.pagos.filter((p) => p.miembroId === m.id && p.estado === 'verificado' && p.fecha >= d && p.fecha <= h)
    const e = db.estadoCuotas(m.id, h)
    return { m, n: ps.length, usd: round2(ps.reduce((s, p) => s + p.montoUSD, 0)), bs: round2(ps.reduce((s, p) => s + p.montoBs, 0)), deuda: e.deuda, atrasados: e.atrasados }
  }).filter((x) => x.m.activo || x.n).sort((a, b) => a.m.nombre.localeCompare(b.m.nombre))
})
const morosos = computed(() => porMiembro.value.filter((x) => x.atrasados > 0))
const prestamos = computed(() => db.prestamos.filter((p) => p.estado === 'aprobado').map((p) => ({ p, e: db.estadoPrestamo(p, rango.value[1]) })).filter((x) => x.e.saldo > 0 || (x.p.fechaAprobacion >= rango.value[0] && x.p.fechaAprobacion <= rango.value[1])))
const pendientesPeriodo = computed(() => db.pagos.filter((p) => p.estado === 'pendiente' && p.fecha >= rango.value[0] && p.fecha <= rango.value[1]).length)

const cerrado = computed(() => tipo.value === 'mensual' && db.mesesCerrados.includes(mesSel.value))
function cerrarMes() {
  if (pendientesPeriodo.value && !confirmar(`Hay ${pendientesPeriodo.value} pago(s) sin verificar en este mes. ¿Cerrar de todos modos?`)) return
  if (confirmar(`¿Cerrar ${nombreMes(mesSel.value)}? Luego no se podrán registrar ni modificar movimientos de ese mes.`)) db.cerrarMes(mesSel.value)
}

function excel() {
  const [d, h] = rango.value
  const F = [[db.config.logia], [titulo.value], [periodo.value], []]
  F.push(['RESUMEN'], ['', 'USD', 'Bs'], ['Ingresos', tot.value.ingUSD, tot.value.ingBs], ['Egresos', tot.value.egUSD, tot.value.egBs], ['Neto', tot.value.netoUSD, tot.value.netoBs], [])
  F.push(['SALDOS POR CUENTA'], ['Cuenta', 'Moneda', 'Saldo inicial', 'Saldo final'])
  cuentas.value.forEach((c) => F.push([c.nombre, c.moneda, c.inicial, c.final]))
  F.push([], ['MOVIMIENTOS'], ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Banco', 'Referencia', 'Cuenta', 'Moneda', 'Monto', 'Tasa', 'USD', 'Bs'])
  movs.value.forEach((m) => F.push([fecha(m.fecha), m.tipo, m.categoria, m.descripcion, m.banco, m.referencia, db.nombreCuenta(m.cuentaId), m.moneda, m.monto, m.tasa, m.montoUSD, m.montoBs]))
  F.push([], ['PAGOS POR MIEMBRO'], ['Miembro', 'N.º pagos', 'USD', 'Bs', 'Deuda cuotas USD', 'Meses atrasados'])
  porMiembro.value.forEach((x) => F.push([x.m.nombre, x.n, x.usd, x.bs, x.deuda, x.atrasados]))
  F.push([], ['PRÉSTAMOS'], ['Miembro', 'Monto', 'Total', 'Abonado', 'Saldo', 'Cuotas vencidas', 'Monto vencido'])
  prestamos.value.forEach(({ p, e }) => F.push([db.nombreMiembro(p.miembroId), p.monto, p.total, e.abonado, e.saldo, e.vencidas, e.montoVencido]))
  descargar(`informe-${tipo.value}-${d}_${h}.csv`, aCSV(F), 'text/csv')
}
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">Reportes</h1>
    <div class="acciones der">
      <button class="btn sec" @click="excel">Exportar a Excel</button>
      <button class="btn" @click="imprimir">Imprimir / Guardar PDF</button>
    </div>
  </div>

  <div class="card grid no-print">
    <div class="fila">
      <label>Tipo de informe
        <select v-model="tipo"><option value="diario">Diario</option><option value="semanal">Semanal</option><option value="mensual">Mensual</option><option value="rango">Rango de fechas</option></select>
      </label>
      <label v-if="tipo === 'diario' || tipo === 'semanal'">{{ tipo === 'diario' ? 'Día' : 'Cualquier día de la semana' }} <input v-model="dia" type="date" /></label>
      <label v-if="tipo === 'mensual'">Mes <input v-model="mesSel" type="month" /></label>
      <template v-if="tipo === 'rango'">
        <label>Desde <input v-model="desdeR" type="date" /></label>
        <label>Hasta <input v-model="hastaR" type="date" /></label>
      </template>
    </div>
    <div class="acciones">
      <span class="muted">Incluir:</span>
      <label class="check"><input v-model="secciones.movimientos" type="checkbox" /> Detalle de movimientos</label>
      <label class="check"><input v-model="secciones.miembros" type="checkbox" /> Pagos por miembro</label>
      <label class="check"><input v-model="secciones.morosidad" type="checkbox" /> Morosidad</label>
      <label class="check"><input v-model="secciones.prestamos" type="checkbox" /> Préstamos</label>
    </div>
    <div v-if="tipo === 'mensual' && db.esTesorero" class="acciones">
      <span v-if="cerrado" class="badge b-neu">Mes cerrado</span>
      <button v-if="!cerrado" class="btn sec sm" @click="cerrarMes">Cerrar este mes</button>
      <button v-else class="btn peligro sm" @click="confirmar('¿Reabrir el mes? Se podrán modificar sus movimientos.') && db.reabrirMes(mesSel)">Reabrir mes</button>
      <span v-if="pendientesPeriodo" class="muted">{{ pendientesPeriodo }} pago(s) del periodo sin verificar (no se incluyen).</span>
    </div>
  </div>

  <div class="doc">
    <Encabezado :titulo="titulo" :subtitulo="periodo" />

    <h3>Resumen</h3>
    <table>
      <thead><tr><th></th><th class="n">USD (equivalente)</th><th class="n">Bs (equivalente)</th></tr></thead>
      <tbody>
        <tr><td>Total ingresos</td><td class="n">{{ usd(tot.ingUSD) }}</td><td class="n">{{ bs(tot.ingBs) }}</td></tr>
        <tr><td>Total egresos</td><td class="n">{{ usd(tot.egUSD) }}</td><td class="n">{{ bs(tot.egBs) }}</td></tr>
      </tbody>
      <tfoot><tr><td>Resultado del periodo</td><td class="n">{{ usd(tot.netoUSD) }}</td><td class="n">{{ bs(tot.netoBs) }}</td></tr></tfoot>
    </table>
    <p class="muted">Los equivalentes se calculan con la tasa BCV vigente en la fecha de cada movimiento.</p>

    <h3>Saldos por cuenta</h3>
    <table>
      <thead><tr><th>Cuenta</th><th>Moneda</th><th class="n">Saldo inicial</th><th class="n">Saldo final</th></tr></thead>
      <tbody><tr v-for="c in cuentas" :key="c.id"><td>{{ c.nombre }}</td><td>{{ c.moneda }}</td><td class="n">{{ money(c.inicial, c.moneda) }}</td><td class="n">{{ money(c.final, c.moneda) }}</td></tr></tbody>
    </table>

    <div class="grid g2" style="margin-top: 8px">
      <div>
        <h3>Ingresos por categoría</h3>
        <table><tbody>
          <tr v-for="c in catIng" :key="c.cat"><td>{{ c.cat }} ({{ c.n }})</td><td class="n">{{ usd(c.usd) }}</td><td class="n">{{ bs(c.bs) }}</td></tr>
          <tr v-if="!catIng.length"><td class="vacio">Sin ingresos</td></tr>
        </tbody></table>
      </div>
      <div>
        <h3>Egresos por categoría</h3>
        <table><tbody>
          <tr v-for="c in catEg" :key="c.cat"><td>{{ c.cat }} ({{ c.n }})</td><td class="n">{{ usd(c.usd) }}</td><td class="n">{{ bs(c.bs) }}</td></tr>
          <tr v-if="!catEg.length"><td class="vacio">Sin egresos</td></tr>
        </tbody></table>
      </div>
    </div>

    <template v-if="secciones.movimientos">
      <h3>Detalle de ingresos</h3>
      <div class="tabla-wrap"><table>
        <thead><tr><th>Fecha</th><th>Descripción</th><th>Banco / Ref.</th><th class="n">Monto</th><th class="n">Tasa</th><th class="n">USD</th><th class="n">Bs</th></tr></thead>
        <tbody>
          <tr v-for="m in ingresos" :key="m.origen + m.id"><td>{{ fecha(m.fecha) }}</td><td>{{ m.descripcion }}</td><td>{{ m.banco }} {{ m.referencia }}</td><td class="n">{{ money(m.monto, m.moneda) }}</td><td class="n">{{ bs(m.tasa) }}</td><td class="n">{{ usd(m.montoUSD) }}</td><td class="n">{{ bs(m.montoBs) }}</td></tr>
          <tr v-if="!ingresos.length"><td colspan="7" class="vacio">Sin ingresos</td></tr>
        </tbody>
        <tfoot v-if="ingresos.length"><tr><td colspan="5">Total</td><td class="n">{{ usd(tot.ingUSD) }}</td><td class="n">{{ bs(tot.ingBs) }}</td></tr></tfoot>
      </table></div>
      <h3>Detalle de egresos</h3>
      <div class="tabla-wrap"><table>
        <thead><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th class="n">Monto</th><th class="n">Tasa</th><th class="n">USD</th><th class="n">Bs</th></tr></thead>
        <tbody>
          <tr v-for="m in egresos" :key="m.id"><td>{{ fecha(m.fecha) }}</td><td>{{ m.categoria }}</td><td>{{ m.descripcion }}</td><td class="n">{{ money(m.monto, m.moneda) }}</td><td class="n">{{ bs(m.tasa) }}</td><td class="n">{{ usd(m.montoUSD) }}</td><td class="n">{{ bs(m.montoBs) }}</td></tr>
          <tr v-if="!egresos.length"><td colspan="7" class="vacio">Sin egresos</td></tr>
        </tbody>
        <tfoot v-if="egresos.length"><tr><td colspan="5">Total</td><td class="n">{{ usd(tot.egUSD) }}</td><td class="n">{{ bs(tot.egBs) }}</td></tr></tfoot>
      </table></div>
    </template>

    <template v-if="secciones.miembros">
      <h3>Pagos por miembro</h3>
      <div class="tabla-wrap"><table>
        <thead><tr><th>Miembro</th><th class="n">Pagos</th><th class="n">USD</th><th class="n">Bs</th><th class="n">Deuda de cuotas al cierre</th></tr></thead>
        <tbody><tr v-for="x in porMiembro" :key="x.m.id"><td>{{ x.m.nombre }}</td><td class="n">{{ x.n }}</td><td class="n">{{ usd(x.usd) }}</td><td class="n">{{ bs(x.bs) }}</td><td class="n">{{ usd(x.deuda) }}</td></tr></tbody>
      </table></div>
    </template>

    <template v-if="secciones.morosidad">
      <h3>Morosidad (cuotas atrasadas al {{ fecha(rango[1]) }})</h3>
      <table>
        <thead><tr><th>Miembro</th><th class="n">Meses atrasados</th><th class="n">Deuda USD</th></tr></thead>
        <tbody>
          <tr v-for="x in morosos" :key="x.m.id"><td>{{ x.m.nombre }}</td><td class="n">{{ x.atrasados }}</td><td class="n">{{ usd(x.deuda) }}</td></tr>
          <tr v-if="!morosos.length"><td colspan="3" class="vacio">Todos los miembros al día</td></tr>
        </tbody>
        <tfoot v-if="morosos.length"><tr><td>Total</td><td></td><td class="n">{{ usd(morosos.reduce((s, x) => s + x.deuda, 0)) }}</td></tr></tfoot>
      </table>
    </template>

    <template v-if="secciones.prestamos">
      <h3>Estado de préstamos</h3>
      <table>
        <thead><tr><th>Miembro</th><th class="n">Monto</th><th class="n">Total</th><th class="n">Abonado</th><th class="n">Saldo</th><th class="n">Vencido</th></tr></thead>
        <tbody>
          <tr v-for="{ p, e } in prestamos" :key="p.id"><td>{{ db.nombreMiembro(p.miembroId) }}</td><td class="n">{{ usd(p.monto) }}</td><td class="n">{{ usd(p.total) }}</td><td class="n">{{ usd(e.abonado) }}</td><td class="n">{{ usd(e.saldo) }}</td><td class="n">{{ e.vencidas ? usd(e.montoVencido) + ' (' + e.vencidas + ')' : '—' }}</td></tr>
          <tr v-if="!prestamos.length"><td colspan="6" class="vacio">Sin préstamos activos</td></tr>
        </tbody>
      </table>
    </template>

    <Firmas />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useDb, CONCEPTOS } from '../stores/db'
import { hoy, mes, usd, bs, money, fecha, nombreMes, addMonths, finDeMes, MESES } from '../utils/format'
import Estado from '../components/Estado.vue'

const db = useDb()
const h = hoy()
const mesAct = mes(h)
const tasa = computed(() => db.tasaHoy)
const ultimaTasa = computed(() => db.tasasOrdenadas[0])

const delMes = computed(() => db.totales(mesAct + '-01', finDeMes(mesAct)))
const pendientes = computed(() => db.pagos.filter((p) => p.estado === 'pendiente').length)
const egresosPend = computed(() => db.egresos.filter((e) => e.estado === 'pendiente').length)
const solicitudes = computed(() => db.prestamos.filter((p) => p.estado === 'solicitado').length)
const activos = computed(() => db.prestamos.filter((p) => p.estado === 'aprobado').map((p) => ({ p, e: db.estadoPrestamo(p) })).filter((x) => x.e.saldo > 0))
const porCobrar = computed(() => activos.value.reduce((s, x) => s + x.e.saldo, 0))
const cuotasVencidasPrest = computed(() => activos.value.reduce((s, x) => s + x.e.vencidas, 0))
const morosos = computed(() => db.miembros.filter((m) => m.activo).map((m) => ({ m, e: db.estadoCuotas(m.id) })).filter((x) => x.e.atrasados > 0))
const deudaCuotas = computed(() => morosos.value.reduce((s, x) => s + x.e.deuda, 0))

const saldos = computed(() => db.cuentas.map((c) => ({ ...c, saldo: db.saldoCuenta(c.id) })))
const totalUSD = computed(() => db.saldoTotalUSD())

const grafico = computed(() => {
  const datos = []
  for (let i = 5; i >= 0; i--) {
    const ym = addMonths(mesAct + '-01', -i).slice(0, 7)
    const t = db.totales(ym + '-01', finDeMes(ym))
    datos.push({ ym, ing: t.ingUSD, eg: t.egUSD })
  }
  const max = Math.max(1, ...datos.flatMap((d) => [d.ing, d.eg]))
  return datos.map((d) => ({ ...d, hi: (d.ing / max) * 100, he: (d.eg / max) * 100, lbl: MESES[Number(d.ym.slice(5)) - 1].slice(0, 3) }))
})

// Vista de miembro
const yo = computed(() => db.miembroActual)
const misCuotas = computed(() => (yo.value ? db.estadoCuotas(yo.value.id) : null))
const misPrestamos = computed(() => (yo.value ? db.prestamos.filter((p) => p.miembroId === yo.value.id && p.estado === 'aprobado').map((p) => ({ p, e: db.estadoPrestamo(p) })) : []))
const misPagos = computed(() => (yo.value ? db.pagos.filter((p) => p.miembroId === yo.value.id).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 5) : []))
</script>

<template>
  <h1>Inicio</h1>

  <div v-if="!tasa" class="aviso warn">
    No hay tasa registrada para hoy ({{ fecha(h) }}). No se podrán registrar pagos con fecha de hoy hasta cargarla.
    <RouterLink v-if="db.puede('tasas', 'crear')" to="/tasas">Cargar tasa</RouterLink>
    <span v-if="ultimaTasa"> Última tasa: {{ bs(ultimaTasa.valor) }} del {{ fecha(ultimaTasa.fecha) }}.</span>
  </div>

  <div v-if="db.documentosPorFirmar.length" class="aviso info">
    Tiene {{ db.documentosPorFirmar.length }} documento(s) esperando su firma (convocatorias o registros de asistencia).
    <RouterLink to="/firmas">Revisar y firmar</RouterLink>
  </div>

  <!-- MIEMBRO -->
  <template v-if="db.rol === 'miembro'">
    <div v-if="!yo" class="aviso warn">Su usuario no está vinculado a un miembro. Pida al Tesorero que lo vincule.</div>
    <template v-else>
      <div class="grid g3" style="margin-bottom: 16px">
        <div class="kpi"><div class="lbl">Tasa de hoy</div><div class="val">{{ tasa ? bs(tasa.valor) : '—' }}</div><div class="sub">Bs por dólar{{ tasa ? ' · ' + tasa.fuente : '' }}</div></div>
        <div class="kpi"><div class="lbl">Cuotas pendientes</div><div class="val" :style="{ color: misCuotas.deuda > 0 ? 'var(--rojo)' : 'var(--verde)' }">{{ usd(misCuotas.deuda) }}</div><div class="sub">{{ misCuotas.atrasados }} mes(es) atrasado(s)<template v-if="misCuotas.deuda > 0 && tasa"> · hoy son {{ bs(misCuotas.deuda * tasa.valor) }}</template></div></div>
        <div class="kpi"><div class="lbl">Préstamos</div><div class="val">{{ usd(misPrestamos.reduce((s, x) => s + x.e.saldo, 0)) }}</div><div class="sub">saldo por pagar</div></div>
      </div>
      <div class="acciones" style="margin-bottom: 16px">
        <RouterLink to="/pagos/nuevo" class="btn">Registrar un pago</RouterLink>
        <RouterLink to="/estado-cuenta" class="btn sec">Ver mi estado de cuenta</RouterLink>
        <RouterLink to="/prestamos" class="btn sec">Solicitar préstamo</RouterLink>
      </div>
      <div class="card">
        <h2>Mis últimos pagos</h2>
        <div class="tabla-wrap"><table>
          <thead><tr><th>Fecha</th><th>Concepto</th><th class="n">Monto</th><th>Estado</th></tr></thead>
          <tbody>
            <tr v-for="p in misPagos" :key="p.id"><td>{{ fecha(p.fecha) }}</td><td>{{ CONCEPTOS[p.concepto] }}</td><td class="n">{{ money(p.monto, p.moneda) }}</td><td><Estado :v="p.estado" /></td></tr>
            <tr v-if="!misPagos.length"><td colspan="4" class="vacio">Aún no ha registrado pagos</td></tr>
          </tbody>
        </table></div>
      </div>
    </template>
  </template>

  <!-- TESORERO / AUDITOR -->
  <template v-else>
    <div class="grid g4" style="margin-bottom: 16px">
      <div class="kpi"><div class="lbl">Tasa de hoy</div><div class="val">{{ tasa ? bs(tasa.valor) : '—' }}</div><div class="sub">{{ tasa?.fuente || 'sin cargar' }}</div></div>
      <div class="kpi"><div class="lbl">Capital actual</div><div class="val">{{ usd(totalUSD) }}</div><div class="sub">{{ saldos.map((c) => money(c.saldo, c.moneda)).join(' + ') }}</div></div>
      <div class="kpi"><div class="lbl">Ingresos de {{ nombreMes(mesAct) }}</div><div class="val" style="color: var(--verde)">{{ usd(delMes.ingUSD) }}</div><div class="sub">{{ bs(delMes.ingBs) }}</div></div>
      <div class="kpi"><div class="lbl">Egresos de {{ nombreMes(mesAct) }}</div><div class="val" style="color: var(--oro)">{{ usd(delMes.egUSD) }}</div><div class="sub">{{ bs(delMes.egBs) }}</div></div>
      <div class="kpi"><div class="lbl">Préstamos activos</div><div class="val">{{ activos.length }}</div><div class="sub">{{ usd(porCobrar) }} por cobrar · {{ cuotasVencidasPrest }} cuota(s) vencida(s)</div></div>
      <div class="kpi"><div class="lbl">Miembros con cuotas atrasadas</div><div class="val" :style="{ color: morosos.length ? 'var(--rojo)' : '' }">{{ morosos.length }}</div><div class="sub">{{ usd(deudaCuotas) }} adeudado</div></div>
    </div>

    <div v-if="db.esTesorero && (pendientes || egresosPend || solicitudes)" class="card">
      <h2>Por atender</h2>
      <div class="acciones">
        <RouterLink v-if="pendientes" to="/pagos" class="btn">{{ pendientes }} pago(s) por verificar</RouterLink>
        <RouterLink v-if="egresosPend" to="/caja" class="btn sec">{{ egresosPend }} egreso(s) por aprobar</RouterLink>
        <RouterLink v-if="solicitudes" to="/prestamos" class="btn sec">{{ solicitudes }} solicitud(es) de préstamo</RouterLink>
      </div>
    </div>

    <div class="grid g2">
      <div class="card">
        <h2>Ingresos y egresos (últimos 6 meses, USD)</h2>
        <div class="barras">
          <div v-for="d in grafico" :key="d.ym" class="col" :title="`${nombreMes(d.ym)}: ingresos ${usd(d.ing)}, egresos ${usd(d.eg)}`">
            <div class="par"><div class="b i" :style="{ height: d.hi + '%' }"></div><div class="b e" :style="{ height: d.he + '%' }"></div></div>
            <div class="m">{{ d.lbl }}</div>
          </div>
        </div>
        <div class="leyenda"><span><i style="background: var(--verde)"></i>Ingresos</span><span><i style="background: var(--oro)"></i>Egresos</span></div>
      </div>
      <div class="card">
        <h2>Saldo por cuenta</h2>
        <table>
          <tbody>
            <tr v-for="c in saldos" :key="c.id"><td>{{ c.nombre }}<div class="muted">{{ c.banco }}</div></td><td class="n">{{ money(c.saldo, c.moneda) }}</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </template>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDb, CONCEPTOS } from '../stores/db'
import { usd, bs, money, fecha, nombreMes, hoy } from '../utils/format'
import Estado from '../components/Estado.vue'
import Encabezado from '../components/Encabezado.vue'
import Firmas from '../components/Firmas.vue'

const db = useDb()
const route = useRoute()
const router = useRouter()
const esMiembro = db.rol === 'miembro'
const imprimir = () => window.print()
const sel = ref(esMiembro ? db.miembroActual?.id : route.params.id || '')
watch(() => route.params.id, (v) => { if (!esMiembro && v) sel.value = v })
watch(sel, (v) => { if (!esMiembro) router.replace('/estado-cuenta/' + (v || '')) })

const m = computed(() => db.miembros.find((x) => x.id === sel.value))
const cuotas = computed(() => (m.value ? db.estadoCuotas(m.value.id) : null))
const pagos = computed(() => db.pagos.filter((p) => p.miembroId === sel.value).sort((a, b) => b.fecha.localeCompare(a.fecha)))
const prestamos = computed(() => db.prestamos.filter((p) => p.miembroId === sel.value && p.estado === 'aprobado').map((p) => ({ p, e: db.estadoPrestamo(p) })))
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">Estado de cuenta</h1>
    <button v-if="m" class="btn sec der" @click="imprimir">Imprimir / PDF</button>
  </div>
  <div v-if="!esMiembro" class="card fila no-print">
    <label>Miembro
      <select v-model="sel"><option value="">Seleccione…</option><option v-for="x in [...db.miembros].sort((a, b) => a.nombre.localeCompare(b.nombre))" :key="x.id" :value="x.id">{{ x.nombre }}</option></select>
    </label>
  </div>

  <div v-if="m" class="doc">
    <Encabezado titulo="Estado de cuenta individual" :subtitulo="`${m.nombre} · C.I. ${m.cedula || '—'} · ${m.grado || ''}`" />
    <div class="grid g4" style="margin-bottom: 8px">
      <div class="kpi"><div class="lbl">Cuota mensual</div><div class="val">{{ usd(cuotas.cuota) }}</div></div>
      <div class="kpi"><div class="lbl">Deuda por cuotas</div><div class="val" :style="{ color: cuotas.deuda ? 'var(--rojo)' : 'var(--verde)' }">{{ usd(cuotas.deuda) }}</div><div class="sub">{{ cuotas.atrasados }} mes(es) atrasado(s)<template v-if="cuotas.deuda && db.tasaHoy"> · hoy {{ bs(cuotas.deuda * db.tasaHoy.valor) }}</template></div></div>
      <div class="kpi"><div class="lbl">Saldo a favor</div><div class="val">{{ usd(cuotas.aFavor) }}</div></div>
      <div class="kpi"><div class="lbl">Por verificar</div><div class="val">{{ usd(cuotas.pendientesVerif) }}</div><div class="sub">pagos de cuota en revisión</div></div>
    </div>

    <h3>Capitaciones mensuales</h3>
    <div class="tabla-wrap"><table>
      <thead><tr><th>Mes</th><th>Vence</th><th class="n">Cuota</th><th class="n">Pagado</th><th class="n">Pendiente</th><th>Estado</th></tr></thead>
      <tbody>
        <tr v-for="x in [...cuotas.meses].reverse()" :key="x.mes">
          <td style="text-transform: capitalize">{{ x.mes === 'anterior' ? 'Periodos anteriores' : nombreMes(x.mes) }}<div v-if="x.nota" class="muted">{{ x.nota }}</div></td><td>{{ x.mes === 'anterior' ? '—' : fecha(x.vence) }}</td>
          <td class="n">{{ usd(x.cuota) }}</td><td class="n">{{ usd(x.aplicado) }}</td><td class="n">{{ usd(x.cuota - x.aplicado) }}</td><td><Estado :v="x.estado" /></td>
        </tr>
      </tbody>
    </table></div>

    <template v-if="prestamos.length">
      <h3>Préstamos</h3>
      <div v-for="{ p, e } in prestamos" :key="p.id" style="margin-bottom: 10px">
        <div class="muted">{{ p.motivo }} · monto {{ usd(p.monto) }} · interés {{ p.interes }} % · total {{ usd(p.total) }} · abonado {{ usd(e.abonado) }} · <b>saldo {{ usd(e.saldo) }}</b></div>
        <div class="tabla-wrap"><table>
          <thead><tr><th>Cuota</th><th>Vence</th><th class="n">Monto</th><th class="n">Pagado</th><th>Estado</th></tr></thead>
          <tbody><tr v-for="c in e.cuotas" :key="c.n"><td>{{ c.n }}</td><td>{{ fecha(c.vence) }}</td><td class="n">{{ usd(c.monto) }}</td><td class="n">{{ usd(c.pagado) }}</td><td><Estado :v="c.estado" /></td></tr></tbody>
        </table></div>
      </div>
    </template>

    <h3>Pagos registrados</h3>
    <div class="tabla-wrap"><table>
      <thead><tr><th>Fecha</th><th>Concepto</th><th>Banco / Ref.</th><th class="n">Monto</th><th class="n">Tasa</th><th class="n">USD</th><th class="n">Bs</th><th>Estado</th></tr></thead>
      <tbody>
        <tr v-for="p in pagos" :key="p.id">
          <td>{{ fecha(p.fecha) }}</td><td>{{ CONCEPTOS[p.concepto] }}</td><td>{{ p.bancoOrigen }} {{ p.referencia ? '· ' + p.referencia : '' }}</td>
          <td class="n">{{ money(p.monto, p.moneda) }}</td><td class="n">{{ bs(p.tasa) }}</td><td class="n">{{ usd(p.montoUSD) }}</td><td class="n">{{ bs(p.montoBs) }}</td><td><Estado :v="p.estado" /></td>
        </tr>
        <tr v-if="!pagos.length"><td colspan="8" class="vacio">Sin pagos</td></tr>
      </tbody>
    </table></div>
    <Firmas />
  </div>
  <div v-else-if="esMiembro" class="aviso warn">Su usuario no está vinculado a un miembro.</div>
</template>

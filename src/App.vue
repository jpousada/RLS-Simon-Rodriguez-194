<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDb, ROLES } from './stores/db'
import { bs } from './utils/format'
import { mesesDelLibro, etiquetaMes } from './utils/libro'

const db = useDb()
const route = useRoute()
const router = useRouter()
const menuAbierto = ref(false)
const logo = ref(true)
const logoUrl = import.meta.env.BASE_URL + 'logo-logia.jpg' // archivo en public/
let abiertoGuardado = true
try { abiertoGuardado = localStorage.getItem('menu-libro') !== '0' } catch { /* sin almacenamiento */ }
const libroAbierto = ref(abiertoGuardado)
watch(libroAbierto, (v) => { try { localStorage.setItem('menu-libro', v ? '1' : '0') } catch { /* nada */ } })
// Una entrada por cada hoja del Excel: meses de contabilidad + Membresía + Resumen + Resumen egresos
const hojas = computed(() => (db.puede('libro') ? [
  ...mesesDelLibro(db).map((ym) => ({ to: '/libro/' + ym, txt: 'Contabilidad ' + etiquetaMes(ym) })),
  { to: '/libro/membresia', txt: 'Membresía' },
  { to: '/libro/resumen', txt: 'Resumen' },
  { to: '/libro/resumen-egresos', txt: 'Resumen egresos' },
] : []))
watch(() => route.fullPath, () => (menuAbierto.value = false))
// Tasa BCV automática: al entrar y luego cada 30 minutos (si entra un administrador, queda guardada)
watch(() => db.rol, (r) => { if (r) db.actualizarTasaAuto() }, { immediate: true })
setInterval(() => { if (db.rol) db.actualizarTasaAuto() }, 30 * 60 * 1000)
const baseVacia = computed(() => db.modoServidor && db.esTesorero && !db.miembros.length)

const enlaces = computed(() => {
  const r = db.rol
  const todos = [
    { to: '/', txt: 'Inicio', roles: ['tesorero', 'venerable', 'miembro'] },
    { to: '/pagos/nuevo', txt: 'Registrar pago', roles: ['tesorero', 'venerable', 'miembro'] },
    { to: '/pagos', txt: db.puede('pagos') ? 'Pagos' : 'Mis pagos', roles: ['tesorero', 'venerable', 'miembro'] },
    { to: '/estado-cuenta', txt: 'Estado de cuenta', roles: ['tesorero', 'venerable', 'miembro'] },
    { to: '/prestamos', txt: db.puede('prestamos') ? 'Préstamos' : 'Mis préstamos', roles: ['tesorero', 'venerable', 'miembro'] },
    ...(db.miembroActual ? [{ to: '/mis-datos', txt: 'Mis datos', roles: ['tesorero', 'venerable', 'miembro'] }] : []),
    ...(db.puedeVerAsistencia('Compañero') || db.puedeVerAsistencia('Aprendiz') ? [{ to: '/asistencia', txt: 'Asistencia y planchas', roles: ['tesorero', 'venerable', 'miembro'] }] : []),
    { to: '/convocatorias', txt: 'Convocatorias', roles: ['tesorero', 'venerable', 'miembro'] },
    { to: '/secretaria', txt: 'Secretaría', roles: ['venerable'], vista: 'secretaria' },
    { to: '/caja', txt: 'Ingresos y egresos', roles: ['tesorero', 'venerable'], vista: 'caja' },
    { to: '/tasas', txt: 'Tasa del día', roles: ['tesorero', 'venerable'], vista: 'tasas' },
    { to: '/miembros', txt: 'Miembros', roles: ['tesorero', 'venerable'], vista: 'miembros' },
    { to: '/reportes', txt: 'Reportes', roles: ['tesorero', 'venerable'], vista: 'reportes' },
    { to: '/auditoria', txt: 'Auditoría', roles: ['tesorero', 'venerable'], vista: 'auditoria' },
    { to: '/roles-permisos', txt: 'Roles y permisos', roles: ['tesorero', 'venerable'] },
    ...(db.esTesorero || db.misCargosFirma.length ? [{ to: '/firmas', txt: db.documentosPorFirmar.length ? `Firmas digitales (${db.documentosPorFirmar.length})` : 'Firmas digitales', roles: ['tesorero', 'venerable', 'miembro'] }] : []),
    { to: '/configuracion', txt: 'Configuración', roles: ['tesorero', 'venerable'] },
  ]
  return todos.filter((e) => e.roles.includes(r) || (e.vista && db.puede(e.vista)))
})

async function salir() {
  await db.salir()
  router.push('/entrar')
}
</script>

<template>
  <div v-if="!db.usuario || route.meta.publica"><RouterView /></div>
  <div v-else class="layout">
    <header class="topbar no-print">
      <button class="hamb" @click="menuAbierto = !menuAbierto" aria-label="Menú">☰</button>
      <img v-if="logo" :src="logoUrl" alt="Logo de la Logia" class="logo-cab" @error="logo = false" />
      <div class="marca">
        <strong>Tesorería</strong>
        <span>R∴L∴S∴ Simón Rodríguez N.º 194</span>
      </div>
      <div class="tasa-chip" :class="{ falta: !db.tasaHoy }" :title="db.tasaHoy ? 'Fuente: ' + db.tasaHoy.fuente : ''" @click="db.esTesorero && router.push('/tasas')">
        <template v-if="db.tasaHoy">BCV hoy: {{ bs(db.tasaHoy.valor) }}</template>
        <template v-else>Sin tasa hoy</template>
      </div>
    </header>
    <nav class="sidebar no-print" :class="{ abierto: menuAbierto }">
      <div class="quien">
        <div class="nombre">{{ db.miembroActual?.nombre || db.usuario.nombre || db.usuario.usuario }}</div>
        <div class="rol">{{ ROLES[db.rol] }}<span v-if="db.modoServidor"> · {{ db.sync.guardando ? 'guardando…' : 'en línea' }}</span></div>
      </div>
      <RouterLink v-for="e in enlaces" :key="e.to" :to="e.to" class="nav" :class="{ activo: route.path === e.to }">{{ e.txt }}</RouterLink>
      <template v-if="hojas.length">
        <button class="nav-grupo" @click="libroAbierto = !libroAbierto">Libro contable (hojas) <span>{{ libroAbierto ? '▾' : '▸' }}</span></button>
        <template v-if="libroAbierto">
          <RouterLink v-for="e in hojas" :key="e.to" :to="e.to" class="nav sub" :class="{ activo: route.path === e.to }">{{ e.txt }}</RouterLink>
        </template>
      </template>
      <button class="nav salir" @click="salir">Cerrar sesión</button>
    </nav>
    <div v-if="menuAbierto" class="velo no-print" @click="menuAbierto = false"></div>
    <main class="contenido">
      <div v-if="db.sync.error" class="aviso error no-print">{{ db.sync.error }}</div>
      <div v-if="baseVacia && route.path !== '/configuracion'" class="aviso warn no-print">La base de datos está vacía: no hay miembros ni contabilidad cargados. Vaya a <RouterLink to="/configuracion">Configuración → Importar desde Excel</RouterLink> y cargue el libro «Contabilidad SR194».</div>
      <RouterView />
    </main>
  </div>
</template>

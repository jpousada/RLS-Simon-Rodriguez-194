<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDb, ROLES } from './stores/db'
import { bs, fecha } from './utils/format'

const db = useDb()
const route = useRoute()
const router = useRouter()
const menuAbierto = ref(false)
watch(() => route.fullPath, () => (menuAbierto.value = false))

const enlaces = computed(() => {
  const r = db.rol
  const todos = [
    { to: '/', txt: 'Inicio', roles: ['tesorero', 'auditor', 'miembro'] },
    { to: '/pagos/nuevo', txt: 'Registrar pago', roles: ['tesorero', 'miembro'] },
    { to: '/pagos', txt: r === 'miembro' ? 'Mis pagos' : 'Pagos', roles: ['tesorero', 'auditor', 'miembro'] },
    { to: '/estado-cuenta', txt: 'Estado de cuenta', roles: ['tesorero', 'auditor', 'miembro'] },
    { to: '/prestamos', txt: r === 'miembro' ? 'Mis préstamos' : 'Préstamos', roles: ['tesorero', 'auditor', 'miembro'] },
    { to: '/caja', txt: 'Ingresos y egresos', roles: ['tesorero', 'auditor'] },
    { to: '/tasas', txt: 'Tasa del día', roles: ['tesorero', 'auditor', 'miembro'] },
    { to: '/miembros', txt: 'Miembros', roles: ['tesorero', 'auditor'] },
    { to: '/reportes', txt: 'Reportes', roles: ['tesorero', 'auditor'] },
    { to: '/auditoria', txt: 'Auditoría', roles: ['tesorero', 'auditor'] },
    { to: '/configuracion', txt: 'Configuración', roles: ['tesorero'] },
  ]
  return todos.filter((e) => e.roles.includes(r))
})

function salir() {
  db.salir()
  router.push('/entrar')
}
</script>

<template>
  <div v-if="!db.usuario || route.meta.publica"><RouterView /></div>
  <div v-else class="layout">
    <header class="topbar no-print">
      <button class="hamb" @click="menuAbierto = !menuAbierto" aria-label="Menú">☰</button>
      <div class="marca">
        <strong>Tesorería</strong>
        <span>R∴L∴S∴ Simón Rodríguez N.º 194</span>
      </div>
      <div class="tasa-chip" :class="{ falta: !db.tasaHoy }" @click="router.push('/tasas')">
        <template v-if="db.tasaHoy">Tasa hoy: {{ bs(db.tasaHoy.valor) }}</template>
        <template v-else>Sin tasa hoy</template>
      </div>
    </header>
    <nav class="sidebar no-print" :class="{ abierto: menuAbierto }">
      <div class="quien">
        <div class="nombre">{{ db.miembroActual?.nombre || db.usuario.nombre || db.usuario.usuario }}</div>
        <div class="rol">{{ ROLES[db.rol] }}</div>
      </div>
      <RouterLink v-for="e in enlaces" :key="e.to" :to="e.to" class="nav" :class="{ activo: route.path === e.to }">{{ e.txt }}</RouterLink>
      <button class="nav salir" @click="salir">Cerrar sesión</button>
    </nav>
    <div v-if="menuAbierto" class="velo no-print" @click="menuAbierto = false"></div>
    <main class="contenido">
      <RouterView />
    </main>
  </div>
</template>

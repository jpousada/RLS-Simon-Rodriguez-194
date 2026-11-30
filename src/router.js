import { createRouter, createWebHashHistory } from 'vue-router'
import { useDb } from './stores/db'

const T = ['tesorero']
const TA = ['tesorero', 'auditor']
const TODOS = ['tesorero', 'auditor', 'miembro']

const routes = [
  { path: '/entrar', component: () => import('./views/LoginView.vue'), meta: { publica: true } },
  { path: '/', component: () => import('./views/InicioView.vue'), meta: { roles: TODOS, titulo: 'Inicio' } },
  { path: '/pagos', component: () => import('./views/PagosView.vue'), meta: { roles: TODOS, titulo: 'Pagos' } },
  { path: '/pagos/nuevo', component: () => import('./views/NuevoPagoView.vue'), meta: { roles: ['tesorero', 'miembro'], titulo: 'Registrar pago' } },
  { path: '/estado-cuenta/:id?', component: () => import('./views/EstadoCuentaView.vue'), meta: { roles: TODOS, titulo: 'Estado de cuenta' } },
  { path: '/prestamos', component: () => import('./views/PrestamosView.vue'), meta: { roles: TODOS, titulo: 'Préstamos' } },
  { path: '/miembros', component: () => import('./views/MiembrosView.vue'), meta: { roles: TA, titulo: 'Miembros' } },
  { path: '/tasas', component: () => import('./views/TasasView.vue'), meta: { roles: TODOS, titulo: 'Tasa del día' } },
  { path: '/caja', component: () => import('./views/CajaView.vue'), meta: { roles: TA, titulo: 'Ingresos y egresos' } },
  { path: '/reportes', component: () => import('./views/ReportesView.vue'), meta: { roles: TA, titulo: 'Reportes' } },
  { path: '/configuracion', component: () => import('./views/ConfiguracionView.vue'), meta: { roles: T, titulo: 'Configuración' } },
  { path: '/auditoria', component: () => import('./views/AuditoriaView.vue'), meta: { roles: TA, titulo: 'Auditoría' } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({ history: createWebHashHistory(), routes })

router.beforeEach((to) => {
  const db = useDb()
  if (!db.sesion) db.restaurarSesion()
  if (to.meta.publica) return true
  if (!db.usuario) return '/entrar'
  if (to.meta.roles && !to.meta.roles.includes(db.rol)) return '/'
  return true
})

export default router

import { createRouter, createWebHashHistory } from 'vue-router'
import { useDb } from './stores/db'

const T = ['tesorero', 'venerable']
const TA = ['tesorero', 'venerable']
const TODOS = ['tesorero', 'venerable', 'miembro']

const routes = [
  { path: '/entrar', component: () => import('./views/LoginView.vue'), meta: { publica: true } },
  { path: '/', component: () => import('./views/InicioView.vue'), meta: { roles: TODOS, titulo: 'Inicio' } },
  { path: '/pagos', component: () => import('./views/PagosView.vue'), meta: { roles: TODOS, titulo: 'Pagos' } },
  { path: '/pagos/nuevo', component: () => import('./views/NuevoPagoView.vue'), meta: { roles: TODOS, titulo: 'Registrar pago' } },
  { path: '/estado-cuenta/:id?', component: () => import('./views/EstadoCuentaView.vue'), meta: { roles: TODOS, titulo: 'Estado de cuenta' } },
  { path: '/prestamos', component: () => import('./views/PrestamosView.vue'), meta: { roles: TODOS, titulo: 'Préstamos' } },
  { path: '/mis-datos', component: () => import('./views/MisDatosView.vue'), meta: { roles: TODOS, titulo: 'Mis datos' } },
  { path: '/asistencia', component: () => import('./views/AsistenciaView.vue'), meta: { roles: TODOS, titulo: 'Asistencia y planchas' } },
  { path: '/miembros', component: () => import('./views/MiembrosView.vue'), meta: { roles: TA, titulo: 'Miembros' } },
  { path: '/tasas', component: () => import('./views/TasasView.vue'), meta: { roles: TA, titulo: 'Tasa del día' } },
  { path: '/caja', component: () => import('./views/CajaView.vue'), meta: { roles: TA, titulo: 'Ingresos y egresos' } },
  { path: '/reportes', component: () => import('./views/ReportesView.vue'), meta: { roles: TA, titulo: 'Reportes' } },
  { path: '/configuracion', component: () => import('./views/ConfiguracionView.vue'), meta: { roles: T, titulo: 'Configuración' } },
  { path: '/auditoria', component: () => import('./views/AuditoriaView.vue'), meta: { roles: TA, titulo: 'Auditoría' } },
  { path: '/libro/resumen', component: () => import('./views/LibroResumenView.vue'), meta: { roles: TA, titulo: 'Resumen' } },
  { path: '/libro/resumen-egresos', component: () => import('./views/LibroEgresosView.vue'), meta: { roles: TA, titulo: 'Resumen de egresos' } },
  { path: '/libro/membresia', component: () => import('./views/LibroMembresiaView.vue'), meta: { roles: TA, titulo: 'Membresía' } },
  { path: '/libro/:ym(\\d{4}-\\d{2})', component: () => import('./views/LibroMesView.vue'), meta: { roles: TA, titulo: 'Contabilidad del mes' } },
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

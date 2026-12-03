import { createRouter, createWebHashHistory } from 'vue-router'
import { useDb } from './stores/db'
import { capturarEnlaceCorreo } from './utils/enlaceCorreo'

const T = ['tesorero', 'venerable']
const TA = ['tesorero', 'venerable']
const TODOS = ['tesorero', 'venerable', 'miembro']

const routes = [
  { path: '/nueva-clave', component: () => import('./views/NuevaClaveView.vue'), meta: { publica: true } },
  { path: '/recibo/:id', component: () => import('./views/ReciboView.vue'), meta: { roles: TODOS, titulo: 'Recibo de pago' } },
  { path: '/cambiar-clave', component: () => import('./views/CambiarClaveView.vue'), meta: { roles: TODOS, titulo: 'Cambiar mi contraseña' } },
  { path: '/entrar', component: () => import('./views/LoginView.vue'), meta: { publica: true } },
  { path: '/', component: () => import('./views/InicioView.vue'), meta: { roles: TODOS, titulo: 'Inicio' } },
  { path: '/pagos', component: () => import('./views/PagosView.vue'), meta: { roles: TODOS, titulo: 'Pagos' } },
  { path: '/pagos/nuevo', component: () => import('./views/NuevoPagoView.vue'), meta: { roles: TODOS, titulo: 'Registrar pago' } },
  { path: '/estado-cuenta/:id?', component: () => import('./views/EstadoCuentaView.vue'), meta: { roles: TODOS, titulo: 'Estado de cuenta' } },
  { path: '/prestamos', component: () => import('./views/PrestamosView.vue'), meta: { roles: TODOS, titulo: 'Préstamos' } },
  { path: '/mis-datos', component: () => import('./views/MisDatosView.vue'), meta: { roles: TODOS, titulo: 'Mis datos' } },
  { path: '/asistencia', component: () => import('./views/AsistenciaView.vue'), meta: { roles: TODOS, titulo: 'Asistencia y planchas' } },
  { path: '/secretaria', component: () => import('./views/SecretariaView.vue'), meta: { roles: ['venerable'], vista: 'secretaria', titulo: 'Secretaría' } },
  { path: '/secretaria/:id', component: () => import('./views/TenidaView.vue'), meta: { roles: ['venerable'], vista: 'secretaria', titulo: 'Tenida' } },
  { path: '/convocatorias', component: () => import('./views/ConvocatoriasView.vue'), meta: { roles: TODOS, titulo: 'Convocatorias' } },
  { path: '/miembros', component: () => import('./views/MiembrosView.vue'), meta: { roles: TA, vista: 'miembros', titulo: 'Miembros' } },
  { path: '/tasas', component: () => import('./views/TasasView.vue'), meta: { roles: TA, vista: 'tasas', titulo: 'Tasa del día' } },
  { path: '/caja', component: () => import('./views/CajaView.vue'), meta: { roles: TA, vista: 'caja', titulo: 'Ingresos y egresos' } },
  { path: '/reportes', component: () => import('./views/ReportesView.vue'), meta: { roles: TA, vista: 'reportes', titulo: 'Reportes' } },
  { path: '/roles-permisos', component: () => import('./views/RolesPermisosView.vue'), meta: { roles: T, titulo: 'Roles y permisos' } },
  // v14: también la abren los dueños de una firma (Vigilantes, Orador, Secretario) para autorizarla y ver lo que deben firmar
  { path: '/firmas', component: () => import('./views/FirmasView.vue'), meta: { roles: TODOS, titulo: 'Firmas digitales' } },
  { path: '/configuracion', component: () => import('./views/ConfiguracionView.vue'), meta: { roles: T, titulo: 'Configuración' } },
  { path: '/auditoria', component: () => import('./views/AuditoriaView.vue'), meta: { roles: TA, vista: 'auditoria', titulo: 'Auditoría' } },
  { path: '/libro/resumen', component: () => import('./views/LibroResumenView.vue'), meta: { roles: TA, vista: 'libro', titulo: 'Resumen' } },
  { path: '/libro/resumen-egresos', component: () => import('./views/LibroEgresosView.vue'), meta: { roles: TA, vista: 'libro', titulo: 'Resumen de egresos' } },
  { path: '/libro/membresia', component: () => import('./views/LibroMembresiaView.vue'), meta: { roles: TA, vista: 'libro', titulo: 'Membresía' } },
  { path: '/libro/:ym(\\d{4}-\\d{2})', component: () => import('./views/LibroMesView.vue'), meta: { roles: TA, vista: 'libro', titulo: 'Contabilidad del mes' } },
  // Rutas desconocidas → inicio (o la pantalla de nueva clave si viene del enlace del correo)
  { path: '/:pathMatch(.*)*', redirect: (to) => (capturarEnlaceCorreo(to.fullPath) ? '/nueva-clave' : '/') },
]

const router = createRouter({ history: createWebHashHistory(), routes })

router.beforeEach((to) => {
  const db = useDb()
  if (!db.sesion) db.restaurarSesion()
  if (to.meta.publica) return true
  if (!db.usuario) return '/entrar'
  // Clave inicial = cédula: primero debe poner una propia
  if (db.perfil?.clave_temporal && to.path !== '/cambiar-clave') return '/cambiar-clave'
  // Pantallas asignables en «Roles y permisos»
  if (to.meta.roles && !to.meta.roles.includes(db.rol) && !(to.meta.vista && db.puede(to.meta.vista))) return '/'
  return true
})

export default router

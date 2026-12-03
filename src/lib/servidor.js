// Conexión opcional a Supabase. Si no hay variables de entorno, la app funciona
// en «modo local» (datos en el navegador), como en las versiones anteriores.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const clave = import.meta.env.VITE_SUPABASE_ANON_KEY

// window.__SUPABASE_PRUEBA__ solo se usa en las pruebas automáticas
export const supabase =
  (typeof window !== 'undefined' && window.__SUPABASE_PRUEBA__) || (url && clave ? createClient(url, clave, { auth: { detectSessionInUrl: false } }) : null)

export const modoServidor = !!supabase

// Colecciones de la app y su tabla en Supabase
export const TABLAS = {
  miembros: { tabla: 'miembros' },
  pagos: { tabla: 'pagos', miembro: true },
  prestamos: { tabla: 'prestamos', miembro: true },
  ingresos: { tabla: 'ingresos' },
  egresos: { tabla: 'egresos' },
  tasas: { tabla: 'tasas', clave: 'fecha' },
  cuentas: { tabla: 'cuentas' },
  auditoria: { tabla: 'auditoria', soloAgregar: true },
  asistencia: { tabla: 'asistencia', columnas: (x) => ({ grado: x.grado }) },
  tenidas: { tabla: 'tenidas' },
  // v14: firmas con conformidad (quién firmó qué documento y cuándo)
  firmasDoc: { tabla: 'firmas_doc', opcional: true },
}

export async function leerTabla(tabla) {
  const filas = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from(tabla).select('id, data').range(desde, desde + 999)
    if (error) throw error
    filas.push(...data)
    if (data.length < 1000) break
  }
  return filas
}

export function mensajeError(e) {
  const m = e?.message || String(e)
  if (/row-level security|permission denied/i.test(m)) return 'No tiene permiso para hacer este cambio.'
  if (/captcha/i.test(m)) return 'No se pudo comprobar que usted es una persona (verificación de seguridad). Espere a que aparezca la marca de verificación y vuelva a intentarlo; si sigue fallando, recargue la página.'
  if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.'
  if (/Email not confirmed/i.test(m)) return 'Debe confirmar su correo antes de entrar (revise su bandeja de entrada).'
  if (/No autorizado|lista de miembros/i.test(m)) return 'Sus datos no aparecen en la lista de miembros del Taller.'
  if (/Ya existe un acceso/i.test(m)) return 'Ya existe un acceso para este miembro. Use «Entrar».'
  if (/already registered|already been registered/i.test(m)) return 'Ese correo ya tiene una cuenta. Use «Entrar».'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sin conexión con el servidor. Revise su internet.'
  if (/same.*password|different from the old/i.test(m)) return 'La nueva contraseña debe ser distinta de la anterior.'
  if (/rate limit|security purposes/i.test(m)) return 'Ya se envió un correo hace poco. Espere unos minutos y vuelva a intentarlo.'
  if (/Primero cargue la c|Solo el Venerable|no tiene acceso todav|Las cuentas de administrador/i.test(m)) return m.replace(/^.*?(Primero|Solo|Este|Las)/, '$1')
  if (/Password should be/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.'
  return m
}

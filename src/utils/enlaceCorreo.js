// Enlace del correo «Restablecer contraseña»: Supabase vuelve con los datos después del #.
// Se guardan aparte para la pantalla de nueva clave (la app usa el # para sus rutas).
export function capturarEnlaceCorreo(texto) {
  const t = String(texto || '').replace(/^#?\/?/, '')
  if (!/access_token=|error_description=/.test(t)) return false
  try { sessionStorage.setItem('recuperacion', JSON.stringify(Object.fromEntries(new URLSearchParams(t)))) } catch { /* sin almacenamiento */ }
  return true
}

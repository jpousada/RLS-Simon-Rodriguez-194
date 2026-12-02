<script setup>
import { ref, computed } from 'vue'
import { useDb, VISTAS, ACCIONES, NOMBRE_ACCION, accionesDePermiso } from '../stores/db'

const db = useDb()
const sel = ref('')
const ok = ref('')
const error = ref('')
const guardando = ref('')

const hermanos = computed(() => db.miembros.filter((m) => m.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre)))
const cuentaDe = (id) => db.usuarios.find((u) => u.miembroId === id)
const esAdmin = (id) => ['tesorero', 'venerable'].includes(cuentaDe(id)?.rol)
// La Secretaría es el único rol que se le asigna al Tesorero (no la tiene por defecto)
const bloqueado = (id, vista) => esAdmin(id) && !(vista === 'secretaria' && cuentaDe(id)?.rol === 'tesorero')
const accionesDe = (mid, vista) => accionesDePermiso(db.permisos.find((x) => x.miembroId === mid && x.vista === vista))
const tiene = (mid, vista, a) => (bloqueado(mid, vista) ? true : accionesDe(mid, vista).includes(a))
const elegido = computed(() => db.miembros.find((m) => m.id === sel.value))
const texto = (l) => (l.length ? l.map((a) => NOMBRE_ACCION[a]).join(', ') : 'sin acceso')

// Resumen: hermanos que tienen al menos un permiso
const conPermisos = computed(() => {
  const ids = [...new Set(db.permisos.map((x) => x.miembroId))]
  return ids.map((id) => ({ id, nombre: db.nombreMiembro(id), lista: db.permisos.filter((x) => x.miembroId === id).sort((a, b) => Object.keys(VISTAS).indexOf(a.vista) - Object.keys(VISTAS).indexOf(b.vista)) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))
})

async function guardar(vista, lista) {
  ok.value = ''
  error.value = ''
  guardando.value = vista
  try {
    await db.asignarPermiso(sel.value, vista, lista)
    ok.value = `${elegido.value.nombre}: «${VISTAS[vista].nombre}» → ${texto(accionesDe(sel.value, vista))}. Lo verá la próxima vez que entre o recargue la página.`
  } catch (e) {
    error.value = e.message
  } finally {
    guardando.value = ''
  }
}
// Marcar Crear, Editar o Borrar marca también Ver; quitar Ver quita todo
function alternar(vista, a, marcado) {
  let l = accionesDe(sel.value, vista).filter((x) => x !== a)
  if (marcado) l.push(a)
  else if (a === 'ver') l = []
  return guardar(vista, l)
}
const todas = (vista) => guardar(vista, ACCIONES.filter((a) => VISTAS[vista][a]))
const ninguna = (vista) => guardar(vista, [])
async function quitarTodos(id) {
  if (!window.confirm(`¿Quitar todos los permisos de ${db.nombreMiembro(id)}?`)) return
  error.value = ''
  try {
    for (const x of db.permisos.filter((p) => p.miembroId === id)) await db.asignarPermiso(id, x.vista, [])
    ok.value = `Se quitaron los permisos de ${db.nombreMiembro(id)}.`
  } catch (e) { error.value = e.message }
}
const imprimir = () => window.print()
</script>

<template>
  <div class="acciones no-print" style="margin-bottom: 12px">
    <h1 style="margin: 0">Roles y permisos</h1>
    <div class="acciones der"><button class="btn sec" @click="imprimir">Imprimir</button></div>
  </div>
  <div class="aviso info no-print">
    Aquí el Venerable Maestro y el Tesorero dan a un hermano permisos en cada pantalla. Son cuatro casillas independientes:
    <b>Ver</b> (entrar y consultar), <b>Crear</b> (agregar registros nuevos), <b>Editar</b> (modificar los que ya existen) y <b>Borrar</b> (eliminar).
    Al marcar Crear, Editar o Borrar se marca también Ver. Lo personal de cada hermano (Inicio, Mis pagos, Mis datos, Registrar pago, recibos, Convocatorias) sigue abierto para todos.
    El VM y el Tesorero tienen siempre acceso total, salvo la Secretaría, que el Tesorero solo tiene si se la asignan aquí. «Configuración» y «Roles y permisos» son solo de ellos.
  </div>
  <div v-if="ok" class="aviso ok no-print">{{ ok }}</div>
  <div v-if="error" class="aviso error no-print">{{ error }}</div>

  <div class="card grid no-print">
    <label>Hermano
      <select v-model="sel">
        <option value="">Seleccione…</option>
        <option v-for="m in hermanos" :key="m.id" :value="m.id">{{ m.nombre }}{{ m.grado ? ' · ' + m.grado : '' }}{{ cuentaDe(m.id) ? '' : ' (sin acceso a la página)' }}</option>
      </select>
    </label>
    <template v-if="elegido">
      <div v-if="esAdmin(elegido.id)" class="aviso info">{{ elegido.nombre }} es administrador (Venerable Maestro o Tesorero): ya tiene acceso total.<template v-if="cuentaDe(elegido.id)?.rol === 'tesorero'"> La excepción es <b>Secretaría</b>: el Tesorero no la tiene por defecto y aquí se le puede asignar.</template></div>
      <div v-else-if="!cuentaDe(elegido.id)" class="aviso warn">{{ elegido.nombre }} aún no tiene acceso a la página. Puede asignarle permisos ahora; los tendrá cuando entre por primera vez (o créele el acceso con su cédula en Miembros).</div>
      <div class="tabla-wrap"><table class="permisos">
        <thead><tr><th>Pantalla (rol)</th><th v-for="a in ACCIONES" :key="a" class="c">{{ NOMBRE_ACCION[a] }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="(v, k) in VISTAS" :key="k">
            <td><b>{{ v.nombre }}</b><div v-if="v.nota" class="muted" style="font-size: 12px">{{ v.nota }}</div></td>
            <td v-for="a in ACCIONES" :key="a" class="c" :title="v[a] || ''">
              <template v-if="v[a]">
                <label class="casilla"><input type="checkbox" :checked="tiene(elegido.id, k, a)" :disabled="bloqueado(elegido.id, k) || guardando === k" @change="alternar(k, a, $event.target.checked)" /></label>
                <div class="muted" style="font-size: 11px; line-height: 1.2">{{ v[a] }}</div>
              </template>
              <span v-else class="muted">—</span>
            </td>
            <td class="acciones">
              <template v-if="!bloqueado(elegido.id, k)">
                <button class="btn sec sm" :disabled="guardando === k" @click="todas(k)">Todo</button>
                <button class="btn sec sm" :disabled="guardando === k" @click="ninguna(k)">Nada</button>
              </template>
            </td>
          </tr>
        </tbody>
      </table></div>
    </template>
  </div>

  <div class="card doc">
    <h2>Hermanos con permisos asignados ({{ conPermisos.length }})</h2>
    <div class="tabla-wrap"><table>
      <thead><tr><th>Hermano</th><th>Permisos</th><th class="no-print"></th></tr></thead>
      <tbody>
        <tr v-for="h in conPermisos" :key="h.id">
          <td>{{ h.nombre }}</td>
          <td><span v-for="x in h.lista" :key="x.id" class="badge" :class="accionesDePermiso(x).includes('borrar') ? 'b-mal' : accionesDePermiso(x).length > 1 ? 'b-ok' : 'b-neu'" style="margin: 2px">{{ VISTAS[x.vista]?.nombre }}: {{ texto(accionesDePermiso(x)) }}</span></td>
          <td class="no-print acciones"><button class="btn sec sm" @click="sel = h.id; ok = ''">Cambiar</button><button class="btn peligro sm" @click="quitarTodos(h.id)">Quitar todos</button></td>
        </tr>
        <tr v-if="!conPermisos.length"><td colspan="3" class="vacio">Ningún hermano tiene permisos asignados todavía.</td></tr>
      </tbody>
    </table></div>
  </div>
</template>

<style scoped>
.permisos td.c, .permisos th.c { text-align: center; min-width: 110px; vertical-align: top; }
.casilla { display: flex; justify-content: center; }
.casilla input { width: 20px; height: 20px; cursor: pointer; }
</style>

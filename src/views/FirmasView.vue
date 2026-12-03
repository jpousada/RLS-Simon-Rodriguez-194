<script setup>
// v13: firmas digitales del Venerable Maestro, los Vigilantes y el Tesorero.
// Se guardan como imagen PNG (fondo transparente) en la configuración de la Logia y
// aparecen sobre la línea de firma de recibos, reportes, hojas del libro, estado de cuenta,
// registro de asistencia de la convocatoria y «Asistencia y planchas».
import { computed, nextTick, ref } from 'vue'
import { useDb, CARGOS_FIRMA } from '../stores/db'
import Modal from '../components/Modal.vue'

const db = useDb()
const ok = ref('')
const error = ref('')
const cargos = computed(() => Object.entries(CARGOS_FIRMA).map(([cargo, titulo]) => ({ cargo, titulo, nombre: db.titularDe(cargo), firma: db.firmaDe(cargo) })))
const DONDE = {
  venerable: 'Recibos, reportes, hojas del libro, estado de cuenta, registro de asistencia de la convocatoria y «Asistencia y planchas» de los tres grados.',
  tesorero: 'Recibos (en pantalla, PDF y correo), reportes, hojas del libro y estado de cuenta.',
  primer_vigilante: '«Asistencia y planchas» de los Compañeros.',
  segundo_vigilante: '«Asistencia y planchas» de los Aprendices.',
}

// Convierte la imagen en una firma limpia: quita el fondo claro, recorta los bordes y la reduce
function limpiarFirma(img) {
  const k = Math.min(1, 900 / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * k))
  const h = Math.max(1, Math.round(img.height * k))
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0, w, h)
  const d = ctx.getImageData(0, 0, w, h)
  const px = d.data
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const luz = (px[i] + px[i + 1] + px[i + 2]) / 3
      // Fondo claro (papel) → transparente; trazos → se conservan con su color
      const a = luz > 215 ? 0 : luz > 160 ? Math.round(((215 - luz) / 55) * px[i + 3]) : px[i + 3]
      px[i + 3] = a
      if (a > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    }
  }
  if (x1 < 0) throw new Error('No se encontró ninguna firma en la imagen. Use una foto con la firma en tinta oscura sobre papel blanco.')
  ctx.putImageData(d, 0, 0)
  const m = 6
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m)
  const k2 = Math.min(1, 600 / (x1 - x0 + 1), 200 / (y1 - y0 + 1))
  const r = document.createElement('canvas')
  r.width = Math.max(1, Math.round((x1 - x0 + 1) * k2)); r.height = Math.max(1, Math.round((y1 - y0 + 1) * k2))
  r.getContext('2d').drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, r.width, r.height)
  return r.toDataURL('image/png')
}

function cargarImagen(src) {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => rej(new Error('No se pudo leer la imagen. Use un archivo PNG o JPG.'))
    img.src = src
  })
}

// Ventana para cargar o dibujar una firma
const editando = ref(null) // { cargo, titulo, modo: 'archivo' | 'dibujar', vista }
function abrir(c) {
  ok.value = ''; error.value = ''
  editando.value = { cargo: c.cargo, titulo: c.titulo, modo: 'archivo', vista: null, error: '' }
}
async function elegirArchivo(ev) {
  const f = ev.target.files[0]
  if (!f) return
  editando.value.error = ''
  try {
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) throw new Error('Use una imagen PNG o JPG (foto o escaneo de la firma).')
    if (f.size > 8 * 1024 * 1024) throw new Error('La imagen pesa más de 8 MB.')
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f) })
    editando.value.vista = limpiarFirma(await cargarImagen(url))
  } catch (e) {
    editando.value.error = e.message
    ev.target.value = ''
  }
}

// Dibujar con el dedo o el mouse
const lienzo = ref(null)
let trazando = false
let dibujado = false
async function modoDibujar() {
  editando.value.modo = 'dibujar'
  editando.value.vista = null
  dibujado = false
  await nextTick()
  const c = lienzo.value
  const r = c.getBoundingClientRect()
  c.width = Math.round(r.width * 2); c.height = Math.round(r.height * 2)
  const ctx = c.getContext('2d')
  ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1f4d'
}
function punto(ev) {
  const r = lienzo.value.getBoundingClientRect()
  return [((ev.clientX - r.left) / r.width) * lienzo.value.width, ((ev.clientY - r.top) / r.height) * lienzo.value.height]
}
function empezar(ev) {
  trazando = true
  lienzo.value.setPointerCapture?.(ev.pointerId)
  const ctx = lienzo.value.getContext('2d')
  ctx.beginPath(); ctx.moveTo(...punto(ev))
}
function mover(ev) {
  if (!trazando) return
  const ctx = lienzo.value.getContext('2d')
  ctx.lineTo(...punto(ev)); ctx.stroke()
  dibujado = true
}
function terminar() { trazando = false }
function borrarLienzo() {
  const c = lienzo.value
  c.getContext('2d').clearRect(0, 0, c.width, c.height)
  dibujado = false
}
async function usarDibujo() {
  editando.value.error = ''
  if (!dibujado) return (editando.value.error = 'Dibuje la firma en el recuadro.')
  try { editando.value.vista = limpiarFirma(await cargarImagen(lienzo.value.toDataURL('image/png'))) } catch (e) { editando.value.error = e.message }
}

function guardar() {
  try {
    db.guardarFirma(editando.value.cargo, editando.value.vista)
    ok.value = `Firma del ${editando.value.titulo} guardada. Ya aparece en los documentos.`
    editando.value = null
  } catch (e) {
    editando.value.error = e.message
  }
}
function quitar(c) {
  ok.value = ''; error.value = ''
  if (!window.confirm(`¿Quitar la firma digital del ${c.titulo}? Los documentos volverán a mostrar la línea para firmar a mano.`)) return
  try { db.guardarFirma(c.cargo, null); ok.value = `Firma del ${c.titulo} quitada.` } catch (e) { error.value = e.message }
}
</script>

<template>
  <h1>Firmas digitales</h1>
  <p class="muted">Cargue la firma del Venerable Maestro, de los Vigilantes y del Tesorero. Desde ese momento aparece impresa sobre la línea de firma de los documentos (pantalla, impresión y PDF). Si un cargo no tiene firma cargada, el documento sigue mostrando la línea para firmar a mano.</p>
  <div v-if="ok" class="aviso ok">{{ ok }}</div>
  <div v-if="error" class="aviso error">{{ error }}</div>

  <div class="firmas-grid">
    <div v-for="c in cargos" :key="c.cargo" class="card firma-card">
      <h2 style="margin: 0">{{ c.titulo }}</h2>
      <div class="muted">{{ c.nombre || 'Cargo sin titular' }}
        <template v-if="!c.nombre"> · <RouterLink :to="c.cargo.includes('vigilante') ? '/asistencia' : '/configuracion'">{{ c.cargo.includes('vigilante') ? 'designarlo en Asistencia' : 'escribir el nombre en Configuración' }}</RouterLink></template>
      </div>
      <div class="firma-muestra">
        <img v-if="c.firma" :src="c.firma" :alt="'Firma del ' + c.titulo" />
        <span v-else class="muted">Sin firma digital</span>
        <div class="firma-raya">{{ c.nombre || '______________' }}<br /><b>{{ c.titulo }}</b></div>
      </div>
      <div class="muted" style="font-size: .85rem">Se usa en: {{ DONDE[c.cargo] }}</div>
      <div class="acciones">
        <button class="btn sm" @click="abrir(c)">{{ c.firma ? 'Cambiar firma' : 'Cargar firma' }}</button>
        <button v-if="c.firma" class="btn peligro sm" @click="quitar(c)">Quitar</button>
      </div>
    </div>
  </div>

  <Modal v-if="editando" :titulo="'Firma del ' + editando.titulo" @cerrar="editando = null">
    <div class="grid">
      <div class="tabs">
        <button type="button" class="tab" :class="{ activo: editando.modo === 'archivo' }" @click="editando.modo = 'archivo'; editando.vista = null">Subir foto o escaneo</button>
        <button type="button" class="tab" :class="{ activo: editando.modo === 'dibujar' }" @click="modoDibujar">Dibujarla aquí</button>
      </div>
      <template v-if="editando.modo === 'archivo'">
        <p class="muted" style="margin: 0">Firme con tinta oscura (azul o negra) sobre una hoja blanca, tómele una foto de cerca y súbala. La página quita el fondo blanco y recorta los bordes.</p>
        <label>Imagen de la firma (PNG o JPG) <input type="file" accept="image/png,image/jpeg,image/webp" @change="elegirArchivo" /></label>
      </template>
      <template v-else>
        <p class="muted" style="margin: 0">Firme dentro del recuadro con el dedo (teléfono o tableta) o con el mouse.</p>
        <canvas ref="lienzo" class="lienzo-firma" @pointerdown.prevent="empezar" @pointermove.prevent="mover" @pointerup="terminar" @pointerleave="terminar" @pointercancel="terminar"></canvas>
        <div class="acciones"><button type="button" class="btn sec sm" @click="borrarLienzo">Borrar y repetir</button><button type="button" class="btn sm" @click="usarDibujo">Usar esta firma</button></div>
      </template>
      <div v-if="editando.error" class="aviso error">{{ editando.error }}</div>
      <template v-if="editando.vista">
        <div class="muted">Así se verá en los documentos:</div>
        <div class="firma-muestra"><img :src="editando.vista" alt="Vista previa de la firma" /><div class="firma-raya">{{ db.titularDe(editando.cargo) || '______________' }}<br /><b>{{ editando.titulo }}</b></div></div>
      </template>
      <div class="acciones"><button type="button" class="btn" :disabled="!editando.vista" @click="guardar">Guardar firma</button><button type="button" class="btn sec" @click="editando = null">Cancelar</button></div>
    </div>
  </Modal>
</template>

<style scoped>
.firmas-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.firma-card { display: flex; flex-direction: column; gap: 10px; margin: 0; }
.firma-muestra { background: #fff; border: 1px dashed var(--borde); border-radius: 8px; padding: 14px 18px 10px; text-align: center; min-height: 130px; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
.firma-muestra img { max-height: 70px; max-width: 220px; margin-bottom: -8px; }
.firma-raya { border-top: 1px solid #333; padding-top: 6px; font-size: .85rem; width: 100%; max-width: 260px; color: #000; }
.lienzo-firma { width: 100%; height: 180px; background: #fff; border: 1px solid var(--borde); border-radius: 8px; touch-action: none; cursor: crosshair; }
</style>

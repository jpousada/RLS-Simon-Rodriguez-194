<script setup>
// v14: lugar de firma de un documento que exige la conformidad de quien firma.
// La firma NO se coloca sola: su dueño pulsa «Firmar», revisa lo que firma, acepta y recién ahí queda estampada.
// Si el documento cambia después de firmado, la firma queda sin efecto y hay que firmar de nuevo.
// El contenido del bloque (raya, nombre y cargo) lo pone quien usa el componente.
import { computed, ref } from 'vue'
import { useDb } from '../stores/db'
import { TITULOS_FIRMA } from '../utils/firmas'
import { fechaHora } from '../utils/format'
import Modal from './Modal.vue'

const props = defineProps({
  doc: { type: String, default: '' }, // 'acta:<id>' o 'conv:<id>'; vacío = documento sin guardar (no se puede firmar)
  cargo: { type: String, required: true },
  huella: { type: String, required: true },
  descripcion: { type: String, default: '' }, // qué se firma, en una línea
  resumen: { type: Array, default: () => [] }, // líneas que se muestran antes de firmar
  nombre: { type: String, default: '' },
  firmable: { type: Boolean, default: true }, // false si hay cambios sin guardar
  imgClass: { type: String, default: 'fc-img' },
})
const db = useDb()
const titulo = computed(() => TITULOS_FIRMA[props.cargo] || props.cargo)
const est = computed(() => (props.doc ? db.firmaEnDoc(props.doc, props.cargo, props.huella) : { estado: 'pendiente', reg: null }))
const dueno = computed(() => !!props.doc && db.esDuenoFirma(props.cargo))
const miFirma = computed(() => db.firmaImagen(props.cargo))
const abierto = ref(false)
const acepto = ref(false)
const error = ref('')
const ok = ref('')

function abrir() {
  acepto.value = false
  error.value = ''
  ok.value = ''
  abierto.value = true
}
function firmar() {
  error.value = ''
  try {
    db.firmarDocumento({ doc: props.doc, cargo: props.cargo, huella: props.huella, nombre: props.nombre, descripcion: props.descripcion })
    abierto.value = false
    ok.value = 'Firma colocada.'
  } catch (e) { error.value = e.message }
}
function retirar() {
  if (!window.confirm('¿Retirar su firma de este documento? Volverá a quedar la línea para firmar.')) return
  try { db.retirarFirmaDoc(props.doc, props.cargo); ok.value = '' } catch (e) { error.value = e.message }
}
</script>

<template>
  <div class="fc">
    <img v-if="est.estado === 'firmada'" :src="est.reg.firma" alt="" :class="imgClass" />
    <slot />
    <div v-if="est.estado === 'firmada'" class="fc-nota">Firmado digitalmente el {{ fechaHora(est.reg.fecha) }}</div>
    <div class="no-print fc-acc">
      <template v-if="est.estado === 'anulada'"><span class="fc-aviso">El documento cambió después de firmarse: la firma quedó sin efecto.</span><br /></template>
      <template v-if="est.estado !== 'firmada'">
        <button v-if="dueno && firmable" type="button" class="btn sm" @click="abrir">Firmar como {{ titulo }}</button>
        <span v-else-if="dueno" class="fc-muted">Guarde los cambios antes de firmar</span>
        <span v-else-if="doc" class="fc-muted">Pendiente de firma del {{ titulo }}</span>
      </template>
      <a v-else-if="dueno" href="#" class="fc-muted" @click.prevent="retirar">Retirar mi firma</a>
      <div v-if="error && !abierto" class="fc-aviso">{{ error }}</div>
    </div>

    <Teleport to="body">
      <Modal v-if="abierto" :titulo="'Firmar como ' + titulo" @cerrar="abierto = false">
        <div class="grid">
          <p style="margin: 0">Usted va a firmar: <b>{{ descripcion }}</b></p>
          <div v-if="resumen.length" class="fc-resumen">
            <div v-for="(l, i) in resumen" :key="i">{{ l }}</div>
          </div>
          <p class="muted" style="margin: 0">Revise el documento completo en pantalla antes de firmar. Si después se cambia, su firma quedará sin efecto y tendrá que firmar de nuevo.</p>
          <div v-if="miFirma" class="fc-muestra"><img :src="miFirma" alt="Su firma" /><div class="fc-raya">{{ nombre || '______________' }}<br /><b>{{ titulo }}</b></div></div>
          <div v-else class="aviso warn">{{ cargo === 'secretario' ? 'Su firma no está cargada. Cárguela en Secretaría → «Membrete, firma y sello».' : 'Su firma digital no está cargada. Pídale al Venerable Maestro o al Tesorero que la cargue en «Firmas digitales».' }}</div>
          <label class="fc-check"><input v-model="acepto" type="checkbox" /> He revisado este documento y doy mi conformidad con su contenido. Autorizo colocar mi firma en él.</label>
          <div v-if="error" class="aviso error">{{ error }}</div>
          <div class="acciones">
            <button type="button" class="btn" :disabled="!acepto || !miFirma" @click="firmar">Firmar</button>
            <button type="button" class="btn sec" @click="abierto = false">Cancelar</button>
          </div>
        </div>
      </Modal>
    </Teleport>
  </div>
</template>

<style scoped>
.fc { text-align: center; }
.fc-img { display: block; margin: 0 auto -18px; max-height: 70px; max-width: 200px; }
.fc-nota { font-size: 10px; color: #555; margin-top: 2px; }
.fc-acc { margin-top: 6px; font-size: 12px; }
.fc-muted { color: #777; font-style: italic; }
.fc-aviso { color: #b45309; }
.fc-resumen { background: #f6f7f9; border: 1px solid #e2e5ea; border-radius: 8px; padding: 10px 12px; max-height: 220px; overflow-y: auto; font-size: .9rem; line-height: 1.45; }
.fc-muestra { background: #fff; border: 1px dashed #ccc; border-radius: 8px; padding: 12px 16px 8px; text-align: center; display: flex; flex-direction: column; align-items: center; }
.fc-muestra img { max-height: 70px; max-width: 220px; margin-bottom: -8px; }
.fc-raya { border-top: 1px solid #333; padding-top: 6px; font-size: .85rem; width: 100%; max-width: 260px; }
.fc-check { display: flex; gap: 8px; align-items: flex-start; font-weight: 600; }
.fc-check input { width: auto; margin-top: 3px; }
</style>

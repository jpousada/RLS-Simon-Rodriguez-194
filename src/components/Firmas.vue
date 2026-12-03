<script setup>
// Bloque de firmas de los documentos. Si el cargo tiene firma digital cargada
// (menú «Firmas digitales»), se imprime sobre la línea; si no, queda la línea para firmar a mano.
import { computed } from 'vue'
import { useDb, CARGOS_FIRMA } from '../stores/db'
const props = defineProps({ cargos: { type: Array, default: () => ['tesorero', 'venerable'] } })
const db = useDb()
const lista = computed(() => props.cargos.map((c) => ({ cargo: c, titulo: CARGOS_FIRMA[c] || c, nombre: db.titularDe(c), firma: db.firmaDe(c) })))
</script>
<template>
  <div class="firmas" :style="{ gridTemplateColumns: `repeat(${lista.length}, 1fr)` }">
    <div v-for="f in lista" :key="f.cargo" class="firma-col">
      <img v-if="f.firma" :src="f.firma" alt="" class="firma-img" />
      <div class="firma-linea">{{ f.nombre || '______________________' }}<br /><b>{{ f.titulo }}</b></div>
    </div>
  </div>
</template>

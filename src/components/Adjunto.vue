<script setup>
import { ref } from 'vue'
import Modal from './Modal.vue'
defineProps({ archivo: Object })
const ver = ref(false)
</script>
<template>
  <template v-if="archivo">
    <button class="btn sec sm" @click="ver = true">Ver</button>
    <Modal v-if="ver" :titulo="archivo.nombre" ancho @cerrar="ver = false">
      <img v-if="archivo.tipo.startsWith('image/')" :src="archivo.data" style="max-width: 100%" />
      <iframe v-else :src="archivo.data" style="width: 100%; height: 70vh; border: 0"></iframe>
      <p><a :href="archivo.data" :download="archivo.nombre">Descargar archivo</a></p>
    </Modal>
  </template>
  <span v-else class="muted">—</span>
</template>

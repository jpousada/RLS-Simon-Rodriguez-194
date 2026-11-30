<script setup>
defineProps({ titulo: String, ancho: Boolean })
const emit = defineEmits(['cerrar'])
</script>

<template>
  <div class="modal-fondo" @click.self="emit('cerrar')">
    <div class="modal" :class="{ ancho }">
      <div class="acciones" style="margin-bottom: 12px">
        <h2 style="margin: 0">{{ titulo }}</h2>
        <button class="btn sec sm der" @click="emit('cerrar')">Cerrar</button>
      </div>
      <slot />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({ v: String })
const mapa = {
  verificado: ['Verificado', 'b-ok'], aprobado: ['Aprobado', 'b-ok'], pagado: ['Pagado', 'b-ok'], pagada: ['Pagada', 'b-ok'],
  pendiente: ['Pendiente', 'b-esp'], solicitado: ['Solicitado', 'b-esp'],
  rechazado: ['Rechazado', 'b-mal'], atrasado: ['Atrasado', 'b-mal'], vencida: ['Vencida', 'b-mal'],
  cerrado: ['Cerrado', 'b-neu'], inactivo: ['Inactivo', 'b-neu'], activo: ['Activo', 'b-neu'],
}
const d = computed(() => mapa[props.v] || [props.v, 'b-neu'])
</script>
<template><span class="badge" :class="d[1]">{{ d[0] }}</span></template>

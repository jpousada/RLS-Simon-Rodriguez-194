<script setup>
import { useDb } from '../stores/db'
import { fechaHora } from '../utils/format'
defineProps({ titulo: String, subtitulo: String })
const db = useDb()
</script>
<template>
  <div class="doc-encab">
    <div class="l1">{{ db.config.logia }}</div>
    <div class="l2">{{ db.config.oriente }} · Tesorería</div>
    <div class="l3">{{ titulo }}</div>
    <div v-if="subtitulo" class="l2">{{ subtitulo }}</div>
    <div class="l2" style="font-size: .75rem">Emitido el {{ fechaHora(new Date().toISOString()) }}</div>
  </div>
</template>

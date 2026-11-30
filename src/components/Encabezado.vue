<script setup>
import { ref } from 'vue'
import { useDb } from '../stores/db'
import { fechaHora } from '../utils/format'
defineProps({ titulo: String, subtitulo: String })
const db = useDb()
const logo = ref(true)
const logoUrl = import.meta.env.BASE_URL + "logo-logia.jpg" // archivo en public/
</script>
<template>
  <div class="doc-encab">
    <img v-if="logo" :src="logoUrl" alt="" style="height: 64px; margin-bottom: 4px" @error="logo = false" />
    <div class="l1">{{ db.config.logia }}</div>
    <div class="l2">{{ db.config.oriente }} · Tesorería</div>
    <div class="l3">{{ titulo }}</div>
    <div v-if="subtitulo" class="l2">{{ subtitulo }}</div>
    <div class="l2" style="font-size: .75rem">Emitido el {{ fechaHora(new Date().toISOString()) }}</div>
  </div>
</template>

<script setup>
import { useDb } from '../stores/db'
const db = useDb()
</script>
<template>
  <div class="firmas">
    <div>{{ db.config.tesorero || '______________________' }}<br /><b>Tesorero</b></div>
    <div>{{ db.config.venerable || '______________________' }}<br /><b>Venerable Maestro</b></div>
  </div>
</template>

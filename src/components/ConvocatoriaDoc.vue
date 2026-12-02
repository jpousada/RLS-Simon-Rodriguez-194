<script setup>
import { computed, ref } from 'vue'
import { fechaLarga, horaBonita, numeroSR, cuerpoConvocatoria, MEMBRETE_INICIAL } from '../utils/convocatoria'
const props = defineProps({ tenida: { type: Object, required: true }, membrete: { type: Object, default: () => ({}) } })
const m = computed(() => ({ ...MEMBRETE_INICIAL, ...props.membrete }))
const logo = ref(true)
const logoUrl = import.meta.env.BASE_URL + 'logo-logia.jpg'
// Letras mayúsculas en rojo, como en el membrete de la Logia
const partes = computed(() => m.value.nombre.split(/(\s+)/).map((w) => ({ ini: /^[A-ZÁÉÍÓÚÑ“"]/.test(w) ? w.replace(/^[“"]/, '').charAt(0) : '', pre: /^[“"]/.test(w) ? w.charAt(0) : '', resto: /^[A-ZÁÉÍÓÚÑ“"]/.test(w) ? w.replace(/^[“"]/, '').slice(1) : w })))
const cuerpo = computed(() => props.tenida.texto?.trim() || cuerpoConvocatoria(props.tenida))
</script>

<template>
  <div class="convocatoria">
    <div class="cv-lema">{{ m.lema }}<br />{{ m.lema2 }}</div>
    <img v-if="logo" :src="logoUrl" alt="" class="cv-logo" @error="logo = false" />
    <div class="cv-nombre"><span v-for="(p, i) in partes" :key="i">{{ p.pre }}<span class="cv-rojo">{{ p.ini }}</span>{{ p.resto }}</span></div>
    <div class="cv-sub">{{ m.linea1 }}<br />{{ m.linea2 }}<br />{{ m.linea3 }}</div>
    <hr class="cv-linea" />
    <div class="cv-fecha">{{ m.oriente }}, {{ fechaLarga(tenida.fechaEmision) }}</div>
    <div class="cv-num"><b>SR Nº: <u>{{ numeroSR(tenida) }}</u></b></div>
    <div class="cv-titulo">Convocatoria</div>
    <p class="cv-cuerpo">{{ cuerpo }}</p>
    <p class="cv-cuerpo">Día: <b>{{ fechaLarga(tenida.dia) }}</b><br />Hora: <b>{{ horaBonita(tenida.hora) }}</b></p>
    <p v-if="tenida.vestimenta" class="cv-cuerpo">Se os ruega puntual asistencia y concurrir en traje de <b>{{ tenida.vestimenta }}</b>.</p>
    <p v-if="tenida.nota" class="cv-cuerpo">{{ tenida.nota }}</p>
    <p class="cv-desp"><i>{{ m.despedida }}</i></p>
    <p class="cv-fraternal"><b><i>Muy Fraternalmente</i></b></p>
    <div class="cv-firma">
      <img v-if="m.sello" :src="m.sello" alt="" class="cv-sello" />
      <img v-if="m.firma" :src="m.firma" alt="" class="cv-firma-img" />
      <div class="cv-raya"></div>
      <div><i>Q∴H∴ {{ tenida.secretario || '__________________' }}</i></div>
      <div><i>{{ m.cargoFirma }}</i></div>
    </div>
  </div>
</template>

<style scoped>
.convocatoria { background: #fff; color: #000; max-width: 720px; margin: 0 auto; padding: 28px 40px; font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 15px; page: convocatoria; }
.cv-lema { text-align: center; font-family: 'UnifrakturMaguntia', 'Old English Text MT', serif; font-size: 15px; letter-spacing: 1px; }
.cv-logo { display: block; margin: 4px auto; height: 120px; }
.cv-nombre { text-align: center; font-family: 'UnifrakturMaguntia', 'Old English Text MT', serif; font-size: 30px; margin: 6px 0; }
.cv-rojo { color: #c00000; }
.cv-sub { text-align: center; font-size: 12px; font-weight: 600; line-height: 1.5; }
.cv-linea { border: 0; border-top: 2px solid #000; margin: 12px 0 6px; }
.cv-fecha { text-align: right; margin-bottom: 18px; }
.cv-num { margin-bottom: 14px; }
.cv-titulo { text-align: center; font-family: 'UnifrakturMaguntia', 'Old English Text MT', serif; font-size: 30px; margin: 8px 0 14px; }
.cv-cuerpo { text-align: justify; line-height: 1.45; }
.cv-desp { text-align: center; margin-top: 18px; }
.cv-fraternal { text-align: center; margin-top: 18px; }
.cv-firma { position: relative; text-align: center; margin-top: 10px; min-height: 120px; }
.cv-firma-img { display: block; margin: 0 auto -18px; max-height: 70px; max-width: 200px; }
.cv-sello { position: absolute; right: 40px; top: -30px; max-height: 150px; max-width: 150px; opacity: .85; }
.cv-raya { width: 260px; border-top: 1px solid #000; margin: 22px auto 4px; }
@media print { .convocatoria { padding: 0; max-width: none; } }
</style>

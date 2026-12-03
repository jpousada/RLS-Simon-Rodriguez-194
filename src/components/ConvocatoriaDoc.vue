<script setup>
import { computed, ref } from 'vue'
import { useDb } from '../stores/db'
import { fechaLarga, horaBonita, numeroSR, cuerpoConvocatoria, MEMBRETE_INICIAL, TIPOS, GRADO_ABREV } from '../utils/convocatoria'
import { huellaConvocatoria, huellaActa } from '../utils/firmas'
import FirmaConforme from './FirmaConforme.vue'
// firmable: false mientras la convocatoria tenga cambios sin guardar (no se firma un borrador)
const props = defineProps({ tenida: { type: Object, required: true }, membrete: { type: Object, default: () => ({}) }, conAsistencia: { type: Boolean, default: true }, firmable: { type: Boolean, default: true } })
const db = useDb()
// v14: las firmas ya no se colocan solas. Cada firmante pulsa «Firmar» y da su conformidad.
//   Convocatoria (1.ª página): Secretario. Registro de asistencia (2.ª página): Secretario, Venerable Maestro y Orador Fiscal.
const guardada = computed(() => !!props.tenida.id && props.tenida.id !== 'nueva')
const docConv = computed(() => (guardada.value ? 'conv:' + props.tenida.id : ''))
const docActa = computed(() => (guardada.value ? 'acta:' + props.tenida.id : ''))
const hConv = computed(() => huellaConvocatoria(props.tenida))
const hActa = computed(() => huellaActa(props.tenida))
const nombreOrador = computed(() => db.firmaEnDoc(docActa.value, 'orador', hActa.value).reg?.nombre || db.titularDe('orador'))
const resumenConv = computed(() => [
  `Convocatoria SR Nº ${numeroSR(props.tenida)}`,
  `Ten∴ ${TIPOS[props.tenida.tipo] || props.tenida.tipo || ''} en grado de ${GRADO_ABREV[props.tenida.grado] || props.tenida.grado || ''}`,
  `Día: ${fechaLarga(props.tenida.dia)} · Hora: ${horaBonita(props.tenida.hora)}`,
  ...(props.tenida.motivo ? ['Motivo: ' + props.tenida.motivo] : []),
  ...(props.tenida.vestimenta ? ['Traje: ' + props.tenida.vestimenta] : []),
])
const resumenActa = computed(() => [
  `Registro de asistencia · SR Nº ${numeroSR(props.tenida)} · ${fechaLarga(props.tenida.dia)}`,
  ...asis.value.map((g) => `${g.titulo} (${g.asistieron.length} de ${g.convocados}): ${g.asistieron.join(', ') || 'ninguno'}`),
  `Total de asistentes: ${props.tenida.asistencia?.total ?? 0}`,
])
const TITULOS = { Maestro: 'Maestros', Compañero: 'Compañeros', Aprendiz: 'Aprendices' }
// Lista de asistencia guardada en la tenida por la Secretaría (por grado)
const asis = computed(() => (props.conAsistencia && props.tenida.asistencia?.porGrado ? Object.entries(props.tenida.asistencia.porGrado).map(([g, x]) => ({ grado: g, titulo: TITULOS[g] || g, ...x })) : []))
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
      <FirmaConforme :doc="docConv" cargo="secretario" :huella="hConv" :descripcion="'Convocatoria SR Nº ' + numeroSR(tenida)" :resumen="resumenConv" :nombre="tenida.secretario" :firmable="firmable">
        <div class="cv-raya"></div>
        <div><i>Q∴H∴ {{ tenida.secretario || '__________________' }}</i></div>
        <div><i>{{ m.cargoFirma }}</i></div>
      </FirmaConforme>
    </div>
  </div>
  <div v-if="asis.length" class="convocatoria cv-asistencia">
    <div class="cv-nombre cv-nombre-chico"><span v-for="(p, i) in partes" :key="i">{{ p.pre }}<span class="cv-rojo">{{ p.ini }}</span>{{ p.resto }}</span></div>
    <hr class="cv-linea" />
    <div class="cv-titulo cv-titulo-chico">Registro de Asistencia</div>
    <p class="cv-cuerpo" style="text-align: center">SR Nº <b>{{ numeroSR(tenida) }}</b> · Ten∴ {{ TIPOS[tenida.tipo] || tenida.tipo }} en grado de {{ GRADO_ABREV[tenida.grado] || tenida.grado }}<br />{{ fechaLarga(tenida.dia) }} · {{ horaBonita(tenida.hora) }}</p>
    <div v-for="g in asis" :key="g.grado" class="cv-grupo">
      <h4>{{ g.titulo }}: {{ g.asistieron.length }} de {{ g.convocados }}</h4>
      <ol v-if="g.asistieron.length"><li v-for="n in g.asistieron" :key="n">Q∴H∴ {{ n }}</li></ol>
      <p v-else class="cv-cuerpo"><i>Ninguno</i></p>
    </div>
    <p class="cv-cuerpo"><b>Total de asistentes: {{ tenida.asistencia.total }}</b></p>
    <div class="cv-dos-firmas cv-tres">
      <FirmaConforme :doc="docActa" cargo="secretario" :huella="hActa" :descripcion="'Registro de asistencia de la tenida SR Nº ' + numeroSR(tenida)" :resumen="resumenActa" :nombre="tenida.secretario">
        <div class="cv-raya"></div><i>Q∴H∴ {{ tenida.secretario || '__________________' }}</i><br /><i>{{ m.cargoFirma }}</i>
      </FirmaConforme>
      <FirmaConforme :doc="docActa" cargo="venerable" :huella="hActa" :descripcion="'Registro de asistencia de la tenida SR Nº ' + numeroSR(tenida)" :resumen="resumenActa" :nombre="tenida.venerable">
        <div class="cv-raya"></div><i>{{ tenida.venerable || '__________________' }}</i><br /><i>Venerable Maestro</i>
      </FirmaConforme>
      <FirmaConforme :doc="docActa" cargo="orador" :huella="hActa" :descripcion="'Registro de asistencia de la tenida SR Nº ' + numeroSR(tenida)" :resumen="resumenActa" :nombre="nombreOrador">
        <div class="cv-raya"></div><i>{{ nombreOrador || '__________________' }}</i><br /><i>Orador Fiscal</i>
      </FirmaConforme>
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
.cv-asistencia { margin-top: 24px; border-top: 1px dashed #bbb; }
.cv-nombre-chico { font-size: 22px; }
.cv-titulo-chico { font-size: 24px; }
.cv-grupo h4 { margin: 12px 0 4px; font-size: 15px; }
.cv-grupo ol { margin: 0; padding-left: 26px; columns: 2; column-gap: 28px; line-height: 1.5; }
.cv-dos-firmas { display: flex; justify-content: space-around; align-items: flex-end; text-align: center; margin-top: 36px; }
.cv-tres { gap: 12px; align-items: flex-start; }
.cv-tres > * { flex: 1 1 0; min-width: 0; }
.cv-tres .cv-raya { width: 90%; max-width: 200px; }
@media print {
  .convocatoria { padding: 0; max-width: none; }
  .cv-asistencia { break-before: page; margin-top: 0; border-top: 0; }
}
</style>

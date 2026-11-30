<script setup>
import { computed } from 'vue'
import { useDb, CONCEPTOS, METODOS } from '../stores/db'
import { fecha, fechaHora, money, usd, bs, descargar } from '../utils/format'
import logoLogia from '../assets/logo-logia.jpg'

const props = defineProps({ pago: { type: Object, required: true } })
const db = useDb()

const miembro = computed(() => db.miembros.find((m) => m.id === props.pago.miembroId) || null)
const correoMiembro = computed(() => miembro.value?.correo || props.pago.registradoPorCorreo || '—')
const numRecibo = computed(() => props.pago.reciboNumero || `REC-${props.pago.id.slice(-4).toUpperCase()}`)
const codRecibo = computed(() => props.pago.reciboCodigo || props.pago.id)
const autorizador = computed(() => {
  const nombre = props.pago.verificadoPorNombre || props.pago.verificadoPor || 'Administración'
  const rol = props.pago.verificadoPorRol || 'Tesorero / Venerable Maestro'
  return `${nombre} (${rol})`
})

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function imprimir() {
  window.print()
}

async function descargarHtml() {
  let logoSrc = logoLogia
  try {
    const resp = await fetch(logoLogia)
    const blob = await resp.blob()
    logoSrc = await new Promise((res) => {
      const r = new FileReader()
      r.onload = () => res(r.result)
      r.readAsDataURL(blob)
    })
  } catch { /* usa ruta por defecto */ }

  const p = props.pago
  const html = `<!doctype html>
<html lang="es"><head><meta charset="UTF-8"><title>Recibo ${esc(numRecibo.value)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #1d2433; margin: 24px; }
  .box { max-width: 720px; margin: 0 auto; border: 2px solid #1f3a5f; border-radius: 8px; padding: 22px; }
  .top { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #1f3a5f; padding-bottom: 12px; margin-bottom: 14px; }
  .top img { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; }
  .num { margin-left: auto; text-align: right; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid #dde1e7; }
  th { width: 36%; color: #5f6b7a; }
  .aval { margin-top: 14px; padding: 10px 12px; border-radius: 8px; background: #e3f4ea; color: #1f7a4d; font-size: 13px; }
  .pie { margin-top: 14px; font-size: 12px; color: #5f6b7a; text-align: center; border-top: 1px solid #dde1e7; padding-top: 10px; }
</style></head>
<body><div class="box">
  <div class="top">
    <img src="${esc(logoSrc)}" alt="Logo" />
    <div><strong style="color:#1f3a5f;font-size:17px">${esc(db.config.logia)}</strong><br><span style="color:#5f6b7a;font-size:13px">${esc(db.config.oriente)} · Tesorería</span></div>
    <div class="num"><strong style="color:#1f3a5f;font-size:16px">${esc(numRecibo.value)}</strong><br><span style="color:#1f7a4d;font-weight:700;font-size:12px">RECIBO AUTORIZADO</span></div>
  </div>
  <h2 style="text-align:center;color:#1f3a5f;margin:0 0 12px">RECIBO OFICIAL DE PAGO</h2>
  <table>
    <tr><th>Miembro</th><td>${esc(db.nombreMiembro(p.miembroId))}${miembro.value?.cedula ? ' · C.I. ' + esc(miembro.value.cedula) : ''}</td></tr>
    <tr><th>Correo anclado</th><td>${esc(correoMiembro.value)}</td></tr>
    <tr><th>Fecha del pago</th><td>${esc(fecha(p.fecha))}</td></tr>
    <tr><th>Concepto</th><td>${esc(CONCEPTOS[p.concepto])}</td></tr>
    <tr><th>Monto pagado</th><td><strong>${esc(money(p.monto, p.moneda))}</strong> (${esc(usd(p.montoUSD))} / ${esc(bs(p.montoBs))})</td></tr>
    <tr><th>Tasa BCV aplicada</th><td>${esc(bs(p.tasa))} por dólar</td></tr>
    <tr><th>Método / Banco</th><td>${esc(METODOS[p.metodo])} · ${esc(p.bancoOrigen)}</td></tr>
    <tr><th>Cuenta receptora</th><td>${esc(db.nombreCuenta(p.cuentaId))}</td></tr>
    <tr><th>N.º de referencia</th><td>${esc(p.referencia || '—')}</td></tr>
    ${p.nota ? `<tr><th>Nota</th><td>${esc(p.nota)}</td></tr>` : ''}
    <tr><th>Código de validación</th><td>${esc(codRecibo.value)}</td></tr>
  </table>
  <div class="aval"><strong>Autorizado por:</strong> ${esc(autorizador.value)}<br><strong>Fecha de autorización:</strong> ${esc(p.verificadoEn ? fechaHora(p.verificadoEn) : '—')}<br>Este recibo constituye constancia y aval oficial del pago ante la Tesorería de la Logia.</div>
  <div class="pie">Documento emitido electrónicamente por el Sistema de Tesorería · ${esc(db.config.logia)}</div>
</div></body></html>`

  descargar(`recibo-${numRecibo.value}.html`, html, 'text/html')
}
</script>

<template>
  <div v-if="pago.estado !== 'verificado'" class="aviso warn">
    El recibo oficial solo se genera una vez que el pago haya sido autorizado por el Tesorero o el Venerable Maestro.
  </div>
  <div v-else>
    <div class="recibo">
      <div class="recibo-top">
        <img :src="logoLogia" alt="Logo R∴L∴S∴ Simón Rodríguez N.º 194" />
        <div>
          <div style="font-weight: 700; color: var(--azul); font-size: 1.05rem">{{ db.config.logia }}</div>
          <div class="muted">{{ db.config.oriente }} · Tesorería</div>
        </div>
        <div class="recibo-num">
          <strong>{{ numRecibo }}</strong>
          <span class="badge b-ok">Autorizado</span>
        </div>
      </div>

      <h2 style="text-align: center; margin-bottom: 12px">RECIBO OFICIAL DE PAGO</h2>

      <table>
        <tbody>
          <tr><th>Miembro</th><td>{{ db.nombreMiembro(pago.miembroId) }}<span v-if="miembro?.cedula"> · C.I. {{ miembro.cedula }}</span></td></tr>
          <tr><th>Correo anclado</th><td>{{ correoMiembro }}</td></tr>
          <tr><th>Fecha del pago</th><td>{{ fecha(pago.fecha) }}</td></tr>
          <tr><th>Concepto</th><td>{{ CONCEPTOS[pago.concepto] }}</td></tr>
          <tr><th>Monto pagado</th><td><b>{{ money(pago.monto, pago.moneda) }}</b> ({{ usd(pago.montoUSD) }} · {{ bs(pago.montoBs) }})</td></tr>
          <tr><th>Tasa BCV aplicada</th><td>{{ bs(pago.tasa) }} por dólar</td></tr>
          <tr><th>Método / Banco</th><td>{{ METODOS[pago.metodo] }} · {{ pago.bancoOrigen }}</td></tr>
          <tr><th>Cuenta receptora</th><td>{{ db.nombreCuenta(pago.cuentaId) }}</td></tr>
          <tr><th>N.º de referencia</th><td>{{ pago.referencia || '—' }}</td></tr>
          <tr v-if="pago.nota"><th>Nota</th><td>{{ pago.nota }}</td></tr>
          <tr><th>Código de aval</th><td><code>{{ codRecibo }}</code></td></tr>
        </tbody>
      </table>

      <div class="recibo-aval">
        <div><b>Autorizado por:</b> {{ autorizador }}</div>
        <div><b>Fecha y hora de autorización:</b> {{ pago.verificadoEn ? fechaHora(pago.verificadoEn) : '—' }}</div>
        <div style="margin-top: 4px">Este recibo constituye constancia y aval oficial del pago ante la Tesorería de la Logia.</div>
      </div>

      <div class="recibo-pie">
        Emitido por {{ db.config.logia }} · {{ db.config.oriente }}
      </div>
    </div>

    <div class="acciones no-print" style="margin-top: 14px">
      <button class="btn" @click="imprimir">Imprimir / Guardar PDF</button>
      <button class="btn sec" @click="descargarHtml">Descargar recibo (.html)</button>
    </div>
  </div>
</template>

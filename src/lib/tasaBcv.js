// Consulta la tasa oficial del BCV (Bs por dólar) en servicios públicos gratuitos.
// Se prueban varias fuentes; si ninguna responde, devuelve null y la app sigue con las tasas guardadas.
const FUENTES = [
  {
    url: 'https://ve.dolarapi.com/v1/dolares/oficial',
    leer: (j) => ({ valor: j.promedio ?? j.venta ?? j.compra, fecha: j.fechaActualizacion }),
  },
  {
    url: 'https://pydolarve.org/api/v2/dollar?page=bcv',
    leer: (j) => ({ valor: j.monitors?.usd?.price, fecha: j.monitors?.usd?.last_update }),
  },
]

async function conLimite(url, ms = 8000) {
  const c = new AbortController()
  const t = setTimeout(() => c.abort(), ms)
  try {
    const r = await fetch(url, { signal: c.signal, cache: 'no-store' })
    if (!r.ok) throw new Error('HTTP ' + r.status)
    return await r.json()
  } finally {
    clearTimeout(t)
  }
}

export async function consultarTasaBCV() {
  if (typeof fetch !== 'function') return null
  for (const f of FUENTES) {
    try {
      const { valor, fecha } = f.leer(await conLimite(f.url))
      const v = Math.round(Number(valor) * 100) / 100
      if (v > 0) return { valor: v, publicada: fecha || null, fuente: 'BCV (automática)' }
    } catch {
      // se intenta la siguiente fuente
    }
  }
  return null
}

# Tesorería · R∴L∴S∴ Simón Rodríguez N.º 194

Aplicación web (Vue 3 + Vite + Pinia + Vue Router) para llevar la tesorería de la Logia:
pagos de los miembros con banco, referencia y tasa del día; ingresos y egresos; préstamos
con plan de cuotas; estado de cuenta por miembro; y reportes diarios, semanales, mensuales
o por rango para entregar en formato formal (PDF con firmas) y Excel.

## Cómo probarla en su computadora

1. Instale **Node.js 20 o superior** (https://nodejs.org).
2. Descomprima el zip, abra una terminal dentro de la carpeta `tesoreria` y ejecute:
   ```
   npm install
   npm run dev
   ```
3. Abra en el navegador la dirección que aparece (normalmente http://localhost:5173).
4. La primera vez puede **crear la cuenta del Tesorero** o pulsar **«Probar con datos de ejemplo»**
   (usuarios `tesorero`, `venerable` y `jperez`, contraseña `1234`).
5. Para cargar los datos reales: entre como Tesorero → **Configuración → Importar desde Excel** y
   elija el libro «Contabilidad SR194». Revise la vista previa y pulse «Cargar estos datos».
6. Copie su logo como `public/logo-logia.jpg`: aparece en la entrada y en los informes.

Para publicarla en internet: `npm run build` genera la carpeta `dist/`, que se puede subir a
cualquier hosting estático (Netlify, Vercel, GitHub Pages, Render…).

Si usa Antigravity u otro asistente, ábralo sobre esta carpeta y pídale las mejoras de la
sección «Siguiente fase».

## Qué hace (versión 1)

| Módulo | Detalle |
|---|---|
| Usuarios y roles | **Tesorero** y **Venerable Maestro**: acceso completo. **Miembro**: solo su estado de cuenta, deudas, pagos, préstamos y solicitudes. |
| Lista blanca | Solo entran los miembros del Taller registrados (cédula, nombre y correo), activos y habilitados. En «Primer ingreso» el miembro escribe cédula + correo; si coinciden, crea su contraseña. Luego entra con cédula o correo. |
| Importar Excel | Lee «Membresía» (miembros, cédula, grado, deuda anterior, estado de cada mes: «A PLOMO» o monto adeudado, retiros) y cada hoja «Contabilidad MES AÑO» (ingresos y egresos con su tasa BCV). Asocia cada pago al miembro que nombra la descripción («QH Nombre Apellido»). |
| Tasa del día | Tabla de tasas Bs/USD por fecha, carga manual o botón «Consultar tasa BCV de hoy». Cada movimiento guarda (congela) la tasa de su fecha. Sin tasa para esa fecha no se puede registrar. |
| Pagos | Fecha, monto, moneda, método, banco de origen, cuenta que recibe, referencia (no se repite en el mismo banco), concepto y comprobante (foto o PDF). Estados: pendiente, verificado, rechazado con motivo. |
| Cuotas | Cuota general o propia por miembro, día de vencimiento, estado mes a mes (pagado, pendiente, atrasado). |
| Ingresos y egresos | Otros ingresos, egresos con categoría, beneficiario, soporte y aprobación. Saldo por cuenta y moneda. |
| Préstamos | Solicitud, aprobación con interés, garantía y fiador, plan de cuotas automático (semanal, quincenal o mensual), desembolso como egreso, abonos aplicados a la cuota más antigua, cuotas vencidas y días de mora. |
| Reportes | Diario, semanal, mensual o por rango; resumen, saldos, categorías, detalle con tasa, pagos por miembro, morosidad y préstamos. Imprimir/Guardar PDF con encabezado y firmas del Tesorero y del Venerable Maestro; exportar a Excel (CSV). |
| Cierre de mes | Bloquea registrar o modificar movimientos del mes cerrado. |
| Auditoría | Registro de quién hizo qué y cuándo. |
| Respaldo | Descargar y restaurar todos los datos en un archivo. |

## Modo servidor (Supabase) — recomendado

Si existe `.env.local` (o las variables en Vercel) con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`,
la app guarda todo en Supabase y aplica las reglas en el servidor (ver `supabase/esquema.sql`):
Tesorero y Venerable Maestro ven todo; cada hermano solo lo suyo; solo se registran los de la lista blanca.
Guía completa: **SUPABASE-PASO-A-PASO.md**.

## Modo local: dónde se guardan los datos sin servidor

En esta versión **los datos se guardan en el navegador del equipo donde se usa** (localStorage).
Sirve para probar y para que el Tesorero la use desde un solo equipo, pero:

- Los miembros **no** verán los datos desde sus teléfonos hasta conectar un servidor: cada navegador tiene su propia copia.
- La lista blanca y los permisos por rol funcionan dentro de la app, pero **no son una protección real**
  mientras los datos estén en el navegador: quien tenga el equipo y conocimientos técnicos podría leerlos.
  La protección real (cada miembro solo puede descargar sus propios datos) se logra con Supabase y sus
  reglas de seguridad por fila (RLS).
- Si se borran los datos del navegador se pierde la información: descargue respaldos con frecuencia.

## Siguiente fase (para uso de todos los miembros)

1. Conectar a **Supabase** (base de datos PostgreSQL + inicio de sesión + almacenamiento de
   comprobantes). Toda la lógica de datos está en `src/stores/db.js`; basta con cambiar
   esas funciones para leer y escribir en Supabase con reglas de seguridad por rol.
2. Publicar en un hosting con dominio propio.
3. Recordatorios por correo o WhatsApp de cuotas por vencer.
4. Exportación a Excel nativo (.xlsx) con formato.

## Estructura

```
src/
  stores/db.js        datos y reglas (pagos, tasas, cuotas, préstamos, cierres, auditoría)
  views/              pantallas (Inicio, Pagos, Estado de cuenta, Préstamos, Caja, Tasas,
                      Miembros, Reportes, Configuración, Auditoría, Entrar)
  components/         piezas reutilizables (ventanas, estados, adjuntos, encabezado, firmas)
  utils/format.js     fechas, montos, CSV
  utils/demo.js       datos de ejemplo
```

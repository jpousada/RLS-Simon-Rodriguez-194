# Versión 9 (conserva todo lo de las versiones 1 a 8.1)

## 1. Pegar en Claude Code
Descomprime `tesoreria-simon-rodriguez-194-v9.zip` en una carpeta temporal y copia sobre `C:\RLS Simon Rodriguez 194\tesoreria`, reemplazando lo que haya:
- la carpeta `src/` completa
- `supabase/esquema.sql`
- `package.json` y `package-lock.json`
- `INSTRUCCIONES-V9.md`

No toques `.env` ni `src/data/datos-logia.json`. Si en una prueba anterior quedó una carpeta `api/` o un `vercel.json`, bórralos. Ejecuta `npm install` y luego `npm run build`, y muéstrame `git status`. Haz commit y push solo cuando yo lo diga.

## 2. En Supabase (obligatorio)
SQL Editor → pega todo `supabase/esquema.sql` → **Run**. Se puede correr las veces que quieras; no borra datos.

## Qué cambia

### Asistencia: basta con asignar el cargo
- El **Venerable Maestro** y el **Tesorero** pueden llenar la asistencia de Compañeros y de Aprendices directamente, sin unir fichas ni subir el Excel.
- En **Asistencia y planchas → Designar Vigilantes** se elige el Primer y el Segundo Vigilante. Desde ese momento cada uno llena la de su grado. Ya no hace falta el formato de fichas para eso.

### Hoja de diciembre con los pagos adelantados
- En **Contabilidad DIC 2026** aparece la sección «Pagos de diciembre 2026 hechos en meses anteriores», con la descripción copiada tal cual del libro del mes en que pagaron (por ejemplo «Pago de las capitaciones de los meses de noviembre y diciembre de 2026…»), la fecha, la forma de pago, el monto del pago y lo que corresponde a diciembre (la capitación del hermano). Tiene su total.
- No suma al saldo de diciembre porque ese dinero ya entró en el mes en que se pagó. Sale también al imprimir y al exportar a Excel.
- Funciona igual para cualquier mes: busca los pagos de los 6 meses anteriores cuya descripción nombra el mes (y el año, si lo dice).

No necesita ninguna clave ni pago adicional: el análisis lo hacemos en el chat con los datos que filtres desde la página.

# Instrucciones para aplicar la versión 7 (incluye todo lo de las versiones anteriores)

## Paso 1 · Pegar en Claude Code
Descomprimí `tesoreria-simon-rodriguez-194-v7.zip` en una carpeta temporal. Copia sobre mi proyecto `C:\RLS Simon Rodriguez 194\tesoreria`:

- la carpeta `src/` completa (reemplazando la anterior),
- `supabase/`, `index.html`, `vite.config.js`, `package.json`, `package-lock.json`, `README.md`, `.env.example`, `SUPABASE-PASO-A-PASO.md` e `INSTRUCCIONES-V7.md`.

No toques: `public/logo-logia.jpg`, `.git`, `node_modules`, la configuración de Vercel ni `.env.local`.
Borra `INSTRUCCIONES-V5.md` o `INSTRUCCIONES-V6.md` si existen.

Luego ejecuta `npm install` y `npm run build`, y muéstrame `git status`. No hagas commit ni push hasta que yo lo diga.

## Paso 2 · Actualizar Supabase (5 minutos, lo haces tú)
1. Entra a supabase.com → tu proyecto → **SQL Editor** → **New query**.
2. Abre `supabase/esquema.sql` de la versión 7, copia TODO su contenido y pégalo.
3. Pulsa **Run**. Debe decir «Success». No borra ningún dato: crea la tabla de asistencia y actualiza las reglas.

## Paso 3 · Publicar
Pide a Claude Code el commit y push; Vercel publica solo.

## Paso 4 · Cargar las fichas
1. Abre `formato-fichas-miembros.xlsx` (ya trae los 45 miembros activos con cédula, nombre y grado).
2. Completa las fechas de iniciación, aumento de salario y exaltación, y escribe «Primer Vigilante» y «Segundo Vigilante» en los hermanos que ocupan esos cargos.
3. En la página: **Miembros → Subir formato de fichas**, revisa la vista previa y pulsa **Guardar estas fichas**.
   (En **Miembros → Descargar formato de fichas** puedes bajarlo de nuevo cuando quieras, con los datos al día.)

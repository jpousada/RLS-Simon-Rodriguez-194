# Cómo aplicar la versión 4 (Supabase) sobre su carpeta

Descomprima el zip junto a su carpeta `tesoreria` (quedará una carpeta `tesoreria-v4`).
Abra una terminal en `C:\RLS Simon Rodriguez 194\tesoreria`, inicie Claude Code y pegue esto:

---
Descomprimí la versión 4 de la app de tesorería en la carpeta `..\tesoreria-v4`. Aplícala sobre este proyecto así:
1. Copia y reemplaza desde `..\tesoreria-v4`: la carpeta `src/` completa, la carpeta `supabase/`, `index.html`,
   `vite.config.js`, `package.json`, `package-lock.json`, `README.md`, `.env.example`,
   `SUPABASE-PASO-A-PASO.md` e `INSTRUCCIONES-V4.md`.
2. NO toques: `public/logo-logia.jpg`, `.git/`, `node_modules/`, la configuración de Vercel ni un `.env.local` si ya existe.
3. En `.gitignore` asegúrate de que estén estas líneas: `.env.local`, `.env` y `src/data/datos-logia.json`.
4. Ejecuta `npm install` y luego `npm run build` para comprobar que compila sin errores.
5. Muéstrame con `git status` qué cambió, pero no hagas commit ni push hasta que yo lo revise.
---

Después siga la guía `SUPABASE-PASO-A-PASO.md`.
Mientras no cree el archivo `.env.local`, la app sigue funcionando como antes (datos en el navegador).

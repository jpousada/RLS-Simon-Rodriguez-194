# Versión 13: seguridad del login, atajos de pago y firmas digitales (conserva todo lo de las versiones 1 a 12.1)

## 1. Pegar en Claude Code
Descomprime `tesoreria-simon-rodriguez-194-v13.zip` en una carpeta temporal. Copia sobre `C:\RLS Simon Rodriguez 194\tesoreria`, reemplazando lo que haya:
- la carpeta `src/` completa
- la carpeta `api/` completa
- `supabase/esquema.sql`
- `.env.example`
- `INSTRUCCIONES-V13.md`

No toques `.env` ni `src/data/datos-logia.json`. Ejecuta `npm run build` y muéstrame `git status`. Haz commit y push solo cuando yo lo diga.

## 2. Supabase: correr el SQL (obligatorio)
Supabase → **SQL Editor** → pega **todo** `supabase/esquema.sql` → **Run**. Se puede correr las veces que haga falta y no borra datos. Agrega el bloqueo tras intentos fallidos.

## 3. Captcha de Cloudflare Turnstile (gratis, sin tarjeta)
Hazlo **en este orden**. Si activas el captcha en Supabase antes de que la página nueva esté publicada con la clave, nadie podrá entrar.

**a) Crear el widget en Cloudflare**
1. Entra a https://dash.cloudflare.com (si no tienes cuenta, «Sign up» con el correo de la Logia; es gratis). No hace falta tener un dominio en Cloudflare.
2. En el menú de la izquierda: **Turnstile** → **Add widget**.
3. Completa:
   - **Widget name:** `Tesoreria SR194`
   - **Region:** Rest of World
   - **Hostname management:** agrega `rls-simon-rodriguez-194.vercel.app` (y `localhost` si quieres probar en tu computadora)
   - **Widget mode:** **Invisible** (o «Managed» si prefieres que a veces muestre una casilla)
4. Pulsa **Create**. Copia las dos claves que aparecen: **Site Key** (pública) y **Secret Key** (privada).

**b) Poner la Site Key en Vercel**
1. Vercel → tu proyecto → **Settings → Environment Variables** → **Add**.
2. Nombre: `VITE_TURNSTILE_SITE_KEY` · Valor: la **Site Key** · Entornos: Production, Preview y Development → **Save**.
3. Haz el push de esta versión (o **Deployments → Redeploy** si ya estaba subida). Las variables `VITE_` solo entran al publicar de nuevo.
4. Abre la página de entrada: debe cargar normal. La verificación es invisible; a veces Cloudflare muestra una casilla «Verifique que es un ser humano».

**c) Activar la comprobación en Supabase**
1. Supabase → **Project Settings → Authentication** → sección **Bot and Abuse Protection** (también aparece como «Attack Protection»).
2. Activa **Enable CAPTCHA protection** → proveedor **Cloudflare Turnstile** → pega la **Secret Key** → **Save**.
3. Prueba a entrar. Si sale «No se pudo comprobar que usted es una persona», revisa que la Site Key de Vercel y la Secret Key de Supabase sean del mismo widget.

Para probar en tu computadora sin Cloudflare, en `.env.local` usa `VITE_TURNSTILE_SITE_KEY=1x00000000000000000000BB`, que es la clave de prueba de Cloudflare. Esa clave solo funciona si Supabase tiene el captcha apagado o la Secret Key de prueba `1x0000000000000000000000000000000AA`. **Nunca** dejes las claves de prueba en producción.

## Qué cambia
1. **Login más seguro**
   - **Captcha invisible de Cloudflare Turnstile** en «Entrar», «Primer ingreso» y «¿Olvidó su contraseña?». Lo comprueba el servidor de Supabase en cada intento, así que un programa no puede probar claves sin pasar el captcha. Si la variable `VITE_TURNSTILE_SITE_KEY` no existe, la página funciona igual que antes, sin captcha.
   - **Bloqueo temporal:** 5 contraseñas equivocadas seguidas para el mismo usuario (cédula o correo) bloquean ese usuario 15 minutos. Desde el segundo fallo avisa cuántos intentos quedan. Al entrar bien el conteo se borra. Lo lleva Supabase (tabla `intentos_login`, que nadie puede leer desde la página).
2. **Registrar pago (Tesorero, VM o quien tenga permiso):** al elegir el miembro y «Capitación mensual», aparecen los botones **«Una cuota»** y **«Todo lo pendiente»**, igual que en la vista del hermano. Antes de elegir miembro, un texto lo indica. Si el hermano está al día, sale «Una cuota» y el aviso «Este hermano está al día».
3. **Firmas digitales** (nuevo botón **«Firmas digitales»** en el menú, solo VM y Tesorero):
   - Una tarjeta por cargo: **Venerable Maestro, Primer Vigilante, Segundo Vigilante y Tesorero**.
   - Cada firma se puede **subir** (foto o escaneo de la firma en tinta oscura sobre papel blanco; la página quita el fondo y recorta) o **dibujar** con el dedo o el mouse.
   - Se guarda en la configuración de la Logia (tabla `ajustes` de Supabase), así la ven todos los equipos.
   - Dónde aparece, sobre la línea de firma:
     - **Tesorero y VM:** recibo de pago (pantalla y PDF), reportes, hojas del libro contable, resumen, resumen de egresos y estado de cuenta.
     - **Tesorero:** también en el **recibo que llega por correo**.
     - **VM:** registro de asistencia que sale como 2.ª página de la convocatoria, y «Asistencia y planchas» de los tres grados.
     - **Primer Vigilante:** «Asistencia y planchas» de los Compañeros.
     - **Segundo Vigilante:** «Asistencia y planchas» de los Aprendices.
   - Si un cargo no tiene firma cargada, el documento sigue mostrando la línea para firmar a mano.
   - El nombre bajo la firma sale de Configuración (VM y Tesorero) y de la designación en Asistencia (Vigilantes).
   - La firma del Secretario sigue en Secretaría → «Membrete, firma y sello».

# Conectar la Tesorería a Supabase, paso a paso

Con Supabase los datos quedan en un servidor seguro y cada hermano entra desde su teléfono.

- **Tesorero y Venerable Maestro** ven y cambian todo, incluidas las hojas de contabilidad.
- **Cada hermano** solo ve su ficha, sus capitaciones, sus pagos y sus préstamos, y solo puede registrar pagos y pedir préstamos a su nombre.
- **Solo pueden crear cuenta** los hermanos de la lista blanca (cédula de un miembro activo; el correo que usen queda guardado en su ficha) y los correos que usted autorice como Tesorero o Venerable.

Estas reglas las aplica el servidor, no solo la pantalla: aunque alguien manipule la página, el servidor no le entrega datos ajenos.

El plan gratuito de Supabase alcanza de sobra para el Taller. Tiempo estimado: 20 minutos.

---

## 1. Crear la cuenta y el proyecto

1. Entre a **https://supabase.com** y pulse **Start your project**. Puede entrar con su cuenta de GitHub.
2. Pulse **New project** y complete:
   - **Name:** `tesoreria-srod194`
   - **Database Password:** invente una contraseña fuerte y **guárdela** (no la necesitará a diario).
   - **Region:** la más cercana a Venezuela (por ejemplo *East US* o *South America (São Paulo)*).
   - **Plan:** Free.
3. Pulse **Create new project** y espere 1 o 2 minutos a que termine.

## 2. Crear las tablas y las reglas de seguridad

1. En el menú de la izquierda abra **SQL Editor** y pulse **New query**.
2. Abra el archivo `supabase/esquema.sql` (está en la carpeta del proyecto), copie **todo** su contenido y péguelo.
3. Pulse **Run**. Debe decir *Success*. (Si lo ejecuta dos veces no pasa nada.)
4. Pulse **New query** otra vez, pegue esto **cambiando los correos** por el suyo y el del Venerable Maestro, y pulse **Run**:

   ```sql
   insert into lista_admin (correo, rol) values
     ('su-correo@ejemplo.com', 'tesorero'),
     ('correo-del-vm@ejemplo.com', 'venerable');
   ```

## 3. Ajustar el inicio de sesión

1. Abra **Authentication** → **Sign In / Providers** (en algunas versiones: **Providers → Email**).
2. Deje **Email** activado.
3. Recomendado: **desactive «Confirm email»** y guarde.
   - Si lo deja activado, cada hermano recibirá un correo para confirmar su cuenta. El correo gratuito de Supabase solo envía unos pocos mensajes por hora, y con 49 hermanos registrándose se quedarían esperando.
   - La lista blanca ya exige la cédula de un miembro activo, y cada cédula solo puede crear un acceso.

## 4. Copiar las dos claves del proyecto

1. Abra **Project Settings** (el engranaje) → **API** (o **API Keys**).
2. Copie:
   - **Project URL** (algo como `https://abcd1234.supabase.co`)
   - la clave **anon public** (o **publishable**, empieza por `sb_publishable_`). **No** use la clave *service_role* ni la *secret*: esa nunca va en la página.

## 5. Probar en su computadora y subir los datos del Excel

1. En la carpeta `tesoreria` copie el archivo `.env.example` con el nombre `.env.local` y pegue sus dos claves:
   ```
   VITE_SUPABASE_URL=https://abcd1234.supabase.co
   VITE_SUPABASE_ANON_KEY=su-clave-anon
   ```
2. Ejecute `npm run dev` y abra la dirección que aparece.
3. En **Primer ingreso** escriba su cédula, **el correo que puso como tesorero** y una contraseña.
4. Al entrar por primera vez, la app sube sola al servidor los datos del Excel (miembros, 12 meses de movimientos, capital actual). Espere a que en su nombre, arriba a la izquierda, diga «en línea» (no «guardando…»).
5. (Opcional) Ya no hace falta cargar correos: cada hermano entra con su cédula y su correo queda guardado solo. Revise en **Miembros** que todos tengan su cédula.

## 6. Publicar en Vercel

1. En **vercel.com**, abra su proyecto → **Settings** → **Environment Variables**.
2. Agregue `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` con los mismos valores del paso 4.
3. Vaya a **Deployments** → los tres puntos del último → **Redeploy**.
4. Comparta el enlace de Vercel con los hermanos: cada uno entra por **Primer ingreso** con su cédula, el correo que quiera usar y su contraseña.

## Preguntas frecuentes

- **Un hermano dice que no lo deja registrarse.** Revise en Miembros que su cédula y correo estén bien escritos y que esté *Activo* y *Habilitado*.
- **Quitar el acceso a alguien:** en Miembros, edite al hermano y desmarque *Habilitado*. Pierde el acceso al momento.
- **Agregar otro Tesorero o Venerable:** Configuración → Usuarios → «Correos autorizados como administradores», y que esa persona use *Primer ingreso*.
- **Olvidó su contraseña:** por ahora el Tesorero puede borrar el usuario en Supabase (*Authentication → Users*) y la persona se registra de nuevo con *Primer ingreso*.
- **¿Y los datos que ya tenía en el navegador?** Los datos del Excel se suben solos. Si había registrado algo extra en modo local, descargue un respaldo antes (Configuración → Descargar respaldo) y restáurelo después de conectar.

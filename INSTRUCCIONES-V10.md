# Versión 10 (conserva todo lo de las versiones 1 a 9.1)

Novedades:
- Botón **«¿Olvidó su contraseña?»** arriba en la pantalla de entrada.
- **Aviso de pago recibido** por correo cuando se registra un pago.
- **Recibo de pago formal numerado** cuando el Tesorero o el VM verifican el pago.
- **Acceso para hermanos mayores:** el usuario y la clave inicial son la cédula.

Ningún paso tiene costo.

---

## 1. Pegar en Claude Code
Descomprime `tesoreria-simon-rodriguez-194-v10.zip` en una carpeta temporal. Copia sobre `C:\RLS Simon Rodriguez 194\tesoreria`, reemplazando lo que haya:
- la carpeta `src/` completa
- la carpeta `api/` (nueva; contiene `recibo.js`)
- `supabase/esquema.sql`
- `package.json` y `package-lock.json`
- `INSTRUCCIONES-V10.md`

No toques `.env` ni `src/data/datos-logia.json`. Ejecuta `npm install` y luego `npm run build`, y muéstrame `git status`. Haz commit y push solo cuando yo lo diga.

## 2. Supabase: volver a correr el SQL (obligatorio)
Entra en SQL Editor, pega todo `supabase/esquema.sql` y pulsa **Run**. Se puede correr varias veces y no borra datos.

## 3. Supabase: dirección de la página (para el enlace de «Olvidó su contraseña»)
Ve a Authentication → **URL Configuration**:
- **Site URL:** la dirección de tu página en Vercel, por ejemplo `https://tesoreria-sr194.vercel.app`
- **Redirect URLs** → Add URL: la misma dirección terminada en `/**`, por ejemplo `https://tesoreria-sr194.vercel.app/**`

Pulsa Save.

## 4. Gmail de la Logia (gratis): para que los correos lleguen a todos
El correo que trae Supabase solo llega a los administradores del proyecto. Para que llegue a cualquier hermano se usa un Gmail de la Logia. Recomiendo crear uno nuevo, por ejemplo `tesoreria.sr194@gmail.com`.

1. Entra con ese Gmail en https://myaccount.google.com/security y activa la **Verificación en 2 pasos**.
2. Entra en https://myaccount.google.com/apppasswords, escribe el nombre `Tesoreria` y pulsa **Crear**.
3. Google muestra una **contraseña de aplicación** de 16 letras. Cópiala: solo se muestra una vez. No es la clave normal del Gmail.

### 4a. Pegarla en Supabase (correos de «Olvidó su contraseña»)
Ve a Authentication → **Emails** → **SMTP Settings**, activa **Enable custom SMTP** y completa:
| Campo | Valor |
|---|---|
| Sender email | el Gmail de la Logia |
| Sender name | Tesorería R.L.S. Simón Rodríguez 194 |
| Host | smtp.gmail.com |
| Port | 465 |
| Username | el Gmail de la Logia |
| Password | la contraseña de aplicación de 16 letras |

Pulsa Save.

Opcional: para que el correo llegue en español, ve a Authentication → Emails → **Templates** → **Reset Password** y reemplaza:
- Asunto: `Cambiar su contraseña de la Tesorería`
- Cuerpo:
```html
<h2>Tesorería R∴L∴S∴ Simón Rodríguez N.º 194</h2>
<p>Recibimos un pedido para cambiar su contraseña.</p>
<p><a href="{{ .ConfirmationURL }}">Pulse aquí para crear una nueva contraseña</a></p>
<p>El enlace dura una hora. Si usted no lo pidió, ignore este correo.</p>
```

### 4b. Pegarla en Vercel (avisos y recibos de pago)
Ve a Vercel → tu proyecto → Settings → **Environment Variables** y agrega dos variables, en Production:
- `GMAIL_USER` = el Gmail de la Logia
- `GMAIL_APP_PASSWORD` = la contraseña de aplicación de 16 letras

Después vuelve a desplegar. Basta con hacer el push de esta versión.

Si todavía no haces el paso 4, todo lo demás funciona igual. Los recibos se pueden ver e imprimir en la página, y la página avisa que el correo no se envió.

---

## Cómo se usa

### «¿Olvidó su contraseña?»
Está arriba en la pantalla de entrada. El hermano escribe su correo y le llega un enlace. Al abrirlo, la página le pide la nueva contraseña dos veces y entra solo. El enlace dura una hora y sirve una sola vez.

### Aviso de pago y recibo
1. **El hermano registra su pago**, o lo registra el Tesorero por él. Le llega por correo un **«Aviso de pago recibido»** que dice que queda pendiente de verificación por el Tesorero.
2. **El Tesorero o el VM pulsan «Verificar pago».** La página asigna un número de recibo correlativo (00001, 00002…) y envía al hermano el **recibo de pago formal**.
3. El recibo queda en **Pagos / Mis pagos** («Recibo N.º …»). Desde ahí se puede imprimir, guardar en PDF o reenviar por correo.

Los correos se envían a la dirección que figura en la ficha del hermano (Miembros → Editar → Correo). Puede ser el correo de un familiar.

### Hermanos mayores que no usan computadora
En **Miembros**, columna «Lista blanca», hay dos botones:
- **Crear acceso con cédula:** el usuario y la contraseña inicial son la cédula del hermano. Entrégaselos en papel. La primera vez que entre, la página le pide elegir una contraseña propia.
- **Restablecer clave:** si la olvidó, su contraseña vuelve a ser la cédula y al entrar elegirá una nueva. Sirve para cualquier cuenta de miembro.

Para entrar, el hermano escribe su cédula en «Correo o cédula» y su contraseña. El hermano necesita tener la cédula cargada en su ficha. Si no tiene correo, el Tesorero le registra los pagos y le imprime el recibo.

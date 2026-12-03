# Versión 14: firma del Orador Fiscal y firma con conformidad (conserva todo lo de las versiones 1 a 13)

## 1. Pegar en Claude Code
Descomprime `tesoreria-simon-rodriguez-194-v14.zip` en una carpeta temporal. Copia sobre `C:\RLS Simon Rodriguez 194\tesoreria`, reemplazando lo que haya:
- la carpeta `src/` completa (trae un archivo nuevo, `src/utils/firmas.js`, y un componente nuevo, `src/components/FirmaConforme.vue`)
- la carpeta `api/` completa
- `supabase/esquema.sql`
- `INSTRUCCIONES-V14.md`

No toques `.env`, `.env.local` ni `src/data/datos-logia.json`. Ejecuta `npm run build` y muéstrame `git status`. Haz commit y push solo cuando yo lo diga.

## 2. Supabase: correr el SQL (obligatorio, antes o junto con el push)
Supabase → **SQL Editor** → pega **todo** `supabase/esquema.sql` → **Run**. Se puede correr las veces que haga falta y no borra datos. Crea la tabla nueva `firmas_doc`, donde queda guardado quién firmó qué documento y cuándo.

Si se publica la página sin correr el SQL, la app abre igual, pero nadie podrá firmar (sale «No se pudo guardar en el servidor»).

No hay nada nuevo que configurar en Vercel ni en Cloudflare.

## 3. Después de publicar (una sola vez)
1. **Designar al Orador Fiscal:** el Venerable Maestro entra a **Secretaría** → tarjeta «Designar Secretario y Orador Fiscal» → elige al hermano. (También se puede poner el cargo «Orador Fiscal» en su ficha, en **Miembros**.)
2. **Cargar la firma del Orador:** VM o Tesorero → **Firmas digitales** → tarjeta **Orador Fiscal** → «Cargar firma» (subir foto o dibujarla), igual que las demás.
3. **Autorizar las firmas de recibos y reportes:** desde esta versión, la firma del VM, del Tesorero y de los Vigilantes **deja de salir** en recibos, reportes, libro, estado de cuenta y «Asistencia y planchas» hasta que **cada uno** entre con su propia cuenta a **Firmas digitales** y pulse **«Autorizar mi firma en recibos y reportes»**. Es un paso de una sola vez.
4. El Orador, el Secretario y los Vigilantes deben tener su cuenta **unida a su ficha** (como en v8), porque así la app sabe que son los dueños de esa firma.

## Qué cambia
1. **Firma del Orador Fiscal**
   - Nueva tarjeta **Orador Fiscal** en «Firmas digitales», junto a Venerable Maestro, Primer Vigilante, Segundo Vigilante y Tesorero.
   - Nuevo cargo «Orador Fiscal» en la ficha del miembro y en el formato de fichas (Excel).
   - El **registro de asistencia** (2.ª página de la convocatoria) ahora termina con **tres firmas**: Secretario, Venerable Maestro y Orador Fiscal.
2. **La firma ya no se coloca sola: el hermano da su conformidad**
   - **Convocatoria y registro de asistencia:** en cada documento, bajo la línea de firma, el dueño de esa firma (y solo él) ve el botón **«Firmar como …»**. Al pulsarlo se abre una ventana que dice qué está firmando (SR Nº, fecha, lista de asistentes y total), muestra su firma y pide marcar **«He revisado este documento y doy mi conformidad con su contenido»**. Solo entonces la firma queda estampada, con la nota «Firmado digitalmente el …» debajo.
     - Firman la convocatoria (1.ª página): el **Secretario**. Firman el registro de asistencia: **Secretario, Venerable Maestro y Orador Fiscal**.
     - Los demás hermanos ven «Pendiente de firma del …». En la impresión y el PDF los botones y avisos no salen: queda la firma o la línea para firmar a mano.
     - **Si el documento cambia después de firmado** (por ejemplo, el Secretario corrige la lista de asistencia o el texto de la convocatoria), esa firma queda **sin efecto** sola y el firmante debe volver a firmar. Así nadie queda firmando algo que no vio.
     - Quien firmó puede **«Retirar mi firma»**. Nadie puede firmar por otro ni borrar la firma de otro: lo controla Supabase, no solo la página.
     - La convocatoria no se puede firmar mientras tenga cambios sin guardar.
   - **Recibos, reportes, hojas del libro, estado de cuenta y «Asistencia y planchas»:** como salen todos los días, no se pide firmar cada uno. El dueño de la firma lo **autoriza una vez** en «Firmas digitales» y puede **retirarlo** cuando quiera. Si alguien cambia la imagen de su firma, la autorización se anula sola. El recibo que llega por correo también respeta esto.
   - **Aviso de pendientes:** quien tenga documentos por firmar (de los últimos 60 días) ve un aviso en **Inicio** y el número en el menú «Firmas digitales (N)». Desde ahí, «Abrir y firmar» lleva directo al documento.
3. **«Firmas digitales» para cada dueño:** además del VM y el Tesorero, ahora la abren los Vigilantes, el Secretario y el Orador Fiscal. Cada uno ve solo su tarjeta y sus documentos pendientes. Cargar o cambiar la imagen de la firma sigue siendo solo del VM y el Tesorero (la del Secretario sigue en Secretaría → «Membrete, firma y sello»).
4. **Sin cambios:** el sello de la Logia sigue saliendo solo en la convocatoria. Las convocatorias anteriores a esta versión quedan con «Pendiente de firma» hasta que cada firmante las firme, si hace falta.

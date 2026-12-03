-- ============================================================================
-- Tesorería R∴L∴S∴ Simón Rodríguez N.º 194 · Esquema de base de datos
-- Pegar completo en Supabase → SQL Editor → «Run». Se puede ejecutar más de una vez.
--
-- Reglas:
--   · Tesorero y Venerable Maestro: ven y modifican todo.
--   · Miembro: solo ve SUS datos (ficha, pagos, préstamos). Puede registrar
--     pagos «pendientes» y solicitar préstamos a su nombre, corregir o borrar
--     lo suyo mientras siga pendiente, y editar sus datos de contacto.
--   · Asistencia y planchas: el Primer Vigilante llena la de los Compañeros y el
--     Segundo Vigilante la de los Aprendices. Cada grado ve la suya; los Maestros
--     y los administradores ven ambas.
--   · Lista blanca: solo se registra quien tenga la cédula de un miembro activo
--     y habilitado (el correo que use queda guardado en su ficha), o quien esté
--     en la lista de administradores.
-- ============================================================================

-- ---------- Tablas ----------
create table if not exists public.lista_admin (
  correo text primary key,
  rol text not null check (rol in ('tesorero', 'venerable'))
);

create table if not exists public.perfiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  correo text not null,
  rol text not null check (rol in ('tesorero', 'venerable', 'miembro')),
  miembro_id text,
  nombre text,
  creado timestamptz not null default now()
);

-- Cada colección guarda el registro completo en «data»; las columnas aparte sirven para los permisos
-- v10: cuentas creadas por el Tesorero/VM con clave inicial = cédula (se obliga a cambiarla)
alter table public.perfiles add column if not exists clave_temporal boolean not null default false;
-- v11: Roles y permisos por hermano (pantalla + nivel: ver, editar, borrar)
create table if not exists public.permisos (
  id text primary key,
  miembro_id text not null,
  vista text not null,
  nivel text check (nivel in ('ver', 'editar', 'borrar')),
  acciones text[],
  actualizado timestamptz default now(),
  unique (miembro_id, vista)
);
-- v12: cuatro permisos independientes por pantalla (ver, crear, editar, borrar).
-- Los permisos de la v11 se convierten: ver → ver; editar → ver+crear+editar; borrar → los cuatro.
alter table public.permisos add column if not exists acciones text[];
alter table public.permisos alter column nivel drop not null;
update public.permisos set acciones = case nivel
    when 'ver' then array['ver'] when 'editar' then array['ver', 'crear', 'editar']
    else array['ver', 'crear', 'editar', 'borrar'] end
  where acciones is null;
create table if not exists public.miembros (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.pagos (id text primary key, miembro_id text not null, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.prestamos (id text primary key, miembro_id text not null, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.ingresos (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.egresos (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.tasas (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.cuentas (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.ajustes (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.auditoria (id text primary key, data jsonb not null, usuario uuid default auth.uid(), creado timestamptz default now());

-- Asistencia y planchas: una fila por tenida y por grado (Aprendiz o Compañero)
create table if not exists public.asistencia (
  id text primary key,
  grado text not null,
  data jsonb not null,
  actualizado timestamptz default now()
);
-- v12: Secretaría. Tenidas con su convocatoria digital (la asistencia va en la tabla asistencia, por grado)
create table if not exists public.tenidas (id text primary key, data jsonb not null, actualizado timestamptz default now());
-- Pantallas válidas en permisos y grados válidos en asistencia (se rehacen para poder ampliarlas)
alter table public.permisos drop constraint if exists permisos_vista_check;
alter table public.permisos add constraint permisos_vista_check check (vista in ('pagos', 'prestamos', 'miembros', 'caja', 'tasas', 'libro', 'reportes', 'auditoria', 'asistencia', 'secretaria'));
alter table public.asistencia drop constraint if exists asistencia_grado_check;
alter table public.asistencia add constraint asistencia_grado_check check (grado in ('Aprendiz', 'Compañero', 'Maestro'));
create index if not exists pagos_miembro on public.pagos (miembro_id);
create index if not exists prestamos_miembro on public.prestamos (miembro_id);

-- ---------- Funciones de apoyo ----------
create or replace function public.norm_cedula(c text) returns text
language sql immutable as $$
  select regexp_replace(regexp_replace(upper(coalesce(c, '')), '[\s.,\-]', '', 'g'), '^[VE](?=\d)', '')
$$;

create or replace function public.mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from public.perfiles where user_id = auth.uid()
$$;

create or replace function public.mi_miembro() returns text
language sql stable security definer set search_path = public as $$
  select miembro_id from public.perfiles where user_id = auth.uid()
$$;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select rol in ('tesorero', 'venerable') from public.perfiles where user_id = auth.uid()), false)
$$;

-- ¿Puede registrarse esta persona? (se consulta antes de crear la cuenta)
-- Lista blanca = cédula de un miembro activo y habilitado que aún no tenga acceso.
create or replace function public.puede_registrarse(p_cedula text, p_correo text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lista_admin where correo = lower(trim(p_correo)))
      or exists (
        select 1 from public.miembros m
        where norm_cedula(p_cedula) <> ''
          and norm_cedula(m.data->>'cedula') = norm_cedula(p_cedula)
          and coalesce((m.data->>'activo')::boolean, true)
          and coalesce((m.data->>'habilitado')::boolean, true)
          and not exists (select 1 from public.perfiles pf where pf.miembro_id = m.id)
      )
$$;

-- Al crear una cuenta: se asigna el rol, o se rechaza si no está en la lista blanca
create or replace function public.al_crear_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_correo text := lower(trim(new.email));
  v_cedula text := new.raw_user_meta_data->>'cedula';
  v_admin text;
  v_miembro record;
begin
  select rol into v_admin from public.lista_admin where correo = v_correo;
  if v_admin is not null then
    -- Administrador: se vincula a su ficha de miembro si se encuentra por correo o cédula
    select id, data->>'nombre' as nombre into v_miembro from public.miembros
      where lower(trim(data->>'correo')) = v_correo
         or (norm_cedula(v_cedula) <> '' and norm_cedula(data->>'cedula') = norm_cedula(v_cedula))
      limit 1;
  else
    -- Miembro: se busca solo por cédula (lista blanca)
    select id, data->>'nombre' as nombre into v_miembro from public.miembros
      where norm_cedula(v_cedula) <> ''
        and norm_cedula(data->>'cedula') = norm_cedula(v_cedula)
        and coalesce((data->>'activo')::boolean, true)
        and coalesce((data->>'habilitado')::boolean, true)
      limit 1;
  end if;
  if v_admin is not null then
    insert into public.perfiles (user_id, correo, rol, miembro_id, nombre)
    values (new.id, v_correo, v_admin, v_miembro.id, coalesce(v_miembro.nombre, new.raw_user_meta_data->>'nombre'));
  elsif v_miembro.id is not null then
    if exists (select 1 from public.perfiles where miembro_id = v_miembro.id) then
      raise exception 'Ya existe un acceso para esta cédula';
    end if;
    insert into public.perfiles (user_id, correo, rol, miembro_id, nombre)
    values (new.id, v_correo, 'miembro', v_miembro.id, v_miembro.nombre);
  else
    raise exception 'No autorizado: la cédula no corresponde a un miembro activo del Taller';
  end if;
  -- El correo con el que se registró queda guardado en su ficha de miembro
  if v_miembro.id is not null and v_correo not like '%@sr194.example.com' then
    update public.miembros set data = jsonb_set(data, '{correo}', to_jsonb(v_correo)), actualizado = now()
      where id = v_miembro.id;
  end if;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.al_crear_usuario();

-- Si el Tesorero quita a un hermano de la lista blanca, pierde el acceso al momento
create or replace function public.acceso_vigente() returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.es_admin() then true
    else exists (
      select 1 from public.miembros m where m.id = public.mi_miembro()
        and coalesce((m.data->>'activo')::boolean, true)
        and coalesce((m.data->>'habilitado')::boolean, true))
  end
$$;

-- Grado y cargo de quien está conectado (según su ficha de miembro)
create or replace function public.mi_grado() returns text
language sql stable security definer set search_path = public as $$
  select m.data->>'grado' from public.miembros m where m.id = public.mi_miembro()
$$;
create or replace function public.mi_cargo() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(m.data->>'cargo', '') from public.miembros m where m.id = public.mi_miembro()
$$;
-- v12: ¿el hermano conectado puede hacer «p_accion» (ver, crear, editar, borrar) en la pantalla «p_vista»?
-- El Venerable Maestro y el Tesorero pueden todo, salvo la Secretaría, que el Tesorero solo tiene si se la asignan.
create or replace function public.puede_accion(p_vista text, p_accion text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.es_admin() and not (p_vista = 'secretaria' and public.mi_rol() = 'tesorero') then true
    when not public.acceso_vigente() then false
    else exists (
        select 1 from public.permisos
        where miembro_id = public.mi_miembro() and vista = p_vista
          and (p_accion = any(acciones) or (p_accion = 'ver' and cardinality(acciones) > 0)))
      -- El Secretario (cargo en su ficha) maneja la Secretaría y marca la asistencia de todos los grados
      or (public.mi_cargo() = 'secretario' and (p_vista = 'secretaria' or (p_vista = 'asistencia' and p_accion <> 'borrar')))
  end
$$;
-- Compatibilidad con la v11: nivel 1 = ver, 2 = editar, 3 = borrar
create or replace function public.puede(p_vista text, p_nivel int) returns boolean
language sql stable security definer set search_path = public as $$
  select public.puede_accion(p_vista, case when p_nivel <= 1 then 'ver' when p_nivel = 2 then 'editar' else 'borrar' end)
$$;
create or replace function public.puede_alguna(p_vistas text[], p_nivel int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from unnest(p_vistas) v where public.puede(v, p_nivel))
$$;
drop function if exists public.nivel_permiso(text);

-- Quién llena la asistencia de cada grado: Prim∴ Vig∴ → Compañeros, Seg∴ Vig∴ → Aprendices
create or replace function public.puede_llenar_asistencia(p_grado text) returns boolean
language sql stable security definer set search_path = public as $$
  select ((public.es_admin() or public.puede('asistencia', 2)) and p_grado in ('Compañero', 'Aprendiz', 'Maestro')) or (public.acceso_vigente() and (
    (p_grado = 'Compañero' and public.mi_cargo() = 'primer_vigilante') or
    (p_grado = 'Aprendiz' and public.mi_cargo() = 'segundo_vigilante')))
$$;
-- Quién ve la asistencia de cada grado: su Vigilante, los de ese grado, los Maestros y los administradores
create or replace function public.puede_ver_asistencia(p_grado text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.es_admin() or public.puede('asistencia', 1) or (public.acceso_vigente() and (
    public.mi_grado() = 'Maestro' or public.mi_grado() = p_grado or public.puede_llenar_asistencia(p_grado)))
$$;
-- v12: crear o modificar registros de asistencia de un grado (el Vigilante encargado, o quien tenga ese permiso)
create or replace function public.puede_asistencia(p_grado text, p_accion text) returns boolean
language sql stable security definer set search_path = public as $$
  -- Quien puede «Editar» en Secretaría marca la asistencia de las tenidas (crea o actualiza esos registros)
  select ((public.puede_accion('asistencia', p_accion) or (p_accion in ('crear', 'editar') and public.puede_accion('secretaria', 'editar')))
          and p_grado in ('Compañero', 'Aprendiz', 'Maestro')) or (public.acceso_vigente() and (
    (p_grado = 'Compañero' and public.mi_cargo() = 'primer_vigilante') or
    (p_grado = 'Aprendiz' and public.mi_cargo() = 'segundo_vigilante')))
$$;
-- Quién borra registros de asistencia: el Vigilante encargado, los administradores o quien tenga «Borrar»
create or replace function public.puede_borrar_asistencia(p_grado text) returns boolean
language sql stable security definer set search_path = public as $$
  select (public.puede('asistencia', 3) and p_grado in ('Compañero', 'Aprendiz', 'Maestro')) or (public.acceso_vigente() and (
    (p_grado = 'Compañero' and public.mi_cargo() = 'primer_vigilante') or
    (p_grado = 'Aprendiz' and public.mi_cargo() = 'segundo_vigilante')))
$$;
-- Lista de hermanos activos de un grado (solo nombres), para quien puede ver esa asistencia
create or replace function public.lista_grado(p_grado text) returns table (id text, nombre text)
language sql stable security definer set search_path = public as $$
  select m.id, m.data->>'nombre' from public.miembros m
  where public.puede_ver_asistencia(p_grado)
    and m.data->>'grado' = p_grado
    and coalesce((m.data->>'activo')::boolean, true)
  order by 2
$$;

-- Vincula la cuenta conectada con su ficha de miembro (por correo o por la cédula con la que se registró).
-- Hace falta cuando el Tesorero o el VM crearon su cuenta antes de cargar los miembros del Excel.
create or replace function public.vincular_mi_ficha() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_perfil record;
  v_cedula text;
  v_id text;
begin
  select * into v_perfil from public.perfiles where user_id = auth.uid();
  if v_perfil.user_id is null then return null; end if;
  if v_perfil.miembro_id is not null then return v_perfil.miembro_id; end if;
  select raw_user_meta_data->>'cedula' into v_cedula from auth.users where id = auth.uid();
  select m.id into v_id from public.miembros m
    where (lower(trim(m.data->>'correo')) = lower(v_perfil.correo)
       or (public.norm_cedula(v_cedula) <> '' and public.norm_cedula(m.data->>'cedula') = public.norm_cedula(v_cedula)))
      and not exists (select 1 from public.perfiles p where p.miembro_id = m.id)
    limit 1;
  if v_id is not null then
    update public.perfiles set miembro_id = v_id, nombre = coalesce(nombre, (select data->>'nombre' from public.miembros where id = v_id))
      where user_id = auth.uid();
  end if;
  return v_id;
end $$;

-- ---------- v10: acceso creado por el Tesorero o el Venerable Maestro ----------
-- Para hermanos que no manejan computadora ni correo: entran con su cédula como usuario
-- y su cédula como clave inicial; al primer ingreso la página les pide una clave nueva.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create or replace function public.crear_acceso_cedula(p_miembro text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_m record;
  v_ced text;
  v_correo text;
  v_id uuid := gen_random_uuid();
begin
  if not public.es_admin() then raise exception 'Solo el Venerable Maestro o el Tesorero pueden crear accesos'; end if;
  select id, data->>'nombre' as nombre, data->>'cedula' as cedula into v_m from public.miembros where id = p_miembro;
  if v_m.id is null then raise exception 'Miembro no encontrado'; end if;
  v_ced := public.norm_cedula(v_m.cedula);
  if v_ced = '' then raise exception 'Primero cargue la cédula del hermano en su ficha'; end if;
  if exists (select 1 from public.perfiles where miembro_id = v_m.id) then raise exception 'Ya existe un acceso para esta cédula'; end if;
  v_correo := v_ced || '@sr194.example.com';
  if exists (select 1 from auth.users where lower(email) = v_correo) then raise exception 'Ya existe un acceso para esta cédula'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_correo,
    crypt(v_ced, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('cedula', v_ced, 'nombre', v_m.nombre), now(), now(),
    '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_correo, 'email_verified', true), 'email', now(), now(), now());
  -- el disparador al_crear_usuario ya creó el perfil de miembro
  update public.perfiles set clave_temporal = true where user_id = v_id;
  return v_ced;
end $$;

-- Si el hermano olvida su clave: vuelve a ser su cédula (solo cuentas de miembros)
create or replace function public.restablecer_acceso_cedula(p_miembro text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_p record;
  v_ced text;
begin
  if not public.es_admin() then raise exception 'Solo el Venerable Maestro o el Tesorero pueden restablecer accesos'; end if;
  select p.user_id, p.correo, p.rol into v_p from public.perfiles p where p.miembro_id = p_miembro limit 1;
  if v_p.user_id is null then raise exception 'Este hermano no tiene acceso todavía'; end if;
  if v_p.rol <> 'miembro' then raise exception 'Las cuentas de administrador cambian su clave con «¿Olvidó su contraseña?»'; end if;
  select public.norm_cedula(data->>'cedula') into v_ced from public.miembros where id = p_miembro;
  if coalesce(v_ced, '') = '' then raise exception 'Primero cargue la cédula del hermano en su ficha'; end if;
  update auth.users set encrypted_password = crypt(v_ced, gen_salt('bf')), updated_at = now() where id = v_p.user_id;
  update public.perfiles set clave_temporal = true where user_id = v_p.user_id;
  return case when v_p.correo like '%@sr194.example.com' then v_ced else v_p.correo end;
end $$;

-- El hermano ya puso su clave nueva
create or replace function public.clave_cambiada() returns void
language sql security definer set search_path = public as $$
  update public.perfiles set clave_temporal = false where user_id = auth.uid();
$$;

revoke execute on function public.crear_acceso_cedula(text) from public, anon;
revoke execute on function public.restablecer_acceso_cedula(text) from public, anon;
revoke execute on function public.clave_cambiada() from public, anon;
grant execute on function public.crear_acceso_cedula(text) to authenticated;
grant execute on function public.restablecer_acceso_cedula(text) to authenticated;
grant execute on function public.clave_cambiada() to authenticated;

-- ---------- Seguridad por fila (RLS) ----------
alter table public.lista_admin enable row level security;
alter table public.perfiles enable row level security;
alter table public.miembros enable row level security;
alter table public.pagos enable row level security;
alter table public.prestamos enable row level security;
alter table public.ingresos enable row level security;
alter table public.egresos enable row level security;
alter table public.tasas enable row level security;
alter table public.cuentas enable row level security;
alter table public.ajustes enable row level security;
alter table public.auditoria enable row level security;
alter table public.asistencia enable row level security;
alter table public.permisos enable row level security;
alter table public.tenidas enable row level security;

do $$
declare t text;
begin
  -- Borrar políticas anteriores para poder re-ejecutar el script
  for t in select format('drop policy if exists %I on public.%I', policyname, tablename) from pg_policies where schemaname = 'public' loop
    execute t;
  end loop;
  -- Tablas solo para administradores (Tesorero y VM)
  execute 'create policy admin_todo on public.lista_admin for all to authenticated using (public.es_admin()) with check (public.es_admin())';
  -- Ingresos y egresos: administradores o quien tenga el permiso (Ver en Caja, Libro o Reportes; Editar/Borrar en Caja)
  foreach t in array array['ingresos', 'egresos'] loop
    execute format('create policy ver on public.%I for select to authenticated using (public.puede_alguna(array[''caja'', ''libro'', ''reportes''], 1))', t);
    execute format('create policy agregar on public.%I for insert to authenticated with check (public.puede_accion(''caja'', ''crear''))', t);
    execute format('create policy cambiar on public.%I for update to authenticated using (public.puede(''caja'', 2)) with check (public.puede(''caja'', 2))', t);
    execute format('create policy borrar on public.%I for delete to authenticated using (public.puede(''caja'', 3))', t);
  end loop;
  -- Tablas que todos leen (sin datos personales) y solo administradores modifican
  foreach t in array array['tasas', 'cuentas', 'ajustes'] loop
    execute format('create policy leer on public.%I for select to authenticated using (public.acceso_vigente())', t);
    execute format('create policy admin_escribe on public.%I for all to authenticated using (public.es_admin()) with check (public.es_admin())', t);
  end loop;
  -- Tasa del día: también quien tenga el permiso
  execute 'create policy permiso_agrega on public.tasas for insert to authenticated with check (public.puede_accion(''tasas'', ''crear''))';
  execute 'create policy permiso_cambia on public.tasas for update to authenticated using (public.puede(''tasas'', 2)) with check (public.puede(''tasas'', 2))';
  execute 'create policy permiso_borra on public.tasas for delete to authenticated using (public.puede(''tasas'', 3))';
end $$;

-- Perfiles: cada uno ve el suyo; administradores ven y cambian todos
create policy ver_propio on public.perfiles for select to authenticated using (user_id = auth.uid() or public.es_admin());
create policy admin_cambia on public.perfiles for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy admin_borra on public.perfiles for delete to authenticated using (public.es_admin());

-- Miembros: el hermano solo ve su ficha
create policy ver on public.miembros for select to authenticated
  using (public.es_admin() or (id = public.mi_miembro() and public.acceso_vigente())
    or public.puede_alguna(array['miembros', 'pagos', 'prestamos', 'caja', 'libro', 'reportes', 'secretaria'], 1));
create policy admin_escribe on public.miembros for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy permiso_agrega on public.miembros for insert to authenticated with check (public.puede_accion('miembros', 'crear'));
create policy permiso_cambia on public.miembros for update to authenticated using (public.puede('miembros', 2)) with check (public.puede('miembros', 2));
create policy permiso_borra on public.miembros for delete to authenticated using (public.puede('miembros', 3));
-- El hermano puede editar SOLO sus datos de contacto; el resto de su ficha no cambia
create or replace function public.campos_editables_miembro() returns text[]
language sql immutable as $$ select array['telefono', 'direccion', 'profesion', 'fechaNacimiento', 'emergencia', 'actualizadoPor', 'actualizadoEn'] $$;
create policy editar_mis_datos on public.miembros for update to authenticated
  using (id = public.mi_miembro() and public.acceso_vigente())
  with check (id = public.mi_miembro()
    and (data - public.campos_editables_miembro()) = (select m.data - public.campos_editables_miembro() from public.miembros m where m.id = public.mi_miembro()));

-- Pagos: el hermano ve los suyos y solo puede registrar pagos pendientes a su nombre
create policy ver on public.pagos for select to authenticated
  using (public.es_admin() or (miembro_id = public.mi_miembro() and public.acceso_vigente())
    or public.puede_alguna(array['pagos', 'caja', 'libro', 'reportes'], 1));
create policy registrar_propio on public.pagos for insert to authenticated
  with check (public.es_admin() or (miembro_id = public.mi_miembro() and public.acceso_vigente()
    and data->>'estado' = 'pendiente' and data->>'miembroId' = miembro_id));
create policy admin_cambia on public.pagos for update to authenticated using (public.puede('pagos', 2)) with check (public.puede('pagos', 2));
create policy admin_borra on public.pagos for delete to authenticated using (public.puede('pagos', 3));
create policy permiso_agrega on public.pagos for insert to authenticated with check (public.puede_accion('pagos', 'crear'));
-- El hermano corrige o borra sus pagos mientras sigan pendientes de verificar
create policy corregir_propio on public.pagos for update to authenticated
  using (miembro_id = public.mi_miembro() and public.acceso_vigente() and data->>'estado' = 'pendiente')
  with check (miembro_id = public.mi_miembro() and data->>'estado' = 'pendiente' and data->>'miembroId' = miembro_id);
create policy borrar_propio on public.pagos for delete to authenticated
  using (miembro_id = public.mi_miembro() and public.acceso_vigente() and data->>'estado' = 'pendiente');

-- Préstamos: el hermano ve los suyos y solo puede crear solicitudes a su nombre
create policy ver on public.prestamos for select to authenticated
  using (public.es_admin() or (miembro_id = public.mi_miembro() and public.acceso_vigente())
    or public.puede_alguna(array['prestamos', 'caja', 'libro', 'reportes'], 1));
create policy solicitar_propio on public.prestamos for insert to authenticated
  with check (public.es_admin() or (miembro_id = public.mi_miembro() and public.acceso_vigente()
    and data->>'estado' = 'solicitado' and data->>'miembroId' = miembro_id));
create policy admin_cambia on public.prestamos for update to authenticated using (public.puede('prestamos', 2)) with check (public.puede('prestamos', 2));
create policy admin_borra on public.prestamos for delete to authenticated using (public.puede('prestamos', 3));
create policy permiso_agrega on public.prestamos for insert to authenticated with check (public.puede_accion('prestamos', 'crear'));
-- El hermano corrige o retira su solicitud mientras no haya sido aprobada
create policy corregir_propio on public.prestamos for update to authenticated
  using (miembro_id = public.mi_miembro() and public.acceso_vigente() and data->>'estado' = 'solicitado')
  with check (miembro_id = public.mi_miembro() and data->>'estado' = 'solicitado' and data->>'miembroId' = miembro_id);
create policy borrar_propio on public.prestamos for delete to authenticated
  using (miembro_id = public.mi_miembro() and public.acceso_vigente() and data->>'estado' = 'solicitado');

-- Asistencia y planchas
create policy ver on public.asistencia for select to authenticated using (public.puede_ver_asistencia(grado));
create policy vigilante_agrega on public.asistencia for insert to authenticated
  with check (public.puede_asistencia(grado, 'crear') and data->>'grado' = grado);
create policy vigilante_cambia on public.asistencia for update to authenticated
  using (public.puede_asistencia(grado, 'editar'))
  with check (public.puede_asistencia(grado, 'editar') and data->>'grado' = grado);
create policy vigilante_borra on public.asistencia for delete to authenticated using (public.puede_borrar_asistencia(grado));

-- Auditoría: todos pueden anotar sus propias acciones; solo administradores la leen
create policy anotar on public.auditoria for insert to authenticated with check (usuario = auth.uid());
create policy leer on public.auditoria for select to authenticated using (public.puede('auditoria', 1));

-- Secretaría: todos los hermanos leen las convocatorias; el Secretario, el VM, el Tesorero
-- o quien tenga el permiso las crean y modifican
create policy ver on public.tenidas for select to authenticated using (public.acceso_vigente());
create policy agregar on public.tenidas for insert to authenticated with check (public.puede_accion('secretaria', 'crear'));
create policy cambiar on public.tenidas for update to authenticated using (public.puede('secretaria', 2)) with check (public.puede('secretaria', 2));
create policy borrar on public.tenidas for delete to authenticated using (public.puede('secretaria', 3));

-- Roles y permisos: cada hermano ve los suyos; solo el VM y el Tesorero los asignan
create policy ver on public.permisos for select to authenticated using (public.es_admin() or miembro_id = public.mi_miembro());
create policy admin_todo on public.permisos for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Permisos básicos (las políticas de arriba deciden qué filas)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
grant execute on function public.puede_registrarse(text, text) to anon, authenticated;

-- ---------- v13: bloqueo temporal tras varios intentos fallidos de entrar ----------
-- 5 contraseñas equivocadas seguidas para el mismo usuario (en 15 minutos) → bloqueo de 15 minutos.
-- La tabla no tiene políticas: nadie la lee ni la cambia directamente, solo estas funciones.
create table if not exists public.intentos_login (
  usuario text primary key,
  fallos int not null default 0,
  bloqueado_hasta timestamptz,
  ultimo timestamptz not null default now()
);
alter table public.intentos_login enable row level security;
revoke all on public.intentos_login from anon, authenticated;

-- Segundos de bloqueo que le quedan a este usuario (0 = puede intentar)
create or replace function public.login_bloqueo(p_usuario text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((
    select greatest(0, ceil(extract(epoch from (bloqueado_hasta - now()))))::int
    from public.intentos_login where usuario = lower(trim(p_usuario)) and bloqueado_hasta > now()
  ), 0)
$$;

-- Anota una contraseña equivocada. Devuelve intentos restantes y segundos de bloqueo.
create or replace function public.login_fallo(p_usuario text) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_u text := lower(trim(coalesce(p_usuario, '')));
  v_max int := 5;
  v_min interval := interval '15 minutes';
  r public.intentos_login;
begin
  if v_u = '' or length(v_u) > 200 then return json_build_object('restantes', v_max, 'bloqueo', 0); end if;
  delete from public.intentos_login where ultimo < now() - interval '1 day';
  insert into public.intentos_login (usuario, fallos, ultimo) values (v_u, 0, now()) on conflict (usuario) do nothing;
  select * into r from public.intentos_login where usuario = v_u for update;
  if r.bloqueado_hasta > now() then
    return json_build_object('restantes', 0, 'bloqueo', ceil(extract(epoch from (r.bloqueado_hasta - now())))::int);
  end if;
  -- Si el último fallo fue hace más de 15 minutos, el conteo empieza de nuevo
  if r.ultimo < now() - v_min or r.bloqueado_hasta is not null then r.fallos := 0; end if;
  r.fallos := r.fallos + 1;
  if r.fallos >= v_max then
    update public.intentos_login set fallos = 0, bloqueado_hasta = now() + v_min, ultimo = now() where usuario = v_u;
    return json_build_object('restantes', 0, 'bloqueo', extract(epoch from v_min)::int);
  end if;
  update public.intentos_login set fallos = r.fallos, bloqueado_hasta = null, ultimo = now() where usuario = v_u;
  return json_build_object('restantes', v_max - r.fallos, 'bloqueo', 0);
end $$;

-- Al entrar bien se borra el conteo (solo el de la propia cuenta)
create or replace function public.login_exitoso() returns void
language sql security definer set search_path = public as $$
  delete from public.intentos_login where usuario = lower(auth.email())
$$;

revoke all on function public.login_bloqueo(text) from public;
revoke all on function public.login_fallo(text) from public;
revoke all on function public.login_exitoso() from public;
grant execute on function public.login_bloqueo(text) to anon, authenticated;
grant execute on function public.login_fallo(text) to anon, authenticated;
grant execute on function public.login_exitoso() to authenticated;

-- ---------- v14: firma con conformidad (y Orador Fiscal) ----------
-- La firma de un hermano ya no se coloca sola. Cada fila de firmas_doc dice que el DUEÑO de la firma
-- aceptó firmar un documento: 'conv:<tenida>' (convocatoria), 'acta:<tenida>' (registro de asistencia) o
-- 'general' (autoriza su firma en recibos, reportes y libros). Solo el dueño la crea y solo él la retira.
create table if not exists public.firmas_doc (id text primary key, data jsonb not null, user_id uuid not null default auth.uid(), creado timestamptz default now());
alter table public.firmas_doc enable row level security;
grant select, insert, update, delete on public.firmas_doc to authenticated;
revoke all on public.firmas_doc from anon;

-- ¿El usuario conectado es el dueño de la firma de ese cargo?
-- VM y Tesorero por su rol; Vigilantes, Secretario y Orador Fiscal por el cargo de su ficha.
create or replace function public.puede_firmar(p_cargo text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.acceso_vigente() and case
    when p_cargo in ('venerable', 'tesorero') then public.mi_rol() = p_cargo
    when p_cargo in ('primer_vigilante', 'segundo_vigilante', 'secretario', 'orador') then public.mi_cargo() = p_cargo
    else false end, false)
$$;
grant execute on function public.puede_firmar(text) to authenticated;

drop policy if exists ver on public.firmas_doc;
drop policy if exists firmar on public.firmas_doc;
drop policy if exists retirar on public.firmas_doc;
create policy ver on public.firmas_doc for select to authenticated using (public.acceso_vigente());
create policy firmar on public.firmas_doc for insert to authenticated
  with check (user_id = auth.uid() and data->>'userId' = auth.uid()::text and id = data->>'id'
    and id like (data->>'doc') || ':' || (data->>'cargo') || ':%' and public.puede_firmar(data->>'cargo'));
-- Sin política de modificación: una firma no se edita. Quien firmó puede retirarla.
create policy retirar on public.firmas_doc for delete to authenticated using (user_id = auth.uid());

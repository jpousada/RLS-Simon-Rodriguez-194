-- ============================================================================
-- Tesorería R∴L∴S∴ Simón Rodríguez N.º 194 · Esquema de base de datos
-- Pegar completo en Supabase → SQL Editor → «Run». Se puede ejecutar más de una vez.
--
-- Reglas:
--   · Tesorero y Venerable Maestro: ven y modifican todo.
--   · Miembro: solo ve SUS datos (ficha, pagos, préstamos) y solo puede
--     registrar pagos «pendientes» y solicitar préstamos a su nombre.
--   · Solo se pueden registrar personas de la lista blanca (cédula + correo
--     de un miembro activo y habilitado) o de la lista de administradores.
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
create table if not exists public.miembros (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.pagos (id text primary key, miembro_id text not null, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.prestamos (id text primary key, miembro_id text not null, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.ingresos (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.egresos (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.tasas (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.cuentas (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.ajustes (id text primary key, data jsonb not null, actualizado timestamptz default now());
create table if not exists public.auditoria (id text primary key, data jsonb not null, usuario uuid default auth.uid(), creado timestamptz default now());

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
create or replace function public.puede_registrarse(p_cedula text, p_correo text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lista_admin where correo = lower(trim(p_correo)))
      or exists (
        select 1 from public.miembros m
        where lower(trim(m.data->>'correo')) = lower(trim(p_correo))
          and norm_cedula(m.data->>'cedula') = norm_cedula(p_cedula)
          and coalesce((m.data->>'activo')::boolean, true)
          and coalesce((m.data->>'habilitado')::boolean, true)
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
  select id, data->>'nombre' as nombre into v_miembro from public.miembros
    where lower(trim(data->>'correo')) = v_correo
      and coalesce((data->>'activo')::boolean, true)
      and coalesce((data->>'habilitado')::boolean, true)
      and (v_admin is not null or norm_cedula(data->>'cedula') = norm_cedula(v_cedula))
    limit 1;
  if v_admin is not null then
    insert into public.perfiles (user_id, correo, rol, miembro_id, nombre)
    values (new.id, v_correo, v_admin, v_miembro.id, coalesce(v_miembro.nombre, new.raw_user_meta_data->>'nombre'));
  elsif v_miembro.id is not null then
    if exists (select 1 from public.perfiles where miembro_id = v_miembro.id) then
      raise exception 'Ya existe un acceso para este miembro';
    end if;
    insert into public.perfiles (user_id, correo, rol, miembro_id, nombre)
    values (new.id, v_correo, 'miembro', v_miembro.id, v_miembro.nombre);
  else
    raise exception 'No autorizado: la cédula y el correo no están en la lista de miembros del Taller';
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

do $$
declare t text;
begin
  -- Borrar políticas anteriores para poder re-ejecutar el script
  for t in select format('drop policy if exists %I on public.%I', policyname, tablename) from pg_policies where schemaname = 'public' loop
    execute t;
  end loop;
  -- Tablas solo para administradores (Tesorero y VM)
  foreach t in array array['lista_admin', 'ingresos', 'egresos'] loop
    execute format('create policy admin_todo on public.%I for all to authenticated using (public.es_admin()) with check (public.es_admin())', t);
  end loop;
  -- Tablas que todos leen (sin datos personales) y solo administradores modifican
  foreach t in array array['tasas', 'cuentas', 'ajustes'] loop
    execute format('create policy leer on public.%I for select to authenticated using (public.acceso_vigente())', t);
    execute format('create policy admin_escribe on public.%I for all to authenticated using (public.es_admin()) with check (public.es_admin())', t);
  end loop;
end $$;

-- Perfiles: cada uno ve el suyo; administradores ven y cambian todos
create policy ver_propio on public.perfiles for select to authenticated using (user_id = auth.uid() or public.es_admin());
create policy admin_cambia on public.perfiles for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy admin_borra on public.perfiles for delete to authenticated using (public.es_admin());

-- Miembros: el hermano solo ve su ficha
create policy ver on public.miembros for select to authenticated
  using (public.es_admin() or (id = public.mi_miembro() and public.acceso_vigente()));
create policy admin_escribe on public.miembros for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Pagos: el hermano ve los suyos y solo puede registrar pagos pendientes a su nombre
create policy ver on public.pagos for select to authenticated
  using (public.es_admin() or (miembro_id = public.mi_miembro() and public.acceso_vigente()));
create policy registrar_propio on public.pagos for insert to authenticated
  with check (public.es_admin() or (miembro_id = public.mi_miembro() and public.acceso_vigente()
    and data->>'estado' = 'pendiente' and data->>'miembroId' = miembro_id));
create policy admin_cambia on public.pagos for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy admin_borra on public.pagos for delete to authenticated using (public.es_admin());

-- Préstamos: el hermano ve los suyos y solo puede crear solicitudes a su nombre
create policy ver on public.prestamos for select to authenticated
  using (public.es_admin() or (miembro_id = public.mi_miembro() and public.acceso_vigente()));
create policy solicitar_propio on public.prestamos for insert to authenticated
  with check (public.es_admin() or (miembro_id = public.mi_miembro() and public.acceso_vigente()
    and data->>'estado' = 'solicitado' and data->>'miembroId' = miembro_id));
create policy admin_cambia on public.prestamos for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy admin_borra on public.prestamos for delete to authenticated using (public.es_admin());

-- Auditoría: todos pueden anotar sus propias acciones; solo administradores la leen
create policy anotar on public.auditoria for insert to authenticated with check (usuario = auth.uid());
create policy leer on public.auditoria for select to authenticated using (public.es_admin());

-- Permisos básicos (las políticas de arriba deciden qué filas)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
grant execute on function public.puede_registrarse(text, text) to anon, authenticated;

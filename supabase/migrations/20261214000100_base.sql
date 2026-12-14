-- =============================================================================
-- 01 · Base: perfiles, roles, configuración y utilidades comunes
-- =============================================================================
-- Convenciones del esquema:
--   * Todo en español, snake_case.
--   * Dinero: numeric(10,2), montos finales cobrados (IVA incluido si aplica).
--   * Fechas: timestamptz. El "día de negocio" se calcula en America/El_Salvador.
--   * Valores tipo enum: text + CHECK (más fácil de extender que un enum de PG).
--   * Nada se borra: productos se archivan, ventas se anulan, el inventario es
--     un libro de movimientos de solo-agregar.
--   * Toda operación que toca stock o dinero es una función SQL transaccional.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Utilidades de fecha
-- -----------------------------------------------------------------------------

-- Día de negocio (fecha local de El Salvador) para un instante dado.
create or replace function public.dia_sv(p_instante timestamptz)
returns date
language sql
immutable
parallel safe
set search_path = ''
as $$
  -- El Salvador es UTC-6 todo el año (sin horario de verano), así que usar un
  -- desfase fijo es exacto y permite marcar la función como IMMUTABLE.
  select (p_instante at time zone 'UTC' - interval '6 hours')::date
$$;

comment on function public.dia_sv(timestamptz) is
  'Fecha local (America/El_Salvador, UTC-6 fijo) de un instante.';

create or replace function public.hoy_sv()
returns date
language sql
stable
set search_path = ''
as $$ select public.dia_sv(now()) $$;

-- Mantiene la columna actualizado_en.
create or replace function public.tg_actualizado_en()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Perfiles y roles
-- -----------------------------------------------------------------------------
-- Un usuario de auth.users solo tiene acceso al sistema si tiene un perfil
-- activo. El registro público está desactivado: los usuarios los crea el admin.

create table public.perfiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  nombre         text not null check (length(trim(nombre)) > 0),
  rol            text not null check (rol in ('duena', 'admin', 'empleada')),
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on table public.perfiles is
  'Personas que usan el panel. duena/admin gestionan todo; empleada (fase 4) solo vende.';

create trigger perfiles_actualizado_en
  before update on public.perfiles
  for each row execute function public.tg_actualizado_en();

-- Rol del usuario actual (null si no tiene perfil activo).
create or replace function public.rol_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.rol from public.perfiles p where p.id = auth.uid() and p.activo
$$;

-- ¿El usuario actual es parte del personal de la tienda?
create or replace function public.es_personal()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select public.rol_actual() is not null $$;

-- ¿El usuario actual puede gestionar catálogo, inventario y caja?
create or replace function public.es_gestor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select coalesce(public.rol_actual() in ('duena', 'admin'), false) $$;

-- ¿La llamada viene con la service key (scripts de servidor, respaldos)?
create or replace function public.es_servicio()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  ) = 'service_role'
$$;

-- Lanza error si quien llama no es personal (o servicio). Se usa al inicio de
-- cada función SECURITY DEFINER.
create or replace function public.exigir_personal()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (public.es_personal() or public.es_servicio()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.exigir_gestor()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not (public.es_gestor() or public.es_servicio()) then
    raise exception 'No autorizado: se requiere rol dueña o admin' using errcode = '42501';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Configuración (clave/valor)
-- -----------------------------------------------------------------------------

create table public.configuracion (
  clave          text primary key,
  valor          jsonb not null,
  descripcion    text,
  actualizado_en timestamptz not null default now()
);

create trigger configuracion_actualizado_en
  before update on public.configuracion
  for each row execute function public.tg_actualizado_en();

insert into public.configuracion (clave, valor, descripcion) values
  ('tienda_nombre',          '"Gery Collection"',            'Nombre comercial'),
  ('tienda_lema',            '"Elegancia en cada Detalle"',  'Lema de la marca'),
  ('tienda_whatsapp',        '"50379388098"',                'WhatsApp del negocio, formato internacional sin +'),
  ('tienda_instagram',       '"gerycollection.sv"',          'Usuario de Instagram/Facebook'),
  ('zona_horaria',           '"America/El_Salvador"',        'Zona horaria del negocio'),
  ('moneda',                 '"USD"',                        'Moneda'),
  ('stock_minimo_default',   '1',                            'Stock mínimo si ni el producto ni la categoría lo definen'),
  ('dias_producto_dormido',  '60',                           'Fase 3: días sin ventas para considerar un producto dormido'),
  ('horas_apartado',         '24',                           'Fase 2: horas que dura un apartado antes de vencer'),
  ('precios_incluyen_iva',   'true',                         'Los precios guardados son el precio final cobrado'),
  ('tasa_iva',               '0.13',                         'Tasa de IVA para cuando se separe (DTE, fase 4)'),
  ('es_contribuyente_iva',   'false',                        'Mientras sea false, iva_incluido se guarda en 0');

-- Lee un valor de configuración como texto.
create or replace function public.config_texto(p_clave text)
returns text
language sql
stable
security definer
set search_path = ''
as $$ select c.valor #>> '{}' from public.configuracion c where c.clave = p_clave $$;

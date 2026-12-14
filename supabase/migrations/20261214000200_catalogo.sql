-- =============================================================================
-- 02 · Catálogo: categorías, modelos, proveedores, productos y fotos
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Categorías: el prefijo del código ES la categoría (ARE-001 → ARE).
-- -----------------------------------------------------------------------------

create table public.categorias (
  prefijo            text primary key check (prefijo ~ '^[A-Z]{3}$'),
  nombre             text not null unique,
  es_joyeria         boolean not null default true,
  -- Valor por defecto de productos.es_grupal al crear un producto. La columna
  -- "Etiqueta" del .xlsx (Individual / Stand) manda sobre este valor.
  es_grupal_default  boolean not null default false,
  orden             integer not null default 0,
  activa             boolean not null default true
);

comment on column public.categorias.es_grupal_default is
  'true = se exhibe en stand (1 etiqueta grande con QR por código); false = etiqueta individual por pieza.';

insert into public.categorias (prefijo, nombre, es_joyeria, es_grupal_default, orden) values
  ('ARE', 'Aretes',              true,  false,  10),
  ('ANI', 'Anillos',             true,  true,   20),
  ('ARG', 'Argollas',            true,  true,   30),
  ('COL', 'Collares',            true,  true,   40),
  ('CAD', 'Cadenas',             true,  true,   50),
  ('BRA', 'Brazaletes',          true,  true,   60),
  ('PUL', 'Pulseras',            true,  true,   70),
  ('SET', 'Sets',                true,  false,  80),
  ('ROP', 'Ropa',                false, false,  90),
  ('CAR', 'Carteras',            false, false, 100),
  ('PER', 'Perfumes',            false, false, 110),
  ('ACC', 'Accesorios y otros',  false, true,  120);

-- -----------------------------------------------------------------------------
-- Modelos: agrupan códigos del mismo estilo (p. ej. colores) → variantes en web.
-- -----------------------------------------------------------------------------

create table public.modelos (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null unique check (length(trim(nombre)) > 0),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  categoria      text references public.categorias (prefijo),
  descripcion    text,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create trigger modelos_actualizado_en
  before update on public.modelos
  for each row execute function public.tg_actualizado_en();

-- -----------------------------------------------------------------------------
-- Proveedores
-- -----------------------------------------------------------------------------

create table public.proveedores (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null unique check (length(trim(nombre)) > 0),
  telefono       text,
  notas          text,
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create trigger proveedores_actualizado_en
  before update on public.proveedores
  for each row execute function public.tg_actualizado_en();

-- -----------------------------------------------------------------------------
-- Productos
-- -----------------------------------------------------------------------------
-- Un producto = un código. El stock NO es una columna: se calcula a partir de
-- movimientos_inventario (ver v_stock).

create table public.productos (
  id                    uuid primary key default gen_random_uuid(),
  codigo                text not null unique
                          check (codigo ~ '^[A-Z]{3}-[0-9]{3,4}(-[A-Z]{2,3})?$'),
  -- Derivados del código (ARE-003-VE → ARE / 3 / VE). La categoría sale del
  -- prefijo, así nunca puede contradecir al código.
  categoria             text not null
                          generated always as (split_part(codigo, '-', 1)) stored
                          references public.categorias (prefijo),
  numero                integer not null
                          generated always as (split_part(codigo, '-', 2)::integer) stored,
  sufijo                text
                          generated always as (nullif(split_part(codigo, '-', 3), '')) stored,

  nombre                text not null check (length(trim(nombre)) > 0),
  modelo_id             uuid references public.modelos (id),
  color                 text,
  -- true = "Stand": un código para una línea de piezas al mismo precio.
  -- Es por producto: si no se indica, toma categorias.es_grupal_default
  -- (trigger productos_reglas); la columna "Etiqueta" del .xlsx manda.
  es_grupal             boolean not null,
  origen                text check (origen in ('hecha_a_mano', 'comprada')),
  proveedor_id          uuid references public.proveedores (id),
  material              text,
  tipo_piedra           text not null default 'ninguna'
                          check (tipo_piedra in ('ninguna', 'circonia', 'natural')),
  piedra_nombre         text,

  precio_venta          numeric(10,2) not null check (precio_venta >= 0),
  costo_unitario        numeric(10,2) check (costo_unitario >= 0),
  -- Alerta de stock bajo cuando el disponible baja de este número.
  stock_minimo          integer not null default 1 check (stock_minimo >= 0),

  descripcion           text,
  descripcion_borrador  text,
  descripcion_estado    text not null default 'vacia'
                          check (descripcion_estado in ('vacia', 'borrador', 'aprobada')),

  estado                text not null default 'activo'
                          check (estado in ('activo', 'archivado')),
  fecha_ingreso         date,
  notas                 text,

  creado_en             timestamptz not null default now(),
  creado_por            uuid default auth.uid() references auth.users (id) on delete set null,
  actualizado_en        timestamptz not null default now(),
  archivado_en          timestamptz
);

comment on column public.productos.piedra_nombre is
  'Opcional: ojo de tigre, aventurina… tipo_piedra puede ser natural sin nombre conocido.';

comment on column public.productos.es_grupal is
  'Stand: una sola etiqueta grande con QR para el exhibidor; las entradas no generan etiquetas por pieza.';
comment on column public.productos.costo_unitario is
  'Costo vigente (el de la última entrada). El historial vive en movimientos_inventario.costo_unitario.';
comment on column public.productos.descripcion_borrador is
  'Texto propuesto por IA; solo pasa a descripcion cuando la dueña lo aprueba.';

create index productos_categoria_numero_idx on public.productos (categoria, numero);
create index productos_modelo_idx on public.productos (modelo_id);
create index productos_nombre_busqueda_idx on public.productos using gin (to_tsvector('spanish', nombre));

create trigger productos_actualizado_en
  before update on public.productos
  for each row execute function public.tg_actualizado_en();

-- Reglas de integridad que un CHECK no puede expresar.
create or replace function public.tg_productos_reglas()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Stand o individual: si no se indica, el default de la categoría.
  if new.es_grupal is null then
    select c.es_grupal_default into new.es_grupal
    from public.categorias c
    where c.prefijo = split_part(new.codigo, '-', 1);
    new.es_grupal := coalesce(new.es_grupal, false);
  end if;

  if tg_op = 'UPDATE' and new.codigo <> old.codigo then
    -- Un código ya impreso en etiquetas o usado en ventas no puede cambiar.
    if exists (select 1 from public.movimientos_inventario m where m.producto_id = old.id) then
      raise exception 'El código % ya tiene movimientos y no se puede cambiar', old.codigo
        using errcode = '23514';
    end if;
  end if;

  if new.estado = 'archivado' and (tg_op = 'INSERT' or old.estado <> 'archivado') then
    new.archivado_en := now();
  elsif new.estado = 'activo' then
    new.archivado_en := null;
  end if;

  return new;
end;
$$;

create trigger productos_reglas
  before insert or update on public.productos
  for each row execute function public.tg_productos_reglas();

-- Siguiente código libre de una categoría. Ignora sufijos de color y cuenta
-- productos archivados, así un número nunca se reutiliza.
create or replace function public.siguiente_codigo(p_prefijo text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_prefijo text := upper(trim(p_prefijo));
  v_siguiente integer;
begin
  perform public.exigir_personal();

  if not exists (select 1 from public.categorias c where c.prefijo = v_prefijo) then
    raise exception 'Categoría desconocida: %', p_prefijo using errcode = '22023';
  end if;

  select coalesce(max(p.numero), 0) + 1 into v_siguiente
  from public.productos p
  where p.categoria = v_prefijo;

  if v_siguiente > 9999 then
    raise exception 'La categoría % no tiene más códigos libres', v_prefijo;
  end if;

  return v_prefijo || '-' || lpad(v_siguiente::text, greatest(3, length(v_siguiente::text)), '0');
end;
$$;

-- -----------------------------------------------------------------------------
-- Fotos de productos
-- -----------------------------------------------------------------------------
-- La publicación en la web es por foto: las fotos con cartón de otra marca se
-- guardan (sirven para describir la pieza) pero publica = false.

create table public.producto_fotos (
  id           uuid primary key default gen_random_uuid(),
  producto_id  uuid not null references public.productos (id) on delete cascade,
  ruta         text not null unique,        -- original en el bucket privado "productos"
  orden        integer not null default 0,  -- 0 = foto principal
  publica      boolean not null default false,
  -- Copia optimizada en el bucket público "catalogo" (fase 2). Solo existe
  -- mientras publica = true; la app la crea/borra al cambiar publica.
  ruta_catalogo text unique,
  origen       text not null default 'manual' check (origen in ('manual', 'whatsapp', 'importacion')),
  ancho        integer,
  alto         integer,
  creado_en    timestamptz not null default now()
);

comment on column public.producto_fotos.publica is
  'Solo las fotos públicas salen en el catálogo web. Default false: publicar es una decisión explícita.';

create index producto_fotos_producto_idx on public.producto_fotos (producto_id, orden);

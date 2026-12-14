-- =============================================================================
-- 12 · Fase 2: catálogo público y apartados
-- =============================================================================
--  * Apartado = reserva, NO es movimiento de inventario: la pieza sigue en la
--    vitrina. Reserva al instante por configuracion.horas_apartado (24 h).
--    Estados: pendiente (vence solo) → confirmado (la dueña habló con la
--    clienta; no vence) → vendido | liberado. "Vencido" no se guarda: es un
--    pendiente con expira_en pasado, y deja de reservar en ese instante.
--  * v_stock.reservado = piezas en apartados vigentes; disponible = físico −
--    reservado. El POS sigue vendiendo por stock físico (avisa si no alcanza).
--  * El visitante (anon) NO lee tablas: solo llama funciones SECURITY DEFINER
--    que devuelven lo publicable (nada de costos, proveedores ni notas).
--  * Contra bromas: nombre y WhatsApp, máx. 3 piezas, 1 apartado vigente por
--    número, 3 por hora por conexión y 40 por hora en total.
-- =============================================================================

create table public.apartados (
  id             uuid primary key default gen_random_uuid(),
  numero         bigint generated always as identity unique,
  nombre         text not null check (length(nombre) between 2 and 60),
  whatsapp       text not null check (whatsapp ~ '^\d{10,15}$'),
  nota           text check (length(nota) <= 300),
  estado         text not null default 'pendiente'
                   check (estado in ('pendiente', 'confirmado', 'vendido', 'liberado')),
  expira_en      timestamptz not null,
  creado_en      timestamptz not null default now(),
  confirmado_en  timestamptz,
  confirmado_por uuid references public.perfiles (id),
  cerrado_en     timestamptz,
  cerrado_por    uuid references public.perfiles (id),
  motivo         text,
  venta_id       uuid references public.ventas (id),
  -- Hash de la IP (no la IP): solo para el límite por hora.
  origen_hash    text
);

create index apartados_estado_idx on public.apartados (estado, expira_en);
create index apartados_whatsapp_idx on public.apartados (whatsapp);
create index apartados_creado_idx on public.apartados (creado_en);

create table public.apartado_items (
  id           bigint generated always as identity primary key,
  apartado_id  uuid not null references public.apartados (id) on delete cascade,
  producto_id  uuid not null references public.productos (id),
  codigo       text not null,
  nombre       text not null,
  precio       numeric(10,2) not null,
  cantidad     integer not null check (cantidad > 0)
);

create index apartado_items_producto_idx on public.apartado_items (producto_id);
create index apartado_items_apartado_idx on public.apartado_items (apartado_id);

alter table public.ventas
  add constraint ventas_apartado_fk foreign key (apartado_id) references public.apartados (id);

-- Vigente = reserva stock ahora.
create or replace function public.apartado_vigente(p_estado text, p_expira timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$ select p_estado = 'confirmado' or (p_estado = 'pendiente' and p_expira > now()) $$;

-- -----------------------------------------------------------------------------
-- Stock con reservas (mismas columnas: las vistas que dependen no cambian).
-- -----------------------------------------------------------------------------
create or replace view public.v_stock
with (security_invoker = true) as
select
  p.id                                         as producto_id,
  coalesce(m.fisico, 0)::integer               as stock_fisico,
  coalesce(r.reservado, 0)::integer            as reservado,
  (coalesce(m.fisico, 0) - coalesce(r.reservado, 0))::integer as disponible
from public.productos p
left join (
  select producto_id, sum(cantidad) as fisico
  from public.movimientos_inventario
  group by producto_id
) m on m.producto_id = p.id
left join (
  select ai.producto_id, sum(ai.cantidad) as reservado
  from public.apartado_items ai
  join public.apartados a on a.id = ai.apartado_id
  where public.apartado_vigente(a.estado, a.expira_en)
  group by ai.producto_id
) r on r.producto_id = p.id;

-- -----------------------------------------------------------------------------
-- Catálogo público (solo lectura, sin datos internos)
-- -----------------------------------------------------------------------------

-- Datos de la tienda para la web.
create or replace function public.catalogo_tienda()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nombre',         public.config_texto('tienda_nombre'),
    'lema',           public.config_texto('tienda_lema'),
    'whatsapp',       public.config_texto('tienda_whatsapp'),
    'instagram',      public.config_texto('tienda_instagram'),
    'horas_apartado', coalesce(public.config_texto('horas_apartado')::integer, 24),
    'categorias', (
      select coalesce(jsonb_agg(jsonb_build_object('prefijo', c.prefijo, 'nombre', c.nombre) order by c.orden), '[]')
      from public.categorias c where c.activa
    )
  )
$$;

-- Productos publicables: activos, con stock disponible y al menos una foto
-- pública ya copiada al bucket "catalogo". disponible se limita a 10 (la web
-- solo necesita saber "quedan pocas").
create or replace function public.catalogo_productos()
returns table (
  codigo         text,
  nombre         text,
  descripcion    text,
  categoria      text,
  categoria_nombre text,
  modelo         text,
  modelo_slug    text,
  color          text,
  precio         numeric,
  tipo_piedra    text,
  piedra_nombre  text,
  hecha_a_mano   boolean,
  material       text,
  es_grupal      boolean,
  disponible     integer,
  fotos          text[],
  ingreso        date
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.codigo, p.nombre,
    case when p.descripcion_estado = 'aprobada' then p.descripcion end,
    p.categoria, c.nombre,
    mo.nombre, mo.slug, p.color, p.precio_venta,
    p.tipo_piedra, p.piedra_nombre, coalesce(p.origen = 'hecha_a_mano', false),
    p.material, p.es_grupal,
    least(s.disponible, 10),
    f.fotos,
    coalesce(p.fecha_ingreso, p.creado_en::date)
  from public.productos p
  join public.categorias c on c.prefijo = p.categoria
  join public.v_stock s on s.producto_id = p.id
  left join public.modelos mo on mo.id = p.modelo_id
  join lateral (
    select array_agg(pf.ruta_catalogo order by pf.orden, pf.creado_en) as fotos
    from public.producto_fotos pf
    where pf.producto_id = p.id and pf.publica and pf.ruta_catalogo is not null
  ) f on f.fotos is not null
  where p.estado = 'activo' and s.disponible > 0
$$;

-- Un producto por código (para /p/CODIGO y el QR): sale aunque esté agotado
-- (la página dice "Agotado" y muestra las variantes). Null si no existe, está
-- archivado o no tiene fotos públicas.
create or replace function public.catalogo_producto(p_codigo text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select p.*, c.nombre as categoria_nombre, mo.nombre as modelo_nombre, mo.slug as modelo_slug,
           s.disponible,
           (select array_agg(pf.ruta_catalogo order by pf.orden, pf.creado_en)
              from public.producto_fotos pf
             where pf.producto_id = p.id and pf.publica and pf.ruta_catalogo is not null) as fotos
    from public.productos p
    join public.categorias c on c.prefijo = p.categoria
    join public.v_stock s on s.producto_id = p.id
    left join public.modelos mo on mo.id = p.modelo_id
    where p.codigo = upper(trim(p_codigo)) and p.estado = 'activo'
  )
  select jsonb_build_object(
    'codigo', b.codigo, 'nombre', b.nombre,
    'descripcion', case when b.descripcion_estado = 'aprobada' then b.descripcion end,
    'categoria', b.categoria, 'categoria_nombre', b.categoria_nombre,
    'modelo', b.modelo_nombre, 'modelo_slug', b.modelo_slug, 'color', b.color,
    'precio', b.precio_venta, 'tipo_piedra', b.tipo_piedra, 'piedra_nombre', b.piedra_nombre,
    'hecha_a_mano', coalesce(b.origen = 'hecha_a_mano', false), 'material', b.material,
    'es_grupal', b.es_grupal, 'disponible', greatest(least(b.disponible, 10), 0), 'fotos', b.fotos,
    'variantes', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'codigo', v.codigo, 'color', v.color, 'precio', v.precio_venta,
               'disponible', greatest(least(vs.disponible, 10), 0), 'foto', vf.foto
             ) order by v.codigo), '[]')
      from public.productos v
      join public.v_stock vs on vs.producto_id = v.id
      join lateral (
        select pf.ruta_catalogo as foto from public.producto_fotos pf
        where pf.producto_id = v.id and pf.publica and pf.ruta_catalogo is not null
        order by pf.orden, pf.creado_en limit 1
      ) vf on true
      where b.modelo_id is not null and v.modelo_id = b.modelo_id and v.estado = 'activo'
    )
  )
  from base b
  where b.fotos is not null
$$;

-- -----------------------------------------------------------------------------
-- Apartar desde la web
-- -----------------------------------------------------------------------------
create or replace function public.crear_apartado(
  p_nombre   text,
  p_whatsapp text,
  p_items    jsonb,
  p_nota     text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nombre   text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
  v_whatsapp text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_hash     text;
  v_horas    integer := coalesce(public.config_texto('horas_apartado')::integer, 24);
  v_previo   bigint;
  v_id       uuid;
  v_numero   bigint;
  v_expira   timestamptz;
  v_total    numeric(10,2) := 0;
  v_piezas   integer := 0;
  r          record;
  v_producto public.productos;
  v_disp     integer;
begin
  if length(v_nombre) < 2 or length(v_nombre) > 60 then
    raise exception 'Escribe tu nombre.' using errcode = '22023';
  end if;
  if length(v_whatsapp) = 8 then
    v_whatsapp := '503' || v_whatsapp;      -- número de El Salvador sin prefijo
  end if;
  if v_whatsapp !~ '^\d{10,15}$' then
    raise exception 'Revisa tu número de WhatsApp (8 dígitos).' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'No hay piezas para apartar.' using errcode = '22023';
  end if;
  if length(coalesce(p_nota, '')) > 300 then
    raise exception 'La nota es muy larga.' using errcode = '22023';
  end if;

  -- Límites contra abuso.
  v_hash := md5(coalesce(split_part(
    coalesce(current_setting('request.headers', true), '{}')::jsonb ->> 'x-forwarded-for', ',', 1), '') || 'gery');
  if (select count(*) from public.apartados where creado_en > now() - interval '1 hour') >= 40 then
    raise exception 'Hay muchas solicitudes ahora mismo. Intenta en un rato o escríbenos por WhatsApp.' using errcode = '22023';
  end if;
  if (select count(*) from public.apartados where origen_hash = v_hash and creado_en > now() - interval '1 hour') >= 3 then
    raise exception 'Ya hiciste varios apartados. Escríbenos por WhatsApp para cualquier cambio.' using errcode = '22023';
  end if;
  select a.numero into v_previo
  from public.apartados a
  where a.whatsapp = v_whatsapp and public.apartado_vigente(a.estado, a.expira_en)
  limit 1;
  if v_previo is not null then
    raise exception 'Ya tienes un apartado activo (#%). Escríbenos por WhatsApp si quieres cambiarlo.', v_previo using errcode = '22023';
  end if;

  v_expira := now() + make_interval(hours => v_horas);
  insert into public.apartados (nombre, whatsapp, nota, expira_en, origen_hash)
  values (v_nombre, v_whatsapp, nullif(trim(p_nota), ''), v_expira, v_hash)
  returning id, numero into v_id, v_numero;

  -- Bloquear productos en orden fijo y comprobar lo disponible (descontando
  -- otros apartados vigentes) dentro de la misma transacción.
  for r in
    select upper(trim(e ->> 'codigo')) as codigo, sum((e ->> 'cantidad')::integer)::integer as cantidad
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1
  loop
    if r.codigo is null or r.cantidad is null or r.cantidad <= 0 then
      raise exception 'Pieza inválida.' using errcode = '22023';
    end if;
    v_piezas := v_piezas + r.cantidad;
    if v_piezas > 3 then
      raise exception 'Se pueden apartar hasta 3 piezas. Para más, escríbenos por WhatsApp.' using errcode = '22023';
    end if;

    select * into v_producto from public.productos p
    where p.codigo = r.codigo and p.estado = 'activo'
    for update;
    if not found or not exists (
      select 1 from public.producto_fotos pf
      where pf.producto_id = v_producto.id and pf.publica and pf.ruta_catalogo is not null
    ) then
      raise exception 'El producto % no está disponible.', r.codigo using errcode = '22023';
    end if;

    select s.disponible into v_disp from public.v_stock s where s.producto_id = v_producto.id;
    if v_disp < r.cantidad then
      raise exception '% ya no está disponible%.', v_producto.nombre,
        case when v_disp > 0 then format(' (quedan %s)', v_disp) else '' end
        using errcode = '22023';
    end if;

    insert into public.apartado_items (apartado_id, producto_id, codigo, nombre, precio, cantidad)
    values (v_id, v_producto.id, v_producto.codigo, v_producto.nombre, v_producto.precio_venta, r.cantidad);
    v_total := v_total + v_producto.precio_venta * r.cantidad;
  end loop;

  return jsonb_build_object(
    'numero', v_numero, 'expira_en', v_expira, 'total', v_total, 'piezas', v_piezas,
    'whatsapp_tienda', public.config_texto('tienda_whatsapp'));
end;
$$;

-- -----------------------------------------------------------------------------
-- Panel: confirmar, liberar y vender lo apartado
-- -----------------------------------------------------------------------------
create or replace function public.confirmar_apartado(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ap public.apartados;
  r    record;
  v_disp integer;
begin
  perform public.exigir_personal();
  select * into v_ap from public.apartados where id = p_id for update;
  if not found then
    raise exception 'No existe el apartado' using errcode = '22023';
  end if;
  if v_ap.estado <> 'pendiente' then
    raise exception 'El apartado ya está %', v_ap.estado using errcode = '22023';
  end if;

  -- Si ya venció, ya no reserva: hay que ver que las piezas sigan libres.
  if v_ap.expira_en <= now() then
    for r in select ai.* from public.apartado_items ai where ai.apartado_id = p_id order by ai.producto_id loop
      perform 1 from public.productos where id = r.producto_id for update;
      select s.disponible into v_disp from public.v_stock s where s.producto_id = r.producto_id;
      if v_disp < r.cantidad then
        raise exception '% ya no está disponible (quedan %)', r.codigo, greatest(v_disp, 0) using errcode = '22023';
      end if;
    end loop;
  end if;

  update public.apartados
  set estado = 'confirmado', confirmado_en = now(), confirmado_por = auth.uid()
  where id = p_id;
end;
$$;

create or replace function public.liberar_apartado(p_id uuid, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_personal();
  update public.apartados
  set estado = 'liberado', cerrado_en = now(), cerrado_por = auth.uid(), motivo = nullif(trim(p_motivo), '')
  where id = p_id and estado in ('pendiente', 'confirmado');
  if not found then
    raise exception 'El apartado ya estaba cerrado' using errcode = '22023';
  end if;
end;
$$;

-- Cobra el apartado como una venta normal (mismos precios vigentes, descuento
-- y método) y lo cierra. Idempotente por p_venta_id, igual que registrar_venta.
create or replace function public.vender_apartado(
  p_apartado_id     uuid,
  p_venta_id        uuid,
  p_metodo_pago     text,
  p_descuento_tipo  text    default null,
  p_descuento_valor numeric default 0,
  p_nota            text    default null,
  p_monto_recibido  numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ap    public.apartados;
  v_items jsonb;
  v_res   jsonb;
begin
  perform public.exigir_personal();
  select * into v_ap from public.apartados where id = p_apartado_id for update;
  if not found then
    raise exception 'No existe el apartado' using errcode = '22023';
  end if;
  if v_ap.estado = 'vendido' and v_ap.venta_id = p_venta_id then
    return public.venta_resumen(p_venta_id) || jsonb_build_object('repetida', true, 'advertencias', '[]'::jsonb);
  end if;
  if v_ap.estado not in ('pendiente', 'confirmado') then
    raise exception 'El apartado ya está %', v_ap.estado using errcode = '22023';
  end if;

  select jsonb_agg(jsonb_build_object('producto_id', ai.producto_id, 'cantidad', ai.cantidad))
  into v_items
  from public.apartado_items ai where ai.apartado_id = p_apartado_id;

  v_res := public.registrar_venta(
    p_venta_id, v_items, p_metodo_pago, 'web', p_descuento_tipo, p_descuento_valor,
    coalesce(nullif(trim(p_nota), ''), format('Apartado #%s · %s', v_ap.numero, v_ap.nombre)),
    p_monto_recibido);

  update public.ventas set origen = 'apartado', apartado_id = p_apartado_id where id = p_venta_id;
  update public.apartados
  set estado = 'vendido', venta_id = p_venta_id, cerrado_en = now(), cerrado_por = auth.uid()
  where id = p_apartado_id;

  return v_res;
end;
$$;

-- -----------------------------------------------------------------------------
-- Permisos
-- -----------------------------------------------------------------------------
alter table public.apartados      enable row level security;
alter table public.apartado_items enable row level security;

revoke all on public.apartados, public.apartado_items from anon, authenticated;
grant select on public.apartados, public.apartado_items to authenticated;

create policy apartados_ver on public.apartados
  for select to authenticated using (public.es_personal());
create policy apartado_items_ver on public.apartado_items
  for select to authenticated using (public.es_personal());

revoke execute on function
  public.apartado_vigente(text, timestamptz),
  public.catalogo_tienda(), public.catalogo_productos(), public.catalogo_producto(text),
  public.crear_apartado(text, text, jsonb, text),
  public.confirmar_apartado(uuid), public.liberar_apartado(uuid, text),
  public.vender_apartado(uuid, uuid, text, text, numeric, text, numeric)
  from public, anon;

-- Lo único que puede usar un visitante sin sesión:
grant execute on function
  public.catalogo_tienda(), public.catalogo_productos(), public.catalogo_producto(text),
  public.crear_apartado(text, text, jsonb, text)
  to anon;

grant execute on function
  public.apartado_vigente(text, timestamptz),
  public.catalogo_tienda(), public.catalogo_productos(), public.catalogo_producto(text),
  public.crear_apartado(text, text, jsonb, text),
  public.confirmar_apartado(uuid), public.liberar_apartado(uuid, text),
  public.vender_apartado(uuid, uuid, text, text, numeric, text, numeric)
  to authenticated, service_role;

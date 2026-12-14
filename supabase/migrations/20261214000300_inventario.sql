-- =============================================================================
-- 03 · Inventario: libro de movimientos (solo-agregar) y vistas de stock
-- =============================================================================
-- stock físico de un producto = SUM(cantidad) de sus movimientos.
-- Nadie edita un número de stock: se registra un movimiento.
-- Los apartados (fase 2) NO son movimientos: la pieza sigue en la vitrina;
-- solo restan del stock *disponible* (ver v_stock.reservado).

create table public.movimientos_inventario (
  id                     bigint generated always as identity primary key,
  producto_id            uuid not null references public.productos (id),
  tipo                   text not null check (tipo in (
                           'carga_inicial',  -- stock inicial al importar el .xlsx
                           'entrada',        -- mercadería nueva o reposición
                           'venta',          -- salida por venta (negativo)
                           'devolucion',     -- la clienta devuelve una pieza
                           'ajuste',         -- conteo, rotura, pérdida, regalo… (con motivo)
                           'anulacion'       -- reversa de una venta anulada
                         )),
  cantidad               integer not null check (cantidad <> 0),
  costo_unitario         numeric(10,2) check (costo_unitario >= 0),
  motivo                 text,
  venta_id               uuid,  -- FK en la migración de ventas
  importacion_id         uuid,  -- FK en la migración de importaciones
  -- Momento del hecho (para ventas históricas importadas difiere de creado_en).
  fecha                  timestamptz not null default now(),
  -- Solo para entradas de productos individuales: cuándo se imprimieron sus
  -- etiquetas. null = pendiente de imprimir.
  etiquetas_impresas_en  timestamptz,
  usuario_id             uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en              timestamptz not null default now(),

  constraint signo_segun_tipo check (
       (tipo in ('carga_inicial', 'entrada', 'devolucion', 'anulacion') and cantidad > 0)
    or (tipo = 'venta' and cantidad < 0)
    or  tipo = 'ajuste'
  ),
  constraint ajuste_con_motivo check (
    tipo <> 'ajuste' or length(trim(coalesce(motivo, ''))) > 0
  ),
  constraint venta_ligada check (
    tipo not in ('venta', 'anulacion') or venta_id is not null
  )
);

create index movimientos_producto_idx on public.movimientos_inventario (producto_id, fecha);
create index movimientos_venta_idx on public.movimientos_inventario (venta_id) where venta_id is not null;
create index movimientos_etiquetas_pendientes_idx on public.movimientos_inventario (producto_id)
  where tipo = 'entrada' and etiquetas_impresas_en is null;

-- Solo-agregar: no se borra nada y solo se puede marcar etiquetas_impresas_en.
create or replace function public.tg_movimientos_solo_agregar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Los movimientos de inventario no se borran; registra un ajuste'
      using errcode = '42501';
  end if;

  if (new.producto_id, new.tipo, new.cantidad, new.costo_unitario, new.motivo,
      new.venta_id, new.importacion_id, new.fecha, new.usuario_id, new.creado_en)
     is distinct from
     (old.producto_id, old.tipo, old.cantidad, old.costo_unitario, old.motivo,
      old.venta_id, old.importacion_id, old.fecha, old.usuario_id, old.creado_en)
  then
    raise exception 'Los movimientos de inventario no se editan; registra un ajuste'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger movimientos_solo_agregar
  before update or delete on public.movimientos_inventario
  for each row execute function public.tg_movimientos_solo_agregar();

-- -----------------------------------------------------------------------------
-- Vistas
-- -----------------------------------------------------------------------------

create view public.v_stock
with (security_invoker = true) as
select
  p.id                                   as producto_id,
  coalesce(sum(m.cantidad), 0)::integer  as stock_fisico,
  0::integer                             as reservado,   -- fase 2: apartados activos
  coalesce(sum(m.cantidad), 0)::integer  as disponible   -- fase 2: físico - reservado
from public.productos p
left join public.movimientos_inventario m on m.producto_id = p.id
group by p.id;

comment on view public.v_stock is
  'Stock por producto. disponible = físico - reservado (apartados, fase 2).';

-- Vista principal para el panel: producto + stock + fotos + alertas + valor.
create view public.v_productos
with (security_invoker = true) as
select
  p.*,
  c.nombre                                         as categoria_nombre,
  mo.nombre                                        as modelo_nombre,
  pr.nombre                                        as proveedor_nombre,
  s.stock_fisico,
  s.reservado,
  s.disponible,
  -- Alerta cuando el disponible baja del mínimo del producto (default 1 →
  -- avisa al agotarse).
  (p.estado = 'activo' and s.disponible < p.stock_minimo) as stock_bajo,
  (s.stock_fisico < 0)                             as stock_negativo,
  f.fotos_total,
  f.fotos_publicas,
  f.foto_principal,
  -- Regla de publicación web: activo + con stock + al menos 1 foto pública.
  (p.estado = 'activo' and s.disponible > 0 and f.fotos_publicas > 0)
                                                   as visible_web,
  greatest(s.stock_fisico, 0) * coalesce(p.costo_unitario, 0) as valor_costo,
  greatest(s.stock_fisico, 0) * p.precio_venta     as valor_venta,
  case when p.precio_venta > 0 and p.costo_unitario is not null
       then round((p.precio_venta - p.costo_unitario) / p.precio_venta * 100, 1)
  end                                              as margen_pct
from public.productos p
join public.categorias c on c.prefijo = p.categoria
join public.v_stock s on s.producto_id = p.id
left join public.modelos mo on mo.id = p.modelo_id
left join public.proveedores pr on pr.id = p.proveedor_id
left join lateral (
  select
    count(*)::integer                              as fotos_total,
    count(*) filter (where pf.publica)::integer    as fotos_publicas,
    (array_agg(pf.ruta order by pf.orden, pf.creado_en))[1] as foto_principal
  from public.producto_fotos pf
  where pf.producto_id = p.id
) f on true;

-- Valor del inventario (solo stock positivo de productos activos).
create view public.v_valor_inventario
with (security_invoker = true) as
select
  count(*) filter (where stock_fisico > 0)::integer   as productos_con_stock,
  coalesce(sum(greatest(stock_fisico, 0)), 0)::integer as piezas,
  coalesce(sum(valor_costo), 0)::numeric(12,2)        as valor_costo,
  coalesce(sum(valor_venta), 0)::numeric(12,2)        as valor_venta
from public.v_productos
where estado = 'activo';

-- Etiquetas individuales pendientes: piezas de entradas aún sin etiquetar.
-- Los productos de stand (es_grupal) no generan etiquetas por entrada.
create view public.v_etiquetas_pendientes
with (security_invoker = true) as
select
  p.id      as producto_id,
  p.codigo,
  p.nombre,
  p.precio_venta,
  sum(m.cantidad)::integer as piezas_pendientes
from public.movimientos_inventario m
join public.productos p on p.id = m.producto_id
where m.tipo = 'entrada'
  and m.etiquetas_impresas_en is null
  and not p.es_grupal
  and p.estado = 'activo'
group by p.id, p.codigo, p.nombre, p.precio_venta;

-- Modo "todo el stock": stand → 1 etiqueta grande con QR por código;
-- individual → 1 etiqueta por pieza en stock.
create view public.v_etiquetas_todo_stock
with (security_invoker = true) as
select
  p.id        as producto_id,
  p.codigo,
  p.nombre,
  p.precio_venta,
  p.es_grupal,
  case when p.es_grupal then 'stand' else 'individual' end as formato,
  case when p.es_grupal then 1 else s.stock_fisico end      as etiquetas
from public.productos p
join public.v_stock s on s.producto_id = p.id
where p.estado = 'activo'
  and s.stock_fisico > 0;

-- Fotos cuya copia pública no coincide con `publica` (la app las corrige;
-- sirve para reintentar si una sincronización con Storage falló).
create view public.v_fotos_por_sincronizar
with (security_invoker = true) as
select
  pf.*,
  case when pf.publica then 'publicar' else 'despublicar' end as accion
from public.producto_fotos pf
where (pf.publica and pf.ruta_catalogo is null)
   or (not pf.publica and pf.ruta_catalogo is not null);

-- -----------------------------------------------------------------------------
-- Funciones (toda escritura de inventario pasa por aquí)
-- -----------------------------------------------------------------------------

create or replace function public.stock_fisico(p_producto_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(m.cantidad), 0)::integer
  from public.movimientos_inventario m
  where m.producto_id = p_producto_id
$$;

-- Entrada de mercadería (uno o varios productos).
-- p_items: [{"producto_id": uuid, "cantidad": int, "costo_unitario": num?}]
-- Si viene costo_unitario, pasa a ser el costo vigente del producto.
create or replace function public.registrar_entrada(
  p_items jsonb,
  p_nota  text default null,
  p_fecha timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item     jsonb;
  v_producto uuid;
  v_cantidad integer;
  v_costo    numeric(10,2);
  v_total    integer := 0;
begin
  perform public.exigir_gestor();

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La entrada no tiene productos' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_producto := (v_item ->> 'producto_id')::uuid;
    v_cantidad := (v_item ->> 'cantidad')::integer;
    v_costo    := nullif(v_item ->> 'costo_unitario', '')::numeric(10,2);

    if v_cantidad is null or v_cantidad <= 0 then
      raise exception 'Cantidad inválida en la entrada' using errcode = '22023';
    end if;
    if not exists (select 1 from public.productos p where p.id = v_producto) then
      raise exception 'Producto no encontrado: %', v_producto using errcode = '22023';
    end if;

    insert into public.movimientos_inventario (producto_id, tipo, cantidad, costo_unitario, motivo, fecha)
    values (v_producto, 'entrada', v_cantidad, v_costo, p_nota, p_fecha);

    if v_costo is not null then
      update public.productos set costo_unitario = v_costo where id = v_producto;
    end if;

    v_total := v_total + v_cantidad;
  end loop;

  return v_total;
end;
$$;

-- Ajuste manual con motivo obligatorio. p_delta puede ser positivo o negativo.
create or replace function public.ajustar_stock(
  p_producto_id uuid,
  p_delta       integer,
  p_motivo      text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform public.exigir_gestor();

  if p_delta is null or p_delta = 0 then
    raise exception 'El ajuste debe ser distinto de cero' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'El ajuste necesita un motivo' using errcode = '22023';
  end if;

  insert into public.movimientos_inventario (producto_id, tipo, cantidad, motivo)
  values (p_producto_id, 'ajuste', p_delta, trim(p_motivo))
  returning id into v_id;

  return v_id;
end;
$$;

-- Marca como impresas las etiquetas pendientes de los productos indicados.
create or replace function public.marcar_etiquetas_impresas(p_producto_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_filas integer;
begin
  perform public.exigir_personal();

  update public.movimientos_inventario m
     set etiquetas_impresas_en = now()
   where m.producto_id = any (p_producto_ids)
     and m.tipo = 'entrada'
     and m.etiquetas_impresas_en is null;

  get diagnostics v_filas = row_count;
  return v_filas;
end;
$$;

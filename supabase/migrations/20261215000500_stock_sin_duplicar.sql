-- =============================================================================
-- 16 · Entradas y ajustes que no se duplican al reintentar
-- =============================================================================
-- Igual que las ventas: la app manda un id por operación. Si la respuesta se
-- perdió por mala conexión y se reintenta, la base reconoce el id y no vuelve a
-- sumar ni a restar. "Contar" manda el total contado y la diferencia se calcula
-- aquí, con el stock de ese momento (no con el que se veía al abrir la ficha).

alter table public.movimientos_inventario add column operacion_id uuid;
comment on column public.movimientos_inventario.operacion_id is
  'Id que manda la app por cada entrada o ajuste; evita duplicarlos al reintentar.';
create index movimientos_operacion_idx on public.movimientos_inventario (operacion_id)
  where operacion_id is not null;

create or replace function public.tg_movimientos_solo_agregar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.venta_id is null
       and current_setting('gery.eliminando_producto', true) = old.producto_id::text then
      return old;
    end if;
    raise exception 'Los movimientos de inventario no se borran; registra un ajuste'
      using errcode = '42501';
  end if;

  if (new.producto_id, new.tipo, new.cantidad, new.costo_unitario, new.motivo,
      new.venta_id, new.importacion_id, new.fecha, new.usuario_id, new.creado_en, new.operacion_id)
     is distinct from
     (old.producto_id, old.tipo, old.cantidad, old.costo_unitario, old.motivo,
      old.venta_id, old.importacion_id, old.fecha, old.usuario_id, old.creado_en, old.operacion_id)
  then
    raise exception 'Los movimientos de inventario no se editan; registra un ajuste'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ¿Ya se guardó esta operación? Espera a que termine otra con el mismo id, así
-- dos envíos simultáneos tampoco se duplican.
create function public.operacion_repetida(p_operacion_id uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if p_operacion_id is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_operacion_id::text, 0));
  return exists (select 1 from public.movimientos_inventario m where m.operacion_id = p_operacion_id);
end;
$$;

-- Se borran y se crean de nuevo (un parámetro más crearía otra versión y la API
-- no sabría cuál llamar). Sin p_operacion_id funcionan como antes.
drop function public.registrar_entrada(jsonb, text, timestamptz);
create function public.registrar_entrada(
  p_items        jsonb,
  p_nota         text default null,
  p_fecha        timestamptz default now(),
  p_operacion_id uuid default null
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

  if public.operacion_repetida(p_operacion_id) then
    select coalesce(sum(m.cantidad), 0)::integer into v_total
    from public.movimientos_inventario m where m.operacion_id = p_operacion_id;
    return v_total;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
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

    insert into public.movimientos_inventario (producto_id, tipo, cantidad, costo_unitario, motivo, fecha, operacion_id)
    values (v_producto, 'entrada', v_cantidad, v_costo, p_nota, p_fecha, p_operacion_id);

    if v_costo is not null then
      update public.productos set costo_unitario = v_costo where id = v_producto;
    end if;

    v_total := v_total + v_cantidad;
  end loop;

  return v_total;
end;
$$;

-- Sumar o quitar piezas con motivo obligatorio.
drop function public.ajustar_stock(uuid, integer, text);
create function public.ajustar_stock(
  p_producto_id  uuid,
  p_delta        integer,
  p_motivo       text,
  p_operacion_id uuid default null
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

  if public.operacion_repetida(p_operacion_id) then
    select m.id into v_id from public.movimientos_inventario m where m.operacion_id = p_operacion_id limit 1;
    return v_id;
  end if;

  if p_delta is null or p_delta = 0 then
    raise exception 'El ajuste debe ser distinto de cero' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'El ajuste necesita un motivo' using errcode = '22023';
  end if;

  insert into public.movimientos_inventario (producto_id, tipo, cantidad, motivo, operacion_id)
  values (p_producto_id, 'ajuste', p_delta, trim(p_motivo), p_operacion_id)
  returning id into v_id;

  return v_id;
end;
$$;

-- Conteo físico: el stock queda en lo contado. Devuelve la diferencia aplicada
-- (0 = coincidía y no se registra nada).
create function public.contar_stock(
  p_producto_id  uuid,
  p_contado      integer,
  p_motivo       text default null,
  p_operacion_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delta integer;
begin
  perform public.exigir_gestor();

  if public.operacion_repetida(p_operacion_id) then
    select m.cantidad into v_delta from public.movimientos_inventario m where m.operacion_id = p_operacion_id limit 1;
    return v_delta;
  end if;

  if p_contado is null or p_contado < 0 then
    raise exception 'El conteo no es válido' using errcode = '22023';
  end if;

  -- El bloqueo evita que una venta cambie el stock entre leerlo y corregirlo.
  perform 1 from public.productos p where p.id = p_producto_id for update;
  if not found then
    raise exception 'Producto no encontrado' using errcode = '22023';
  end if;

  v_delta := p_contado - public.stock_fisico(p_producto_id);
  if v_delta <> 0 then
    insert into public.movimientos_inventario (producto_id, tipo, cantidad, motivo, operacion_id)
    values (p_producto_id, 'ajuste', v_delta, coalesce(nullif(trim(p_motivo), ''), 'Conteo físico'), p_operacion_id);
  end if;
  return v_delta;
end;
$$;

revoke execute on function
  public.operacion_repetida(uuid),
  public.registrar_entrada(jsonb, text, timestamptz, uuid),
  public.ajustar_stock(uuid, integer, text, uuid),
  public.contar_stock(uuid, integer, text, uuid)
  from public, anon, authenticated;
grant execute on function
  public.registrar_entrada(jsonb, text, timestamptz, uuid),
  public.ajustar_stock(uuid, integer, text, uuid),
  public.contar_stock(uuid, integer, text, uuid)
  to authenticated, service_role;

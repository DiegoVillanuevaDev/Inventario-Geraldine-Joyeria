-- =============================================================================
-- 04 · Ventas: cabecera, líneas (con snapshots), pagos y funciones del POS
-- =============================================================================

create table public.ventas (
  -- El id lo genera la tablet antes de enviar: si el wifi falla y la venta se
  -- reintenta, no se duplica (registrar_venta es idempotente por id).
  id                 uuid primary key,
  numero             bigint generated always as identity unique,  -- folio V-00001
  fecha              timestamptz not null default now(),
  dia                date not null generated always as (public.dia_sv(fecha)) stored,

  subtotal           numeric(10,2) not null check (subtotal >= 0),
  descuento_tipo     text check (descuento_tipo in ('monto', 'porcentaje')),
  descuento_valor    numeric(10,2) not null default 0 check (descuento_valor >= 0),
  descuento_total    numeric(10,2) not null default 0 check (descuento_total >= 0),
  total              numeric(10,2) not null check (total >= 0),
  -- Precio final cobrado. Hoy no se separa IVA (0); listo para DTE (fase 4).
  iva_incluido       numeric(10,2) not null default 0 check (iva_incluido >= 0),

  canal              text not null default 'local'
                       check (canal in ('local', 'whatsapp', 'instagram', 'facebook', 'tiktok', 'web', 'otro')),
  nota               text,
  estado             text not null default 'completada' check (estado in ('completada', 'anulada')),
  origen             text not null default 'pos'
                       check (origen in ('pos', 'importacion', 'apartado', 'encargo')),

  monto_recibido     numeric(10,2) check (monto_recibido >= 0),  -- efectivo: "¿con cuánto paga?"
  cambio             numeric(10,2) check (cambio >= 0),
  -- Se vendió algo que el sistema tenía sin stock suficiente → revisar conteo.
  stock_insuficiente boolean not null default false,

  -- Puntos de enganche de fases futuras (FK cuando existan esas tablas).
  cliente_id         uuid,   -- fase 4
  apartado_id        uuid,   -- fase 2
  encargo_id         uuid,   -- fase 4
  importacion_id     uuid,   -- FK en migración de importaciones

  usuario_id         uuid default auth.uid() references auth.users (id) on delete set null,
  anulada_en         timestamptz,
  anulada_por        uuid references auth.users (id) on delete set null,
  motivo_anulacion   text,
  creado_en          timestamptz not null default now(),

  constraint total_cuadra check (total = subtotal - descuento_total),
  constraint anulacion_coherente check ((estado = 'anulada') = (anulada_en is not null))
);

create index ventas_dia_idx on public.ventas (dia) where estado = 'completada';
create index ventas_fecha_idx on public.ventas (fecha);

create table public.venta_items (
  id              bigint generated always as identity primary key,
  venta_id        uuid not null references public.ventas (id),
  producto_id     uuid not null references public.productos (id),
  -- Snapshots: la analítica no cambia si luego se edita el producto.
  codigo          text not null,
  nombre          text not null,
  cantidad        integer not null check (cantidad > 0),
  precio_unitario numeric(10,2) not null check (precio_unitario >= 0),
  costo_unitario  numeric(10,2) check (costo_unitario >= 0),
  -- Parte del descuento global que le toca a esta línea (prorrateo por monto).
  descuento       numeric(10,2) not null default 0 check (descuento >= 0),
  total_linea     numeric(10,2) not null check (total_linea >= 0),
  iva_incluido    numeric(10,2) not null default 0 check (iva_incluido >= 0),

  constraint linea_cuadra check (total_linea = cantidad * precio_unitario - descuento)
);

create index venta_items_venta_idx on public.venta_items (venta_id);
create index venta_items_producto_idx on public.venta_items (producto_id);

-- Una fila por método. En el MVP siempre hay una; listo para pagos mixtos.
create table public.venta_pagos (
  id        bigint generated always as identity primary key,
  venta_id  uuid not null references public.ventas (id),
  metodo    text not null check (metodo in ('efectivo', 'transferencia', 'tarjeta', 'otro')),
  monto     numeric(10,2) not null check (monto > 0)
);

create index venta_pagos_venta_idx on public.venta_pagos (venta_id);

alter table public.movimientos_inventario
  add constraint movimientos_venta_fk foreign key (venta_id) references public.ventas (id);

-- -----------------------------------------------------------------------------
-- Resumen de una venta (para el recibo y como respuesta del POS)
-- -----------------------------------------------------------------------------

create or replace function public.venta_resumen(p_venta_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_resultado jsonb;
begin
  perform public.exigir_personal();

  select jsonb_build_object(
    'id',                 v.id,
    'numero',             v.numero,
    'folio',              'V-' || lpad(v.numero::text, 5, '0'),
    'fecha',              v.fecha,
    'dia',                v.dia,
    'estado',             v.estado,
    'canal',              v.canal,
    'nota',               v.nota,
    'subtotal',           v.subtotal,
    'descuento_tipo',     v.descuento_tipo,
    'descuento_valor',    v.descuento_valor,
    'descuento_total',    v.descuento_total,
    'total',              v.total,
    'monto_recibido',     v.monto_recibido,
    'cambio',             v.cambio,
    'stock_insuficiente', v.stock_insuficiente,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'producto_id',     i.producto_id,
               'codigo',          i.codigo,
               'nombre',          i.nombre,
               'cantidad',        i.cantidad,
               'precio_unitario', i.precio_unitario,
               'descuento',       i.descuento,
               'total_linea',     i.total_linea
             ) order by i.id)
      from public.venta_items i where i.venta_id = v.id), '[]'::jsonb),
    'pagos', coalesce((
      select jsonb_agg(jsonb_build_object('metodo', vp.metodo, 'monto', vp.monto) order by vp.id)
      from public.venta_pagos vp where vp.venta_id = v.id), '[]'::jsonb)
  )
  into v_resultado
  from public.ventas v
  where v.id = p_venta_id;

  return v_resultado;
end;
$$;

-- -----------------------------------------------------------------------------
-- registrar_venta: la única forma de vender
-- -----------------------------------------------------------------------------
-- p_items: [{"producto_id": uuid, "cantidad": int}]. El precio sale de la base
-- de datos (no del cliente). Un producto de stand se vende igual que uno
-- individual: cada escaneo descuenta 1 del grupo.
--
-- Se permite vender aunque el sistema no tenga stock suficiente (la pieza
-- física manda); la venta queda marcada con stock_insuficiente y la respuesta
-- incluye advertencias.

create or replace function public.registrar_venta(
  p_venta_id        uuid,
  p_items           jsonb,
  p_metodo_pago     text,
  p_canal           text    default 'local',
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
  r               record;
  v_producto      public.productos;
  v_stock         integer;
  v_lineas        jsonb := '[]'::jsonb;
  v_linea         jsonb;
  v_advertencias  jsonb := '[]'::jsonb;
  v_subtotal      numeric(10,2) := 0;
  v_desc_valor    numeric(10,2) := coalesce(p_descuento_valor, 0);
  v_desc_total    numeric(10,2) := 0;
  v_desc_linea    numeric(10,2);
  v_desc_asignado numeric(10,2) := 0;
  v_sub_linea     numeric(10,2);
  v_total         numeric(10,2);
  v_cambio        numeric(10,2);
  v_n_lineas      integer;
  v_i             integer := 0;
  v_insuficiente  boolean := false;
begin
  perform public.exigir_personal();

  if p_venta_id is null then
    raise exception 'Falta el id de la venta' using errcode = '22023';
  end if;

  -- Idempotencia: si ya existe (reintento por mala conexión), devolverla.
  if exists (select 1 from public.ventas v where v.id = p_venta_id) then
    return public.venta_resumen(p_venta_id) || jsonb_build_object('repetida', true, 'advertencias', '[]'::jsonb);
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío' using errcode = '22023';
  end if;
  if p_metodo_pago is null or p_metodo_pago not in ('efectivo', 'transferencia', 'tarjeta', 'otro') then
    raise exception 'Método de pago inválido: %', p_metodo_pago using errcode = '22023';
  end if;

  -- 1) Agrupar por producto, bloquear filas (en orden fijo para evitar
  --    bloqueos cruzados) y armar las líneas con los precios vigentes.
  for r in
    select (e ->> 'producto_id')::uuid as producto_id,
           sum((e ->> 'cantidad')::integer)::integer as cantidad
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1
  loop
    if r.cantidad is null or r.cantidad <= 0 then
      raise exception 'Cantidad inválida en el carrito' using errcode = '22023';
    end if;

    select * into v_producto from public.productos p where p.id = r.producto_id for update;
    if not found then
      raise exception 'Producto no encontrado: %', r.producto_id using errcode = '22023';
    end if;

    v_stock := public.stock_fisico(r.producto_id);
    if v_stock < r.cantidad then
      v_insuficiente := true;
      v_advertencias := v_advertencias || jsonb_build_object(
        'tipo', 'stock_insuficiente', 'codigo', v_producto.codigo,
        'stock', v_stock, 'vendido', r.cantidad);
    end if;
    if v_producto.estado = 'archivado' then
      v_advertencias := v_advertencias || jsonb_build_object(
        'tipo', 'producto_archivado', 'codigo', v_producto.codigo);
    end if;

    v_sub_linea := r.cantidad * v_producto.precio_venta;
    v_subtotal  := v_subtotal + v_sub_linea;
    v_lineas := v_lineas || jsonb_build_object(
      'producto_id', v_producto.id,
      'codigo',      v_producto.codigo,
      'nombre',      v_producto.nombre,
      'cantidad',    r.cantidad,
      'precio',      v_producto.precio_venta,
      'costo',       v_producto.costo_unitario,
      'subtotal',    v_sub_linea);
  end loop;

  -- 2) Descuento global.
  if p_descuento_tipo is null or v_desc_valor = 0 then
    v_desc_total := 0;
    v_desc_valor := 0;
    p_descuento_tipo := null;
  elsif p_descuento_tipo = 'monto' then
    if v_desc_valor < 0 or v_desc_valor > v_subtotal then
      raise exception 'El descuento no puede ser mayor que el total' using errcode = '22023';
    end if;
    v_desc_total := v_desc_valor;
  elsif p_descuento_tipo = 'porcentaje' then
    if v_desc_valor < 0 or v_desc_valor > 100 then
      raise exception 'El porcentaje de descuento debe estar entre 0 y 100' using errcode = '22023';
    end if;
    v_desc_total := round(v_subtotal * v_desc_valor / 100, 2);
  else
    raise exception 'Tipo de descuento inválido: %', p_descuento_tipo using errcode = '22023';
  end if;

  v_total := v_subtotal - v_desc_total;

  -- 3) Efectivo recibido y cambio (opcional).
  if p_monto_recibido is not null then
    if p_metodo_pago <> 'efectivo' then
      p_monto_recibido := null;
    elsif p_monto_recibido < v_total then
      raise exception 'El monto recibido ($%) es menor que el total ($%)', p_monto_recibido, v_total
        using errcode = '22023';
    else
      v_cambio := p_monto_recibido - v_total;
    end if;
  end if;

  -- 4) Cabecera.
  insert into public.ventas (
    id, subtotal, descuento_tipo, descuento_valor, descuento_total, total,
    canal, nota, origen, monto_recibido, cambio, stock_insuficiente)
  values (
    p_venta_id, v_subtotal, p_descuento_tipo, v_desc_valor, v_desc_total, v_total,
    coalesce(p_canal, 'local'), nullif(trim(p_nota), ''), 'pos', p_monto_recibido, v_cambio, v_insuficiente);

  -- 5) Líneas con descuento prorrateado (el residuo de redondeo va a la última)
  --    y movimientos de inventario.
  v_n_lineas := jsonb_array_length(v_lineas);
  for v_linea in select * from jsonb_array_elements(v_lineas) loop
    v_i := v_i + 1;
    if v_i = v_n_lineas then
      v_desc_linea := v_desc_total - v_desc_asignado;
    elsif v_subtotal = 0 then
      v_desc_linea := 0;
    else
      v_desc_linea := round(v_desc_total * (v_linea ->> 'subtotal')::numeric / v_subtotal, 2);
    end if;
    v_desc_asignado := v_desc_asignado + v_desc_linea;

    insert into public.venta_items (
      venta_id, producto_id, codigo, nombre, cantidad,
      precio_unitario, costo_unitario, descuento, total_linea)
    values (
      p_venta_id,
      (v_linea ->> 'producto_id')::uuid,
      v_linea ->> 'codigo',
      v_linea ->> 'nombre',
      (v_linea ->> 'cantidad')::integer,
      (v_linea ->> 'precio')::numeric,
      (v_linea ->> 'costo')::numeric,
      v_desc_linea,
      (v_linea ->> 'subtotal')::numeric - v_desc_linea);

    insert into public.movimientos_inventario (producto_id, tipo, cantidad, venta_id, costo_unitario)
    values (
      (v_linea ->> 'producto_id')::uuid,
      'venta',
      -((v_linea ->> 'cantidad')::integer),
      p_venta_id,
      (v_linea ->> 'costo')::numeric);
  end loop;

  -- 6) Pago (una venta de $0, p. ej. regalo con 100 % de descuento, no lleva pago).
  if v_total > 0 then
    insert into public.venta_pagos (venta_id, metodo, monto)
    values (p_venta_id, p_metodo_pago, v_total);
  end if;

  return public.venta_resumen(p_venta_id)
      || jsonb_build_object('repetida', false, 'advertencias', v_advertencias);
end;
$$;

-- -----------------------------------------------------------------------------
-- anular_venta: revierte stock y marca la venta. Nunca se borra.
-- -----------------------------------------------------------------------------

create or replace function public.anular_venta(
  p_venta_id uuid,
  p_motivo   text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venta public.ventas;
begin
  perform public.exigir_gestor();

  select * into v_venta from public.ventas v where v.id = p_venta_id for update;
  if not found then
    raise exception 'Venta no encontrada' using errcode = '22023';
  end if;
  if v_venta.estado = 'anulada' then
    raise exception 'La venta V-% ya estaba anulada', lpad(v_venta.numero::text, 5, '0')
      using errcode = '22023';
  end if;

  insert into public.movimientos_inventario (producto_id, tipo, cantidad, venta_id, motivo)
  select i.producto_id, 'anulacion', i.cantidad, i.venta_id,
         coalesce(nullif(trim(p_motivo), ''), 'Venta anulada')
  from public.venta_items i
  where i.venta_id = p_venta_id;

  update public.ventas
     set estado = 'anulada',
         anulada_en = now(),
         anulada_por = auth.uid(),
         motivo_anulacion = nullif(trim(p_motivo), '')
   where id = p_venta_id;

  return public.venta_resumen(p_venta_id);
end;
$$;

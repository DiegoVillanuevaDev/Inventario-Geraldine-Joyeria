-- =============================================================================
-- 08 · Importador del .xlsx de inventario
-- =============================================================================
-- La app lee y valida el Excel en el navegador (src/lib/importador) y manda
-- aquí solo las filas válidas, ya normalizadas. Esta función las aplica en UNA
-- transacción: o entra todo o no entra nada.
--
-- Reglas:
--  * Un código que ya existe en la base se OMITE (no se pisa nada de lo que se
--    haya editado en la app). Así se puede volver a importar un Excel corregido
--    y solo entran los productos nuevos.
--  * El mismo archivo (mismo hash) no se importa dos veces.
--  * Stock: movimiento carga_inicial = stock actual + piezas de las ventas que
--    vienen en la hoja "Ventas" para ese código. Así, después de registrar esas
--    ventas, el stock queda igual al "Stock actual" del Excel.
--  * Ventas importadas: origen = 'importacion' (no cuentan en la caja), a las
--    12:00 del día indicado (la hoja no trae hora). Solo para productos creados
--    en esta misma importación.
--  * Las fotos NO pasan por aquí: la app las sube después y crea sus filas en
--    producto_fotos.
--
-- p_productos: [{
--   codigo, nombre, precio_venta, costo_unitario?, stock, es_grupal? (null =
--   default de la categoría), origen?, proveedor?, fecha_ingreso? (YYYY-MM-DD),
--   notas?, descripcion?, modelo?, modelo_slug?, tipo_piedra
-- }]
-- p_ventas: [{ fecha (YYYY-MM-DD), codigo, cantidad, precio_unitario,
--   descuento, total, metodo, canal, nota? }]
-- p_reporte: errores/advertencias de la validación, para auditoría.
-- =============================================================================

create or replace function public.importar_inventario(
  p_archivo_nombre text,
  p_archivo_hash   text,
  p_productos      jsonb,
  p_ventas         jsonb default '[]'::jsonb,
  p_reporte        jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_importacion     uuid;
  p                 jsonb;
  v                 jsonb;
  v_codigo          text;
  v_producto_id     uuid;
  v_modelo_id       uuid;
  v_proveedor_id    uuid;
  v_vendidas        integer;
  v_carga           integer;
  v_fecha_ingreso   timestamptz;
  v_primera_venta   timestamptz;
  v_creados         jsonb := '{}'::jsonb;   -- codigo → id
  v_omitidos        jsonb := '[]'::jsonb;
  v_piezas          integer := 0;
  v_modelos_antes   integer;
  v_proveedores_antes integer;
  v_venta_id        uuid;
  v_venta_fecha     timestamptz;
  v_cantidad        integer;
  v_precio          numeric(10,2);
  v_descuento       numeric(10,2);
  v_total           numeric(10,2);
  v_costo           numeric(10,2);
  v_ventas_creadas  integer := 0;
  v_ventas_omitidas jsonb := '[]'::jsonb;
  v_resumen         jsonb;
begin
  perform public.exigir_gestor();

  if p_productos is null or jsonb_typeof(p_productos) <> 'array' then
    raise exception 'No hay productos para importar' using errcode = '22023';
  end if;
  if p_ventas is null or jsonb_typeof(p_ventas) <> 'array' then
    p_ventas := '[]'::jsonb;
  end if;

  if p_archivo_hash is not null and exists (
    select 1 from public.importaciones i
    where i.archivo_hash = p_archivo_hash and i.tipo = 'xlsx_inventario' and i.estado = 'aplicada'
  ) then
    raise exception 'Este archivo ya se importó antes' using errcode = '23505';
  end if;

  insert into public.importaciones (tipo, archivo_nombre, archivo_hash, errores)
  values ('xlsx_inventario', p_archivo_nombre, p_archivo_hash, coalesce(p_reporte, '[]'::jsonb))
  returning id into v_importacion;

  select count(*) into v_modelos_antes from public.modelos;
  select count(*) into v_proveedores_antes from public.proveedores;

  -- --------------------------------------------------------------- productos
  for p in select * from jsonb_array_elements(p_productos) loop
    v_codigo := p ->> 'codigo';

    if exists (select 1 from public.productos x where x.codigo = v_codigo) then
      v_omitidos := v_omitidos || to_jsonb(v_codigo);
      continue;
    end if;

    -- Modelo: crea o reusa (por slug; si existe con ese nombre, lo reusa).
    v_modelo_id := null;
    if nullif(trim(p ->> 'modelo'), '') is not null and nullif(p ->> 'modelo_slug', '') is not null then
      insert into public.modelos (nombre, slug, categoria)
      values (trim(p ->> 'modelo'), p ->> 'modelo_slug', split_part(v_codigo, '-', 1))
      on conflict do nothing;
      select m.id into v_modelo_id from public.modelos m
      where m.slug = p ->> 'modelo_slug' or m.nombre = trim(p ->> 'modelo')
      order by (m.slug = p ->> 'modelo_slug') desc
      limit 1;
    end if;

    -- Proveedor: crea o reusa por nombre.
    v_proveedor_id := null;
    if nullif(trim(p ->> 'proveedor'), '') is not null then
      insert into public.proveedores (nombre) values (trim(p ->> 'proveedor'))
      on conflict (nombre) do nothing;
      select pr.id into v_proveedor_id from public.proveedores pr where pr.nombre = trim(p ->> 'proveedor');
    end if;

    insert into public.productos (
      codigo, nombre, modelo_id, es_grupal, origen, proveedor_id, material,
      tipo_piedra, precio_venta, costo_unitario, descripcion, descripcion_estado,
      fecha_ingreso, notas)
    select
      v_codigo,
      trim(p ->> 'nombre'),
      v_modelo_id,
      (p ->> 'es_grupal')::boolean,              -- null → default de la categoría
      nullif(p ->> 'origen', ''),
      v_proveedor_id,
      case when c.es_joyeria then 'acero inoxidable' end,
      coalesce(nullif(p ->> 'tipo_piedra', ''), 'ninguna'),
      (p ->> 'precio_venta')::numeric(10,2),
      nullif(p ->> 'costo_unitario', '')::numeric(10,2),
      nullif(trim(p ->> 'descripcion'), ''),
      case when nullif(trim(p ->> 'descripcion'), '') is not null then 'aprobada' else 'vacia' end,
      nullif(p ->> 'fecha_ingreso', '')::date,
      nullif(trim(p ->> 'notas'), '')
    from public.categorias c
    where c.prefijo = split_part(v_codigo, '-', 1)
    returning id into v_producto_id;

    if v_producto_id is null then
      raise exception 'Categoría desconocida para %', v_codigo using errcode = '22023';
    end if;

    -- Stock inicial (ver reglas arriba).
    select coalesce(sum((x ->> 'cantidad')::integer), 0),
           min(((x ->> 'fecha')::date + time '12:00') at time zone 'America/El_Salvador')
      into v_vendidas, v_primera_venta
    from jsonb_array_elements(p_ventas) x
    where x ->> 'codigo' = v_codigo;

    v_carga := coalesce((p ->> 'stock')::integer, 0) + v_vendidas;
    if v_carga < 0 then
      raise exception 'Stock negativo para %', v_codigo using errcode = '22023';
    end if;

    if v_carga > 0 then
      v_fecha_ingreso := (nullif(p ->> 'fecha_ingreso', '')::date + time '12:00') at time zone 'America/El_Salvador';
      insert into public.movimientos_inventario (
        producto_id, tipo, cantidad, costo_unitario, motivo, importacion_id, fecha)
      values (
        v_producto_id, 'carga_inicial', v_carga,
        nullif(p ->> 'costo_unitario', '')::numeric(10,2),
        'Importación inicial (' || p_archivo_nombre || ')',
        v_importacion,
        least(coalesce(v_fecha_ingreso, now()), v_primera_venta - interval '1 minute'));
      v_piezas := v_piezas + v_carga - v_vendidas;
    end if;

    v_creados := v_creados || jsonb_build_object(v_codigo, v_producto_id);
  end loop;

  -- ------------------------------------------------------------------ ventas
  for v in select * from jsonb_array_elements(p_ventas) loop
    v_codigo := v ->> 'codigo';
    if not (v_creados ? v_codigo) then
      v_ventas_omitidas := v_ventas_omitidas || to_jsonb(v_codigo);
      continue;
    end if;

    v_producto_id := (v_creados ->> v_codigo)::uuid;
    v_cantidad  := (v ->> 'cantidad')::integer;
    v_precio    := (v ->> 'precio_unitario')::numeric(10,2);
    v_descuento := coalesce((v ->> 'descuento')::numeric(10,2), 0);
    v_total     := (v ->> 'total')::numeric(10,2);
    v_venta_fecha := ((v ->> 'fecha')::date + time '12:00') at time zone 'America/El_Salvador';
    v_venta_id := gen_random_uuid();
    select pr.costo_unitario into v_costo from public.productos pr where pr.id = v_producto_id;

    insert into public.ventas (
      id, fecha, subtotal, descuento_tipo, descuento_valor, descuento_total, total,
      canal, nota, origen, importacion_id)
    values (
      v_venta_id, v_venta_fecha, v_cantidad * v_precio,
      case when v_descuento > 0 then 'monto' end, v_descuento, v_descuento, v_total,
      coalesce(nullif(v ->> 'canal', ''), 'local'), nullif(trim(v ->> 'nota'), ''),
      'importacion', v_importacion);

    insert into public.venta_items (
      venta_id, producto_id, codigo, nombre, cantidad, precio_unitario,
      costo_unitario, descuento, total_linea)
    select v_venta_id, pr.id, pr.codigo, pr.nombre, v_cantidad, v_precio, v_costo, v_descuento, v_total
    from public.productos pr where pr.id = v_producto_id;

    if v_total > 0 then
      insert into public.venta_pagos (venta_id, metodo, monto)
      values (v_venta_id, coalesce(nullif(v ->> 'metodo', ''), 'otro'), v_total);
    end if;

    insert into public.movimientos_inventario (
      producto_id, tipo, cantidad, venta_id, costo_unitario, importacion_id, fecha)
    values (v_producto_id, 'venta', -v_cantidad, v_venta_id, v_costo, v_importacion, v_venta_fecha);

    v_ventas_creadas := v_ventas_creadas + 1;
  end loop;

  v_resumen := jsonb_build_object(
    'productos_creados',   (select count(*) from jsonb_object_keys(v_creados)),
    'productos_omitidos',  v_omitidos,
    'piezas',              v_piezas,
    'modelos_creados',     (select count(*) from public.modelos) - v_modelos_antes,
    'proveedores_creados', (select count(*) from public.proveedores) - v_proveedores_antes,
    'ventas_creadas',      v_ventas_creadas,
    'ventas_omitidas',     v_ventas_omitidas
  );

  update public.importaciones set resumen = v_resumen where id = v_importacion;

  return v_resumen || jsonb_build_object('importacion_id', v_importacion, 'productos', v_creados);
end;
$$;

revoke execute on function public.importar_inventario(text, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.importar_inventario(text, text, jsonb, jsonb, jsonb) to authenticated, service_role;

-- =============================================================================
-- 09 · Crear y editar productos desde la app
-- =============================================================================
-- guardar_producto(p_datos, p_id, p_stock_inicial) crea (p_id null) o edita un producto en UNA transacción:
--  * Modelo y proveedor llegan por nombre: se reusan si existen, si no se crean.
--  * Al crear, el stock inicial entra como movimiento 'entrada' (queda pendiente
--    de etiqueta si es individual), con el costo indicado.
--  * Solo cambia los campos que vienen en p_datos (al editar).
--  * El código no se puede cambiar si el producto ya tiene movimientos (lo
--    impide el trigger productos_reglas).
--
-- p_datos: { codigo, nombre, precio_venta, costo_unitario, es_grupal, color,
--   origen, proveedor (nombre), material, tipo_piedra, piedra_nombre,
--   stock_minimo, descripcion, fecha_ingreso, notas, modelo (nombre), estado }
-- =============================================================================

create or replace function public.slug_texto(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from regexp_replace(
    lower(translate(coalesce(p, ''),
      'ÁÀÄÂÃáàäâãÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔÕóòöôõÚÙÜÛúùüûÑñÇç',
      'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuNnCc')),
    '[^a-z0-9]+', '-', 'g'));
$$;

create or replace function public.guardar_producto(
  p_datos         jsonb,
  p_id            uuid default null,
  p_stock_inicial integer default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id         uuid := p_id;
  v_modelo     uuid;
  v_proveedor  uuid;
  v_nombre_mod text := nullif(trim(p_datos ->> 'modelo'), '');
  v_nombre_pro text := nullif(trim(p_datos ->> 'proveedor'), '');
  v_codigo     text := upper(nullif(trim(p_datos ->> 'codigo'), ''));
  v_desc       text := nullif(trim(p_datos ->> 'descripcion'), '');
begin
  perform public.exigir_gestor();

  if coalesce(p_stock_inicial, 0) < 0 then
    raise exception 'El stock inicial no puede ser negativo' using errcode = '22023';
  end if;

  -- Modelo por nombre (crea o reusa).
  if v_nombre_mod is not null then
    select m.id into v_modelo from public.modelos m
    where lower(m.nombre) = lower(v_nombre_mod) or m.slug = public.slug_texto(v_nombre_mod)
    limit 1;
    if v_modelo is null then
      if public.slug_texto(v_nombre_mod) = '' then
        raise exception 'Nombre de modelo inválido' using errcode = '22023';
      end if;
      insert into public.modelos (nombre, slug, categoria)
      values (v_nombre_mod, public.slug_texto(v_nombre_mod), split_part(v_codigo, '-', 1))
      returning id into v_modelo;
    end if;
  end if;

  -- Proveedor por nombre (crea o reusa).
  if v_nombre_pro is not null then
    insert into public.proveedores (nombre) values (v_nombre_pro) on conflict (nombre) do nothing;
    select pr.id into v_proveedor from public.proveedores pr where pr.nombre = v_nombre_pro;
  end if;

  if v_id is null then
    -- ----------------------------------------------------------------- crear
    if v_codigo is null then
      raise exception 'Falta el código' using errcode = '22023';
    end if;
    if exists (select 1 from public.productos x where x.codigo = v_codigo) then
      raise exception 'El código % ya existe', v_codigo using errcode = '23505';
    end if;

    insert into public.productos (
      codigo, nombre, modelo_id, color, es_grupal, origen, proveedor_id, material,
      tipo_piedra, piedra_nombre, precio_venta, costo_unitario, stock_minimo,
      descripcion, descripcion_estado, fecha_ingreso, notas)
    values (
      v_codigo,
      trim(p_datos ->> 'nombre'),
      v_modelo,
      nullif(trim(p_datos ->> 'color'), ''),
      (p_datos ->> 'es_grupal')::boolean,           -- null → default de la categoría
      nullif(p_datos ->> 'origen', ''),
      v_proveedor,
      nullif(trim(p_datos ->> 'material'), ''),
      coalesce(nullif(p_datos ->> 'tipo_piedra', ''), 'ninguna'),
      nullif(trim(p_datos ->> 'piedra_nombre'), ''),
      (p_datos ->> 'precio_venta')::numeric,
      nullif(p_datos ->> 'costo_unitario', '')::numeric,
      coalesce(nullif(p_datos ->> 'stock_minimo', '')::integer, 1),
      v_desc,
      case when v_desc is null then 'vacia' else 'aprobada' end,
      coalesce(nullif(p_datos ->> 'fecha_ingreso', '')::date, public.hoy_sv()),
      nullif(trim(p_datos ->> 'notas'), ''))
    returning id into v_id;

    if coalesce(p_stock_inicial, 0) > 0 then
      insert into public.movimientos_inventario (producto_id, tipo, cantidad, costo_unitario, motivo)
      values (v_id, 'entrada', p_stock_inicial, nullif(p_datos ->> 'costo_unitario', '')::numeric, 'Ingreso del producto');
    end if;
  else
    -- ---------------------------------------------------------------- editar
    if not exists (select 1 from public.productos x where x.id = v_id) then
      raise exception 'Producto no encontrado' using errcode = '22023';
    end if;
    if v_codigo is not null and exists (select 1 from public.productos x where x.codigo = v_codigo and x.id <> v_id) then
      raise exception 'El código % ya existe', v_codigo using errcode = '23505';
    end if;

    update public.productos p set
      codigo         = case when p_datos ? 'codigo' and v_codigo is not null then v_codigo else p.codigo end,
      nombre         = case when p_datos ? 'nombre' then trim(p_datos ->> 'nombre') else p.nombre end,
      modelo_id      = case when p_datos ? 'modelo' then v_modelo else p.modelo_id end,
      color          = case when p_datos ? 'color' then nullif(trim(p_datos ->> 'color'), '') else p.color end,
      es_grupal      = case when p_datos ? 'es_grupal' and p_datos ->> 'es_grupal' is not null
                            then (p_datos ->> 'es_grupal')::boolean else p.es_grupal end,
      origen         = case when p_datos ? 'origen' then nullif(p_datos ->> 'origen', '') else p.origen end,
      proveedor_id   = case when p_datos ? 'proveedor' then v_proveedor else p.proveedor_id end,
      material       = case when p_datos ? 'material' then nullif(trim(p_datos ->> 'material'), '') else p.material end,
      tipo_piedra    = case when p_datos ? 'tipo_piedra' then coalesce(nullif(p_datos ->> 'tipo_piedra', ''), 'ninguna') else p.tipo_piedra end,
      piedra_nombre  = case when p_datos ? 'piedra_nombre' then nullif(trim(p_datos ->> 'piedra_nombre'), '') else p.piedra_nombre end,
      precio_venta   = case when p_datos ? 'precio_venta' then (p_datos ->> 'precio_venta')::numeric else p.precio_venta end,
      costo_unitario = case when p_datos ? 'costo_unitario' then nullif(p_datos ->> 'costo_unitario', '')::numeric else p.costo_unitario end,
      stock_minimo   = case when p_datos ? 'stock_minimo' then coalesce(nullif(p_datos ->> 'stock_minimo', '')::integer, 1) else p.stock_minimo end,
      descripcion    = case when p_datos ? 'descripcion' then v_desc else p.descripcion end,
      descripcion_estado = case when p_datos ? 'descripcion'
                                then (case when v_desc is null then 'vacia' else 'aprobada' end)
                                else p.descripcion_estado end,
      fecha_ingreso  = case when p_datos ? 'fecha_ingreso' then nullif(p_datos ->> 'fecha_ingreso', '')::date else p.fecha_ingreso end,
      notas          = case when p_datos ? 'notas' then nullif(trim(p_datos ->> 'notas'), '') else p.notas end,
      estado         = case when p_datos ? 'estado' then p_datos ->> 'estado' else p.estado end
    where p.id = v_id;
  end if;

  return v_id;
end;
$$;

revoke execute on function public.guardar_producto(jsonb, uuid, integer) from public, anon;
grant execute on function public.guardar_producto(jsonb, uuid, integer) to authenticated, service_role;
revoke execute on function public.slug_texto(text) from public, anon;
grant execute on function public.slug_texto(text) to authenticated, service_role;

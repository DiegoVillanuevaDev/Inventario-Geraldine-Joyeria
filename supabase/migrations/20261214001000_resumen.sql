-- =============================================================================
-- 10 · Resumen del negocio (análisis por período, adelanto de la fase 3)
-- =============================================================================
-- resumen_negocio(desde, hasta) devuelve en un solo JSON lo que necesita la
-- pantalla Resumen. Solo dueña/admin (incluye costos y ganancia).
--
--  * Cuenta ventas completadas de cualquier origen (también las importadas:
--    son ventas reales del pasado). Las anuladas solo se cuentan aparte.
--  * El período se corta en hoy. La comparación es contra los mismos días del
--    mes anterior (1–14 dic vs 1–14 nov), para que un mes a medias no se vea
--    "peor" solo por estar incompleto.
--  * "Reponer" y "Estancados" son siempre de HOY (el stock es el de hoy),
--    sin importar el mes que se mira.
--  * Ganancia = venta − costo, solo de las líneas con costo conocido.
-- =============================================================================

insert into public.configuracion (clave, valor, descripcion) values
  ('meta_mensual', 'null', 'Meta de ventas del mes en USD (null = sin meta)')
on conflict (clave) do nothing;

-- Totales de un rango de días (uso interno).
create or replace function public.resumen_totales(p_desde date, p_hasta date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with v as (
    select ve.id, ve.total, ve.descuento_total
    from public.ventas ve
    where ve.estado = 'completada' and ve.dia between p_desde and p_hasta
  ),
  li as (
    select
      coalesce(sum(i.cantidad), 0)::integer                                   as piezas,
      coalesce(sum(i.total_linea - i.cantidad * i.costo_unitario)
               filter (where i.costo_unitario is not null), 0)                as ganancia,
      coalesce(sum(i.cantidad * i.costo_unitario), 0)                         as costo,
      coalesce(sum(i.total_linea) filter (where i.costo_unitario is null), 0) as monto_sin_costo
    from public.venta_items i
    join v on v.id = i.venta_id
  )
  select jsonb_build_object(
    'desde',           p_desde,
    'hasta',           p_hasta,
    'ventas',          (select count(*) from v),
    'monto',           (select coalesce(sum(total), 0) from v),
    'descuentos',      (select coalesce(sum(descuento_total), 0) from v),
    'ticket_promedio', (select case when count(*) > 0 then round(sum(total) / count(*), 2) else 0 end from v),
    'piezas',          li.piezas,
    'costo',           li.costo,
    'ganancia',        li.ganancia,
    'monto_sin_costo', li.monto_sin_costo,
    'anuladas',        (select count(*) from public.ventas a
                        where a.estado = 'anulada' and a.dia between p_desde and p_hasta)
  )
  from li;
$$;

revoke execute on function public.resumen_totales(date, date) from public, anon, authenticated;

create or replace function public.resumen_negocio(p_desde date, p_hasta date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoy       date := public.hoy_sv();
  v_corte     date;
  v_dormido   integer;
  v_ventana   constant integer := 60;  -- días para medir la velocidad de venta
  v_cobertura constant integer := 45;  -- días de stock que se sugiere tener
  v_res       jsonb;
begin
  perform public.exigir_gestor();

  if p_desde is null or p_hasta is null or p_hasta < p_desde then
    raise exception 'Período inválido' using errcode = '22023';
  end if;
  if p_desde > v_hoy then
    raise exception 'El período todavía no empieza' using errcode = '22023';
  end if;
  if p_hasta - p_desde > 400 then
    raise exception 'El período es demasiado largo' using errcode = '22023';
  end if;

  v_corte := least(p_hasta, v_hoy);
  select coalesce((c.valor #>> '{}')::integer, 60) into v_dormido
  from public.configuracion c where c.clave = 'dias_producto_dormido';
  v_dormido := coalesce(v_dormido, 60);

  with
  v as (
    select ve.id, ve.dia, ve.fecha, ve.total, ve.origen
    from public.ventas ve
    where ve.estado = 'completada' and ve.dia between p_desde and v_corte
  ),
  li as (
    select i.producto_id, i.cantidad, i.total_linea, i.costo_unitario, v.dia
    from public.venta_items i
    join v on v.id = i.venta_id
  ),
  -- Última venta y velocidad (últimos v_ventana días hasta hoy) por producto.
  historia as (
    select
      i.producto_id,
      max(ve.dia) as ultima_venta,
      coalesce(sum(i.cantidad) filter (where ve.dia > v_hoy - v_ventana), 0)::integer as piezas_ventana
    from public.venta_items i
    join public.ventas ve on ve.id = i.venta_id
    where ve.estado = 'completada'
    group by i.producto_id
  )
  select jsonb_build_object(
    'periodo', jsonb_build_object(
      'desde', p_desde, 'hasta', p_hasta, 'corte', v_corte, 'hoy', v_hoy,
      'dias', v_corte - p_desde + 1, 'dias_periodo', p_hasta - p_desde + 1,
      'ventana_dias', v_ventana, 'dias_dormido', v_dormido),

    'totales',  public.resumen_totales(p_desde, v_corte),
    'anterior', public.resumen_totales((p_desde - interval '1 month')::date, (v_corte - interval '1 month')::date),

    'por_dia', (
      select coalesce(jsonb_agg(jsonb_build_object('dia', d.dia, 'monto', coalesce(s.monto, 0), 'ventas', coalesce(s.ventas, 0))
                                order by d.dia), '[]')
      from (select g::date as dia from generate_series(p_desde, v_corte, interval '1 day') g) d
      left join (select dia, sum(total) as monto, count(*) as ventas from v group by dia) s on s.dia = d.dia),

    -- 1 = lunes … 7 = domingo
    'por_dia_semana', (
      select jsonb_agg(jsonb_build_object('dia', d, 'monto', coalesce(s.monto, 0), 'ventas', coalesce(s.ventas, 0)) order by d)
      from generate_series(1, 7) d
      left join (select extract(isodow from dia)::integer as dow, sum(total) as monto, count(*) as ventas
                 from v group by 1) s on s.dow = d),

    -- Solo ventas del punto de venta: las importadas no traen hora real.
    'por_hora', (
      select coalesce(jsonb_agg(jsonb_build_object('hora', hora, 'ventas', ventas, 'monto', monto) order by hora), '[]')
      from (select extract(hour from fecha at time zone 'America/El_Salvador')::integer as hora,
                   count(*) as ventas, sum(total) as monto
            from v where origen <> 'importacion' group by 1) h),

    'por_categoria', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'prefijo', c.prefijo, 'nombre', c.nombre, 'monto', s.monto, 'piezas', s.piezas, 'ganancia', s.ganancia)
             order by s.monto desc), '[]')
      from (select p.categoria, sum(li.total_linea) as monto, sum(li.cantidad)::integer as piezas,
                   coalesce(sum(li.total_linea - li.cantidad * li.costo_unitario) filter (where li.costo_unitario is not null), 0) as ganancia
            from li join public.productos p on p.id = li.producto_id
            group by p.categoria) s
      join public.categorias c on c.prefijo = s.categoria),

    'por_metodo', (
      select coalesce(jsonb_agg(jsonb_build_object('metodo', metodo, 'monto', monto, 'ventas', ventas) order by monto desc), '[]')
      from (select pg.metodo, sum(pg.monto) as monto, count(distinct pg.venta_id) as ventas
            from public.venta_pagos pg join v on v.id = pg.venta_id
            group by pg.metodo) m),

    'top_productos', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.piezas desc, t.monto desc), '[]')
      from (select p.id, p.codigo, p.nombre, p.foto_principal, p.disponible, p.es_grupal, p.estado,
                   sum(li.cantidad)::integer as piezas, sum(li.total_linea) as monto,
                   sum(li.total_linea - li.cantidad * li.costo_unitario) filter (where li.costo_unitario is not null) as ganancia
            from li join public.v_productos p on p.id = li.producto_id
            group by p.id, p.codigo, p.nombre, p.foto_principal, p.disponible, p.es_grupal, p.estado
            order by piezas desc, monto desc
            limit 10) t),

    'top_ganancia', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.ganancia desc), '[]')
      from (select p.id, p.codigo, p.nombre, p.foto_principal, sum(li.cantidad)::integer as piezas,
                   sum(li.total_linea - li.cantidad * li.costo_unitario) as ganancia
            from li join public.v_productos p on p.id = li.producto_id
            where li.costo_unitario is not null
            group by p.id, p.codigo, p.nombre, p.foto_principal
            having sum(li.total_linea - li.cantidad * li.costo_unitario) > 0
            order by ganancia desc
            limit 5) t),

    -- Los 6 meses que terminan en el mes del período.
    'meses', (
      select jsonb_agg(jsonb_build_object('mes', m.mes, 'monto', coalesce(s.monto, 0), 'ventas', coalesce(s.ventas, 0)) order by m.mes)
      from (select g::date as mes
            from generate_series(date_trunc('month', p_desde) - interval '5 months', date_trunc('month', p_desde), interval '1 month') g) m
      left join (select date_trunc('month', ve.dia)::date as mes, sum(ve.total) as monto, count(*) as ventas
                 from public.ventas ve
                 where ve.estado = 'completada'
                   and ve.dia >= (date_trunc('month', p_desde) - interval '5 months')::date
                   and ve.dia < (date_trunc('month', p_desde) + interval '1 month')::date
                 group by 1) s on s.mes = m.mes),

    -- Se vende y queda poco: cobertura = días que dura el stock al ritmo actual.
    'reponer', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.cobertura_dias, r.piezas_ventana desc), '[]')
      from (select p.id, p.codigo, p.nombre, p.foto_principal, p.disponible, p.stock_minimo, p.es_grupal,
                   p.costo_unitario, h.piezas_ventana, h.ultima_venta,
                   case when p.disponible <= 0 then 0
                        else floor(p.disponible / (h.piezas_ventana::numeric / v_ventana))::integer end as cobertura_dias,
                   greatest(1, ceil(h.piezas_ventana::numeric / v_ventana * v_cobertura)::integer - greatest(p.disponible, 0)) as sugerido
            from historia h
            join public.v_productos p on p.id = h.producto_id
            where p.estado = 'activo'
              and h.piezas_ventana > 0
              and (p.disponible < p.stock_minimo
                   or p.disponible / (h.piezas_ventana::numeric / v_ventana) < 30)
            order by cobertura_dias, h.piezas_ventana desc
            limit 12) r),

    -- Hay stock pero no se vende hace v_dormido días (y no es nuevo).
    'estancados', (
      with e as (
        select p.id, p.codigo, p.nombre, p.foto_principal, p.stock_fisico, p.precio_venta, p.costo_unitario,
               p.valor_costo, p.valor_venta, h.ultima_venta,
               v_hoy - coalesce(h.ultima_venta, p.fecha_ingreso, p.creado_en::date) as dias_sin_venta
        from public.v_productos p
        left join historia h on h.producto_id = p.id
        where p.estado = 'activo' and p.stock_fisico > 0
          and coalesce(h.ultima_venta, p.fecha_ingreso, p.creado_en::date) <= v_hoy - v_dormido
      )
      select jsonb_build_object(
        'total',       count(*),
        'piezas',      coalesce(sum(stock_fisico), 0),
        'valor_costo', coalesce(sum(valor_costo), 0),
        'valor_venta', coalesce(sum(valor_venta), 0),
        'productos',   coalesce((select jsonb_agg(to_jsonb(x) order by x.valor_costo desc nulls last, x.dias_sin_venta desc)
                                 from (select * from e order by valor_costo desc nulls last, dias_sin_venta desc limit 12) x), '[]'))
      from e),

    'inventario', (
      select jsonb_build_object(
        'piezas',      coalesce(sum(greatest(stock_fisico, 0)), 0),
        'valor_costo', coalesce(sum(valor_costo), 0),
        'valor_venta', coalesce(sum(valor_venta), 0),
        'productos',   count(*),
        'agotados',    count(*) filter (where disponible <= 0),
        'stock_bajo',  count(*) filter (where stock_bajo),
        'sin_foto',    count(*) filter (where fotos_total = 0),
        'sin_costo',   count(*) filter (where costo_unitario is null),
        'en_web',      count(*) filter (where visible_web))
      from public.v_productos where estado = 'activo'),

    'meta', (select case when jsonb_typeof(c.valor) = 'number' then c.valor end
             from public.configuracion c where c.clave = 'meta_mensual')
  ) into v_res;

  return v_res;
end;
$$;

revoke execute on function public.resumen_negocio(date, date) from public, anon;
grant execute on function public.resumen_negocio(date, date) to authenticated, service_role;

-- Guardar la meta del mes (solo dueña/admin). null = sin meta.
create or replace function public.guardar_meta_mensual(p_monto numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_gestor();
  if p_monto is not null and (p_monto <= 0 or p_monto > 1000000) then
    raise exception 'Meta inválida' using errcode = '22023';
  end if;
  update public.configuracion
  set valor = coalesce(to_jsonb(round(p_monto, 2)), 'null'::jsonb)
  where clave = 'meta_mensual';
end;
$$;

revoke execute on function public.guardar_meta_mensual(numeric) from public, anon;
grant execute on function public.guardar_meta_mensual(numeric) to authenticated, service_role;

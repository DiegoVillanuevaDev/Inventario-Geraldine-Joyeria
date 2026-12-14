-- =============================================================================
-- SOLO DESARROLLO LOCAL · Ventas de demostración para probar la pantalla Resumen
-- =============================================================================
-- Uso:   npm run demo:ventas      (crea ~4 meses de ventas marcadas "[demo]")
--        npm run demo:borrar      (las borra y deja todo como estaba)
--
-- Los scripts npm corren dentro del contenedor local de Supabase
-- (docker exec supabase_db_gery-collection): no pueden tocar producción.
--
-- Qué hace:
--  * Guarda las fechas de ingreso originales en el esquema "demo" y las
--    adelanta 150 días (para que existan productos "estancados").
--  * Crea ventas de los últimos 120 días con patrones creíbles: más los
--    sábados, horas pico a media mañana y en la tarde, unos productos mucho
--    más populares que otros, y un leve crecimiento mes a mes.
--  * Cada venta descuenta stock como una venta real (movimiento 'venta').
-- =============================================================================

do $$
declare
  v_hoy     date := public.hoy_sv();
  v_dia     date;
  v_ventas  integer;
  v_venta   uuid;
  v_prod    record;
  v_cant    integer;
  v_hora    numeric;
  v_fecha   timestamptz;
  v_metodo  text;
  v_total   numeric(10,2);
  v_creadas integer := 0;
begin
  if exists (select 1 from public.ventas where nota = '[demo]') then
    raise exception 'Ya hay ventas de demo. Corre primero: npm run demo:borrar';
  end if;

  create schema if not exists demo;
  create table demo.fechas_ingreso as select id, fecha_ingreso from public.productos;
  update public.productos set fecha_ingreso = v_hoy - 150 where fecha_ingreso is null or fecha_ingreso >= v_hoy - 30;

  -- Popularidad fija por producto (sale del código): pocos muy vendidos.
  create temp table popularidad on commit drop as
  select p.id, power(((abs(hashtext(p.codigo)) % 100) / 100.0), 4) * 20 + 0.05 as peso
  from public.productos p where p.estado = 'activo';
  -- Un tercio del catálogo nunca se vende en la demo (para ver estancados).
  delete from popularidad where (select abs(hashtext(codigo)) % 3 from public.productos where id = popularidad.id) = 0;

  for v_dia in select g::date from generate_series(v_hoy - 119, v_hoy, interval '1 day') g loop
    -- Ventas del día según el día de la semana (+ crecimiento leve).
    v_ventas := round(
      (case extract(isodow from v_dia)::int when 6 then 6 when 5 then 4 when 7 then 2 else 2.5 end)
      * (0.8 + (119 - (v_hoy - v_dia)) / 119.0 * 0.5)
      * (0.6 + random() * 0.8));

    for i in 1 .. v_ventas loop
      -- Producto ponderado por popularidad, que todavía tenga stock.
      select p.id, p.codigo, p.nombre, p.precio_venta, p.costo_unitario, p.es_grupal, p.stock_fisico
      into v_prod
      from popularidad w
      join public.v_productos p on p.id = w.id
      where p.stock_fisico > 0
      order by -ln(random()) / w.peso
      limit 1;
      exit when v_prod is null;

      v_cant := least(v_prod.stock_fisico, case when v_prod.es_grupal and random() < 0.3 then 2 else 1 end);
      -- Horas: pico 10–12 y 15–18.
      v_hora := case when random() < 0.45 then 10 + random() * 2.5 when random() < 0.8 then 15 + random() * 3 else 9 + random() * 10 end;
      v_fecha := (v_dia::timestamp + make_interval(secs => v_hora * 3600)) at time zone 'America/El_Salvador';
      continue when v_fecha > now();
      v_metodo := case when random() < 0.6 then 'efectivo' when random() < 0.6 then 'transferencia' else 'tarjeta' end;
      v_total := v_cant * v_prod.precio_venta;
      v_venta := gen_random_uuid();

      insert into public.ventas (id, fecha, subtotal, total, nota, monto_recibido, cambio)
      values (v_venta, v_fecha, v_total, v_total, '[demo]',
              case when v_metodo = 'efectivo' then ceil(v_total / 5) * 5 end,
              case when v_metodo = 'efectivo' then ceil(v_total / 5) * 5 - v_total end);
      insert into public.venta_items (venta_id, producto_id, codigo, nombre, cantidad, precio_unitario, costo_unitario, total_linea)
      values (v_venta, v_prod.id, v_prod.codigo, v_prod.nombre, v_cant, v_prod.precio_venta, v_prod.costo_unitario, v_total);
      if v_total > 0 then
        insert into public.venta_pagos (venta_id, metodo, monto) values (v_venta, v_metodo, v_total);
      end if;
      insert into public.movimientos_inventario (producto_id, tipo, cantidad, venta_id, fecha)
      values (v_prod.id, 'venta', -v_cant, v_venta, v_fecha);
      v_creadas := v_creadas + 1;
    end loop;
  end loop;

  raise notice 'Ventas de demo creadas: %', v_creadas;
end $$;

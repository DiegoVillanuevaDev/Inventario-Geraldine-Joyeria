-- Tests: resumen_negocio. Usa un período viejo (junio 2025) sin otras ventas y
-- productos propios, para no depender de los datos de la base local.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, aud, role, email) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'r-duena@test.local'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'r-empleada@test.local');
insert into public.perfiles (id, nombre, rol) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'R dueña', 'duena'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'R empleada', 'empleada');

-- Productos de prueba
insert into public.productos (id, codigo, nombre, es_grupal, precio_venta, costo_unitario, fecha_ingreso) values
  ('cccccccc-0000-0000-0000-000000000001', 'ARE-9801', 'Aretes test A', false, 10, 4, '2025-01-01'),
  ('cccccccc-0000-0000-0000-000000000002', 'ANI-9801', 'Anillo test B', true, 5, null, '2025-01-01'),
  ('cccccccc-0000-0000-0000-000000000003', 'COL-9801', 'Collar dormido', true, 100, 90000, '2025-01-01'),
  ('cccccccc-0000-0000-0000-000000000004', 'PUL-9801', 'Pulsera que vuela', true, 8, 2, '2025-01-01');
insert into public.movimientos_inventario (producto_id, tipo, cantidad, motivo) values
  ('cccccccc-0000-0000-0000-000000000001', 'carga_inicial', 10, 't'),
  ('cccccccc-0000-0000-0000-000000000002', 'carga_inicial', 10, 't'),
  ('cccccccc-0000-0000-0000-000000000003', 'carga_inicial', 2, 't'),
  ('cccccccc-0000-0000-0000-000000000004', 'carga_inicial', 1, 't');

-- Ventas: junio 2025 (período) y mayo 2025 (anterior).
create function pg_temp.venta(p_id uuid, p_fecha timestamptz, p_prod uuid, p_cant int, p_precio numeric, p_costo numeric, p_metodo text,
                              p_estado text default 'completada')
returns void language plpgsql as $f$
begin
  insert into public.ventas (id, fecha, subtotal, total, estado, anulada_en)
  values (p_id, p_fecha, p_cant * p_precio, p_cant * p_precio, p_estado, case when p_estado = 'anulada' then p_fecha end);
  insert into public.venta_items (venta_id, producto_id, codigo, nombre, cantidad, precio_unitario, costo_unitario, total_linea)
  select p_id, p_prod, p.codigo, p.nombre, p_cant, p_precio, p_costo, p_cant * p_precio from public.productos p where p.id = p_prod;
  insert into public.venta_pagos (venta_id, metodo, monto) values (p_id, p_metodo, p_cant * p_precio);
end $f$;

-- Junio: 3 ventas completadas ($20 + $10 + $10 = $40) y 1 anulada.
select pg_temp.venta(gen_random_uuid(), '2025-06-02 10:30-06', 'cccccccc-0000-0000-0000-000000000001', 2, 10, 4, 'efectivo');  -- lunes
select pg_temp.venta(gen_random_uuid(), '2025-06-07 15:10-06', 'cccccccc-0000-0000-0000-000000000002', 2, 5, null, 'tarjeta');  -- sábado
select pg_temp.venta(gen_random_uuid(), '2025-06-07 15:40-06', 'cccccccc-0000-0000-0000-000000000001', 1, 10, 4, 'efectivo');  -- sábado
select pg_temp.venta(gen_random_uuid(), '2025-06-09 11:00-06', 'cccccccc-0000-0000-0000-000000000001', 5, 10, 4, 'efectivo', 'anulada');
-- Mayo: 1 venta de $10.
select pg_temp.venta(gen_random_uuid(), '2025-05-05 12:00-06', 'cccccccc-0000-0000-0000-000000000001', 1, 10, 4, 'efectivo');
-- Pulsera: 600 vendidas en 60 días y queda 1 → se acaba hoy. Vende mucho más
-- que cualquier producto real, así queda primera aunque la base tenga datos.
select pg_temp.venta(gen_random_uuid(), now() - interval '3 days', 'cccccccc-0000-0000-0000-000000000004', 600, 8, 2, 'efectivo');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok($$select public.resumen_negocio('2025-06-01', '2025-06-30')$$, '42501', null, 'empleada: no ve el resumen');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated"}', true);
create temp table r on commit drop as select public.resumen_negocio('2025-06-01', '2025-06-30') as j;

select is((select (j #>> '{totales,monto}')::numeric from r), 40.00, 'monto del mes sin anuladas');
select is((select (j #>> '{totales,ventas}')::int from r), 3, '3 ventas');
select is((select (j #>> '{totales,anuladas}')::int from r), 1, '1 anulada');
select is((select (j #>> '{totales,piezas}')::int from r), 5, '5 piezas');
select is((select (j #>> '{totales,ticket_promedio}')::numeric from r), 13.33, 'ticket promedio');
select is((select (j #>> '{totales,ganancia}')::numeric from r), 18.00, 'ganancia solo con costo: 3 × (10 − 4)');
select is((select (j #>> '{totales,monto_sin_costo}')::numeric from r), 10.00, 'ventas sin costo conocido');
select is((select (j #>> '{anterior,monto}')::numeric from r), 10.00, 'mes anterior');
select is((select jsonb_array_length(j -> 'por_dia') from r), 30, 'un punto por día');
select is((select (j #>> '{por_dia,6,monto}')::numeric from r), 20.00, 'el 7 de junio vendió $20');
select is((select (j #>> '{por_dia_semana,5,ventas}')::int from r), 2, 'sábado: 2 ventas');
select is((select (j #>> '{por_dia_semana,0,monto}')::numeric from r), 20.00, 'lunes: $20');
select is((select jsonb_agg(e -> 'hora') from r, jsonb_array_elements(j -> 'por_hora') e), '[10, 15]'::jsonb, 'horas con ventas');
select is((select j #>> '{por_categoria,0,prefijo}' from r), 'ARE', 'aretes es la categoría que más vende');
select is((select (j #>> '{por_metodo,0,monto}')::numeric from r), 30.00, 'efectivo $30');
select is((select j #>> '{top_productos,0,codigo}' from r), 'ARE-9801', 'producto más vendido');
select is((select (j #>> '{top_productos,0,piezas}')::int from r), 3, 'piezas del más vendido');
select is((select jsonb_array_length(j -> 'meses') from r), 6, '6 meses de tendencia');
select is((select (j #>> '{meses,4,monto}')::numeric from r), 10.00, 'mayo en la tendencia');

-- Listas de hoy
select is((select j #>> '{reponer,0,codigo}' from r), 'PUL-9801', 'reponer: la pulsera se agota pronto');
select ok((select (j #>> '{reponer,0,sugerido}')::int from r) > 0, 'sugiere cuántas pedir');
select is((select j #>> '{estancados,productos,0,codigo}' from r), 'COL-9801', 'estancado: collar sin ventas desde enero');

select throws_ok($$select public.resumen_negocio('2025-06-30', '2025-06-01')$$, '22023', null, 'período al revés');

select * from finish();
rollback;

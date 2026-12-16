-- Tests: marcar_etiquetas_impresas y el bucket privado de respaldos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-000000000011', 'authenticated', 'authenticated', 't-duena-et@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000012', 'authenticated', 'authenticated', 't-empleada-et@test.local');
insert into public.perfiles (id, nombre, rol) values
  ('aaaaaaaa-0000-0000-0000-000000000011', 'Test dueña', 'duena'),
  ('aaaaaaaa-0000-0000-0000-000000000012', 'Test empleada', 'empleada');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000011","role":"authenticated"}', true);

-- Dos productos con entradas sin etiqueta; uno de ellos con dos entradas.
create temp table ids on commit drop as
select public.guardar_producto('{"codigo":"ARE-9901","nombre":"Aretes test","precio_venta":10}'::jsonb, null, 3) as a,
       public.guardar_producto('{"codigo":"COL-9901","nombre":"Collar test","precio_venta":20,"es_grupal":false}'::jsonb, null, 2) as b;
insert into public.movimientos_inventario (producto_id, tipo, cantidad, motivo)
select a, 'entrada', 4, 'Otra entrada' from ids;

select is((select piezas_pendientes from public.v_etiquetas_pendientes where producto_id = (select a from ids)), 7,
  'las dos entradas suman 7 pendientes');

select is(public.marcar_etiquetas_impresas(array[(select a from ids)]), 7, 'marca las 7 piezas');
select is((select count(*)::int from public.v_etiquetas_pendientes where producto_id = (select a from ids)), 0,
  'ya no está pendiente');
select is((select piezas_pendientes from public.v_etiquetas_pendientes where producto_id = (select b from ids)), 2,
  'el otro producto sigue pendiente');
select is(public.marcar_etiquetas_impresas(array[(select a from ids)]), 0, 'marcar otra vez no hace nada');
select is(public.marcar_etiquetas_impresas(null), 0, 'sin productos no marca nada');
select is(public.stock_fisico((select a from ids)), 7, 'el stock no cambia');

-- Solo las que se imprimieron: 5 + 4 pendientes, se pegan 2 y luego 5.
insert into public.movimientos_inventario (producto_id, tipo, cantidad, motivo)
select a, 'entrada', n, 'Nueva' from ids, unnest(array[5, 4]) n;
create function pg_temp.pendientes() returns integer language sql as
$$ select coalesce((select piezas_pendientes from public.v_etiquetas_pendientes where producto_id = (select a from ids)), 0) $$;
create function pg_temp.pegar(n integer) returns integer language sql as
$$ select public.marcar_etiquetas_pegadas(jsonb_build_array(jsonb_build_object('producto_id', (select a from ids), 'cantidad', n))) $$;
select is(pg_temp.pegar(2), 2, 'marca 2 de 9');
select is(pg_temp.pendientes(), 7, 'quedan 7 pendientes');
select is(pg_temp.pegar(5), 5, 'marca 5 más, entre dos entradas');
select is(pg_temp.pendientes(), 2, 'quedan 2');
select is(pg_temp.pegar(99), 2, 'nunca marca más de las pendientes');
select is(pg_temp.pendientes(), 0, 'ya no queda ninguna');

-- Una empleada no marca etiquetas.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000012","role":"authenticated"}', true);
select throws_ok(format('select public.marcar_etiquetas_impresas(array[%L::uuid])', (select b from ids)), '42501', null,
  'empleada: no puede marcar');

-- Respaldos: solo la dueña/admin ve los archivos.
insert into storage.objects (bucket_id, name) values ('respaldos', 'respaldo-test-2099-01-01.xlsx');
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'respaldos' and name like 'respaldo-test-%'), 0,
  'empleada: no ve los respaldos');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000011","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'respaldos' and name like 'respaldo-test-%'), 1,
  'dueña: ve los respaldos');
reset role;

select * from finish();
rollback;

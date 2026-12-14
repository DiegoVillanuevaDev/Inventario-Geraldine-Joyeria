-- Tests: guardar_producto (crear/editar desde la app).
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 't-duena@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 't-empleada@test.local');
insert into public.perfiles (id, nombre, rol) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Test dueña', 'duena'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Test empleada', 'empleada');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);

select is(public.slug_texto('Aretes Cisne Rosé'), 'aretes-cisne-rose', 'slug sin acentos');

create temp table p on commit drop as
select public.guardar_producto('{
  "codigo":"are-9701","nombre":"  Aretes luna  ","precio_venta":12.5,"costo_unitario":4,
  "modelo":"Aretes Luna","proveedor":"Proveedor T","descripcion":"Aretes de luna","origen":"comprada"
}'::jsonb, null, 3) as id;

select is((select codigo from public.productos where id = (select id from p)), 'ARE-9701', 'código en mayúsculas');
select is((select nombre from public.productos where id = (select id from p)), 'Aretes luna', 'nombre sin espacios');
select is((select es_grupal from public.productos where id = (select id from p)), false, 'aretes: individual por la categoría');
select is((select fecha_ingreso from public.productos where id = (select id from p)), public.hoy_sv(), 'fecha de ingreso = hoy');
select is((select descripcion_estado from public.productos where id = (select id from p)), 'aprobada', 'descripción aprobada');
select is(public.stock_fisico((select id from p)), 3, 'stock inicial');
select results_eq(
  $$select tipo, cantidad, costo_unitario from public.movimientos_inventario where producto_id = (select id from p)$$,
  $$values ('entrada'::text, 3, 4.00::numeric)$$,
  'el stock inicial es una entrada con costo');
select is((select count(*)::int from public.v_etiquetas_pendientes where producto_id = (select id from p)), 1,
  'queda pendiente de etiqueta');
select is((select m.nombre from public.productos x join public.modelos m on m.id = x.modelo_id where x.id = (select id from p)),
  'Aretes Luna', 'crea el modelo');

-- Reusar modelo (otro nombre en mayúsculas) y stand por defecto en anillos.
select isnt(public.guardar_producto('{"codigo":"ANI-9701","nombre":"Anillos","precio_venta":5,"modelo":"ARETES LUNA"}'::jsonb), null,
  'crea sin stock inicial');
select is((select count(*)::int from public.modelos where slug = 'aretes-luna'), 1, 'reusa el modelo existente');
select is((select es_grupal from public.productos where codigo = 'ANI-9701'), true, 'anillos: stand por la categoría');
select is(public.stock_fisico((select id from public.productos where codigo = 'ANI-9701')), 0, 'sin movimientos');

select throws_ok($$select public.guardar_producto('{"codigo":"ARE-9701","nombre":"x","precio_venta":1}'::jsonb)$$,
  '23505', null, 'código repetido');

-- Editar: solo cambia lo que viene.
select public.guardar_producto('{"precio_venta":15,"modelo":null,"estado":"archivado"}'::jsonb, (select id from p));
select results_eq(
  $$select precio_venta, modelo_id is null, estado, nombre, costo_unitario from public.productos where id = (select id from p)$$,
  $$values (15.00::numeric, true, 'archivado'::text, 'Aretes luna'::text, 4.00::numeric)$$,
  'edita precio, quita modelo y archiva sin tocar lo demás');

select throws_ok($$select public.guardar_producto('{"codigo":"ARE-9702"}'::jsonb, (select id from p))$$,
  '23514', null, 'no cambia el código si ya tiene movimientos');
select lives_ok($$select public.guardar_producto('{"codigo":"ANI-9702"}'::jsonb, (select id from public.productos where codigo = 'ANI-9701'))$$,
  'sí cambia el código si no tiene movimientos');

select throws_ok($$select public.guardar_producto('{"codigo":"ARE-9703","nombre":"x","precio_venta":1}'::jsonb, null, -1)$$,
  '22023', null, 'stock inicial negativo');

-- La empleada no crea ni edita.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok($$select public.guardar_producto('{"codigo":"ARE-9704","nombre":"x","precio_venta":1}'::jsonb)$$,
  '42501', null, 'empleada: no autorizado');

select * from finish();
rollback;

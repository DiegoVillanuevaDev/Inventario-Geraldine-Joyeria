-- Tests: catálogo público y apartados.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-000000000021', 'authenticated', 'authenticated', 't-duena-ap@test.local');
insert into public.perfiles (id, nombre, rol) values
  ('aaaaaaaa-0000-0000-0000-000000000021', 'Test dueña', 'duena');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000021","role":"authenticated"}', true);

-- Tres productos: uno con 2 piezas y foto pública, otro sin foto pública, otro archivado.
create temp table t on commit drop as
select public.guardar_producto('{"codigo":"ARE-9601","nombre":"Aretes web","precio_venta":10,"costo_unitario":3,"es_grupal":false}'::jsonb, null, 2) as a,
       public.guardar_producto('{"codigo":"ARE-9602","nombre":"Aretes sin foto","precio_venta":8,"es_grupal":false}'::jsonb, null, 5) as b,
       public.guardar_producto('{"codigo":"ARE-9603","nombre":"Aretes viejos","precio_venta":8,"es_grupal":false}'::jsonb, null, 5) as c;
insert into public.producto_fotos (producto_id, ruta, publica, ruta_catalogo)
select a, 'ARE-9601/1.jpg', true, 'ARE-9601/1.webp' from t
union all select c, 'ARE-9603/1.jpg', true, 'ARE-9603/1.webp' from t
union all select b, 'ARE-9602/1.jpg', false, null from t;
select public.guardar_producto('{"estado":"archivado"}'::jsonb, (select c from t));
grant select on t to anon;

-- ---------------------------------------------------------------- visitante
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.headers', '{"x-forwarded-for":"10.0.0.1"}', true);

select is((select count(*)::int from public.catalogo_productos() where codigo like 'ARE-96%'), 1,
  'catálogo: solo el activo con foto pública');
select is((select disponible from public.catalogo_productos() where codigo = 'ARE-9601'), 2, 'disponible 2');
select is((select fotos from public.catalogo_productos() where codigo = 'ARE-9601'), array['ARE-9601/1.webp'],
  'solo rutas del bucket público');
select is(public.catalogo_producto('are-9601') ->> 'codigo', 'ARE-9601', 'ficha por código (minúsculas)');
select ok(public.catalogo_producto('ARE-9601') ? 'precio' and not (public.catalogo_producto('ARE-9601') ? 'costo_unitario'),
  'la ficha no trae el costo');
select is(public.catalogo_producto('ARE-9603'), null, 'archivado: no existe para la web');
select is(public.catalogo_tienda() ->> 'whatsapp', '50379388098', 'datos de la tienda');
select throws_ok('select count(*) from public.productos', '42501', null, 'anon no lee tablas');
select throws_ok('select count(*) from public.apartados', '42501', null, 'anon no lee apartados');

select is((public.crear_apartado('  Ana  López ', '7123-4567',
  '[{"codigo":"ARE-9601","cantidad":1}]'::jsonb, 'La recojo mañana') ->> 'total')::numeric, 10.00,
  'apartar 1 pieza');
select throws_ok($$select public.crear_apartado('Ana', '71234567', '[{"codigo":"ARE-9601","cantidad":1}]')$$,
  '22023', null, 'mismo número: un solo apartado vigente');
select throws_ok($$select public.crear_apartado('Bea', '72222222', '[{"codigo":"ARE-9601","cantidad":2}]')$$,
  '22023', null, 'no se aparta más de lo disponible');
select throws_ok($$select public.crear_apartado('Bea', '72222222', '[{"codigo":"ARE-9601","cantidad":4}]')$$,
  '22023', null, 'máximo 3 piezas');
select throws_ok($$select public.crear_apartado('Bea', '72222222', '[{"codigo":"ARE-9602","cantidad":1}]')$$,
  '22023', null, 'sin foto pública no se aparta');
select throws_ok($$select public.crear_apartado('B', '72222222', '[{"codigo":"ARE-9601","cantidad":1}]')$$,
  '22023', null, 'nombre requerido');
select throws_ok($$select public.crear_apartado('Bea', '123', '[{"codigo":"ARE-9601","cantidad":1}]')$$,
  '22023', null, 'número inválido');
select throws_ok($$select public.confirmar_apartado(gen_random_uuid())$$, '42501', null, 'anon no confirma');
select is((select disponible from public.catalogo_productos() where codigo = 'ARE-9601'), 1,
  'la reserva baja lo disponible en la web');
reset role;

-- ---------------------------------------------------------------- panel
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000021","role":"authenticated"}', true);
create temp table ap on commit drop as select * from public.apartados where whatsapp = '50371234567';

select is((select nombre from ap), 'Ana López', 'nombre limpio');
select is((select estado from ap), 'pendiente', 'empieza pendiente');
select ok((select expira_en from ap) between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute',
  'vence en 24 h');
select results_eq($$select stock_fisico, reservado, disponible from public.v_stock where producto_id = (select a from t)$$,
  $$values (2, 1, 1)$$, 'físico 2, reservado 1, disponible 1');

-- Vence: deja de reservar.
update public.apartados set expira_en = now() - interval '1 minute' where id = (select id from ap);
select is((select reservado from public.v_stock where producto_id = (select a from t)), 0, 'vencido no reserva');
select lives_ok($$select public.confirmar_apartado((select id from ap))$$, 'confirmar uno vencido si hay stock');
select is((select reservado from public.v_stock where producto_id = (select a from t)), 1, 'confirmado reserva sin vencer');

-- Vender lo apartado.
select is((public.vender_apartado((select id from ap), 'bbbbbbbb-0000-0000-0000-000000000096', 'efectivo') ->> 'total')::numeric,
  10.00, 'cobrar el apartado');
select results_eq($$select origen, canal, apartado_id from public.ventas where id = 'bbbbbbbb-0000-0000-0000-000000000096'$$,
  $$select 'apartado'::text, 'web'::text, (select id from ap)$$, 'la venta queda ligada al apartado');
select results_eq($$select stock_fisico, reservado from public.v_stock where producto_id = (select a from t)$$,
  $$values (1, 0)$$, 'sale del stock y ya no está reservado');
select is((select estado from public.apartados where id = (select id from ap)), 'vendido', 'apartado vendido');
select throws_ok($$select public.liberar_apartado((select id from ap))$$, '22023', null, 'no se libera uno vendido');

select * from finish();
rollback;

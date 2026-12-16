-- Tests: permisos y RLS por rol.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 't-duena@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 't-empleada@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 't-extrana@test.local');
insert into public.perfiles (id, nombre, rol) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Test dueña', 'duena'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Test empleada', 'empleada');
-- ...0003 no tiene perfil: cuenta de auth sin acceso al sistema.

insert into public.categorias (prefijo, nombre, orden) values ('TST', 'Pruebas', 999);
insert into public.productos (id, codigo, nombre, precio_venta) values
  ('00000000-0000-0000-0000-000000000001', 'TST-001', 'a', 10.00);
insert into public.movimientos_inventario (producto_id, tipo, cantidad)
values ('00000000-0000-0000-0000-000000000001', 'carga_inicial', 5);

-- ======================================================================= anon
set local role anon;
select throws_ok($$select * from public.productos$$, '42501', null, 'anon no lee productos');
select throws_ok($$select * from public.ventas$$, '42501', null, 'anon no lee ventas');
select throws_ok($$select public.siguiente_codigo('TST')$$, '42501', null, 'anon no ejecuta funciones');
reset role;

-- ====================================================== autenticado sin perfil
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000003","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.productos), 0, 'sin perfil no ve productos');
select throws_ok($$select public.registrar_venta(gen_random_uuid(),
  '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":1}]', 'efectivo')$$,
  '42501', null, 'sin perfil no puede vender');
reset role;

-- ===================================================================== dueña
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select ok((select count(*) from public.productos) > 0, 'la dueña ve productos');
select lives_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-002', 'b', 1)$$,
  'la dueña crea productos');
select throws_ok($$insert into public.movimientos_inventario (producto_id, tipo, cantidad)
  values ('00000000-0000-0000-0000-000000000001', 'entrada', 100)$$,
  '42501', null, 'nadie escribe movimientos directo (solo por funciones)');
select throws_ok($$insert into public.ventas (id, subtotal, total) values (gen_random_uuid(), 1, 1)$$,
  '42501', null, 'nadie escribe ventas directo (solo por registrar_venta)');
select throws_ok($$delete from public.productos where codigo = 'TST-001'$$,
  '42501', null, 'los productos no se borran (se archivan)');
reset role;

-- ================================================================== empleada
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$select public.registrar_venta('d0000000-0000-0000-0000-000000000001',
  '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":1}]', 'efectivo')$$,
  'la empleada puede vender');
select throws_ok($$select public.anular_venta('d0000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'la empleada no puede anular ventas');
select throws_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-003', 'c', 1)$$,
  '42501', null, 'la empleada no crea productos');
reset role;

-- ================================================================== velocidad
-- es_personal()/es_gestor()/auth.uid() siempre dentro de (select …): si no, se
-- llaman una vez por fila y las pantallas se vuelven lentas con los años.
select is_empty($$
  select schemaname, tablename, policyname from pg_policies
  where schemaname in ('public', 'storage')
    and regexp_replace(coalesce(qual, '') || coalesce(with_check, ''), 'SELECT (auth\.uid|(public\.)?es_(personal|gestor))\(\)', '', 'g')
        ~ '(auth\.uid|es_(personal|gestor))\(\)'
$$, 'las políticas revisan el permiso una vez por consulta');

select * from finish();
rollback;

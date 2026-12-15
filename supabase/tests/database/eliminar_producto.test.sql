-- Tests: eliminar_producto (solo piezas sin ventas ni apartados).
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 't-duena@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 't-empleada@test.local');
insert into public.perfiles (id, nombre, rol) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Test dueña', 'duena'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Test empleada', 'empleada');
insert into public.categorias (prefijo, nombre, orden) values ('TST', 'Pruebas', 999);

insert into public.productos (id, codigo, nombre, precio_venta) values
  ('00000000-0000-0000-0000-000000000001', 'TST-001', 'Vendida', 10),
  ('00000000-0000-0000-0000-000000000002', 'TST-002', 'Apartada', 10),
  ('00000000-0000-0000-0000-000000000003', 'TST-003', 'Creada por error', 10);
insert into public.movimientos_inventario (producto_id, tipo, cantidad, motivo) values
  ('00000000-0000-0000-0000-000000000001', 'entrada', 5, null),
  ('00000000-0000-0000-0000-000000000002', 'entrada', 5, null),
  ('00000000-0000-0000-0000-000000000003', 'entrada', 5, null),
  ('00000000-0000-0000-0000-000000000003', 'ajuste', -1, 'Conteo');
insert into public.producto_fotos (producto_id, ruta, orden, publica, ruta_catalogo) values
  ('00000000-0000-0000-0000-000000000003', 'TST-003/a.webp', 0, true, 'TST-003/a.webp'),
  ('00000000-0000-0000-0000-000000000003', 'TST-003/b.webp', 1, false, null);
insert into public.apartados (id, nombre, whatsapp, expira_en)
values ('cccccccc-0000-0000-0000-000000000001', 'Clienta', '50370000000', now() + interval '1 day');
insert into public.apartado_items (apartado_id, producto_id, codigo, nombre, precio, cantidad)
values ('cccccccc-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'TST-002', 'Apartada', 10, 1);

-- Sin permiso.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok($$select * from public.eliminar_producto('00000000-0000-0000-0000-000000000003')$$,
  '42501', null, 'empleada: no elimina');
select is(has_function_privilege('anon', 'public.eliminar_producto(uuid)', 'execute'), false, 'anon: no puede ni llamarla');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.registrar_venta('b0000000-0000-0000-0000-000000000001',
  '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":1}]', 'efectivo');

-- Con historial: no.
select throws_ok($$select * from public.eliminar_producto('00000000-0000-0000-0000-000000000001')$$,
  '23503', null, 'con ventas: no se elimina');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000001'), 4, 'con ventas: su stock queda igual');
select throws_ok($$select * from public.eliminar_producto('00000000-0000-0000-0000-000000000002')$$,
  '23503', null, 'con apartados: no se elimina');
select throws_ok($$select * from public.eliminar_producto('00000000-0000-0000-0000-0000000000ff')$$,
  '22023', null, 'producto inexistente');

-- Creada por error: sí.
select results_eq(
  $$select ruta, ruta_catalogo from public.eliminar_producto('00000000-0000-0000-0000-000000000003') order by ruta$$,
  $$values ('TST-003/a.webp'::text, 'TST-003/a.webp'::text), ('TST-003/b.webp', null)$$,
  'elimina y devuelve sus fotos');
select is((select count(*) from public.productos where codigo = 'TST-003'), 0::bigint, 'ya no está');
select is((select count(*) from public.movimientos_inventario where producto_id = '00000000-0000-0000-0000-000000000003'), 0::bigint, 'ni sus movimientos');
select is((select count(*) from public.producto_fotos where ruta like 'TST-003/%'), 0::bigint, 'ni sus fotos');
select is(public.siguiente_codigo('TST'), 'TST-003', 'el código queda libre');
select is((select count(*) from public.productos where categoria = 'TST'), 2::bigint, 'los demás productos siguen');

-- Los movimientos siguen protegidos fuera de la función.
select throws_ok($$delete from public.movimientos_inventario where producto_id = '00000000-0000-0000-0000-000000000002'$$,
  '42501', null, 'borrar movimientos a mano sigue prohibido');
select set_config('gery.eliminando_producto', '00000000-0000-0000-0000-000000000001', true);
select throws_ok($$delete from public.movimientos_inventario where producto_id = '00000000-0000-0000-0000-000000000001' and venta_id is not null$$,
  '42501', null, 'un movimiento de venta no se borra nunca');

select * from finish();
rollback;

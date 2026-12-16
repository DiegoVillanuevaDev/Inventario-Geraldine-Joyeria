-- Tests: entradas, ajustes y conteos que no se duplican al reintentar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 't-duena@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 't-empleada@test.local');
insert into public.perfiles (id, nombre, rol) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Test dueña', 'duena'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Test empleada', 'empleada');
insert into public.categorias (prefijo, nombre, orden) values ('TST', 'Pruebas', 999);
insert into public.productos (id, codigo, nombre, precio_venta) values
  ('00000000-0000-0000-0000-000000000001', 'TST-001', 'Uno', 10),
  ('00000000-0000-0000-0000-000000000002', 'TST-002', 'Dos', 10);

-- Permisos.
select is(has_function_privilege('anon', 'public.contar_stock(uuid, integer, text, uuid)', 'execute'), false, 'anon: no cuenta stock');
select is(has_function_privilege('anon', 'public.registrar_entrada(jsonb, text, timestamptz, uuid)', 'execute'), false, 'anon: no registra entradas');
select is(has_function_privilege('anon', 'public.ajustar_stock(uuid, integer, text, uuid)', 'execute'), false, 'anon: no ajusta');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok($$select public.contar_stock('00000000-0000-0000-0000-000000000001', 5)$$, '42501', null, 'empleada: no cuenta stock');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- Entrada.
select is(public.registrar_entrada('[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":10}]',
  p_operacion_id => 'dddddddd-0000-0000-0000-000000000001'), 10, 'entrada');
select is(public.registrar_entrada('[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":10}]',
  p_operacion_id => 'dddddddd-0000-0000-0000-000000000001'), 10, 'reintento: misma respuesta');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000001'), 10, 'reintento: no suma dos veces');
select is((select piezas_pendientes from public.v_etiquetas_pendientes where codigo = 'TST-001'), 10, 'ni duplica etiquetas pendientes');
select public.registrar_entrada('[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":2},{"producto_id":"00000000-0000-0000-0000-000000000002","cantidad":3}]',
  p_operacion_id => 'dddddddd-0000-0000-0000-000000000002');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000001') + public.stock_fisico('00000000-0000-0000-0000-000000000002'), 15,
  'otra operación con varios productos sí suma');
select public.registrar_entrada('[{"producto_id":"00000000-0000-0000-0000-000000000002","cantidad":1}]');
select public.registrar_entrada('[{"producto_id":"00000000-0000-0000-0000-000000000002","cantidad":1}]');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000002'), 5, 'sin id funciona como antes');

-- Ajuste.
select is(
  public.ajustar_stock('00000000-0000-0000-0000-000000000001', -2, 'Rota', 'dddddddd-0000-0000-0000-000000000003'),
  public.ajustar_stock('00000000-0000-0000-0000-000000000001', -2, 'Rota', 'dddddddd-0000-0000-0000-000000000003'),
  'ajuste repetido: devuelve el mismo movimiento');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000001'), 10, 'ajuste repetido: resta una sola vez');

-- Conteo.
select public.registrar_venta('b0000000-0000-0000-0000-000000000001',
  '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":1}]', 'efectivo');
select is(public.contar_stock('00000000-0000-0000-0000-000000000001', 7, null, 'dddddddd-0000-0000-0000-000000000004'), -2,
  'conteo: la diferencia sale del stock actual (9), no del que se veía (10)');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000001'), 7, 'conteo: queda en lo contado');
select is(public.contar_stock('00000000-0000-0000-0000-000000000001', 7, null, 'dddddddd-0000-0000-0000-000000000004'), -2, 'conteo repetido: misma respuesta');
select is(public.contar_stock('00000000-0000-0000-0000-000000000001', 7), 0, 'conteo que coincide: nada que corregir');
select is((select count(*) from public.movimientos_inventario where producto_id = '00000000-0000-0000-0000-000000000001' and tipo = 'ajuste'), 2::bigint,
  'conteo que coincide: no deja movimiento');
select throws_ok($$select public.contar_stock('00000000-0000-0000-0000-000000000001', -1)$$, '22023', null, 'conteo negativo: no');
select throws_ok($$select public.contar_stock('00000000-0000-0000-0000-0000000000ff', 1)$$, '22023', null, 'producto inexistente');
select throws_ok($$update public.movimientos_inventario set operacion_id = null where operacion_id is not null$$, '42501', null, 'el id no se edita');

select * from finish();
rollback;

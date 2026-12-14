-- Tests: códigos, categorías, siguiente código y regla de publicación web.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

-- Usuaria de prueba con rol dueña.
insert into auth.users (id, aud, role, email)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 't-duena@test.local');
insert into public.perfiles (id, nombre, rol)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'Test dueña', 'duena');
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);

insert into public.categorias (prefijo, nombre, orden) values ('TST', 'Pruebas', 999);

-- ---------------------------------------------------------------- formato
select lives_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-001', 'a', 1)$$,
  'acepta código de 3 dígitos');
select lives_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-0002', 'b', 1)$$,
  'acepta código de 4 dígitos');
select lives_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-003-VE', 'c', 1)$$,
  'acepta sufijo de 2 letras');
select lives_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-003-ROS', 'd', 1)$$,
  'acepta sufijo de 3 letras (y convive con TST-003-VE)');
select throws_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-01', 'x', 1)$$,
  '23514', null, 'rechaza 2 dígitos');
select throws_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-00001', 'x', 1)$$,
  '23514', null, 'rechaza 5 dígitos');
select throws_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('tst-010', 'x', 1)$$,
  '23514', null, 'rechaza minúsculas (la app normaliza antes)');
select throws_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-010-V', 'x', 1)$$,
  '23514', null, 'rechaza sufijo de 1 letra');
select throws_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('XYZ-001', 'x', 1)$$,
  '23503', null, 'rechaza prefijo sin categoría');
select throws_ok($$insert into public.productos (codigo, nombre, precio_venta) values ('TST-001', 'x', 1)$$,
  '23505', null, 'un código es único');
select lives_ok($$insert into public.productos (codigo, nombre, precio_venta, tipo_piedra) values ('TST-004', 'x', 1, 'natural')$$,
  'acepta piedra natural sin nombre (el importador la detecta por la descripción)');

select results_eq(
  $$select categoria, numero, sufijo from public.productos where codigo = 'TST-003-VE'$$,
  $$values ('TST'::text, 3, 'VE'::text)$$,
  'categoría, número y sufijo se derivan del código');

-- ------------------------------------------------- stand / individual
insert into public.productos (codigo, nombre, precio_venta) values ('SET-9001', 'set normal', 1), ('ANI-9001', 'anillos', 1);
insert into public.productos (codigo, nombre, precio_venta, es_grupal) values ('SET-9002', 'set en stand', 1, true);
select is((select es_grupal from public.productos where codigo = 'SET-9001'), false, 'sin indicar: un set es individual (default de la categoría)');
select is((select es_grupal from public.productos where codigo = 'ANI-9001'), true,  'sin indicar: anillos van en stand (default de la categoría)');
select is((select es_grupal from public.productos where codigo = 'SET-9002'), true,  'el valor del producto manda sobre la categoría (caso SET-043)');

-- ---------------------------------------------------------- siguiente código
insert into public.productos (codigo, nombre, precio_venta, estado) values ('TST-007', 'archivado', 1, 'archivado');
select is(public.siguiente_codigo('TST'), 'TST-008', 'siguiente código ignora sufijos y cuenta archivados');
select isnt((select archivado_en from public.productos where codigo = 'TST-007'), null, 'archivar marca archivado_en');

insert into public.productos (codigo, nombre, precio_venta) values ('TST-999', 'e', 1);
select is(public.siguiente_codigo('tst'), 'TST-1000', 'pasa a 4 dígitos después de 999 y acepta minúsculas');
select throws_ok($$select public.siguiente_codigo('QQQ')$$, '22023', null, 'categoría desconocida');

-- ------------------------------------------------- código inmutable con historia
insert into public.movimientos_inventario (producto_id, tipo, cantidad)
select id, 'carga_inicial', 5 from public.productos where codigo = 'TST-001';

select throws_ok($$update public.productos set codigo = 'TST-050' where codigo = 'TST-001'$$,
  '23514', null, 'no se cambia el código de un producto con movimientos');
select lives_ok($$update public.productos set codigo = 'TST-051' where codigo = 'TST-0002'$$,
  'sí se corrige el código de un producto sin movimientos');

-- ------------------------------------------------------------ visible en web
select is((select visible_web from public.v_productos where codigo = 'TST-001'), false,
  'sin fotos no sale en la web');

insert into public.producto_fotos (producto_id, ruta, publica)
select id, 'test/TST-001-carton.jpg', false from public.productos where codigo = 'TST-001';
select is((select visible_web from public.v_productos where codigo = 'TST-001'), false,
  'con solo una foto no pública (cartón de otra marca) no sale en la web');

insert into public.producto_fotos (producto_id, ruta, publica, orden)
select id, 'test/TST-001.jpg', true, 1 from public.productos where codigo = 'TST-001';
select is((select visible_web from public.v_productos where codigo = 'TST-001'), true,
  'activo + stock + 1 foto pública → sale en la web');
select is((select fotos_publicas from public.v_productos where codigo = 'TST-001'), 1, 'cuenta fotos públicas');

insert into public.producto_fotos (producto_id, ruta, publica)
select id, 'test/TST-051.jpg', true from public.productos where codigo = 'TST-051';
select is((select visible_web from public.v_productos where codigo = 'TST-051'), false,
  'sin stock no sale en la web aunque tenga foto pública');

select is((select accion from public.v_fotos_por_sincronizar where ruta = 'test/TST-001.jpg'), 'publicar',
  'foto pública sin copia en el bucket catalogo queda por sincronizar');
update public.producto_fotos set ruta_catalogo = 'TST-001/x.webp' where ruta = 'test/TST-001.jpg';
select is((select count(*)::int from public.v_fotos_por_sincronizar where producto_id =
  (select id from public.productos where codigo = 'TST-001')), 0, 'con su copia pública ya no está pendiente');

-- ----------------------------------------------- etiquetas "todo el stock"
insert into public.movimientos_inventario (producto_id, tipo, cantidad)
select id, 'carga_inicial', 20 from public.productos where codigo = 'ANI-9001';
select is((select etiquetas from public.v_etiquetas_todo_stock where codigo = 'TST-001'), 5,
  'individual: una etiqueta por pieza');
select results_eq($$select etiquetas, formato from public.v_etiquetas_todo_stock where codigo = 'ANI-9001'$$,
  $$values (1, 'stand'::text)$$, 'stand: una sola etiqueta grande por código');

update public.productos set estado = 'archivado' where codigo = 'TST-001';
select is((select visible_web from public.v_productos where codigo = 'TST-001'), false,
  'archivado no sale en la web');

select is((select stock_bajo from public.v_productos where codigo = 'TST-051'), true,
  'activo con stock 0 marca stock bajo (mínimo por defecto 1)');
update public.productos set stock_minimo = 0 where codigo = 'TST-051';
select is((select stock_bajo from public.v_productos where codigo = 'TST-051'), false,
  'el mínimo es editable por producto (0 = sin alerta)');
update public.productos set stock_minimo = 25 where codigo = 'ANI-9001';
select is((select stock_bajo from public.v_productos where codigo = 'ANI-9001'), true,
  'stand con 20 piezas y mínimo 25 → stock bajo');

select * from finish();
rollback;

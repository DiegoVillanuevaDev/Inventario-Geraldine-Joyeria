-- Tests: POS (registrar_venta / anular_venta), stands, descuentos, inventario.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

insert into auth.users (id, aud, role, email)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 't-duena@test.local');
insert into public.perfiles (id, nombre, rol)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'Test dueña', 'duena');
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);

insert into public.categorias (prefijo, nombre, orden) values ('TST', 'Pruebas', 999);

-- Productos de prueba con ids fijos.
--   ...0001 TST-001  individual  $10.00  stock 1
--   ...0100 TST-100  STAND       $6.00   stock 20
--   ...0200 TST-200  individual  $7.50   stock 3
insert into public.productos (id, codigo, nombre, precio_venta, costo_unitario, es_grupal) values
  ('00000000-0000-0000-0000-000000000001', 'TST-001', 'Aretes prueba',        10.00, 4.00, false),
  ('00000000-0000-0000-0000-000000000100', 'TST-100', 'Anillos stand prueba',  6.00, 2.00, true),
  ('00000000-0000-0000-0000-000000000200', 'TST-200', 'Collar prueba',         7.50, 3.00, false);

insert into public.movimientos_inventario (producto_id, tipo, cantidad) values
  ('00000000-0000-0000-0000-000000000001', 'carga_inicial', 1),
  ('00000000-0000-0000-0000-000000000100', 'carga_inicial', 20),
  ('00000000-0000-0000-0000-000000000200', 'carga_inicial', 3);

-- ===================================================================== STAND
-- Escanear el QR del stand agrega 1 pieza del código grupal.
select public.registrar_venta(
  'b0000000-0000-0000-0000-000000000001',
  '[{"producto_id":"00000000-0000-0000-0000-000000000100","cantidad":1}]', 'efectivo');

select is(public.stock_fisico('00000000-0000-0000-0000-000000000100'), 19,
  'STAND: escanear el QR del stand descuenta 1 del grupo');

-- Dos escaneos del mismo stand en un carrito.
select public.registrar_venta(
  'b0000000-0000-0000-0000-000000000002',
  '[{"producto_id":"00000000-0000-0000-0000-000000000100","cantidad":1},
    {"producto_id":"00000000-0000-0000-0000-000000000100","cantidad":1}]', 'efectivo');

select is(public.stock_fisico('00000000-0000-0000-0000-000000000100'), 17,
  'STAND: dos escaneos descuentan 2 del grupo');
select is((select count(*)::int from public.venta_items where venta_id = 'b0000000-0000-0000-0000-000000000002'), 1,
  'STAND: los escaneos repetidos se agrupan en una línea');
select results_eq(
  $$select cantidad, precio_unitario, total_linea from public.venta_items
    where venta_id = 'b0000000-0000-0000-0000-000000000002'$$,
  $$values (2, 6.00::numeric, 12.00::numeric)$$,
  'STAND: todas las piezas del stand al mismo precio');

-- ============================================================ venta normal
select is(
  (public.registrar_venta(
     'b0000000-0000-0000-0000-000000000003',
     '[{"producto_id":"00000000-0000-0000-0000-000000000200","cantidad":1}]',
     'efectivo', 'local', null, 0, null, 20) ->> 'cambio')::numeric,
  12.50::numeric, 'calcula el cambio del efectivo');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000200'), 2, 'la venta descuenta stock');
select is((select folio from (select public.venta_resumen('b0000000-0000-0000-0000-000000000003') ->> 'folio' as folio) f) ~ '^V-[0-9]{5,}$',
  true, 'el resumen trae folio legible');
select results_eq(
  $$select metodo, monto from public.venta_pagos where venta_id = 'b0000000-0000-0000-0000-000000000003'$$,
  $$values ('efectivo'::text, 7.50::numeric)$$,
  'registra el pago por el total');
select results_eq(
  $$select costo_unitario, codigo, nombre from public.venta_items where venta_id = 'b0000000-0000-0000-0000-000000000003'$$,
  $$values (3.00::numeric, 'TST-200'::text, 'Collar prueba'::text)$$,
  'la línea guarda snapshot de costo, código y nombre');
select is((select dia from public.ventas where id = 'b0000000-0000-0000-0000-000000000003'), public.hoy_sv(),
  'el día de la venta es el día local de El Salvador');

-- ============================================================ idempotencia
select is(
  (public.registrar_venta(
     'b0000000-0000-0000-0000-000000000003',
     '[{"producto_id":"00000000-0000-0000-0000-000000000200","cantidad":1}]', 'efectivo') ->> 'repetida')::boolean,
  true, 'reenviar la misma venta (reintento) devuelve la existente');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000200'), 2, 'el reintento no descuenta dos veces');

-- ======================================================= sin stock: permitida
select is(
  jsonb_array_length(public.registrar_venta(
     'b0000000-0000-0000-0000-000000000004',
     '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":2}]', 'tarjeta') -> 'advertencias'),
  1, 'vender más de lo que hay en sistema se permite con advertencia');
select is((select stock_insuficiente from public.ventas where id = 'b0000000-0000-0000-0000-000000000004'), true,
  'la venta queda marcada con stock insuficiente');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000001'), -1, 'el stock queda negativo para revisar');
select is((select stock_negativo from public.v_productos where codigo = 'TST-001'), true, 'v_productos marca stock negativo');

-- =============================================================== descuentos
select public.registrar_venta(
  'b0000000-0000-0000-0000-000000000005',
  '[{"producto_id":"00000000-0000-0000-0000-000000000200","cantidad":1},
    {"producto_id":"00000000-0000-0000-0000-000000000100","cantidad":1}]',
  'transferencia', 'instagram', 'porcentaje', 10);

select results_eq(
  $$select subtotal, descuento_total, total from public.ventas where id = 'b0000000-0000-0000-0000-000000000005'$$,
  $$values (13.50::numeric, 1.35::numeric, 12.15::numeric)$$,
  'descuento de 10 % sobre $13.50');
select is((select sum(descuento) from public.venta_items where venta_id = 'b0000000-0000-0000-0000-000000000005'), 1.35::numeric,
  'el descuento se reparte completo entre las líneas');

-- Prorrateo con residuo: $1.00 entre 3 líneas iguales.
insert into public.productos (id, codigo, nombre, precio_venta) values
  ('00000000-0000-0000-0000-000000000301', 'TST-301', 'p1', 5),
  ('00000000-0000-0000-0000-000000000302', 'TST-302', 'p2', 5),
  ('00000000-0000-0000-0000-000000000303', 'TST-303', 'p3', 5);
select public.registrar_venta(
  'b0000000-0000-0000-0000-000000000006',
  '[{"producto_id":"00000000-0000-0000-0000-000000000301","cantidad":1},
    {"producto_id":"00000000-0000-0000-0000-000000000302","cantidad":1},
    {"producto_id":"00000000-0000-0000-0000-000000000303","cantidad":1}]',
  'efectivo', 'local', 'monto', 1);
select results_eq(
  $$select sum(descuento), sum(total_linea) from public.venta_items where venta_id = 'b0000000-0000-0000-0000-000000000006'$$,
  $$values (1.00::numeric, 14.00::numeric)$$,
  'el residuo de redondeo del prorrateo no se pierde');

select throws_ok($$select public.registrar_venta(gen_random_uuid(),
  '[{"producto_id":"00000000-0000-0000-0000-000000000200","cantidad":1}]', 'efectivo', 'local', 'monto', 50)$$,
  '22023', null, 'descuento mayor que el total → error');
select throws_ok($$select public.registrar_venta(gen_random_uuid(),
  '[{"producto_id":"00000000-0000-0000-0000-000000000200","cantidad":1}]', 'efectivo', 'local', 'porcentaje', 120)$$,
  '22023', null, 'porcentaje mayor a 100 → error');

-- Regalo: 100 % de descuento → total 0, sin fila de pago.
select public.registrar_venta(
  'b0000000-0000-0000-0000-000000000007',
  '[{"producto_id":"00000000-0000-0000-0000-000000000301","cantidad":1}]', 'otro', 'local', 'porcentaje', 100);
select is((select count(*)::int from public.venta_pagos where venta_id = 'b0000000-0000-0000-0000-000000000007'), 0,
  'una venta de $0 no registra pago');

-- ============================================================== validaciones
select throws_ok($$select public.registrar_venta(gen_random_uuid(), '[]', 'efectivo')$$,
  '22023', null, 'carrito vacío → error');
select throws_ok($$select public.registrar_venta(gen_random_uuid(),
  '[{"producto_id":"00000000-0000-0000-0000-000000000200","cantidad":1}]', 'bitcoin')$$,
  '22023', null, 'método de pago inválido → error');
select throws_ok($$select public.registrar_venta(gen_random_uuid(),
  '[{"producto_id":"00000000-0000-0000-0000-000000000200","cantidad":1}]', 'efectivo', 'local', null, 0, null, 1)$$,
  '22023', null, 'efectivo recibido menor que el total → error');

-- ================================================================= anulación
select public.anular_venta('b0000000-0000-0000-0000-000000000003', 'Se equivocó de pieza');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000200'), 2,
  'anular devuelve el stock (2 tras venta 3 anulada y venta 5)');
select is((select estado from public.ventas where id = 'b0000000-0000-0000-0000-000000000003'), 'anulada', 'la venta queda anulada');
select throws_ok($$select public.anular_venta('b0000000-0000-0000-0000-000000000003')$$,
  '22023', null, 'no se anula dos veces');

-- ===================================================== inventario solo-agregar
select throws_ok($$update public.movimientos_inventario set cantidad = 99
  where producto_id = '00000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'los movimientos no se editan');
select throws_ok($$delete from public.movimientos_inventario
  where producto_id = '00000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'los movimientos no se borran');
select throws_ok($$select public.ajustar_stock('00000000-0000-0000-0000-000000000001', 1, '  ')$$,
  '22023', null, 'un ajuste sin motivo → error');
select public.ajustar_stock('00000000-0000-0000-0000-000000000001', 1, 'Conteo físico');
select is(public.stock_fisico('00000000-0000-0000-0000-000000000001'), 0, 'el ajuste corrige el stock');

-- =================================================================== entradas
select public.registrar_entrada(
  '[{"producto_id":"00000000-0000-0000-0000-000000000200","cantidad":4,"costo_unitario":3.25},
    {"producto_id":"00000000-0000-0000-0000-000000000100","cantidad":10}]');
select is((select costo_unitario from public.productos where codigo = 'TST-200'), 3.25::numeric,
  'la entrada actualiza el costo vigente');
select is((select piezas_pendientes from public.v_etiquetas_pendientes where codigo = 'TST-200'), 4,
  'entrada de producto individual → 4 etiquetas pendientes');
select is((select count(*)::int from public.v_etiquetas_pendientes where codigo = 'TST-100'), 0,
  'entrada de STAND solo suma stock, no genera etiquetas');
select public.marcar_etiquetas_impresas(array['00000000-0000-0000-0000-000000000200'::uuid]);
select is((select count(*)::int from public.v_etiquetas_pendientes where codigo = 'TST-200'), 0,
  'marcar impresas limpia las pendientes');

select * from finish();
rollback;

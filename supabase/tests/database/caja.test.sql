-- Tests: resumen y cierre de caja. Usa diferencias contra el estado previo del
-- día para no depender de los datos del seed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, aud, role, email)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 't-duena@test.local');
insert into public.perfiles (id, nombre, rol)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'Test dueña', 'duena');
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);

insert into public.categorias (prefijo, nombre, orden) values ('TST', 'Pruebas', 999);
insert into public.productos (id, codigo, nombre, precio_venta) values
  ('00000000-0000-0000-0000-000000000001', 'TST-001', 'a', 10.00),
  ('00000000-0000-0000-0000-000000000002', 'TST-002', 'b',  7.50),
  ('00000000-0000-0000-0000-000000000003', 'TST-003', 'c',  6.00);
insert into public.movimientos_inventario (producto_id, tipo, cantidad)
select id, 'carga_inicial', 10 from public.productos where categoria = 'TST';

create temp table antes on commit drop as select public.resumen_caja() as r;

select public.registrar_venta('c0000000-0000-0000-0000-000000000001',
  '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":1}]', 'efectivo');
select public.registrar_venta('c0000000-0000-0000-0000-000000000002',
  '[{"producto_id":"00000000-0000-0000-0000-000000000002","cantidad":1}]', 'transferencia');
select public.registrar_venta('c0000000-0000-0000-0000-000000000003',
  '[{"producto_id":"00000000-0000-0000-0000-000000000003","cantidad":1}]', 'tarjeta');
select public.registrar_venta('c0000000-0000-0000-0000-000000000004',
  '[{"producto_id":"00000000-0000-0000-0000-000000000003","cantidad":1}]', 'efectivo');
select public.anular_venta('c0000000-0000-0000-0000-000000000004');

-- Una venta histórica importada con fecha de hoy no debe contar en la caja.
insert into public.ventas (id, fecha, subtotal, total, origen)
values ('c0000000-0000-0000-0000-000000000099', now(), 100, 100, 'importacion');
insert into public.venta_pagos (venta_id, metodo, monto)
values ('c0000000-0000-0000-0000-000000000099', 'efectivo', 100);

create temp table despues on commit drop as select public.resumen_caja() as r;

select is(
  (select (d.r ->> 'num_ventas')::int - (a.r ->> 'num_ventas')::int from antes a, despues d), 3,
  'cuenta 3 ventas nuevas (sin la anulada ni la importada)');
select is(
  (select (d.r ->> 'num_anuladas')::int - (a.r ->> 'num_anuladas')::int from antes a, despues d), 1,
  'cuenta 1 anulada');
select is(
  (select (d.r ->> 'total_ventas')::numeric - (a.r ->> 'total_ventas')::numeric from antes a, despues d), 23.50::numeric,
  'total vendido $23.50');
select is(
  (select (d.r -> 'totales_por_metodo' ->> 'efectivo')::numeric - (a.r -> 'totales_por_metodo' ->> 'efectivo')::numeric
   from antes a, despues d), 10.00::numeric,
  'efectivo $10 (la venta anulada en efectivo no cuenta)');
select is(
  (select (d.r -> 'totales_por_metodo' ->> 'tarjeta')::numeric - (a.r -> 'totales_por_metodo' ->> 'tarjeta')::numeric
   from antes a, despues d), 6.00::numeric,
  'tarjeta $6');

-- Cierres que ya había hoy en la base (p. ej. pruebas manuales en local).
create temp table cierres_previos on commit drop as
select count(*)::int as n from public.cierres_caja where dia = public.hoy_sv();

-- Cierre con fondo de $20 y $1 de faltante.
select public.cerrar_caja(null, 20,
  20 + (select (r -> 'totales_por_metodo' ->> 'efectivo')::numeric from despues) - 1, 'Cierre de prueba');
select is((select diferencia from public.v_cierres_vigentes where dia = public.hoy_sv()), -1.00::numeric,
  'diferencia = contado - (fondo + efectivo de ventas)');

-- Volver a cerrar el mismo día agrega un cierre nuevo (sin fondo: conserva el anterior).
select public.cerrar_caja(null, null,
  20 + (select (r -> 'totales_por_metodo' ->> 'efectivo')::numeric from despues), 'Recuento');
select results_eq(
  $$select diferencia, fondo_inicial, veces_cerrado - (select n from cierres_previos) from public.v_cierres_vigentes where dia = public.hoy_sv()$$,
  $$values (0.00::numeric, 20.00::numeric, 2)$$,
  'el cierre vigente es el último, conserva el fondo y cuenta 2 cierres');
select results_eq(
  $$select diferencia from (select diferencia, cerrado_en from public.cierres_caja where dia = public.hoy_sv()
      order by cerrado_en desc limit 2) x order by cerrado_en$$,
  $$values (-1.00::numeric), (0.00::numeric)$$,
  'el historial de cierres se conserva (no se sobrescribe)');

select throws_ok($$select public.cerrar_caja(public.hoy_sv() + 1)$$, '22023', null, 'no se cierra un día futuro');

select * from finish();
rollback;

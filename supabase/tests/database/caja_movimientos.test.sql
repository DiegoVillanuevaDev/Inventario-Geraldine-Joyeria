-- Tests: gastos, retiros, ingresos y devoluciones en la caja; cobrar el total
-- que se vio en pantalla.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 't-duena@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 't-empleada@test.local');
insert into public.perfiles (id, nombre, rol) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Test dueña', 'duena'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Test empleada', 'empleada');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);

insert into public.categorias (prefijo, nombre, orden) values ('TST', 'Pruebas', 999);
insert into public.productos (id, codigo, nombre, precio_venta) values
  ('00000000-0000-0000-0000-000000000001', 'TST-001', 'a', 30.00);
insert into public.movimientos_inventario (producto_id, tipo, cantidad)
values ('00000000-0000-0000-0000-000000000001', 'carga_inicial', 50);

create function pg_temp.esperado(p_dia date default null) returns numeric language sql as
$$ select (public.resumen_caja(p_dia) ->> 'efectivo_esperado')::numeric - (public.resumen_caja(p_dia) ->> 'fondo_inicial')::numeric $$;
create function pg_temp.vender(p_id uuid, p_metodo text, p_dias integer default 0) returns void language sql as $$
  select public.registrar_venta(p_id, '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":1}]', p_metodo);
  update public.ventas set fecha = now() - make_interval(days => p_dias) where id = p_id;
$$;
create temp table base on commit drop as select pg_temp.esperado() as hoy, pg_temp.esperado(public.hoy_sv() - 3) as antes;

-- ------------------------------------------------------- gastos y retiros
select public.registrar_movimiento_caja('b0000000-0000-0000-0000-000000000001', 'gasto', 5, ' Bolsas ');
select is(pg_temp.esperado() - (select hoy from base), -5::numeric, 'un gasto baja el efectivo esperado');
select public.registrar_movimiento_caja('b0000000-0000-0000-0000-000000000001', 'gasto', 5, 'Bolsas');
select is(pg_temp.esperado() - (select hoy from base), -5::numeric, 'reintentar el mismo gasto no lo duplica');
select public.registrar_movimiento_caja('b0000000-0000-0000-0000-000000000002', 'retiro', 20, 'Al banco');
select public.registrar_movimiento_caja('b0000000-0000-0000-0000-000000000003', 'ingreso', 10, 'Cambio');
select is(pg_temp.esperado() - (select hoy from base), -15::numeric, 'retiro resta e ingreso suma');
select is((select motivo from public.caja_movimientos where id = 'b0000000-0000-0000-0000-000000000001'), 'Bolsas', 'motivo sin espacios');
select public.anular_movimiento_caja('b0000000-0000-0000-0000-000000000002');
select is(pg_temp.esperado() - (select hoy from base), 5::numeric, 'anulado ya no cuenta');
select lives_ok($$select public.anular_movimiento_caja('b0000000-0000-0000-0000-000000000002')$$, 'anular dos veces no falla');
select throws_ok($$select public.registrar_movimiento_caja(gen_random_uuid(), 'gasto', 0, 'x')$$, '22023', null, 'monto mayor que cero');
select throws_ok($$select public.registrar_movimiento_caja(gen_random_uuid(), 'gasto', 5, '  ')$$, '22023', null, 'motivo obligatorio');
select throws_ok($$select public.registrar_movimiento_caja(gen_random_uuid(), 'devolucion', 5, 'x')$$, '22023', null, 'una devolución solo sale de anular una venta');
select throws_ok($$select public.registrar_movimiento_caja(gen_random_uuid(), 'gasto', 5, 'x', public.hoy_sv() + 1)$$, '22023', null, 'no en el futuro');

-- ------------------------------------------------------------ devoluciones
update base set hoy = pg_temp.esperado(), antes = pg_temp.esperado(public.hoy_sv() - 3);
select pg_temp.vender('c0000000-0000-0000-0000-000000000001', 'efectivo', 3);
select is(pg_temp.esperado(public.hoy_sv() - 3) - (select antes from base), 30::numeric, 'la venta entró en la caja de hace 3 días');
select public.anular_venta('c0000000-0000-0000-0000-000000000001', 'Devolución', true);
select is(pg_temp.esperado() - (select hoy from base), -30::numeric, 'devolver hoy el efectivo sale de la caja de hoy');
select is(pg_temp.esperado(public.hoy_sv() - 3) - (select antes from base), 30::numeric, 'y la caja de aquel día no cambia');
select is((public.resumen_caja(public.hoy_sv() - 3) ->> 'devuelto_otro_dia')::numeric, 30::numeric, 'aquel día dice cuánto se devolvió después');

update base set hoy = pg_temp.esperado(), antes = pg_temp.esperado(public.hoy_sv() - 3);
select pg_temp.vender('c0000000-0000-0000-0000-000000000002', 'efectivo', 3);
select public.anular_venta('c0000000-0000-0000-0000-000000000002', 'Prueba');
select is(pg_temp.esperado() - (select hoy from base), 0::numeric, 'anular sin devolver no toca la caja de hoy');
select is(pg_temp.esperado(public.hoy_sv() - 3) - (select antes from base), 0::numeric, 'y la venta deja de contar en su día');

select pg_temp.vender('c0000000-0000-0000-0000-000000000003', 'efectivo');
select public.anular_venta('c0000000-0000-0000-0000-000000000003', 'Devolución', true);
select is(pg_temp.esperado() - (select hoy from base), 0::numeric, 'venta en efectivo de hoy devuelta hoy: no se resta dos veces');

select pg_temp.vender('c0000000-0000-0000-0000-000000000004', 'tarjeta');
select public.anular_venta('c0000000-0000-0000-0000-000000000004', 'Devolución', true);
select is(pg_temp.esperado() - (select hoy from base), -30::numeric, 'venta con tarjeta devuelta en efectivo: sale de la caja');
select throws_ok($$select public.anular_movimiento_caja((select id from public.caja_movimientos where venta_id = 'c0000000-0000-0000-0000-000000000004'))$$,
  '22023', null, 'la devolución de una venta no se quita suelta');

-- ------------------------------------------------------------------ cierre
select throws_ok(format('select public.cerrar_caja(null, 0, 10, null, %s)', pg_temp.esperado() + 1), '22023', null,
  'no cierra si lo esperado ya no es lo que se veía');
select public.cerrar_caja(null, 100, 100 + pg_temp.esperado(), null, 100 + pg_temp.esperado());
select results_eq(
  $$select diferencia, efectivo_salidas > 0 from public.v_cierres_vigentes where dia = public.hoy_sv()$$,
  $$values (0.00::numeric, true)$$, 'el cierre cuadra con los movimientos y los guarda');
select public.cerrar_caja(null, 0, 0, null, pg_temp.esperado());
select is((select fondo_inicial from public.v_cierres_vigentes where dia = public.hoy_sv()), 0.00::numeric,
  'borrar el fondo y volver a cerrar guarda 0, no el fondo anterior');

-- ------------------------------------------------ cobrar lo que se vio
select throws_ok($$select public.cobrar_venta('c0000000-0000-0000-0000-000000000005',
  '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":1}]', 'tarjeta', 25)$$,
  'GC001', null, 'si el precio cambió, no cobra');
select is((select count(*)::int from public.ventas where id = 'c0000000-0000-0000-0000-000000000005'), 0, 'y no queda nada guardado');
select is((public.cobrar_venta('c0000000-0000-0000-0000-000000000005',
  '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":1}]', 'tarjeta', 30) ->> 'total')::numeric, 30.00::numeric, 'con el total correcto cobra');
select is((public.cobrar_venta('c0000000-0000-0000-0000-000000000005',
  '[{"producto_id":"00000000-0000-0000-0000-000000000001","cantidad":1}]', 'tarjeta', 99) ->> 'repetida')::boolean, true, 'un reintento devuelve la venta guardada');

-- ------------------------------------------------- apartar desde la web
insert into public.producto_fotos (producto_id, ruta, publica, ruta_catalogo) values ('00000000-0000-0000-0000-000000000001', 'TST-001/a.webp', true, 'TST-001/a.webp');
set local role anon;
select throws_ok($$select public.apartar('Ana', '7000-0001', '[{"codigo":"TST-001","cantidad":1}]', 25)$$, 'GC001', null, 'clienta: con el precio viejo no aparta');
select is((public.apartar('Ana', '7000-0001', '[{"codigo":"TST-001","cantidad":1}]', 30) ->> 'total')::numeric, 30::numeric, 'clienta: con el precio de hoy sí');
select throws_ok($$select public.cobrar_venta(gen_random_uuid(), '[]', 'efectivo', 0)$$, '42501', null, 'un visitante no cobra');
select throws_ok($$select * from public.caja_movimientos$$, '42501', null, 'ni ve la caja');
reset role;

-- ---------------------------------------------------------------- permisos
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}', true);
select lives_ok($$select public.registrar_movimiento_caja(gen_random_uuid(), 'gasto', 1, 'Agua')$$, 'empleada: anota gastos de hoy');
select throws_ok($$select public.registrar_movimiento_caja(gen_random_uuid(), 'gasto', 1, 'Agua', public.hoy_sv() - 1)$$, '42501', null, 'empleada: no de otro día');

select * from finish();
rollback;

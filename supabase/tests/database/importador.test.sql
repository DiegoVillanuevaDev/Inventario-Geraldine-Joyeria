-- Tests: importar_inventario (carga inicial desde el .xlsx).
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, aud, role, email)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 't-duena@test.local');
insert into public.perfiles (id, nombre, rol)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'Test dueña', 'duena');
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- Un producto que ya existía antes de importar (debe omitirse, no pisarse).
insert into public.productos (codigo, nombre, precio_venta) values ('ARE-9500', 'Ya existía', 99);

create temp table r on commit drop as
select public.importar_inventario(
  'inventario.xlsx', 'hash-1',
  '[
    {"codigo":"ARE-9501","nombre":"Aretes cisne rosé","precio_venta":10,"costo_unitario":5,"stock":2,
     "es_grupal":false,"origen":"hecha_a_mano","descripcion":"Aretes con piedra natural","tipo_piedra":"natural",
     "modelo":"Aretes cisne","modelo_slug":"aretes-cisne"},
    {"codigo":"ARE-9502","nombre":"Aretes cisne azul","precio_venta":10,"costo_unitario":5,"stock":0,
     "es_grupal":false,"origen":"comprada","modelo":"Aretes cisne","modelo_slug":"aretes-cisne"},
    {"codigo":"SET-9543","nombre":"Set en stand","precio_venta":15,"costo_unitario":6,"stock":12,
     "es_grupal":true,"proveedor":"Mayorista X","fecha_ingreso":"2026-11-01"},
    {"codigo":"ANI-9501","nombre":"Anillos sin etiqueta","precio_venta":5,"stock":30},
    {"codigo":"CAR-9501","nombre":"Cartera","precio_venta":30,"costo_unitario":12,"stock":1,"notas":"  nota  "},
    {"codigo":"ARE-9500","nombre":"Intento de pisar","precio_venta":1,"stock":50}
  ]'::jsonb,
  '[
    {"fecha":"2026-11-20","codigo":"ARE-9501","cantidad":1,"precio_unitario":10,"descuento":1,"total":9,
     "metodo":"efectivo","canal":"instagram"},
    {"fecha":"2026-11-21","codigo":"ARE-9500","cantidad":1,"precio_unitario":99,"descuento":0,"total":99,
     "metodo":"efectivo","canal":"local"}
  ]'::jsonb,
  '[{"fila":9,"mensaje":"ejemplo de advertencia"}]'::jsonb
) as res;

select is((select (res ->> 'productos_creados')::int from r), 5, 'crea los productos nuevos');
select is((select res -> 'productos_omitidos' from r), '["ARE-9500"]'::jsonb, 'omite los códigos que ya existían');
select is((select nombre from public.productos where codigo = 'ARE-9500'), 'Ya existía', 'no pisa el producto existente');
select is(public.stock_fisico((select id from public.productos where codigo = 'ARE-9500')), 0,
  'ni le suma stock al existente');

select is(public.stock_fisico((select id from public.productos where codigo = 'ARE-9501')), 2,
  'stock final = "Stock actual" del Excel aunque haya ventas importadas');
select is((select cantidad from public.movimientos_inventario m join public.productos p on p.id = m.producto_id
           where p.codigo = 'ARE-9501' and m.tipo = 'carga_inicial'), 3,
  'carga inicial = stock actual + piezas vendidas en la hoja Ventas');
select is((select count(*)::int from public.movimientos_inventario m join public.productos p on p.id = m.producto_id
           where p.codigo = 'ARE-9502'), 0, 'producto con stock 0: se crea sin movimientos');

select is((select count(*)::int from public.modelos where slug = 'aretes-cisne'), 1, 'el modelo se crea una sola vez');
select is((select count(distinct modelo_id)::int from public.productos where codigo in ('ARE-9501', 'ARE-9502')), 1,
  'los dos colores quedan en el mismo modelo');

select is((select es_grupal from public.productos where codigo = 'SET-9543'), true, 'Etiqueta "Stand" manda sobre la categoría');
select is((select es_grupal from public.productos where codigo = 'ANI-9501'), true, 'sin Etiqueta: default de la categoría');
select is((select material from public.productos where codigo = 'ARE-9501'), 'acero inoxidable', 'joyería: acero inoxidable');
select is((select material from public.productos where codigo = 'CAR-9501'), null, 'carteras: sin material');
select results_eq($$select tipo_piedra, descripcion_estado from public.productos where codigo = 'ARE-9501'$$,
  $$values ('natural'::text, 'aprobada'::text)$$, 'piedra natural y descripción aprobada');
select is((select descripcion_estado from public.productos where codigo = 'ARE-9502'), 'vacia', 'sin descripción → vacía');
select is((select notas from public.productos where codigo = 'CAR-9501'), 'nota', 'limpia espacios en notas');
select is((select pr.nombre from public.productos p join public.proveedores pr on pr.id = p.proveedor_id
           where p.codigo = 'SET-9543'), 'Mayorista X', 'crea el proveedor');

select results_eq(
  $$select v.origen, v.total, v.dia, v.canal from public.ventas v where v.importacion_id = (select (res ->> 'importacion_id')::uuid from r)$$,
  $$values ('importacion'::text, 9.00::numeric, '2026-11-20'::date, 'instagram'::text)$$,
  'la venta importada queda con su fecha, canal y origen');
select is((select res -> 'ventas_omitidas' from r), '["ARE-9500"]'::jsonb,
  'no importa ventas de productos que ya existían');

select is((select resumen ->> 'productos_creados' from public.importaciones
           where id = (select (res ->> 'importacion_id')::uuid from r)), '5', 'guarda el resumen en importaciones');

select throws_ok($$select public.importar_inventario('inventario.xlsx', 'hash-1', '[]'::jsonb)$$,
  '23505', null, 'el mismo archivo no se importa dos veces');

-- Una venta importada con total que no cuadra se rechaza completa (transacción).
select throws_ok($$select public.importar_inventario('otro.xlsx', 'hash-2',
  '[{"codigo":"ARE-9601","nombre":"x","precio_venta":10,"stock":1}]'::jsonb,
  '[{"fecha":"2026-11-20","codigo":"ARE-9601","cantidad":1,"precio_unitario":10,"descuento":0,"total":7,"metodo":"efectivo","canal":"local"}]'::jsonb)$$,
  '23514', null, 'si algo falla no entra nada');

select * from finish();
rollback;

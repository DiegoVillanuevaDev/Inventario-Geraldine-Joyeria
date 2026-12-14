-- SOLO DESARROLLO LOCAL · Borra las ventas "[demo]" y restaura las fechas de
-- ingreso. Ver scripts/dev/demo-ventas.sql.
begin;
-- Los movimientos son "solo agregar" (trigger): aquí se desactivan los
-- triggers solo para esta limpieza local.
set local session_replication_role = replica;

delete from public.movimientos_inventario
where venta_id in (select id from public.ventas where nota = '[demo]');
delete from public.venta_pagos where venta_id in (select id from public.ventas where nota = '[demo]');
delete from public.venta_items where venta_id in (select id from public.ventas where nota = '[demo]');
delete from public.ventas where nota = '[demo]';

do $$
begin
  if to_regclass('demo.fechas_ingreso') is not null then
    update public.productos p set fecha_ingreso = f.fecha_ingreso
    from demo.fechas_ingreso f where f.id = p.id;
  end if;
end $$;
drop schema if exists demo cascade;

-- Los folios siguen desde la última venta real.
select setval(pg_get_serial_sequence('public.ventas', 'numero'),
              greatest((select max(numero) from public.ventas), 1));
commit;

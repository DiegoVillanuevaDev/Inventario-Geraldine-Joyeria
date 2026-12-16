-- =============================================================================
-- 19 · Etiquetas: marcar solo las que se imprimieron
-- =============================================================================
-- Antes "Ya están pegadas" quitaba todas las pendientes del producto aunque se
-- hubieran impreso menos. Ahora cada entrada lleva la cuenta de cuántas piezas
-- ya tienen etiqueta; cuando están todas se llena etiquetas_impresas_en.

alter table public.movimientos_inventario
  add column etiquetas_pegadas integer not null default 0 check (etiquetas_pegadas >= 0);

create or replace view public.v_etiquetas_pendientes
with (security_invoker = true) as
select
  p.id      as producto_id,
  p.codigo,
  p.nombre,
  p.precio_venta,
  sum(m.cantidad - m.etiquetas_pegadas)::integer as piezas_pendientes
from public.movimientos_inventario m
join public.productos p on p.id = m.producto_id
where m.tipo = 'entrada'
  and m.etiquetas_impresas_en is null
  and not p.es_grupal
  and p.estado = 'activo'
group by p.id, p.codigo, p.nombre, p.precio_venta;

-- p_items: [{"producto_id": uuid, "cantidad": int}]. Empieza por las entradas
-- más viejas. Devuelve cuántas piezas marcó (nunca más de las pendientes).
create function public.marcar_etiquetas_pegadas(p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item  record;
  v_mov   record;
  v_falta integer;
  v_toma  integer;
  v_total integer := 0;
begin
  perform public.exigir_gestor();

  for v_item in
    select (e ->> 'producto_id')::uuid as producto_id, sum((e ->> 'cantidad')::integer)::integer as cantidad
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e
    group by 1 order by 1
  loop
    v_falta := v_item.cantidad;
    for v_mov in
      select m.id, m.cantidad, m.etiquetas_pegadas
      from public.movimientos_inventario m
      where m.producto_id = v_item.producto_id and m.tipo = 'entrada' and m.etiquetas_impresas_en is null
      order by m.id
      for update
    loop
      exit when v_falta <= 0;
      v_toma := least(v_falta, v_mov.cantidad - v_mov.etiquetas_pegadas);
      update public.movimientos_inventario
      set etiquetas_pegadas = v_mov.etiquetas_pegadas + v_toma,
          etiquetas_impresas_en = case when v_mov.etiquetas_pegadas + v_toma >= v_mov.cantidad then now() end
      where id = v_mov.id;
      v_falta := v_falta - v_toma;
      v_total := v_total + v_toma;
    end loop;
  end loop;

  return v_total;
end;
$$;

revoke execute on function public.marcar_etiquetas_pegadas(jsonb) from public, anon;
grant execute on function public.marcar_etiquetas_pegadas(jsonb) to authenticated, service_role;

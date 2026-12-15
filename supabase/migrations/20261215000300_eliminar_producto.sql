-- =============================================================================
-- 14 · Eliminar un producto creado por error
-- =============================================================================
-- Solo si nunca se vendió ni se apartó: con historial se archiva, para no
-- descuadrar ventas, caja ni resúmenes. Se van también sus entradas y ajustes
-- de inventario. El código queda libre si era el último de su categoría.

-- Los movimientos siguen siendo solo-agregar. La única excepción es esta
-- función, que anota en la transacción qué producto está eliminando.
create or replace function public.tg_movimientos_solo_agregar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.venta_id is null
       and current_setting('gery.eliminando_producto', true) = old.producto_id::text then
      return old;
    end if;
    raise exception 'Los movimientos de inventario no se borran; registra un ajuste'
      using errcode = '42501';
  end if;

  if (new.producto_id, new.tipo, new.cantidad, new.costo_unitario, new.motivo,
      new.venta_id, new.importacion_id, new.fecha, new.usuario_id, new.creado_en)
     is distinct from
     (old.producto_id, old.tipo, old.cantidad, old.costo_unitario, old.motivo,
      old.venta_id, old.importacion_id, old.fecha, old.usuario_id, old.creado_en)
  then
    raise exception 'Los movimientos de inventario no se editan; registra un ajuste'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- Devuelve las fotos que tenía, para que la app borre los archivos.
create or replace function public.eliminar_producto(p_id uuid)
returns table (ruta text, ruta_catalogo text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigo text;
  v_fotos  jsonb;
begin
  perform public.exigir_gestor();

  -- El bloqueo evita que se venda o aparte mientras se elimina.
  select p.codigo into v_codigo from public.productos p where p.id = p_id for update;
  if v_codigo is null then
    raise exception 'Producto no encontrado' using errcode = '22023';
  end if;

  if exists (select 1 from public.venta_items i where i.producto_id = p_id)
     or exists (select 1 from public.movimientos_inventario m where m.producto_id = p_id and m.venta_id is not null)
     or exists (select 1 from public.apartado_items a where a.producto_id = p_id) then
    raise exception '% ya tiene ventas o apartados: no se puede eliminar, archívalo', v_codigo
      using errcode = '23503';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('ruta', f.ruta, 'ruta_catalogo', f.ruta_catalogo)), '[]'::jsonb)
    into v_fotos from public.producto_fotos f where f.producto_id = p_id;

  perform set_config('gery.eliminando_producto', p_id::text, true);
  delete from public.movimientos_inventario m where m.producto_id = p_id;
  perform set_config('gery.eliminando_producto', '', true);
  delete from public.productos p where p.id = p_id;  -- las fotos van en cascada

  return query select x.ruta, x.ruta_catalogo from jsonb_to_recordset(v_fotos) as x(ruta text, ruta_catalogo text);
end;
$$;

revoke execute on function public.eliminar_producto(uuid) from public, anon;
grant execute on function public.eliminar_producto(uuid) to authenticated, service_role;

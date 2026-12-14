-- =============================================================================
-- 11 · Etiquetas impresas y respaldos
-- =============================================================================

-- Marca como impresas las etiquetas pendientes (entradas sin imprimir) de los
-- productos dados. Es lo único que se puede cambiar en un movimiento (el
-- trigger movimientos_solo_agregar lo permite). Devuelve cuántas piezas marcó.
create or replace function public.marcar_etiquetas_impresas(p_producto_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_piezas integer;
begin
  perform public.exigir_gestor();

  with marcados as (
    update public.movimientos_inventario m
    set etiquetas_impresas_en = now()
    where m.tipo = 'entrada'
      and m.etiquetas_impresas_en is null
      and m.producto_id = any (coalesce(p_producto_ids, '{}'))
    returning m.cantidad
  )
  select coalesce(sum(cantidad), 0)::integer into v_piezas from marcados;

  return v_piezas;
end;
$$;

revoke execute on function public.marcar_etiquetas_impresas(uuid[]) from public, anon;
grant execute on function public.marcar_etiquetas_impresas(uuid[]) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Respaldos: bucket privado. Los escribe la función programada (service role,
-- que no pasa por RLS); la dueña/admin solo los ve y descarga.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('respaldos', 'respaldos', false, 52428800,
        array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

create policy respaldos_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'respaldos' and public.es_gestor());

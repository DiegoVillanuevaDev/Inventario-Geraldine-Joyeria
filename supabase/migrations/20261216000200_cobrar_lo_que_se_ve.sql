-- =============================================================================
-- 18 · Se cobra el total que se vio en pantalla
-- =============================================================================
-- El precio siempre sale de la base. Si cambió con la pantalla de Vender
-- abierta, antes se mostraba un total y se guardaba otro. Estas funciones
-- cobran igual que registrar_venta y vender_apartado, pero si el total no es el
-- que se vio dan error GC001 y no queda nada guardado.

create function public.exigir_total(p_venta jsonb, p_esperado numeric)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  if not (p_venta ->> 'repetida')::boolean and p_esperado is distinct from (p_venta ->> 'total')::numeric then
    raise exception 'El precio cambió: ahora son $%. Revisa el total y cobra otra vez.', (p_venta ->> 'total')::numeric(10,2)
      using errcode = 'GC001';
  end if;
  return p_venta;
end;
$$;

create function public.cobrar_venta(
  p_venta_id        uuid,
  p_items           jsonb,
  p_metodo_pago     text,
  p_total_esperado  numeric,
  p_canal           text    default 'local',
  p_descuento_tipo  text    default null,
  p_descuento_valor numeric default 0,
  p_nota            text    default null,
  p_monto_recibido  numeric default null
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.exigir_total(
    public.registrar_venta(p_venta_id, p_items, p_metodo_pago, p_canal, p_descuento_tipo, p_descuento_valor, p_nota, p_monto_recibido),
    p_total_esperado)
$$;

create function public.cobrar_apartado(
  p_apartado_id     uuid,
  p_venta_id        uuid,
  p_metodo_pago     text,
  p_total_esperado  numeric,
  p_descuento_tipo  text    default null,
  p_descuento_valor numeric default 0,
  p_nota            text    default null,
  p_monto_recibido  numeric default null
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.exigir_total(
    public.vender_apartado(p_apartado_id, p_venta_id, p_metodo_pago, p_descuento_tipo, p_descuento_valor, p_nota, p_monto_recibido),
    p_total_esperado)
$$;

revoke execute on function
  public.exigir_total(jsonb, numeric),
  public.cobrar_venta(uuid, jsonb, text, numeric, text, text, numeric, text, numeric),
  public.cobrar_apartado(uuid, uuid, text, numeric, text, numeric, text, numeric)
  from public, anon, authenticated;
grant execute on function
  public.cobrar_venta(uuid, jsonb, text, numeric, text, text, numeric, text, numeric),
  public.cobrar_apartado(uuid, uuid, text, numeric, text, numeric, text, numeric)
  to authenticated, service_role;

-- Lo mismo al apartar desde la web: la clienta ve el precio guardado hace unos
-- minutos (o el de una pieza que eligió ayer). Si cambió, no se aparta y la
-- página le enseña el precio nuevo.
create function public.apartar(
  p_nombre         text,
  p_whatsapp       text,
  p_items          jsonb,
  p_total_esperado numeric,
  p_nota           text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res jsonb := public.crear_apartado(p_nombre, p_whatsapp, p_items, p_nota);
begin
  if p_total_esperado is distinct from (v_res ->> 'total')::numeric then
    raise exception 'El precio cambió' using errcode = 'GC001';
  end if;
  return v_res;
end;
$$;
revoke execute on function public.apartar(text, text, jsonb, numeric, text) from public;
grant execute on function public.apartar(text, text, jsonb, numeric, text) to anon, authenticated, service_role;

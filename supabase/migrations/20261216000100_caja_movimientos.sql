-- =============================================================================
-- 17 · Caja: gastos, retiros, ingresos y devoluciones en efectivo
-- =============================================================================
-- "Debe haber" = fondo + ventas en efectivo + ingresos − gastos − retiros −
-- devoluciones. Cada movimiento es una fila; si fue un error se anula, no se
-- borra. El id lo manda la app: reintentar no lo duplica.
--
-- Devoluciones: al anular una venta la app pregunta si el dinero se devolvió
-- en efectivo. Si la venta es en efectivo y de HOY no hace falta anotar nada
-- (deja de contar). Si es de otro día, o se pagó con tarjeta o transferencia,
-- el efectivo sale de la caja de hoy; y el día de la venta conserva lo que
-- entró, porque ese día sí estaba en la gaveta.

create table public.caja_movimientos (
  id          uuid primary key,
  dia         date not null default public.hoy_sv(),
  tipo        text not null check (tipo in ('gasto', 'retiro', 'ingreso', 'devolucion')),
  monto       numeric(10,2) not null check (monto > 0),
  motivo      text not null check (length(trim(motivo)) between 1 and 200),
  venta_id    uuid references public.ventas (id),
  creado_en   timestamptz not null default now(),
  creado_por  uuid default auth.uid() references auth.users (id) on delete set null,
  anulado_en  timestamptz,
  anulado_por uuid references auth.users (id) on delete set null,
  constraint devolucion_con_venta check ((tipo = 'devolucion') = (venta_id is not null))
);

create index caja_movimientos_dia_idx on public.caja_movimientos (dia);
create unique index caja_movimientos_venta_idx on public.caja_movimientos (venta_id) where venta_id is not null;

alter table public.caja_movimientos enable row level security;
revoke all on public.caja_movimientos from anon, authenticated;
grant select on public.caja_movimientos to authenticated;
create policy caja_movimientos_ver on public.caja_movimientos
  for select to authenticated using ((select public.es_personal()));

-- El cierre guarda también lo que entró y salió.
alter table public.cierres_caja
  add column efectivo_entradas numeric(10,2) not null default 0,
  add column efectivo_salidas  numeric(10,2) not null default 0;

drop view public.v_cierres_vigentes;
create view public.v_cierres_vigentes
with (security_invoker = true) as
select distinct on (c.dia)
  c.*,
  count(*) over (partition by c.dia)::integer as veces_cerrado
from public.cierres_caja c
order by c.dia, c.cerrado_en desc, c.id desc;
revoke all on public.v_cierres_vigentes from anon, authenticated;
grant select on public.v_cierres_vigentes to authenticated;

create or replace function public.resumen_caja(
  p_dia           date    default null,
  p_fondo_inicial numeric default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_dia        date := coalesce(p_dia, public.hoy_sv());
  v_num        integer;
  v_anuladas   integer;
  v_total      numeric(10,2);
  v_metodos    jsonb;
  v_devueltas  numeric(10,2);
  v_efectivo   numeric(10,2);
  v_entradas   numeric(10,2);
  v_salidas    numeric(10,2);
  v_movs       jsonb;
  v_fondo      numeric(10,2);
  v_cierre     jsonb;
begin
  perform public.exigir_personal();

  select count(*) filter (where v.estado = 'completada'),
         count(*) filter (where v.estado = 'anulada'),
         coalesce(sum(v.total) filter (where v.estado = 'completada'), 0)
    into v_num, v_anuladas, v_total
  from public.ventas v
  where v.dia = v_dia and v.origen <> 'importacion';

  select jsonb_build_object(
           'efectivo',      coalesce(sum(vp.monto) filter (where vp.metodo = 'efectivo'), 0),
           'transferencia', coalesce(sum(vp.monto) filter (where vp.metodo = 'transferencia'), 0),
           'tarjeta',       coalesce(sum(vp.monto) filter (where vp.metodo = 'tarjeta'), 0),
           'otro',          coalesce(sum(vp.monto) filter (where vp.metodo = 'otro'), 0))
    into v_metodos
  from public.venta_pagos vp
  join public.ventas v on v.id = vp.venta_id
  where v.dia = v_dia and v.estado = 'completada' and v.origen <> 'importacion';

  -- Ventas en efectivo de este día que se devolvieron otro día: ese dinero sí
  -- entró hoy y salió de la caja del día de la devolución.
  select coalesce(sum(vp.monto), 0) into v_devueltas
  from public.ventas v
  join public.venta_pagos vp on vp.venta_id = v.id and vp.metodo = 'efectivo'
  join public.caja_movimientos cm on cm.venta_id = v.id and cm.dia > v.dia
  where v.dia = v_dia and v.estado = 'anulada' and v.origen <> 'importacion';

  v_efectivo := (v_metodos ->> 'efectivo')::numeric + v_devueltas;

  select coalesce(sum(cm.monto) filter (where cm.tipo = 'ingreso'), 0),
         coalesce(sum(cm.monto) filter (where cm.tipo <> 'ingreso'), 0),
         coalesce(jsonb_agg(jsonb_build_object(
           'id', cm.id, 'tipo', cm.tipo, 'monto', cm.monto, 'motivo', cm.motivo,
           'creado_en', cm.creado_en, 'venta_id', cm.venta_id) order by cm.creado_en), '[]'::jsonb)
    into v_entradas, v_salidas, v_movs
  from public.caja_movimientos cm
  where cm.dia = v_dia and cm.anulado_en is null;

  -- Cierre vigente (el más reciente) del día, si existe.
  select to_jsonb(c) into v_cierre
  from public.v_cierres_vigentes c
  where c.dia = v_dia;
  v_fondo := coalesce(p_fondo_inicial, (v_cierre ->> 'fondo_inicial')::numeric, 0);

  return jsonb_build_object(
    'dia',                 v_dia,
    'num_ventas',          v_num,
    'num_anuladas',        v_anuladas,
    'total_ventas',        v_total,
    'totales_por_metodo',  v_metodos,
    'ticket_promedio',     case when v_num > 0 then round(v_total / v_num, 2) else 0 end,
    'fondo_inicial',       v_fondo,
    'efectivo_ventas',     v_efectivo,
    'devuelto_otro_dia',   v_devueltas,
    'efectivo_entradas',   v_entradas,
    'efectivo_salidas',    v_salidas,
    'movimientos',         v_movs,
    'efectivo_esperado',   v_fondo + v_efectivo + v_entradas - v_salidas,
    'cierre',              v_cierre
  );
end;
$$;

-- p_esperado: el "debe haber" que se veía en pantalla. Si cambió mientras se
-- contaba (otra venta, un gasto), no se cierra con un número que nadie vio.
drop function public.cerrar_caja(date, numeric, numeric, text);
create function public.cerrar_caja(
  p_dia              date    default null,
  p_fondo_inicial    numeric default null,
  p_efectivo_contado numeric default null,
  p_nota             text    default null,
  p_esperado         numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia     date := coalesce(p_dia, public.hoy_sv());
  v_res     jsonb;
  v_cierre  public.cierres_caja;
begin
  perform public.exigir_gestor();

  if v_dia > public.hoy_sv() then
    raise exception 'No se puede cerrar un día futuro' using errcode = '22023';
  end if;

  v_res := public.resumen_caja(v_dia, p_fondo_inicial);

  if p_esperado is not null and p_esperado <> (v_res ->> 'efectivo_esperado')::numeric then
    raise exception 'Hubo movimientos mientras contabas: ahora debe haber $%. Revisa y vuelve a cerrar.',
      (v_res ->> 'efectivo_esperado')::numeric(10,2) using errcode = '22023';
  end if;

  insert into public.cierres_caja as c (
    dia, num_ventas, num_anuladas, total_ventas, totales_por_metodo,
    fondo_inicial, efectivo_ventas, efectivo_entradas, efectivo_salidas,
    efectivo_esperado, efectivo_contado, diferencia, nota)
  values (
    v_dia,
    (v_res ->> 'num_ventas')::integer,
    (v_res ->> 'num_anuladas')::integer,
    (v_res ->> 'total_ventas')::numeric,
    v_res -> 'totales_por_metodo',
    coalesce(p_fondo_inicial, (v_res -> 'cierre' ->> 'fondo_inicial')::numeric),
    (v_res ->> 'efectivo_ventas')::numeric,
    (v_res ->> 'efectivo_entradas')::numeric,
    (v_res ->> 'efectivo_salidas')::numeric,
    (v_res ->> 'efectivo_esperado')::numeric,
    p_efectivo_contado,
    case when p_efectivo_contado is not null
         then p_efectivo_contado - (v_res ->> 'efectivo_esperado')::numeric end,
    nullif(trim(p_nota), ''))
  returning * into v_cierre;

  return to_jsonb(v_cierre);
end;
$$;

-- Anotar un gasto, retiro o ingreso. Cualquiera del personal puede anotar lo
-- de hoy; para otro día hace falta la dueña o un admin.
create function public.registrar_movimiento_caja(
  p_id     uuid,
  p_tipo   text,
  p_monto  numeric,
  p_motivo text,
  p_dia    date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dia date := coalesce(p_dia, public.hoy_sv());
begin
  perform public.exigir_personal();
  if v_dia <> public.hoy_sv() then
    perform public.exigir_gestor();
  end if;
  if v_dia > public.hoy_sv() then
    raise exception 'No se puede anotar en un día futuro' using errcode = '22023';
  end if;
  if p_id is null then
    raise exception 'Falta el id del movimiento' using errcode = '22023';
  end if;
  if p_tipo is null or p_tipo not in ('gasto', 'retiro', 'ingreso') then
    raise exception 'Tipo de movimiento inválido' using errcode = '22023';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto debe ser mayor que cero' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_motivo, ''))) not between 1 and 200 then
    raise exception 'Escribe para qué fue' using errcode = '22023';
  end if;

  insert into public.caja_movimientos (id, dia, tipo, monto, motivo)
  values (p_id, v_dia, p_tipo, p_monto, trim(p_motivo))
  on conflict (id) do nothing;
end;
$$;

create function public.anular_movimiento_caja(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_gestor();
  if exists (select 1 from public.caja_movimientos where id = p_id and tipo = 'devolucion') then
    raise exception 'La devolución de una venta anulada no se quita' using errcode = '22023';
  end if;
  -- Si ya estaba anulado (un reintento) no pasa nada.
  update public.caja_movimientos
  set anulado_en = now(), anulado_por = auth.uid()
  where id = p_id and anulado_en is null;
end;
$$;

-- anular_venta: además dice si el dinero se devolvió en efectivo.
drop function public.anular_venta(uuid, text);
create function public.anular_venta(
  p_venta_id         uuid,
  p_motivo           text    default null,
  p_devuelto_efectivo boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venta public.ventas;
  v_folio text;
begin
  perform public.exigir_gestor();

  select * into v_venta from public.ventas v where v.id = p_venta_id for update;
  if not found then
    raise exception 'Venta no encontrada' using errcode = '22023';
  end if;
  v_folio := 'V-' || lpad(v_venta.numero::text, greatest(5, length(v_venta.numero::text)), '0');
  if v_venta.estado = 'anulada' then
    raise exception 'La venta % ya estaba anulada', v_folio using errcode = '22023';
  end if;

  insert into public.movimientos_inventario (producto_id, tipo, cantidad, venta_id, motivo)
  select i.producto_id, 'anulacion', i.cantidad, i.venta_id,
         coalesce(nullif(trim(p_motivo), ''), 'Venta anulada')
  from public.venta_items i
  where i.venta_id = p_venta_id;

  update public.ventas
     set estado = 'anulada',
         anulada_en = now(),
         anulada_por = auth.uid(),
         motivo_anulacion = nullif(trim(p_motivo), '')
   where id = p_venta_id;

  if coalesce(p_devuelto_efectivo, false) and v_venta.total > 0
     and not (v_venta.dia = public.hoy_sv() and v_venta.origen <> 'importacion' and exists (
       select 1 from public.venta_pagos vp where vp.venta_id = p_venta_id and vp.metodo = 'efectivo'))
  then
    insert into public.caja_movimientos (id, tipo, monto, motivo, venta_id)
    values (gen_random_uuid(), 'devolucion', v_venta.total, 'Devolución de ' || v_folio, p_venta_id);
  end if;

  return public.venta_resumen(p_venta_id);
end;
$$;

revoke execute on function
  public.cerrar_caja(date, numeric, numeric, text, numeric),
  public.registrar_movimiento_caja(uuid, text, numeric, text, date),
  public.anular_movimiento_caja(uuid),
  public.anular_venta(uuid, text, boolean)
  from public, anon;
grant execute on function
  public.cerrar_caja(date, numeric, numeric, text, numeric),
  public.registrar_movimiento_caja(uuid, text, numeric, text, date),
  public.anular_movimiento_caja(uuid),
  public.anular_venta(uuid, text, boolean)
  to authenticated, service_role;

-- =============================================================================
-- 05 · Cierre de caja diario
-- =============================================================================
-- El resumen se calcula siempre en vivo desde ventas/venta_pagos. Al cerrar se
-- guarda una foto del resumen. Se puede volver a cerrar el mismo día (p. ej. si
-- hubo ventas después del cierre o se recontó el efectivo): se actualiza.
-- Las ventas importadas del .xlsx histórico no cuentan para la caja.

create table public.cierres_caja (
  id                 uuid primary key default gen_random_uuid(),
  dia                date not null unique,
  num_ventas         integer not null,
  num_anuladas       integer not null default 0,
  total_ventas       numeric(10,2) not null,
  totales_por_metodo jsonb not null,           -- {"efectivo": 0, "transferencia": 0, ...}
  fondo_inicial      numeric(10,2) check (fondo_inicial >= 0),       -- opcional
  efectivo_ventas    numeric(10,2) not null,
  efectivo_esperado  numeric(10,2) not null,   -- fondo + efectivo de ventas
  efectivo_contado   numeric(10,2) check (efectivo_contado >= 0),    -- opcional
  diferencia         numeric(10,2),            -- contado - esperado (null si no contó)
  nota               text,
  cerrado_por        uuid default auth.uid() references auth.users (id) on delete set null,
  cerrado_en         timestamptz not null default now(),
  actualizado_en     timestamptz not null default now()
);

create trigger cierres_caja_actualizado_en
  before update on public.cierres_caja
  for each row execute function public.tg_actualizado_en();

-- Resumen en vivo de un día (por defecto, hoy en El Salvador).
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
  v_efectivo   numeric(10,2);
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

  v_efectivo := (v_metodos ->> 'efectivo')::numeric;

  select to_jsonb(c) into v_cierre from public.cierres_caja c where c.dia = v_dia;
  v_fondo := coalesce(p_fondo_inicial, (v_cierre ->> 'fondo_inicial')::numeric, 0);

  return jsonb_build_object(
    'dia',                v_dia,
    'num_ventas',         v_num,
    'num_anuladas',       v_anuladas,
    'total_ventas',       v_total,
    'totales_por_metodo', v_metodos,
    'ticket_promedio',    case when v_num > 0 then round(v_total / v_num, 2) else 0 end,
    'fondo_inicial',      v_fondo,
    'efectivo_ventas',    v_efectivo,
    'efectivo_esperado',  v_fondo + v_efectivo,
    'cierre',             v_cierre
  );
end;
$$;

-- Cierra (o vuelve a cerrar) la caja del día.
create or replace function public.cerrar_caja(
  p_dia              date    default null,
  p_fondo_inicial    numeric default null,
  p_efectivo_contado numeric default null,
  p_nota             text    default null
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

  insert into public.cierres_caja as c (
    dia, num_ventas, num_anuladas, total_ventas, totales_por_metodo,
    fondo_inicial, efectivo_ventas, efectivo_esperado, efectivo_contado, diferencia, nota)
  values (
    v_dia,
    (v_res ->> 'num_ventas')::integer,
    (v_res ->> 'num_anuladas')::integer,
    (v_res ->> 'total_ventas')::numeric,
    v_res -> 'totales_por_metodo',
    p_fondo_inicial,
    (v_res ->> 'efectivo_ventas')::numeric,
    (v_res ->> 'efectivo_esperado')::numeric,
    p_efectivo_contado,
    case when p_efectivo_contado is not null
         then p_efectivo_contado - (v_res ->> 'efectivo_esperado')::numeric end,
    nullif(trim(p_nota), ''))
  on conflict (dia) do update set
    num_ventas         = excluded.num_ventas,
    num_anuladas       = excluded.num_anuladas,
    total_ventas       = excluded.total_ventas,
    totales_por_metodo = excluded.totales_por_metodo,
    fondo_inicial      = excluded.fondo_inicial,
    efectivo_ventas    = excluded.efectivo_ventas,
    efectivo_esperado  = excluded.efectivo_esperado,
    efectivo_contado   = excluded.efectivo_contado,
    diferencia         = excluded.diferencia,
    nota               = excluded.nota,
    cerrado_por        = auth.uid(),
    cerrado_en         = now()
  returning * into v_cierre;

  return to_jsonb(v_cierre);
end;
$$;

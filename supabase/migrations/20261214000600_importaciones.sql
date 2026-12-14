-- =============================================================================
-- 06 · Importaciones (auditoría de cargas del .xlsx y de fotos de WhatsApp)
-- =============================================================================
-- Cada carga queda registrada con su reporte de errores. El hash del archivo
-- permite avisar si se intenta importar el mismo archivo dos veces.
-- La función que importa es importar_inventario (migración 08_importador).

create table public.importaciones (
  id              uuid primary key default gen_random_uuid(),
  tipo            text not null check (tipo in ('xlsx_inventario', 'whatsapp_fotos')),
  archivo_nombre  text not null,
  archivo_hash    text,          -- sha-256 del archivo
  estado          text not null default 'aplicada' check (estado in ('aplicada', 'fallida')),
  resumen         jsonb not null default '{}'::jsonb,  -- conteos: productos, ventas, fotos…
  errores         jsonb not null default '[]'::jsonb,  -- [{fila, columna, codigo, mensaje}]
  usuario_id      uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en       timestamptz not null default now()
);

create index importaciones_hash_idx on public.importaciones (archivo_hash);

alter table public.movimientos_inventario
  add constraint movimientos_importacion_fk foreign key (importacion_id) references public.importaciones (id);

alter table public.ventas
  add constraint ventas_importacion_fk foreign key (importacion_id) references public.importaciones (id);

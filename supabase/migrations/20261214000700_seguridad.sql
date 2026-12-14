-- =============================================================================
-- 07 · Seguridad: permisos (GRANT) y Row Level Security
-- =============================================================================
-- Modelo:
--   * anon (visitante sin sesión): sin acceso a nada en la fase 1. El catálogo
--     público (fase 2) abrirá solo lo necesario, de forma explícita.
--   * authenticated: solo ve datos si tiene perfil activo (es_personal()).
--     duena/admin (es_gestor()) editan catálogo y configuración.
--   * Inventario, ventas y caja NO se escriben directo: solo mediante las
--     funciones SECURITY DEFINER (registrar_venta, registrar_entrada, …).
--   * Nada se borra desde la app (no hay permisos DELETE), salvo fotos.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Permisos base
-- -----------------------------------------------------------------------------

-- Que lo que se cree en el futuro tampoco quede abierto por defecto.
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from public, anon;

-- authenticated: lectura general; escritura solo donde se indica abajo.
revoke all on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;

grant insert, update on
  public.productos, public.modelos, public.proveedores, public.categorias
  to authenticated;
grant insert, update, delete on public.producto_fotos to authenticated;
grant update on public.configuracion to authenticated;

grant execute on all functions in schema public to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.perfiles               enable row level security;
alter table public.configuracion          enable row level security;
alter table public.categorias             enable row level security;
alter table public.modelos                enable row level security;
alter table public.proveedores            enable row level security;
alter table public.productos              enable row level security;
alter table public.producto_fotos         enable row level security;
alter table public.movimientos_inventario enable row level security;
alter table public.ventas                 enable row level security;
alter table public.venta_items            enable row level security;
alter table public.venta_pagos            enable row level security;
alter table public.cierres_caja           enable row level security;
alter table public.importaciones          enable row level security;

-- Perfiles: cada quien ve el suyo; gestores ven todos. Se administran desde el
-- dashboard de Supabase o con la service key.
create policy perfiles_ver on public.perfiles
  for select to authenticated
  using (id = auth.uid() or public.es_gestor());

-- Lectura para todo el personal.
create policy configuracion_ver   on public.configuracion          for select to authenticated using (public.es_personal());
create policy categorias_ver      on public.categorias             for select to authenticated using (public.es_personal());
create policy modelos_ver         on public.modelos                for select to authenticated using (public.es_personal());
create policy proveedores_ver     on public.proveedores            for select to authenticated using (public.es_personal());
create policy productos_ver       on public.productos              for select to authenticated using (public.es_personal());
create policy fotos_ver           on public.producto_fotos         for select to authenticated using (public.es_personal());
create policy movimientos_ver     on public.movimientos_inventario for select to authenticated using (public.es_personal());
create policy ventas_ver          on public.ventas                 for select to authenticated using (public.es_personal());
create policy venta_items_ver     on public.venta_items            for select to authenticated using (public.es_personal());
create policy venta_pagos_ver     on public.venta_pagos            for select to authenticated using (public.es_personal());
create policy cierres_ver         on public.cierres_caja           for select to authenticated using (public.es_personal());
create policy importaciones_ver   on public.importaciones          for select to authenticated using (public.es_gestor());

-- Escritura de catálogo para gestores.
create policy configuracion_editar on public.configuracion for update to authenticated
  using (public.es_gestor()) with check (public.es_gestor());

create policy categorias_crear  on public.categorias  for insert to authenticated with check (public.es_gestor());
create policy categorias_editar on public.categorias  for update to authenticated using (public.es_gestor()) with check (public.es_gestor());
create policy modelos_crear     on public.modelos     for insert to authenticated with check (public.es_gestor());
create policy modelos_editar    on public.modelos     for update to authenticated using (public.es_gestor()) with check (public.es_gestor());
create policy proveedores_crear  on public.proveedores for insert to authenticated with check (public.es_gestor());
create policy proveedores_editar on public.proveedores for update to authenticated using (public.es_gestor()) with check (public.es_gestor());
create policy productos_crear   on public.productos   for insert to authenticated with check (public.es_gestor());
create policy productos_editar  on public.productos   for update to authenticated using (public.es_gestor()) with check (public.es_gestor());

create policy fotos_crear  on public.producto_fotos for insert to authenticated with check (public.es_gestor());
create policy fotos_editar on public.producto_fotos for update to authenticated using (public.es_gestor()) with check (public.es_gestor());
create policy fotos_borrar on public.producto_fotos for delete to authenticated using (public.es_gestor());

-- -----------------------------------------------------------------------------
-- Storage
-- -----------------------------------------------------------------------------
-- "productos" (privado): originales de TODAS las fotos, incluidas las que no se
--   publican (cartón de otra marca). Solo el personal las ve.
-- "catalogo"  (público): copia optimizada (WebP) SOLO de las fotos con
--   publica = true, en catalogo/<CODIGO>/<id-foto>.webp. Al marcar/desmarcar
--   publica, la app copia/borra el archivo y actualiza ruta_catalogo
--   (v_fotos_por_sincronizar detecta lo que quedó pendiente).
-- Se eligió bucket público aparte en vez de URLs firmadas porque las URLs
-- estables permiten caché de CDN y vistas previas de WhatsApp/Facebook que no
-- caducan, y las páginas del catálogo pueden generarse estáticas (ISR).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy productos_fotos_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'productos' and public.es_personal());

create policy productos_fotos_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'productos' and public.es_gestor());

create policy productos_fotos_editar on storage.objects
  for update to authenticated
  using (bucket_id = 'productos' and public.es_gestor())
  with check (bucket_id = 'productos' and public.es_gestor());

create policy productos_fotos_borrar on storage.objects
  for delete to authenticated
  using (bucket_id = 'productos' and public.es_gestor());

-- Bucket público del catálogo: lectura pública por URL; escritura solo gestores.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalogo', 'catalogo', true, 1048576, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create policy catalogo_fotos_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'catalogo' and public.es_personal());

create policy catalogo_fotos_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'catalogo' and public.es_gestor());

create policy catalogo_fotos_editar on storage.objects
  for update to authenticated
  using (bucket_id = 'catalogo' and public.es_gestor())
  with check (bucket_id = 'catalogo' and public.es_gestor());

create policy catalogo_fotos_borrar on storage.objects
  for delete to authenticated
  using (bucket_id = 'catalogo' and public.es_gestor());

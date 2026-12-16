-- =============================================================================
-- 15 · Permisos que se revisan una vez por consulta, no una vez por fila
-- =============================================================================
-- Las reglas no cambian: quien veía o editaba algo sigue igual. Dentro de
-- (select …) Postgres evalúa es_personal()/es_gestor() una sola vez. Antes las
-- llamaba por cada movimiento de inventario y la lista de productos se volvía
-- más lenta con cada venta (5.4 s con unos 3 años de datos; ahora 0.03 s).
-- Toda política nueva debe escribirse así (lo revisa seguridad.test.sql).

alter policy perfiles_ver on public.perfiles
  using (id = (select auth.uid()) or (select public.es_gestor()));

alter policy configuracion_ver  on public.configuracion          using ((select public.es_personal()));
alter policy categorias_ver     on public.categorias             using ((select public.es_personal()));
alter policy modelos_ver        on public.modelos                using ((select public.es_personal()));
alter policy proveedores_ver    on public.proveedores            using ((select public.es_personal()));
alter policy productos_ver      on public.productos              using ((select public.es_personal()));
alter policy fotos_ver          on public.producto_fotos         using ((select public.es_personal()));
alter policy movimientos_ver    on public.movimientos_inventario using ((select public.es_personal()));
alter policy ventas_ver         on public.ventas                 using ((select public.es_personal()));
alter policy venta_items_ver    on public.venta_items            using ((select public.es_personal()));
alter policy venta_pagos_ver    on public.venta_pagos            using ((select public.es_personal()));
alter policy cierres_ver        on public.cierres_caja           using ((select public.es_personal()));
alter policy apartados_ver      on public.apartados              using ((select public.es_personal()));
alter policy apartado_items_ver on public.apartado_items         using ((select public.es_personal()));
alter policy importaciones_ver  on public.importaciones          using ((select public.es_gestor()));

alter policy configuracion_editar on public.configuracion
  using ((select public.es_gestor())) with check ((select public.es_gestor()));
alter policy categorias_crear   on public.categorias  with check ((select public.es_gestor()));
alter policy categorias_editar  on public.categorias
  using ((select public.es_gestor())) with check ((select public.es_gestor()));
alter policy modelos_crear      on public.modelos     with check ((select public.es_gestor()));
alter policy modelos_editar     on public.modelos
  using ((select public.es_gestor())) with check ((select public.es_gestor()));
alter policy proveedores_crear  on public.proveedores with check ((select public.es_gestor()));
alter policy proveedores_editar on public.proveedores
  using ((select public.es_gestor())) with check ((select public.es_gestor()));
alter policy productos_crear    on public.productos   with check ((select public.es_gestor()));
alter policy productos_editar   on public.productos
  using ((select public.es_gestor())) with check ((select public.es_gestor()));
alter policy fotos_crear        on public.producto_fotos with check ((select public.es_gestor()));
alter policy fotos_editar       on public.producto_fotos
  using ((select public.es_gestor())) with check ((select public.es_gestor()));
alter policy fotos_borrar       on public.producto_fotos using ((select public.es_gestor()));

-- Archivos (Storage).
alter policy productos_fotos_ver on storage.objects
  using (bucket_id = 'productos' and (select public.es_personal()));
alter policy productos_fotos_subir on storage.objects
  with check (bucket_id = 'productos' and (select public.es_gestor()));
alter policy productos_fotos_editar on storage.objects
  using (bucket_id = 'productos' and (select public.es_gestor()))
  with check (bucket_id = 'productos' and (select public.es_gestor()));
alter policy productos_fotos_borrar on storage.objects
  using (bucket_id = 'productos' and (select public.es_gestor()));
alter policy catalogo_fotos_ver on storage.objects
  using (bucket_id = 'catalogo' and (select public.es_personal()));
alter policy catalogo_fotos_subir on storage.objects
  with check (bucket_id = 'catalogo' and (select public.es_gestor()));
alter policy catalogo_fotos_editar on storage.objects
  using (bucket_id = 'catalogo' and (select public.es_gestor()))
  with check (bucket_id = 'catalogo' and (select public.es_gestor()));
alter policy catalogo_fotos_borrar on storage.objects
  using (bucket_id = 'catalogo' and (select public.es_gestor()));
alter policy respaldos_ver on storage.objects
  using (bucket_id = 'respaldos' and (select public.es_gestor()));

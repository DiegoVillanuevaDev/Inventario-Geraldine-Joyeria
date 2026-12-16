-- =============================================================================
-- 20 · Costos y proveedores solo para dueña y admin, también en la base
-- =============================================================================
-- La pantalla ya los escondía a la empleada, pero con su sesión se podían pedir
-- directo a la base. Las tablas que llevan costo quedan solo para gestores; el
-- resto del personal lee estas vistas, que corren con permisos del dueño de la
-- base, exigen es_personal() y dejan el costo vacío si no es gestor.

-- El stock de cada producto, para uso interno de las otras vistas y funciones
-- (sin permiso directo): suma sin pasar por los permisos de quien consulta.
alter view public.v_stock set (security_invoker = false);
revoke all on public.v_stock from anon, authenticated;

create or replace view public.v_productos
with (security_invoker = false) as
select
  p.id, p.codigo, p.categoria, p.numero, p.sufijo, p.nombre, p.modelo_id, p.color, p.es_grupal, p.origen,
  case when g.gestor then p.proveedor_id end                   as proveedor_id,
  p.material, p.tipo_piedra, p.piedra_nombre, p.precio_venta,
  (case when g.gestor then p.costo_unitario end)::numeric(10,2) as costo_unitario,
  p.stock_minimo, p.descripcion, p.descripcion_borrador, p.descripcion_estado, p.estado, p.fecha_ingreso,
  p.notas, p.creado_en, p.creado_por, p.actualizado_en, p.archivado_en,
  c.nombre                                         as categoria_nombre,
  mo.nombre                                        as modelo_nombre,
  case when g.gestor then pr.nombre end            as proveedor_nombre,
  s.stock_fisico,
  s.reservado,
  s.disponible,
  (p.estado = 'activo' and s.disponible < p.stock_minimo) as stock_bajo,
  (s.stock_fisico < 0)                             as stock_negativo,
  f.fotos_total,
  f.fotos_publicas,
  f.foto_principal,
  (p.estado = 'activo' and s.disponible > 0 and f.fotos_publicas > 0) as visible_web,
  case when g.gestor then greatest(s.stock_fisico, 0) * coalesce(p.costo_unitario, 0) end as valor_costo,
  greatest(s.stock_fisico, 0) * p.precio_venta     as valor_venta,
  case when g.gestor and p.precio_venta > 0 and p.costo_unitario is not null
       then round((p.precio_venta - p.costo_unitario) / p.precio_venta * 100, 1)
  end                                              as margen_pct
from public.productos p
cross join (select public.es_gestor() or public.es_servicio() as gestor offset 0) g
join public.categorias c on c.prefijo = p.categoria
join public.v_stock s on s.producto_id = p.id
left join public.modelos mo on mo.id = p.modelo_id
left join public.proveedores pr on pr.id = p.proveedor_id
left join lateral (
  select
    count(*)::integer                              as fotos_total,
    count(*) filter (where pf.publica)::integer    as fotos_publicas,
    (array_agg(pf.ruta order by pf.orden, pf.creado_en))[1] as foto_principal
  from public.producto_fotos pf
  where pf.producto_id = p.id
) f on true
where (select public.es_personal() or public.es_servicio());

-- Historial de stock de la ficha.
create view public.v_movimientos
with (security_invoker = false) as
select
  m.id, m.producto_id, m.tipo, m.cantidad, m.motivo, m.fecha, m.venta_id,
  v.numero as venta_numero,
  case when (select public.es_gestor() or public.es_servicio()) then m.costo_unitario end as costo_unitario
from public.movimientos_inventario m
left join public.ventas v on v.id = m.venta_id
where (select public.es_personal() or public.es_servicio());

-- Líneas de cada venta, sin el costo.
create view public.v_venta_items
with (security_invoker = false) as
select i.id, i.venta_id, i.producto_id, i.codigo, i.nombre, i.cantidad, i.precio_unitario, i.descuento, i.total_linea
from public.venta_items i
where (select public.es_personal() or public.es_servicio());

-- Igual que antes, pero desde v_productos (v_stock ya no se lee directo).
create or replace view public.v_etiquetas_todo_stock
with (security_invoker = true) as
select
  p.id        as producto_id,
  p.codigo,
  p.nombre,
  p.precio_venta,
  p.es_grupal,
  case when p.es_grupal then 'stand' else 'individual' end as formato,
  case when p.es_grupal then 1 else p.stock_fisico end      as etiquetas
from public.v_productos p
where p.estado = 'activo'
  and p.stock_fisico > 0;

revoke all on public.v_productos, public.v_movimientos, public.v_venta_items from anon, authenticated;
grant select on public.v_productos, public.v_movimientos, public.v_venta_items to authenticated, service_role;

alter policy productos_ver   on public.productos              using ((select public.es_gestor()));
alter policy proveedores_ver on public.proveedores            using ((select public.es_gestor()));
alter policy movimientos_ver on public.movimientos_inventario using ((select public.es_gestor()));
alter policy venta_items_ver on public.venta_items            using ((select public.es_gestor()));

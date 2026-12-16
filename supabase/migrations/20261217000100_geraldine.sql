-- El local nuevo se llama "Geraldine Joyería y Accesorios" (el kiosco sigue
-- siendo Gery Collection y no usa esta app). Además el catálogo enseña dónde
-- está la tienda y a qué hora abre. Las redes siguen en @gerycollection.sv.
insert into public.configuracion (clave, valor, descripcion) values
  ('tienda_nombre', '"Geraldine Joyería y Accesorios"', 'Nombre comercial, igual al rótulo y al perfil de Google'),
  ('tienda_direccion',
   '{"referencia": "A la par de ALOHA", "centro": "Centro Comercial La Joya", "local": "Local 13", "calle": "Carretera al Puerto de La Libertad, km 12", "ciudad": "Santa Tecla", "departamento": "La Libertad", "lat": 13.6564564, "lng": -89.2793994}',
   'Dirección del local, igual a la del perfil de Google'),
  ('tienda_horario',
   '[{"dias": [1, 2, 3, 4, 5, 6], "abre": "09:00", "cierra": "19:00"}, {"dias": [7], "abre": "09:00", "cierra": "16:00"}]',
   'Horario por días (1 = lunes … 7 = domingo)')
on conflict (clave) do update set valor = excluded.valor, descripcion = excluded.descripcion;

create or replace function public.catalogo_tienda()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nombre',         public.config_texto('tienda_nombre'),
    'lema',           public.config_texto('tienda_lema'),
    'whatsapp',       public.config_texto('tienda_whatsapp'),
    'instagram',      public.config_texto('tienda_instagram'),
    'direccion',      (select c.valor from public.configuracion c where c.clave = 'tienda_direccion'),
    'horario',        (select c.valor from public.configuracion c where c.clave = 'tienda_horario'),
    'horas_apartado', coalesce(public.config_texto('horas_apartado')::integer, 24),
    'categorias', (
      select coalesce(jsonb_agg(jsonb_build_object('prefijo', c.prefijo, 'nombre', c.nombre) order by c.orden), '[]')
      from public.categorias c where c.activa
    )
  )
$$;

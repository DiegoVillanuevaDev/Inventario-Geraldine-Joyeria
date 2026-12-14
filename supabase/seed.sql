-- =============================================================================
-- Datos de PRUEBA para desarrollo local (supabase db reset).
-- Nunca se cargan en producción. Los productos son inventados.
--
-- Usuarios de prueba (solo locales):
--   duena@gery.test  /  gery-dev-1234   → rol duena
--   admin@gery.test  /  gery-dev-1234   → rol admin
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Usuarios
-- -----------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'duena@gery.test',
   extensions.crypt('gery-dev-1234', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"nombre":"Gery"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'admin@gery.test',
   extensions.crypt('gery-dev-1234', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"nombre":"Diego"}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       now(), now(), now()
from auth.users u
where u.email in ('duena@gery.test', 'admin@gery.test');

insert into public.perfiles (id, nombre, rol) values
  ('11111111-1111-1111-1111-111111111111', 'Gery',  'duena'),
  ('22222222-2222-2222-2222-222222222222', 'Diego', 'admin');

-- A partir de aquí, actuar como la dueña (auth.uid() = su id).
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', false);

-- -----------------------------------------------------------------------------
-- Proveedores y modelos
-- -----------------------------------------------------------------------------
insert into public.proveedores (nombre, telefono, notas) values
  ('Mayorista Centro',      '2222-0000', 'Proveedor de prueba'),
  ('Importadora Brillo',    '2222-1111', 'Proveedor de prueba'),
  ('Hecho en casa',         null,        'Piezas hechas a mano');

insert into public.modelos (nombre, slug, categoria, descripcion) values
  ('Argolla corazón',        'argolla-corazon',       'ARE', 'Mismo diseño en varios colores'),
  ('Collar inicial',         'collar-inicial',        'COL', null),
  ('Pulsera tejida colores', 'pulsera-tejida-colores','PUL', null);

-- -----------------------------------------------------------------------------
-- Productos (40)
-- -----------------------------------------------------------------------------
insert into public.productos (
  codigo, nombre, color, es_grupal, origen, proveedor_id, material,
  tipo_piedra, piedra_nombre, precio_venta, costo_unitario, modelo_id, fecha_ingreso)
select
  d.codigo, d.nombre, d.color, d.es_grupal, d.origen,
  (select id from public.proveedores where nombre = d.proveedor),
  d.material, d.tipo_piedra, d.piedra_nombre, d.precio, d.costo,
  (select id from public.modelos where slug = d.modelo),
  current_date - d.dias
from (values
  -- codigo,        nombre,                                   color,      grupal, origen,          proveedor,            material,            piedra,     nombre piedra,     precio, costo, modelo,                  días
  ('ARE-001',      'Aretes gota circonia',                    'dorado',   false, 'comprada',     'Mayorista Centro',   'acero inoxidable', 'circonia', null,              12.00,  4.50, null,                    120),
  ('ARE-002',      'Aretes perla clásica',                    'dorado',   false, 'comprada',     'Mayorista Centro',   'acero inoxidable', 'ninguna',  null,               9.00,  3.00, null,                    120),
  ('ARE-003-VE',   'Argolla corazón verde',                   'verde',    false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'circonia', null,              10.00,  3.50, 'argolla-corazon',        90),
  ('ARE-003-RO',   'Argolla corazón rosa',                    'rosa',     false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'circonia', null,              10.00,  3.50, 'argolla-corazon',        90),
  ('ARE-003-AZ',   'Argolla corazón azul',                    'azul',     false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'circonia', null,              10.00,  3.50, 'argolla-corazon',        90),
  ('ARE-004',      'Aretes ojo de tigre',                     'dorado',   false, 'hecha_a_mano', 'Hecho en casa',      'acero inoxidable', 'natural',  'ojo de tigre',    15.00,  5.00, null,                     60),
  ('ARE-005',      'Aretes dorados texturizados',             'dorado',   false, 'comprada',     'Mayorista Centro',   'acero inoxidable', 'ninguna',  null,               8.00,  2.50, null,                     60),
  ('ARE-006',      'Aretes mariposa',                         'plateado', false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'circonia', null,              11.00,  4.00, null,                     45),
  ('ARE-007',      'Aretes largos cadena',                    'dorado',   false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'ninguna',  null,              13.00,  4.50, null,                     30),
  ('ARE-008',      'Aretes aventurina',                       'dorado',   false, 'hecha_a_mano', 'Hecho en casa',      'acero inoxidable', 'natural',  'aventurina',      16.00,  5.50, null,                     20),
  ('ARE-232',      'Aretes estrella mini',                    'dorado',   false, 'comprada',     'Mayorista Centro',   'acero inoxidable', 'circonia', null,               7.00,  2.00, null,                     10),
  ('ANI-001',      'Anillos dorados ajustables (stand)',      'dorado',   true,  'comprada',     'Mayorista Centro',   'acero inoxidable', 'circonia', null,               6.00,  1.80, null,                    100),
  ('ANI-002',      'Anillos plateados lisos (stand)',         'plateado', true,  'comprada',     'Mayorista Centro',   'acero inoxidable', 'ninguna',  null,               5.00,  1.50, null,                    100),
  ('ANI-003',      'Anillo solitario',                        'dorado',   false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'circonia', null,              14.00,  5.00, null,                     40),
  ('ARG-001',      'Argollas medianas (stand)',               'dorado',   true,  'comprada',     'Mayorista Centro',   'acero inoxidable', 'ninguna',  null,               6.00,  2.00, null,                     80),
  ('ARG-002',      'Argollas pequeñas (stand)',               'plateado', true,  'comprada',     'Mayorista Centro',   'acero inoxidable', 'ninguna',  null,               5.00,  1.50, null,                     80),
  ('COL-001-DO',   'Collar inicial dorado',                   'dorado',   false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'ninguna',  null,              15.00,  5.00, 'collar-inicial',         70),
  ('COL-001-PL',   'Collar inicial plateado',                 'plateado', false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'ninguna',  null,              15.00,  5.00, 'collar-inicial',         70),
  ('COL-002',      'Collares corazón (stand)',                'dorado',   true,  'comprada',     'Mayorista Centro',   'acero inoxidable', 'circonia', null,              12.00,  4.00, null,                     50),
  ('COL-003',      'Collar cuarzo rosa',                      'dorado',   false, 'hecha_a_mano', 'Hecho en casa',      'acero inoxidable', 'natural',  'cuarzo rosa',     22.00,  7.00, null,                     25),
  ('CAD-001',      'Cadenas finas (stand)',                   'dorado',   true,  'comprada',     'Mayorista Centro',   'acero inoxidable', 'ninguna',  null,              10.00,  3.00, null,                     90),
  ('CAD-002',      'Cadenas cubanas (stand)',                 'dorado',   true,  'comprada',     'Mayorista Centro',   'acero inoxidable', 'ninguna',  null,              18.00,  6.00, null,                     90),
  ('BRA-001',      'Brazaletes rígidos (stand)',              'dorado',   true,  'comprada',     'Importadora Brillo', 'acero inoxidable', 'ninguna',  null,              12.00,  4.00, null,                     60),
  ('BRA-002',      'Brazalete ojo de tigre',                  'dorado',   false, 'hecha_a_mano', 'Hecho en casa',      'acero inoxidable', 'natural',  'ojo de tigre',    18.00,  6.00, null,                     15),
  ('PUL-001-RO',   'Pulsera tejida rosa',                     'rosa',     false, 'hecha_a_mano', 'Hecho en casa',      'acero inoxidable', 'ninguna',  null,               6.00,  1.50, 'pulsera-tejida-colores', 30),
  ('PUL-001-NE',   'Pulsera tejida negra',                    'negro',    false, 'hecha_a_mano', 'Hecho en casa',      'acero inoxidable', 'ninguna',  null,               6.00,  1.50, 'pulsera-tejida-colores', 30),
  ('PUL-002',      'Pulseras con dije (stand)',               'dorado',   true,  'comprada',     'Mayorista Centro',   'acero inoxidable', 'circonia', null,               8.00,  2.50, null,                     70),
  ('SET-001',      'Set collar y aretes corazón',             'dorado',   false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'circonia', null,              25.00,  9.00, null,                     50),
  ('SET-002',      'Set perla elegante',                      'dorado',   false, 'comprada',     'Importadora Brillo', 'acero inoxidable', 'ninguna',  null,              28.00, 10.00, null,                     35),
  ('SET-003',      'Set aventurina hecho a mano',             'dorado',   false, 'hecha_a_mano', 'Hecho en casa',      'acero inoxidable', 'natural',  'aventurina',      35.00, 12.00, null,                      5),
  ('ROP-001',      'Blusa de lino blanca',                    'blanco',   false, 'comprada',     'Mayorista Centro',   null,               'ninguna',  null,              20.00,  9.00, null,                     40),
  ('ROP-002',      'Vestido floral',                          'multicolor', false, 'comprada',   'Mayorista Centro',   null,               'ninguna',  null,              32.00, 15.00, null,                     40),
  ('CAR-001',      'Cartera de mano café',                    'café',     false, 'comprada',     'Importadora Brillo', null,               'ninguna',  null,              35.00, 16.00, null,                     65),
  ('CAR-002',      'Bolso cruzado negro',                     'negro',    false, 'comprada',     'Importadora Brillo', null,               'ninguna',  null,              30.00, 13.00, null,                     65),
  ('PER-001',      'Perfume floral 100 ml',                   null,       false, 'comprada',     'Importadora Brillo', null,               'ninguna',  null,              25.00, 12.00, null,                     75),
  ('PER-002',      'Perfume vainilla 50 ml',                  null,       false, 'comprada',     'Importadora Brillo', null,               'ninguna',  null,              18.00,  8.00, null,                     75),
  ('ACC-001',      'Pinzas para cabello (stand)',             'dorado',   true,  'comprada',     'Mayorista Centro',   null,               'ninguna',  null,               3.00,  0.80, null,                     55),
  ('ACC-002',      'Llaveros (stand)',                        'dorado',   true,  'comprada',     'Mayorista Centro',   null,               'ninguna',  null,               4.00,  1.20, null,                     55),
  ('ACC-003',      'Joyero de viaje',                         'beige',    false, 'comprada',     'Importadora Brillo', null,               'ninguna',  null,              15.00,  6.00, null,                     20),
  ('ACC-1000',     'Producto con código de 4 dígitos',        null,       false, 'comprada',     'Mayorista Centro',   null,               'ninguna',  null,               5.00,  2.00, null,                      1)
) as d(codigo, nombre, color, es_grupal, origen, proveedor, material, tipo_piedra, piedra_nombre, precio, costo, modelo, dias);

-- Un producto archivado (no debe salir en listas activas ni en la web).
insert into public.productos (codigo, nombre, precio_venta, costo_unitario, estado)
values ('ARE-009', 'Aretes descontinuados', 9.00, 3.00, 'archivado');

-- -----------------------------------------------------------------------------
-- Stock inicial (como lo dejaría el importador) + algunas entradas nuevas
-- -----------------------------------------------------------------------------
insert into public.movimientos_inventario (producto_id, tipo, cantidad, costo_unitario, motivo, fecha)
select p.id, 'carga_inicial',
       case when p.es_grupal then 20 + (p.numero % 3) * 5 else 1 + (p.numero % 3) end,
       p.costo_unitario, 'Datos de prueba', now() - interval '30 days'
from public.productos p
where p.codigo not in ('ACC-1000', 'SET-003');  -- estos quedan en 0 / llegan como entrada

-- Entradas recientes: SET-003 y ARE-232 generan etiquetas pendientes;
-- ANI-001 es de stand y solo suma stock.
select public.registrar_entrada(
  jsonb_build_array(
    jsonb_build_object('producto_id', (select id from public.productos where codigo = 'SET-003'), 'cantidad', 2, 'costo_unitario', 12.00),
    jsonb_build_object('producto_id', (select id from public.productos where codigo = 'ARE-232'), 'cantidad', 3),
    jsonb_build_object('producto_id', (select id from public.productos where codigo = 'ANI-001'), 'cantidad', 10)
  ),
  'Pedido de prueba'
);

select public.ajustar_stock(
  (select id from public.productos where codigo = 'ARE-002'), -1, 'Pieza dañada (prueba)');

-- -----------------------------------------------------------------------------
-- Fotos (registros sin archivo; solo para probar la regla de publicación)
-- -----------------------------------------------------------------------------
insert into public.producto_fotos (producto_id, ruta, orden, publica)
select p.id, 'prueba/' || p.codigo || '.jpg', 0, p.codigo <> 'ARE-002'
from public.productos p
where p.codigo in ('ARE-001', 'ARE-002', 'ARE-004', 'SET-001', 'COL-003');

-- ARE-002 tiene una foto con cartón de otra marca (no pública) → no visible en web.

-- -----------------------------------------------------------------------------
-- Ventas de hoy (pasan por registrar_venta, como en el POS)
-- -----------------------------------------------------------------------------
select public.registrar_venta(
  gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where codigo = 'ARE-001'), 'cantidad', 1)),
  'efectivo', 'local', null, 0, null, 20.00);

select public.registrar_venta(
  gen_random_uuid(),
  jsonb_build_array(
    jsonb_build_object('producto_id', (select id from public.productos where codigo = 'ANI-001'), 'cantidad', 1),
    jsonb_build_object('producto_id', (select id from public.productos where codigo = 'ANI-001'), 'cantidad', 1),
    jsonb_build_object('producto_id', (select id from public.productos where codigo = 'SET-001'), 'cantidad', 1)),
  'transferencia', 'whatsapp', 'porcentaje', 10, 'Clienta frecuente');

select public.registrar_venta(
  gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where codigo = 'CAR-001'), 'cantidad', 1)),
  'tarjeta', 'local', 'monto', 5);

-- Una venta anulada.
select public.anular_venta(
  (select public.registrar_venta(
     gen_random_uuid(),
     jsonb_build_array(jsonb_build_object('producto_id', (select id from public.productos where codigo = 'PER-002'), 'cantidad', 1)),
     'efectivo') ->> 'id')::uuid,
  'Prueba de anulación');

select set_config('request.jwt.claims', '', false);

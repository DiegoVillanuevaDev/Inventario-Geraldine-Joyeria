-- =============================================================================
-- 13 · Categoría Relojes (REL)
-- =============================================================================
-- Etiqueta individual por pieza. es_joyeria = false: el importador no le pone
-- "acero inoxidable" por defecto (hay de cuero, silicón, etc.).
insert into public.categorias (prefijo, nombre, es_joyeria, es_grupal_default, orden)
values ('REL', 'Relojes', false, false, 85);

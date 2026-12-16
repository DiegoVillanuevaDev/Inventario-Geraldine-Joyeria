/**
 * Convierte un respaldo en un archivo .sql que deja la base como estaba.
 * Se corre sobre una base con las migraciones ya puestas (ver docs/RESTAURAR.md).
 * Es UN solo comando (un bloque "do"): `supabase db query --file` no acepta más
 * de uno, y así es todo o nada: si algo no cuadra, no cambia nada.
 */
import type { DatosRespaldo } from "./respaldo";

const FILAS_POR_BLOQUE = 500;
const texto = (v: string) => `'${v.replace(/'/g, "''")}'`;

export function sqlRestaurar(datos: DatosRespaldo, { reemplazar = false } = {}): string {
  const bloques: string[] = [];
  for (const { tabla, filas } of datos) {
    for (let i = 0; i < Math.max(filas.length, 1); i += FILAS_POR_BLOQUE) {
      bloques.push(
        `  insert into pg_temp.respaldo (tabla, filas) values (${texto(tabla)}, ${texto(JSON.stringify(filas.slice(i, i + FILAS_POR_BLOQUE)))}::jsonb);`,
      );
    }
  }

  // Los datos van dentro del bloque: su marca de cierre no puede salir en ellos.
  const contenido = bloques.join("\n");
  let marca = "$restaurar$";
  for (let i = 1; contenido.includes(marca); i++) marca = `$restaurar${i}$`;

  return `-- Generado por "npm run restaurar". Contiene datos reales: no compartir.
do ${marca}
declare
  v_reemplazar constant boolean := ${reemplazar};
  r          record;
  v_columnas text;
  v_extra    text;
  v_n        bigint;
  v_esperado bigint;
begin
  create temp table respaldo (id serial, tabla text not null, filas jsonb not null) on commit drop;
${contenido}

  -- 1) El respaldo y la base deben hablar de las mismas tablas y columnas.
  select string_agg(distinct x.tabla, ', ') into v_extra from pg_temp.respaldo x where to_regclass('public.' || x.tabla) is null;
  if v_extra is not null then
    raise exception 'La base no tiene estas tablas del respaldo: %. ¿Faltan migraciones?', v_extra;
  end if;
  select string_agg(distinct x.tabla || '.' || k, ', ') into v_extra
  from pg_temp.respaldo x, jsonb_array_elements(x.filas) f, jsonb_object_keys(f) k
  where not exists (select 1 from information_schema.columns c
                    where c.table_schema = 'public' and c.table_name = x.tabla and c.column_name = k);
  if v_extra is not null then
    raise exception 'La base no tiene estas columnas del respaldo: %. ¿Faltan migraciones?', v_extra;
  end if;

  -- 2) No pisar una base con datos sin pedirlo.
  if not v_reemplazar and (exists (select 1 from public.productos) or exists (select 1 from public.ventas)) then
    raise exception 'La base ya tiene productos o ventas. Si de verdad quieres reemplazarlos por el respaldo, genera el archivo con --reemplazar.';
  end if;

  -- 3) Vaciar y cargar tal cual, sin disparadores (no son ventas nuevas).
  set local session_replication_role = replica;
  for r in select distinct x.tabla from pg_temp.respaldo x loop
    execute format('delete from public.%I', r.tabla);
  end loop;
  -- Tablas más nuevas que el respaldo: sus filas apuntarían a ventas que ya no están.
  for r in select t.table_name as tabla from information_schema.tables t where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and not exists (select 1 from pg_temp.respaldo x where x.tabla = t.table_name) loop
    execute format('delete from public.%I', r.tabla);
  end loop;
  for r in select x.tabla, x.filas from pg_temp.respaldo x where jsonb_array_length(x.filas) > 0 order by x.id loop
    -- Las columnas calculadas no se insertan; las que falten en un respaldo
    -- viejo quedan con su valor por defecto.
    select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into v_columnas
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = r.tabla and c.is_generated = 'NEVER' and (r.filas -> 0) ? c.column_name;
    execute format(
      'insert into public.%1$I (%2$s) overriding system value select %2$s from jsonb_populate_recordset(null::public.%1$I, $1)',
      r.tabla, v_columnas) using r.filas;
  end loop;

  -- 4) En un proyecto nuevo las cuentas de acceso son otras: lo que apuntaba a
  --    cuentas que ya no existen queda sin usuario, y el perfil se crea de
  --    nuevo con "npm run usuario".
  delete from public.perfiles p where not exists (select 1 from auth.users u where u.id = p.id);
  get diagnostics v_n = row_count;
  if v_n > 0 then
    raise notice '% perfiles sin cuenta: créalos con npm run usuario', v_n;
  end if;
  for r in
    select c.conrelid::regclass as tabla, a.attname as columna, c.confrelid::regclass as cuentas
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid in ('auth.users'::regclass, 'public.perfiles'::regclass)
      and c.connamespace = 'public'::regnamespace and c.conrelid <> 'public.perfiles'::regclass
  loop
    execute format('update %1$s set %2$I = null where %2$I is not null and not exists (select 1 from %3$s u where u.id = %2$I)', r.tabla, r.columna, r.cuentas);
  end loop;
  set local session_replication_role = origin;

  -- 5) Los números automáticos siguen después del último.
  for r in
    select c.table_name as tabla, c.column_name as columna, pg_get_serial_sequence('public.' || c.table_name, c.column_name) as secuencia
    from information_schema.columns c where c.table_schema = 'public' and c.is_identity = 'YES'
  loop
    execute format('select setval(%L, greatest(coalesce(max(%I), 0), 1), max(%I) is not null) from public.%I', r.secuencia, r.columna, r.columna, r.tabla);
  end loop;

  -- 6) Comprobar: mismas cantidades y ninguna fila suelta.
  for r in select x.tabla, sum(jsonb_array_length(x.filas)) as filas from pg_temp.respaldo x group by 1 loop
    execute format('select count(*) from public.%I', r.tabla) into v_n;
    v_esperado := r.filas;
    if v_n <> v_esperado and r.tabla <> 'perfiles' then
      raise exception '%: hay % filas y el respaldo tiene %', r.tabla, v_n, v_esperado;
    end if;
  end loop;
  for r in
    select c.conname, c.conrelid::regclass as hija, a.attname as columna, c.confrelid::regclass as madre, b.attname as columna_madre
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    join pg_attribute b on b.attrelid = c.confrelid and b.attnum = c.confkey[1]
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace
  loop
    execute format('select count(*) from %s h where h.%I is not null and not exists (select 1 from %s m where m.%I = h.%I)',
      r.hija, r.columna, r.madre, r.columna_madre, r.columna) into v_n;
    if v_n > 0 then
      raise exception '% filas de % apuntan a algo que no existe en % (%)', v_n, r.hija, r.madre, r.conname;
    end if;
  end loop;
end
${marca};
`;
}

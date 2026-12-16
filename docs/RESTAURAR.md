# Restaurar un respaldo

Para volver a tener los datos si se borran o se daña la base. Un respaldo
trae **todo menos**:

- **Las fotos:** siguen en Supabase Storage. Si se pierde el proyecto entero,
  hay que volver a subirlas (carpeta local `data/fotos` y las de la tablet).
- **Las contraseñas:** las cuentas se crean de nuevo con `npm run usuario`.

> Los respaldos de cada noche están **dentro del mismo proyecto de Supabase**.
> Si se pierde el proyecto, se pierden con él: baja uno de vez en cuando desde
> **Exportar y respaldos** y guárdalo en Drive o en la computadora.

Sirven los `.xlsx` que tienen la hoja **Restaurar** (no la edites).

## 1. Preparar

Guarda el archivo en `data/` (git lo ignora) y corre:

```powershell
npm run restaurar -- data/respaldo-2026-12-20.xlsx
```

Esto **no cambia ninguna base**: muestra cuántas filas trae cada tabla y
escribe `data/respaldo-2026-12-20.sql`.

Si la base ya tiene productos o ventas, el `.sql` se niega a correr. Para
**reemplazar** lo que haya por el respaldo, agrega `--reemplazar` (se pierde lo
registrado después de ese respaldo: baja antes uno nuevo).

## 2. Ensayar en la base local

```powershell
npm run restaurar -- data/respaldo-2026-12-20.xlsx --reemplazar
```

```powershell
npx supabase db query --file data/respaldo-2026-12-20.sql
```

Debe terminar sin `Error`. Compara con lo que mostró el paso 1:

```powershell
npx supabase db query "select (select count(*) from public.productos) productos, (select sum(cantidad) from public.movimientos_inventario) piezas, (select count(*) from public.ventas) ventas"
```

Para volver a los datos de prueba: `npm run db:reset`.

## 3. Restaurar en producción

1. Si el proyecto es nuevo, primero las migraciones
   ([PUBLICAR.md §2](PUBLICAR.md)).
2. Corre el mismo archivo contra el proyecto enlazado:

   ```powershell
   npx supabase db query --remote --file data/respaldo-2026-12-20.sql
   ```

   Comprueba las cantidades con la consulta del paso 2, agregando `--remote`.

3. Si el proyecto es nuevo, crea las cuentas (`npm run usuario`, ver
   [PUBLICAR.md §5](PUBLICAR.md)). Lo registrado por las cuentas anteriores
   queda sin el nombre de quién lo hizo.
4. Borra el `.sql`: tiene datos de clientas.

El archivo es un solo comando, todo o nada: si falta una migración o algo no cuadra, da un
error y la base queda como estaba.

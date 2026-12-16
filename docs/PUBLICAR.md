# Publicar la app (paso 10)

Guía para poner Gery Collection en internet: la base en **Supabase** y la app
en **Netlify**, las dos en su plan gratis. Se hace una vez; después cada
`git push` a `main` publica solo.

Tiempo: ~1 hora. Necesitas la computadora con este repo, Docker no hace falta.

> **Orden importante:** primero Supabase (pasos 1–5), después Netlify (6–7).
> Los datos de prueba "[demo]" son solo de tu base local: producción empieza
> limpia y ahí se carga el inventario real.

---

## Qué cabe en el plan gratis

| | Límite gratis | Gery Collection hoy |
|---|---|---|
| Base de datos | 500 MB | ~24 MB |
| Fotos (Storage) | 1 GB | ~76 MB (originales + catálogo) |
| Respaldos diarios | (en Storage) | ~0.6 MB cada uno × 90 días |
| Netlify | cuota mensual del plan gratis (revísala en tu cuenta) | cada publicación es un build de ~2–3 min |

- Supabase **pausa** los proyectos gratis después de 7 días sin uso. El
  respaldo de cada noche consulta la base, así que no debería pausarse; si un
  día pasa, se reactiva desde el panel de Supabase.
- El plan gratis de Supabase **no** guarda respaldos descargables: por eso la
  app hace los suyos (pantalla *Exportar y respaldos*).

---

## 1. Crear el proyecto en Supabase

1. Entra a <https://supabase.com/dashboard> → **New project**.
2. Nombre: `gery-collection`. Región: **Americas** → *Need a specific
   region?* → **East US (North Virginia)** (la más cercana a El Salvador).
3. **Database password:** genera una y guárdala en tu gestor de contraseñas
   (la pide el paso 2).
   **GitHub repository:** dejarlo vacío (las migraciones se suben con la CLI).
   **Data access:**
   - ✔ **Enable Data API** (la app habla con la base por ahí).
   - ✔ **Grant API access to new tables automatically.** La migración de
     seguridad quita después todo a `anon` y deja a `authenticated` solo lo
     necesario; `service_role` (respaldo y script de usuarios) depende de esto.
   - ☐ **Enable RLS on new tables automatically:** no hace falta, cada tabla
     ya activa RLS en su migración; así producción queda igual que local.
4. Espera a que termine de crearse (~2 min).

## 2. Subir el esquema (migraciones)

En la carpeta del repo:

```powershell
npx supabase login
```

```powershell
npx supabase link --project-ref TU_PROJECT_REF
```

El *project ref* es lo que va en la URL del panel:
`supabase.com/dashboard/project/<ref>`. Pide la contraseña del paso 1.

```powershell
npx supabase db push --remote
```

> Sin `--remote` la CLI trabaja con la base **local** (Docker). La primera
> línea de cada comando dice a dónde va: debe decir `project gery-collection`.

Muestra las migraciones de `supabase/migrations/` y pide confirmar. Esto crea tablas, funciones,
seguridad (RLS), categorías, configuración de la tienda y los buckets de fotos
y respaldos. **No** sube `seed.sql` (son datos de prueba) y así debe ser.

Comprobar:

```powershell
npx supabase migration list --remote
```

Las 11 deben aparecer en las dos columnas (Local y Remote).

## 3. Ajustes de acceso (Authentication)

En el panel de Supabase:

1. **Authentication → Sign In / Providers**
   - **Allow new users to sign up: desactivado.** Nadie puede registrarse
     solo; los usuarios se crean con el script del paso 5.
   - **Email:** activado. "Confirm email" no importa (el script los crea ya
     confirmados).
2. **Authentication → Policies / Password** (si aparece): largo mínimo **8**.
3. **Authentication → URL Configuration → Site URL:** la dirección de Netlify
   (paso 6, por ejemplo `https://gery-collection.netlify.app`). Si todavía no
   la tienes, vuelve aquí al terminar el paso 6.

## 4. Llaves y archivo `.env.produccion`

**Project Settings → API Keys**. Copia:

- **Publishable key** (`sb_publishable_…`): va en el navegador, es pública.
- **Secret key** (`sb_secret_…`): **secreta**, salta toda la seguridad. Solo
  para scripts y la función de respaldo. Nunca en el repo ni en un chat.

Y la URL del proyecto: `https://TU_PROJECT_REF.supabase.co`.

Crea en la raíz del repo el archivo `.env.produccion` (git lo ignora, igual
que `.env.local`):

```
NEXT_PUBLIC_SUPABASE_URL=https://TU_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

Comprueba que git no lo ve (no debe aparecer nada):

```powershell
git status --short .env.produccion
```

## 5. Crear los usuarios

La app no tiene registro. Los usuarios se crean con el script (se ve
"→ Base de PRODUCCIÓN" arriba para confirmar a dónde va):

```powershell
npm run usuario -- crear --correo CORREO_DE_LA_DUEÑA --nombre Gery --rol duena --env .env.produccion
```

```powershell
npm run usuario -- crear --correo TU_CORREO --nombre Diego --rol admin --env .env.produccion
```

Cada uno imprime una contraseña **una sola vez**: anótala y dásela en persona.
Otros comandos:

| Para | Comando (agrega `--env .env.produccion`) |
|---|---|
| Ver usuarios | `npm run usuario -- lista` |
| Contraseña nueva (si la olvida) | `npm run usuario -- clave --correo …` |
| Quitar el acceso | `npm run usuario -- desactivar --correo …` |
| Devolverlo | `npm run usuario -- activar --correo …` |

Roles: `duena` y `admin` ven todo; `empleada` (fase 4) solo vende.

## 6. Publicar en Netlify

1. <https://app.netlify.com> → **Add new project → Import an existing
   project → GitHub** → elige el repo de Gery Collection.
2. La configuración de build sale sola de `netlify.toml` (no cambies nada).
3. Antes de **Deploy**, en **Environment variables** agrega:

   | Variable | Valor | Opciones |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | URL del paso 4 | Todos los scopes |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key | Todos los scopes |
   | `SUPABASE_SECRET_KEY` | secret key | **Contains secret values** ✔ · scope solo **Functions** |
   | `NEXT_PUBLIC_SITE_URL` | `https://gery-collection.netlify.app` | Todos los scopes |

   Si falta alguna de las dos primeras, el build se detiene con
   "Falta la variable …" (a propósito).
4. **Deploy**. Tarda ~3 min.
5. **Site configuration → Change site name:** `gery-collection` → la app queda
   en `https://gery-collection.netlify.app`. Pon esa dirección en el paso 3.3
   (Site URL) y en `NEXT_PUBLIC_SITE_URL`.

## 7. Primer uso

1. Abre la dirección, entra con la cuenta de la dueña.
2. **Importar** (desde la computadora): el `.xlsx` de inventario y el `.zip`
   de fotos de `data/`. Revisa el reporte.
3. **Productos** y **Resumen**: que se vean los productos y las fotos.
4. **Etiquetas → Todo el stock** para la primera impresión (lo importado no
   sale en *Pendientes*, que es para lo que entra después).
5. **Primer respaldo** (no esperes a la noche):

   ```powershell
   npm run respaldo -- --env .env.produccion
   ```

   En **Exportar y respaldos** debe aparecer "Hoy". En Netlify →
   **Logs → Functions → respaldo-diario** se ve la próxima ejecución (1 a. m.
   de El Salvador). Las funciones programadas solo corren en el deploy de
   producción, no en las vistas previas.

## 8. Instalar en la tablet

1. En Chrome de la tablet abre la dirección y entra.
2. Menú **⋮ → Instalar app** (o "Agregar a la pantalla principal").
3. Abre la app desde el ícono, ve a **Vender** y acepta el permiso de cámara.

La **prueba real en el local** (paso 8 del plan) se hace ya con esta app.

---

## Después: publicar cambios

- Cada `git push` a `main` publica solo (y corre el CI de GitHub).
- **Si el cambio trae una migración nueva**, súbela **antes** del push:

  ```powershell
  npx supabase db push --remote
  ```

  Así la app nueva nunca llega a una base vieja.
- **Volver atrás:** Netlify → **Deploys** → un deploy anterior → **Publish
  deploy**. (Las migraciones no se deshacen solas: se corrige con otra.)

## Dominio propio (cuando se decida)

Netlify → **Domain management → Add a domain**, sigue los pasos del DNS.
Después cambia **Site URL** en Supabase (paso 3.3) y `NEXT_PUBLIC_SITE_URL`.

## Si algo falla

| Síntoma | Causa probable |
|---|---|
| Build: "Falta la variable …" | Paso 6.3: falta una variable en Netlify |
| Build: "apunta a la base local" | Pusiste la URL de `.env.local`; va la del paso 4 |
| "El correo o la contraseña no coinciden" | Contraseña: `npm run usuario -- clave …` |
| "Esta cuenta todavía no tiene acceso" | Usuario sin perfil o desactivado: `lista` / `activar` |
| No se ven las fotos | Se importaron en otra base: revisa la URL de Netlify |
| No aparecen respaldos | Corre `npm run respaldo -- --env .env.produccion` y mira el error |
| `netlify build` en tu Windows: "Cannot find module './chunks/[turbopack]_runtime.js'" | Falla solo la herramienta local de Netlify en Windows (rutas). En Linux, como en los servidores de Netlify, el build completo pasa: se probó en un contenedor `node:24` (14 dic 2026, Next.js Runtime v5.16.11). No hace falta compilar local con Netlify. |
| La app de Netlify falla con algo propio de Next | Netlify usa su propia integración de Next (aún no es adaptador verificado para Next 16.5). Probar el último deploy anterior y avisar; la alternativa verificada es Vercel. |

## Seguridad

- La **secret key** solo vive en `.env.produccion` (tu computadora) y en
  Netlify con scope Functions. Si se filtra: Supabase → API Keys → crear otra
  y borrar la vieja, y actualizarla en los dos lugares.
- El repo es público: nunca subas `.env*` (git ya los ignora) ni `data/`.
- Activa la verificación en dos pasos en GitHub, Supabase y Netlify.

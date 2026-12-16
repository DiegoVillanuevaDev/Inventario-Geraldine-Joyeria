# Geraldine Joyería y Accesorios — Sistema de tienda

Punto de venta, inventario y (más adelante) catálogo web de **Geraldine Joyería y Accesorios**,
tienda en Centro Comercial La Joya, Santa Tecla. Todo en español, moneda USD, zona horaria
America/El_Salvador.

> Regla de diseño n.º 1: **vender en 3 toques**, con botones grandes, poco texto
> y nada que se pueda romper.

- Arquitectura, modelo de datos y plan por fases: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md)

## Stack

| Capa | Tecnología |
|---|---|
| App | Next.js (App Router) + TypeScript + Tailwind, instalable como PWA |
| Datos | Supabase: PostgreSQL + Auth + Storage |
| Lógica crítica | Funciones SQL transaccionales (`registrar_venta`, `registrar_entrada`, …) |
| Tests | Vitest (TS) y pgTAP (base de datos) |
| Deploy | Netlify (app) + Supabase (base de datos) |

## Requisitos

- Node.js 24+
- Docker Desktop (para Supabase local)

## Puesta en marcha (desarrollo)

```bash
npm install
npm run db:start          # levanta Supabase local (la 1.ª vez descarga imágenes)
cp .env.example .env.local
# Copia en .env.local la URL y la "Publishable key" que imprime db:start
# (también: npx supabase status)
npm run dev               # http://localhost:3000
```

- Supabase Studio local: http://127.0.0.1:54323
- `npm run db:reset` borra la base local, aplica las migraciones y carga
  `supabase/seed.sql` (datos de prueba inventados).
- Usuarios de prueba: ver el encabezado de `supabase/seed.sql`. Solo existen en local.

## Usuarios

- **Local:** el seed crea una dueña y un admin de prueba (ver el encabezado de
  `supabase/seed.sql`).
- **Producción:** el registro público está desactivado. Para dar acceso:
  1. Supabase → Authentication → Users → *Add user* (correo + contraseña).
  2. Insertar su perfil: `insert into perfiles (id, nombre, rol) values ('<id>', 'Nombre', 'duena');`
  Sin perfil activo, la cuenta entra pero ve "Esta cuenta todavía no tiene acceso".

## Instalar en la tablet (PWA)

En la tablet Samsung, abrir la URL de la app en **Chrome** → menú ⋮ →
**Agregar a pantalla principal / Instalar app**. Queda como "Geraldine" con su ícono
y abre directo en el panel, a pantalla completa. Si no hay internet, muestra
una pantalla de "Sin conexión" con botón para reintentar.

## Vender

**Vender** → escanear la etiqueta (cámara o lector USB) o buscar por código o
nombre → **Cobrar** → tocar el billete con que pagan, Transferencia o Tarjeta.
Se puede mandar el recibo por WhatsApp. Si se va el internet, el carrito no se
pierde y **Reintentar** no duplica la venta. Si el precio cambió, avisa antes de
cobrar. Las ventas del día (y anularlas)
están en **Ventas de hoy**. Detalle en [docs/ARQUITECTURA.md §6](docs/ARQUITECTURA.md).

## Productos e inventario

**Productos** busca y filtra todo el catálogo. En la ficha de cada producto la
dueña registra **entradas** (llegó mercadería), **ajustes** (dañada, pérdida o
conteo), edita, archiva y maneja las **fotos** (cámara o galería, principal y
cuáles van a la web). **Nuevo** crea un producto con el siguiente código libre
de la categoría. Detalle en [docs/ARQUITECTURA.md §8](docs/ARQUITECTURA.md).

## Resumen del negocio

Solo para la dueña: **Resumen** (desde el inicio) muestra el mes con gráficos,
lo más vendido con su foto, qué reponer y cuánto pedir, lo que está estancado,
qué días y horas se vende más, la meta del mes y consejos de qué hacer. Se
puede compartir por WhatsApp. Detalle en [docs/ARQUITECTURA.md §9](docs/ARQUITECTURA.md).

## Etiquetas

**Etiquetas** (desde el inicio, o "Imprimir etiquetas" en la ficha) arma un PDF
con QR, código, nombre y precio: las **pendientes** (lo que entró sin
etiqueta), **todo el stock** (para la primera vez) o las que elijas. Hoja carta
de 30, hoja mini de 80 o impresora térmica. Imprimir a **tamaño real (100 %)**;
cuando salgan bien, "Sí, ya están pegadas" quita de pendientes las que se imprimieron. Detalle en
[docs/ARQUITECTURA.md §10](docs/ARQUITECTURA.md).

## Catálogo en línea y apartados

La página principal del sitio es el **catálogo público**: solo piezas con stock
y foto pública, agrupadas por modelo, con filtros y botón **Pedir por
WhatsApp**. Las clientas pueden **apartar** hasta 3 piezas: quedan reservadas
24 horas y aparecen en el panel en **Apartados de la web**, donde se cobran,
confirman o liberan. El cartel con QR para la vitrina sale en **Etiquetas**.
Detalle en [docs/ARQUITECTURA.md §13](docs/ARQUITECTURA.md).

## Exportar y respaldos

**Exportar y respaldos** baja a Excel (o CSV) el inventario, las ventas y los
movimientos del mes o de todo el historial, y un **respaldo completo** de toda
la información. Publicada la app, se guarda solo un respaldo cada noche
(90 días) que se descarga desde la misma pantalla. Detalle en
[docs/ARQUITECTURA.md §11](docs/ARQUITECTURA.md); para usar uno,
[docs/RESTAURAR.md](docs/RESTAURAR.md).

## Cerrar la caja

**Caja** muestra lo vendido en el día por método de pago. Para cuadrar: fondo
inicial (opcional), los gastos o retiros del día y lo contado; dice si cuadra, sobra o
falta. **Cerrar caja** lo guarda; si después hubo más ventas, se vuelve a
cerrar y queda el historial. Detalle en [docs/ARQUITECTURA.md §7](docs/ARQUITECTURA.md).

## Importar el inventario

En la PC, entrar como dueña/admin → **Importar inventario desde Excel** (abajo
en el inicio) → elegir el .xlsx y, opcional, el .zip con fotos nombradas por
código (`ARE-001-1.jpg`). Se muestra la revisión (totales, errores y avisos);
nada se guarda hasta tocar **Importar**. Se puede repetir sin duplicar: los
códigos existentes se omiten y las fotos ya subidas se saltan. Detalle en
[docs/ARQUITECTURA.md §5](docs/ARQUITECTURA.md).

## Publicar

Supabase (base) + Netlify (app), paso a paso en **[docs/PUBLICAR.md](docs/PUBLICAR.md)**.
Cada `git push` a `main` publica solo; las migraciones nuevas se suben antes con
`npx supabase db push --remote`.

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Tests de TypeScript (Vitest) |
| `npm run db:test` | Tests de base de datos (pgTAP) — requiere `db:start` |
| `npm run check` | Lint + tipos + tests TS |
| `npm run db:reset` | Recrea la base local con migraciones + seed |
| `npm run db:types` | Genera los tipos TS del esquema (`src/lib/supabase/database.types.ts`) |
| `npm run importar:revisar -- <archivo.xlsx> [fotos.zip]` | Revisa el Excel (y el zip) sin importar nada |
| `npm run respaldo` | Hace el respaldo diario a mano y lo sube al bucket `respaldos` (usa `.env.local`; `-- --env .env.produccion` para producción) |
| `npm run restaurar -- <respaldo.xlsx>` | Prepara el `.sql` para restaurar un respaldo (no toca ninguna base). Ver [docs/RESTAURAR.md](docs/RESTAURAR.md) |
| `npm run usuario -- <lista\|crear\|clave\|desactivar\|activar>` | Usuarios del panel (no hay registro). Ver [docs/PUBLICAR.md §5](docs/PUBLICAR.md) |
| `node scripts/generar-iconos.mjs` | Regenera los íconos de la app |
| `npm run demo:ventas` | **Solo local:** crea ~4 meses de ventas de prueba "[demo]" para ver el Resumen |
| `npm run demo:borrar` | **Solo local:** borra las ventas "[demo]" y deja el stock como estaba |

## Estructura

```
src/app/            Next.js: catálogo público (raíz, `(tienda)/`) y panel (PWA, `panel/`)
src/lib/            Lógica pura reutilizable (códigos, dinero, importador…)
netlify/functions/  Funciones programadas (respaldo diario)
supabase/
  migrations/       Esquema versionado (SQL)
  seed.sql          Datos de prueba para desarrollo
  tests/database/   Tests pgTAP
data/               Archivos reales del negocio (ignorados por git)
docs/               Arquitectura y decisiones
```

## Reglas del dominio (resumen)

- **Código**: `^[A-Z]{3}-\d{3,4}(-[A-Z]{2,3})?$`, p. ej. `ARE-001`, `ACC-1000`,
  `ARE-003-VE`. Único y nunca se reutiliza (los productos se archivan, no se borran).
- **Stock** = suma de movimientos de inventario. Nunca se edita un número.
- **Stand** (`es_grupal`): un código para una línea de piezas al mismo precio;
  una sola etiqueta grande con QR; cada escaneo vende 1 pieza del grupo.
- **Web**: un producto se publica si está activo, tiene stock disponible (sin
  contar lo apartado) y al menos una foto marcada como pública.
- **Apartado**: reserva, no movimiento. Baja lo disponible, no el stock físico.
- Se puede vender aunque el sistema marque stock 0: la venta queda señalada para
  revisar el conteo.

## Seguridad

- Nunca subas `.env.local` ni archivos de `data/`.
- El registro público está desactivado: los usuarios los crea el admin y solo
  acceden si tienen un perfil activo (`perfiles`).
- Las tablas de inventario, ventas y caja no se escriben directo: solo mediante
  funciones SQL que validan rol y reglas.

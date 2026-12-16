# Arquitectura — Geraldine Joyería y Accesorios

Decisiones aprobadas el 2026-12-13. Este documento es la referencia; si algo
cambia, se actualiza aquí en el mismo commit.

## 1. Decisiones principales

| Tema | Decisión | Por qué |
|---|---|---|
| Backend | **Supabase** (Postgres + Auth + Storage) | Sin servidor que mantener ni "cold start" en el POS; auth y fotos incluidos; es Postgres estándar (poco lock-in). |
| App | **Next.js** (App Router, TypeScript) | Una sola app: panel PWA (`/panel`) y catálogo público en la raíz (`/`, `/p/CODIGO`) prerenderizado para SEO y vista previa de links. |
| Hosting | **Netlify** (plan gratis) | Vercel Hobby no permite uso comercial. |
| Dispositivo | Tablet **Samsung (Android) + Chrome** | Cámara con `BarcodeDetector` nativo; PWA instalable. |
| Offline | **No** en fase 1 | Aviso claro de "sin conexión". Las ventas son idempotentes (id generado en la tablet) para tolerar reintentos. |
| Desarrollo | Supabase local con Docker | `npm run db:start` / `db:reset`. |
| QR | **Solo el código** (`ARE-001`) en todas las etiquetas | El dominio se define después; el lector también acepta URLs `/p/CODIGO`. |
| Etiquetas | Primero **hoja carta de stickers**; térmica configurable | Aún no hay impresora. |
| IVA | Precios = **precio final cobrado** | `iva_incluido` = 0 hasta que se defina; columnas listas para DTE. |

## 2. Principios

1. **Stock = suma de movimientos** (`movimientos_inventario`, solo-agregar). Un
   error se corrige con un ajuste con motivo, nunca editando.
2. **Todo lo que mueve stock o dinero es una función SQL transaccional**
   (`registrar_venta`, `anular_venta`, `registrar_entrada`, `ajustar_stock`,
   `cerrar_caja`). Si se cae el wifi a la mitad, no queda nada a medias.
3. **Nada con historial se borra**: productos se archivan; ventas se anulan; sus códigos no se reutilizan.
   Única excepción: `eliminar_producto()`, para piezas creadas por error que nunca se vendieron ni apartaron.
4. **Snapshots**: cada línea de venta guarda código, nombre, precio y costo del momento.
5. **Apartados no son movimientos**: la pieza sigue en la vitrina;
   restan del stock *disponible* (`v_stock.reservado`), no del físico.
6. **Vender sin stock en sistema se permite** con aviso: la venta queda marcada
   `stock_insuficiente` y el stock negativo se ve en `v_productos.stock_negativo`.

## 3. Modelo de datos

```
categorias (prefijo PK) ─┐
modelos ────────────────┐│
proveedores ───────────┐││
                       ▼▼▼
                    productos ──< producto_fotos (publica)
                       │
                       ├──< movimientos_inventario >── ventas
                       │                               │
                       └──< venta_items >──────────────┤
                                                       ├──< venta_pagos
cierres_caja (1 por día)                               │
importaciones ──< (movimientos, ventas importadas) ────┘
perfiles (1:1 auth.users, rol)   configuracion (clave/valor)
```

### Catálogo
- **categorias**: `prefijo` (PK: ANI, ARE, ARG, COL, CAD, BRA, PUL, SET, ROP, CAR,
  PER, ACC, REL), `es_joyeria`, `es_grupal_default` (stand por defecto).
- **productos**: `codigo` único con CHECK `^[A-Z]{3}-[0-9]{3,4}(-[A-Z]{2,3})?$`;
  `categoria`, `numero` y `sufijo` son columnas generadas desde el código.
  `es_grupal` (Stand; **por producto**, si no se indica toma el default de la
  categoría), `origen`, `tipo_piedra` (ninguna/circonia/natural) + `piedra_nombre`
  opcional, `precio_venta`, `costo_unitario` (vigente), `stock_minimo` (por
  producto, default 1: alerta cuando el disponible baja de ese número),
  descripción + borrador IA, `estado` (activo/archivado).
  El código no puede cambiar una vez que el producto tiene movimientos.
- **producto_fotos**: `publica` (default false). Fotos con cartón de otra marca
  quedan privadas. `ruta_catalogo` = copia en el bucket público (ver Fotos).
- `siguiente_codigo(prefijo)`: máximo número usado (incluye archivados, ignora sufijos) + 1.

### Inventario
- **movimientos_inventario**: `tipo` ∈ carga_inicial, entrada, venta, devolucion,
  ajuste, anulacion; `cantidad` con signo validado por tipo; ajuste exige motivo;
  `etiquetas_impresas_en` (solo entradas de productos individuales).
- Vistas: `v_stock` (físico / reservado / disponible), `v_productos` (todo lo que
  el panel necesita: stock, alertas, fotos, `visible_web`, valor, margen),
  `v_valor_inventario`, `v_etiquetas_pendientes`, `v_etiquetas_todo_stock`,
  `v_fotos_por_sincronizar`.

### Ventas y caja
- **ventas**: id generado por el cliente (idempotencia), `numero` → folio
  `V-00001`, `dia` local generado, subtotal/descuento/total, `canal`, `origen`
  (pos/importacion/apartado/encargo), efectivo recibido y cambio,
  `stock_insuficiente`, enganches `cliente_id`, `apartado_id`, `encargo_id`.
- **venta_items**: snapshots + descuento prorrateado por línea (el residuo de
  redondeo va a la última) → margen exacto por categoría.
- **venta_pagos**: una fila por método (hoy siempre una; listo para pagos mixtos y DTE).
- **cierres_caja**: historial; cada cierre es una fila nueva y nunca se
  sobrescribe. `v_cierres_vigentes` = último cierre de cada día + cuántas veces
  se cerró. Fondo inicial y conteo opcionales. Ventas importadas no cuentan.

### Etiquetas: individual vs. stand
| | Individual (`es_grupal = false`) | Stand (`es_grupal = true`) |
|---|---|---|
| Por defecto | Aretes, sets, carteras, ropa, perfumes | Anillos, argollas, pulseras, brazaletes, cadenas, collares, accesorios |
| Etiqueta con QR | Una por pieza | Una grande para el exhibidor |
| Modo "todo el stock" | Una por pieza en stock | Una sola por código |
| Entradas nuevas | Generan etiquetas pendientes | Solo suman stock (la etiqueta se imprime desde Elegir) |
| En el POS | Escanear = 1 pieza | Escanear el QR del stand = 1 pieza del grupo |

La columna "Etiqueta" del .xlsx manda sobre el default de la categoría.

### Seguridad
- `anon`: sin acceso en fase 1. `authenticated` sin perfil activo: no ve nada.
- `duena` / `admin`: gestionan catálogo, inventario, anulaciones y caja.
- `empleada` (fase 4): vende, no edita catálogo ni anula. Tampoco lee costos,
  márgenes ni proveedores, ni siquiera consultando la base directo: las tablas
  con costo son solo para dueña/admin y el resto del panel lee `v_productos`,
  `v_movimientos` y `v_venta_items`, que los ocultan.
- Inventario, ventas y caja solo se escriben con funciones `SECURITY DEFINER`.
- En las políticas, `(select public.es_personal())`, nunca la función suelta:
  así se evalúa una vez por consulta y no una por fila (lo revisa un test).
- Fotos: ver sección 4.

### Fases futuras (diseñadas, se crean en su fase)
- **F2** ✅ hecha: ver §13 (sin anticipo por ahora).
- **F3** sin tablas nuevas (todo sale de ventas/items/movimientos);
  `notificaciones_enviadas` para no repetir avisos.
- **F4** `clientes`, `cliente_intereses`, `encargos` + `encargo_pagos`,
  `lealtad_movimientos`, `documentos_dte`.

## 4. Fotos

| Bucket | Acceso | Contenido |
|---|---|---|
| `productos` | Privado (solo personal) | Originales de todas las fotos, incluidas las no publicables |
| `catalogo` | **Público** | Copia WebP optimizada solo de fotos con `publica = true`: `catalogo/<CODIGO>/<id>.webp` |

**Decisión: bucket público aparte (no URLs firmadas).** Las URLs firmadas caducan:
romperían las vistas previas que WhatsApp/Facebook guardan en caché, impiden la
caché de CDN y obligan a firmar en cada render. Con el bucket público, el
catálogo (fase 2) puede ser estático (ISR) y las URLs son estables. Lo que no es
público nunca sale del bucket privado. Al marcar o desmarcar `publica`, la app
copia o borra el archivo y actualiza `ruta_catalogo`; `v_fotos_por_sincronizar`
lista lo que haya quedado pendiente para reintentarlo.

## 5. Importación del .xlsx (hoja "Inventario", encabezados en la fila 3)

| Columna | Campo |
|---|---|
| A Código | `productos.codigo` (validado; duplicados/vacíos → error; formatos reparables como `ARE'003` se corrigen con aviso) |
| B Producto · C Categoría | `nombre` (vacío → nombre provisional "Sets SET-003" con aviso) · se valida que coincida con el prefijo |
| E Precio venta · F Costo unitario | `precio_venta` · `costo_unitario` |
| D Stock actual | movimiento `carga_inicial` (se verifica = H Total ingresado − I Vendidas; manda el Stock actual) |
| L Origen | `origen` (Hecha a mano / Comprada) |
| M Proveedor · N Fecha ingreso | `proveedor_id` (crea o reusa) · `fecha_ingreso` |
| O Notas | `notas` |
| P Foto | nombres de archivo separados por coma → `producto_fotos` (orden = posición) |
| Q Descripción | `descripcion` (aprobada); "piedra(s) natural(es)" → `tipo_piedra = natural`; "circonia" → `circonia` |
| R Modelo | crea o reusa `modelos` (por slug) |
| S Etiqueta | Individual → `es_grupal = false`; Stand → `true` (manda sobre la categoría) |
| T En catálogo web | Sí → fotos `publica = true`; No → `false`; Sin foto → sin fotos; Revisar → `false` |

Las columnas se buscan **por el texto del encabezado**, no por la letra: si se
inserta o mueve una columna, el importador sigue funcionando.

La hoja "Ventas" se importa como ventas `origen = importacion` (no cuentan en la
caja), a las 12:00 del día indicado. La `carga_inicial` suma esas piezas al
Stock actual, de modo que tras registrar las ventas el stock queda igual al Excel.

**Cómo funciona** (`/panel/importar`, solo dueña/admin, pensado para la PC):

1. El navegador lee el .xlsx (SheetJS) y lo valida (`src/lib/importador/`):
   errores (la fila no entra) y avisos (entra igual). Nada se guarda aún.
2. Al confirmar, `importar_inventario()` crea productos, modelos, proveedores,
   stock y ventas en **una sola transacción**. Los códigos que ya existen se
   omiten (no se pisa nada editado en la app) y el mismo archivo (hash
   SHA-256) no se aplica dos veces. Queda registro en `importaciones`.
3. Las fotos del .zip se comprimen en el navegador a WebP (original 1600 px en
   `productos`; copia 1200 px en `catalogo` si es pública) y se registran en
   `producto_fotos`. Las ya subidas se saltan: si alguna falla, se vuelve a
   importar el mismo .zip y solo se suben las que faltan.

Para revisar un Excel sin importar nada:
`npm run importar:revisar -- data/inventario.xlsx [fotos.zip]`.

## 6. Punto de venta (`/panel/vender`)

- **3 toques:** escanear → **Cobrar** → botón de pago. En efectivo, cada billete
  sugerido (exacto, $25, $50…) cobra de una vez y muestra el cambio.
  Descuento ($ o %), canal y nota quedan en "más opciones".
- **Catálogo en memoria:** se cargan todos los productos al abrir (unos cientos)
  y la búsqueda es local e instantánea (código, nombre, modelo; sin acentos).
  Se recarga después de cada venta.
- **Escáner:** cámara con `BarcodeDetector` (Chrome Android) y `jsQR` de
  respaldo; lector USB/Bluetooth detectado por el ritmo de las teclas
  (`src/lib/venta/lector-usb.ts`). Códigos mal tecleados por el lector
  (`ARE'001`, `ARE001`) se corrigen con `normalizarCodigo`.
- **Cobro sin respuesta:** "Reintentar" reusa el id y no duplica. Si se cierra
  el cobro, antes del siguiente se pregunta a la base si aquel se guardó y se
  avisa aparte ("La venta anterior sí se guardó"); el carrito nunca se borra
  solo. Entradas, ajustes y conteos de stock siguen la misma idea con
  `operacion_id`.
- **Cámara:** una etiqueta cuenta una vez mientras siga a la vista; para sumar
  otra igual se aparta la cámara y se vuelve a apuntar.
- **Stand:** escanear el QR del stand suma 1 pieza a la misma línea, al mismo
  precio (tests en `venta.test.ts` y `ventas.test.sql`).
- **Sin stock:** se permite vender con aviso; la venta queda marcada.
- **A prueba de cortes:** el carrito se guarda en la tablet (`localStorage`).
  Cada cobro usa un id generado en la tablet; si no hay respuesta, ese id se
  guarda y "Reintentar" reusa el mismo, así `registrar_venta` nunca duplica.
  Si el carrito cambió tras un intento sin respuesta, primero se consulta si
  aquel se registró. Ninguna petición espera para siempre (`fetchConLimite`:
  15 s al guardar, 30 s al leer, 2 min con fotos).
- **Se cobra lo que se ve:** la tablet manda el total de la pantalla
  (`cobrar_venta`, `cobrar_apartado`, `apartar`). Si el precio cambió mientras
  tanto, la base responde `GC001`, no guarda nada y la pantalla enseña el nuevo.
- **Recibo:** enlace `wa.me` con el texto del recibo (con o sin número).
- **Ventas del día** (`/panel/ventas`): lista por día, detalle, reenviar recibo
  y anular con motivo (solo dueña/admin; las piezas vuelven al stock). Al anular
  una venta de otro día pregunta si se devolvió el dinero en efectivo: si sí,
  queda como devolución en la caja de **hoy**.

## 7. Caja (`/panel/caja`)

- **Resumen en vivo** del día (`resumen_caja`): total, número de ventas,
  promedio, anuladas y totales por método. Las ventas importadas no cuentan.
- **Cuadre de efectivo:** fondo inicial (opcional) + ventas en efectivo +
  ingresos − gastos, retiros y devoluciones = "debe haber". El contado es opcional: se escribe el total o se cuenta por
  billete y moneda (suma en centavos enteros). Muestra "Cuadra", "Sobran" o
  "Faltan".
- **Gastos, retiros e ingresos** (`caja_movimientos`,
  `registrar_movimiento_caja`): cualquiera del personal los anota hoy; en días
  pasados, y para quitarlos, solo dueña/admin. No se borran: se anulan.
- **Cerrar** (solo dueña/admin) guarda una foto del resumen en `cierres_caja`.
  Se puede **volver a cerrar** el mismo día: cada cierre es una fila nueva, el
  vigente es el más reciente y nada se sobrescribe. Si hubo ventas o
  movimientos después del último cierre, la pantalla avisa; si entran mientras
  se cuenta, `cerrar_caja` lo rechaza y enseña la cifra nueva.
- Navegación por días (`?dia=YYYY-MM-DD`, también en Ventas) y resumen del
  cierre por WhatsApp.

## 8. Productos (`/panel/productos`)

- **Lista** con búsqueda (código, nombre, modelo, color; sin acentos), chips por
  categoría y filtros: activos, stock bajo, sin foto, archivados. Los filtros
  se recuerdan al volver de una ficha. La gestora ve el valor del inventario.
- **Ficha** (`/panel/productos/ficha?codigo=…`): fotos, precio, stock
  disponible (y apartadas), datos, historial de stock con el saldo después de
  cada movimiento. La empleada solo consulta; costo, margen y proveedor solo
  los ve la gestora.
- **Nuevo** (`/panel/productos/nuevo`): se elige la categoría, el código sale de
  `siguiente_codigo()` y se guarda con `guardar_producto()` en una sola
  transacción. Modelo y proveedor se escriben por nombre (se reusan o se
  crean). Las piezas iniciales entran como movimiento `entrada` con su costo
  (las individuales quedan pendientes de etiqueta).
- **Editar** manda solo los campos que cambiaron. El código se bloquea si ya
  tiene movimientos (lo impide también el trigger).
- **Entrada** (`registrar_entrada`): piezas + costo (pasa a ser el costo del
  producto) + nota. **Ajustar** (`ajustar_stock`): quitar o agregar con motivo,
  o "contar" (se escribe cuántas hay y se ajusta la diferencia).
- **Eliminar:** solo sin ventas ni apartados; borra producto, movimientos y fotos, y libera el código.
- **Pantallas con estado:** Next conserva las pantallas visitadas; las que leen la URL o el día van
  dentro de `<PantallaNueva>` para empezar de cero al entrar.
- **Archivar/reactivar:** el producto deja de aparecer al vender y en la web;
  su historial se conserva.
- **Fotos:** cámara o galería, se comprimen a WebP en la tablet (original
  1600 px en `productos`; copia 1200 px en `catalogo` si va a la web). Se elige
  la principal, se publica o despublica (crea o borra la copia pública) y se
  borra (fila y archivos).

## 9. Resumen del negocio (`/panel/resumen`, adelanto de la fase 3)

Solo dueña/admin. Todo sale de `resumen_negocio(desde, hasta)` en una consulta.

- **Mes a mes** (`?mes=YYYY-MM`). El mes en curso se compara contra los
  **mismos días** del mes anterior y muestra la proyección al cierre ("a este
  ritmo cierras en…") y la **meta del mes** (`configuracion.meta_mensual`,
  `guardar_meta_mensual()`).
- **Cifras:** vendido, ganancia estimada y margen (solo líneas con costo),
  ventas, piezas y ticket promedio, cada una con su variación.
- **Qué hacer ahora:** consejos armados con reglas a partir de los números
  (`src/lib/resumen/analisis.ts`, con tests): reponer, meta, baja o subida,
  estancados, categoría estrella, lo que más ganancia deja, mejor día y hora
  pico (desde 10 ventas), ticket de 1 pieza, descuentos altos, fotos y costos
  faltantes.
- **Gráficos** (HTML propio, un solo color, detalle al tocar): ventas por día
  con promedio, por día de semana, por hora (solo ventas del POS), últimos 6
  meses; barras por categoría y método de pago.
- **Con foto:** lo más vendido (el #1 destacado, con stock restante), lo que
  más ganancia deja, **toca reponer** y **estancados**; cada uno abre su ficha.
- **Toca reponer** (hoy): ritmo de los últimos 60 días; entra si queda menos
  del mínimo o para menos de 30 días; sugiere pedir lo que alcanza para ~45
  días y cuánto cuesta.
- **Estancados** (hoy): con stock y sin ventas hace `dias_producto_dormido`
  (60) días, contando desde la última venta o el ingreso. Los productos
  importados sin fecha de ingreso cuentan desde la importación.
- **Compartir** el resumen por WhatsApp.
- Las ventas importadas sí cuentan (son ventas reales); no cuentan en la caja.

Datos de prueba solo locales: `npm run demo:ventas` crea ~4 meses de ventas
"[demo]" y `npm run demo:borrar` las quita y restaura todo.

## 10. Etiquetas (`/panel/etiquetas`)

Solo dueña/admin. El PDF se arma en la tablet (pdf-lib, se carga solo al
crearlo); el QR va dibujado en vectores y contiene **solo el código**.

- **Qué imprimir:** *Pendientes* (entradas sin etiqueta, `v_etiquetas_pendientes`),
  *Todo el stock* (una por pieza y una por stand) o *Elegir* (buscar y poner
  cantidades; la ficha del producto abre esta pantalla con el producto puesto).
- **Formatos:** hoja carta de 30 (2⅝ × 1″, tipo Avery 5160), hoja de 80 mini
  (1¾ × ½″, solo código y precio) y térmica de cualquier tamaño (una por
  página). En carta, los stands salen en su propia hoja de 10 (4 × 2″).
  Se puede **saltar** las ya usadas de una hoja empezada y poner **bordes** para
  probar en papel normal. Se imprime a tamaño real (100 %).
- **Ya están pegadas** (`marcar_etiquetas_pegadas`) solo después de que salieron
  bien: descuenta las que se imprimieron de cada pieza, de la entrada más vieja a
  la más nueva. Si se imprimen 2 de 5, quedan 3 pendientes.
- Lógica en `src/lib/etiquetas/` (reparto en páginas, QR y PDF, con tests; el
  test lee el QR de vuelta con jsQR).

## 11. Exportar y respaldos (`/panel/exportar`)

- **Bajar a Excel o CSV:** inventario (hoy), ventas (una hoja por venta y otra
  por producto vendido, con ganancia) y movimientos, del mes elegido o de todo
  el historial. Fechas con la hora de El Salvador y montos con formato $.
- **Respaldo completo:** todas las tablas tal cual, una hoja por tabla
  (`src/lib/respaldo/`). Se puede bajar en cualquier momento.
- **Respaldo diario:** función programada de Netlify
  (`netlify/functions/respaldo-diario.mts`, 1 a. m. de El Salvador) con la
  llave secreta; lo sube al bucket privado `respaldos` y guarda 90 días. La
  dueña/admin los ve y descarga desde la pantalla. `npm run respaldo` corre lo
  mismo a mano (local o contra producción según `.env.local`).
- **Restaurar:** la hoja "Restaurar" del mismo `.xlsx` lleva la copia exacta
  (JSON comprimido); `npm run restaurar` la convierte en un `.sql`
  transaccional que comprueba cantidades y relaciones. Pasos en
  [RESTAURAR.md](RESTAURAR.md).
- Si se agrega una tabla y no se pone en el respaldo, `npm run typecheck` falla.
- Las fotos no van en el respaldo (siguen en Storage).

## 12. Plan de la fase 1

Prioridad: **importar → vender → cerrar caja**, usable en tablet.

1. ✅ Base del proyecto (Next.js, Supabase local, CI, README).
2. ✅ Esquema: migraciones, RLS, funciones, seed y tests pgTAP.
3. ✅ Login + panel + PWA + inicio con 3 botones.
4. ✅ Importador .xlsx + fotos del .zip (con reporte de errores).
5. ✅ POS: búsqueda, carrito, cobro, recibo WhatsApp, anular; escáner cámara y USB.
6. ✅ Cierre de caja.
7. ✅ Productos (crear/editar/archivar, fotos) e inventario (entradas, ajustes, historial).
8. **Prueba real en el local.**
9. ✅ Etiquetas PDF (carta + térmica) y exportación .xlsx/CSV + respaldo diario.
10. ✅ Deploy a Netlify + Supabase producción (guía en [PUBLICAR.md](PUBLICAR.md)).

## 13. Fase 2: catálogo público y apartados

**Dónde:** el catálogo vive en la raíz (`/`) y cada pieza en `/p/CODIGO`. El QR
de la vitrina lleva al catálogo; el de las etiquetas es solo para vender (contiene
el código, no un enlace). El panel sigue en `/panel`; el
proxy de sesión solo corre en `/panel` y `/login`.

**Qué se publica:** producto `activo`, con stock **disponible** > 0 y al menos
una foto pública ya copiada al bucket `catalogo`. La descripción solo sale si
está `aprobada`. Nunca salen costos, proveedores ni notas.

**Cómo lee la web:** el visitante (`anon`) no puede leer ninguna tabla. Solo
puede llamar cuatro funciones `SECURITY DEFINER`: `catalogo_tienda`,
`catalogo_productos`, `catalogo_producto(codigo)` y `apartar` (con
`crear_apartado` por debajo). Las páginas las llaman en el servidor con
`'use cache'` y la etiqueta `catalogo`. Al guardar un producto, su stock o sus
fotos, el panel avisa a `/api/catalogo` (solo dueña/admin) y la web lo enseña en
la siguiente visita. Sin aviso (una venta, o si falló) se renueva sola: cada
minuto si hay visitas y nunca con una copia de más de 15 min. Un código que no
existe enseña "no encontrada" con `noindex`, aunque la respuesta HTTP es 200
(Next ya empezó a mandar la página). Las ~240 fichas se prerenderizan en el build (`generateStaticParams`);
las demás se generan al primer visitante. `disponible` se muestra con tope 10.

**Agrupar por Modelo:** las variantes de un mismo `modelo` son una sola tarjeta
("Desde $X", "3 opciones"); al filtrar, la tarjeta enseña la variante que cumple. En la ficha se eligen por foto y color.

**Filtros:** categoría, precio (rangos), piedra natural / circonia, hecho a
mano, búsqueda sin acentos y orden. Todo en el navegador sobre la lista ya
cargada; los filtros quedan en la URL (`?cat=ARE&piedra=natural`) para
compartirlos.

**Dónde está la tienda:** `configuracion.tienda_direccion` y `tienda_horario` salen en
el pie, al confirmar un apartado y en los datos `JewelryStore` para buscadores
(`src/lib/catalogo/tienda.ts`). Deben coincidir con el perfil de Google
([GOOGLE.md](GOOGLE.md)).

**Pedir por WhatsApp:** `wa.me/<tienda_whatsapp>` con nombre, código, precio y
el enlace de la pieza.

**Vista previa al compartir:** `opengraph-image` arma un JPEG 1200×630 (foto +
nombre + precio). Satori no dibuja WebP: la foto se convierte con `sharp`.
También hay `robots.txt`, `sitemap.xml` y datos estructurados `Product`.

### Apartados

- La clienta junta hasta **3 piezas** en "Mi apartado" (se guarda en su
  navegador), pone nombre y WhatsApp y toca **Apartar**. Al abrir
  "Mi apartado" los precios se ponen al día. `apartar`
  bloquea los productos, vuelve a comprobar lo disponible y reserva **al
  instante** por `configuracion.horas_apartado` (24 h).
- Límites contra bromas: 1 apartado vigente por número, 3 por hora por conexión
  (hash de la IP, no la IP) y 40 por hora en total.
- Estados: `pendiente` (vence solo) → `confirmado` (la dueña ya habló con la
  clienta; no vence) → `vendido` | `liberado`. "Vencido" no se guarda: es un
  pendiente con `expira_en` pasado y deja de reservar en ese instante (no hace
  falta cron).
- `v_stock.reservado` = piezas de apartados vigentes; `disponible = físico −
  reservado`. El POS muestra "Apartada" y avisa si se vende una pieza apartada
  a otra persona (se permite, como el resto de avisos de stock).
- **Panel → Apartados de la web** (también en el inicio): Activos / Vencidos /
  Historial; Cobrar (la pantalla de cobro de siempre → `cobrar_apartado`, que
  usa `registrar_venta` con precios vigentes, canal `web`, origen `apartado` y
  `ventas.apartado_id`), Confirmar, Liberar y "Liberar todos" los vencidos.
- La ficha del apartado avisa si el precio cambió desde que se apartó.

**QR de la vitrina:** Etiquetas → "QR del catálogo para la vitrina": PDF con un
cartel carta y una hoja de 4 tarjetas, con el QR a `NEXT_PUBLIC_SITE_URL`.

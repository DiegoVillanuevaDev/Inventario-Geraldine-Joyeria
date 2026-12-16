/**
 * Carrito del punto de venta. Funciones puras (sin React ni red), para poder
 * probarlas. Los cálculos replican los de `registrar_venta` en la base, que
 * es quien manda: esto solo sirve para mostrar el total antes de cobrar.
 */

export type ProductoVenta = {
  id: string;
  codigo: string;
  nombre: string;
  precio_venta: number;
  /** Stand: una sola etiqueta QR para todo el grupo; cada escaneo = 1 pieza. */
  es_grupal: boolean;
  disponible: number;
  /** Piezas apartadas desde la web (ya restadas de disponible). */
  reservado?: number;
  estado: "activo" | "archivado";
  foto_principal: string | null;
  categoria_nombre: string | null;
  modelo_nombre: string | null;
};

export type LineaCarrito = {
  producto: ProductoVenta;
  cantidad: number;
};

export type Carrito = LineaCarrito[];

export type Descuento = { tipo: "monto" | "porcentaje"; valor: number } | null;

export type MetodoPago = "efectivo" | "transferencia" | "tarjeta" | "otro";
export type Canal = "local" | "whatsapp" | "instagram" | "facebook" | "tiktok" | "otro";

export const centavos = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Centavos enteros de lo que se escribió, redondeado como Postgres: 1.005 → 101 (en flotante daría 100). */
const aCentavos = (n: number) => Math.round(Number(`${n}e2`));

/**
 * Agrega una pieza. Si el producto ya está, suma 1 a su línea: escanear dos
 * veces el QR de un stand (o dos piezas del mismo código) = cantidad 2, al
 * mismo precio. La línea agregada queda arriba, para verla al instante.
 */
export function agregar(carrito: Carrito, producto: ProductoVenta, cantidad = 1): Carrito {
  const existente = carrito.find((l) => l.producto.id === producto.id);
  if (existente) {
    return [
      { producto, cantidad: existente.cantidad + cantidad },
      ...carrito.filter((l) => l.producto.id !== producto.id),
    ];
  }
  return [{ producto, cantidad }, ...carrito];
}

/** Cambia la cantidad de una línea; 0 o menos la quita. */
export function cambiarCantidad(carrito: Carrito, productoId: string, cantidad: number): Carrito {
  if (cantidad <= 0) return carrito.filter((l) => l.producto.id !== productoId);
  return carrito.map((l) => (l.producto.id === productoId ? { ...l, cantidad: Math.floor(cantidad) } : l));
}

export function piezas(carrito: Carrito): number {
  return carrito.reduce((s, l) => s + l.cantidad, 0);
}

export type Totales = { subtotal: number; descuento: number; total: number };

export function totales(carrito: Carrito, descuento: Descuento = null): Totales {
  // En centavos enteros: tiene que dar exactamente lo mismo que la base, que
  // no cobra si el total es otro (cobrar_venta).
  const subtotal = carrito.reduce((s, l) => s + l.cantidad * aCentavos(l.producto.precio_venta), 0);
  let desc = 0;
  if (descuento && descuento.valor > 0) {
    const valor = aCentavos(descuento.valor);
    desc = descuento.tipo === "monto" ? Math.min(valor, subtotal) : Math.floor((subtotal * Math.min(valor, 10000) + 5000) / 10000);
  }
  return { subtotal: subtotal / 100, descuento: desc / 100, total: (subtotal - desc) / 100 };
}

/** Error de validación del descuento, en palabras de la tienda, o null si está bien. */
export function errorDescuento(descuento: Descuento, subtotal: number): string | null {
  if (!descuento) return null;
  if (!Number.isFinite(descuento.valor) || descuento.valor < 0) return "El descuento no es válido.";
  if (descuento.tipo === "porcentaje" && descuento.valor > 100) return "El porcentaje no puede pasar de 100 %.";
  if (descuento.tipo === "monto" && descuento.valor > subtotal) return "El descuento es mayor que el total.";
  return null;
}

/** Líneas que dejarán el stock en negativo (se permite vender, con aviso). */
export function sinStockSuficiente(carrito: Carrito): LineaCarrito[] {
  return carrito.filter((l) => l.cantidad > l.producto.disponible);
}

/** Lo que recibe `registrar_venta`. */
export function itemsParaVenta(carrito: Carrito): { producto_id: string; cantidad: number }[] {
  return carrito.map((l) => ({ producto_id: l.producto.id, cantidad: l.cantidad }));
}

/** Quita del carrito lo que ya se cobró en otra venta (p. ej. una que quedó en duda). */
export function quitarVendido(carrito: Carrito, vendido: { producto_id: string; cantidad: number }[]): Carrito {
  const faltan = new Map<string, number>();
  for (const v of vendido) faltan.set(v.producto_id, (faltan.get(v.producto_id) ?? 0) + v.cantidad);
  return carrito
    .map((l) => ({ ...l, cantidad: l.cantidad - (faltan.get(l.producto.id) ?? 0) }))
    .filter((l) => l.cantidad > 0);
}

export function cambio(total: number, recibido: number): number {
  return centavos(recibido - total);
}

/**
 * Botones de efectivo rápido: el monto exacto y los billetes con que
 * probablemente paguen. $23.50 → [23.5, 24, 25, 30, 40, 50].
 */
export function billetesSugeridos(total: number, maximo = 6): number[] {
  if (total <= 0) return [];
  const sugeridos = new Set<number>([centavos(total)]);
  for (const paso of [1, 5, 10, 20, 50, 100]) {
    const redondeado = Math.ceil(total / paso) * paso;
    if (redondeado > total) sugeridos.add(redondeado);
  }
  for (const billete of [5, 10, 20, 50, 100]) if (billete > total) sugeridos.add(billete);
  return [...sugeridos].sort((a, b) => a - b).slice(0, maximo);
}

/** Busca por código, nombre o modelo. Un código exacto (o escaneado) va primero. */
export function buscar(productos: ProductoVenta[], consulta: string, limite = 30): ProductoVenta[] {
  const q = sinAcentos(consulta.trim());
  if (!q) return [];
  const palabras = q.split(/\s+/);
  const resultados: { p: ProductoVenta; puntos: number }[] = [];
  for (const p of productos) {
    const codigo = p.codigo.toLowerCase();
    const texto = sinAcentos(`${p.codigo} ${p.nombre} ${p.modelo_nombre ?? ""} ${p.categoria_nombre ?? ""}`);
    if (!palabras.every((w) => texto.includes(w))) continue;
    let puntos = 0;
    if (codigo === q) puntos += 100;
    else if (codigo.startsWith(q)) puntos += 50;
    if (p.estado === "archivado") puntos -= 20;
    if (p.disponible > 0) puntos += 5;
    resultados.push({ p, puntos });
  }
  return resultados
    .sort((a, b) => b.puntos - a.puntos || a.p.codigo.localeCompare(b.p.codigo))
    .slice(0, limite)
    .map((r) => r.p);
}

function sinAcentos(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

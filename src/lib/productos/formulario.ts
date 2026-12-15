/**
 * Formulario de producto: validación y armado de lo que recibe
 * `guardar_producto`. Funciones puras (con tests).
 */
import { CATEGORIAS, esPrefijo } from "../categorias";
import { esCodigoValido, normalizarCodigo } from "../codigos";
import { leerMonto } from "../caja/conteo";

export type Origen = "" | "hecha_a_mano" | "comprada";
export type TipoPiedra = "ninguna" | "circonia" | "natural";

/** Valores tal como están en los campos (texto), para editar sin perder lo escrito. */
export type FormularioProducto = {
  codigo: string;
  nombre: string;
  precio_venta: string;
  costo_unitario: string;
  es_grupal: boolean;
  modelo: string;
  color: string;
  origen: Origen;
  proveedor: string;
  material: string;
  tipo_piedra: TipoPiedra;
  piedra_nombre: string;
  stock_minimo: string;
  descripcion: string;
  notas: string;
};

/** Lo que manda la base (v_productos) y usa la ficha. */
export type ProductoFicha = {
  id: string;
  codigo: string;
  nombre: string;
  precio_venta: number | string;
  costo_unitario: number | string | null;
  es_grupal: boolean;
  modelo_nombre: string | null;
  color: string | null;
  origen: string | null;
  proveedor_nombre: string | null;
  material: string | null;
  tipo_piedra: string;
  piedra_nombre: string | null;
  stock_minimo: number;
  descripcion: string | null;
  notas: string | null;
  estado: "activo" | "archivado";
  stock_fisico: number;
  disponible: number;
  stock_bajo: boolean;
  fotos_total: number;
  fotos_publicas: number;
  foto_principal: string | null;
  visible_web: boolean;
  categoria_nombre: string | null;
  margen_pct: number | string | null;
  fecha_ingreso: string | null;
};

const texto = (v: string | null | undefined) => (v ?? "").toString();
const monto = (v: number | string | null | undefined) => (v === null || v === undefined || v === "" ? "" : String(Number(v)));

/** Formulario vacío para un producto nuevo de la categoría (con su código sugerido). */
export function formularioNuevo(prefijo: string, codigoSugerido: string): FormularioProducto {
  const categoria = esPrefijo(prefijo) ? CATEGORIAS[prefijo] : null;
  return {
    codigo: codigoSugerido,
    nombre: "",
    precio_venta: "",
    costo_unitario: "",
    es_grupal: categoria?.stand ?? false,
    modelo: "",
    color: "",
    origen: "comprada",
    proveedor: "",
    material: prefijo && ["REL", "ROP", "CAR", "PER"].includes(prefijo) ? "" : "acero inoxidable",
    tipo_piedra: "ninguna",
    piedra_nombre: "",
    stock_minimo: "1",
    descripcion: "",
    notas: "",
  };
}

export function formularioDesde(p: ProductoFicha): FormularioProducto {
  return {
    codigo: p.codigo,
    nombre: p.nombre,
    precio_venta: monto(p.precio_venta),
    costo_unitario: monto(p.costo_unitario),
    es_grupal: p.es_grupal,
    modelo: texto(p.modelo_nombre),
    color: texto(p.color),
    origen: p.origen === "hecha_a_mano" || p.origen === "comprada" ? p.origen : "",
    proveedor: texto(p.proveedor_nombre),
    material: texto(p.material),
    tipo_piedra: (["ninguna", "circonia", "natural"].includes(p.tipo_piedra) ? p.tipo_piedra : "ninguna") as TipoPiedra,
    piedra_nombre: texto(p.piedra_nombre),
    stock_minimo: String(p.stock_minimo),
    descripcion: texto(p.descripcion),
    notas: texto(p.notas),
  };
}

export type Errores = Partial<Record<keyof FormularioProducto | "stock_inicial", string>>;

export type DatosProducto = {
  codigo: string;
  nombre: string;
  precio_venta: number;
  costo_unitario: number | null;
  es_grupal: boolean;
  modelo: string | null;
  color: string | null;
  origen: string | null;
  proveedor: string | null;
  material: string | null;
  tipo_piedra: TipoPiedra;
  piedra_nombre: string | null;
  stock_minimo: number;
  descripcion: string | null;
  notas: string | null;
};

const limpio = (t: string) => {
  const v = t.replace(/\s+/g, " ").trim();
  return v === "" ? null : v;
};

/** Valida el formulario. Devuelve los datos limpios o los errores por campo. */
export function validarFormulario(
  f: FormularioProducto,
  stockInicial?: string,
): { ok: true; datos: DatosProducto; stock: number } | { ok: false; errores: Errores } {
  const errores: Errores = {};

  const codigo = normalizarCodigo(f.codigo) ?? f.codigo.trim().toUpperCase();
  if (!codigo) errores.codigo = "Falta el código.";
  else if (!esCodigoValido(codigo)) errores.codigo = "Formato: ARE-001, ARE-1000 o ARE-003-VE.";
  else if (!esPrefijo(codigo.slice(0, 3))) errores.codigo = `${codigo.slice(0, 3)} no es una categoría.`;

  const nombre = limpio(f.nombre);
  if (!nombre) errores.nombre = "Falta el nombre.";

  const precio = leerMonto(f.precio_venta);
  if (precio === null) errores.precio_venta = "Falta el precio.";
  else if (precio === "invalido") errores.precio_venta = "Escribe un precio como 12 o 12.50.";

  const costo = leerMonto(f.costo_unitario);
  if (costo === "invalido") errores.costo_unitario = "Escribe un costo como 4 o 4.50.";
  else if (typeof costo === "number" && typeof precio === "number" && costo > precio) {
    // Se permite (liquidaciones), pero casi siempre es un error de dedo.
    errores.costo_unitario = "El costo es mayor que el precio. ¿Está bien?";
  }

  const minimo = f.stock_minimo.trim() === "" ? 1 : Number(f.stock_minimo);
  if (!Number.isInteger(minimo) || minimo < 0) errores.stock_minimo = "Debe ser un número entero de 0 o más.";

  let stock = 0;
  if (stockInicial !== undefined && stockInicial.trim() !== "") {
    stock = Number(stockInicial);
    if (!Number.isInteger(stock) || stock < 0) errores.stock_inicial = "Debe ser un número entero de 0 o más.";
  }

  // "Costo mayor que precio" es solo un aviso: no bloquea si es lo único.
  const bloqueantes = Object.entries(errores).filter(([k, v]) => !(k === "costo_unitario" && v?.startsWith("El costo es mayor")));
  if (bloqueantes.length > 0) return { ok: false, errores };

  return {
    ok: true,
    stock,
    datos: {
      codigo,
      nombre: nombre!,
      precio_venta: precio as number,
      costo_unitario: typeof costo === "number" ? costo : null,
      es_grupal: f.es_grupal,
      modelo: limpio(f.modelo),
      color: limpio(f.color),
      origen: f.origen || null,
      proveedor: limpio(f.proveedor),
      material: limpio(f.material),
      tipo_piedra: f.tipo_piedra,
      piedra_nombre: f.tipo_piedra === "ninguna" ? null : limpio(f.piedra_nombre),
      stock_minimo: minimo,
      descripcion: f.descripcion.trim() || null,
      notas: limpio(f.notas),
    },
  };
}

/** Avisos que no impiden guardar (p. ej. costo mayor que precio). */
export function avisos(errores: Errores): string[] {
  return errores.costo_unitario?.startsWith("El costo es mayor") ? [errores.costo_unitario] : [];
}

/** Al editar: solo los campos que cambiaron (la base deja igual lo que no viene). */
export function cambios(original: DatosProducto, nuevo: DatosProducto): Partial<DatosProducto> {
  const salida: Partial<DatosProducto> = {};
  for (const k of Object.keys(nuevo) as (keyof DatosProducto)[]) {
    if (original[k] !== nuevo[k]) (salida as Record<string, unknown>)[k] = nuevo[k];
  }
  return salida;
}

// ---------------------------------------------------------------- historial

export type Movimiento = {
  id: number;
  tipo: "carga_inicial" | "entrada" | "venta" | "devolucion" | "ajuste" | "anulacion";
  cantidad: number;
  motivo: string | null;
  fecha: string;
  venta_id: string | null;
  costo_unitario: number | string | null;
};

export const NOMBRE_MOVIMIENTO: Record<Movimiento["tipo"], string> = {
  carga_inicial: "Stock inicial",
  entrada: "Entrada",
  venta: "Venta",
  devolucion: "Devolución",
  ajuste: "Ajuste",
  anulacion: "Venta anulada",
};

/**
 * Agrega el saldo después de cada movimiento. Recibe los movimientos del más
 * nuevo al más viejo y el stock actual; si la lista está recortada, los
 * saldos siguen siendo correctos porque se calculan hacia atrás.
 */
export function conSaldo<M extends Movimiento>(movimientos: M[], stockActual: number): (M & { saldo: number })[] {
  let saldo = stockActual;
  return movimientos.map((m) => {
    const fila = { ...m, saldo };
    saldo -= m.cantidad;
    return fila;
  });
}

/** Motivos rápidos para ajustes de stock. */
export const MOTIVOS_AJUSTE = {
  restar: ["Pieza dañada", "Pérdida", "Regalo", "Conteo físico"],
  sumar: ["Conteo físico", "Devolución de clienta", "Se encontró"],
};

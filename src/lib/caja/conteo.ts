/**
 * Conteo de efectivo y cuadre de la caja. Funciones puras. Todo se suma en
 * centavos enteros para no arrastrar errores de punto flotante.
 */
import { formatearDolares } from "../formato";

export type Denominacion = { clave: string; centavos: number; etiqueta: string; tipo: "billete" | "moneda" };

/** Billetes y monedas de dólar que circulan en El Salvador. */
export const DENOMINACIONES: Denominacion[] = [
  { clave: "b100", centavos: 10000, etiqueta: "$100", tipo: "billete" },
  { clave: "b50", centavos: 5000, etiqueta: "$50", tipo: "billete" },
  { clave: "b20", centavos: 2000, etiqueta: "$20", tipo: "billete" },
  { clave: "b10", centavos: 1000, etiqueta: "$10", tipo: "billete" },
  { clave: "b5", centavos: 500, etiqueta: "$5", tipo: "billete" },
  { clave: "b1", centavos: 100, etiqueta: "$1", tipo: "billete" },
  { clave: "m100", centavos: 100, etiqueta: "$1", tipo: "moneda" },
  { clave: "m25", centavos: 25, etiqueta: "25¢", tipo: "moneda" },
  { clave: "m10", centavos: 10, etiqueta: "10¢", tipo: "moneda" },
  { clave: "m5", centavos: 5, etiqueta: "5¢", tipo: "moneda" },
  { clave: "m1", centavos: 1, etiqueta: "1¢", tipo: "moneda" },
];

export type Conteo = Record<string, number>;

/** Total contado en dólares. Ignora cantidades negativas o no enteras. */
export function totalConteo(conteo: Conteo): number {
  let centavos = 0;
  for (const d of DENOMINACIONES) {
    const n = conteo[d.clave] ?? 0;
    if (Number.isInteger(n) && n > 0) centavos += n * d.centavos;
  }
  return centavos / 100;
}

export type Cuadre = { estado: "cuadra" | "sobra" | "falta"; monto: number };

/** Compara lo contado con lo esperado (redondeado a centavos). */
export function cuadre(esperado: number, contado: number): Cuadre {
  const diferencia = Math.round(contado * 100) - Math.round(esperado * 100);
  if (diferencia === 0) return { estado: "cuadra", monto: 0 };
  return { estado: diferencia > 0 ? "sobra" : "falta", monto: Math.abs(diferencia) / 100 };
}

export function textoCuadre(c: Cuadre): string {
  if (c.estado === "cuadra") return "Cuadra exacto";
  return c.estado === "sobra" ? `Sobran ${formatearDolares(c.monto)}` : `Faltan ${formatearDolares(c.monto)}`;
}

/** Convierte lo que escribe la dueña ("25", "25.50", "$1,234.5", "25,50") a número; vacío → null. */
export function leerMonto(texto: string): number | null | "invalido" {
  const t = texto.trim().replace(/[$\s]/g, "");
  if (t === "") return null;
  const normal = t.includes(",") && !t.includes(".") ? t.replace(",", ".") : t.replace(/,/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(normal)) return "invalido";
  return Number(normal);
}

export type ResumenCaja = {
  dia: string;
  num_ventas: number;
  num_anuladas: number;
  total_ventas: number | string;
  totales_por_metodo: Record<"efectivo" | "transferencia" | "tarjeta" | "otro", number | string>;
  ticket_promedio: number | string;
  fondo_inicial: number | string;
  efectivo_ventas: number | string;
  /** Parte de efectivo_ventas que se devolvió otro día (sale de la caja de aquel día). */
  devuelto_otro_dia: number | string;
  efectivo_entradas: number | string;
  efectivo_salidas: number | string;
  efectivo_esperado: number | string;
  movimientos: MovimientoCaja[];
  cierre: CierreCaja | null;
};

export type TipoMovimiento = "gasto" | "retiro" | "ingreso" | "devolucion";
export type MovimientoCaja = {
  id: string;
  tipo: TipoMovimiento;
  monto: number | string;
  motivo: string;
  creado_en: string;
  venta_id: string | null;
};

export const NOMBRE_MOVIMIENTO: Record<TipoMovimiento, string> = {
  gasto: "Gasto",
  retiro: "Retiro",
  ingreso: "Ingreso",
  devolucion: "Devolución",
};

/** "−$5.00" o "+$10.00": lo que el movimiento le hace a la gaveta. */
export const montoConSigno = (m: Pick<MovimientoCaja, "tipo" | "monto">) =>
  `${m.tipo === "ingreso" ? "+" : "−"}${formatearDolares(m.monto)}`;

/** Debe haber = fondo + ventas en efectivo + ingresos − salidas (igual que resumen_caja). */
export function efectivoEsperado(r: Pick<ResumenCaja, "efectivo_ventas" | "efectivo_entradas" | "efectivo_salidas">, fondo: number): number {
  return Math.round((fondo + Number(r.efectivo_ventas) + Number(r.efectivo_entradas) - Number(r.efectivo_salidas)) * 100) / 100;
}

export type CierreCaja = {
  id: string;
  dia: string;
  num_ventas: number;
  num_anuladas: number;
  total_ventas: number | string;
  totales_por_metodo: Record<string, number | string>;
  fondo_inicial: number | string | null;
  efectivo_ventas: number | string;
  efectivo_entradas: number | string;
  efectivo_salidas: number | string;
  efectivo_esperado: number | string;
  efectivo_contado: number | string | null;
  diferencia: number | string | null;
  nota: string | null;
  cerrado_por: string | null;
  cerrado_en: string;
  veces_cerrado?: number;
};

const centavos = (v: number | string | null) => Math.round(Number(v ?? 0) * 100);

/**
 * ¿Qué cambió desde el último cierre? "efectivo": el conteo ya no vale, hay que
 * volver a cerrar. "ventas": cambió una venta sin tocar el efectivo de ese día
 * (por ejemplo, se anuló y el dinero se devolvió otro día).
 */
export function cambioTrasCierre(r: ResumenCaja): "efectivo" | "ventas" | null {
  if (!r.cierre) return null;
  if (centavos(r.cierre.efectivo_esperado) !== centavos(r.efectivo_esperado)) return "efectivo";
  const ventas =
    r.cierre.num_ventas !== r.num_ventas ||
    r.cierre.num_anuladas !== r.num_anuladas ||
    centavos(r.cierre.total_ventas) !== centavos(r.total_ventas);
  return ventas ? "ventas" : null;
}

const METODOS: [keyof ResumenCaja["totales_por_metodo"], string][] = [
  ["efectivo", "Efectivo"],
  ["transferencia", "Transferencia"],
  ["tarjeta", "Tarjeta"],
  ["otro", "Otro"],
];

/** Métodos con monto (efectivo siempre), para mostrar y para el texto. */
export function metodosConMonto(r: ResumenCaja): { clave: string; nombre: string; monto: number }[] {
  return METODOS.map(([clave, nombre]) => ({ clave, nombre, monto: Number(r.totales_por_metodo[clave] ?? 0) })).filter(
    (m) => m.clave === "efectivo" || m.monto > 0,
  );
}

/** Resumen del cierre para mandar por WhatsApp. */
export function textoCierre(r: ResumenCaja, cierre: CierreCaja | null, tienda: string, dia: string): string {
  const l: string[] = [`*${tienda} · Cierre de caja*`, dia, ""];
  l.push(`Ventas: ${r.num_ventas} · *${formatearDolares(r.total_ventas)}*`);
  for (const m of metodosConMonto(r)) l.push(`• ${m.nombre}: ${formatearDolares(m.monto)}`);
  if (r.num_anuladas > 0) l.push(`Anuladas: ${r.num_anuladas}`);
  if (r.movimientos.length > 0) {
    l.push("", "Entradas y salidas de la caja:");
    for (const m of r.movimientos) l.push(`• ${m.motivo}: ${montoConSigno(m)}`);
  }
  if (cierre?.efectivo_contado !== null && cierre?.efectivo_contado !== undefined) {
    l.push("");
    if (Number(cierre.fondo_inicial ?? 0) > 0) l.push(`Fondo inicial: ${formatearDolares(cierre.fondo_inicial)}`);
    l.push(`Efectivo esperado: ${formatearDolares(cierre.efectivo_esperado)}`);
    l.push(`Efectivo contado: ${formatearDolares(cierre.efectivo_contado)}`);
    l.push(textoCuadre(cuadre(Number(cierre.efectivo_esperado), Number(cierre.efectivo_contado))));
  }
  if (cierre?.nota) l.push("", `Nota: ${cierre.nota}`);
  return l.join("\n");
}

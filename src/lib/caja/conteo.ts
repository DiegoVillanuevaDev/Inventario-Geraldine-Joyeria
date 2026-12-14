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
  efectivo_esperado: number | string;
  cierre: CierreCaja | null;
};

export type CierreCaja = {
  id: string;
  dia: string;
  num_ventas: number;
  num_anuladas: number;
  total_ventas: number | string;
  totales_por_metodo: Record<string, number | string>;
  fondo_inicial: number | string | null;
  efectivo_ventas: number | string;
  efectivo_esperado: number | string;
  efectivo_contado: number | string | null;
  diferencia: number | string | null;
  nota: string | null;
  cerrado_por: string | null;
  cerrado_en: string;
  veces_cerrado?: number;
};

/** ¿Cambiaron las ventas desde el último cierre? (hubo ventas o anulaciones después) */
export function cierreDesactualizado(r: ResumenCaja): boolean {
  if (!r.cierre) return false;
  return (
    r.cierre.num_ventas !== r.num_ventas ||
    r.cierre.num_anuladas !== r.num_anuladas ||
    Math.round(Number(r.cierre.total_ventas) * 100) !== Math.round(Number(r.total_ventas) * 100)
  );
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

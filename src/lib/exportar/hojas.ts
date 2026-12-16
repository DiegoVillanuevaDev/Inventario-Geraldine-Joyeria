/**
 * Exportaciones para abrir en Excel: encabezados en español, fechas reales
 * (hora de El Salvador) y montos como números. Funciones puras (con tests).
 */
import * as XLSX from "xlsx";
import { NOMBRE_MOVIMIENTO } from "../productos/formulario";

export type Celda = string | number | boolean | Date | null;
export type Hoja = { nombre: string; filas: Record<string, Celda>[]; anchos?: number[] };

const ZONA = "America/El_Salvador";
const partes = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * Fecha con la hora de El Salvador, para Excel. SheetJS escribe la hora
 * "local" del Date, así que se arma con los números de la hora de SV: sale
 * igual en la tablet, en una computadora o en el servidor (UTC).
 */
export function fechaExcel(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const p = Object.fromEntries(partes.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return new Date(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
}

/** Un día 'YYYY-MM-DD' como fecha de Excel. */
export function diaExcel(dia: string | null | undefined): Date | null {
  if (!dia) return null;
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(a, m - 1, d);
}

const num = (v: number | string | null | undefined): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const dinero = (v: number | string | null | undefined): number | null => {
  const n = num(v);
  return n === null ? null : Math.round(n * 100) / 100;
};

export const NOMBRE_METODO: Record<string, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
  otro: "Otro",
};

// -----------------------------------------------------------------------------
// Inventario
// -----------------------------------------------------------------------------

export type ProductoExportar = {
  codigo: string;
  nombre: string;
  categoria_nombre: string | null;
  modelo_nombre: string | null;
  color: string | null;
  es_grupal: boolean;
  precio_venta: number | string;
  costo_unitario: number | string | null;
  stock_fisico: number;
  disponible: number;
  stock_minimo: number;
  proveedor_nombre: string | null;
  material: string | null;
  tipo_piedra: string | null;
  piedra_nombre: string | null;
  origen: string | null;
  estado: string;
  visible_web: boolean;
  fotos_total: number;
  fecha_ingreso: string | null;
};

export function hojaInventario(productos: ProductoExportar[]): Hoja {
  return {
    nombre: "Inventario",
    anchos: [12, 40, 14, 22, 12, 9, 9, 9, 8, 12, 12, 9, 20, 14, 18, 14, 11, 9, 8, 12],
    filas: productos.map((p) => {
      const costo = dinero(p.costo_unitario);
      const stock = Math.max(0, p.stock_fisico);
      return {
        Código: p.codigo,
        Nombre: p.nombre,
        Categoría: p.categoria_nombre,
        Modelo: p.modelo_nombre,
        Color: p.color,
        Tipo: p.es_grupal ? "Stand" : "Pieza",
        Precio: dinero(p.precio_venta),
        Costo: costo,
        Stock: p.stock_fisico,
        "Valor a costo": costo === null ? null : dinero(costo * stock),
        "Valor a precio": dinero(Number(p.precio_venta) * stock),
        "Stock mínimo": p.stock_minimo,
        Proveedor: p.proveedor_nombre,
        Material: p.material,
        Piedra:
          !p.tipo_piedra || p.tipo_piedra === "ninguna"
            ? null
            : `${p.tipo_piedra === "natural" ? "Natural" : "Circonia"}${p.piedra_nombre ? ` · ${p.piedra_nombre}` : ""}`,
        Origen: p.origen === "hecha_a_mano" ? "Hecha a mano" : p.origen === "comprada" ? "Comprada" : null,
        Estado: p.estado === "activo" ? "Activo" : "Archivado",
        "En la web": p.visible_web ? "Sí" : "No",
        Fotos: p.fotos_total,
        Ingresó: diaExcel(p.fecha_ingreso),
      };
    }),
  };
}

// -----------------------------------------------------------------------------
// Ventas
// -----------------------------------------------------------------------------

export type VentaExportar = {
  numero: number;
  fecha: string;
  subtotal: number | string;
  descuento_total: number | string;
  total: number | string;
  estado: string;
  origen: string;
  canal: string;
  nota: string | null;
  motivo_anulacion: string | null;
  venta_items: {
    codigo: string;
    nombre: string;
    cantidad: number;
    precio_unitario: number | string;
    costo_unitario: number | string | null;
    descuento: number | string;
    total_linea: number | string;
  }[];
  venta_pagos: { metodo: string; monto: number | string }[];
};

const nombreEstado = (v: VentaExportar) => (v.estado === "anulada" ? "Anulada" : "Completada");
const ORIGENES: Record<string, string> = { importacion: "Importada", apartado: "Apartado web" };
const nombreOrigen = (v: VentaExportar) => ORIGENES[v.origen] ?? "Punto de venta";
const CANALES: Record<string, string> = {
  local: "En tienda",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  web: "Web",
  otro: "Otro",
};
const nombreCanal = (v: VentaExportar) => CANALES[v.canal] ?? v.canal;

/** Dos hojas: una fila por venta y una fila por producto vendido. */
export function hojasVentas(ventas: VentaExportar[]): Hoja[] {
  const porVenta: Hoja = {
    nombre: "Ventas",
    anchos: [8, 17, 11, 10, 10, 10, 9, 28, 11, 14, 11, 30],
    filas: ventas.map((v) => ({
      "Venta #": v.numero,
      Fecha: fechaExcel(v.fecha),
      Subtotal: dinero(v.subtotal),
      Descuento: dinero(v.descuento_total),
      Total: dinero(v.total),
      Piezas: v.venta_items.reduce((s, i) => s + i.cantidad, 0),
      Productos: v.venta_items.length,
      "Pago": v.venta_pagos.map((p) => `${NOMBRE_METODO[p.metodo] ?? p.metodo} ${dinero(p.monto)?.toFixed(2)}`).join(" + "),
      Estado: nombreEstado(v),
      Origen: nombreOrigen(v),
      Canal: nombreCanal(v),
      Nota: [v.nota, v.motivo_anulacion ? `Anulada: ${v.motivo_anulacion}` : null].filter(Boolean).join(" · ") || null,
    })),
  };

  const detalle: Hoja = {
    nombre: "Productos vendidos",
    anchos: [8, 17, 12, 40, 9, 10, 10, 10, 10, 10, 11, 14, 11],
    filas: ventas.flatMap((v) =>
      v.venta_items.map((i) => {
        const costo = dinero(i.costo_unitario);
        const total = dinero(i.total_linea) ?? 0;
        return {
          "Venta #": v.numero,
          Fecha: fechaExcel(v.fecha),
          Código: i.codigo,
          Producto: i.nombre,
          Cantidad: i.cantidad,
          "Precio c/u": dinero(i.precio_unitario),
          Descuento: dinero(i.descuento),
          Total: total,
          "Costo c/u": costo,
          Ganancia: costo === null ? null : dinero(total - costo * i.cantidad),
          Estado: nombreEstado(v),
          Origen: nombreOrigen(v),
          Canal: nombreCanal(v),
        };
      }),
    ),
  };
  return [porVenta, detalle];
}

// -----------------------------------------------------------------------------
// Movimientos de inventario
// -----------------------------------------------------------------------------

export type MovimientoExportar = {
  fecha: string;
  tipo: string;
  cantidad: number;
  costo_unitario: number | string | null;
  motivo: string | null;
  productos: { codigo: string; nombre: string } | null;
  ventas: { numero: number } | null;
};

export function hojaMovimientos(movimientos: MovimientoExportar[]): Hoja {
  return {
    nombre: "Movimientos",
    anchos: [17, 12, 40, 16, 9, 10, 30, 8],
    filas: movimientos.map((m) => ({
      Fecha: fechaExcel(m.fecha),
      Código: m.productos?.codigo ?? null,
      Producto: m.productos?.nombre ?? null,
      Tipo: NOMBRE_MOVIMIENTO[m.tipo as keyof typeof NOMBRE_MOVIMIENTO] ?? m.tipo,
      Cantidad: m.cantidad,
      "Costo c/u": dinero(m.costo_unitario),
      Motivo: m.motivo,
      "Venta #": m.ventas?.numero ?? null,
    })),
  };
}

// -----------------------------------------------------------------------------
// Archivo
// -----------------------------------------------------------------------------

const FORMATO_FECHA = "dd/mm/yyyy hh:mm";
const FORMATO_DIA = "dd/mm/yyyy";
const FORMATO_DINERO = '"$"#,##0.00';
const COLUMNAS_DINERO = /^(Precio|Costo|Valor|Subtotal|Descuento|Total|Ganancia|Precio c\/u|Costo c\/u)/;

function hojaXlsx(h: Hoja): XLSX.WorkSheet {
  const ws = XLSX.utils.json_to_sheet(h.filas.length ? h.filas : [{ "(sin datos)": null }], { cellDates: true });
  const encabezados = h.filas.length ? Object.keys(h.filas[0]) : [];
  const rango = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
  encabezados.forEach((titulo, c) => {
    const dinero = COLUMNAS_DINERO.test(titulo);
    for (let f = 1; f <= rango.e.r; f++) {
      const celda = ws[XLSX.utils.encode_cell({ r: f, c })] as XLSX.CellObject | undefined;
      if (!celda) continue;
      if (celda.t === "d" || celda.v instanceof Date) celda.z = titulo === "Ingresó" ? FORMATO_DIA : FORMATO_FECHA;
      else if (dinero && celda.t === "n") celda.z = FORMATO_DINERO;
    }
  });
  if (h.anchos) ws["!cols"] = h.anchos.map((wch) => ({ wch }));
  if (encabezados.length) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rango.e.r, c: encabezados.length - 1 } }) };
  return ws;
}

export function libroXlsx(hojas: Hoja[]): Uint8Array {
  const libro = XLSX.utils.book_new();
  for (const h of hojas) XLSX.utils.book_append_sheet(libro, hojaXlsx(h), h.nombre.slice(0, 31));
  return new Uint8Array(XLSX.write(libro, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer);
}

/**
 * CSV de una hoja, para otros programas. Con BOM (Excel reconoce los acentos)
 * y fechas como texto 'YYYY-MM-DD HH:MM'.
 */
export function csv(h: Hoja): string {
  const encabezados = h.filas.length ? Object.keys(h.filas[0]) : [];
  const texto = (v: Celda): string => {
    if (v === null || v === undefined) return "";
    if (v instanceof Date) {
      const p = (n: number) => String(n).padStart(2, "0");
      const dia = `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`;
      return v.getHours() || v.getMinutes() ? `${dia} ${p(v.getHours())}:${p(v.getMinutes())}` : dia;
    }
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lineas = [encabezados.map((e) => texto(e)).join(","), ...h.filas.map((f) => encabezados.map((e) => texto(f[e])).join(","))];
  return `﻿${lineas.join("\r\n")}\r\n`;
}

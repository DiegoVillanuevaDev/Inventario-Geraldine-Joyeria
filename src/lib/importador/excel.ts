import * as XLSX from "xlsx";
import { clave, type Celda } from "./normalizar";
import type { FilaExcel, LibroLeido, Problema } from "./tipos";

/**
 * Columnas conocidas: clave normalizada del encabezado → nombre interno.
 * Se ubican por el texto del encabezado (no por la letra), así el archivo
 * sigue funcionando si alguien inserta o mueve una columna.
 */
const COLUMNAS_INVENTARIO: Record<string, string> = {
  codigo: "codigo",
  producto: "nombre",
  categoria: "categoria",
  "stock actual": "stock",
  "precio venta": "precio",
  "costo unitario": "costo",
  "total ingresado": "ingresado",
  vendidas: "vendidas",
  origen: "origen",
  proveedor: "proveedor",
  "fecha ingreso": "fecha_ingreso",
  notas: "notas",
  foto: "foto",
  fotos: "foto",
  descripcion: "descripcion",
  modelo: "modelo",
  etiqueta: "etiqueta",
  "en catalogo web": "catalogo",
};

const OBLIGATORIAS_INVENTARIO = ["codigo", "nombre", "precio", "stock"];

const COLUMNAS_VENTAS: Record<string, string> = {
  fecha: "fecha",
  codigo: "codigo",
  cantidad: "cantidad",
  producto: "producto",
  "precio unit": "precio",
  "precio unitario": "precio",
  descuento: "descuento",
  total: "total",
  "metodo de pago": "metodo",
  metodo: "metodo",
  canal: "canal",
  notas: "nota",
};

const OBLIGATORIAS_VENTAS = ["fecha", "codigo", "cantidad"];

const NOMBRE_COLUMNA: Record<string, string> = {
  codigo: "Código",
  nombre: "Producto",
  precio: "Precio venta",
  stock: "Stock actual",
  fecha: "Fecha",
  cantidad: "Cantidad",
};

/** Huella SHA-256 del archivo (para no importar el mismo dos veces). */
export async function hashArchivo(datos: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", datos);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Lee el .xlsx y devuelve las filas de las hojas "Inventario" y "Ventas". */
export function leerLibro(datos: ArrayBuffer): LibroLeido {
  const problemas: Problema[] = [];
  let libro: XLSX.WorkBook;
  try {
    libro = XLSX.read(datos, { type: "array", cellDates: false, dense: false });
  } catch {
    return {
      inventario: [],
      ventas: [],
      problemas: [{ hoja: "Archivo", severidad: "error", mensaje: "No se pudo abrir el archivo. ¿Es un Excel (.xlsx)?" }],
    };
  }

  const hojaInventario = buscarHoja(libro, "inventario") ?? libro.SheetNames[0];
  const hojaVentas = buscarHoja(libro, "ventas");

  const inventario = leerHoja(libro, hojaInventario, COLUMNAS_INVENTARIO, OBLIGATORIAS_INVENTARIO, "Inventario", problemas);
  const ventas = hojaVentas
    ? leerHoja(libro, hojaVentas, COLUMNAS_VENTAS, OBLIGATORIAS_VENTAS, "Ventas", problemas)
    : [];

  return { inventario, ventas, problemas };
}

function buscarHoja(libro: XLSX.WorkBook, nombre: string): string | undefined {
  return libro.SheetNames.find((h) => clave(h) === nombre);
}

function leerHoja(
  libro: XLSX.WorkBook,
  nombreHoja: string,
  columnas: Record<string, string>,
  obligatorias: string[],
  hoja: "Inventario" | "Ventas",
  problemas: Problema[],
): FilaExcel[] {
  const hojaXlsx = libro.Sheets[nombreHoja];
  if (!hojaXlsx || !hojaXlsx["!ref"]) return [];

  const rango = XLSX.utils.decode_range(hojaXlsx["!ref"]);
  const matriz = XLSX.utils.sheet_to_json<Celda[]>(hojaXlsx, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: true,
  });

  // La fila de encabezados es la primera (de las 15 primeras) que tenga "Código".
  const indiceEncabezado = matriz.slice(0, 15).findIndex((fila) => fila.some((c) => clave(c) === "codigo"));
  if (indiceEncabezado < 0) {
    problemas.push({
      hoja,
      severidad: "error",
      mensaje: `No se encontró la fila de encabezados (con la columna "Código") en la hoja "${nombreHoja}".`,
    });
    return [];
  }

  const indices: Record<string, number> = {};
  matriz[indiceEncabezado].forEach((c, i) => {
    const nombre = columnas[clave(c)];
    if (nombre && indices[nombre] === undefined) indices[nombre] = i;
  });

  const faltantes = obligatorias.filter((c) => indices[c] === undefined);
  if (faltantes.length > 0) {
    problemas.push({
      hoja,
      severidad: "error",
      mensaje: `Faltan columnas obligatorias: ${faltantes.map((c) => NOMBRE_COLUMNA[c] ?? c).join(", ")}.`,
    });
    return [];
  }

  const filas: FilaExcel[] = [];
  for (let i = indiceEncabezado + 1; i < matriz.length; i++) {
    const fila = matriz[i] ?? [];
    if (fila.every((c) => c === null || c === undefined || String(c).trim() === "")) continue;
    const celdas: Record<string, Celda> = {};
    for (const [nombre, indice] of Object.entries(indices)) celdas[nombre] = fila[indice] ?? null;
    filas.push({ fila: rango.s.r + i + 1, celdas });
  }
  return filas;
}

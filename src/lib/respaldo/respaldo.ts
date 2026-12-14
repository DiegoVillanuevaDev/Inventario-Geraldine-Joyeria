/**
 * Respaldo completo: todas las tablas tal cual están en la base, una hoja por
 * tabla, en un .xlsx. Sirve para no perder nada y para revisar datos a mano.
 * Lo usan la pantalla Exportar (respaldo ahora) y la función programada de
 * Netlify (respaldo diario), por eso no depende del navegador.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";
import type { Database } from "../supabase/database.types";
import { todas } from "../supabase/todas";

type Tabla = keyof Database["public"]["Tables"];

/** Orden por una columna única, para que la paginación no salte filas. */
export const TABLAS_RESPALDO: { tabla: Tabla; orden: string }[] = [
  { tabla: "productos", orden: "codigo" },
  { tabla: "movimientos_inventario", orden: "id" },
  { tabla: "ventas", orden: "numero" },
  { tabla: "venta_items", orden: "id" },
  { tabla: "venta_pagos", orden: "id" },
  { tabla: "cierres_caja", orden: "id" },
  { tabla: "categorias", orden: "prefijo" },
  { tabla: "modelos", orden: "id" },
  { tabla: "proveedores", orden: "id" },
  { tabla: "producto_fotos", orden: "id" },
  { tabla: "configuracion", orden: "clave" },
  { tabla: "perfiles", orden: "id" },
  { tabla: "importaciones", orden: "id" },
];

export const BUCKET_RESPALDOS = "respaldos";
/** Cuántos respaldos diarios se guardan (los más viejos se borran). */
export const RESPALDOS_GUARDADOS = 90;
/** Excel no acepta más de 32 767 caracteres en una celda. */
const MAX_CELDA = 32000;

export type DatosRespaldo = { tabla: string; filas: Record<string, unknown>[] }[];

export const nombreRespaldo = (dia: string) => `respaldo-${dia}.xlsx`;

export async function leerRespaldo(supabase: SupabaseClient<Database>): Promise<DatosRespaldo> {
  const datos: DatosRespaldo = [];
  for (const { tabla, orden } of TABLAS_RESPALDO) {
    const filas = await todas<Record<string, unknown>>((d, h) =>
      supabase
        .from(tabla)
        .select("*")
        .order(orden as never)
        .range(d, h),
    );
    datos.push({ tabla, filas });
  }
  return datos;
}

function valorCelda(v: unknown): string | number | boolean | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" || typeof v === "boolean") return v;
  const texto = typeof v === "string" ? v : JSON.stringify(v);
  return texto.length > MAX_CELDA ? `${texto.slice(0, MAX_CELDA)}… [recortado]` : texto;
}

export function libroRespaldo(datos: DatosRespaldo, generado: Date = new Date()): Uint8Array {
  const libro = XLSX.utils.book_new();
  const leeme = [
    ["Respaldo de Gery Collection"],
    ["Creado", generado.toISOString()],
    [],
    ["Tabla", "Filas"],
    ...datos.map((d) => [d.tabla, d.filas.length]),
    [],
    ["Cada hoja es una tabla de la base, tal cual (fechas en UTC, ISO 8601)."],
    ["Las fotos no van aquí: están en Supabase Storage (buckets productos y catalogo)."],
  ];
  const hojaLeeme = XLSX.utils.aoa_to_sheet(leeme);
  hojaLeeme["!cols"] = [{ wch: 28 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(libro, hojaLeeme, "Léeme");

  for (const { tabla, filas } of datos) {
    const columnas = filas.length ? Object.keys(filas[0]) : ["(sin filas)"];
    const aoa = [columnas, ...filas.map((f) => columnas.map((c) => valorCelda(f[c])))];
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(aoa), tabla.slice(0, 31));
  }
  return new Uint8Array(XLSX.write(libro, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer);
}

/**
 * Respaldo diario (servidor, con la llave secreta): lo sube al bucket privado
 * y borra los más viejos. Reemplaza el del mismo día si se corre dos veces.
 */
export async function subirRespaldoDiario(supabase: SupabaseClient<Database>, dia: string) {
  const datos = await leerRespaldo(supabase);
  const bytes = libroRespaldo(datos);
  const nombre = nombreRespaldo(dia);
  const { error } = await supabase.storage.from(BUCKET_RESPALDOS).upload(nombre, bytes, {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    upsert: true,
  });
  if (error) throw error;

  const { data: archivos, error: errorLista } = await supabase.storage
    .from(BUCKET_RESPALDOS)
    .list("", { limit: 1000, sortBy: { column: "name", order: "desc" } });
  if (errorLista) throw errorLista;
  const viejos = (archivos ?? [])
    .map((a) => a.name)
    .filter((n) => /^respaldo-\d{4}-\d{2}-\d{2}\.xlsx$/.test(n))
    .slice(RESPALDOS_GUARDADOS);
  if (viejos.length) {
    const { error: errorBorrar } = await supabase.storage.from(BUCKET_RESPALDOS).remove(viejos);
    if (errorBorrar) throw errorBorrar;
  }
  return { nombre, bytes: bytes.length, filas: Object.fromEntries(datos.map((d) => [d.tabla, d.filas.length])), borrados: viejos.length };
}

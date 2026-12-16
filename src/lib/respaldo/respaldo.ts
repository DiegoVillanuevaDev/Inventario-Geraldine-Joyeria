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
import { empacar, HOJA_RESTAURAR } from "./copia-exacta";

type Tabla = keyof Database["public"]["Tables"];

/**
 * Cada tabla con una columna única para ordenar (así la paginación no salta
 * filas). Es un Record a propósito: si se agrega una tabla a la base y no se
 * pone aquí, `npm run typecheck` falla y el respaldo no queda incompleto.
 */
const ORDEN: Record<Tabla, string> = {
  productos: "codigo",
  movimientos_inventario: "id",
  ventas: "numero",
  venta_items: "id",
  venta_pagos: "id",
  apartados: "numero",
  apartado_items: "id",
  cierres_caja: "id",
  caja_movimientos: "id",
  categorias: "prefijo",
  modelos: "id",
  proveedores: "id",
  producto_fotos: "id",
  configuracion: "clave",
  perfiles: "id",
  importaciones: "id",
};
export const TABLAS_RESPALDO = (Object.keys(ORDEN) as Tabla[]).map((tabla) => ({ tabla, orden: ORDEN[tabla] }));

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

export async function libroRespaldo(datos: DatosRespaldo, generado: Date = new Date()): Promise<Uint8Array> {
  const libro = XLSX.utils.book_new();
  const leeme = [
    ["Respaldo de Geraldine Joyería y Accesorios"],
    ["Creado", generado.toISOString()],
    [],
    ["Tabla", "Filas"],
    ...datos.map((d) => [d.tabla, d.filas.length]),
    [],
    ["Cada hoja es una tabla de la base, tal cual (fechas en UTC, ISO 8601)."],
    [`La hoja "${HOJA_RESTAURAR}" es la copia exacta que usa npm run restaurar (docs/RESTAURAR.md): no la edites.`],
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
  const copia = [["Copia exacta para restaurar: no editar"], ...(await empacar(datos)).map((trozo) => [trozo])];
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(copia), HOJA_RESTAURAR);
  return new Uint8Array(XLSX.write(libro, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer);
}

/**
 * Respaldo diario (servidor, con la llave secreta): lo sube al bucket privado
 * y borra los más viejos. Reemplaza el del mismo día si se corre dos veces.
 */
export async function subirRespaldoDiario(supabase: SupabaseClient<Database>, dia: string) {
  const datos = await leerRespaldo(supabase);
  const bytes = await libroRespaldo(datos);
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

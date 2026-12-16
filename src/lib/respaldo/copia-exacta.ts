/**
 * Copia exacta de los datos dentro del mismo .xlsx del respaldo.
 *
 * Las hojas por tabla son para leer: Excel no distingue vacío de "", ni el
 * texto "7" del número 7 en un JSON, y recorta celdas largas. Para restaurar
 * se usa esta copia: el JSON de todas las tablas, comprimido y en base64,
 * partido en celdas de una hoja.
 */
import * as XLSX from "xlsx";
import type { DatosRespaldo } from "./respaldo";

export const HOJA_RESTAURAR = "Restaurar";
/** Por celda (Excel acepta 32 767 caracteres). */
const TROZO = 32000;

async function pasar(bytes: Uint8Array<ArrayBuffer>, por: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(por)).arrayBuffer());
}

export async function empacar(datos: DatosRespaldo): Promise<string[]> {
  const bytes = await pasar(new TextEncoder().encode(JSON.stringify(datos)), new CompressionStream("gzip"));
  let binario = "";
  for (let i = 0; i < bytes.length; i += 8192) binario += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const texto = btoa(binario);
  const trozos: string[] = [];
  for (let i = 0; i < texto.length; i += TROZO) trozos.push(texto.slice(i, i + TROZO));
  return trozos;
}

export async function desempacar(trozos: string[]): Promise<DatosRespaldo> {
  const bytes = Uint8Array.from(atob(trozos.join("")), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await pasar(bytes, new DecompressionStream("gzip")))) as DatosRespaldo;
}

/** Lee los datos exactos de un archivo respaldo-AAAA-MM-DD.xlsx. */
export async function datosDelRespaldo(archivo: Uint8Array): Promise<DatosRespaldo> {
  const hoja = XLSX.read(archivo, { type: "array", sheets: [HOJA_RESTAURAR] }).Sheets[HOJA_RESTAURAR];
  if (!hoja) throw new Error(`Este archivo no tiene la hoja "${HOJA_RESTAURAR}": es de antes de que se pudiera restaurar, o no es un respaldo.`);
  const filas = XLSX.utils.sheet_to_json<string[]>(hoja, { header: 1 }).slice(1);
  return desempacar(filas.map((f) => String(f[0] ?? "")));
}

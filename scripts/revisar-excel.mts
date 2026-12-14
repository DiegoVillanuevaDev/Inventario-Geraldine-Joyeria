/**
 * Revisa el .xlsx (y opcionalmente el .zip de fotos) SIN importar nada.
 * Usa exactamente la misma validación que la pantalla del panel.
 *
 *   npm run importar:revisar -- data/inventario.xlsx
 *   npm run importar:revisar -- data/inventario.xlsx "data/fotos/Fotos.zip"
 */
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { leerLibro } from "../src/lib/importador/excel";
import { planificarFotos } from "../src/lib/importador/fotos";
import { agruparProblemas, describirProblema } from "../src/lib/importador/reporte";
import type { Problema } from "../src/lib/importador/tipos";
import { validarLibro } from "../src/lib/importador/validar";

const [rutaExcel, rutaZip] = process.argv.slice(2);
if (!rutaExcel) {
  console.error("Uso: npm run importar:revisar -- <archivo.xlsx> [fotos.zip]");
  process.exit(1);
}

const buffer = await readFile(rutaExcel);
const datos = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
const resultado = validarLibro(leerLibro(datos), { hoy: new Date().toISOString().slice(0, 10) });
const problemas: Problema[] = [...resultado.problemas];

let resumenFotos = "";
if (rutaZip) {
  const zip = await JSZip.loadAsync(await readFile(rutaZip));
  const entradas = Object.values(zip.files).filter((f) => !f.dir).map((f) => f.name);
  const plan = planificarFotos(resultado.productos, entradas);
  problemas.push(...plan.problemas);
  resumenFotos = `Fotos: ${plan.tareas.length} por subir (${plan.tareas.filter((t) => t.publica).length} públicas) de ${entradas.length} archivos en el zip`;
}

const r = resultado.resumen;
const dinero = (n: number) => `$${n.toFixed(2)}`;
console.log(`\nArchivo: ${rutaExcel}`);
console.log(`Filas leídas: ${r.filasLeidas} · válidas: ${r.productosValidos} · con error: ${r.filasConError}`);
console.log(`Se importarían: ${r.productosNuevos} productos (${r.stands} stands, ${r.individuales} individuales), ${r.piezas} piezas`);
console.log(`Valor: ${dinero(r.valorCosto)} a costo · ${dinero(r.valorVenta)} a precio de venta`);
console.log(`Ventas válidas: ${r.ventasValidas}`);
if (resumenFotos) console.log(resumenFotos);

const errores = problemas.filter((p) => p.severidad === "error");
const advertencias = problemas.filter((p) => p.severidad === "advertencia");
console.log(`\nErrores (${errores.length}) — estas filas NO se importan:`);
errores.forEach((p) => console.log(`  ${describirProblema(p)}`));

console.log(`\nAdvertencias (${advertencias.length}):`);
for (const { problemas: grupo } of agruparProblemas(advertencias)) {
  const mostrar = grupo.length <= 3 ? grupo : grupo.slice(0, 2);
  mostrar.forEach((p) => console.log(`  ${describirProblema(p)}`));
  if (grupo.length > 3) console.log(`  … y ${grupo.length - 2} más del mismo tipo`);
}
console.log("");
process.exit(errores.length > 0 ? 2 : 0);

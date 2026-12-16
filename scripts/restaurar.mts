/**
 * Prepara la restauración de un respaldo. NO toca ninguna base: escribe un
 * archivo .sql al lado del respaldo y dice cómo correrlo (docs/RESTAURAR.md).
 *
 *   npm run restaurar -- data/respaldo-2026-12-20.xlsx
 *   npm run restaurar -- data/respaldo-2026-12-20.xlsx --reemplazar
 */
import { readFileSync, writeFileSync } from "node:fs";
import { datosDelRespaldo } from "../src/lib/respaldo/copia-exacta";
import { sqlRestaurar } from "../src/lib/respaldo/restaurar";

const args = process.argv.slice(2);
const reemplazar = args.includes("--reemplazar");
const archivo = args.find((a) => !a.startsWith("--"));
if (!archivo?.endsWith(".xlsx")) {
  console.error("Indica el respaldo: npm run restaurar -- data/respaldo-AAAA-MM-DD.xlsx");
  process.exit(1);
}

try {
  const datos = await datosDelRespaldo(readFileSync(archivo));
  const salida = archivo.replace(/\.xlsx$/, ".sql");
  writeFileSync(salida, sqlRestaurar(datos, { reemplazar }));
  console.table(Object.fromEntries(datos.map((d) => [d.tabla, d.filas.length])));
  console.log(`Listo: ${salida}${reemplazar ? " (REEMPLAZA los datos que haya)" : ""}`);
  console.log("Todavía no se cambió ninguna base. Para correrlo, sigue docs/RESTAURAR.md.");
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}

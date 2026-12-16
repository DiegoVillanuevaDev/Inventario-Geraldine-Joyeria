import { describe, expect, it } from "vitest";
import { datosDelRespaldo } from "./copia-exacta";
import { libroRespaldo, TABLAS_RESPALDO, type DatosRespaldo } from "./respaldo";
import { sqlRestaurar } from "./restaurar";

const datos: DatosRespaldo = [
  { tabla: "configuracion", filas: [{ clave: "a", valor: "7" }, { clave: "b", valor: 7 }, { clave: "c", valor: null }] },
  { tabla: "apartados", filas: [{ id: "x", nombre: "Niña O'Brien 💍", nota: "", motivo: null }] },
  { tabla: "importaciones", filas: [{ id: "y", errores: Array.from({ length: 9000 }, (_, i) => `fila ${i} ${Math.sin(i)}`) }] },
  { tabla: "ventas", filas: [] },
];

it("el respaldo incluye los apartados", () => {
  const tablas = TABLAS_RESPALDO.map((t) => t.tabla);
  expect(tablas).toContain("apartados");
  expect(tablas).toContain("apartado_items");
});

describe("copia exacta", () => {
  it("lo que sale del .xlsx es idéntico a lo que entró", async () => {
    expect(await datosDelRespaldo(await libroRespaldo(datos))).toEqual(datos);
  });
});

describe("sqlRestaurar", () => {
  // `supabase db query --file` rechaza un archivo con más de un comando.
  it("es un solo comando, aunque los datos traigan la marca que lo cierra", () => {
    const sql = sqlRestaurar([{ tabla: "ventas", filas: [{ nota: "hola $restaurar$; adiós" }] }]);
    const marca = /^do (\$\w+\$)$/m.exec(sql)?.[1] ?? "";
    expect(marca).not.toBe("$restaurar$");
    expect(sql.split(marca)).toHaveLength(3);
    expect(sql.trimEnd().endsWith(`end\n${marca};`)).toBe(true);
  });

  it("escapa comillas y no reemplaza datos si no se pide", () => {
    const sql = sqlRestaurar(datos);
    expect(sql).toContain("Niña O''Brien 💍");
    expect(sql).toContain("v_reemplazar constant boolean := false");
    expect(sqlRestaurar(datos, { reemplazar: true })).toContain("v_reemplazar constant boolean := true");
  });
  it("parte las tablas grandes en bloques y no olvida las vacías", () => {
    const sql = sqlRestaurar([
      { tabla: "ventas", filas: Array.from({ length: 1200 }, (_, numero) => ({ numero })) },
      { tabla: "cierres_caja", filas: [] },
    ]);
    expect(sql.match(/values \('ventas'/g)).toHaveLength(3);
    expect(sql).toContain("values ('cierres_caja', '[]'::jsonb)");
  });
});

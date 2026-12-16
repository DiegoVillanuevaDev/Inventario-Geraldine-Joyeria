import { describe, expect, it } from "vitest";
import { nombreBase, planificarFotos, rutaOriginal } from "./fotos";

describe("rutas de fotos", () => {
  it("nombre base y ruta en el bucket", () => {
    expect(nombreBase("Fotos Gery/ARE-001-1.jpg")).toBe("ARE-001-1.jpg");
    expect(rutaOriginal("ARE-001", "Fotos/ARE-001-1.JPG")).toBe("ARE-001/ARE-001-1.webp");
    expect(rutaOriginal("ARE-001", "ARE 001 (copia).jpg")).toBe("ARE-001/ARE_001_copia_.webp");
  });
});

describe("planificarFotos", () => {
  const productos = [
    { codigo: "ARE-001", fotos: ["ARE-001-1.jpg", "ARE-001-2.jpg"], publicar_fotos: true },
    { codigo: "CAR-004", fotos: ["CAR-004-1.jpg", "CAR-004-9.jpg"], publicar_fotos: false },
    { codigo: "SET-003", fotos: [], publicar_fotos: false },
  ];
  const zip = ["Fotos/ARE-001-1.jpg", "Fotos/are-001-2.JPG", "Fotos/CAR-004-1.jpg", "Fotos/SOBRA-1.jpg", "__MACOSX/._x.jpg"];

  it("cruza la columna Foto con el zip (sin importar mayúsculas ni carpetas)", () => {
    const plan = planificarFotos(productos, zip);
    expect(plan.tareas.map((t) => [t.codigo, t.entradaZip, t.orden, t.publica, t.ruta])).toEqual([
      ["ARE-001", "Fotos/ARE-001-1.jpg", 0, true, "ARE-001/ARE-001-1.webp"],
      ["ARE-001", "Fotos/are-001-2.JPG", 1, true, "ARE-001/are-001-2.webp"],
      ["CAR-004", "Fotos/CAR-004-1.jpg", 0, false, "CAR-004/CAR-004-1.webp"],
    ]);
  });

  it("reporta fotos que faltan en el zip y archivos del zip sin producto", () => {
    const plan = planificarFotos(productos, zip);
    expect(plan.problemas.map((p) => p.mensaje)).toEqual([
      'La foto "CAR-004-9.jpg" de CAR-004 no está en el .zip.',
      'El archivo "SOBRA-1.jpg" del .zip no aparece en la columna Foto de ningún producto.',
    ]);
  });

  it("avisa si dos fotos del zip se llaman igual y usa la primera", () => {
    const plan = planificarFotos([productos[0]], ["A/ARE-001-1.jpg", "B/ARE-001-1.JPG", "A/ARE-001-2.jpg"]);
    expect(plan.tareas[0].entradaZip).toBe("A/ARE-001-1.jpg");
    expect(plan.problemas).toHaveLength(1);
    expect(plan.problemas[0].mensaje).toContain("dos fotos llamadas");
  });

  it("salta las fotos ya subidas (re-importar no duplica)", () => {
    const plan = planificarFotos(productos, zip, new Set(["ARE-001/ARE-001-1.webp"]));
    expect(plan.yaSubidas).toBe(1);
    expect(plan.tareas).toHaveLength(2);
  });
});

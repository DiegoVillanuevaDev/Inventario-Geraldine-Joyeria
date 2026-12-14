import { describe, expect, it } from "vitest";
import { esCodigoValido, normalizarCodigo, prefijoDe } from "./codigos";

describe("esCodigoValido", () => {
  it.each(["ARE-001", "ARE-232", "ACC-1000", "ARE-003-VE", "COL-001-ROS"])("acepta %s", (c) => {
    expect(esCodigoValido(c)).toBe(true);
  });

  it.each(["ARE-01", "ARE-00001", "are-001", "AR-001", "ARE-001-V", "ARE-001-VERD", "ARE001"])(
    "rechaza %s",
    (c) => {
      expect(esCodigoValido(c)).toBe(false);
    },
  );
});

describe("normalizarCodigo", () => {
  it.each([
    ["ARE-001", "ARE-001"],
    ["  are-001 ", "ARE-001"],
    ["ARE-003-ve", "ARE-003-VE"],
    ["https://gerycollection.example/p/ARE-001", "ARE-001"],
    ["https://gerycollection.example/p/are-003-ve?ref=vitrina", "ARE-003-VE"],
    ["/p/ACC-1000", "ACC-1000"],
    ["ARE'001", "ARE-001"], // lector USB en inglés + tablet en español
    ["ARE?001", "ARE-001"],
    ["ARE_003_VE", "ARE-003-VE"],
    ["ARE001", "ARE-001"],
    ["ARE003VE", "ARE-003-VE"],
  ])("%s → %s", (entrada, esperado) => {
    expect(normalizarCodigo(entrada)).toBe(esperado);
  });

  it.each(["", "hola", "ARE-1", "https://instagram.com/gerycollection.sv", "12345"])(
    "no reconoce %j",
    (entrada) => {
      expect(normalizarCodigo(entrada)).toBeNull();
    },
  );
});

describe("prefijoDe", () => {
  it("devuelve la categoría", () => {
    expect(prefijoDe("ARE-003-VE")).toBe("ARE");
  });
});

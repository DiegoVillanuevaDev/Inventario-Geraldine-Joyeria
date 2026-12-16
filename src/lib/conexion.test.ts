import { describe, expect, it } from "vitest";
import { esErrorDeRed, quedoEnDuda } from "./conexion";

describe("quedoEnDuda", () => {
  it("sin código pudo haberse guardado", () => {
    expect(quedoEnDuda({ code: "" })).toBe(true); // fetch falló
    expect(quedoEnDuda({})).toBe(true); // 502/504: página de error, sin código
  });
  it("con código la base lo rechazó", () => {
    expect(quedoEnDuda({ code: "22023" })).toBe(false);
    expect(quedoEnDuda(null)).toBe(false);
  });
});

it("esErrorDeRed reconoce el fallo de fetch", () => {
  expect(esErrorDeRed({ message: "TypeError: Failed to fetch" })).toBe(true);
  expect(esErrorDeRed({ message: "El carrito está vacío" })).toBe(false);
});

import { describe, expect, it } from "vitest";
import { esErrorDeRed, esperaMaxima, quedoEnDuda } from "./conexion";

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
  expect(esErrorDeRed({ message: "TimeoutError: signal timed out" })).toBe(true);
  expect(esErrorDeRed({ message: "El carrito está vacío" })).toBe(false);
});

it("las fotos tienen más tiempo que una consulta", () => {
  expect(esperaMaxima("https://x.supabase.co/rest/v1/rpc/cobrar_venta", "POST")).toBe(15_000);
  expect(esperaMaxima("https://x.supabase.co/rest/v1/v_productos")).toBe(30_000);
  expect(esperaMaxima("https://x.supabase.co/storage/v1/object/productos/a.webp")).toBe(120_000);
});

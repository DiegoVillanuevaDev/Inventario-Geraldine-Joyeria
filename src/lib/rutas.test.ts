import { describe, expect, it } from "vitest";
import { destinoSeguro } from "./rutas";

describe("destinoSeguro (a dónde volver después de entrar)", () => {
  it.each([
    ["/panel", "/panel"],
    ["/panel/vender", "/panel/vender"],
    ["/panel/productos/ARE-001", "/panel/productos/ARE-001"],
    [null, "/panel"],
    ["", "/panel"],
    ["https://otro-sitio.com", "/panel"],
    ["//otro-sitio.com/panel", "/panel"],
    ["/login", "/panel"],
    ["/panelx", "/panel"],
    ["/panel/../admin", "/panel"],
  ])("%j → %s", (siguiente, esperado) => {
    expect(destinoSeguro(siguiente)).toBe(esperado);
  });
});

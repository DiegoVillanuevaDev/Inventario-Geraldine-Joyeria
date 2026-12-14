import { describe, expect, it } from "vitest";
import { formatearDia, formatearDolares, formatearFechaLarga, hoySV, saludo, sumarDias } from "./formato";

describe("formatearDolares", () => {
  it.each([
    [0, "$0.00"],
    [12, "$12.00"],
    [1234.5, "$1,234.50"],
    ["75.30", "$75.30"], // numeric de Postgres llega como texto
    [null, "$0.00"],
    ["no-numero", "$0.00"],
  ])("%j → %s", (valor, esperado) => {
    expect(formatearDolares(valor as number | string | null)).toBe(esperado);
  });
});

describe("fechas en El Salvador (UTC-6)", () => {
  // 2026-12-14 05:30 UTC = 13 de diciembre, 23:30 en San Salvador
  const casiMedianoche = new Date("2026-12-14T05:30:00Z");

  it("usa la fecha local, no la UTC", () => {
    expect(formatearFechaLarga(casiMedianoche)).toBe("Domingo, 13 de diciembre de 2026");
  });

  it("saluda según la hora local", () => {
    expect(saludo(casiMedianoche)).toBe("Buenas noches");
    expect(saludo(new Date("2026-12-14T15:00:00Z"))).toBe("Buenos días"); // 9:00 SV
    expect(saludo(new Date("2026-12-14T20:00:00Z"))).toBe("Buenas tardes"); // 14:00 SV
  });
});


describe("días de El Salvador", () => {
  it("hoySV usa la hora de El Salvador (UTC-6)", () => {
    expect(hoySV(new Date("2026-12-15T05:30:00Z"))).toBe("2026-12-14");
    expect(hoySV(new Date("2026-12-15T06:30:00Z"))).toBe("2026-12-15");
  });
  it("sumar días y nombre del día", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
    expect(formatearDia("2026-12-14")).toBe("Lunes 14 de diciembre");
  });
});

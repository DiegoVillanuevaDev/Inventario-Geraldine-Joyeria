import { describe, expect, it } from "vitest";
import {
  cambioTrasCierre,
  cuadre,
  efectivoEsperado,
  leerMonto,
  metodosConMonto,
  montoConSigno,
  textoCierre,
  textoCuadre,
  totalConteo,
  type CierreCaja,
  type ResumenCaja,
} from "./conteo";

describe("conteo de efectivo", () => {
  it("suma billetes y monedas sin errores de centavos", () => {
    expect(totalConteo({ b20: 3, b5: 1, b1: 2, m25: 3, m10: 1, m5: 1, m1: 3 })).toBe(67.93);
    // 10 monedas de 10¢ = $1.00 exacto (en flotante 0.1*10 no siempre da 1)
    expect(totalConteo({ m10: 10 })).toBe(1);
    expect(totalConteo({ b100: 1, m100: 2 })).toBe(102);
  });

  it("ignora cantidades negativas, decimales o vacías", () => {
    expect(totalConteo({ b20: -1, b10: 1.5, b5: 2 })).toBe(10);
    expect(totalConteo({})).toBe(0);
  });
});

describe("cuadre", () => {
  it("cuadra, sobra o falta", () => {
    expect(cuadre(100, 100)).toEqual({ estado: "cuadra", monto: 0 });
    expect(cuadre(100.1, 100.3)).toEqual({ estado: "sobra", monto: 0.2 });
    expect(cuadre(87.5, 85)).toEqual({ estado: "falta", monto: 2.5 });
    expect(textoCuadre(cuadre(87.5, 85))).toBe("Faltan $2.50");
    expect(textoCuadre(cuadre(10, 10))).toBe("Cuadra exacto");
  });
});

describe("leerMonto", () => {
  it("acepta formatos comunes", () => {
    expect(leerMonto("25")).toBe(25);
    expect(leerMonto("$25.50")).toBe(25.5);
    expect(leerMonto("25,50")).toBe(25.5);
    expect(leerMonto("1,234.5")).toBe(1234.5);
    expect(leerMonto("  ")).toBeNull();
  });
  it("rechaza negativos, letras y más de 2 decimales", () => {
    expect(leerMonto("-5")).toBe("invalido");
    expect(leerMonto("abc")).toBe("invalido");
    expect(leerMonto("1.234")).toBe("invalido");
  });
});

const resumen: ResumenCaja = {
  dia: "2026-12-14",
  num_ventas: 3,
  num_anuladas: 1,
  total_ventas: "75.30",
  totales_por_metodo: { efectivo: "50.30", transferencia: "25.00", tarjeta: 0, otro: 0 },
  ticket_promedio: "25.10",
  fondo_inicial: "20.00",
  efectivo_ventas: "50.30",
  devuelto_otro_dia: 0,
  efectivo_entradas: 0,
  efectivo_salidas: 0,
  efectivo_esperado: "70.30",
  movimientos: [],
  cierre: null,
};

const cierre: CierreCaja = {
  id: "c1",
  dia: "2026-12-14",
  num_ventas: 3,
  num_anuladas: 1,
  total_ventas: "75.30",
  totales_por_metodo: resumen.totales_por_metodo,
  fondo_inicial: "20.00",
  efectivo_ventas: "50.30",
  efectivo_entradas: 0,
  efectivo_salidas: 0,
  efectivo_esperado: "70.30",
  efectivo_contado: "68.30",
  diferencia: "-2.00",
  nota: "Faltó cambio de un billete",
  cerrado_por: null,
  cerrado_en: "2026-12-15T00:30:00Z",
};

describe("resumen del día", () => {
  it("muestra efectivo siempre y otros métodos solo con monto", () => {
    expect(metodosConMonto(resumen).map((m) => m.nombre)).toEqual(["Efectivo", "Transferencia"]);
  });

  it("dice si lo que cambió después del cierre toca el efectivo", () => {
    expect(cambioTrasCierre(resumen)).toBeNull();
    expect(cambioTrasCierre({ ...resumen, cierre })).toBeNull();
    expect(cambioTrasCierre({ ...resumen, efectivo_esperado: 65.3, cierre })).toBe("efectivo");
    expect(cambioTrasCierre({ ...resumen, num_ventas: 4, total_ventas: "90.30", cierre })).toBe("ventas");
    expect(cambioTrasCierre({ ...resumen, num_anuladas: 2, cierre })).toBe("ventas");
  });

  it("gastos, retiros e ingresos cambian lo que debe haber", () => {
    expect(efectivoEsperado({ efectivo_ventas: "50.30", efectivo_entradas: "10.00", efectivo_salidas: "25.10" }, 20)).toBe(55.2);
    expect(montoConSigno({ tipo: "gasto", monto: 5 })).toBe("−$5.00");
    expect(montoConSigno({ tipo: "ingreso", monto: "10.00" })).toBe("+$10.00");
    const movimientos = [{ id: "m1", tipo: "retiro" as const, monto: "20.00", motivo: "Al banco", creado_en: "", venta_id: null }];
    expect(textoCierre({ ...resumen, movimientos }, null, "Gery Collection", "Lunes")).toContain("• Al banco: −$20.00");
  });

  it("texto del cierre para WhatsApp", () => {
    const t = textoCierre(resumen, cierre, "Gery Collection", "Lunes 14 de diciembre");
    expect(t).toContain("*Gery Collection · Cierre de caja*");
    expect(t).toContain("Ventas: 3 · *$75.30*");
    expect(t).toContain("• Transferencia: $25.00");
    expect(t).toContain("Efectivo contado: $68.30");
    expect(t).toContain("Faltan $2.00");
    expect(t).toContain("Nota: Faltó cambio de un billete");
  });
});

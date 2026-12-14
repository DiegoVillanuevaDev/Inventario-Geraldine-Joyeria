import { describe, expect, it } from "vitest";
import {
  consejos,
  finMes,
  inicioMes,
  margen,
  nombreHora,
  nombreMes,
  proyeccion,
  sumarMeses,
  textoResumen,
  variacion,
  type ResumenNegocio,
  type Totales,
} from "./analisis";

const totales = (parcial: Partial<Totales> = {}): Totales => ({
  desde: "2026-12-01",
  hasta: "2026-12-14",
  ventas: 0,
  monto: 0,
  descuentos: 0,
  ticket_promedio: 0,
  piezas: 0,
  costo: 0,
  ganancia: 0,
  monto_sin_costo: 0,
  anuladas: 0,
  ...parcial,
});

const base = (parcial: Partial<ResumenNegocio> = {}): ResumenNegocio => ({
  periodo: { desde: "2026-12-01", hasta: "2026-12-31", corte: "2026-12-14", hoy: "2026-12-14", dias: 14, dias_periodo: 31, ventana_dias: 60, dias_dormido: 60 },
  totales: totales(),
  anterior: totales(),
  por_dia: [],
  por_dia_semana: [1, 2, 3, 4, 5, 6, 7].map((dia) => ({ dia, monto: 0, ventas: 0 })),
  por_hora: [],
  por_categoria: [],
  por_metodo: [],
  top_productos: [],
  top_ganancia: [],
  meses: [],
  reponer: [],
  estancados: { total: 0, piezas: 0, valor_costo: 0, valor_venta: 0, productos: [] },
  inventario: { piezas: 0, valor_costo: 0, valor_venta: 0, productos: 0, agotados: 0, stock_bajo: 0, sin_foto: 0, sin_costo: 0, en_web: 0 },
  meta: null,
  ...parcial,
});

describe("fechas", () => {
  it("meses", () => {
    expect(inicioMes("2026-12-14")).toBe("2026-12-01");
    expect(finMes("2026-02-10")).toBe("2026-02-28");
    expect(finMes("2028-02-10")).toBe("2028-02-29");
    expect(sumarMeses("2026-12-01", 1)).toBe("2027-01-01");
    expect(sumarMeses("2026-01-15", -1)).toBe("2025-12-01");
    expect(nombreMes("2026-12-01")).toBe("Diciembre 2026");
    expect(nombreHora(0)).toBe("12 a. m.");
    expect(nombreHora(15)).toBe("3 p. m.");
  });
});

describe("números", () => {
  it("variación, proyección y margen", () => {
    expect(variacion(120, 100)).toBe(20);
    expect(variacion("80.00", "100.00")).toBe(-20);
    expect(variacion(50, 0)).toBeNull();
    expect(proyeccion(base({ totales: totales({ monto: 140 }) }))).toBe(310);
    expect(proyeccion(base({ periodo: { ...base().periodo, dias: 31 } }))).toBeNull();
    expect(margen({ monto: 100, ganancia: 30, monto_sin_costo: 40 })).toBe(50);
    expect(margen({ monto: 10, ganancia: 0, monto_sin_costo: 10 })).toBeNull();
  });
});

describe("consejos", () => {
  it("sin ventas: lo dice y no inventa patrones", () => {
    const c = consejos(base());
    expect(c.map((x) => x.id)).toEqual(["sin-ventas"]);
  });

  it("reponer, estancados y baja van primero", () => {
    const r = base({
      totales: totales({ ventas: 12, monto: 80, piezas: 12, ticket_promedio: 6.67 }),
      anterior: totales({ monto: 200 }),
      reponer: [
        {
          id: "1",
          codigo: "ARE-001",
          nombre: "Aretes cisne",
          foto_principal: null,
          disponible: 1,
          stock_minimo: 1,
          es_grupal: false,
          costo_unitario: "5.00",
          piezas_ventana: 30,
          ultima_venta: null,
          cobertura_dias: 2,
          sugerido: 22,
        },
      ],
      estancados: { total: 3, piezas: 9, valor_costo: "120.00", valor_venta: 300, productos: [] },
      por_dia_semana: [1, 2, 3, 4, 5, 6, 7].map((dia) => ({ dia, monto: dia === 6 ? 40 : 40 / 6, ventas: 1 })),
    });
    const c = consejos(r);
    expect(c.slice(0, 3).map((x) => x.id)).toEqual(["reponer", "baja", "estancados"]);
    expect(c[0].titulo).toBe("1 producto se acaba esta semana");
    expect(c[0].detalle).toContain("$110.00");
    expect(c.find((x) => x.id === "baja")?.titulo).toBe("Vas 60% abajo del mes pasado");
    expect(c.find((x) => x.id === "dia")?.titulo).toBe("Los sábados vendes más (50%)");
    expect(c.some((x) => x.id === "ticket")).toBe(true);
  });

  it("meta: cuánto falta por día", () => {
    const c = consejos(base({ meta: 1000, totales: totales({ ventas: 5, monto: 400, piezas: 5 }) }));
    const meta = c.find((x) => x.id === "meta");
    expect(meta?.titulo).toBe("Faltan $600.00 para la meta");
    expect(meta?.detalle).toContain("17 días");
  });

  it("hora pico con ventana de 2 horas", () => {
    const r = base({
      totales: totales({ ventas: 12, monto: 120, piezas: 20 }),
      por_hora: [
        { hora: 10, ventas: 2, monto: 20 },
        { hora: 15, ventas: 5, monto: 50 },
        { hora: 16, ventas: 4, monto: 40 },
        { hora: 18, ventas: 1, monto: 10 },
      ],
    });
    expect(consejos(r).find((x) => x.id === "hora")?.titulo).toBe("Hora pico: 3 p. m. a 5 p. m.");
  });
});

describe("texto por WhatsApp", () => {
  it("incluye totales, top y reponer", () => {
    const r = base({
      totales: totales({ ventas: 2, monto: 30, piezas: 3, ganancia: 12 }),
      anterior: totales({ monto: 20 }),
      top_productos: [
        { id: "1", codigo: "ARE-001", nombre: "Aretes cisne", foto_principal: null, piezas: 3, monto: 30, ganancia: 12, disponible: 2, es_grupal: false, estado: "activo" },
      ],
    });
    const texto = textoResumen(r, "diciembre 2026", "Gery Collection");
    expect(texto).toContain("Vendido: *$30.00* (+50% vs mes pasado)");
    expect(texto).toContain("1. Aretes cisne (ARE-001) · 3");
  });
});

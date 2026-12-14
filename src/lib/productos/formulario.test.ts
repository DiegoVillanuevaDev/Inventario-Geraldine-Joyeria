import { describe, expect, it } from "vitest";
import {
  avisos,
  cambios,
  conSaldo,
  formularioDesde,
  formularioNuevo,
  validarFormulario,
  type Movimiento,
  type ProductoFicha,
} from "./formulario";

describe("formulario nuevo", () => {
  it("stand o individual según la categoría y material por defecto", () => {
    expect(formularioNuevo("ANI", "ANI-007")).toMatchObject({ codigo: "ANI-007", es_grupal: true, material: "acero inoxidable" });
    expect(formularioNuevo("ARE", "ARE-232")).toMatchObject({ es_grupal: false });
    expect(formularioNuevo("CAR", "CAR-019")).toMatchObject({ es_grupal: false, material: "" });
  });
});

describe("validarFormulario", () => {
  const base = { ...formularioNuevo("ARE", "ARE-232"), nombre: " Aretes   luna ", precio_venta: "12.50", costo_unitario: "4" };

  it("limpia y convierte", () => {
    const r = validarFormulario({ ...base, codigo: "are232", modelo: "  ", tipo_piedra: "ninguna", piedra_nombre: "ojo" }, "3");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.stock).toBe(3);
    expect(r.datos).toMatchObject({
      codigo: "ARE-232",
      nombre: "Aretes luna",
      precio_venta: 12.5,
      costo_unitario: 4,
      modelo: null,
      piedra_nombre: null,
      stock_minimo: 1,
    });
  });

  it("errores por campo", () => {
    const r = validarFormulario({ ...base, codigo: "XX-1", nombre: "", precio_venta: "", stock_minimo: "-1" }, "1.5");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errores).sort()).toEqual(["codigo", "nombre", "precio_venta", "stock_inicial", "stock_minimo"]);
  });

  it("categoría desconocida y precio con letras", () => {
    const r = validarFormulario({ ...base, codigo: "XYZ-001", precio_venta: "doce" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errores.codigo).toMatch(/no es una categoría/);
    expect(r.errores.precio_venta).toBeDefined();
  });

  it("costo mayor que precio: avisa pero deja guardar", () => {
    const r = validarFormulario({ ...base, costo_unitario: "20" });
    expect(r.ok).toBe(true);
    expect(avisos({ costo_unitario: "El costo es mayor que el precio. ¿Está bien?" })).toHaveLength(1);
  });
});

describe("editar", () => {
  const ficha: ProductoFicha = {
    id: "p1",
    codigo: "ARE-001",
    nombre: "Aretes cisne",
    precio_venta: "10.00",
    costo_unitario: "5.00",
    es_grupal: false,
    modelo_nombre: "Aretes cisne",
    color: null,
    origen: "comprada",
    proveedor_nombre: null,
    material: "acero inoxidable",
    tipo_piedra: "ninguna",
    piedra_nombre: null,
    stock_minimo: 1,
    descripcion: "Aretes",
    notas: null,
    estado: "activo",
    stock_fisico: 2,
    disponible: 2,
    stock_bajo: false,
    fotos_total: 1,
    fotos_publicas: 1,
    foto_principal: null,
    visible_web: true,
    categoria_nombre: "Aretes",
    margen_pct: 50,
    fecha_ingreso: null,
  };

  it("el formulario de un producto existente valida igual que en la base", () => {
    const f = formularioDesde(ficha);
    expect(f.precio_venta).toBe("10");
    const r = validarFormulario(f);
    expect(r.ok).toBe(true);
  });

  it("solo manda lo que cambió", () => {
    const antes = validarFormulario(formularioDesde(ficha));
    const despues = validarFormulario({ ...formularioDesde(ficha), precio_venta: "12", modelo: "" });
    if (!antes.ok || !despues.ok) throw new Error("debería validar");
    expect(cambios(antes.datos, despues.datos)).toEqual({ precio_venta: 12, modelo: null });
    expect(cambios(antes.datos, antes.datos)).toEqual({});
  });
});

describe("historial con saldo", () => {
  it("calcula el saldo después de cada movimiento (del más nuevo al más viejo)", () => {
    const m = (id: number, tipo: Movimiento["tipo"], cantidad: number): Movimiento => ({
      id,
      tipo,
      cantidad,
      motivo: null,
      fecha: "2026-12-14T00:00:00Z",
      venta_id: null,
      costo_unitario: null,
    });
    const filas = conSaldo([m(4, "anulacion", 2), m(3, "venta", -2), m(2, "entrada", 3), m(1, "carga_inicial", 2)], 5);
    expect(filas.map((f) => f.saldo)).toEqual([5, 3, 5, 2]);
  });
});

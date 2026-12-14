import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { hashArchivo, leerLibro } from "./excel";
import { fecha, numero, slug } from "./normalizar";
import { cargaParaImportar, separarFotos, tipoPiedra, validarLibro } from "./validar";
import type { Celda } from "./normalizar";

const ENCABEZADOS = [
  "Código", "Producto", "Categoría", "Stock actual", "Precio venta", "Costo unitario", "Margen %",
  "Total ingresado", "Vendidas", "Valor a costo", "Valor a venta", "Origen", "Proveedor",
  "Fecha ingreso", "Notas", "Foto", "Descripción", "Modelo", "Etiqueta", "En catálogo web",
];

type FilaInv = Partial<Record<(typeof ENCABEZADOS)[number], Celda>>;

function fila(datos: FilaInv): Celda[] {
  return ENCABEZADOS.map((h) => datos[h] ?? null);
}

function base(extra: FilaInv = {}): FilaInv {
  return {
    "Código": "ARE-001", Producto: "Aretes cisne rosé", "Categoría": "Aretes", "Stock actual": 2,
    "Precio venta": 10, "Costo unitario": 5, "Total ingresado": 2, Vendidas: 0, Origen: "Hecha a mano",
    Foto: "ARE-001-1.jpg, ARE-001-2.jpg", "Descripción": "Aretes de botón", Modelo: "Aretes cisne",
    Etiqueta: "Individual", "En catálogo web": "Sí", ...extra,
  };
}

/** Arma un .xlsx como el de la tienda: resumen en fila 1, encabezados en fila 3. */
function libroXlsx(inventario: FilaInv[], ventas: Celda[][] = []): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const inv = XLSX.utils.aoa_to_sheet([
    ["Productos", inventario.length, "Piezas en stock", 0],
    [],
    ENCABEZADOS,
    ...inventario.map(fila),
  ]);
  XLSX.utils.book_append_sheet(wb, inv, "Inventario");
  const ven = XLSX.utils.aoa_to_sheet([
    ["Vendido hoy", 0],
    [],
    ["Fecha", "Código", "Cantidad", "Producto", "Precio unit.", "Descuento", "Total", "Método de pago", "Canal", "Notas"],
    ...ventas,
  ]);
  XLSX.utils.book_append_sheet(wb, ven, "Ventas");
  const salida = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return salida;
}

function validar(inventario: FilaInv[], ventas: Celda[][] = [], existentes: string[] = []) {
  return validarLibro(leerLibro(libroXlsx(inventario, ventas)), {
    codigosExistentes: new Set(existentes),
    hoy: "2026-12-14",
  });
}

const errores = (r: ReturnType<typeof validar>) => r.problemas.filter((p) => p.severidad === "error");
const advertencias = (r: ReturnType<typeof validar>) => r.problemas.filter((p) => p.severidad === "advertencia");

describe("normalizar", () => {
  it("números con formato", () => {
    expect(numero("$10.50")).toBe(10.5);
    expect(numero("10,50")).toBe(10.5);
    expect(numero("1,234.50")).toBe(1234.5);
    expect(numero("")).toBeNull();
    expect(numero("abc")).toBeNaN();
  });

  it("fechas: serie de Excel, ISO y día/mes/año", () => {
    expect(fecha(46336)).toBe("2026-11-10");
    expect(fecha("2026-11-20")).toBe("2026-11-20");
    expect(fecha("20/11/2026")).toBe("2026-11-20");
    expect(fecha("31/02/2026")).toBe("invalida");
    expect(fecha(null)).toBeNull();
  });

  it("slug del modelo", () => {
    expect(slug("Aretes Cisne Rosé")).toBe("aretes-cisne-rose");
  });

  it("separa la columna Foto", () => {
    expect(separarFotos("ARE-001-1.jpg, ARE-001-2.jpg;ARE-001-1.jpg")).toEqual(["ARE-001-1.jpg", "ARE-001-2.jpg"]);
    expect(separarFotos(null)).toEqual([]);
  });

  it("tipo de piedra por la descripción", () => {
    expect(tipoPiedra("Collar con Piedra Natural de ojo de tigre")).toBe("natural");
    expect(tipoPiedra("Aretes con circonias")).toBe("circonia");
    expect(tipoPiedra("Aretes lisos")).toBe("ninguna");
    expect(tipoPiedra(null)).toBe("ninguna");
  });
});

describe("leerLibro", () => {
  it("encuentra los encabezados en la fila 3 y numera filas como Excel", () => {
    const libro = leerLibro(libroXlsx([base(), base({ "Código": "ARE-002" })]));
    expect(libro.problemas).toEqual([]);
    expect(libro.inventario.map((f) => f.fila)).toEqual([4, 5]);
    expect(libro.inventario[0].celdas.codigo).toBe("ARE-001");
    expect(libro.ventas).toEqual([]);
  });

  it("reporta columnas obligatorias faltantes", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Código", "Producto"], ["ARE-001", "x"]]), "Inventario");
    const libro = leerLibro(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
    expect(libro.problemas[0].mensaje).toMatch(/Precio venta, Stock actual/);
  });

  it("no revienta con un archivo que no es Excel", () => {
    const libro = leerLibro(new TextEncoder().encode("hola").buffer as ArrayBuffer);
    expect(libro.inventario).toEqual([]);
  });

  it("hash estable del archivo", async () => {
    const datos = new TextEncoder().encode("abc").buffer as ArrayBuffer;
    expect(await hashArchivo(datos)).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("validarLibro: productos", () => {
  it("convierte una fila correcta", () => {
    const r = validar([base({ "Descripción": "Aretes con piedra natural" })]);
    expect(errores(r)).toEqual([]);
    expect(r.productos[0]).toMatchObject({
      codigo: "ARE-001",
      nombre: "Aretes cisne rosé",
      precio_venta: 10,
      costo_unitario: 5,
      stock: 2,
      es_grupal: false,
      origen: "hecha_a_mano",
      modelo_slug: "aretes-cisne",
      tipo_piedra: "natural",
      fotos: ["ARE-001-1.jpg", "ARE-001-2.jpg"],
      publicar_fotos: true,
    });
    expect(r.resumen).toMatchObject({ productosNuevos: 1, piezas: 2, valorCosto: 10, valorVenta: 20, fotosReferenciadas: 2 });
  });

  it("Etiqueta Stand manda sobre la categoría (SET-043)", () => {
    const r = validar([base({ "Código": "SET-043", "Categoría": "Sets", Etiqueta: "Stand" })]);
    expect(r.productos[0].es_grupal).toBe(true);
  });

  it("sin Etiqueta usa el default de la categoría (null) y avisa", () => {
    const r = validar([base({ "Código": "ANI-001", "Categoría": "Anillos", Etiqueta: null })]);
    expect(r.productos[0].es_grupal).toBeNull();
    expect(advertencias(r)[0].mensaje).toMatch(/Stand por la categoría/);
    expect(r.resumen.stands).toBe(1);
  });

  it("código vacío, inválido, de categoría desconocida o repetido → error y no se importa", () => {
    const r = validar([
      base({ "Código": null }),
      base({ "Código": "ARE-1" }),
      base({ "Código": "XYZ-001" }),
      base({ "Código": "ARE-010" }),
      base({ "Código": "are-010" }),
      base({ "Código": "ARE-011" }),
    ]);
    expect(r.productos.map((p) => p.codigo)).toEqual(["ARE-011"]);
    expect(errores(r).map((e) => e.fila)).toEqual([4, 5, 6, 7, 8]);
    expect(errores(r).find((e) => e.fila === 7)?.mensaje).toMatch(/repetido \(filas 7, 8\)/);
    expect(r.resumen.filasConError).toBe(5);
  });

  it("corrige códigos con formato reparable y avisa", () => {
    const r = validar([base({ "Código": "ARE'003" })]);
    expect(r.productos[0].codigo).toBe("ARE-003");
    expect(advertencias(r)[0].mensaje).toMatch(/Se corrigió/);
  });

  it("precio faltante o stock decimal → error", () => {
    const r = validar([base({ "Precio venta": null }), base({ "Código": "ARE-002", "Stock actual": 1.5 })]);
    expect(r.productos).toEqual([]);
    expect(errores(r)).toHaveLength(2);
  });

  it("avisa si stock no cuadra con ingresado − vendidas y si falta costo", () => {
    const r = validar([base({ "Stock actual": 3, "Total ingresado": 5, Vendidas: 1, "Costo unitario": null })]);
    expect(r.productos[0].stock).toBe(3);
    expect(advertencias(r).map((a) => a.columna)).toEqual(expect.arrayContaining(["Stock actual", "Costo unitario"]));
  });

  it("sin nombre: nombre provisional con aviso (no se pierde el stock)", () => {
    const r = validar([base({ "Código": "SET-003", "Categoría": "Sets", Producto: null })]);
    expect(errores(r)).toEqual([]);
    expect(r.productos[0].nombre).toBe("Sets SET-003");
    expect(advertencias(r)[0].mensaje).toMatch(/Sin nombre/);
  });

  it("En catálogo web: No / Sin foto / Revisar", () => {
    const r = validar([
      base({ "Código": "ARE-001", "En catálogo web": "No" }),
      base({ "Código": "ARE-002", Foto: null, "En catálogo web": "Sin foto" }),
      base({ "Código": "ARE-003", "En catálogo web": "Revisar" }),
      base({ "Código": "ARE-004", Foto: "ARE-004.jpg", "En catálogo web": "Sin foto" }),
    ]);
    expect(r.productos.map((p) => [p.codigo, p.publicar_fotos, p.fotos.length])).toEqual([
      ["ARE-001", false, 2],
      ["ARE-002", false, 0],
      ["ARE-003", false, 2],
      ["ARE-004", false, 0],
    ]);
  });

  it("avisa si una foto no empieza con el código", () => {
    const r = validar([base({ Foto: "ARE-009.jpg" })]);
    expect(advertencias(r)[0].mensaje).toMatch(/no empieza con el código/);
  });

  it("códigos que ya existen se marcan y no van en la carga", () => {
    const r = validar([base(), base({ "Código": "ARE-002" })], [], ["ARE-001"]);
    expect(r.productos.find((p) => p.codigo === "ARE-001")?.ya_existe).toBe(true);
    expect(r.resumen).toMatchObject({ productosNuevos: 1, productosExistentes: 1 });
    expect(cargaParaImportar(r).productos.map((p) => p.codigo)).toEqual(["ARE-002"]);
  });
});

describe("validarLibro: ventas", () => {
  const venta = (extra: Partial<Record<string, Celda>> = {}): Celda[] => {
    const v = {
      fecha: "20/11/2026", codigo: "ARE-001", cantidad: 1, producto: "x", precio: 10, descuento: 1,
      total: 9, metodo: "Efectivo", canal: "Instagram", nota: null, ...extra,
    };
    return [v.fecha, v.codigo, v.cantidad, v.producto, v.precio, v.descuento, v.total, v.metodo, v.canal, v.nota];
  };

  it("convierte una venta correcta", () => {
    const r = validar([base()], [venta()]);
    expect(errores(r)).toEqual([]);
    expect(r.ventas[0]).toMatchObject({
      fecha: "2026-11-20", codigo: "ARE-001", cantidad: 1, precio_unitario: 10, descuento: 1, total: 9,
      metodo: "efectivo", canal: "instagram",
    });
  });

  it("ajusta el descuento si el total no cuadra (y avisa)", () => {
    const r = validar([base()], [venta({ descuento: 0, total: 8 })]);
    expect(r.ventas[0]).toMatchObject({ descuento: 2, total: 8 });
  });

  it("rechaza código ausente, fecha futura, cantidad 0 y total mayor al subtotal", () => {
    const r = validar([base()], [
      venta({ codigo: "ARE-099" }),
      venta({ fecha: "2027-01-01" }),
      venta({ cantidad: 0 }),
      venta({ total: 50 }),
    ]);
    expect(r.ventas).toEqual([]);
    expect(errores(r)).toHaveLength(4);
  });

  it("método y canal desconocidos → Otro con aviso", () => {
    const r = validar([base()], [venta({ metodo: "Bitcoin", canal: "Feria" })]);
    expect(r.ventas[0]).toMatchObject({ metodo: "otro", canal: "otro" });
    expect(advertencias(r).filter((a) => a.hoja === "Ventas")).toHaveLength(2);
  });
});

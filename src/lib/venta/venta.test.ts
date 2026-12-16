import { describe, expect, it } from "vitest";
import {
  agregar,
  billetesSugeridos,
  buscar,
  cambiarCantidad,
  cambio,
  errorDescuento,
  itemsParaVenta,
  quitarVendido,
  piezas,
  sinStockSuficiente,
  totales,
  type ProductoVenta,
} from "./carrito";
import { enlaceWhatsApp, telefonoValido, textoRecibo, type ResumenVenta } from "./recibo";

function producto(codigo: string, extra: Partial<ProductoVenta> = {}): ProductoVenta {
  return {
    id: `id-${codigo}`,
    codigo,
    nombre: `Producto ${codigo}`,
    precio_venta: 10,
    es_grupal: false,
    disponible: 1,
    estado: "activo",
    foto_principal: null,
    categoria_nombre: "Aretes",
    modelo_nombre: null,
    ...extra,
  };
}

const stand = producto("ANI-001", { nombre: "Anillos dorados", categoria_nombre: "Anillos", es_grupal: true, disponible: 35, precio_venta: 5 });
const aretes = producto("ARE-001", { nombre: "Aretes cisne rosé", precio_venta: 12.5 });

describe("carrito", () => {
  it("STAND: escanear el QR del stand suma 1 pieza del grupo", () => {
    const c = agregar([], stand);
    expect(c).toHaveLength(1);
    expect(c[0].cantidad).toBe(1);
    expect(itemsParaVenta(c)).toEqual([{ producto_id: "id-ANI-001", cantidad: 1 }]);
  });

  it("STAND: dos escaneos = una línea con 2 piezas al mismo precio", () => {
    const c = agregar(agregar([], stand), stand);
    expect(c).toHaveLength(1);
    expect(c[0].cantidad).toBe(2);
    expect(totales(c).total).toBe(10);
    expect(itemsParaVenta(c)).toEqual([{ producto_id: "id-ANI-001", cantidad: 2 }]);
  });

  it("lo último agregado queda arriba", () => {
    const c = agregar(agregar(agregar([], stand), aretes), stand);
    expect(c.map((l) => l.producto.codigo)).toEqual(["ANI-001", "ARE-001"]);
    expect(piezas(c)).toBe(3);
  });

  it("cambiar cantidad y quitar con 0", () => {
    let c = agregar(agregar([], stand), aretes);
    c = cambiarCantidad(c, "id-ANI-001", 4);
    expect(c.find((l) => l.producto.codigo === "ANI-001")?.cantidad).toBe(4);
    c = cambiarCantidad(c, "id-ARE-001", 0);
    expect(c.map((l) => l.producto.codigo)).toEqual(["ANI-001"]);
  });

  it("avisa cuando se vende más de lo disponible (pero se permite)", () => {
    const c = agregar(agregar([], aretes), aretes);
    expect(sinStockSuficiente(c).map((l) => l.producto.codigo)).toEqual(["ARE-001"]);
    expect(sinStockSuficiente(agregar([], producto("ARE-002", { disponible: 0 })))).toHaveLength(1);
  });
});

describe("quitarVendido (venta en duda que sí se guardó)", () => {
  const carrito = agregar(agregar([], producto("ANI-001"), 3), producto("ARE-001"));
  it("el mismo carrito queda vacío", () => {
    expect(quitarVendido(carrito, itemsParaVenta(carrito))).toEqual([]);
  });
  it("resta solo lo vendido y deja lo demás", () => {
    expect(itemsParaVenta(quitarVendido(carrito, [{ producto_id: "id-ANI-001", cantidad: 2 }]))).toEqual([
      { producto_id: "id-ARE-001", cantidad: 1 },
      { producto_id: "id-ANI-001", cantidad: 1 },
    ]);
  });
  it("si era de otra clienta no cambia nada", () => {
    expect(quitarVendido(carrito, [{ producto_id: "id-COL-001", cantidad: 1 }])).toEqual(carrito);
  });
});

describe("totales y descuentos (igual que registrar_venta)", () => {
  const c = agregar(agregar(agregar([], stand), stand), aretes); // 5*2 + 12.5 = 22.5

  it("sin descuento", () => {
    expect(totales(c)).toEqual({ subtotal: 22.5, descuento: 0, total: 22.5 });
  });

  it("descuento en monto", () => {
    expect(totales(c, { tipo: "monto", valor: 2.5 })).toEqual({ subtotal: 22.5, descuento: 2.5, total: 20 });
  });

  it("redondea el porcentaje igual que Postgres, sin errores de flotante", () => {
    const con = (precio: number) => [{ ...c[0], cantidad: 1, producto: { ...c[0].producto, precio_venta: precio } }];
    // 8.10 × 15 % = 1.215 → 1.22 (en flotante 1.2149999…)
    expect(totales(con(8.1), { tipo: "porcentaje", valor: 15 }).descuento).toBe(1.22);
    expect(totales(con(1.15), { tipo: "porcentaje", valor: 50 }).descuento).toBe(0.58);
    expect(totales(con(10), { tipo: "monto", valor: 1.005 }).descuento).toBe(1.01);
  });

  it("descuento en porcentaje redondeado a centavos", () => {
    expect(totales(c, { tipo: "porcentaje", valor: 15 })).toEqual({ subtotal: 22.5, descuento: 3.38, total: 19.12 });
  });

  it("valida el descuento", () => {
    expect(errorDescuento({ tipo: "monto", valor: 30 }, 22.5)).toMatch(/mayor/);
    expect(errorDescuento({ tipo: "porcentaje", valor: 120 }, 22.5)).toMatch(/100/);
    expect(errorDescuento({ tipo: "monto", valor: -1 }, 22.5)).toMatch(/válido/);
    expect(errorDescuento({ tipo: "porcentaje", valor: 10 }, 22.5)).toBeNull();
    expect(errorDescuento(null, 22.5)).toBeNull();
  });

  it("cambio", () => {
    expect(cambio(22.5, 25)).toBe(2.5);
    expect(cambio(19.12, 20)).toBe(0.88);
  });
});

describe("billetes sugeridos", () => {
  it("monto exacto y billetes probables", () => {
    expect(billetesSugeridos(23.5)).toEqual([23.5, 24, 25, 30, 40, 50]);
    expect(billetesSugeridos(25)).toEqual([25, 30, 40, 50, 100]);
    expect(billetesSugeridos(3.75)).toEqual([3.75, 4, 5, 10, 20, 50]);
    expect(billetesSugeridos(0)).toEqual([]);
  });
});

describe("buscar", () => {
  const productos = [
    aretes,
    stand,
    producto("ARE-010", { nombre: "Aretes corazón", modelo_nombre: "Aretes cisne" }),
    producto("ARE-100", { nombre: "Argolla", estado: "archivado" }),
  ];

  it("código exacto primero", () => {
    expect(buscar(productos, "are-001")[0].codigo).toBe("ARE-001");
  });

  it("por palabras sin acentos, en nombre o modelo", () => {
    expect(buscar(productos, "cisne rose").map((p) => p.codigo)).toEqual(["ARE-001"]);
    expect(buscar(productos, "cisne").map((p) => p.codigo)).toEqual(["ARE-001", "ARE-010"]);
    expect(buscar(productos, "corazon").map((p) => p.codigo)).toEqual(["ARE-010"]);
  });

  it("archivados al final y consulta vacía sin resultados", () => {
    expect(buscar(productos, "ARE").at(-1)?.codigo).toBe("ARE-100");
    expect(buscar(productos, "   ")).toEqual([]);
  });
});

describe("recibo", () => {
  const venta: ResumenVenta = {
    id: "v1",
    numero: 12,
    folio: "V-00012",
    fecha: "2026-12-14T20:30:00Z",
    estado: "completada",
    canal: "local",
    nota: null,
    subtotal: "22.50",
    descuento_total: "2.50",
    total: "20.00",
    monto_recibido: "25.00",
    cambio: "5.00",
    items: [
      { producto_id: "a", codigo: "ANI-001", nombre: "Anillos dorados", cantidad: 2, precio_unitario: "5.00", total_linea: "8.89" },
      { producto_id: "b", codigo: "ARE-001", nombre: "Aretes cisne rosé", cantidad: 1, precio_unitario: "12.50", total_linea: "11.11" },
    ],
    pagos: [{ metodo: "efectivo", monto: "20.00" }],
  };

  it("texto con folio, hora local, líneas, descuento, total y cambio", () => {
    const t = textoRecibo(venta, { nombre: "Gery Collection", instagram: "@gerycollection.sv" });
    expect(t).toContain("*Gery Collection*");
    expect(t).toContain("Recibo V-00012 · 14/12/2026");
    expect(t).toContain("2:30");
    expect(t).toContain("• Anillos dorados (ANI-001)\n   2 × $5.00 $10.00");
    expect(t).toContain("Descuento: -$2.50");
    expect(t).toContain("*Total: $20.00*");
    expect(t).toContain("Recibido: $25.00 · Cambio: $5.00");
    expect(t).toContain("@gerycollection.sv");
  });

  it("enlace de WhatsApp con o sin número", () => {
    expect(enlaceWhatsApp("Hola y adiós", "7938-8098")).toBe("https://wa.me/50379388098?text=Hola%20y%20adi%C3%B3s");
    expect(enlaceWhatsApp("x", "")).toBe("https://wa.me/?text=x");
    expect(telefonoValido("7938 8098")).toBe(true);
    expect(telefonoValido("123")).toBe(false);
  });
});

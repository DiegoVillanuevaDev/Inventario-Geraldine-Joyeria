import { describe, expect, it } from "vitest";
import {
  FILTROS_VACIOS,
  agregarABolsa,
  agrupar,
  codigoValido,
  enlaceWhatsApp,
  actualizarBolsa,
  filtrar,
  filtrosAUrl,
  filtrosDeUrl,
  mensajeApartado,
  mensajePedido,
  tiempoApartado,
  urlFoto,
  type ProductoCatalogo,
} from "./catalogo";

const p = (codigo: string, extra: Partial<ProductoCatalogo> = {}): ProductoCatalogo => ({
  codigo,
  nombre: `Producto ${codigo}`,
  descripcion: null,
  categoria: codigo.slice(0, 3),
  categoria_nombre: "Aretes",
  modelo: null,
  modelo_slug: null,
  color: null,
  precio: 10,
  tipo_piedra: "ninguna",
  piedra_nombre: null,
  hecha_a_mano: false,
  material: null,
  es_grupal: false,
  disponible: 5,
  fotos: [`${codigo}/1.webp`],
  ingreso: "2026-10-01",
  ...extra,
});

const HOY = "2026-12-14";

describe("agrupar", () => {
  it("junta las variantes del mismo modelo; los demás van solos", () => {
    const t = agrupar(
      [
        p("ARE-002", { modelo: "Aretes luna", modelo_slug: "aretes-luna", precio: 12 }),
        p("ARE-001", { modelo: "Aretes luna", modelo_slug: "aretes-luna", precio: 10, disponible: 1 }),
        p("ANI-001", { ingreso: "2026-12-01", disponible: 1 }),
      ],
      HOY,
    );
    expect(t).toHaveLength(2);
    const luna = t.find((x) => x.clave === "m:aretes-luna")!;
    expect(luna).toMatchObject({ nombre: "Aretes luna", codigo: "ARE-001", precioMin: 10, precioMax: 12, nuevo: false, pocas: false });
    expect(t.find((x) => x.codigo === "ANI-001")).toMatchObject({ nuevo: true, pocas: true, nombre: "Producto ANI-001" });
  });

  it("un modelo con una sola variante usa el nombre del producto", () => {
    expect(agrupar([p("ARE-001", { modelo: "M", modelo_slug: "m" })], HOY)[0].nombre).toBe("Producto ARE-001");
  });
});

describe("filtrar", () => {
  const tarjetas = agrupar(
    [
      p("ARE-001", { precio: 8, tipo_piedra: "circonia", ingreso: "2026-11-01" }),
      p("ANI-001", { precio: 15, tipo_piedra: "natural", piedra_nombre: "Ojo de tigre", hecha_a_mano: true, ingreso: "2026-12-01" }),
      p("COL-001", { precio: 25, nombre: "Collar corazón", ingreso: "2026-09-01" }),
    ],
    HOY,
  );

  it("por categoría, precio, piedra y hecho a mano", () => {
    expect(filtrar(tarjetas, { ...FILTROS_VACIOS, categoria: "ARE" }).map((t) => t.codigo)).toEqual(["ARE-001"]);
    expect(filtrar(tarjetas, { ...FILTROS_VACIOS, precio: "15a20" }).map((t) => t.codigo)).toEqual(["ANI-001"]);
    expect(filtrar(tarjetas, { ...FILTROS_VACIOS, piedra: "natural" }).map((t) => t.codigo)).toEqual(["ANI-001"]);
    expect(filtrar(tarjetas, { ...FILTROS_VACIOS, hechaAMano: true }).map((t) => t.codigo)).toEqual(["ANI-001"]);
  });

  it("con filtro, la tarjeta enseña la variante que cumple", () => {
    const modelo = { modelo: "Aretes Luna", modelo_slug: "aretes-luna" };
    const luna = agrupar([p("ARE-010", { ...modelo, precio: 18, fotos: ["cara.webp"] }), p("ARE-011", { ...modelo, precio: 8, fotos: ["barata.webp"] })], HOY);
    expect(filtrar(luna, { ...FILTROS_VACIOS, precio: "hasta10" })[0]).toMatchObject({ codigo: "ARE-011", foto: "barata.webp", precioMin: 8, precioMax: 8, nombre: "Producto ARE-011" });
    expect(filtrar(luna, FILTROS_VACIOS)[0]).toMatchObject({ codigo: "ARE-010", precioMin: 8, precioMax: 18, nombre: "Aretes Luna" });
  });

  it("búsqueda sin acentos y orden", () => {
    expect(filtrar(tarjetas, { ...FILTROS_VACIOS, q: "corazon" }).map((t) => t.codigo)).toEqual(["COL-001"]);
    expect(filtrar(tarjetas, { ...FILTROS_VACIOS, q: "ojo tigre" }).map((t) => t.codigo)).toEqual(["ANI-001"]);
    expect(filtrar(tarjetas, FILTROS_VACIOS).map((t) => t.codigo)).toEqual(["ANI-001", "ARE-001", "COL-001"]);
    expect(filtrar(tarjetas, { ...FILTROS_VACIOS, orden: "precio_desc" }).map((t) => t.codigo)).toEqual(["COL-001", "ANI-001", "ARE-001"]);
  });

  it("ida y vuelta por la URL, ignorando valores raros", () => {
    const f = { ...FILTROS_VACIOS, categoria: "ANI", precio: "10a15" as const, piedra: "natural" as const, hechaAMano: true, q: "luna", orden: "precio_asc" as const };
    expect(filtrosDeUrl(new URLSearchParams(filtrosAUrl(f).slice(1)))).toEqual(f);
    expect(filtrosDeUrl(new URLSearchParams("cat=<x>&precio=gratis&piedra=oro&orden=raro"))).toEqual(FILTROS_VACIOS);
    expect(filtrosAUrl(FILTROS_VACIOS)).toBe("");
  });
});

describe("bolsa", () => {
  const item = (codigo: string, cantidad: number, disponible = 5) => ({ codigo, nombre: codigo, precio: 10, foto: null, cantidad, disponible });

  it("pone al día el precio sin tocar cuántas eligió", () => {
    const b = actualizarBolsa([item("ARE-001", 2), item("COL-001", 1)], [{ codigo: "ARE-001", nombre: "Aretes", precio: 12, disponible: 3 }]);
    expect(b[0]).toMatchObject({ precio: 12, cantidad: 2, disponible: 3 });
    expect(b[1].precio).toBe(10);
  });

  it("suma la misma pieza y respeta disponible y máximo 3", () => {
    let r = agregarABolsa([], item("ARE-001", 1, 2));
    r = agregarABolsa(r.bolsa, item("ARE-001", 1, 2));
    expect(r.bolsa).toEqual([item("ARE-001", 2, 2)]);
    expect(agregarABolsa(r.bolsa, item("ARE-001", 1, 2))).toMatchObject({ agregado: false, motivo: "Solo quedan 2." });
    const llena = agregarABolsa(r.bolsa, item("ANI-001", 1)).bolsa;
    expect(agregarABolsa(llena, item("COL-001", 1))).toMatchObject({ agregado: false, motivo: "Puedes apartar hasta 3 piezas." });
  });
});

describe("enlaces", () => {
  it("WhatsApp con mensaje codificado", () => {
    const texto = mensajePedido({ codigo: "ARE-001", nombre: "Aretes cisne", precio: 12 }, "https://x.app/p/ARE-001");
    expect(texto).toContain("Código: ARE-001\nPrecio: $12.00");
    expect(enlaceWhatsApp("503 7938-8098", "Hola & más")).toBe("https://wa.me/50379388098?text=Hola%20%26%20m%C3%A1s");
    expect(mensajeApartado(12, "Ana", [{ codigo: "ARE-001", nombre: "Aretes", precio: 10, cantidad: 2 }], "mañana 3:00 p. m.")).toContain(
      "• 2 × Aretes (ARE-001) $20.00\n\nTotal: $20.00",
    );
  });

  it("foto pública y códigos", () => {
    expect(urlFoto("https://abc.supabase.co/", "ARE-001/a b.webp")).toBe("https://abc.supabase.co/storage/v1/object/public/catalogo/ARE-001/a%20b.webp");
    expect(codigoValido("are-001")).toBe(true);
    expect(codigoValido("ARE-001-VE")).toBe(true);
    expect(codigoValido("../etc")).toBe(false);
  });
});

describe("tiempoApartado", () => {
  const ahora = new Date("2026-12-14T12:00:00Z");
  it("restante y vencido", () => {
    expect(tiempoApartado("2026-12-15T11:00:00Z", ahora)).toEqual({ vencido: false, texto: "quedan 23 h" });
    expect(tiempoApartado("2026-12-14T12:40:00Z", ahora)).toEqual({ vencido: false, texto: "quedan 40 min" });
    expect(tiempoApartado("2026-12-14T10:00:00Z", ahora)).toEqual({ vencido: true, texto: "venció hace 2 h" });
    expect(tiempoApartado("2026-12-11T12:00:00Z", ahora)).toEqual({ vencido: true, texto: "venció hace 3 días" });
  });
});

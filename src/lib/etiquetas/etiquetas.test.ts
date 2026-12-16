import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import { PDFDocument } from "pdf-lib";
import { HOJAS, LIMITES_TERMICA, PULGADA, contar, medidaTermica, planificar, type ItemEtiqueta } from "./formatos";
import { generarPdf } from "./pdf";
import { matrizQR } from "./qr";

const pieza = (codigo: string, cantidad: number): ItemEtiqueta => ({ codigo, nombre: `Aretes ${codigo}`, precio: 10, es_grupal: false, cantidad });
const stand = (codigo: string): ItemEtiqueta => ({ codigo, nombre: `Anillos ${codigo}`, precio: 5, es_grupal: true, cantidad: 1 });

describe("QR", () => {
  it("contiene exactamente el código y se puede leer", () => {
    for (const codigo of ["ARE-001", "ANI-1000", "ARE-003-VE"]) {
      const m = matrizQR(codigo);
      expect(m.length).toBe(21);
      // Imagen RGBA con 4 módulos de zona blanca y 6 px por módulo.
      const escala = 6;
      const lado = (m.length + 8) * escala;
      const datos = new Uint8ClampedArray(lado * lado * 4).fill(255);
      m.forEach((fila, f) =>
        fila.forEach((oscuro, c) => {
          if (!oscuro) return;
          for (let dy = 0; dy < escala; dy++)
            for (let dx = 0; dx < escala; dx++) {
              const i = (((f + 4) * escala + dy) * lado + (c + 4) * escala + dx) * 4;
              datos[i] = datos[i + 1] = datos[i + 2] = 0;
            }
        }),
      );
      expect(jsQR(datos, lado, lado)?.data).toBe(codigo);
    }
  });
});

describe("planificar", () => {
  it("carta 30: 35 piezas → 2 hojas; posiciones dentro de la página", () => {
    const paginas = planificar([pieza("ARE-001", 35)], { formato: "carta30" });
    expect(paginas.map((p) => p.etiquetas.length)).toEqual([30, 5]);
    const ultima = paginas[0].etiquetas[29];
    expect(ultima.x + ultima.ancho).toBeLessThanOrEqual(8.5 * PULGADA);
    expect(ultima.y).toBeGreaterThanOrEqual(0);
    // Primera etiqueta: arriba a la izquierda (0.5" desde arriba).
    expect(paginas[0].etiquetas[0].y).toBeCloseTo(11 * PULGADA - 0.5 * PULGADA - PULGADA);
  });

  it("saltar las ya usadas de una hoja", () => {
    const paginas = planificar([pieza("ARE-001", 3)], { formato: "carta30", saltar: 28 });
    expect(paginas.map((p) => p.etiquetas.length)).toEqual([2, 1]);
    expect(paginas[0].etiquetas[0].x).toBeCloseTo(HOJAS.carta30.margenIzq + 1 * HOJAS.carta30.pasoX);
  });

  it("saltar también en la hoja de stands", () => {
    const paginas = planificar([stand("ANI-001"), stand("ANI-002")], { formato: "carta30", saltar: 5, saltarStands: 9 });
    expect(paginas.map((p) => p.etiquetas.length)).toEqual([1, 1]);
  });

  it("medida térmica: dentro de los límites y sin perder la anterior", () => {
    expect(medidaTermica("35", LIMITES_TERMICA.ancho, 50)).toBe(35);
    expect(medidaTermica("3", LIMITES_TERMICA.ancho, 50)).toBe(20);
    expect(medidaTermica("", LIMITES_TERMICA.ancho, 50)).toBe(50);
  });

  it("los stands van en su hoja grande; mini usa diseño mini", () => {
    const paginas = planificar([pieza("ARE-001", 2), stand("ANI-001"), stand("ANI-002")], { formato: "carta80" });
    expect(paginas).toHaveLength(2);
    expect(paginas[0].etiquetas.every((e) => e.diseno === "mini")).toBe(true);
    expect(paginas[1].hoja.id).toBe("carta10");
    expect(contar(paginas)).toEqual({ etiquetas: 4, hojas: 2, stands: 2 });
  });

  it("térmica: una por página; stand grande solo si cabe", () => {
    const chica = planificar([pieza("ARE-001", 2), stand("ANI-001")], { formato: "termica", termica: { anchoMm: 50, altoMm: 25 } });
    expect(chica).toHaveLength(3);
    expect(chica[2].etiquetas[0].diseno).toBe("pieza");
    const grande = planificar([stand("ANI-001")], { formato: "termica", termica: { anchoMm: 100, altoMm: 50 } });
    expect(grande[0].etiquetas[0].diseno).toBe("stand");
  });

  it("cantidad 0 no genera nada", () => {
    expect(planificar([pieza("ARE-001", 0)], { formato: "carta30" })).toEqual([]);
  });
});

describe("PDF", () => {
  it("genera las páginas, también con acentos y emojis en el nombre", async () => {
    const paginas = planificar(
      [{ codigo: "ARE-001", nombre: "Aretes cisne rosé ñandú 💎 con un nombre larguísimo que no cabe", precio: 12.5, es_grupal: false, cantidad: 31 }, stand("ANI-001")],
      { formato: "carta30" },
    );
    const bytes = await generarPdf(paginas, { guias: true });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
  });
});

describe("cartel de vitrina", () => {
  it("dos páginas carta: cartel y 4 tarjetas; el QR lleva al catálogo", async () => {
    const { pdfVitrina } = await import("./vitrina");
    const url = "https://gery-collection.netlify.app";
    const bytes = await pdfVitrina({ url, tienda: "Gery Collection", lema: "Elegancia en cada Detalle", horas: 24 });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    // El QR del cartel decodifica a la URL (misma matriz que se dibuja).
    const m = matrizQR(url);
    const escala = 4;
    const lado = (m.length + 8) * escala;
    const datos = new Uint8ClampedArray(lado * lado * 4).fill(255);
    m.forEach((fila, f) =>
      fila.forEach((oscuro, c) => {
        if (!oscuro) return;
        for (let dy = 0; dy < escala; dy++)
          for (let dx = 0; dx < escala; dx++) {
            const i = (((f + 4) * escala + dy) * lado + (c + 4) * escala + dx) * 4;
            datos[i] = datos[i + 1] = datos[i + 2] = 0;
          }
      }),
    );
    expect(jsQR(datos, lado, lado)?.data).toBe(url);
  });
});

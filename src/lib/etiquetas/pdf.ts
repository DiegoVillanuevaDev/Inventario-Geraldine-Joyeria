/**
 * PDF de etiquetas con pdf-lib (funciona en el navegador y en Node).
 * El QR se dibuja como vectores (nítido a cualquier tamaño).
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatearDolares } from "../formato";
import type { Pagina, Ubicada } from "./formatos";
import { PULGADA } from "./formatos";
import { matrizQR } from "./qr";

const NEGRO = rgb(0, 0, 0);
const GRIS = rgb(0.35, 0.35, 0.35);

export type OpcionesPdf = {
  /** Dibuja el contorno de cada etiqueta (para probar en hoja normal). */
  guias?: boolean;
  tienda?: string;
};

export async function generarPdf(paginas: Pagina[], opciones: OpcionesPdf = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Etiquetas Gery Collection");
  doc.setCreator("Gery Collection");
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const qrs = new Map<string, boolean[][]>();

  for (const p of paginas) {
    const page = doc.addPage([p.hoja.ancho, p.hoja.alto]);
    for (const e of p.etiquetas) {
      if (opciones.guias) {
        page.drawRectangle({ x: e.x, y: e.y, width: e.ancho, height: e.alto, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.5 });
      }
      let matriz = qrs.get(e.item.codigo);
      if (!matriz) {
        matriz = matrizQR(e.item.codigo);
        qrs.set(e.item.codigo, matriz);
      }
      dibujar(page, e, matriz, { normal, negrita }, opciones.tienda ?? "Gery Collection");
    }
  }
  return doc.save();
}

type Fuentes = { normal: PDFFont; negrita: PDFFont };

function dibujar(page: PDFPage, e: Ubicada, matriz: boolean[][], f: Fuentes, tienda: string) {
  // Margen interno: la mayoría de impresoras no llega al borde exacto.
  const pad = Math.max(3, Math.min(e.ancho, e.alto) * 0.08);
  const x = e.x + pad;
  const y = e.y + pad;
  const ancho = e.ancho - 2 * pad;
  const alto = e.alto - 2 * pad;

  // QR cuadrado a la izquierda, del alto disponible.
  const ladoQR = Math.min(alto, ancho * 0.45);
  dibujarQR(page, matriz, x, y + (alto - ladoQR) / 2, ladoQR);

  const tx = x + ladoQR + pad;
  const tAncho = ancho - ladoQR - pad;
  const precio = formatearDolares(e.item.precio);

  if (e.diseno === "mini") {
    // Código y precio, sin nombre.
    const tamCodigo = ajustar(f.negrita, e.item.codigo, tAncho, alto * 0.38);
    const tamPrecio = ajustar(f.negrita, precio, tAncho, alto * 0.48);
    page.drawText(seguro(f.negrita, precio), { x: tx, y: y + alto - tamPrecio * 0.85, size: tamPrecio, font: f.negrita, color: NEGRO });
    page.drawText(seguro(f.negrita, e.item.codigo), { x: tx, y: y + 1, size: tamCodigo, font: f.negrita, color: GRIS });
    return;
  }

  if (e.diseno === "stand") {
    let cursor = y + alto;
    const tamTienda = Math.min(9, alto * 0.08);
    cursor -= tamTienda;
    page.drawText(seguro(f.normal, tienda.toUpperCase()), { x: tx, y: cursor, size: tamTienda, font: f.normal, color: GRIS });
    const tamNombre = Math.min(13, alto * 0.11);
    for (const linea of lineas(f.negrita, e.item.nombre, tAncho, tamNombre, 3)) {
      cursor -= tamNombre * 1.15;
      page.drawText(linea, { x: tx, y: cursor, size: tamNombre, font: f.negrita, color: NEGRO });
    }
    const tamPrecio = ajustar(f.negrita, precio, tAncho, alto * 0.24);
    page.drawText(seguro(f.negrita, precio), { x: tx, y: y + alto * 0.17, size: tamPrecio, font: f.negrita, color: NEGRO });
    const tamCodigo = Math.min(11, alto * 0.09);
    page.drawText(seguro(f.normal, `${e.item.codigo} · c/u`), { x: tx, y: y, size: tamCodigo, font: f.normal, color: GRIS });
    return;
  }

  // Pieza: código arriba, nombre (2 líneas), precio grande abajo.
  const tamCodigo = ajustar(f.negrita, e.item.codigo, tAncho, Math.min(11, alto * 0.18));
  page.drawText(seguro(f.negrita, e.item.codigo), { x: tx, y: y + alto - tamCodigo * 0.8, size: tamCodigo, font: f.negrita, color: NEGRO });
  const tamNombre = Math.min(7.5, alto * 0.12);
  let cursor = y + alto - tamCodigo * 0.8 - 2;
  for (const linea of lineas(f.normal, e.item.nombre, tAncho, tamNombre, alto >= 0.75 * PULGADA ? 2 : 1)) {
    cursor -= tamNombre * 1.15;
    page.drawText(linea, { x: tx, y: cursor, size: tamNombre, font: f.normal, color: GRIS });
  }
  const tamPrecio = ajustar(f.negrita, precio, tAncho, Math.min(16, alto * 0.3));
  page.drawText(seguro(f.negrita, precio), { x: tx, y: y + 1, size: tamPrecio, font: f.negrita, color: NEGRO });
}

export function dibujarQR(page: PDFPage, matriz: boolean[][], x: number, y: number, lado: number) {
  const n = matriz.length;
  // Zona blanca alrededor de 2 módulos (el lector la necesita; el resto lo da el margen).
  const modulo = lado / (n + 4);
  const x0 = x + 2 * modulo;
  const yArriba = y + lado - 2 * modulo;
  for (let f = 0; f < n; f++) {
    // Une módulos oscuros seguidos de la fila en un solo rectángulo (PDF más liviano).
    let c = 0;
    while (c < n) {
      if (!matriz[f][c]) {
        c++;
        continue;
      }
      let fin = c;
      while (fin + 1 < n && matriz[f][fin + 1]) fin++;
      page.drawRectangle({
        x: x0 + c * modulo,
        y: yArriba - (f + 1) * modulo,
        width: (fin - c + 1) * modulo + 0.05, // + un pelo para que no queden rayas entre módulos
        height: modulo + 0.05,
        color: NEGRO,
      });
      c = fin + 1;
    }
  }
}

/** Tamaño de letra para que el texto quepa en el ancho, sin pasar de `maximo`. */
function ajustar(fuente: PDFFont, texto: string, ancho: number, maximo: number): number {
  const medida = fuente.widthOfTextAtSize(seguro(fuente, texto), maximo);
  return medida <= ancho ? maximo : Math.max(4, (maximo * ancho) / medida);
}

/** Parte el texto en líneas que caben; la última lleva "…" si sobra. */
export function lineas(fuente: PDFFont, texto: string, ancho: number, tam: number, maximo: number): string[] {
  const palabras = seguro(fuente, texto).split(/\s+/).filter(Boolean);
  const salida: string[] = [];
  let actual = "";
  for (let i = 0; i < palabras.length; i++) {
    const prueba = actual ? `${actual} ${palabras[i]}` : palabras[i];
    if (fuente.widthOfTextAtSize(prueba, tam) <= ancho) {
      actual = prueba;
      continue;
    }
    if (actual) salida.push(actual);
    actual = palabras[i];
    if (salida.length === maximo) {
      actual = "";
      break;
    }
  }
  if (actual && salida.length < maximo) salida.push(actual);
  const usadas = salida.join(" ").split(/\s+/).filter(Boolean).length;
  if (usadas < palabras.length && salida.length > 0) {
    let ultima = salida[salida.length - 1];
    while (ultima && fuente.widthOfTextAtSize(`${ultima}…`, tam) > ancho) ultima = ultima.slice(0, -1).trimEnd();
    salida[salida.length - 1] = `${ultima}…`;
  }
  // Una palabra sola más ancha que la etiqueta: se recorta.
  return salida.map((l) => {
    let t = l;
    while (t.length > 1 && fuente.widthOfTextAtSize(t, tam) > ancho) t = `${t.slice(0, -2)}…`;
    return t;
  });
}

/** Quita los caracteres que la fuente estándar del PDF no puede escribir (emojis, etc.). */
export function seguro(fuente: PDFFont, texto: string): string {
  const permitidos = new Set(fuente.getCharacterSet());
  return Array.from(texto.normalize("NFC"))
    .map((ch) => (permitidos.has(ch.codePointAt(0)!) ? ch : ch === "‑" || ch === "–" ? "-" : ""))
    .join("");
}

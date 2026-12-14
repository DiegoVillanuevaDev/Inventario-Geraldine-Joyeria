/**
 * Cartel con QR al catálogo: una hoja carta para la vitrina y una hoja con 4
 * tarjetas pequeñas (mostrador, bolsas). Vectorial: nítido al imprimir.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { dibujarQR, seguro } from "./pdf";
import { matrizQR } from "./qr";

const ORO = rgb(0.69, 0.553, 0.341);
const CAFE = rgb(0.353, 0.243, 0.169);
const GRIS = rgb(0.45, 0.4, 0.36);

type Fuentes = { marca: PDFFont; lema: PDFFont; titulo: PDFFont; texto: PDFFont };
export type DatosCartel = { url: string; tienda: string; lema: string; horas: number };

export async function pdfVitrina(datos: DatosCartel): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${datos.tienda} - QR del catálogo`);
  const f: Fuentes = {
    marca: await pdf.embedFont(StandardFonts.TimesRomanBold),
    lema: await pdf.embedFont(StandardFonts.TimesRomanItalic),
    titulo: await pdf.embedFont(StandardFonts.HelveticaBold),
    texto: await pdf.embedFont(StandardFonts.Helvetica),
  };
  const matriz = matrizQR(datos.url);
  const [ancho, alto] = [612, 792]; // carta, en puntos

  cartel(pdf.addPage([ancho, alto]), 0, 0, ancho, alto, datos, matriz, f);
  const hoja = pdf.addPage([ancho, alto]);
  for (let i = 0; i < 4; i++) cartel(hoja, (i % 2) * (ancho / 2), Math.floor(i / 2) * (alto / 2), ancho / 2, alto / 2, datos, matriz, f, true);
  // Guías de corte de las tarjetas.
  hoja.drawLine({ start: { x: ancho / 2, y: 0 }, end: { x: ancho / 2, y: alto }, thickness: 0.4, color: GRIS, dashArray: [4, 4] });
  hoja.drawLine({ start: { x: 0, y: alto / 2 }, end: { x: ancho, y: alto / 2 }, thickness: 0.4, color: GRIS, dashArray: [4, 4] });

  return pdf.save();
}

function cartel(page: PDFPage, x: number, y: number, w: number, h: number, d: DatosCartel, matriz: boolean[][], f: Fuentes, chica = false) {
  const e = w / 612; // escala respecto a la hoja carta
  const margen = 36 * e;
  page.drawRectangle({ x: x + margen, y: y + margen, width: w - 2 * margen, height: h - 2 * margen, borderColor: ORO, borderWidth: 2 * e });
  page.drawRectangle({ x: x + margen + 6 * e, y: y + margen + 6 * e, width: w - 2 * margen - 12 * e, height: h - 2 * margen - 12 * e, borderColor: ORO, borderWidth: 0.6 * e });

  // Contenido (~590 pt en carta) centrado en el alto disponible.
  const altoContenido = (chica ? 560 : 590) * e;
  let cursor = y + (h + altoContenido) / 2 - 34 * e;
  const centrado = (texto: string, fuente: PDFFont, tam: number, color = CAFE) => {
    const t = seguro(fuente, texto);
    const tamReal = Math.min(tam, (w - 2 * margen - 40 * e) / Math.max(fuente.widthOfTextAtSize(t, 1), 1));
    page.drawText(t, { x: x + (w - fuente.widthOfTextAtSize(t, tamReal)) / 2, y: cursor, size: tamReal, font: fuente, color });
  };

  centrado(d.tienda.toUpperCase(), f.marca, 40 * e);
  cursor -= 30 * e;
  centrado(d.lema, f.lema, 20 * e, ORO);
  cursor -= 62 * e;
  centrado("Mira nuestro catálogo", f.titulo, 30 * e);

  const lado = 300 * e;
  cursor -= 22 * e + lado;
  page.drawRectangle({ x: x + (w - lado) / 2, y: cursor, width: lado, height: lado, color: rgb(1, 1, 1) });
  dibujarQR(page, matriz, x + (w - lado) / 2, cursor, lado);

  cursor -= 34 * e;
  centrado("Escanea con la cámara de tu celular", f.texto, 16 * e, GRIS);
  cursor -= 40 * e;
  centrado("Aparta en línea y recoge en la tienda", f.titulo, 20 * e);
  if (!chica) {
    cursor -= 26 * e;
    centrado(`Te guardamos tu pieza ${d.horas} horas`, f.texto, 15 * e, GRIS);
  }
  cursor -= 34 * e;
  centrado(d.url.replace(/^https?:\/\//, "").replace(/\/$/, ""), f.texto, 15 * e, ORO);
}

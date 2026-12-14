// Genera los íconos de la PWA a partir de un SVG (monograma "G" dorado).
// Uso: node scripts/generar-iconos.mjs
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const CREMA = "#fbf8f3";
const ORO = "#b08d57";
const ORO_OSCURO = "#8c6c3d";

/**
 * @param {number} escala   Fracción del lienzo que ocupa el monograma
 *                          (los íconos "maskable" necesitan margen extra).
 * @param {boolean} redondo Esquinas redondeadas (ícono normal) o a sangre (maskable).
 */
function svg(escala, redondo) {
  const r = 256 * escala;
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${redondo ? 112 : 0}" fill="${CREMA}"/>
  <circle cx="256" cy="256" r="${r * 0.86}" fill="none" stroke="${ORO}" stroke-width="${r * 0.045}"/>
  <circle cx="256" cy="256" r="${r * 0.76}" fill="none" stroke="${ORO}" stroke-width="${r * 0.012}"/>
  <text x="256" y="256" dy="${r * 0.36}" text-anchor="middle"
        font-family="Georgia, 'Times New Roman', serif" font-size="${r * 1.05}"
        fill="${ORO_OSCURO}">G</text>
</svg>`;
}

const salidas = [
  { archivo: "public/iconos/icono-192.png", tam: 192, escala: 0.92, redondo: true },
  { archivo: "public/iconos/icono-512.png", tam: 512, escala: 0.92, redondo: true },
  { archivo: "public/iconos/icono-maskable-512.png", tam: 512, escala: 0.7, redondo: false },
  { archivo: "src/app/apple-icon.png", tam: 180, escala: 0.8, redondo: false },
  { archivo: "src/app/icon.png", tam: 64, escala: 0.95, redondo: true },
];

await mkdir("public/iconos", { recursive: true });
for (const s of salidas) {
  await sharp(Buffer.from(svg(s.escala, s.redondo))).resize(s.tam, s.tam).png().toFile(s.archivo);
  console.log("✓", s.archivo);
}

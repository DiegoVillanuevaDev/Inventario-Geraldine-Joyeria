// Genera el logo transparente y los íconos de la app a partir del logo original
// (dorado sobre blanco, cuadrado).
// Uso: node scripts/generar-iconos.mjs ruta/al/logo.webp
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const original = process.argv[2];
if (!original) {
  console.error("Falta la ruta del logo: node scripts/generar-iconos.mjs logo.webp");
  process.exit(1);
}

const CREMA = "#fbf8f3";
const ORO = "#b08d57";

// --- Quitar el fondo blanco: el azul baja de 255 (papel) a ≤150 (dorado).
const { data, info } = await sharp(original).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const rgba = Buffer.alloc(w * h * 4);
for (let i = 0; i < w * h; i++) {
  const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const a = Math.max(0, Math.min(1, (245 - b) / 95));
  const sinBlanco = (c) => (a === 0 ? 0 : Math.max(0, Math.min(255, Math.round((c - 255 * (1 - a)) / a))));
  rgba.set([sinBlanco(r), sinBlanco(g), sinBlanco(b), Math.round(a * 255)], i * 4);
}
const alfa = (x, y) => rgba[(y * w + x) * 4 + 3];

/** Tramos seguidos con tinta, en filas o columnas. */
function tramos(largo, conTinta) {
  const salida = [];
  for (let i = 0, inicio = -1; i <= largo; i++) {
    const hay = i < largo && conTinta(i);
    if (hay && inicio < 0) inicio = i;
    if (!hay && inicio >= 0) {
      if (i - inicio > h * 0.01) salida.push([inicio, i]);
      inicio = -1;
    }
  }
  return salida;
}
const cuenta = (n, f) => { let c = 0; for (let i = 0; i < n; i++) if (f(i) > 128) c++; return c; };
const filas = tramos(h, (y) => cuenta(w, (x) => alfa(x, y)) > 8);
const [arriba, abajo] = filas[0]; // "GERALDINE"
const fin = filas.at(-1)[1]; // "JOYERÍA Y ACCESORIOS"
const letras = tramos(w, (x) => cuenta(abajo - arriba, (y) => alfa(x, arriba + y)) > 2);
const izq = letras[0][0];
const der = letras.at(-1)[1];
const G = { left: letras[0][0], top: arriba, width: letras[0][1] - letras[0][0], height: abajo - arriba };

const logo = () => sharp(rgba, { raw: { width: w, height: h, channels: 4 } });
await mkdir("public/marca", { recursive: true });
await logo().extract({ left: izq, top: arriba, width: der - izq, height: fin - arriba }).resize({ width: 1200 }).png().toFile("public/marca/geraldine.png");
await logo().extract({ left: izq, top: arriba, width: der - izq, height: abajo - arriba }).resize({ width: 800 }).png().toFile("public/marca/geraldine-nombre.png");
const g = await logo().extract(G).png().toBuffer();

/**
 * @param {number} escala   Fracción del lienzo que ocupa el monograma
 *                          (los íconos "maskable" necesitan margen extra).
 * @param {boolean} redondo Esquinas redondeadas (ícono normal) o a sangre (maskable).
 */
async function icono(escala, redondo) {
  const r = 256 * escala;
  const fondo = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <rect width="512" height="512" rx="${redondo ? 112 : 0}" fill="${CREMA}"/>
    <circle cx="256" cy="256" r="${r * 0.86}" fill="none" stroke="${ORO}" stroke-width="${r * 0.045}"/>
    <circle cx="256" cy="256" r="${r * 0.76}" fill="none" stroke="${ORO}" stroke-width="${r * 0.012}"/>
  </svg>`;
  const letra = await sharp(g).resize({ height: Math.round(r * 0.8) }).toBuffer();
  return sharp(Buffer.from(fondo)).composite([{ input: letra, gravity: "centre" }]).png().toBuffer();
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
  await sharp(await icono(s.escala, s.redondo)).resize(s.tam, s.tam).png().toFile(s.archivo);
  console.log("✓", s.archivo);
}

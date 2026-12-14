/** Conversión de celdas del Excel a valores limpios. Funciones puras. */

export type Celda = string | number | boolean | Date | null | undefined;

/** "  Hola   mundo " → "Hola mundo"; vacío → null. */
export function texto(valor: Celda): string | null {
  if (valor === null || valor === undefined) return null;
  const t = String(valor).replace(/\s+/g, " ").trim();
  return t === "" ? null : t;
}

/** Minúsculas, sin acentos ni puntuación: para comparar encabezados y opciones. */
export function clave(valor: Celda): string {
  return (texto(valor) ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
}

/**
 * Número desde una celda: 10, "10", "$10.50", "10,50", "1,234.50".
 * Devuelve null si está vacía y NaN si no es un número.
 */
export function numero(valor: Celda): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor === "number") return valor;
  let t = String(valor).replace(/[$\s]/g, "");
  if (t === "") return null;
  if (t.includes(",") && !t.includes(".")) t = t.replace(",", ".");
  else t = t.replace(/,/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

/** Redondea a centavos. */
export function centavos(n: number): number {
  return Math.round(n * 100) / 100;
}

/** "Aretes Cisne Rosé" → "aretes-cisne-rose". */
export function slug(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function aIso(y: number, m: number, d: number): string | null {
  const fecha = new Date(Date.UTC(y, m - 1, d));
  if (fecha.getUTCFullYear() !== y || fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Fecha (sin hora) en formato YYYY-MM-DD.
 * Acepta: número de serie de Excel, Date, "2026-11-20", "20/11/2026", "20-11-26".
 * Vacía → null; no reconocida → "invalida".
 */
export function fecha(valor: Celda): string | null | "invalida" {
  if (valor === null || valor === undefined || valor === "") return null;

  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return "invalida";
    return aIso(valor.getFullYear(), valor.getMonth() + 1, valor.getDate()) ?? "invalida";
  }

  if (typeof valor === "number") {
    // Serie de Excel (sistema 1900): 1 = 1900-01-01, con el día 60 ficticio.
    if (!Number.isFinite(valor) || valor < 1 || valor > 2958465) return "invalida";
    const dias = Math.floor(valor);
    const base = Date.UTC(1899, 11, 30);
    const d = new Date(base + dias * 86_400_000);
    return aIso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) ?? "invalida";
  }

  const t = String(valor).trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return aIso(+m[1], +m[2], +m[3]) ?? "invalida";

  // En El Salvador: día/mes/año.
  m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/);
  if (m) {
    const anio = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return aIso(anio, +m[2], +m[1]) ?? "invalida";
  }

  return "invalida";
}

/** Formatos de la tienda: dólares y fechas de El Salvador. */

export const ZONA_HORARIA = "America/El_Salvador";

const dolares = new Intl.NumberFormat("es-SV", { style: "currency", currency: "USD" });

/** 1234.5 → "$1,234.50". Acepta los numeric de Postgres que llegan como texto. */
export function formatearDolares(valor: number | string | null | undefined): string {
  const n = typeof valor === "string" ? Number(valor) : (valor ?? 0);
  return dolares.format(Number.isFinite(n) ? n : 0);
}

const fechaLarga = new Intl.DateTimeFormat("es-SV", { dateStyle: "full", timeZone: ZONA_HORARIA });

/** "lunes, 14 de diciembre de 2026" (con mayúscula inicial). */
export function formatearFechaLarga(fecha: Date = new Date()): string {
  const texto = fechaLarga.format(fecha);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Saludo según la hora en El Salvador. */
export function saludo(fecha: Date = new Date()): string {
  const hora = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: ZONA_HORARIA }).format(fecha),
  );
  if (hora < 12) return "Buenos días";
  if (hora < 19) return "Buenas tardes";
  return "Buenas noches";
}

/** Fecha de hoy en El Salvador como "YYYY-MM-DD" (igual que `hoy_sv()` en la base). */
export function hoySV(fecha: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA }).format(fecha);
}

/** Suma días a una fecha "YYYY-MM-DD". */
export function sumarDias(dia: string, dias: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const hora = new Intl.DateTimeFormat("es-SV", { hour: "numeric", minute: "2-digit", timeZone: ZONA_HORARIA });

/** "2:30 p. m." */
export function formatearHora(iso: string): string {
  return hora.format(new Date(iso));
}

const diaCorto = new Intl.DateTimeFormat("es-SV", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** "2026-12-14" → "Lunes 14 de diciembre". */
export function formatearDia(dia: string): string {
  const t = diaCorto.format(new Date(`${dia}T12:00:00Z`)).replace(",", "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

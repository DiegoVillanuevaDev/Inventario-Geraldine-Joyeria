"use client";

import { hoySV } from "./formato";

/**
 * Día pedido en la URL (?dia=YYYY-MM-DD), si es válido y no es futuro.
 * Se lee de window (solo en el cliente) para no depender de useSearchParams.
 */
export function diaDeUrl(): string | null {
  const dia = new URLSearchParams(window.location.search).get("dia");
  if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(Date.parse(dia))) return null;
  return dia <= hoySV() ? dia : null;
}

/** Deja la URL en ?dia=… (o sin nada si es hoy) sin recargar, para que "atrás" y recargar funcionen. */
export function guardarDiaEnUrl(dia: string) {
  const url = new URL(window.location.href);
  if (dia === hoySV()) url.searchParams.delete("dia");
  else url.searchParams.set("dia", dia);
  window.history.replaceState(window.history.state, "", url);
}

"use client";

import { useSearchParams } from "next/navigation";
import { hoySV } from "./formato";

/** Día válido y no futuro (YYYY-MM-DD), o null. */
export function diaValido(dia: string | null): string | null {
  if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(Date.parse(dia))) return null;
  return dia <= hoySV() ? dia : null;
}

/**
 * Día pedido en la URL (?dia=YYYY-MM-DD). Usa useSearchParams (no window):
 * en la navegación del cliente la URL de window todavía es la anterior
 * cuando la página nueva se dibuja. Requiere un <Suspense> arriba.
 */
export function useDiaDeUrl(): string | null {
  return diaValido(useSearchParams().get("dia"));
}

/** Deja la URL en ?dia=… (o sin nada si es hoy) sin recargar, para que "atrás" y recargar funcionen. */
export function guardarDiaEnUrl(dia: string) {
  const url = new URL(window.location.href);
  if (dia === hoySV()) url.searchParams.delete("dia");
  else url.searchParams.set("dia", dia);
  window.history.replaceState(window.history.state, "", url);
}

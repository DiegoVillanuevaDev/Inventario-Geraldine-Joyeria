"use client";

import { useSyncExternalStore } from "react";

/**
 * Estado de conexión para la UI.
 *
 * Combina los eventos del navegador (online/offline) con fallos reales de
 * red reportados por la app: en Android el wifi puede estar conectado sin
 * internet y navigator.onLine sigue en true. Quien detecte un fallo de red
 * llama a reportarFalloDeRed(); el primer éxito llama a reportarExito().
 */

let falloDeRed = false;
const oyentes = new Set<() => void>();

function avisar() {
  oyentes.forEach((o) => o());
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  const alVolver = () => {
    falloDeRed = false;
    avisar();
  };
  window.addEventListener("online", alVolver);
  window.addEventListener("offline", avisar);
  return () => {
    oyentes.delete(oyente);
    window.removeEventListener("online", alVolver);
    window.removeEventListener("offline", avisar);
  };
}

function estaSinConexion() {
  return !navigator.onLine || falloDeRed;
}

export function reportarFalloDeRed() {
  if (!falloDeRed) {
    falloDeRed = true;
    avisar();
  }
}

export function reportarExito() {
  if (falloDeRed) {
    falloDeRed = false;
    avisar();
  }
}

/** true si la tablet está sin internet. En el servidor siempre false. */
export function useSinConexion() {
  return useSyncExternalStore(suscribir, estaSinConexion, () => false);
}

/** ¿El error es de red (sin internet) y no de la base de datos? */
export function esErrorDeRed(error: unknown) {
  if (error instanceof TypeError) return true; // fetch falló
  const mensaje = String((error as { message?: string })?.message ?? error);
  return /failed to fetch|networkerror|network request failed|load failed/i.test(mensaje);
}

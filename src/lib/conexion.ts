"use client";

import { useSyncExternalStore } from "react";

/**
 * Estado de conexión para la UI.
 *
 * Combina los eventos del navegador (online/offline) con fallos reales de
 * red reportados por la app: en Android el wifi puede estar conectado sin
 * internet y navigator.onLine sigue en true. Quien detecte un fallo de red
 * llama a reportarFalloDeRed(); el primer éxito llama a reportarExito().
 * Mientras haya un fallo se vuelve a probar sola cada pocos segundos, para que
 * el aviso rojo se quite aunque nadie toque nada.
 */

const CADA_CUANTO_PROBAR = 10_000;

let falloDeRed = false;
let prueba: ReturnType<typeof setInterval> | null = null;
const oyentes = new Set<() => void>();
const alRecuperarse = new Set<() => void>();

function avisar() {
  oyentes.forEach((o) => o());
}

/** ¿Contesta el servidor? Cualquier respuesta sirve; solo falla si no hay red. */
async function probar() {
  try {
    await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
      mode: "no-cors",
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    reportarExito();
  } catch {}
}

function recuperada() {
  if (prueba) clearInterval(prueba);
  prueba = null;
  falloDeRed = false;
  avisar();
  alRecuperarse.forEach((o) => o());
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    oyentes.delete(oyente);
    if (oyentes.size > 0) return;
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
}

function estaSinConexion() {
  return !navigator.onLine || falloDeRed;
}

export function reportarFalloDeRed() {
  if (falloDeRed) return;
  falloDeRed = true;
  prueba = setInterval(() => void probar(), CADA_CUANTO_PROBAR);
  avisar();
}

export function reportarExito() {
  if (falloDeRed) recuperada();
}

/** Avisa cuando vuelve el internet después de haber fallado. */
export function escucharRecuperacion(oyente: () => void) {
  // "online" dice que hay wifi, no que haya internet: se comprueba.
  const alVolver = () => (falloDeRed ? void probar() : oyente());
  alRecuperarse.add(oyente);
  window.addEventListener("online", alVolver);
  return () => {
    alRecuperarse.delete(oyente);
    window.removeEventListener("online", alVolver);
  };
}

/** true si la tablet está sin internet. En el servidor siempre false. */
export function useSinConexion() {
  return useSyncExternalStore(suscribir, estaSinConexion, () => false);
}

/** ¿El error es de red (sin internet) y no de la base de datos? */
export function esErrorDeRed(error: unknown) {
  if (error instanceof TypeError) return true; // fetch falló
  const mensaje = String((error as { message?: string })?.message ?? error);
  return /failed to fetch|networkerror|network request failed|load failed|timed out|timeouterror/i.test(mensaje);
}

/**
 * ¿El envío quedó en duda? Los rechazos de la base siempre traen un código
 * (no se guardó nada). Sin código —se cortó el internet o el servidor no
 * contestó bien— pudo haberse guardado: hay que reintentar con el mismo id o
 * preguntar a la base, nunca mandarlo como algo nuevo.
 */
export function quedoEnDuda(error: { code?: string } | null | undefined) {
  return Boolean(error) && !error?.code;
}

/** Cuánto se espera una respuesta antes de darla por perdida. Las fotos y archivos tardan más. */
export function esperaMaxima(url: string, metodo = "GET"): number {
  if (url.includes("/storage/v1/")) return 120_000;
  return metodo === "GET" ? 30_000 : 15_000;
}

/**
 * fetch que no espera para siempre: con el internet colgado (wifi sin salida)
 * el navegador puede tardar minutos en rendirse, con la pantalla en
 * "Guardando…". Al vencer falla como un corte de red: queda en duda.
 */
export const fetchConLimite: typeof fetch = (entrada, opciones) => {
  const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  if (opciones?.signal) return fetch(entrada, opciones);
  // La señal va dentro de la petición: también corta si se cuelga a media respuesta.
  return fetch(entrada, { ...opciones, signal: AbortSignal.timeout(esperaMaxima(url, opciones?.method)) }).catch((e: unknown) => {
    // Con este nombre supabase-js no vuelve a probar (serían varias esperas seguidas).
    if (e instanceof DOMException && e.name === "TimeoutError") throw new DOMException("timed out", "AbortError");
    throw e;
  });
};

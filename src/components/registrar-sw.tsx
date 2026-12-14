"use client";

import { useEffect } from "react";

/**
 * Registra el service worker (solo en producción). Su único trabajo en la
 * fase 1 es mostrar una pantalla amable de "Sin conexión" si se abre la app
 * sin internet, en vez de la página de error de Chrome.
 */
export function RegistrarServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Sin service worker la app funciona igual; no molestar a la usuaria.
    });
  }, []);

  return null;
}

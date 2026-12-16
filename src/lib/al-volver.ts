"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { escucharRecuperacion } from "./conexion";
import { hoySV } from "./formato";

/**
 * Llama a `recargar` cuando la pantalla vuelve: la tablet despierta, se regresa
 * a la app o vuelve el internet. Sin esto seguía mostrando los datos de cuando
 * se apagó. No corre al abrir la pantalla: eso lo hace cada una.
 */
export function useAlVolver(recargar: () => void) {
  const ultima = useRef(recargar);
  useEffect(() => {
    ultima.current = recargar;
  });
  useEffect(() => {
    const alVer = () => {
      if (document.visibilityState === "visible") ultima.current();
    };
    document.addEventListener("visibilitychange", alVer);
    const dejarDeEscuchar = escucharRecuperacion(() => ultima.current());
    return () => {
      document.removeEventListener("visibilitychange", alVer);
      dejarDeEscuchar();
    };
  }, []);
}

function suscribirDia(avisar: () => void) {
  const reloj = setInterval(avisar, 30_000);
  document.addEventListener("visibilitychange", avisar);
  return () => {
    clearInterval(reloj);
    document.removeEventListener("visibilitychange", avisar);
  };
}

/** El día de hoy en El Salvador; cambia solo a medianoche o al despertar la tablet. */
export function useHoy(): string {
  return useSyncExternalStore(suscribirDia, hoySV, hoySV);
}

"use client";

import { WifiOff } from "lucide-react";
import { useSinConexion } from "@/lib/conexion";

/** Banda fija y muy visible cuando la tablet no tiene internet. */
export function AvisoConexion() {
  const sinConexion = useSinConexion();
  if (!sinConexion) return null;

  return (
    <div
      role="alert"
      className="sticky top-0 z-50 flex items-center justify-center gap-3 bg-peligro px-4 py-3 text-center text-lg font-semibold text-white"
    >
      <WifiOff aria-hidden className="size-6 shrink-0" />
      <span>Sin conexión a internet. No se pueden registrar ventas hasta que vuelva.</span>
    </div>
  );
}

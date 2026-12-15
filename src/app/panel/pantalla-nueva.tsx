"use client";

import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";

/**
 * Empieza la pantalla de cero cada vez que se entra por un enlace o botón.
 *
 * Con `cacheComponents`, Next guarda las últimas pantallas con su estado: sin
 * esto, abrir otro producto seguía mostrando el anterior. Con "atrás" sí se
 * conserva, y cambiar solo los parámetros de la URL no reinicia nada.
 */
export function PantallaNueva({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { PantallaNueva } from "../pantalla-nueva";
import { EtiquetasPagina } from "./etiquetas";

export const metadata: Metadata = { title: "Etiquetas" };

export default function PaginaEtiquetas() {
  // Suspense: la página lee ?codigo= de la URL (useSearchParams).
  return (
    <Suspense>
      <PantallaNueva>
        <EtiquetasPagina />
      </PantallaNueva>
    </Suspense>
  );
}

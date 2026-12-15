import type { Metadata } from "next";
import { Suspense } from "react";
import { PantallaNueva } from "../../pantalla-nueva";
import { FichaPagina } from "./ficha";

export const metadata: Metadata = { title: "Producto" };

export default function PaginaFichaProducto() {
  // Suspense: la página lee la URL (useSearchParams).
  return (
    <Suspense>
      <PantallaNueva>
        <FichaPagina />
      </PantallaNueva>
    </Suspense>
  );
}

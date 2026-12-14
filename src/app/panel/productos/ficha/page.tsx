import type { Metadata } from "next";
import { Suspense } from "react";
import { FichaPagina } from "./ficha";

export const metadata: Metadata = { title: "Producto" };

export default function PaginaFichaProducto() {
  // Suspense: la página lee la URL (useSearchParams).
  return (
    <Suspense>
      <FichaPagina />
    </Suspense>
  );
}
